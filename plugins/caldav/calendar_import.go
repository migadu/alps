package alpscaldav

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"maps"
	"net/http"
	"path"
	"reflect"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

const (
	maxCalendarImportBytes = 8 << 20
	calendarImportTimeout  = 2 * time.Minute
)

var errCalendarImportFile = errors.New("invalid iCalendar file")

type calendarImportIssue struct {
	Title  string `json:"title"`
	Reason string `json:"reason"`
}

type calendarImportResult struct {
	Imported int                   `json:"imported"`
	Issues   []calendarImportIssue `json:"issues"`
}

type importedSeries struct {
	uid, title string
	header     ical.Props
	events     []*ical.Component
	instances  map[string]bool
	zones      map[string]*ical.Component
	invalid    bool
}

func (p *plugin) importCalendar(ctx *alps.Context) error {
	href, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	body := http.MaxBytesReader(ctx.Response, ctx.Request.Body, maxCalendarImportBytes)
	data, err := io.ReadAll(body)
	var oversized *http.MaxBytesError
	if errors.As(err, &oversized) {
		return alps.NewHTTPError(http.StatusRequestEntityTooLarge, "calendar_import_too_large")
	}
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, "calendar_import_invalid_file")
	}
	series, result, err := splitCalendarImport(data)
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, "calendar_import_invalid_file")
	}

	deadline := time.Now().Add(calendarImportTimeout)
	request, cancel := context.WithDeadline(ctx.Request.Context(), deadline)
	defer cancel()
	// Leave time to send counts if the upload runs out of time during writes.
	_ = http.NewResponseController(ctx.Response).SetWriteDeadline(deadline.Add(5 * time.Second))
	client, calendars, err := p.clientWithCalendars(request, ctx.Session)
	if err != nil {
		return err
	}
	href, err = requireCalendarPath(href, calendars)
	if err != nil {
		return err
	}
	index := slices.IndexFunc(calendars, func(c caldav.Calendar) bool { return normalizeDAVPath(c.Path) == href })
	target := calendars[index]
	if target.ReadOnly {
		return errCalendarReadOnly
	}
	if !holdsComponent(target, ical.CompEvent) {
		return alps.NewHTTPError(http.StatusBadRequest, "calendar_import_event_calendar_required")
	}
	if len(series) == 0 {
		return ctx.JSON(http.StatusOK, result)
	}
	uids, err := importedUIDs(request, client, target.Path)
	if err != nil {
		return fmt.Errorf("read existing CalDAV event identifiers: %w", err)
	}

	conn := p.requestConnection(ctx)
	attemptedWrite := false
	for _, candidate := range series {
		reason := ""
		switch {
		case uids[candidate.uid]:
			reason = "duplicate"
		case request.Err() != nil:
			reason = "saveFailed"
		default:
			var data bytes.Buffer
			if err := ical.NewEncoder(&data).Encode(candidate.calendar()); err != nil {
				reason = "invalid"
			} else if target.MaxResourceSize > 0 && int64(data.Len()) > target.MaxResourceSize {
				reason = "saveFailed"
			} else {
				// A stable, create-only path also makes simultaneous imports safe
				// when neither has seen the other's UID in its first listing.
				filename := fmt.Sprintf("alps-import-%x.ics", sha256.Sum256([]byte(candidate.uid)))
				resource := davsave.URL(conn.url, path.Join(target.Path, filename))
				attemptedWrite = true
				_, err := davsave.Create(request, conn.client, resource, ical.MIMEType, data.Bytes())
				switch {
				case errors.Is(err, davsave.ErrConflict):
					reason = "duplicate"
				case err != nil:
					reason = "saveFailed"
				default:
					result.Imported++
				}
			}
		}
		if reason != "" {
			result.Issues = append(result.Issues, calendarImportIssue{candidate.title, reason})
		}
	}
	if attemptedWrite {
		p.reports.invalidate(conn.cacheKey, resolveDAVPath(conn.url, target.Path))
	}
	return ctx.JSON(http.StatusOK, result)
}

func importedUIDs(ctx context.Context, c *caldav.Client, calendar string) (map[string]bool, error) {
	query := caldav.CalendarQuery{
		CompRequest: caldav.CalendarCompRequest{
			Name: "VCALENDAR", Props: []string{ical.PropVersion, ical.PropProductID},
			Comps: []caldav.CalendarCompRequest{{Name: ical.CompEvent, Props: []string{ical.PropUID}}},
		},
		CompFilter: caldav.CompFilter{Name: "VCALENDAR", Comps: []caldav.CompFilter{{Name: ical.CompEvent}}},
	}
	objects, err := c.QueryCalendar(ctx, calendar, &query)
	if err != nil {
		return nil, err
	}
	uids := make(map[string]bool)
	for _, object := range objects {
		for _, event := range object.Data.Events() {
			if uid, err := event.Props.Text(ical.PropUID); err == nil && uid != "" {
				uids[uid] = true
			}
		}
	}
	return uids, nil
}

