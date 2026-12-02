package alpscaldav

import (
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/google/uuid"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav"
	"github.com/migadu/go-webdav/caldav"
)

// resolveDAVPath returns the URL path to use for a DAV object href. DAV servers
// return absolute hrefs (a full URL, or a path rooted at the server such as
// "/dav/calendars/..."), which already include any endpoint base path and must
// be used as-is. Only a relative href is joined onto the configured endpoint's
// base path. path.Join-ing an absolute href onto the base double-prefixes it
// (e.g. "/dav/dav/calendars/...") and 404s on any endpoint not mounted at "/".
func resolveDAVPath(base *url.URL, href string) string {
	if u, err := url.Parse(href); err == nil && u.IsAbs() {
		return u.Path
	}
	if strings.HasPrefix(href, "/") {
		return href
	}
	return path.Join(base.Path, href)
}

// mkcalendarBody is the MKCALENDAR request for a collection named name. Given
// components, it asks that the collection take only those (RFC 4791 sections
// 5.2.3 and 5.3.1); given none, the server decides.
func mkcalendarBody(name string, components []string) string {
	var comps strings.Builder
	if len(components) > 0 {
		comps.WriteString("\n      <C:supported-calendar-component-set>")
		for _, comp := range components {
			fmt.Fprintf(&comps, `<C:comp name="%s"/>`, xmlEscape(comp))
		}
		comps.WriteString("</C:supported-calendar-component-set>")
	}
	return fmt.Sprintf(`<?xml version="1.0" encoding="utf-8" ?>
<C:mkcalendar xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:set>
    <D:prop>
      <D:displayname>%s</D:displayname>%s
    </D:prop>
  </D:set>
</C:mkcalendar>`, xmlEscape(name), comps.String())
}

// xmlEscape returns s escaped for inclusion in XML character data.
func xmlEscape(s string) string {
	var b bytes.Buffer
	// xml.EscapeText only fails if the writer fails; a bytes.Buffer never does.
	_ = xml.EscapeText(&b, []byte(s))
	return b.String()
}

var (
	calendarDisplayNameProperty = xml.Name{Space: "DAV:", Local: "displayname"}
	calendarDescriptionProperty = xml.Name{Space: "urn:ietf:params:xml:ns:caldav", Local: "calendar-description"}
	calendarColorProperty       = xml.Name{Space: "http://apple.com/ns/ical/", Local: "calendar-color"}
)

// calendarUpdateBody omits unchanged properties and removes an explicitly
// cleared description. All changes go in one PROPPATCH.
func calendarUpdateBody(name, description, color *string) (string, []xml.Name) {
	var set strings.Builder
	var properties []xml.Name
	if name != nil {
		fmt.Fprintf(&set, "<D:displayname>%s</D:displayname>", xmlEscape(*name))
		properties = append(properties, calendarDisplayNameProperty)
	}
	if description != nil {
		properties = append(properties, calendarDescriptionProperty)
		if *description != "" {
			fmt.Fprintf(&set, "<C:calendar-description>%s</C:calendar-description>", xmlEscape(*description))
		}
	}
	if color != nil {
		fmt.Fprintf(&set, "<A:calendar-color>%s</A:calendar-color>", xmlEscape(*color))
		properties = append(properties, calendarColorProperty)
	}
	var body strings.Builder
	body.WriteString(xml.Header + `<D:propertyupdate xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:A="http://apple.com/ns/ical/">`)
	if set.Len() > 0 {
		fmt.Fprintf(&body, "<D:set><D:prop>%s</D:prop></D:set>", set.String())
	}
	if description != nil && *description == "" {
		body.WriteString("<D:remove><D:prop><C:calendar-description/></D:prop></D:remove>")
	}
	body.WriteString("</D:propertyupdate>")
	return body.String(), properties
}

type calendarUpdateMultiStatus struct {
	Responses []struct {
		Status    string `xml:"DAV: status"`
		Propstats []struct {
			Prop struct {
				Names []struct{ XMLName xml.Name } `xml:",any"`
			} `xml:"DAV: prop"`
			Status string `xml:"DAV: status"`
		} `xml:"DAV: propstat"`
	} `xml:"DAV: response"`
}

// calendarUpdateAnswered checks each property in a 207 Multi-Status response.
// A server can refuse one in a propstat while the overall status stays 207.
func calendarUpdateAnswered(resp *http.Response, method string, properties []xml.Name) error {
	if resp.StatusCode/100 != 2 {
		return fmt.Errorf("failed to update calendar via %s: %s", method, resp.Status)
	}
	if resp.StatusCode != http.StatusMultiStatus {
		return nil
	}
	var ms calendarUpdateMultiStatus
	if err := xml.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&ms); err != nil {
		return fmt.Errorf("failed to update calendar via %s: unreadable answer: %v", method, err)
	}
	named := make(map[xml.Name]string)
	var whole string
	for _, r := range ms.Responses {
		if r.Status != "" {
			whole = r.Status
		}
		for _, ps := range r.Propstats {
			for _, name := range ps.Prop.Names {
				named[name.XMLName] = ps.Status
			}
		}
	}
	for _, property := range properties {
		status := named[property]
		if status == "" {
			status = whole
		}
		if status == "" {
			return fmt.Errorf("failed to update calendar via %s: no status for %s", method, property.Local)
		}
		if code := statusLineCode(status); code/100 != 2 {
			return fmt.Errorf("failed to update calendar via %s: %s: %s", method, property.Local, status)
		}
	}
	return nil
}

// statusLineCode is the code in an HTTP status line such as
// "HTTP/1.1 403 Forbidden", or 0.
func statusLineCode(line string) int {
	fields := strings.Fields(line)
	if len(fields) < 2 {
		return 0
	}
	code, _ := strconv.Atoi(fields[1])
	return code
}

type CalendarData struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Path        string `json:"path"`
	// The colour the server holds for the calendar, as #rrggbb; none when it
	// holds none. See calendarColor.
	Color string `json:"color,omitempty"`
	// The components the calendar accepts, as the server states them; none
	// stated means all. Lets the calendar page leave out a task-only list.
	Components []string       `json:"components,omitempty"`
	Quota      *CalendarQuota `json:"quota,omitempty"`
	// An omitted value means the server did not confirm support for free/busy.
	IncludeInFreeBusy *bool `json:"includeInFreeBusy,omitempty"`
	// ReadOnly reports collections for which the server gives read access only.
	ReadOnly bool `json:"readOnly,omitempty"`
	// Delegated identifies a calendar discovered through the proxy profile.
	Delegated bool `json:"delegated,omitempty"`
}

// calendarColor is the colour a server holds for a calendar, as #rrggbb, or
// nothing when it holds none or one written another way.
//
// The property (calendar-color, in Apple's namespace) is free text. Clients
// write #rrggbb, or #rrggbbaa as Apple's do, with an opacity the page has no
// use for. The page writes the colour into a style, so only what is a colour
// is passed on.
func calendarColor(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	if !strings.HasPrefix(s, "#") {
		return ""
	}
	digits := s[1:]
	for _, r := range digits {
		if !strings.ContainsRune("0123456789abcdef", r) {
			return ""
		}
	}
	switch len(digits) {
	case 3, 4:
		return "#" + string([]byte{digits[0], digits[0], digits[1], digits[1], digits[2], digits[2]})
	case 6, 8:
		return "#" + digits[:6]
	}
	return ""
}

// listedCalendar is a calendar as the pages are told of it.
func listedCalendar(calendar caldav.Calendar) CalendarData {
	return CalendarData{
		Name:        calendar.Name,
		Description: calendar.Description,
		Path:        calendar.Path,
		Color:       calendarColor(calendar.Color),
		Components:  calendar.SupportedComponentSet,
		ReadOnly:    calendar.ReadOnly,
	}
}

