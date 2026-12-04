package alpscaldav

import (
	"strings"
	"testing"
	"time"

	"github.com/teambition/rrule-go"
)

// Whether a series with a count is over is read from its start up to its
// first occurrence that ends after now, unless its rule gives no date from
// then at all. A rule's periods and the calendar come round to the same
// days together after whole 400-year cycles: one for an interval of 1, and
// more when the interval does not divide the days, weeks, months or years
// of a cycle. A rule that gives no date within that span after now gives
// none later. So a series whose rule reaches no date at all, here one that
// asks for the second date of periods that hold one, is found over at no
// more cost than walking its rule for that span and five centuries more:
// from near now through the span, and on towards the year 9999 as a listing
// reads, rather than walking it to the year 9999 from its start. The
// library allocates for each period of these rules.
func TestWhetherACountedSeriesIsOverIsReadWithinACycleOfItsRule(t *testing.T) {
	for _, c := range []struct {
		rule  string
		cycle int // years
	}{
		{"FREQ=DAILY;COUNT=2;BYSETPOS=2", 400},
		{"FREQ=DAILY;INTERVAL=2;COUNT=2;BYSETPOS=2", 800},
		{"FREQ=DAILY;INTERVAL=7;COUNT=2;BYSETPOS=2", 400},
		{"FREQ=WEEKLY;COUNT=2;BYSETPOS=2", 400},
		{"FREQ=MONTHLY;INTERVAL=3;COUNT=2;BYSETPOS=2", 400},
		{"FREQ=YEARLY;COUNT=2;BYSETPOS=2", 400},
	} {
		uncounted := strings.Replace(c.rule, ";COUNT=2", "", 1)
		options, err := rrule.StrToROption(uncounted)
		if err != nil {
			t.Fatal(err)
		}
		years := c.cycle + 500
		options.Dtstart = time.Date(lastRecurrenceDate.Year()-years, 1, 5, 9, 0, 0, 0, time.UTC)
		walk := testing.AllocsPerRun(1, func() {
			recurrence, err := rrule.NewRRule(*options)
			if err != nil {
				t.Fatal(err)
			}
			if at, ok := recurrence.Iterator()(); ok {
				t.Fatalf("%s reached %v", uncounted, at)
			}
		})
		for _, kind := range seriesKinds {
			cal := repeatingSeries(t, kind, time.Date(2016, 1, 5, 9, 0, 0, 0, time.UTC), c.rule, "", "")
			over := false
			read := testing.AllocsPerRun(1, func() { over = ended(cal, testNow) })
			if !over {
				t.Errorf("%s, %s: not over", c.rule, kind.name)
			}
			if read > walk {
				t.Errorf("%s, %s: took %.0f allocations, walking the rule for %d years %.0f", c.rule, kind.name, read, years, walk)
			}
		}
	}
}

// A rule that repeats within a day also comes round with the calendar's
// 400-year cycle: 3,506,328 hours, 210,379,680 minutes, or 12,622,780,800
// seconds. A counted series whose weekly-stepped sub-daily rule never lands
// on BYDAY is read within a cycle of its rule rather than all the way to the
// year 9999.
func TestWhetherASubDailyCountedSeriesIsOverIsReadWithinACycleOfItsRule(t *testing.T) {
	start := time.Date(2016, 1, 5, 9, 0, 0, 0, time.UTC) // Tuesday
	for _, c := range []struct {
		rule  string
		cycle int // years
	}{
		{"FREQ=HOURLY;INTERVAL=168;BYDAY=WE;COUNT=2", 400},
		{"FREQ=MINUTELY;INTERVAL=10080;BYDAY=WE;COUNT=2", 400},
	} {
		uncounted := strings.Replace(c.rule, ";COUNT=2", "", 1)
		options, err := rrule.StrToROption(uncounted)
		if err != nil {
			t.Fatal(err)
		}
		years := c.cycle + 500
		options.Dtstart = time.Date(lastRecurrenceDate.Year()-years, 1, 5, 9, 0, 0, 0, time.UTC)
		options.Until = lastRecurrenceDate
		walk := testing.AllocsPerRun(1, func() {
			w, err := walkByDay(*options, options.Dtstart)
			if err != nil {
				t.Fatal(err)
			}
			if at, ok := w.nextDate(); ok {
				t.Fatalf("%s reached %v", uncounted, at)
			}
		})
		for _, kind := range seriesKinds {
			if kind.name == "all-day" {
				continue
			}
			cal := repeatingSeries(t, kind, start, c.rule, "", "")
			over := false
			read := testing.AllocsPerRun(1, func() { over = ended(cal, testNow) })
			if !over {
				t.Errorf("%s, %s: not over", c.rule, kind.name)
			}
			if read > walk {
				t.Errorf("%s, %s: took %.0f allocations, walking the rule for %d years %.0f", c.rule, kind.name, read, years, walk)
			}
		}
	}
}

