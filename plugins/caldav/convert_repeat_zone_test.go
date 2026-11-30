package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestCalendarPreviewsAndConvertsUTCSeriesWithExceptions(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "utc-series.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:utc-series
SUMMARY:Review
DTSTAMP:20260914T101500Z
DTSTART:20261018T070000Z
DTEND:20261018T080000Z
RRULE:FREQ=WEEKLY;COUNT=4
EXDATE:20261025T070000Z
RDATE:20261103T070000Z
END:VEVENT
BEGIN:VEVENT
UID:utc-series
SUMMARY:Moved session
DTSTAMP:20260914T101500Z
RECURRENCE-ID:20261101T070000Z
DTSTART:20261102T100000Z
DTEND:20261102T110000Z
END:VEVENT
END:VCALENDAR
`))
	before := h.dav.get(t, path)
	endpoint := "/calendar/events/" + pathParam(path) + "/convert-time-zone"
	body := map[string]any{"etag": before.ETag, "timeZone": "Europe/Berlin", "wallTime": "09:00"}
	preview := h.do("POST", endpoint, body)
	h.expect(preview, http.StatusOK)
	var summary struct {
		TimeZone, WallTime string
		Before, After      []struct{ Start string }
	}
	h.decode(preview, &summary)
	if summary.WallTime != "09:00:00" || summary.TimeZone != "Europe/Berlin" || len(summary.Before) < 2 || len(summary.After) < 2 {
		t.Fatalf("conversion preview lacks dates and local time: %+v", summary)
	}
	if summary.Before[1].Start == summary.After[1].Start {
		t.Fatalf("preview did not show the changed start across DST: %+v", summary)
	}
	if got := h.dav.get(t, path); got.ETag != before.ETag || len(h.dav.ifMatch) != 0 {
		t.Fatal("preview saved the new series")
	}

	body["apply"] = true
	body["etag"] = "stale"
	h.expect(h.do("POST", endpoint, body), http.StatusPreconditionFailed)
	body["etag"] = before.ETag
	h.expect(h.do("POST", endpoint, body), http.StatusOK)
	current := h.dav.get(t, path)
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+before.ETag+`"` {
		t.Fatalf("converted without the opened version: If-Match %v", got)
	}
	master := itip.Master(current.Data)
	events := current.Data.Events()
	if len(events) != 2 || itip.UID(master) != "utc-series" || valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;COUNT=4" {
		t.Fatalf("lost the series UID, repeat rule or override: %+v", current.Data.Children)
	}
	moved := events[1].Component
	for _, test := range []struct {
		item        *ical.Component
		name, value string
	}{
		{master, ical.PropDateTimeStart, "20261018T090000"},
		{master, ical.PropDateTimeEnd, "20261018T100000"},
		{master, ical.PropExceptionDates, "20261025T090000"},
		{master, ical.PropRecurrenceDates, "20261103T090000"},
		{moved, ical.PropRecurrenceID, "20261101T090000"},
		{moved, ical.PropDateTimeStart, "20261102T120000"},
		{moved, ical.PropDateTimeEnd, "20261102T130000"},
	} {
		prop := test.item.Props.Get(test.name)
		if prop == nil || prop.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" || prop.Value != test.value {
			t.Errorf("%s: got %+v, want %s in Berlin", test.name, prop, test.value)
		}
	}
	foundZone := false
	for _, child := range current.Data.Children {
		foundZone = foundZone || child.Name == ical.CompTimezone && valueIn(child, ical.PropTimezoneID) == "Europe/Berlin"
	}
	if !foundZone {
		t.Fatal("conversion omitted the named time zone definition")
	}

	r := h.do("GET", "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-12T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(r, &listed)
	want := []string{"2026-10-18T07:00:00Z", "2026-11-02T11:00:00Z", "2026-11-03T08:00:00Z", "2026-11-08T08:00:00Z"}
	if len(listed.Events) != len(want) {
		t.Fatalf("listing lost a moved or added occurrence: %+v", listed.Events)
	}
	for i, event := range listed.Events {
		if event.Start != want[i] {
			t.Errorf("occurrence %d starts %s, want %s", i, event.Start, want[i])
		}
	}
	if listed.Events[1].RecurrenceID != "2026-11-01T08:00:00Z" {
		t.Fatalf("moved occurrence retains the wrong original slot in the new series: %+v", listed.Events[1])
	}
}

