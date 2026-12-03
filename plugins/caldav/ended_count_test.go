package alpscaldav

import (
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
)

// A series with a count is over when the listing reads its last occurrence
// and that has ended, however long ago it started and however many
// positions its rule names: a count reached early ends the reading there.
// It is over too when it has exactly as many occurrences as the listing
// reads at most.
func TestACountedSeriesIsOverWhenTheListingReadsItToItsEnd(t *testing.T) {
	var positions []string
	for n := 1; n <= 25; n++ {
		positions = append(positions, strconv.Itoa(n), strconv.Itoa(-n))
	}
	for name, c := range map[string]struct{ start, rule string }{
		"three weekdays of January 1950, by fifty positions": {"19500102T090000Z", "FREQ=MONTHLY;COUNT=3;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=" + strings.Join(positions, ",")},
		"250,000 days from 1300":                             {"13000101T090000Z", "FREQ=DAILY;COUNT=" + strconv.Itoa(maxRuleSteps)},
	} {
		t.Run(name, func(t *testing.T) {
			start, err := time.Parse("20060102T150405Z", c.start)
			if err != nil {
				t.Fatal(err)
			}
			cal := parseICS(t, calendarWith(eventWith("DTSTART:"+c.start+"\nDTEND:"+start.Add(time.Hour).Format("20060102T150405Z")+
				"\nRRULE:"+c.rule+"\n")))
			if _, err := occurrences(t.Context(), cal, itip.Master(cal), testNow.AddDate(0, -1, 0), testNow); err != nil {
				t.Fatalf("the listing does not read it: %v", err)
			}
			if !ended(cal, testNow) {
				t.Error("not over")
			}
		})
	}
}