type EventData struct {
	UID          string `json:"uid"`
	Summary      string `json:"summary"`
	Description  string `json:"description,omitempty"`
	Start        string `json:"start"`
	End          string `json:"end"`
	Path         string `json:"path"`
	CalendarPath string `json:"calendarPath"`
	Location     string `json:"location,omitempty"`
	RRule        string `json:"rrule,omitempty"`
	AllDay       bool   `json:"allDay"`
	Floating     bool   `json:"floating,omitempty"`
	// The editor gets a model only when it can express the whole RRULE.
	Repeat     *repeatRule `json:"repeat,omitempty"`
	RepeatZone string      `json:"repeatZone,omitempty"`
	// UTCRepeat enables explicit conversion of a series with a UTC anchor.
	UTCRepeat bool `json:"utcRepeat,omitempty"`
	// EventState is VEVENT STATUS. Status below is the attendee's PARTSTAT.
	EventState string `json:"eventState,omitempty"`
	// RecurrenceID is the occurrence's original date, floating time, or instant in the
	// resource named by Path, even when it has since been moved.
	RecurrenceID string `json:"recurrenceId,omitempty"`
	// Occurrence edits require a strong version and a personal or organized series.
	CanEditOccurrence bool `json:"canEditOccurrence,omitempty"`
	CanEditFollowing  bool `json:"canEditFollowing,omitempty"`
	// A versioned personal series can move an occurrence and later ones.
	CanMoveFollowing bool `json:"canMoveFollowing,omitempty"`
	// CanCancelOccurrence identifies a cancellation that uses meeting scheduling.
	CanCancelOccurrence bool `json:"canCancelOccurrence,omitempty"`
	CanCancelFollowing  bool `json:"canCancelFollowing,omitempty"`
	// A scoped read uses this to show the series rule after a conflict.
	SeriesMaster *EventData `json:"seriesMaster,omitempty"`
	// A response can change one occurrence of an invitation the attendee holds.
	CanRespondOccurrence bool `json:"canRespondOccurrence,omitempty"`
	SeriesDetailsOnly    bool `json:"seriesDetailsOnly,omitempty"`
	ReadOnly             bool `json:"readOnly,omitempty"`
	// ConferenceLink is the first attendee-facing web CONFERENCE. In an edit,
	// an empty string removes that entry and an omitted field leaves it alone.
	ConferenceLink *string `json:"conferenceLink,omitempty"`
	// EventURL is the separate iCalendar URL for general event details.
	EventURL string `json:"eventUrl,omitempty"`
	// Classification is the event's explicit iCalendar CLASS, when present.
	// In an edit, an empty string clears it and omission leaves it alone.
	Classification *string `json:"classification,omitempty"`
	// Reminders lists editable alarms. A save that omits it keeps every alarm.
	Reminders      []Reminder `json:"reminders,omitempty"`
	OtherReminders bool       `json:"otherReminders,omitempty"`
	// The version this was read at. An edit sends it back, and is refused
	// with 412 if the event has been saved elsewhere since.
	ETag string `json:"etag,omitempty"`
	// Organizer and Attendees are who a meeting involves. Role is the user's
	// part in it: "organizer", "attendee", or "" for an event of their own.
	// Status is their answer, when they are an attendee.
	Organizer *Person  `json:"organizer,omitempty"`
	Attendees []Person `json:"attendees,omitempty"`
	Role      string   `json:"role,omitempty"`
	Status    string   `json:"status,omitempty"`
	// Ended reports whether this event, series or independently cancellable
	// occurrence is over. ALPS suppresses notifications for past events.
	Ended bool `json:"ended,omitempty"`
}

// eventRequest is what the event editor sends.
type eventRequest struct {
	EventData
	Following bool `json:"following,omitempty"`
	// A new timed event can provide a named zone and wall-clock Start/End.
	TimeZone string `json:"timeZone,omitempty"`
	// A changed repeat rule from the event editor, converted in the stored zone.
	RepeatDraft *repeatRule `json:"repeatDraft,omitempty"`
	// ReplaceRepeat distinguishes removing the future rule from leaving it alone.
	ReplaceRepeat bool `json:"replaceRepeat,omitempty"`
	// ResolveFields names the fields picked from a draft after a conflict.
	// An ordinary save omits it.
	ResolveFields []string `json:"resolveFields,omitempty"`
	// Notify says whether to tell the guests about the change. Unsaid is
	// yes; a server that schedules tells them regardless.
	Notify *bool `json:"notify"`
	// Lang is the language to write the messages' readable text in.
	Lang string `json:"lang"`
}

func (req eventRequest) edits(field string) bool {
	return req.ResolveFields == nil || slices.Contains(req.ResolveFields, field)
}

func (req eventRequest) validateResolution(objectPath string) error {
	if req.ResolveFields == nil {
		return nil
	}
	if objectPath == "" || len(req.ResolveFields) == 0 {
		return alps.NewHTTPError(http.StatusBadRequest, "a conflict resolution requires an existing event and selected fields")
	}
	if !davsave.Strong(req.ETag) {
		return alps.NewHTTPError(http.StatusPreconditionRequired, "a conflict resolution requires a strong event version")
	}
	for _, field := range req.ResolveFields {
		switch field {
		case "summary", "location", "description", "time", "conferenceLink", "classification", "reminders":
		case "rrule":
			if req.RecurrenceID != "" && (!req.Following || !req.ReplaceRepeat) {
				return alps.NewHTTPError(http.StatusBadRequest, "an individual occurrence cannot change its repeat rule")
			}
		case "attendees":
			if req.RecurrenceID != "" && req.Following {
				return alps.NewHTTPError(http.StatusBadRequest, "a range edit cannot change the guests")
			}
		default:
			return alps.NewHTTPError(http.StatusBadRequest, "unknown event field %q", field)
		}
	}
	return nil
}

// eventSaved is what a save or delete of an event answers.
type eventSaved struct {
	OK string `json:"ok"`
	Saved
}

func parseObjectPath(s string) (string, error) {
	p, err := url.PathUnescape(s)
	if err != nil {
		err = fmt.Errorf("failed to parse path: %v", err)
		return "", alps.NewHTTPError(http.StatusBadRequest, err)
	}
	return p, nil
}

func eventDataFor(co *caldav.CalendarObject, item *ical.Component) EventData {
	event := ical.Event{Component: item}

	summary, _ := event.Props.Text(ical.PropSummary)
	description, _ := event.Props.Text(ical.PropDescription)
	uid, _ := event.Props.Text(ical.PropUID)
	location, _ := event.Props.Text(ical.PropLocation)
	conferenceLink, eventURL := eventLinks(event.Props)
	eventState, _ := event.Props.Text(ical.PropStatus)
	eventState = strings.ToLower(eventState)
	switch eventState {
	case "confirmed", "tentative", "cancelled":
	default:
		eventState = ""
	}

	var rrule string
	if prop := event.Props.Get(ical.PropRecurrenceRule); prop != nil {
		rrule = prop.Value
	}

	// Through the calendar's own VTIMEZONEs: a meeting from Outlook names its
	// zone the Windows way, which DateTimeStart cannot read, and it came out
	// as the year 1.
	start, end, _, _ := itemTimes(co.Data, event.Component)
	floating := floatingTime(event.Props.Get(ical.PropDateTimeStart))
	reminders, otherReminders := remindersOf(item)
	repeat, _ := readRepeatRule(co.Data, item)

	data := EventData{
		UID:            uid,
		Summary:        summary,
		Description:    description,
		Location:       location,
		ConferenceLink: conferenceLink,
		EventURL:       eventURL,
		RRule:          rrule,
		Repeat:         repeat,
		RepeatZone:     repeatRuleZone(item.Props.Get(ical.PropDateTimeStart)),
		AllDay:         eventIsAllDay(&event),
		Floating:       floating,
		EventState:     eventState,
		Start:          eventTimeString(start, floating),
		End:            eventTimeString(end, floating),
		Path:           co.Path,
		CalendarPath:   "", // populated later
		ETag:           co.ETag,
		Reminders:      reminders,
		OtherReminders: otherReminders,
	}
	if classification := eventClassification(event.Props); classification != "" {
		data.Classification = &classification
	}
	return data
}

func eventClassification(props ical.Props) string {
	value, _ := props.Text(ical.PropClass)
	if standard := standardEventClassification(value); standard != "" {
		return standard
	}
	return value
}

