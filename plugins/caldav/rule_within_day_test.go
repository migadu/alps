package alpscaldav

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
)

// A rule that repeats within a day lists the dates it gives from its start,
// whatever window is asked for: with an interval that steps across days, on
// a few days of the week, month or year, with BYSETPOS, COUNT and UNTIL,
// across the changes of summer time in Berlin, and floating. Where the series
// has no zone, that is also what its rule gives walked from DTSTART.
func TestARuleWithinADayListsTheDatesItGivesFromItsStart(t *testing.T) {
	rules := []string{
		"FREQ=HOURLY;INTERVAL=5",
		"FREQ=HOURLY;INTERVAL=7;BYDAY=MO,FR;BYMINUTE=0,30",
		"FREQ=HOURLY;INTERVAL=13;BYMONTH=3,10;BYDAY=SU",
		"FREQ=HOURLY;BYMONTH=3,10;BYDAY=-1SU;BYHOUR=1,2,3",
		"FREQ=HOURLY;INTERVAL=11;BYHOUR=9,10;BYDAY=MO,TU,WE",
		"FREQ=HOURLY;BYMINUTE=0,15,30,45;BYSETPOS=2,-1;BYDAY=TU",
		"FREQ=HOURLY;INTERVAL=3;COUNT=500;BYDAY=WE,SA",
		"FREQ=MINUTELY;INTERVAL=90;BYDAY=SA,SU",
		"FREQ=MINUTELY;INTERVAL=7;BYHOUR=9;BYMONTHDAY=1,15,-1",
		"FREQ=MINUTELY;INTERVAL=1441;BYHOUR=9",
		"FREQ=MINUTELY;INTERVAL=30;BYMONTH=2;BYMONTHDAY=29",
		"FREQ=MINUTELY;INTERVAL=45;UNTIL=20260401T000000Z;BYDAY=SU",
		"FREQ=SECONDLY;INTERVAL=5400;BYDAY=MO,TH",
		"FREQ=SECONDLY;INTERVAL=86401;BYHOUR=9;BYMONTHDAY=1,2,3,4,5,6,7,8,9,10",
	}
	var windows [][2]time.Time
	for month := range 12 {
		first := time.Date(2026, 1+time.Month(month), 1, 0, 0, 0, 0, time.UTC)
		windows = append(windows, [2]time.Time{first, first.AddDate(0, 1, 0)})
	}
	for _, day := range []time.Time{
		time.Date(2026, 3, 29, 0, 0, 0, 0, time.UTC),
		time.Date(2026, 10, 25, 0, 0, 0, 0, time.UTC),
		time.Date(2028, 2, 29, 0, 0, 0, 0, time.UTC),
	} {
		windows = append(windows, [2]time.Time{day, day.Add(24 * time.Hour)})
	}
	windows = append(windows, [2]time.Time{time.Date(2028, 2, 1, 0, 0, 0, 0, time.UTC), time.Date(2028, 3, 1, 0, 0, 0, 0, time.UTC)})
	first, last := time.Date(2025, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2028, 4, 1, 0, 0, 0, 0, time.UTC)
	for _, rule := range rules {
		for _, start := range []time.Time{time.Date(2025, 10, 31, 9, 30, 0, 0, time.UTC), time.Date(2026, 3, 28, 23, 45, 10, 0, time.UTC)} {
			for _, kind := range seriesKinds[:3] {
				name := fmt.Sprintf("%s from %s, %s", rule, start.Format(time.DateTime), kind.name)
				cal := repeatingSeries(t, kind, start, rule, "", "")
				everything, err := occurrences(t.Context(), cal, itip.Master(cal), first, last)
				if err != nil {
					t.Fatalf("%s: %v", name, err)
				}
				var want []string
				for _, occurrence := range everything {
					want = append(want, occurrence.start.UTC().Format(time.RFC3339))
				}
				if kind.name != "Berlin" {
					options, err := rrule.StrToROption(rule)
					if err != nil {
						t.Fatal(err)
					}
					options.Dtstart = start
					reference, err := rrule.NewRRule(*options)
					if err != nil {
						t.Fatal(err)
					}
					// The series starts at DTSTART whether the rule gives it
					// or not.
					fromRule := []string{start.Format(time.RFC3339)}
					for _, at := range reference.Between(first.Add(-time.Hour), last, true) {
						if at.Add(time.Hour).After(first) && !at.Equal(start) {
							fromRule = append(fromRule, at.Format(time.RFC3339))
						}
					}
					slices.Sort(fromRule)
					if !slices.Equal(want, fromRule) {
						t.Errorf("%s: listed %d dates, the rule gives %d", name, len(want), len(fromRule))
					}
				}
				for _, window := range windows {
					var inWindow []string
					for _, occurrence := range everything {
						if eventOverlaps(occurrence.start, occurrence.end, window[0], window[1]) {
							inWindow = append(inWindow, occurrence.start.UTC().Format(time.RFC3339))
						}
					}
					listed, err := occurrences(t.Context(), cal, itip.Master(cal), window[0], window[1])
					if err != nil {
						t.Fatalf("%s, %s: %v", name, window[0].Format(time.DateOnly), err)
					}
					var got []string
					for _, occurrence := range listed {
						got = append(got, occurrence.start.UTC().Format(time.RFC3339))
					}
					if !slices.Equal(got, inWindow) {
						t.Errorf("%s, %s to %s: listed %v, from the start %v", name, window[0].Format(time.DateOnly), window[1].Format(time.DateOnly), got, inWindow)
					}
				}
			}
		}
	}
}