// A counted series whose next occurrence lies centuries ahead is not over,
// whether its rule comes round to the same days within a cycle of the
// calendar, or only after more years than are left before 9999 and so is
// read to the year 9999. One that started this morning and comes round
// once a cycle is not over either.
func TestACountedSeriesWithAnOccurrenceCenturiesAheadIsNotOver(t *testing.T) {
	leapDay := time.Date(2000, 2, 29, 9, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		start time.Time
		rule  string
		over  bool
	}{
		{leapDay, "FREQ=YEARLY;INTERVAL=400;COUNT=2", false},                                        // 2400
		{leapDay, "FREQ=MONTHLY;INTERVAL=4800;COUNT=2", false},                                      // 2400
		{leapDay, "FREQ=DAILY;INTERVAL=146097;COUNT=2", false},                                      // 2400
		{leapDay, "FREQ=HOURLY;INTERVAL=3506328;COUNT=2", false},                                    // 2400
		{leapDay, "FREQ=MINUTELY;INTERVAL=210379680;COUNT=2", false},                                // 2400
		{leapDay, "FREQ=SECONDLY;INTERVAL=1803254400;COUNT=2", false},                               // 2057
		{leapDay, "FREQ=YEARLY;INTERVAL=4;COUNT=3;BYSETPOS=1", true},                                // 2008
		{leapDay, "FREQ=YEARLY;INTERVAL=401;COUNT=2", false},                                        // 3604: the first February 29 it steps onto
		{leapDay, "FREQ=YEARLY;INTERVAL=100;COUNT=5;BYMONTH=2", false},                              // 2400: no February 29 in 2100 to 2300
		{time.Date(2026, 9, 14, 8, 0, 0, 0, time.UTC), "FREQ=WEEKLY;INTERVAL=20871;COUNT=2", false}, // 2426
	} {
		for _, kind := range seriesKinds {
			if kind.name == "all-day" && (c.start.AddDate(0, 0, 1).After(testNow) ||
				strings.HasPrefix(c.rule, "FREQ=HOURLY") || strings.HasPrefix(c.rule, "FREQ=MINUTELY") || strings.HasPrefix(c.rule, "FREQ=SECONDLY")) {
				continue
			}
			cal := repeatingSeries(t, kind, c.start, c.rule, "", "")
			if got := ended(cal, testNow); got != c.over {
				t.Errorf("%s from %v, %s: over %v, want %v", c.rule, c.start, kind.name, got, c.over)
			}
		}
	}
}

// The rule library reads a weekly rule's first week from the series start,
// not from the week's first day, so BYSETPOS counts among fewer days there
// than in the same week a cycle later. In a first week from a Monday, the
// second of a Sunday and a Friday is no date; 20,871 weeks later, in 2426,
// it is the Friday, so the series is not over.
func TestACountedWeeklySeriesWithFewerDatesInItsFirstWeekIsNotOver(t *testing.T) {
	const rule = "FREQ=WEEKLY;INTERVAL=20871;WKST=SU;BYDAY=SU,FR;BYSETPOS=2;COUNT=2"
	for _, kind := range seriesKinds {
		if kind.name == "all-day" {
			continue // Its first day has not ended.
		}
		cal := repeatingSeries(t, kind, time.Date(2026, 9, 14, 9, 0, 0, 0, time.UTC), rule, "", "")
		if listed := listedStarts(t, cal, time.Date(2426, 9, 1, 0, 0, 0, 0, time.UTC), time.Date(2426, 10, 1, 0, 0, 0, 0, time.UTC)); len(listed) != 1 {
			t.Fatalf("%s: listed %v in September 2426", kind.name, listed)
		}
		if ended(cal, testNow) {
			t.Errorf("%s: over", kind.name)
		}
	}
}

