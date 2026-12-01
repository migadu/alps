package alpscaldav

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

const seriesSplitProperty = "X-ALPS-MOVE-SPLIT-ID"

var (
	errMoveFollowingUnsupported = alps.NewHTTPError(http.StatusUnprocessableEntity, "this series cannot move selected occurrences")
	errMoveUnconfirmed          = alps.NewHTTPError(http.StatusConflict, "calendar_move_unconfirmed")
	errSeriesSplitUnconfirmed   = errors.New("calendar split could not be confirmed")
	// errSplitCopyChanged answers a split whose new event was changed
	// elsewhere before it could be confirmed: both objects stay.
	errSplitCopyChanged = alps.NewHTTPError(http.StatusConflict, "calendar_split_copy_changed")
)

func movablePersonalSeries(cal *ical.Calendar) *ical.Component {
	master := personalSeries(cal)
	if master == nil || len(master.Props[ical.PropRecurrenceRule]) > 1 || master.Props.Get("EXRULE") != nil {
		return nil
	}
	for _, event := range cal.Events() {
		id := event.Props.Get(ical.PropRecurrenceID)
		if id != nil && id.Params.Get(ical.ParamRange) != "" {
			return nil
		}
	}
	return master
}

// Partition the original rule and exceptions by recurrence ID. Return the
// earlier rule slots for callers that keep the original recurrence anchor.
func dividePersonalSeries(ctx context.Context, cal *ical.Calendar, master *ical.Component, cut time.Time) (past, future *ical.Calendar, earlierRuleSlots []time.Time, err error) {
	startProp := master.Props.Get(ical.PropDateTimeStart)
	start, _, err := itip.Time(cal, startProp)
	if err != nil {
		return nil, nil, nil, errMoveFollowingUnsupported
	}
	past, future = itip.Clone(cal), itip.Clone(cal)
	pastMaster, futureMaster := itip.Master(past), itip.Master(future)
	if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		err := expandRule(ctx, cal, master, rule.Value, start, cut, func(at time.Time) bool {
			if at.Before(cut) {
				earlierRuleSlots = append(earlierRuleSlots, at)
			}
			return true
		})
		if err != nil {
			return nil, nil, nil, errMoveFollowingUnsupported
		}
		if len(earlierRuleSlots) == 0 {
			pastMaster.Props.Del(ical.PropRecurrenceRule)
		} else {
			parts := strings.Split(rule.Value, ";")
			parts = slices.DeleteFunc(parts, func(part string) bool {
				name, _, _ := strings.Cut(part, "=")
				return strings.EqualFold(name, "COUNT") || strings.EqualFold(name, "UNTIL")
			})
			pastMaster.Props.Get(ical.PropRecurrenceRule).Value = strings.Join(append(parts, "COUNT="+strconv.Itoa(len(earlierRuleSlots))), ";")
		}
	}
	hasPastDates, err := separateSeriesExceptions(past, pastMaster, cut, true)
	if err != nil {
		return nil, nil, nil, err
	}
	if _, err := separateSeriesExceptions(future, futureMaster, cut, false); err != nil {
		return nil, nil, nil, err
	}
	if len(earlierRuleSlots) == 0 && !start.Before(cut) && !hasPastDates {
		return nil, future, nil, nil
	}
	if start.Before(cut) {
		earlierRuleSlots = append(earlierRuleSlots, start)
	} else if err := excludeMoveSlots(past, pastMaster, []time.Time{start}); err != nil {
		return nil, nil, nil, err
	}
	return past, future, earlierRuleSlots, nil
}

