package alpscaldav

import (
	"bytes"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
)

func TestCalendarExportIncludesWholeSeriesAndAlarm(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"practice.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//ALPS//EN
VERSION:2.0
BEGIN:VEVENT
UID:practice
SUMMARY:Practice
DTSTAMP:20240901T000000Z
DTSTART:20240907T170000Z
DTEND:20240907T180000Z
RRULE:FREQ=WEEKLY;COUNT=3
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT15M
DESCRIPTION:Practice
END:VALARM
END:VEVENT
BEGIN:VEVENT
UID:practice
RECURRENCE-ID:20240914T170000Z
SUMMARY:Later practice
DTSTAMP:20240901T000000Z
DTSTART:20240914T180000Z
DTEND:20240914T190000Z
END:VEVENT
END:VCALENDAR
`))
	r := h.do("GET", "/calendar/calendars/"+url.PathEscape(testCalendar)+"/export", nil)
	h.expect(r, http.StatusOK)
	data, err := ical.NewDecoder(bytes.NewReader(r.body)).Decode()
	if err != nil {
		t.Fatal(err)
	}
	if len(data.Events()) != 2 {
		t.Fatalf("export contains %d events, want the master and an override", len(data.Events()))
	}
	for _, line := range []string{"RRULE:FREQ=WEEKLY;COUNT=3", "RECURRENCE-ID:20240914T170000Z", "TRIGGER:-PT15M"} {
		if !strings.Contains(string(r.body), line) {
			t.Errorf("export does not include %q", line)
		}
	}
	r = h.do("GET", "/calendar/calendars/"+url.PathEscape("/other/calendar")+"/export", nil)
	h.expect(r, http.StatusForbidden)
}

func TestCalendarExportKeepsConflictingLocalTimeZoneDefinitions(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	offsets := map[string]string{"office": "+0100", "branch": "+0200"}
	for uid, offset := range offsets {
		h.dav.save(testCalendar+uid+".ics", parseICS(t, fmt.Sprintf(`BEGIN:VCALENDAR
PRODID:-//ALPS//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:Local Office
BEGIN:STANDARD
DTSTART:19700101T000000
TZOFFSETFROM:%[1]s
TZOFFSETTO:%[1]s
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:%[2]s
SUMMARY:%[2]s
DTSTAMP:20240901T000000Z
DTSTART;TZID="Local Office":20240907T170000
DTEND;TZID="Local Office":20240907T180000
END:VEVENT
END:VCALENDAR
`, offset, uid)))
	}
	r := h.do("GET", "/calendar/calendars/"+url.PathEscape(testCalendar)+"/export", nil)
	h.expect(r, http.StatusOK)
	data, err := ical.NewDecoder(bytes.NewReader(r.body)).Decode()
	if err != nil {
		t.Fatal(err)
	}
	zones := make(map[string]string)
	for _, child := range data.Children {
		if child.Name == ical.CompTimezone {
			id, _ := child.Props.Text(ical.PropTimezoneID)
			zones[id] = child.Children[0].Props.Get(ical.PropTimezoneOffsetTo).Value
		}
	}
	if len(zones) != 2 {
		t.Fatalf("export has %d time zones, want 2", len(zones))
	}
	for _, event := range data.Events() {
		uid, _ := event.Props.Text(ical.PropUID)
		id := event.Props.Get(ical.PropDateTimeStart).Params.Get(ical.ParamTimezoneID)
		if offset := zones[id]; offset == "" || offset != offsets[uid] {
			t.Errorf("event %s references zone %s with offset %q, want %s", uid, id, offset, offsets[uid])
		}
	}
}

func TestCalendarExportAllowsReadOnlyCalendar(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.calendars = threeCalendars()
	h.dav.calendars[0].ReadOnly = true
	h.dav.save(testCalendar+"shared.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//ALPS//EN
VERSION:2.0
BEGIN:VEVENT
UID:shared-event
SUMMARY:Shared Event
DTSTAMP:20240901T000000Z
DTSTART:20240907T170000Z
DTEND:20240907T180000Z
END:VEVENT
END:VCALENDAR
`))
	r := h.do("GET", "/calendar/calendars/"+url.PathEscape(testCalendar)+"/export", nil)
	h.expect(r, http.StatusOK)
	if !strings.Contains(string(r.body), "SUMMARY:Shared Event") {
		t.Fatalf("read-only export body = %q, want SUMMARY:Shared Event", string(r.body))
	}
}