func standardEventClassification(value string) string {
	upper := strings.ToUpper(value)
	switch upper {
	case "PUBLIC", "PRIVATE", "CONFIDENTIAL":
		return upper
	}
	return ""
}

func listedEvent(co *caldav.CalendarObject, item *ical.Component, calendar caldav.Calendar, acct *schedulingAccount, isEnded bool) EventData {
	event := eventDataFor(co, item)
	event.CalendarPath = calendar.Path
	event.ReadOnly = calendar.ReadOnly || co.ReadOnly
	event.Organizer, event.Attendees, event.Role, event.Status = meetingOf(item, acct).people()
	if event.Role == "organizer" && acct.server {
		addGuestSchedulingStatuses(item, acct, event.Attendees)
		// Only an event on its own can be sent again, never one occurrence.
		// resendMaster reads every component of the object, and a listing
		// lists each occurrence an override or a range supplies, so only an
		// event without a RECURRENCE-ID asks: once per object.
		if !event.ReadOnly && !isEnded && davsave.Strong(co.ETag) && item.Props.Get(ical.PropRecurrenceID) == nil && resendMaster(co.Data) == item {
			guests := resendGuests(item, acct)
			for i := range event.Attendees {
				event.Attendees[i].CanResend = guests[event.Attendees[i].Email] != nil
			}
		}
	}
	event.Ended = isEnded
	event.UTCRepeat = utcRepeat(item)
	event.SeriesDetailsOnly = !event.ReadOnly && item.Props.Get(ical.PropRecurrenceID) == nil && len(co.Data.Events()) > 1 &&
		(event.Role == "organizer" && davsave.Strong(co.ETag) && item == ownedMeetingSeries(co.Data, acct) ||
			item == othersMeetingSeries(co.Data, acct))
	return event
}

// eventIsAllDay reports whether an event is date-based ("all day") rather than
// timed.
//
// It is the server's to say, from the property itself, because the client cannot
// tell: Start and End reach it as RFC 3339 instants, and the frontend used to
// guess all-day from a UTC-midnight suffix. That guess is why the write path
// stored all-day events as UTC-midnight DATE-TIMEs, which every other CalDAV
// client reads as a timed event starting at midnight UTC: the evening before,
// anywhere west of Greenwich.
//
// A VALUE=DATE start is all-day by definition, and so is a start with no VALUE
// parameter but a date's length, which is how go-ical's own DateTime reads it.
// The UTC-midnight pair is still accepted so that the events alps has already
// written in that shape keep showing as all-day; a timed event that genuinely
// runs from one UTC midnight to another is misread exactly as it was before.
func eventIsAllDay(event *ical.Event) bool {
	start := event.Props.Get(ical.PropDateTimeStart)
	if start == nil {
		return false
	}
	switch start.ValueType() {
	case ical.ValueDate:
		return true
	case ical.ValueDefault:
		if len(start.Value) == len("20060102") {
			return true
		}
	}
	end := event.Props.Get(ical.PropDateTimeEnd)
	return end != nil && isUTCMidnight(start.Value) && isUTCMidnight(end.Value)
}

// dateOf is t's calendar date, at midnight in t's own location.
func dateOf(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, t.Location())
}

func isUTCMidnight(value string) bool {
	return len(value) == len("20060102T150405Z") && strings.HasSuffix(value, "T000000Z")
}

// setEventTimes writes DTSTART and DTEND, as DATE values for an all-day event.
//
// The all-day date is the UTC calendar date of the instant the client sent,
// which the frontend builds as UTC midnight of the day the user picked. A
// timed edit writes the requested instant in each property's existing zone.
//
// DTEND is exclusive, so an all-day event ends on the day after its last at
// the earliest. Written on its first day instead, it lasts no time at all, and
// calendars draw it on no day.
func setEventTimes(cal *ical.Calendar, event *ical.Event, start, end time.Time, allDay bool) error {
	if allDay {
		first := dateOf(start.UTC())
		after := dateOf(end.UTC())
		if !after.After(first) {
			after = first.AddDate(0, 0, 1)
		}
		event.Props.SetDate(ical.PropDateTimeStart, first)
		event.Props.SetDate(ical.PropDateTimeEnd, after)
		event.Props.Del(ical.PropDuration)
		return nil
	}
	if cal != nil && event.Props.Get(ical.PropDateTimeEnd) == nil {
		oldStart, oldEnd, _, _ := itemTimes(cal, event.Component)
		if !eventIsAllDay(event) && oldStart.Equal(start) && oldEnd.Equal(end) {
			// An unchanged time can keep its DURATION or implicit end.
			// A repeating event's DURATION can change with the clock.
			return nil
		}
	}
	if err := setEventTime(cal, event.Props, ical.PropDateTimeStart, start); err != nil {
		return err
	}
	if err := setEventTime(cal, event.Props, ical.PropDateTimeEnd, end); err != nil {
		return err
	}
	event.Props.Del(ical.PropDuration)
	return nil
}

func setEventTime(cal *ical.Calendar, props ical.Props, name string, instant time.Time) error {
	stored := props.Get(name)
	zoneSource := stored
	if zoneSource == nil && name == ical.PropDateTimeEnd {
		// An event written with DURATION instead can have only a zoned
		// DTSTART. Write the new DTEND in the same zone.
		zoneSource = props.Get(ical.PropDateTimeStart)
	}
	tzid := ""
	if zoneSource != nil {
		tzid = zoneSource.Params.Get(ical.ParamTimezoneID)
	}
	if floatingTime(zoneSource) {
		prop := ical.NewProp(name)
		if stored != nil {
			*prop = *stored
		}
		prop.Value = instant.Format(eventWallTime)
		props.Set(prop)
		return nil
	}
	if tzid == "" {
		props.SetDateTime(name, instant.UTC())
		return nil
	}
	instant = instant.Truncate(time.Second)
	if stored != nil {
		if previous, _, err := itip.Time(cal, stored); err == nil && previous.Equal(instant) {
			return nil
		}
	}
	local, ok := itip.ZonedTime(cal, instant, tzid)
	if !ok {
		return alps.NewHTTPError(http.StatusBadRequest, "the event time zone could not be resolved")
	}
	prop := ical.NewProp(name)
	prop.Params.Set(ical.ParamTimezoneID, tzid)
	prop.Value = local.Format("20060102T150405")
	// A local date-time names the first instant in a repeated hour. Do
	// not change the requested instant by writing the second under it.
	if resolved, _, err := itip.Time(cal, prop); err != nil || !resolved.Equal(instant) {
		return alps.NewHTTPError(http.StatusBadRequest, "the event time is ambiguous in its time zone")
	}
	props.Set(prop)
	return nil
}

func eventEditorTimes(req eventRequest) (time.Time, time.Time, error) {
	if !req.edits("time") {
		return time.Time{}, time.Time{}, nil
	}
	if req.TimeZone != "" {
		return newEventTimes(req)
	}
	layout := time.RFC3339
	if req.Floating {
		layout = wireWallTime
	}
	start, err := time.Parse(layout, req.Start)
	if err != nil {
		return time.Time{}, time.Time{}, alps.NewHTTPError(http.StatusBadRequest, "invalid start date format")
	}
	end, err := time.Parse(layout, req.End)
	if err != nil {
		return time.Time{}, time.Time{}, alps.NewHTTPError(http.StatusBadRequest, "invalid end date format")
	}
	if start.After(end) {
		return time.Time{}, time.Time{}, alps.NewHTTPError(http.StatusBadRequest, "event start is after its end")
	}
	return start, end, nil
}

func applyEventEdit(cal *ical.Calendar, event *ical.Event, start, end time.Time, req eventRequest) error {
	if req.edits("time") {
		if req.TimeZone != "" {
			event.Props.SetDateTime(ical.PropDateTimeStart, start)
			event.Props.SetDateTime(ical.PropDateTimeEnd, end)
		} else if !sameRecurringTimes(cal, event, start, end, req) {
			if err := setEventTimes(cal, event, start, end, req.AllDay); err != nil {
				return err
			}
		}
	}
	event.Props.SetDateTime(ical.PropDateTimeStamp, time.Now().UTC())
	return applyEventDetails(event, req)
}