func separateSeriesExceptions(cal *ical.Calendar, master *ical.Component, cut time.Time, keepEarlier bool) (bool, error) {
	hasDates := false
	for _, name := range []string{ical.PropRecurrenceDates, ical.PropExceptionDates} {
		var selected []ical.Prop
		for _, prop := range master.Props[name] {
			var values []string
			for _, value := range strings.Split(prop.Value, ",") {
				at, _, err := dateOccurrence(cal, &prop, strings.TrimSpace(value), 0)
				if err != nil {
					return false, errMoveFollowingUnsupported
				}
				if at.Before(cut) == keepEarlier {
					values = append(values, value)
				}
			}
			if len(values) > 0 {
				prop.Value = strings.Join(values, ",")
				selected = append(selected, prop)
			}
		}
		master.Props.Del(name)
		if len(selected) > 0 {
			master.Props[name] = selected
			hasDates = hasDates || name == ical.PropRecurrenceDates
		}
	}
	kept := cal.Children[:0]
	for _, item := range cal.Children {
		id := item.Props.Get(ical.PropRecurrenceID)
		if item.Name == ical.CompEvent && id != nil {
			at, _, err := itip.Time(cal, id)
			if err != nil {
				return false, errMoveFollowingUnsupported
			}
			if at.Before(cut) != keepEarlier {
				continue
			}
			hasDates = true
		}
		kept = append(kept, item)
	}
	cal.Children = kept
	return hasDates, nil
}

func excludeMoveSlots(cal *ical.Calendar, master *ical.Component, slots []time.Time) error {
	if len(slots) == 0 {
		return nil
	}
	start := master.Props.Get(ical.PropDateTimeStart)
	slices.SortFunc(slots, time.Time.Compare)
	var added *ical.Prop
	var values []string
	for _, at := range slices.CompactFunc(slots, time.Time.Equal) {
		date, err := recurrenceProperty(cal, start, at)
		if err != nil {
			return errMoveFollowingUnsupported
		}
		if added == nil {
			added = date
		}
		values = append(values, date.Value)
	}
	added.Name = ical.PropExceptionDates
	added.Value = strings.Join(values, ",")
	master.Props[added.Name] = append(master.Props[added.Name], *added)
	return nil
}

func moveCalendarBytes(calendar *ical.Calendar) ([]byte, error) {
	var buffer bytes.Buffer
	err := ical.NewEncoder(&buffer).Encode(calendar)
	return buffer.Bytes(), err
}

func matchesMovedCalendar(stored *caldav.CalendarObject, planned []byte) bool {
	if stored == nil || stored.Data == nil {
		return false
	}
	body, err := moveCalendarBytes(stored.Data)
	return err == nil && bytes.Equal(body, planned)
}

// sameSplitCopy reports whether a copy the server stored changed still holds
// the split as written: the same events by UID and RECURRENCE-ID, with the
// same times, recurrence, status and revision. A server may add properties or
// write a time in another form; an edit made elsewhere moves the revision
// (RFC 5545 §3.8.7.2-4). The copy must also yield the same occurrences.
func sameSplitCopy(ctx context.Context, stored, planned *ical.Calendar) bool {
	if mark, _ := stored.Props.Text(seriesSplitProperty); mark != "" {
		if want, _ := planned.Props.Text(seriesSplitProperty); mark != want {
			return false
		}
	}
	got, want := splitCopyEvents(stored), splitCopyEvents(planned)
	if got == nil || want == nil || len(got) != len(want) {
		return false
	}
	for key, item := range want {
		other, ok := got[key]
		if !ok {
			return false
		}
		have, ok := splitCopyFacts(stored, other, item)
		written, ok2 := splitCopyFacts(planned, item, item)
		if !ok || !ok2 || have != written {
			return false
		}
	}
	return sameSplitOccurrences(ctx, stored, planned)
}

// splitCheckYears is how far ahead a stored copy's occurrences are compared
// with those written.
const splitCheckYears = 10

