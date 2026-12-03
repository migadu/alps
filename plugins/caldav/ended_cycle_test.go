package alpscaldav

import (
	"strings"
	"testing"
	"time"

	"github.com/teambition/rrule-go"
)

// Whether a series with a count is over is read from its start up to its
// first occurrence that ends after now. A rule's periods and the calendar
// come round to the same days together after whole 400-year cycles: one for
// an interval of 1, and more when the interval does not divide the days,
// weeks, months or years of a cycle. A rule that gives no date within that
// span after now gives none later. So a series whose rule reaches no date
// at all, here one that asks for the second date of periods that hold one,
// is found over at no more cost than walking its rule for that span and five
// centuries more: from the series start to now, and on towards the year 9999
// as a listing reads, rather than walking it to the year 9999 from its
// start. The library allocates for each period of these rules.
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

// A counted series whose next occurrence lies centuries ahead is not over,
// whether its rule comes round to the same days within a cycle of the
// calendar, or only after more years than are left before 9999 and so is
// read to the year 9999.
func TestACountedSeriesWithAnOccurrenceCenturiesAheadIsNotOver(t *testing.T) {
	start := time.Date(2000, 2, 29, 9, 0, 0, 0, time.UTC)
	for _, rule := range []string{
		"FREQ=YEARLY;INTERVAL=400;COUNT=2",           // 2400
		"FREQ=MONTHLY;INTERVAL=4800;COUNT=2",         // 2400
		"FREQ=DAILY;INTERVAL=146097;COUNT=2",         // 2400
		"FREQ=YEARLY;INTERVAL=4;COUNT=3;BYSETPOS=1",  // 2008: over
		"FREQ=YEARLY;INTERVAL=401;COUNT=2",           // 3604: the first February 29 it steps onto
		"FREQ=YEARLY;INTERVAL=100;COUNT=5;BYMONTH=2", // 2400: no February 29 in 2100 to 2300
	} {
		for _, kind := range seriesKinds {
			cal := repeatingSeries(t, kind, start, rule, "", "")
			want := rule == "FREQ=YEARLY;INTERVAL=4;COUNT=3;BYSETPOS=1"
			if got := ended(cal, testNow); got != want {
				t.Errorf("%s, %s: over %v, want %v", rule, kind.name, got, want)
			}
		}
	}
}
