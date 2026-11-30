package alpscaldav

import (
	"maps"
	"net/http"
	"testing"
)

func TestCalendarListsRecurringOccurrencesAcrossTimeChanges(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	objectPath := testCalendar + "standup.ics"
	h.dav.save(objectPath, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:W. Europe Standard Time
BEGIN:STANDARD
DTSTART:20251026T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:20260329T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:standup
SUMMARY:Standup
DTSTAMP:20260901T000000Z
DTSTART;TZID=W. Europe Standard Time:20261011T090000
DTEND;TZID=W. Europe Standard Time:20261011T093000
RRULE:FREQ=WEEKLY;COUNT=5
EXDATE;TZID=W. Europe Standard Time:20261018T090000
RDATE;TZID=W. Europe Standard Time:20261016T090000,20261030T100000
RDATE;VALUE=PERIOD:20261031T090000Z/20261031T101500Z
END:VEVENT
BEGIN:VEVENT
UID:standup
SUMMARY:Moved standup
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=W. Europe Standard Time:20261101T090000
DTSTART;TZID=W. Europe Standard Time:20261026T140000
DTEND;TZID=W. Europe Standard Time:20261026T150000
END:VEVENT
BEGIN:VEVENT
UID:standup
SUMMARY:Canceled standup
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=W. Europe Standard Time:20261108T090000
DTSTART;TZID=W. Europe Standard Time:20261108T090000
DTEND;TZID=W. Europe Standard Time:20261108T093000
STATUS:CANCELLED
END:VEVENT
END:VCALENDAR
`))
	const query = "/calendar/events?start=2026-10-10T00:00:00Z&end=2026-11-09T00:00:00Z"
	r := h.do("GET", query+"&instances=1", nil)
	h.expect(r, http.StatusOK)
	var result struct {
		Events []struct {
			EventData
			Key string `json:"recurrenceId"`
		}
		Series map[string]EventData
	}
	h.decode(r, &result)
	type occurrence struct{ start, end, summary string }
	want := map[string]occurrence{
		"2026-10-11T07:00:00Z": {"2026-10-11T07:00:00Z", "2026-10-11T07:30:00Z", "Standup"},
		"2026-10-16T07:00:00Z": {"2026-10-16T07:00:00Z", "2026-10-16T07:30:00Z", "Standup"},
		"2026-10-25T08:00:00Z": {"2026-10-25T08:00:00Z", "2026-10-25T08:30:00Z", "Standup"},
		"2026-10-30T09:00:00Z": {"2026-10-30T09:00:00Z", "2026-10-30T09:30:00Z", "Standup"},
		"2026-10-31T09:00:00Z": {"2026-10-31T09:00:00Z", "2026-10-31T10:15:00Z", "Standup"},
		"2026-11-01T08:00:00Z": {"2026-10-26T13:00:00Z", "2026-10-26T14:00:00Z", "Moved standup"},
	}
	got := make(map[string]occurrence)
	for _, event := range result.Events {
		if event.Path != objectPath {
			t.Fatalf("occurrence path %q, want %q", event.Path, objectPath)
		}
		if _, ok := got[event.Key]; ok {
			t.Fatalf("occurrence %q appeared twice", event.Key)
		}
		got[event.Key] = occurrence{event.Start, event.End, event.Summary}
	}
	if !maps.Equal(got, want) {
		t.Fatalf("occurrences %+v, want %+v", got, want)
	}
	if master := result.Series[objectPath]; master.Start != "2026-10-11T07:00:00Z" || master.RRule != "FREQ=WEEKLY;COUNT=5" {
		t.Fatalf("series master: %+v", master)
	}

	r = h.do("GET", query, nil)
	h.expect(r, http.StatusOK)
	var oldPage struct{ Events []EventData }
	h.decode(r, &oldPage)
	if len(oldPage.Events) != 1 || oldPage.Events[0].RRule != "FREQ=WEEKLY;COUNT=5" {
		t.Fatalf("an older page expecting the master got %+v", oldPage.Events)
	}
}

func TestCalendarSearchUsesItsOwnRangeForRecurringMatches(t *testing.T) {
	h := newHarness(t)
	h.dav.save(testCalendar+"course.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:course
SUMMARY:French course
DTSTAMP:20260901T000000Z
DTSTART:20261020T170000Z
DTEND:20261020T180000Z
RRULE:FREQ=WEEKLY;COUNT=2
END:VEVENT
END:VCALENDAR
`))
	r := h.do("GET", "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-09-15T00:00:00Z&query=course&instances=1", nil)
	h.expect(r, http.StatusOK)
	var result struct{ Events []EventData }
	h.decode(r, &result)
	want := []string{"2026-10-20T17:00:00Z", "2026-10-27T17:00:00Z"}
	if len(result.Events) != len(want) {
		t.Fatalf("search for a series outside the grid: %+v, want two occurrences", result.Events)
	}
	for i, event := range result.Events {
		if event.Start != want[i] {
			t.Errorf("occurrence %d starts at %s, want %s", i, event.Start, want[i])
		}
	}
}

