package alpscaldav

import (
	"fmt"
	"maps"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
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

// A series older than the rule library's reach is searched across all dates
// as a recent one is: its next occurrence opens, and its calendar is not
// reported as failed. Here a daily and a weekly series from 1300.
func TestCalendarSearchAcrossAllDatesFindsAnOldSeries(t *testing.T) {
	h := newHarness(t)
	h.dav.save(testCalendar+"old.ics", parseICS(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//ALPS//EN\n"+
		"BEGIN:VEVENT\nUID:daily\nSUMMARY:Workshop daily\nDTSTAMP:20260901T000000Z\nDTSTART:13000101T140000Z\nRRULE:FREQ=DAILY\nEND:VEVENT\n"+
		"END:VCALENDAR\n"))
	h.dav.save(testCalendar+"weekly.ics", parseICS(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//ALPS//EN\n"+
		"BEGIN:VEVENT\nUID:weekly\nSUMMARY:Workshop weekly\nDTSTAMP:20260901T000000Z\nDTSTART;VALUE=DATE:13000101\nRRULE:FREQ=WEEKLY;BYDAY=WE\nEND:VEVENT\n"+
		"END:VCALENDAR\n"))

	resp := h.do(http.MethodGet, "/calendar/events?query=workshop&search_all=1&instances=1", nil)
	h.expect(resp, http.StatusOK)
	var result struct {
		Events          []EventData
		FailedCalendars int `json:"failedCalendars"`
	}
	h.decode(resp, &result)
	want := map[string]string{
		"Workshop daily":  "2026-09-14T14:00:00Z",
		"Workshop weekly": "2026-09-16T00:00:00Z",
	}
	got := make(map[string]string)
	for _, event := range result.Events {
		got[event.Summary] = event.Start
	}
	if result.FailedCalendars != 0 || !maps.Equal(got, want) {
		t.Fatalf("search returned failedCalendars=%d and %v, want %v", result.FailedCalendars, got, want)
	}
}

// Searching across all dates costs the same for a series that started in
// 1800 as for one that started in 2016: the rule is not walked from its
// start. Allocations count that work: this rule allocates for each month.
func TestCalendarSearchAcrossAllDatesCostDoesNotGrowWithTheSeriesAge(t *testing.T) {
	search := func(year int) float64 {
		cal := repeatingSeries(t, seriesKinds[0], time.Date(year, 1, 5, 9, 0, 0, 0, time.UTC), "FREQ=MONTHLY;BYDAY=1TU", "", "")
		master := itip.Master(cal)
		return testing.AllocsPerRun(3, func() {
			if match, err := matchingOccurrence(t.Context(), cal, master, testNow, "series"); err != nil || !match.start.Equal(time.Date(2026, 10, 6, 9, 0, 0, 0, time.UTC)) {
				t.Fatalf("from %d, the next match is %v, %v", year, match.start, err)
			}
		})
	}
	if recent, old := search(2016), search(1800); old > 2*recent {
		t.Fatalf("the search took %.0f allocations from 1800, %.0f from 2016", old, recent)
	}
}

// A rule that reaches no date at all, here Easter in January or the first
// Monday of a February when it is the 30th, is searched across all dates in
// a single walk from the series' start to the year 9999, where the rule
// library stops looking for a date. The search costs no more than that walk
// however long ago the series started, and opens the series' first
// occurrence. Allocations count that work: these rules allocate for each
// year or month they pass.
func TestCalendarSearchAcrossAllDatesOfARuleThatReachesNoDateIsBounded(t *testing.T) {
	start := time.Date(1, 1, 5, 9, 0, 0, 0, time.UTC)
	for _, rule := range []string{"FREQ=YEARLY;BYEASTER=0;BYMONTH=1", "FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30;BYDAY=1MO"} {
		options, err := rrule.StrToROption(rule)
		if err != nil {
			t.Fatal(err)
		}
		options.Dtstart = start
		walk := testing.AllocsPerRun(1, func() {
			recurrence, err := rrule.NewRRule(*options)
			if err != nil {
				t.Fatal(err)
			}
			if at, ok := recurrence.Iterator()(); ok {
				t.Fatalf("%s reached %v", rule, at)
			}
		})
		for _, kind := range seriesKinds {
			cal := repeatingSeries(t, kind, start, rule, "", "")
			master := itip.Master(cal)
			search := testing.AllocsPerRun(1, func() {
				if match, err := matchingOccurrence(t.Context(), cal, master, testNow, "series"); err != nil || match.item != master || match.start.Year() != 1 {
					t.Fatalf("%s, %s: the search opened %v, %v", rule, kind.name, match.start, err)
				}
			})
			if search > 1.2*walk {
				t.Errorf("%s, %s: the search took %.0f allocations, walking the rule to the year 9999 %.0f", rule, kind.name, search, walk)
			}
		}
	}
}

// Searching across all dates opens the first matching occurrence from the
// given time on, or the last before it when none follows: the one a listing
// of the series gives. That holds for every kind of series and rule, with
// extra and excluded dates and occurrences moved alone or from a day on,
// whichever of them the text matches.
func TestCalendarSearchAcrossAllDatesMatchesTheListing(t *testing.T) {
	ats := []time.Time{
		time.Date(2022, 6, 1, 0, 0, 0, 0, time.UTC),
		time.Date(2024, 6, 15, 12, 0, 0, 0, time.UTC),
		time.Date(2025, 6, 11, 10, 0, 0, 0, time.UTC),
		time.Date(2026, 2, 1, 9, 0, 0, 0, time.UTC),
		time.Date(2026, 3, 29, 1, 30, 0, 0, time.UTC),
		time.Date(2026, 12, 31, 23, 0, 0, 0, time.UTC),
		time.Date(2028, 6, 1, 0, 0, 0, 0, time.UTC),
	}
	at := func(kind seriesKind, month, day, hour int) string {
		return kind.format(time.Date(2025, time.Month(month), day, hour, 30, 0, 0, time.UTC))
	}
	later := func(kind seriesKind, day, hour int) string {
		return kind.format(time.Date(2026, 2, day, hour, 30, 0, 0, time.UTC))
	}
	for _, rule := range []string{
		"FREQ=DAILY", "FREQ=DAILY;INTERVAL=3", "FREQ=DAILY;UNTIL=20260315T000000Z", "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH",
		"FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1", "FREQ=WEEKLY;COUNT=60", "FREQ=MONTHLY;BYMONTHDAY=-1,15;BYSETPOS=1",
		"FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29", "FREQ=YEARLY;INTERVAL=2;BYMONTH=3,10;BYDAY=-1SU", "FREQ=HOURLY;INTERVAL=7",
	} {
		for _, kind := range seriesKinds {
			if kind.name == "all-day" && strings.Contains(rule, "HOUR") {
				continue
			}
			for _, changes := range []bool{false, true} {
				extra, others := "", ""
				if changes {
					moved, movedEnd, laterStart, laterEnd := at(kind, 6, 11, 11), at(kind, 6, 11, 12), later(kind, 1, 10), later(kind, 1, 11)
					if kind.name == "all-day" {
						moved, movedEnd, laterStart, laterEnd = at(kind, 6, 11, 0), at(kind, 6, 12, 0), later(kind, 2, 0), later(kind, 3, 0)
					}
					extra = "RDATE" + at(kind, 6, 14, 7) + "\nEXDATE" + at(kind, 6, 12, 9) + "\n"
					others = "BEGIN:VEVENT\nUID:series\nDTSTAMP:20260101T000000Z\nRECURRENCE-ID" + at(kind, 6, 10, 9) +
						"\nDTSTART" + moved + "\nDTEND" + movedEnd + "\nSUMMARY:Moved\nEND:VEVENT\n" +
						"BEGIN:VEVENT\nUID:series\nDTSTAMP:20260101T000000Z\nRECURRENCE-ID;RANGE=THISANDFUTURE" + later(kind, 1, 9) +
						"\nDTSTART" + laterStart + "\nDTEND" + laterEnd + "\nSUMMARY:Later\nEND:VEVENT\n"
				}
				cal := repeatingSeries(t, kind, time.Date(2023, 1, 31, 9, 30, 0, 0, time.UTC), rule, extra, others)
				master := itip.Master(cal)
				listed, err := occurrences(t.Context(), cal, master, time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2035, 1, 1, 0, 0, 0, 0, time.UTC))
				if err != nil {
					t.Fatal(err)
				}
				for _, text := range []string{"", "series", "moved", "later"} {
					for _, when := range ats {
						var next, previous eventOccurrence
						for _, occurrence := range listed {
							if !componentMatches(occurrence.item, text) {
								continue
							}
							if occurrence.start.Before(when) {
								if previous.item == nil || occurrence.start.After(previous.start) ||
									occurrence.start.Equal(previous.start) && occurrence.key < previous.key {
									previous = occurrence
								}
							} else if next.item == nil {
								next = occurrence
							}
						}
						want := next
						if want.item == nil {
							want = previous
						}
						got, err := matchingOccurrence(t.Context(), cal, master, when, text)
						if err != nil || got.item != want.item || got.key != want.key || !got.start.Equal(want.start) {
							t.Errorf("%s, %s, changes %t, %q at %s: found %s at %v (%v), the listing gives %s at %v",
								rule, kind.name, changes, text, when.Format(time.RFC3339), got.key, got.start, err, want.key, want.start)
						}
					}
				}
			}
		}
	}
}
