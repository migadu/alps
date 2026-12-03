package alpscaldav

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
)

// A rule that repeats within a day on a step that comes round to the same
// times every day, without BYSETPOS, gives each day the times a daily rule
// naming them gives. It is read as that daily rule: a series with a count,
// read from its start, lists its dates years later at the cost of the daily
// rule, and a listing, a search and the check whether it is over give what
// they give for the daily rule.
func TestARuleWithinADayOnTheSameTimesEachDayIsReadAsADailyRule(t *testing.T) {
	from, until := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		start            time.Time
		withinADay, same string
	}{
		{time.Date(2020, 1, 5, 9, 0, 0, 0, time.UTC), "FREQ=SECONDLY;COUNT=250000;BYHOUR=9;BYMINUTE=0;BYSECOND=0", "FREQ=DAILY;COUNT=250000;BYHOUR=9;BYMINUTE=0;BYSECOND=0"},
		{time.Date(2010, 1, 5, 9, 0, 0, 0, time.UTC), "FREQ=MINUTELY;COUNT=250000;BYHOUR=9;BYMINUTE=0", "FREQ=DAILY;COUNT=250000;BYHOUR=9;BYMINUTE=0;BYSECOND=0"},
		{time.Date(2020, 1, 5, 9, 0, 0, 0, time.UTC), "FREQ=SECONDLY;INTERVAL=15;COUNT=250000;BYHOUR=9;BYMINUTE=0", "FREQ=DAILY;COUNT=250000;BYHOUR=9;BYMINUTE=0;BYSECOND=0,15,30,45"},
		{time.Date(2010, 1, 5, 9, 5, 0, 0, time.UTC), "FREQ=MINUTELY;INTERVAL=20;COUNT=250000;BYHOUR=9,17", "FREQ=DAILY;COUNT=250000;BYHOUR=9,17;BYMINUTE=5,25,45;BYSECOND=0"},
		{time.Date(1800, 1, 6, 3, 30, 0, 0, time.UTC), "FREQ=HOURLY;INTERVAL=6;COUNT=250000;BYDAY=TU", "FREQ=DAILY;COUNT=250000;BYDAY=TU;BYHOUR=3,9,15,21;BYMINUTE=30;BYSECOND=0"},
	} {
		for _, kind := range seriesKinds {
			if kind.name == "all-day" {
				continue
			}
			read := func(rule string) (string, time.Duration) {
				cal := repeatingSeries(t, kind, c.start, rule, "", "")
				master := itip.Master(cal)
				var found string
				cheapest := time.Duration(1<<63 - 1)
				for range 3 {
					began := time.Now()
					listed, listErr := occurrences(t.Context(), cal, master, from, until)
					match, matchErr := matchingOccurrence(t.Context(), cal, master, testNow, "series")
					over := ended(cal, testNow)
					cheapest = min(cheapest, time.Since(began))
					var starts []string
					for _, o := range listed {
						starts = append(starts, o.start.UTC().Format("0102T150405"))
					}
					found = fmt.Sprintf("listed %d (%v) from %s, found %s (%v), over %t",
						len(listed), listErr, strings.Join(starts[:min(len(starts), 6)], " "), match.start.UTC().Format(time.RFC3339), matchErr, over)
				}
				return found, cheapest
			}
			withinADay, withinADayCost := read(c.withinADay)
			same, sameCost := read(c.same)
			if withinADay != same {
				t.Errorf("%s, %s from %d: %s\nwant, as %s: %s", c.withinADay, kind.name, c.start.Year(), withinADay, c.same, same)
			}
			if withinADayCost > 4*sameCost+20*time.Millisecond {
				t.Errorf("%s, %s from %d: took %v, %s took %v", c.withinADay, kind.name, c.start.Year(), withinADayCost, c.same, sameCost)
			}
		}
	}
}