// sameSplitOccurrences reports whether a stored copy yields the occurrences
// written. A copy can keep every DTSTART and rule and still move its later
// occurrences, with another time zone or another definition of one. So the
// occurrences must fall on the same instants as ALPS expands them, and each
// zone they use must give the same UTC offsets as programs that read the
// copy's own VTIMEZONE first find them. Past the years compared, only the
// same zone definitions can be trusted to agree.
func sameSplitOccurrences(ctx context.Context, stored, planned *ical.Calendar) bool {
	have, want := itip.Master(stored), itip.Master(planned)
	if have == nil || want == nil {
		return false
	}
	var from time.Time
	for _, event := range planned.Events() {
		start, _, _, ok := itemTimes(planned, event.Component)
		if !ok {
			return false
		}
		if from.IsZero() || start.Before(from) {
			from = start
		}
	}
	from = from.Add(-48 * time.Hour)
	until := from.AddDate(splitCheckYears, 0, 0)
	got, err := occurrences(ctx, stored, have, from, until)
	if err != nil {
		return false
	}
	written, err := occurrences(ctx, planned, want, from, until)
	if err != nil || len(got) != len(written) {
		return false
	}
	type offsets struct {
		stored, planned func(time.Time) (time.Duration, bool)
	}
	var zones []offsets
	for _, tzid := range splitCopyZones(stored, planned) {
		storedFacts, storedDefines := splitZoneFacts(stored, tzid)
		plannedFacts, plannedDefines := splitZoneFacts(planned, tzid)
		if storedDefines && plannedDefines && storedFacts != plannedFacts {
			return false
		}
		if storedDefines != plannedDefines && recursPast(ctx, planned, until) {
			return false
		}
		zone := offsets{itip.ZoneOffsets(stored, tzid), itip.ZoneOffsets(planned, tzid)}
		if zone.stored == nil || zone.planned == nil {
			return false
		}
		zones = append(zones, zone)
	}
	for i, occurrence := range written {
		if got[i].key != occurrence.key || !got[i].start.Equal(occurrence.start) || !got[i].end.Equal(occurrence.end) {
			return false
		}
		for _, zone := range zones {
			for _, at := range []time.Time{occurrence.start, occurrence.end} {
				a, ok := zone.stored(at)
				b, ok2 := zone.planned(at)
				if !ok || !ok2 || a != b {
					return false
				}
			}
		}
	}
	return true
}

// recursPast reports whether a rule of the copy goes on after until.
func recursPast(ctx context.Context, cal *ical.Calendar, until time.Time) bool {
	for _, event := range cal.Events() {
		for _, rule := range event.Props[ical.PropRecurrenceRule] {
			past := false
			err := expandRule(ctx, cal, event.Component, rule.Value, until, lastRecurrenceDate, func(time.Time) bool {
				past = true
				return false
			})
			if past || err != nil {
				return true
			}
		}
	}
	return false
}

// splitCopyZones lists the TZIDs the events of either copy use.
func splitCopyZones(cals ...*ical.Calendar) []string {
	var zones []string
	for _, cal := range cals {
		for _, event := range cal.Events() {
			for _, props := range event.Props {
				for _, prop := range props {
					if tzid := prop.Params.Get(ical.ParamTimezoneID); tzid != "" && !slices.Contains(zones, tzid) {
						zones = append(zones, tzid)
					}
				}
			}
		}
	}
	slices.Sort(zones)
	return zones
}

// splitZoneFacts writes down a VTIMEZONE's observances, whatever order and
// extra properties a server writes them with, and whether cal defines tzid.
func splitZoneFacts(cal *ical.Calendar, tzid string) (string, bool) {
	for _, child := range cal.Children {
		if child.Name != ical.CompTimezone {
			continue
		}
		if id, _ := child.Props.Text(ical.PropTimezoneID); id != tzid {
			continue
		}
		var observances []string
		for _, observance := range child.Children {
			facts := []string{observance.Name}
			for _, name := range []string{ical.PropDateTimeStart, ical.PropTimezoneOffsetFrom, ical.PropTimezoneOffsetTo} {
				value := ""
				if prop := observance.Props.Get(name); prop != nil {
					value = strings.TrimSpace(prop.Value)
				}
				facts = append(facts, value)
			}
			var rules, dates []string
			for _, rule := range observance.Props[ical.PropRecurrenceRule] {
				parts := strings.Split(strings.ToUpper(strings.TrimSpace(rule.Value)), ";")
				slices.Sort(parts)
				rules = append(rules, strings.Join(parts, ";"))
			}
			for _, date := range observance.Props[ical.PropRecurrenceDates] {
				for _, value := range strings.Split(date.Value, ",") {
					dates = append(dates, strings.TrimSpace(value))
				}
			}
			slices.Sort(rules)
			slices.Sort(dates)
			observances = append(observances, strings.Join(append(facts, strings.Join(rules, "|"), strings.Join(dates, ",")), " "))
		}
		slices.Sort(observances)
		return strings.Join(observances, "\n"), true
	}
	return "", false
}