func TestCalendarSearchAcceptsExplicitPastDates(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"archived.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//ALPS//EN
VERSION:2.0
BEGIN:VEVENT
UID:archived
SUMMARY:Archived practice
DTSTAMP:20240901T000000Z
DTSTART:20240907T170000Z
DTEND:20240907T180000Z
RRULE:FREQ=WEEKLY;COUNT=3
END:VEVENT
END:VCALENDAR
`))

	base := "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-09-15T00:00:00Z&query=Archived&instances=1"
	r := h.do("GET", base+"&search_start=2024-09-14T00:00:00Z&search_end=2024-09-20T00:00:00Z", nil)
	h.expect(r, http.StatusOK)
	var result struct{ Events []EventData }
	h.decode(r, &result)
	if len(result.Events) != 1 || result.Events[0].Start != "2024-09-14T17:00:00Z" {
		t.Fatalf("explicit dates returned %+v, want only the 14 September occurrence", result.Events)
	}

	for _, params := range []string{
		"&search_start=2024-09-14T00:00:00Z",
		"&search_start=2024-09-14T00:00:00Z&search_end=yesterday",
		"&search_start=2024-09-14T00:00:00Z&search_end=2024-09-13T00:00:00Z",
		"&search_start=2024-09-14T00:00:00Z&search_end=2026-09-20T00:00:00Z",
	} {
		r := h.do("GET", base+params, nil)
		h.expect(r, http.StatusBadRequest)
	}
}

func TestCalendarListingIncludesEventStatus(t *testing.T) {
	h := newHarness(t)
	h.dav.save(testCalendar+"cancelled.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//ALPS//EN
VERSION:2.0
BEGIN:VEVENT
UID:cancelled
SUMMARY:Cancelled workshop
DTSTAMP:20261001T000000Z
DTSTART:20261020T170000Z
DTEND:20261020T180000Z
STATUS:CANCELLED
END:VEVENT
END:VCALENDAR
`))
	r := h.do("GET", "/calendar/events?start=2026-10-01T00:00:00Z&end=2026-11-01T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var result struct {
		Events []struct {
			EventState string `json:"eventState"`
			Status     string `json:"status"`
		}
	}
	h.decode(r, &result)
	if len(result.Events) != 1 || result.Events[0].EventState != "cancelled" || result.Events[0].Status != "" {
		t.Fatalf("event cancellation and attendee answer are distinct, got %+v", result.Events)
	}
}