func TestCalendarRefusesARepeatZoneConversionItCannotPreserve(t *testing.T) {
	h := newHarness(t)
	for _, tc := range []struct {
		name, rule, extra string
		status            int
	}{
		{"timed BYHOUR", "FREQ=WEEKLY;BYHOUR=1", "", http.StatusConflict},
		{"skipped exception", "FREQ=WEEKLY", "EXDATE:20260329T013000Z\n", http.StatusBadRequest},
		{"scheduled exception", "FREQ=WEEKLY", "ORGANIZER:mailto:ada@example.com\nATTENDEE:mailto:grace@example.org\nEXDATE:20260405T013000Z\n", http.StatusConflict},
	} {
		t.Run(tc.name, func(t *testing.T) {
			path := testCalendar + "unsafe.ics"
			h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:unsafe
DTSTAMP:20260301T000000Z
DTSTART:20260322T013000Z
DTEND:20260322T020000Z
RRULE:`+tc.rule+"\n"+tc.extra+`END:VEVENT
END:VCALENDAR
`))
			before := h.dav.get(t, path)
			r := h.do("POST", "/calendar/events/"+pathParam(path)+"/convert-time-zone", map[string]any{
				"etag": before.ETag, "timeZone": "Europe/Berlin", "wallTime": "02:30", "apply": true,
			})
			h.expect(r, tc.status)
			if got := h.dav.get(t, path); got.ETag != before.ETag || len(h.dav.ifMatch) != 0 {
				t.Fatal("refused conversion wrote the object")
			}
		})
	}
}

func TestCalendarConversionUsesTheExistingSchedulingMode(t *testing.T) {
	for _, server := range []bool{false, true} {
		mode := "smtp"
		if server {
			mode = "caldav"
		}
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			front := &davFront{autoSchedule: server}
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: front.wrap})
			path := testCalendar + "meeting.ics"
			h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:organizer-series
SUMMARY:Review
DTSTAMP:20260914T101500Z
DTSTART:20261018T070000Z
DTEND:20261018T080000Z
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
RRULE:FREQ=WEEKLY
SEQUENCE:2
END:VEVENT
END:VCALENDAR
`))
			before := h.dav.get(t, path)
			r := h.do("POST", "/calendar/events/"+pathParam(path)+"/convert-time-zone", map[string]any{
				"etag": before.ETag, "timeZone": "Europe/Berlin", "wallTime": "09:00", "apply": true,
			})
			h.expect(r, http.StatusOK)
			var saved eventSaved
			h.decode(r, &saved)
			master := itip.Master(h.dav.get(t, path).Data)
			if itip.Sequence(master) != 3 || itip.PartyOf(itip.Attendee(master, "grace@example.org")).Status != itip.NeedsAction {
				t.Fatalf("expected a rescheduled meeting, got %+v", master.Props)
			}
			sent := mails.messages()
			if server {
				if saved.Sent || saved.SendFailed || len(sent) != 0 {
					t.Fatalf("ALPS also sent mail in server mode: %+v, %d messages", saved, len(sent))
				}
				return
			}
			if !saved.Sent || saved.SendFailed || len(sent) != 1 || recipients(sent[0]) != "grace@example.org" {
				t.Fatalf("expected one attendee update: %+v, %d messages", saved, len(sent))
			}
			method, cal, _ := calendarPart(t, sent[0])
			item := itip.Master(cal)
			if method != "REQUEST" || itip.UID(item) != "organizer-series" || itip.Sequence(item) != 3 ||
				item.Props.Get(ical.PropDateTimeStart).Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" {
				t.Fatalf("wrong invitation update: %q %+v", method, item.Props)
			}
		})
	}
}

func TestCalendarConversionKeepsTheDurationAcrossAClockChange(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "long-meeting.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:long-meeting
DTSTAMP:20260301T101500Z
DTSTART:20260329T003000Z
DTEND:20260329T033000Z
RRULE:FREQ=WEEKLY;UNTIL=20260419T003000Z
END:VEVENT
END:VCALENDAR
`))
	before := h.dav.get(t, path)
	r := h.do("POST", "/calendar/events/"+pathParam(path)+"/convert-time-zone", map[string]any{
		"etag": before.ETag, "timeZone": "Europe/Berlin", "wallTime": "01:30", "apply": true,
	})
	h.expect(r, http.StatusOK)
	master := itip.Master(h.dav.get(t, path).Data)
	if valueIn(master, ical.PropDateTimeStart) != "20260329T013000" || valueIn(master, ical.PropDateTimeEnd) != "20260329T053000" ||
		valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;UNTIL=20260418T233000Z" {
		t.Fatalf("converted start, duration or repeat cutoff changed by the clock transition: %+v", master.Props)
	}
}