// Listing December 2026, searching all dates, telling whether the series is
// over and ticking off a task with the same rule read a rule that repeats
// within a day, but only on a few days, at about the cost of the same dates
// written as a daily rule, however far apart the days lie: here a leap day
// that is a Monday, which comes every 28 years or so, and Easter on March
// 22, which came in 1818 and comes next in 2285. Passing a day costs time
// rather than allocations, so the cheapest of a few readings is compared,
// with a wide margin.
func TestReadingARuleWithinADayOnFewDaysTakesAFixedAmountOfWork(t *testing.T) {
	t.Parallel()
	if !returnsWithin(t, 30*time.Second) {
		return
	}
	from, to := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	leapMonday, easter := time.Date(2016, 2, 29, 9, 0, 0, 0, time.UTC), time.Date(1818, 3, 22, 9, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		start                time.Time
		withinADay, everyDay string
	}{
		{leapMonday, "FREQ=SECONDLY;BYHOUR=9;BYMINUTE=0;BYSECOND=0;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
			"FREQ=DAILY;BYHOUR=9;BYMINUTE=0;BYSECOND=0;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO"},
		{leapMonday, "FREQ=SECONDLY;COUNT=2;BYHOUR=9;BYMINUTE=0;BYSECOND=0;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
			"FREQ=DAILY;COUNT=2;BYHOUR=9;BYMINUTE=0;BYSECOND=0;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO"},
		{easter, "FREQ=MINUTELY;BYHOUR=9;BYMINUTE=0;BYEASTER=0;BYMONTH=3;BYMONTHDAY=22",
			"FREQ=DAILY;BYHOUR=9;BYMINUTE=0;BYSECOND=0;BYEASTER=0;BYMONTH=3;BYMONTHDAY=22"},
		{easter, "FREQ=HOURLY;BYEASTER=0;BYMONTH=3;BYMONTHDAY=22",
			"FREQ=DAILY;BYHOUR=0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23;BYMINUTE=0;BYSECOND=0;BYEASTER=0;BYMONTH=3;BYMONTHDAY=22"},
	} {
		read := func(rule string) (string, time.Duration) {
			cal := repeatingSeries(t, seriesKinds[0], c.start, rule, "", "")
			master := itip.Master(cal)
			stamp := c.start.Format("20060102T150405Z")
			var found string
			cheapest := time.Duration(1<<63 - 1)
			for range 3 {
				todo := newTodo("x", setProp(ical.PropDateTimeStart, stamp), setProp(ical.PropDue, stamp), setProp(ical.PropRecurrenceRule, rule))
				began := time.Now()
				listed, listErr := occurrences(t.Context(), cal, master, from, to)
				match, matchErr := matchingOccurrence(t.Context(), cal, master, testNow, "series")
				over := ended(cal, testNow)
				tickErr := completeTask(todo, true, testNow)
				cheapest = min(cheapest, time.Since(began))
				count := ""
				for _, part := range strings.Split(valueIn(todo, ical.PropRecurrenceRule), ";") {
					if strings.HasPrefix(part, "COUNT=") {
						count = " with " + part
					}
				}
				found = fmt.Sprintf("listed %d (%v), found %s (%v), over %t, ticked off to %s%s (%v)",
					len(listed), listErr, match.start.UTC().Format(time.RFC3339), matchErr, over,
					valueIn(todo, ical.PropDateTimeStart), count, tickErr)
			}
			return found, cheapest
		}
		withinADayFound, withinADayCost := read(c.withinADay)
		everyDayFound, everyDayCost := read(c.everyDay)
		if withinADayFound != everyDayFound {
			t.Errorf("%s: %s; as a daily rule, %s", c.withinADay, withinADayFound, everyDayFound)
		}
		if withinADayCost > 4*everyDayCost+20*time.Millisecond {
			t.Errorf("%s: took %v; as a daily rule, %v", c.withinADay, withinADayCost, everyDayCost)
		}
	}
}