func TestCalendarListsDateBasedRecurringOccurrences(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"course.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:course
SUMMARY:Course
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260914
DTEND;VALUE=DATE:20260916
RRULE:FREQ=WEEKLY;COUNT=3
EXDATE;VALUE=DATE:20260921
RDATE;VALUE=DATE:20261001
END:VEVENT
END:VCALENDAR
`))
	r := h.do("GET", "/calendar/events?start=2026-09-15T02:00:00Z&end=2026-10-02T02:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var result struct {
		Events []struct {
			EventData
			Key string `json:"recurrenceId"`
		}
	}
	h.decode(r, &result)
	want := map[string]string{
		"2026-09-14": "2026-09-16T00:00:00Z",
		"2026-09-28": "2026-09-30T00:00:00Z",
		"2026-10-01": "2026-10-03T00:00:00Z",
	}
	got := make(map[string]string)
	for _, event := range result.Events {
		if !event.AllDay || event.Start != event.Key+"T00:00:00Z" {
			t.Fatalf("date occurrence starts at %q, with allDay=%v, key %q", event.Start, event.AllDay, event.Key)
		}
		got[event.Key] = event.End
	}
	if !maps.Equal(got, want) {
		t.Fatalf("date occurrences %+v, want %+v", got, want)
	}
}

func TestCalendarCountsOnlyExistingLocalTimes(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"warmup.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:W. Europe Standard Time
BEGIN:STANDARD
DTSTART:20251026T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:20260329T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:warmup
SUMMARY:Warm up
DTSTAMP:20260301T000000Z
DTSTART;TZID=W. Europe Standard Time:20260328T023000
DTEND;TZID=W. Europe Standard Time:20260328T024500
RRULE:FREQ=DAILY;COUNT=3
END:VEVENT
END:VCALENDAR
`))
	r := h.do("GET", "/calendar/events?start=2026-03-28T00:00:00Z&end=2026-04-02T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var result struct{ Events []EventData }
	h.decode(r, &result)
	want := []string{"2026-03-28T01:30:00Z", "2026-03-30T00:30:00Z", "2026-03-31T00:30:00Z"}
	if len(result.Events) != len(want) {
		t.Fatalf("listed %+v, want three dates", result.Events)
	}
	for i, event := range result.Events {
		if event.Start != want[i] {
			t.Errorf("occurrence %d starts at %s, want %s", i, event.Start, want[i])
		}
	}
}

func TestCalendarListsOccurrencesChangedByARangeOverride(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"standup.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:standup
SUMMARY:Standup
DTSTAMP:20260901T000000Z
DTSTART:20261011T090000Z
DTEND:20261011T100000Z
RRULE:FREQ=DAILY;COUNT=7
END:VEVENT
BEGIN:VEVENT
UID:standup
SUMMARY:Later standup
DTSTAMP:20260901T000000Z
RECURRENCE-ID;RANGE=THISANDFUTURE:20261013T090000Z
DTSTART:20261014T110000Z
DTEND:20261014T123000Z
END:VEVENT
BEGIN:VEVENT
UID:standup
SUMMARY:One more change
DTSTAMP:20260901T000000Z
RECURRENCE-ID:20261014T090000Z
DTSTART:20261016T170000Z
DTEND:20261016T180000Z
END:VEVENT
BEGIN:VEVENT
UID:standup
SUMMARY:Standup canceled
DTSTAMP:20260901T000000Z
RECURRENCE-ID;RANGE=THISANDFUTURE:20261016T090000Z
DTSTART:20261016T090000Z
DTEND:20261016T100000Z
STATUS:CANCELLED
END:VEVENT
END:VCALENDAR
`))
	r := h.do("GET", "/calendar/events?start=2026-10-16T00:00:00Z&end=2026-10-19T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var result struct{ Events []EventData }
	h.decode(r, &result)
	if len(result.Events) != 2 {
		t.Fatalf("listed %+v, want one ranged change and one detached change", result.Events)
	}
	first, second := result.Events[0], result.Events[1]
	if first.RecurrenceID != "2026-10-15T09:00:00Z" || first.Start != "2026-10-16T11:00:00Z" || first.End != "2026-10-16T12:30:00Z" || first.Summary != "Later standup" {
		t.Errorf("ranged change: %+v", first)
	}
	if second.RecurrenceID != "2026-10-14T09:00:00Z" || second.Start != "2026-10-16T17:00:00Z" || second.End != "2026-10-16T18:00:00Z" || second.Summary != "One more change" {
		t.Errorf("detached change: %+v", second)
	}
}