// A rule's dates on the clock it is written in come round with the
// calendar's, but a time zone's changes of offset need not: a zone can skip
// a wall time in one year and not in a later one. Here a zone the calendar
// defines skips 02:00 to 03:00 on 14 March 2027 alone, and a series at
// 02:30 on that day every 400 years from 1627 next takes place in 2427.
func TestACountedSeriesOnAWallTimeItsZoneSkipsOnceIsNotOver(t *testing.T) {
	cal := parseICS(t, `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:Test/Once
BEGIN:STANDARD
DTSTART:16000101T000000
TZOFFSETFROM:+0000
TZOFFSETTO:+0000
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:20270314T020000
TZOFFSETFROM:+0000
TZOFFSETTO:+0100
END:DAYLIGHT
BEGIN:STANDARD
DTSTART:20270315T030000
TZOFFSETFROM:+0100
TZOFFSETTO:+0000
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:series
DTSTAMP:20260101T000000Z
DTSTART;TZID=Test/Once:16270314T023000
DTEND;TZID=Test/Once:16270314T033000
RRULE:FREQ=YEARLY;INTERVAL=400;COUNT=3
SUMMARY:Series
END:VEVENT
END:VCALENDAR
`)
	if listed := listedStarts(t, cal, time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2028, 1, 1, 0, 0, 0, 0, time.UTC)); len(listed) != 0 {
		t.Fatalf("listed %v in 2027", listed)
	}
	if listed := listedStarts(t, cal, time.Date(2427, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2428, 1, 1, 0, 0, 0, 0, time.UTC)); len(listed) != 1 {
		t.Fatalf("listed %v in 2427", listed)
	}
	if ended(cal, testNow) {
		t.Error("over")
	}
}

// A rule whose cycle reaches past the year 9999 is read up to its last
// second, as a listing reads it. And the zone of a wall time can be
// further from UTC than a day: ALPS reads an offset of up to 99 hours, 99
// minutes and 99 seconds. Neither series is over.
func TestACountedSeriesAtTheEdgesOfItsReadingIsNotOver(t *testing.T) {
	const zone = "BEGIN:VTIMEZONE\nTZID:Far/West\nBEGIN:STANDARD\nDTSTART:10000101T000000\nTZOFFSETFROM:-3000\nTZOFFSETTO:-3000\nEND:STANDARD\nEND:VTIMEZONE\n"
	for _, c := range []struct {
		name, start, end, zone string
		now                    time.Time
		next                   time.Time
	}{
		{"the last second", "TZID=Europe/Berlin:19991231T235959", "TZID=Europe/Berlin:20000101T005959", "", testNow, time.Date(9999, 12, 31, 22, 59, 59, 0, time.UTC)},
		{"thirty hours west", "TZID=Far/West:10000601T000000", "TZID=Far/West:10000601T010000", zone, time.Date(9000, 6, 2, 3, 0, 0, 0, time.UTC), time.Date(9000, 6, 2, 6, 0, 0, 0, time.UTC)},
	} {
		cal := parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+c.zone+"BEGIN:VEVENT\nUID:series\nDTSTAMP:20260101T000000Z\n"+
			"DTSTART;"+c.start+"\nDTEND;"+c.end+"\nRRULE:FREQ=YEARLY;INTERVAL=8000;COUNT=2\nSUMMARY:Series\nEND:VEVENT\nEND:VCALENDAR\n")
		if listed := listedStarts(t, cal, c.next.Add(-time.Hour), c.next.Add(time.Hour)); len(listed) != 1 {
			t.Fatalf("%s: listed %v around %v", c.name, listed, c.next)
		}
		if ended(cal, c.now) {
			t.Errorf("%s: over", c.name)
		}
	}
}
