package alpscaldav

import (
	"fmt"
	"net/http"
	"testing"
)

func TestCalendarSearchAcrossAllDatesSelectsOneMatchingOccurrence(t *testing.T) {
	h := newHarness(t)
	save := func(name, components string) {
		t.Helper()
		h.dav.save(testCalendar+name+".ics", parseICS(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//ALPS//EN\n"+components+"END:VCALENDAR\n"))
	}
	event := func(uid, title, start, extra string) string {
		return fmt.Sprintf("BEGIN:VEVENT\nUID:%s\nSUMMARY:%s\nDTSTAMP:20260901T000000Z\nDTSTART:%s\n%sEND:VEVENT\n", uid, title, start, extra)
	}
	save("archive", event("archive", "Workshop archive", "20170105T140000Z", ""))
	save("ended", event("ended", "Workshop ended", "20200405T140000Z", "RRULE:FREQ=YEARLY;COUNT=2\n"))
	save("active", event("active", "Workshop continuing", "20260907T140000Z",
		"RRULE:FREQ=WEEKLY;COUNT=6\nEXDATE:20260914T140000Z\nRDATE:20260915T140000Z\n")+
		event("active", "Workshop continuing", "20260913T140000Z", "RECURRENCE-ID:20260921T140000Z\n"))
	save("exception", event("exception", "Planning", "20260913T160000Z", "RRULE:FREQ=YEARLY;COUNT=3\n")+
		event("exception", "Workshop exception", "20291208T160000Z", "RECURRENCE-ID:20270913T160000Z\n"))
	save("future", event("future", "Workshop future", "20310917T140000Z", "RRULE:FREQ=DAILY;COUNT=2\n"))

	resp := h.do(http.MethodGet, "/calendar/events?query=workshop&search_all=1&instances=1", nil)
	h.expect(resp, http.StatusOK)
	var result struct {
		Events []EventData
		Series map[string]EventData
	}
	h.decode(resp, &result)
	want := map[string]struct{ start, recurrence string }{
		"Workshop archive":    {"2017-01-05T14:00:00Z", ""},
		"Workshop ended":      {"2021-04-05T14:00:00Z", "2021-04-05T14:00:00Z"},
		"Workshop continuing": {"2026-09-15T14:00:00Z", "2026-09-15T14:00:00Z"},
		"Workshop exception":  {"2029-12-08T16:00:00Z", "2027-09-13T16:00:00Z"},
		"Workshop future":     {"2031-09-17T14:00:00Z", "2031-09-17T14:00:00Z"},
	}
	if len(result.Events) != len(want) || len(result.Series) != 4 {
		t.Fatalf("search returned %+v and %d masters, want one hit per matched object", result.Events, len(result.Series))
	}
	for _, got := range result.Events {
		expect, ok := want[got.Summary]
		if !ok || got.Start != expect.start || got.RecurrenceID != expect.recurrence {
			t.Errorf("%s starts at %s with recurrence ID %s, expected %+v", got.Summary, got.Start, got.RecurrenceID, expect)
		}
		delete(want, got.Summary)
	}
}

func TestCalendarSearchAcrossAllDatesStopsAtTerminalRange(t *testing.T) {
	h := newHarness(t)
	save := func(name, components string) {
		t.Helper()
		h.dav.save(testCalendar+name+".ics", parseICS(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//ALPS//EN\n"+components+"END:VCALENDAR\n"))
	}
	save("cancelled-tail",
		"BEGIN:VEVENT\nUID:cancelled-tail\nSUMMARY:Workshop cancelled tail\nDTSTAMP:20260901T000000Z\nDTSTART:20200101T140000Z\nDTEND:20200101T150000Z\nRRULE:FREQ=HOURLY\nEND:VEVENT\n"+
			"BEGIN:VEVENT\nUID:cancelled-tail\nSTATUS:CANCELLED\nDTSTAMP:20260901T000000Z\nRECURRENCE-ID;RANGE=THISANDFUTURE:20200101T180000Z\nDTSTART:20200101T180000Z\nEND:VEVENT\n")
	save("renamed-tail",
		"BEGIN:VEVENT\nUID:renamed-tail\nSUMMARY:Workshop renamed tail\nDTSTAMP:20260901T000000Z\nDTSTART:20200101T140000Z\nDTEND:20200101T150000Z\nRRULE:FREQ=HOURLY\nEND:VEVENT\n"+
			"BEGIN:VEVENT\nUID:renamed-tail\nSUMMARY:Unrelated\nDTSTAMP:20260901T000000Z\nRECURRENCE-ID;RANGE=THISANDFUTURE:20200101T180000Z\nDTSTART:20200101T180000Z\nDTEND:20200101T190000Z\nEND:VEVENT\n")

	resp := h.do(http.MethodGet, "/calendar/events?query=workshop&search_all=1&instances=1", nil)
	h.expect(resp, http.StatusOK)
	var result struct {
		Events          []EventData
		FailedCalendars int `json:"failedCalendars"`
	}
	h.decode(resp, &result)
	if result.FailedCalendars != 0 || len(result.Events) != 2 {
		t.Fatalf("search returned failedCalendars=%d events=%+v, want 2 complete hits", result.FailedCalendars, result.Events)
	}
	want := map[string]string{
		"Workshop cancelled tail": "2020-01-01T17:00:00Z",
		"Workshop renamed tail":   "2020-01-01T17:00:00Z",
	}
	for _, got := range result.Events {
		if want[got.Summary] != got.Start {
			t.Errorf("%s returned start %s, want %s", got.Summary, got.Start, want[got.Summary])
		}
		delete(want, got.Summary)
	}
	if len(want) != 0 {
		t.Fatalf("missing hits: %v", want)
	}
}