func applyEventDetails(event *ical.Event, req eventRequest) error {
	if req.edits("summary") {
		event.Props.SetText(ical.PropSummary, req.Summary)
	}
	if req.edits("reminders") && req.Reminders != nil {
		if err := replaceReminders(event.Component, req.Reminders); err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
	}
	if req.edits("description") {
		setTextProp(event.Component, ical.PropDescription, strings.ReplaceAll(req.Description, "\r", ""))
	}
	if req.edits("location") {
		setTextProp(event.Component, ical.PropLocation, req.Location)
	}
	if req.edits("classification") && req.Classification != nil {
		switch class := *req.Classification; {
		case class == "":
			event.Props.Del(ical.PropClass)
		case class == eventClassification(event.Props):
			// A client can send back the classification it was given.
		default:
			standard := standardEventClassification(class)
			if standard == "" {
				return alps.NewHTTPError(http.StatusBadRequest, "invalid event classification")
			}
			event.Props.SetText(ical.PropClass, standard)
		}
	}
	return nil
}

func checkSeriesAnchor(cal *ical.Calendar, event *ical.Event, start, end time.Time, req eventRequest) error {
	oldStart, oldEnd, _, _ := itemTimes(cal, event.Component)
	var oldRule string
	if rule := event.Props.Get(ical.PropRecurrenceRule); rule != nil {
		oldRule = rule.Value
	}
	changedTime := req.edits("time") && (!start.Equal(oldStart) || !end.Equal(oldEnd) || req.AllDay != eventIsAllDay(event))
	changedRule := req.edits("rrule") && (req.RRule != oldRule || req.RepeatDraft != nil)
	// Guests would make a personal series a meeting. A meeting's own
	// guests can change: its excluded dates reach them unchanged.
	newGuests := req.edits("attendees") && len(req.Attendees) != 0 && personalSeries(cal) != nil
	if changedTime || changedRule || newGuests {
		return errSeriesExceptions
	}
	return nil
}

// errSeriesExceptions refuses a change to a series' times, rule or guests
// that its exceptions, which name occurrences by their original start,
// would no longer follow.
var errSeriesExceptions = alps.NewHTTPError(http.StatusConflict, "the series has individual occurrences whose times or guests would change")

func sameRecurringTimes(cal *ical.Calendar, event *ical.Event, start, end time.Time, req eventRequest) bool {
	original := event.Props.Get(ical.PropRecurrenceRule)
	if cal == nil || original == nil || original.Value != req.RRule || req.RepeatDraft != nil || req.AllDay != eventIsAllDay(event) {
		return false
	}
	// The stored time representation and an imported RRULE may depend on
	// each other, for example a floating DTSTART and its floating UNTIL.
	oldStart, oldEnd, _, ok := itemTimes(cal, event.Component)
	return ok && oldStart.Equal(start) && oldEnd.Equal(end)
}

// errChangedElsewhere answers a save made against a version that is no longer
// the stored one: most often the user's own phone saved the object while it
// was open here.
var errChangedElsewhere = alps.NewHTTPError(http.StatusPreconditionFailed, "changed elsewhere since it was opened")

// errGone answers a write to an object that is no longer stored: most often
// deleted on another device since the page read it.
var errGone = alps.NewHTTPError(http.StatusNotFound, "deleted elsewhere since it was read")

// refusalStatus is the status a CalDAV server's 4xx refusal is answered
// with. A server turning the account's DAV credentials down (401, 407)
// refuses like one that forbids the change (403), as availabilityStatus
// reads it too. Passed on, a 401 told the browser that its ALPS session had
// ended, and signed the user out; Chrome fails a request outright on a 407
// from anything but a proxy.
func refusalStatus(code int) int {
	switch code {
	case http.StatusUnauthorized, http.StatusProxyAuthRequired:
		return http.StatusForbidden
	}
	return code
}

// notFound reports whether err is the CalDAV server answering 404.
func notFound(err error) bool {
	var refused *webdav.HTTPError
	return errors.As(err, &refused) && refused.Code == http.StatusNotFound
}

// deleteFailed answers a delete the CalDAV server did not carry out. An event
// or a task already gone is not one: davsave.Delete takes it as deleted, since
// that is what was asked for, and a second click or a delete made on another
// device no longer reads as a failure. (A calendar gone from the user's list
// is refused before that, by requireCalendarPath.) A refusal keeps its status,
// so the browser can tell a read-only calendar (403) or a version conflict
// (409, 412) from an outage; anything else is an internal error.
func deleteFailed(what string, err error) error {
	if errors.Is(err, davsave.ErrConflict) {
		return errChangedElsewhere
	}
	var refused *davsave.StatusError
	if errors.As(err, &refused) {
		switch refused.Code {
		case http.StatusForbidden:
			return alps.NewHTTPError(http.StatusForbidden, "the server does not allow deleting it")
		case http.StatusConflict:
			return alps.NewHTTPError(http.StatusConflict, "the server cannot delete it as it is")
		}
	}
	return fmt.Errorf("failed to delete %s: %w", what, err)
}

// putCalendar writes cal to objectPath, conditional on etag when there is one,
// and returns the ETag of the version written.
func (p *plugin) putCalendar(ctx *alps.Context, c *caldav.Client, objectPath string, cal *ical.Calendar, etag string) (string, error) {
	var buf bytes.Buffer
	if err := ical.NewEncoder(&buf).Encode(cal); err != nil {
		return "", fmt.Errorf("failed to encode calendar object: %v", err)
	}
	conn := p.requestConnection(ctx)
	target := davsave.URL(conn.url, objectPath)
	newETag, err := davsave.Put(ctx.Request.Context(), conn.client, target, ical.MIMEType, buf.Bytes(), etag)
	// An unsuccessful write may also mean the remote copy changed. Force a
	// fresh report for the collection after a write attempt.
	p.reports.invalidate(conn.cacheKey, resolveDAVPath(conn.url, objectPath))
	if errors.Is(err, davsave.ErrConflict) {
		return "", errChangedElsewhere
	}
	if err != nil {
		return "", fmt.Errorf("failed to put calendar object: %v", err)
	}
	if newETag == "" {
		// Withheld (see davsave.Put). Read back, or the next save from the same
		// editor would carry no version to be checked against.
		if fresh, err := c.GetCalendarObject(ctx.Request.Context(), objectPath); err == nil {
			newETag = fresh.ETag
		}
	}
	return newETag, nil
}

func (p *plugin) deleteCalendarResource(ctx *alps.Context, href, etag string, header http.Header) error {
	conn := p.requestConnection(ctx)
	target := davsave.URL(conn.url, href)
	err := davsave.Delete(ctx.Request.Context(), conn.client, target, etag, header)
	p.reports.invalidate(conn.cacheKey, resolveDAVPath(conn.url, href))
	return err
}