func splitCopyEvents(cal *ical.Calendar) map[string]*ical.Component {
	events := make(map[string]*ical.Component)
	for _, event := range cal.Events() {
		key := itip.UID(event.Component)
		if id := event.Props.Get(ical.PropRecurrenceID); id != nil {
			at, _, err := itip.Time(cal, id)
			if err != nil {
				return nil
			}
			key += "\x00" + at.UTC().Format(time.RFC3339) + "\x00" + strings.ToUpper(id.Params.Get(ical.ParamRange))
		}
		if _, ok := events[key]; ok {
			return nil
		}
		events[key] = event.Component
	}
	return events
}

// splitCopyFacts writes down what defines an event's occurrences and its
// revision, with times as instants. A revision property counts where the
// split wrote one (shape): a server can add LAST-MODIFIED of its own.
func splitCopyFacts(cal *ical.Calendar, item, shape *ical.Component) (string, bool) {
	start, end, allDay, ok := itemTimes(cal, item)
	if !ok {
		return "", false
	}
	facts := []string{start.UTC().Format(time.RFC3339), end.UTC().Format(time.RFC3339), strconv.FormatBool(allDay)}
	var rules []string
	for _, rule := range item.Props[ical.PropRecurrenceRule] {
		parts := strings.Split(strings.ToUpper(strings.TrimSpace(rule.Value)), ";")
		slices.Sort(parts)
		rules = append(rules, strings.Join(parts, ";"))
	}
	slices.Sort(rules)
	facts = append(facts, strings.Join(rules, "|"))
	for _, name := range []string{ical.PropRecurrenceDates, ical.PropExceptionDates} {
		var dates []string
		for _, prop := range item.Props[name] {
			for _, value := range strings.Split(prop.Value, ",") {
				at, until, err := dateOccurrence(cal, &prop, strings.TrimSpace(value), 0)
				if err != nil {
					return "", false
				}
				dates = append(dates, at.UTC().Format(time.RFC3339)+"/"+until.UTC().Format(time.RFC3339))
			}
		}
		slices.Sort(dates)
		facts = append(facts, strings.Join(dates, ","))
	}
	status, _ := item.Props.Text(ical.PropStatus)
	facts = append(facts, strings.ToUpper(status), strconv.Itoa(itip.Sequence(item)))
	for _, name := range []string{ical.PropDateTimeStamp, ical.PropLastModified} {
		if shape.Props.Get(name) == nil {
			continue
		}
		prop := item.Props.Get(name)
		if prop == nil {
			return "", false
		}
		at, _, err := itip.Time(cal, prop)
		if err != nil {
			return "", false
		}
		facts = append(facts, at.UTC().Format(time.RFC3339))
	}
	return strings.Join(facts, "\n"), true
}

func definiteDAVRefusal(err error) bool {
	var refusal *davsave.StatusError
	return errors.Is(err, davsave.ErrConflict) || (errors.As(err, &refusal) && refusal.Code/100 == 4)
}