func splitCalendarImport(data []byte) ([]*importedSeries, calendarImportResult, error) {
	result := calendarImportResult{Issues: []calendarImportIssue{}}
	calendars, err := decodeCalendarImport(data)
	if err != nil {
		return nil, result, err
	}
	groups := make(map[string]*importedSeries)
	var inOrder []*importedSeries
	for _, calendar := range calendars {
		zones := make(map[string][]*ical.Component)
		for _, child := range calendar.Children {
			if child.Name == ical.CompTimezone {
				id, _ := child.Props.Text(ical.PropTimezoneID)
				zones[id] = append(zones[id], child)
			}
		}
		for _, child := range calendar.Children {
			if child.Name == ical.CompTimezone {
				continue
			}
			title, _ := child.Props.Text(ical.PropSummary)
			if child.Name != ical.CompEvent {
				result.Issues = append(result.Issues, calendarImportIssue{title, "unsupported"})
				continue
			}
			uid, err := child.Props.Text(ical.PropUID)
			if err != nil || strings.TrimSpace(uid) == "" || len(child.Props[ical.PropUID]) != 1 {
				result.Issues = append(result.Issues, calendarImportIssue{title, "invalid"})
				continue
			}
			group := groups[uid]
			if group == nil {
				group = &importedSeries{
					uid: uid, title: title, header: calendar.Props,
					instances: make(map[string]bool), zones: make(map[string]*ical.Component),
				}
				groups[uid] = group
				inOrder = append(inOrder, group)
			}
			group.add(child, zones)
		}
	}
	var valid []*importedSeries
	for _, group := range inOrder {
		if group.invalid || !group.validDates() {
			result.Issues = append(result.Issues, calendarImportIssue{group.title, "invalid"})
		} else {
			valid = append(valid, group)
		}
	}
	return valid, result, nil
}

func (s *importedSeries) add(event *ical.Component, zones map[string][]*ical.Component) {
	instance := ""
	if recurrence := event.Props.Get(ical.PropRecurrenceID); recurrence != nil {
		if recurrence.Value == "" || len(event.Props[ical.PropRecurrenceID]) != 1 {
			s.invalid = true
		}
		instance = recurrence.Params.Get(ical.ParamTimezoneID) + "\x00" + recurrence.Value
	} else if title, _ := event.Props.Text(ical.PropSummary); title != "" {
		s.title = title
	}
	if s.instances[instance] || len(event.Props[ical.PropDateTimeStart]) != 1 || len(event.Props[ical.PropDateTimeStamp]) != 1 {
		s.invalid = true
	}
	s.instances[instance] = true
	s.events = append(s.events, event)

	// Suppress server-side scheduling without removing participant details.
	// A file can have been saved from a scheduling message or another client.
	for _, name := range []string{ical.PropOrganizer, ical.PropAttendee} {
		for i := range event.Props[name] {
			prop := &event.Props[name][i]
			if prop.Params == nil {
				prop.Params = ical.Params{}
			}
			prop.Params.Set("SCHEDULE-AGENT", "NONE")
			prop.Params.Del("SCHEDULE-FORCE-SEND")
		}
	}
	s.addTimeZones(event, zones)
}

func (s *importedSeries) addTimeZones(component *ical.Component, zones map[string][]*ical.Component) {
	for _, props := range component.Props {
		for _, prop := range props {
			if id := prop.Params.Get(ical.ParamTimezoneID); id != "" {
				for _, zone := range zones[id] {
					if current := s.zones[id]; current != nil && !reflect.DeepEqual(current, zone) {
						s.invalid = true
					} else {
						s.zones[id] = zone
					}
				}
			}
		}
	}
	for _, child := range component.Children {
		s.addTimeZones(child, zones)
	}
}

func (s *importedSeries) calendar() *ical.Calendar {
	cal := ical.NewCalendar()
	cal.Props = maps.Clone(s.header)
	cal.Props.Del(ical.PropMethod)
	for _, id := range slices.Sorted(maps.Keys(s.zones)) {
		cal.Children = append(cal.Children, s.zones[id])
	}
	cal.Children = append(cal.Children, s.events...)
	return cal
}

func (s *importedSeries) validDates() bool {
	calendar := s.calendar()
	for _, event := range s.events {
		for _, name := range []string{ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropDateTimeStamp, ical.PropRecurrenceID} {
			if prop := event.Props.Get(name); prop != nil {
				if _, _, err := itip.Time(calendar, prop); err != nil {
					return false
				}
			}
		}
	}
	return true
}

func decodeCalendarImport(data []byte) ([]*ical.Calendar, error) {
	data = bytes.TrimPrefix(data, []byte{0xef, 0xbb, 0xbf})
	if !utf8.Valid(data) {
		return nil, errCalendarImportFile
	}
	// Use the iCalendar decoder for properties and component matching. Count
	// complete roots first since the decoder reports io.EOF both at a clean
	// end and in the middle of an unfinished component. Bound nesting before
	// giving the file to the recursive decoder.
	unfolded := data
	for _, fold := range []string{"\r\n ", "\r\n\t", "\n ", "\n\t"} {
		if bytes.Contains(unfolded, []byte(fold)) {
			unfolded = bytes.ReplaceAll(unfolded, []byte(fold), nil)
		}
	}
	depth, count := 0, 0
	for len(unfolded) > 0 {
		line, rest, _ := bytes.Cut(unfolded, []byte("\n"))
		unfolded = rest
		name, value, _ := bytes.Cut(bytes.TrimSuffix(line, []byte("\r")), []byte(":"))
		switch {
		case bytes.EqualFold(name, []byte("BEGIN")):
			if depth == 0 && !bytes.EqualFold(value, []byte("VCALENDAR")) {
				return nil, errCalendarImportFile
			}
			depth++
			if depth > 32 {
				return nil, errCalendarImportFile
			}
		case bytes.EqualFold(name, []byte("END")):
			depth--
			if depth < 0 {
				return nil, errCalendarImportFile
			}
			if depth == 0 {
				count++
			}
		}
	}
	if count == 0 || depth != 0 {
		return nil, errCalendarImportFile
	}
	decoder := ical.NewDecoder(bytes.NewReader(data))
	calendars := make([]*ical.Calendar, 0, count)
	for i := 0; i < count; i++ {
		cal, err := decoder.Decode()
		if err != nil {
			return nil, err
		}
		calendars = append(calendars, cal)
	}
	if _, err := decoder.Decode(); !errors.Is(err, io.EOF) {
		return nil, errCalendarImportFile
	}
	return calendars, nil
}