func registerRoutes(p *plugin) {
	p.addRoute(http.MethodGet, "/calendar/calendars/{path}/export", p.exportCalendar)
	p.addRoute(http.MethodPost, "/calendar/calendars/{path}/import", p.importCalendar)
	p.addRoute(http.MethodGet, "/calendar/calendars/{path}/sharing", p.calendarSharing)
	p.addRoute(http.MethodPut, "/calendar/calendars/{path}/sharing", p.calendarSharing)
	p.addRoute(http.MethodGet, "/calendar/linked-event", p.linkedEvent)
	p.addRoute(http.MethodGet, "/calendar/storage/items", p.largestCalendarItems)
	p.addRoute(http.MethodPost, "/calendar/availability", p.guestAvailability)
	p.addRoute(http.MethodGet, "/calendar/directory", p.searchGuestDirectory)
	p.addRoute(http.MethodGet, "/calendar/push", p.calendarPushSupport)
	p.addRoute(http.MethodPost, "/calendar/push", p.registerCalendarPush)
	p.addRoute(http.MethodGet, "/calendar/calendars", func(ctx *alps.Context) error {
		c, home, calendars, err := p.clientWithHomeEntry(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		conn := p.requestConnection(ctx)
		release, err := p.calendarOrderLocks.lock(ctx.Request.Context(), conn.cacheKey)
		if err != nil {
			return err
		}
		properties, _ := readCalendarProperties(ctx.Request.Context(), conn, home.path)
		release()
		orderListedCalendars(calendars, properties.ranks)
		calendars, delegated, complete := p.appendDelegatedCalendars(ctx.Request.Context(), conn, c, home, calendars)

		// An empty home is listed as [], not null, which the page cannot filter.
		calDatas := []CalendarData{}
		for _, calendar := range calendars {
			data := listedCalendar(calendar)
			path := normalizeDAVPath(calendar.Path)
			data.Delegated = delegated[path]
			if value, known := properties.freeBusy[path]; known {
				data.IncludeInFreeBusy = &value
			}
			data.Quota = properties.quotas[path]
			calDatas = append(calDatas, data)
		}

		response := map[string]interface{}{
			"calendars": calDatas,
			// Who sends invitations and replies: "server" or "email".
			"scheduling": p.scheduling(ctx, c).mode(),
		}
		homePath := normalizeDAVPath(resolveDAVPath(conn.url, home.path))
		if quota := properties.quotas[homePath]; quota != nil {
			response["quota"] = quota
		}
		if !complete {
			// Some delegated calendars may be missing. The page forgets a
			// hidden calendar that is not listed, and must not on this read.
			response["partial"] = true
		}
		return ctx.JSON(http.StatusOK, response)
	})

	p.addRoute(http.MethodPut, "/calendar/calendars/order", p.calendarOrder)
	p.addRoute(http.MethodPut, "/calendar/calendars/{path}/free-busy", p.updateCalendarFreeBusy)

	p.addRoute(http.MethodPost, "/calendar/calendars", func(ctx *alps.Context) error {
		var req struct {
			Name string `json:"name"`
			// Components, when given, is all the new collection takes, out of
			// VEVENT and VTODO. The Tasks tab makes its lists for VTODO alone,
			// so a list does not also show on the Calendar tab as an empty
			// calendar. None given leaves it to the server.
			Components []string `json:"components"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		if req.Name == "" {
			return alps.NewHTTPError(http.StatusBadRequest, "Calendar name is required")
		}
		for _, comp := range req.Components {
			if comp != ical.CompEvent && comp != ical.CompToDo {
				return alps.NewHTTPError(http.StatusBadRequest, "Unknown calendar component")
			}
		}

		_, homeSet, _, err := p.clientWithHomeSet(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		newID := uuid.New().String()
		newPath := path.Join(homeSet, newID) + "/"

		targetURL := *p.requestConnection(ctx).url
		targetURL.Path = resolveDAVPath(p.requestConnection(ctx).url, newPath)
		if !strings.HasSuffix(targetURL.Path, "/") {
			targetURL.Path += "/"
		}

		hc := p.httpClient(ctx)

		send := func(method, xmlPayload string) (*http.Response, error) {
			httpReq, err := http.NewRequestWithContext(ctx.Request.Context(), method, targetURL.String(), strings.NewReader(xmlPayload))
			if err != nil {
				return nil, err
			}
			httpReq.Header.Set("Content-Type", "application/xml; charset=utf-8")
			resp, err := hc.Do(httpReq)
			if err != nil {
				return nil, err
			}
			resp.Body.Close()
			return resp, nil
		}
		// create sends the MKCALENDAR, or the same body as a POST to a server
		// that has no MKCALENDAR.
		create := func(xmlPayload string) (*http.Response, error) {
			resp, err := send("MKCALENDAR", xmlPayload)
			if err != nil || (resp.StatusCode != http.StatusMethodNotAllowed && resp.StatusCode != http.StatusNotImplemented) {
				return resp, err
			}
			return send("POST", xmlPayload)
		}

		resp, err := create(mkcalendarBody(req.Name, req.Components))
		// A server that will not restrict what a collection takes refuses the
		// whole MKCALENDAR with 403 (RFC 4791 section 5.3.1). A list that takes
		// events as well is still a list, so it is made without the restriction.
		if err == nil && resp.StatusCode == http.StatusForbidden && len(req.Components) > 0 {
			resp, err = create(mkcalendarBody(req.Name, nil))
		}
		if err != nil {
			return err
		}
		if resp.StatusCode/100 != 2 {
			return fmt.Errorf("failed to create calendar via %s: %s", resp.Request.Method, resp.Status)
		}

		return ctx.JSON(http.StatusOK, map[string]string{"ok": "true", "path": newPath})
	})

	p.addRoute(http.MethodPatch, "/calendar/calendars/{path}", func(ctx *alps.Context) error {
		var req struct {
			Name        *string `json:"name"`
			Description *string `json:"description"`
			Color       *string `json:"color"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		if req.Name != nil && *req.Name == "" {
			return alps.NewHTTPError(http.StatusBadRequest, "Calendar name is required")
		}
		if req.Name == nil && req.Description == nil && req.Color == nil {
			return alps.NewHTTPError(http.StatusBadRequest, "Calendar name, description or color is required")
		}
		if req.Color != nil {
			color := calendarColor(*req.Color)
			if color == "" {
				return alps.NewHTTPError(http.StatusBadRequest, "Invalid calendar color")
			}
			req.Color = &color
		}

		calPath, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}

		_, calendars, err := p.clientWithCalendars(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		// Collection metadata belongs on a calendar in the user's listing.
		calPath, err = requireCalendarPath(calPath, calendars)
		if err != nil {
			return err
		}

		targetURL := *p.requestConnection(ctx).url
		targetURL.Path = resolveDAVPath(p.requestConnection(ctx).url, calPath)
		if !strings.HasSuffix(targetURL.Path, "/") {
			targetURL.Path += "/"
		}

		xmlPayload, properties := calendarUpdateBody(req.Name, req.Description, req.Color)

		hc := p.httpClient(ctx)

		httpReq, err := http.NewRequestWithContext(ctx.Request.Context(), "PROPPATCH", targetURL.String(), strings.NewReader(xmlPayload))
		if err != nil {
			return err
		}
		httpReq.Header.Set("Content-Type", "application/xml; charset=utf-8")

		resp, err := hc.Do(httpReq)
		if err != nil {
			return err
		}
		defer resp.Body.Close()

		if resp.StatusCode == http.StatusMethodNotAllowed || resp.StatusCode == http.StatusNotImplemented {
			httpReq, err = http.NewRequestWithContext(ctx.Request.Context(), "POST", targetURL.String(), strings.NewReader(xmlPayload))
			if err != nil {
				return err
			}
			httpReq.Header.Set("Content-Type", "application/xml; charset=utf-8")
			resp2, err := hc.Do(httpReq)
			if err != nil {
				return err
			}
			defer resp2.Body.Close()
			if err := calendarUpdateAnswered(resp2, "POST", properties); err != nil {
				return err
			}
		} else if err := calendarUpdateAnswered(resp, "PROPPATCH", properties); err != nil {
			return err
		}

		return ctx.JSON(http.StatusOK, map[string]string{"ok": "true"})
	})

	p.addRoute(http.MethodDelete, "/calendar/calendars/{path}", func(ctx *alps.Context) error {
		calPath, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}

		_, calendars, err := p.clientWithCalendars(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		// Must BE one of the user's calendars. A DELETE takes children with it,
		// so an unconstrained path here deletes whatever collection it names.
		calPath, err = requireCalendarPath(calPath, calendars)
		if err != nil {
			return err
		}

		if strings.HasSuffix(calPath, "/default") || strings.HasSuffix(calPath, "/default/") || calPath == "default" {
			return alps.NewHTTPError(http.StatusBadRequest, "Cannot delete the default calendar")
		}

		// davsave.Delete rather than go-webdav's RemoveAll, whose error keeps
		// the server's status in a type nothing outside go-webdav can read:
		// see deleteFailed.
		err = p.deleteCalendarResource(ctx, calPath, "", nil)
		if err != nil {
			return deleteFailed("calendar", err)
		}

		return ctx.JSON(http.StatusOK, map[string]string{"ok": "true"})
	})

	p.addRoute(http.MethodGet, "/calendar/events", func(ctx *alps.Context) error {
		startStr := ctx.QueryParam("start")
		endStr := ctx.QueryParam("end")
		queryStr := ctx.QueryParam("query")
		searchStart := ctx.QueryParam("search_start")
		searchEnd := ctx.QueryParam("search_end")
		searchAll := ctx.QueryParam("search_all") == "1"
		// An older page can remain open through a server upgrade. It
		// expects each master with its RRULE and expands it itself.
		wantInstances := ctx.QueryParam("instances") == "1"

		var start, end time.Time
		var err error
		searchZone := time.UTC

		if searchAll {
			if strings.TrimSpace(queryStr) == "" || !wantInstances || searchStart != "" || searchEnd != "" {
				return alps.NewHTTPError(http.StatusBadRequest, "invalid all-date calendar search")
			}
			if zone := ctx.QueryParam("search_tz"); zone != "" {
				searchZone, err = time.LoadLocation(zone)
				if err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, "invalid calendar search time zone")
				}
			}
		} else if queryStr != "" && (searchStart != "" || searchEnd != "") {
			first, firstErr := time.Parse(time.RFC3339, searchStart)
			last, lastErr := time.Parse(time.RFC3339, searchEnd)
			// Up to 366 local dates inclusive, with room for an offset
			// change between their midnight boundaries.
			if firstErr != nil || lastErr != nil || first.IsZero() || !last.After(first) || last.Sub(first) > 367*24*time.Hour {
				return alps.NewHTTPError(http.StatusBadRequest, "invalid calendar search dates")
			}
			start, end = first, last
		} else if queryStr != "" {
			// Older clients send view bounds but no search bounds.
			now := clock()
			start = now.AddDate(0, -3, 0) // 3 months back
			end = now.AddDate(0, 3, 0)    // 3 months forward
		} else {
			if startStr != "" {
				start, err = time.Parse(time.RFC3339, startStr)
				if err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, "invalid start date format")
				}
			} else {
				now := time.Now()
				start = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
			}

			if endStr != "" {
				end, err = time.Parse(time.RFC3339, endStr)
				if err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, "invalid end date format")
				}
			} else {
				end = start.AddDate(0, 1, 0)
			}
		}

		wallStart, wallEnd := start, end
		reportStart, reportEnd := start, end
		wallFirst, wallLast := ctx.QueryParam("wall_start"), ctx.QueryParam("wall_end")
		hasWallBounds := wallFirst != "" || wallLast != ""
		if hasWallBounds {
			if searchAll {
				return alps.NewHTTPError(http.StatusBadRequest, "calendar wall bounds require a date range")
			}
			var firstErr, lastErr error
			wallStart, firstErr = time.Parse(wireWallTime, wallFirst)
			wallEnd, lastErr = time.Parse(wireWallTime, wallLast)
			if firstErr != nil || lastErr != nil || !wallEnd.After(wallStart) ||
				wallStart.Sub(start).Abs() > 24*time.Hour || wallEnd.Sub(end).Abs() > 24*time.Hour {
				return alps.NewHTTPError(http.StatusBadRequest, "invalid calendar wall-clock bounds")
			}
			// A server may use its collection's zone to match floating times.
			// Fetch that overlap, then clip objects to the requested local window.
			reportStart = wallStart.Add(-14 * time.Hour)
			reportEnd = wallEnd.Add(12 * time.Hour)
			if start.Before(reportStart) {
				reportStart = start
			}
			if end.After(reportEnd) {
				reportEnd = end
			}
		}
		poll := p.reports.begin(p.requestConnection(ctx).cacheKey)
		c, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}
		p.reports.observe(poll, calendars)
		filter := calendarReportFilter{component: ical.CompEvent, start: reportStart, end: reportEnd}

		var events []EventData
		series := make(map[string]EventData)
		failedCalendars := 0
		acct := p.scheduling(ctx, c)
		listedAt := clock()
		localNow := listedAt.In(searchZone)
		localDate := time.Date(localNow.Year(), localNow.Month(), localNow.Day(), 0, 0, 0, 0, time.UTC)
		localClock := time.Date(localNow.Year(), localNow.Month(), localNow.Day(),
			localNow.Hour(), localNow.Minute(), localNow.Second(), localNow.Nanosecond(), time.UTC)
		qLower := strings.ToLower(queryStr)
		for _, calendar := range calendars {
			if !holdsComponent(calendar, ical.CompEvent) {
				continue
			}
			calendarObjects, err := p.reports.query(ctx.Request.Context(), c, poll, calendar, filter)
			if err != nil {
				failedCalendars++
				ctx.Logger().Printf("caldav: failed to query calendar %q: %v", calendar.Path, err)
				continue
			}

			incomplete := false
			for _, co := range calendarObjects {
				master := itip.Master(co.Data)
				if master == nil || master.Name != ical.CompEvent {
					continue
				}
				isEnded := eventSeriesEnded(ctx.Request.Context(), co.Data, master, listedAt)
				event := listedEvent(&co, master, calendar, acct, isEnded)
				from, until := start, end
				if event.Floating || event.AllDay {
					from, until = wallStart, wallEnd
				}
				recurring := isRecurringEvent(co.Data, master)
				if !wantInstances || !recurring {
					if hasWallBounds && !recurring {
						first, last, _, ok := itemTimes(co.Data, master)
						if !ok || !eventOverlaps(first, last, from, until) {
							continue
						}
					}
					if componentMatches(master, qLower) {
						events = append(events, event)
					}
					continue
				}

				var instances []eventOccurrence
				var err error
				if searchAll {
					at := listedAt
					if event.AllDay {
						at = localDate
					} else if event.Floating {
						at = localClock
					}
					var match eventOccurrence
					match, err = matchingOccurrence(ctx.Request.Context(), co.Data, master, at, qLower)
					if match.item != nil {
						instances = []eventOccurrence{match}
					}
				} else {
					instances, err = occurrences(ctx.Request.Context(), co.Data, master, from, until)
				}
				if err != nil {
					incomplete = true
					ctx.Logger().Printf("caldav: failed to expand recurring event %q: %v", co.Path, err)
					continue
				}
				writable := !calendar.ReadOnly && !co.ReadOnly && davsave.Strong(co.ETag)
				canEditOccurrence := writable && personalSeries(co.Data) != nil
				canMoveFollowing := canEditOccurrence && movablePersonalSeries(co.Data) != nil
				canCancelOccurrence := writable && !canEditOccurrence && ownedMeetingSeries(co.Data, acct) != nil
				serverRange := canCancelOccurrence && acct.server && serverRangeAvailable(ctx.Request.Context(), co.Data, master, instances)
				canRespondOccurrence := writable && event.Role == "attendee" && occurrenceSeries(co.Data) != nil
				for _, instance := range instances {
					visible := event
					if instance.item != master {
						visible = listedEvent(&co, instance.item, calendar, acct, isEnded)
					}
					if !componentMatches(instance.item, qLower) {
						continue
					}
					visible.RecurrenceID = instance.key
					override := instance.override
					rangeAnchor := override != nil && override.Params.Get(ical.ParamRange) != ""
					visible.CanEditOccurrence = (canEditOccurrence || canCancelOccurrence) && !rangeAnchor
					visible.CanEditFollowing = (canEditOccurrence || (canCancelOccurrence && !acct.server)) && (override == nil || rangeAnchor) ||
						serverRange && (instance.item == master || explicitRange(instance.item) != "")
					visible.CanCancelOccurrence = canCancelOccurrence && !rangeAnchor
					visible.CanCancelFollowing = canCancelOccurrence
					if canCancelOccurrence {
						visible.Ended = !instance.end.After(listedAt)
					}
					visible.CanMoveFollowing = canMoveFollowing
					visible.CanRespondOccurrence = canRespondOccurrence && visible.Role == "attendee" && !rangeAnchor
					visible.Start = eventTimeString(instance.start, visible.Floating)
					visible.End = eventTimeString(instance.end, visible.Floating)
					visible.RRule = ""
					visible.Repeat = nil
					visible.RepeatZone = ""
					visible.UTCRepeat = false
					events = append(events, visible)
					if master.Props.Get(ical.PropRecurrenceID) == nil {
						series[co.Path] = event
					}
				}
			}
			if incomplete {
				failedCalendars++
			}
		}

		return ctx.JSON(http.StatusOK, map[string]interface{}{
			"events":          events,
			"series":          series,
			"failedCalendars": failedCalendars,
		})
	})

	// A conflict review reads the specific object, even if the latest edit
	// moved it outside the calendar's current listing range.
	p.addRoute(http.MethodGet, "/calendar/events/{path}", func(ctx *alps.Context) error {
		objectPath, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}
		c, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}
		objectPath, err = requireReadableCalendarObjectPath(objectPath, calendars)
		if err != nil {
			return err
		}
		co, err := c.GetCalendarObject(ctx.Request.Context(), objectPath)
		if err != nil {
			if notFound(err) {
				return errGone
			}
			return fmt.Errorf("failed to get CalDAV event: %w", err)
		}
		item := itip.Master(co.Data)
		if item == nil || item.Name != ical.CompEvent {
			return errGone
		}
		co.Path = objectPath
		calendarPath := calendarHolding(objectPath, calendars)
		calendar := caldav.Calendar{Path: calendarPath}
		for _, candidate := range calendars {
			if candidate.Path == calendarPath {
				calendar = candidate
				break
			}
		}
		acct := p.scheduling(ctx, c)
		isEnded := eventSeriesEnded(ctx.Request.Context(), co.Data, item, clock())
		if key := ctx.Request.URL.Query().Get("recurrenceId"); key != "" {
			master, occurrence, _, err := selectOccurrence(ctx.Request.Context(), co, occurrenceSeries(co.Data), co.ETag, key)
			if err != nil {
				return err
			}
			event := listedEvent(co, occurrence.item, calendar, acct, isEnded)
			event.RecurrenceID = occurrence.key
			event.Start = eventTimeString(occurrence.start, event.Floating)
			event.End = eventTimeString(occurrence.end, event.Floating)
			event.RRule = ""
			if occurrence.item == master && movablePersonalSeries(co.Data) != nil {
				series := listedEvent(co, master, calendar, acct, isEnded)
				event.SeriesMaster = &series
			}
			return ctx.JSON(http.StatusOK, event)
		}
		if len(co.Data.Events()) != 1 && personalSeries(co.Data) == nil && othersMeetingSeries(co.Data, acct) == nil &&
			ownedMeetingSeries(co.Data, acct) == nil {
			return alps.NewHTTPError(http.StatusConflict, "the calendar object contains multiple events")
		}
		event := listedEvent(co, item, calendar, acct, isEnded)
		return ctx.JSON(http.StatusOK, event)
	})

	updateEvent := func(ctx *alps.Context) error {
		var req eventRequest
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}

		// Empty for create, where there is no {path}; url.PathUnescape("") gives
		// "" with no error. So a non-nil error is a malformed path, and it was
		// discarded outright by the `_`. The empty result then reads as "this is
		// a create" everywhere below, so editing an event through a malformed
		// path silently made a SECOND event rather than reporting anything.
		calendarObjectPath, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}
		if req.RecurrenceID != "" && calendarObjectPath == "" {
			return alps.NewHTTPError(http.StatusBadRequest, "an occurrence belongs to an existing series")
		}
		if req.Following && req.RecurrenceID == "" {
			return alps.NewHTTPError(http.StatusBadRequest, "a range edit needs an original occurrence date or time")
		}
		if req.ReplaceRepeat && !req.Following {
			return alps.NewHTTPError(http.StatusBadRequest, "replacing a future repeat requires a range edit")
		}
		if req.TimeZone != "" && (calendarObjectPath != "" || req.AllDay) {
			return alps.NewHTTPError(http.StatusBadRequest, "a time zone is chosen only when creating a timed event")
		}
		if err := req.validateResolution(calendarObjectPath); err != nil {
			return err
		}

		c, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		// An edit reads the object at this path and writes it back through
		// PutCalendarObject. Unconstrained, that writes an iCalendar over
		// whatever the path names.
		if calendarObjectPath != "" {
			calendarObjectPath, err = requireCalendarObjectPath(calendarObjectPath, calendars)
			if err != nil {
				return err
			}
		}

		var co *caldav.CalendarObject
		var before *ical.Calendar
		var event *ical.Event
		var keepSeriesAnchor bool
		if calendarObjectPath != "" {
			co, err = c.GetCalendarObject(ctx.Request.Context(), calendarObjectPath)
			if err != nil {
				if notFound(err) {
					return errGone
				}
				return fmt.Errorf("failed to get CalDAV event: %v", err)
			}
			if co.ReadOnly {
				return errCalendarReadOnly
			}
			if req.RecurrenceID != "" {
				return p.editEventOccurrence(ctx, c, co, req)
			}
			// Compared here as well as sent as If-Match below, because they
			// cover different spans: If-Match only the moment between this read
			// and the write, this the whole time the editor was open.
			if req.ETag != "" && !davsave.Same(req.ETag, co.ETag) {
				return errChangedElsewhere
			}
			before = itip.Clone(co.Data)
			events := co.Data.Events()
			if len(events) != 1 {
				master := personalSeries(co.Data)
				if master == nil {
					acct := p.scheduling(ctx, c)
					if meeting := ownedMeetingSeries(co.Data, acct); meeting != nil {
						return p.editOrganizerSeriesDetails(ctx, c, co, meeting, req, acct)
					}
					if meeting := othersMeetingSeries(co.Data, acct); meeting != nil {
						return p.editInvitedSeriesDetails(ctx, c, co, meeting, req, acct)
					}
					return fmt.Errorf("expected exactly one event, got %d", len(events))
				}
				event = &ical.Event{Component: master}
				keepSeriesAnchor = true
			} else {
				event = &events[0]
				// Excluded dates name occurrences by their original start. A
				// series moved or given another rule no longer matches them,
				// and an occurrence deleted or cancelled returns: for a
				// meeting, in the update its guests receive as well.
				keepSeriesAnchor = len(event.Props[ical.PropExceptionDates]) != 0 && occurrenceSeries(co.Data) != nil
			}
		} else {
			event = ical.NewEvent()
		}

		req.Floating = !req.AllDay && floatingTime(event.Props.Get(ical.PropDateTimeStart))
		start, end, err := eventEditorTimes(req)
		if err != nil {
			return err
		}
		if keepSeriesAnchor {
			if err := checkSeriesAnchor(co.Data, event, start, end, req); err != nil {
				return err
			}
		}
		if err := applyEventEdit(before, event, start, end, req); err != nil {
			return err
		}
		if req.edits("rrule") {
			if req.RepeatDraft != nil {
				if req.RRule != "" {
					return alps.NewHTTPError(http.StatusBadRequest, "send one repeat rule")
				}
				var previous *ical.Component
				if before != nil {
					previous = itip.Master(before)
				}
				req.RRule, err = req.RepeatDraft.encode(before, event.Props.Get(ical.PropDateTimeStart), previous)
				if err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, err)
				}
			}
			if req.RRule == "" {
				event.Props.Del(ical.PropRecurrenceRule)
			} else if rule := event.Props.Get(ical.PropRecurrenceRule); rule == nil || rule.Value != req.RRule {
				prop := ical.NewProp(ical.PropRecurrenceRule)
				prop.Value = req.RRule
				event.Props.Set(prop)
			}
		}
		if !req.edits("attendees") {
			req.Attendees = nil
		}

		newID := uuid.New()
		if prop := event.Props.Get(ical.PropUID); prop == nil {
			event.Props.SetText(ical.PropUID, newID.String())
		}

		// An edit writes back the object it read, with the event changed in it:
		// what else the object holds, the VTIMEZONEs its times are written in
		// above all, stays.
		var cal *ical.Calendar
		if co != nil {
			cal = co.Data
		} else {
			cal = ical.NewCalendar()
			cal.Props.SetText(ical.PropProductID, "-//migadu//alps//EN")
			cal.Props.SetText(ical.PropVersion, "2.0")
			if req.TimeZone != "" && start.Location() != time.UTC {
				cal.Children = append(cal.Children, eventTimezone(start.Location()))
			}
			cal.Children = append(cal.Children, event.Component)
		}

		guests, err := partiesOf(req.Attendees)
		if err != nil {
			return err
		}
		acct := p.scheduling(ctx, c)
		if req.edits("conferenceLink") && req.ConferenceLink != nil {
			meeting := meetingOf(event.Component, acct)
			if meeting.organizer == nil || meeting.role == "organizer" {
				if err := setConferenceLink(event.Props, *req.ConferenceLink); err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, err)
				}
			}
		}
		letters, from := organize(acct, before, cal, guests, req.Attendees != nil, time.Now())

		var objectPath, baseETag string
		if co != nil {
			objectPath, baseETag = co.Path, co.ETag
			// Optional: support moving events to different calendar if req.CalendarPath is provided and different from current parent
			// But skipping for now unless specifically required.
		} else {
			// Select target calendar
			var targetCal *caldav.Calendar
			if req.CalendarPath != "" {
				for i := range calendars {
					if normalizeDAVPath(calendars[i].Path) == normalizeDAVPath(req.CalendarPath) {
						if calendars[i].ReadOnly {
							return errCalendarReadOnly
						}
						targetCal = &calendars[i]
						break
					}
				}
			}
			if targetCal == nil {
				// The first that takes events. A task-only list (Apple keeps
				// Reminders in such calendars) refuses them.
				for i := range calendars {
					if !calendars[i].ReadOnly && holdsComponent(calendars[i], ical.CompEvent) {
						targetCal = &calendars[i]
						break
					}
				}
			}
			// With no calendars at all, targetCal is still nil and the line
			// below dereferenced it — a nil panic rather than an error, for an
			// account the server simply has nothing provisioned for yet.
			if targetCal == nil {
				return alps.NewHTTPError(http.StatusConflict, "no calendar available to create the event in")
			}

			objectPath = path.Join(targetCal.Path, newID.String()+".ics")
		}
		etag, err := p.putCalendar(ctx, c, objectPath, cal, baseETag)
		if err != nil {
			return err
		}
		saved := eventSaved{OK: "true", Saved: Saved{Path: objectPath, ETag: etag}}
		if req.Notify == nil || *req.Notify {
			saved.Sent, saved.SendFailed = p.tell(ctx, acct, from, req.Lang, letters)
		}
		return ctx.JSON(http.StatusOK, saved)
	}

	p.addRoute(http.MethodPost, "/calendar/events", updateEvent)
	p.addRoute(http.MethodPost, "/calendar/events/{path}/edit", updateEvent)
	p.addRoute(http.MethodPost, "/calendar/events/{path}/convert-time-zone", p.convertSeriesZone)
	p.addRoute(http.MethodPost, "/calendar/events/{path}/move", p.moveEvent)

	deleteObject := func(ctx *alps.Context) error {
		path, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}

		c, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		// Must be INSIDE one of them: this route deletes an event, and a
		// DELETE would just as happily delete the calendar holding it.
		path, err = requireCalendarObjectPath(path, calendars)
		if err != nil {
			return err
		}
		options, err := url.ParseQuery(ctx.Request.URL.RawQuery)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, "invalid delete options")
		}
		following, hasFollowing := options["following"]
		if hasFollowing && (len(following) != 1 || following[0] != "1" || !options.Has("recurrenceId")) {
			return alps.NewHTTPError(http.StatusBadRequest, "range deletion needs the original occurrence date or time")
		}
		if ids, scoped := options["recurrenceId"]; scoped {
			if len(ids) != 1 || ids[0] == "" {
				return alps.NewHTTPError(http.StatusBadRequest, "the original occurrence date or time is required")
			}
			return p.deleteEventOccurrence(ctx, c, path, options.Get("etag"), ids[0], hasFollowing, options.Get("notify") != "0", options.Get("lang"))
		}

		// Use the same strong version to decide what to send and what to remove.
		var letters []letter
		var from string
		var header http.Header
		var acct *schedulingAccount
		var version string
		if co, err := c.GetCalendarObject(ctx.Request.Context(), path); err == nil {
			if co.ReadOnly {
				return errCalendarReadOnly
			}
			if davsave.Strong(co.ETag) {
				version = co.ETag
			}
			if itip.Master(co.Data) != nil {
				acct = p.scheduling(ctx, c)
				letters, from, header = departure(ctx.Request.Context(), acct, co.Data, ctx.QueryParam("notify") != "0", time.Now())
			}
		}

		// header is nil unless the delete needs scheduling headers.
		err = p.deleteCalendarResource(ctx, path, version, header)
		if err != nil {
			return deleteFailed("calendar object", err)
		}

		saved := eventSaved{OK: "true"}
		if acct != nil {
			saved.Sent, saved.SendFailed = p.tell(ctx, acct, from, ctx.QueryParam("lang"), letters)
		}
		return ctx.JSON(http.StatusOK, saved)
	}

	p.addRoute(http.MethodDelete, "/calendar/events/{path}", deleteObject)
	// A task is removed as an event is: one object inside one of the user's
	// calendars.
	p.addRoute(http.MethodDelete, "/calendar/tasks/{path}", deleteObject)

	// Answering an invitation already in the calendar, as the reader answers
	// one in a message.
	p.addRoute(http.MethodPost, "/calendar/events/{path}/respond", p.respondToCopy)
	p.addRoute(http.MethodPost, "/calendar/events/{path}/resend", p.resendInvitation)
	p.addRoute(http.MethodPost, "/calendar/tasks/{path}/respond", p.respondToCopy)

	registerTaskRoutes(p)
	registerInvitationRoutes(p)
}