func (p *plugin) writePersonalSeriesSplit(ctx *alps.Context, client *caldav.Client, original *caldav.CalendarObject,
	source, destination, key string, past, future *ical.Calendar) (Saved, error) {
	mark := fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join([]string{source, destination, original.ETag, key}, "\x00"))))
	past.Props.SetText(seriesSplitProperty, mark)
	future.Props.SetText(seriesSplitProperty, mark)
	before, err := moveCalendarBytes(original.Data)
	if err != nil {
		return Saved{}, err
	}
	pastBytes, err := moveCalendarBytes(past)
	if err != nil {
		return Saved{}, err
	}
	futureBytes, err := moveCalendarBytes(future)
	if err != nil {
		return Saved{}, err
	}
	request := ctx.Request.Context()
	if err := request.Err(); err != nil {
		return Saved{}, err
	}
	// A browser that leaves during a split must not interrupt cleanup after
	// either write. Bound the detached write and verification phase.
	operation, cancel := context.WithTimeout(context.WithoutCancel(request), 15*time.Second)
	defer cancel()
	conn := p.requestConnection(ctx)
	sourceURL := davsave.URL(conn.url, source)
	destURL := davsave.URL(conn.url, destination)
	defer p.reports.invalidate(conn.cacheKey, source)
	defer p.reports.invalidate(conn.cacheKey, destination)
	destVersion, createErr := davsave.Create(operation, conn.client, destURL, ical.MIMEType, futureBytes)
	if createErr != nil && !errors.Is(createErr, davsave.ErrConflict) && definiteDAVRefusal(createErr) {
		return Saved{}, createErr
	}
	created, _ := client.GetCalendarObject(operation, destination)
	if createErr != nil || !davsave.Strong(destVersion) {
		// The operation marker distinguishes a successful retry from an
		// independently created copy, including when a response was lost.
		if !matchesMovedCalendar(created, futureBytes) {
			if errors.Is(createErr, davsave.ErrConflict) {
				return Saved{}, createErr
			}
			if createErr != nil || created == nil || created.Data == nil {
				return Saved{}, errSeriesSplitUnconfirmed
			}
			// The server created the copy but stored it changed, without an
			// ETag (RFC 4791 §5.3.4). It is the split's own while it holds the
			// occurrences and revision written, and the split goes on at the
			// version read. A copy another client has changed meanwhile is
			// neither split over nor removed: both objects stay.
			if !sameSplitCopy(operation, created.Data, future) {
				return Saved{}, errSplitCopyChanged
			}
		}
		destVersion = created.ETag
	}
	if created == nil || !davsave.Strong(destVersion) || !davsave.Same(created.ETag, destVersion) {
		if createErr == nil && davsave.Strong(destVersion) {
			_ = davsave.Delete(operation, conn.client, destURL, destVersion, nil)
		}
		return Saved{}, errSeriesSplitUnconfirmed
	}
	newSourceVersion, writeErr := davsave.Put(operation, conn.client, sourceURL, ical.MIMEType, pastBytes, original.ETag)
	storedSource, _ := client.GetCalendarObject(operation, source)
	storedDest, destReadErr := client.GetCalendarObject(operation, destination)
	sourceMoved := matchesMovedCalendar(storedSource, pastBytes) ||
		(writeErr == nil && davsave.Strong(newSourceVersion) && storedSource != nil && davsave.Same(storedSource.ETag, newSourceVersion))
	destPresent := storedDest != nil && davsave.Same(storedDest.ETag, destVersion)
	if sourceMoved && destPresent {
		return Saved{Path: destination, ETag: destVersion}, nil
	}
	var destinationMark string
	if storedDest != nil && storedDest.Data != nil {
		destinationMark, _ = storedDest.Data.Props.Text(seriesSplitProperty)
	}
	destGone := notFound(destReadErr) || (storedDest != nil && destinationMark != mark)
	if sourceMoved && destGone && davsave.Strong(storedSource.ETag) {
		// The destination can disappear or be replaced during the source
		// update. Restore the original only over our verified source split.
		_, _ = davsave.Put(operation, conn.client, sourceURL, ical.MIMEType, before, storedSource.ETag)
		return Saved{}, errSeriesSplitUnconfirmed
	}
	if storedSource == nil || storedSource.Data == nil || (!davsave.Same(storedSource.ETag, original.ETag) && !definiteDAVRefusal(writeErr)) {
		return Saved{}, errSeriesSplitUnconfirmed
	}
	currentMark, _ := storedSource.Data.Props.Text(seriesSplitProperty)
	if currentMark == mark {
		return Saved{}, errSeriesSplitUnconfirmed
	}
	if writeErr == nil {
		return Saved{}, errSeriesSplitUnconfirmed
	}
	// A conditional rollback can never delete a copy that another client
	// changed. Check for an already-completed deletion if its reply is lost.
	if err := davsave.Delete(operation, conn.client, destURL, destVersion, nil); err != nil {
		if _, readErr := client.GetCalendarObject(operation, destination); !notFound(readErr) {
			return Saved{}, errSeriesSplitUnconfirmed
		}
	}
	return Saved{}, writeErr
}
