package alpscaldav

import (
	"fmt"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
)

// positionsFrom writes the BYSETPOS positions from first to 366 from either
// end.
func positionsFrom(first int) string {
	var positions []string
	for n := first; n <= 366; n++ {
		positions = append(positions, strconv.Itoa(n), strconv.Itoa(-n))
	}
	return strings.Join(positions, ",")
}

// Listing December 2026 and searching all dates read a series whose rule
// names every position BYSETPOS allows at about the cost of the same series
// with the positions one period of its rule can hold, also across the
// periods that give no date: here rules that reach no date at all, which are
// read up to the year 9999. The last one reaches Easter every year, but no
// position past the first. The cost shows in time rather than in
// allocations, so the cheapest of a few readings is compared, with a wide
// margin.
func TestReadingARuleWithEveryPositionTakesAFixedAmountOfWork(t *testing.T) {
	t.Parallel()
	if !returnsWithin(t, 30*time.Second) {
		return
	}
	every := ";BYSETPOS=" + positionsFrom(1)
	from, to := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, c := range []struct{ rule, inReach, every string }{
		// February 30.
		{"FREQ=DAILY;COUNT=5;BYMONTH=2;BYMONTHDAY=30", ";BYSETPOS=1,-1", every},
		// Easter in January.
		{"FREQ=YEARLY;BYEASTER=0;BYMONTH=1", ";BYSETPOS=1,-1", every},
		// 480 times a day: every position is in reach on a day that has one.
		{"FREQ=DAILY;BYHOUR=" + valuesFrom(0, 23, 1) + ";BYMINUTE=" + valuesFrom(0, 57, 3) + ";BYMONTH=2;BYMONTHDAY=30",
			";BYSETPOS=1,-1", every},
		// Easter, one day a year.
		{"FREQ=YEARLY;BYEASTER=0", ";BYSETPOS=2", ";BYSETPOS=" + positionsFrom(2)},
	} {
		name := c.rule
		if len(name) > 50 {
			name = name[:50] + "…"
		}
		read := func(rule string) (string, time.Duration) {
			cal := repeatingSeries(t, seriesKinds[0], time.Date(2016, 1, 5, 9, 0, 0, 0, time.UTC), rule, "", "")
			master := itip.Master(cal)
			var found string
			cheapest := time.Duration(1<<63 - 1)
			for range 3 {
				began := time.Now()
				listed, err := occurrences(t.Context(), cal, master, from, to)
				if err != nil {
					t.Fatalf("%s: %v", name, err)
				}
				match, err := matchingOccurrence(t.Context(), cal, master, testNow, "series")
				if err != nil {
					t.Fatalf("%s: %v", name, err)
				}
				cheapest = min(cheapest, time.Since(began))
				found = fmt.Sprintf("%d occurrences, then %s", len(listed), match.start.UTC().Format(time.RFC3339))
			}
			return found, cheapest
		}
		inReachFound, inReachCost := read(c.rule + c.inReach)
		everyFound, everyCost := read(c.rule + c.every)
		if everyFound != inReachFound {
			t.Errorf("%s: with every position, listed and searched %s; with those in reach, %s", name, everyFound, inReachFound)
		}
		if everyCost > 4*inReachCost+20*time.Millisecond {
			t.Errorf("%s: with every position, listing and searching took %v; with those in reach, %v", name, everyCost, inReachCost)
		}
	}
}

// valuesFrom writes the values from first to last, step apart.
func valuesFrom(first, last, step int) string {
	var values []string
	for n := first; n <= last; n += step {
		values = append(values, strconv.Itoa(n))
	}
	return strings.Join(values, ",")
}