// respondToCopy answers, from the calendar, an invitation it holds: the
// answer goes into the copy, and to the organizer.
func (p *plugin) respondToCopy(ctx *alps.Context) error {
	var req struct {
		Status       string `json:"status"`
		ETag         string `json:"etag"`
		Lang         string `json:"lang"`
		RecurrenceID string `json:"recurrenceId"`
	}
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	status, ok := answerStatuses[req.Status]
	if !ok {
		return alps.NewHTTPError(http.StatusBadRequest, "unknown answer")
	}
	objectPath, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	c, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	if objectPath, err = requireCalendarObjectPath(objectPath, calendars); err != nil {
		return err
	}
	co, err := c.GetCalendarObject(ctx.Request.Context(), objectPath)
	if err != nil {
		if notFound(err) {
			return errGone
		}
		return fmt.Errorf("failed to get calendar object: %v", err)
	}
	if co.ReadOnly {
		return errCalendarReadOnly
	}
	if req.ETag != "" && !davsave.Same(req.ETag, co.ETag) {
		return errChangedElsewhere
	}
	if req.RecurrenceID != "" {
		if status != itip.Accepted && status != itip.Tentative && status != itip.Declined {
			return alps.NewHTTPError(http.StatusBadRequest, "status must be accepted, tentative or declined")
		}
		return p.respondToOccurrence(ctx, c, co, req.ETag, req.RecurrenceID, status, req.Lang)
	}
	master := itip.Master(co.Data)
	if master == nil {
		return alps.NewHTTPError(http.StatusBadRequest, "not an event or a task")
	}
	if ended(co.Data, clock()) {
		return errEventOver
	}
	acct := p.scheduling(ctx, c)
	m := meetingOf(master, acct)
	if m.role != "attendee" || m.organizer == nil {
		return alps.NewHTTPError(http.StatusConflict, "you are not invited to this")
	}
	cal := itip.Clone(co.Data)
	itip.Answer(cal, m.me, status)
	etag, err := p.putCalendar(ctx, c, objectPath, cal, co.ETag)
	if err != nil {
		return err
	}
	saved, _ := p.sendReply(ctx, acct, cal, m.me, req.Lang)
	saved.Path, saved.ETag = objectPath, etag
	return ctx.JSON(http.StatusOK, saved)
}
