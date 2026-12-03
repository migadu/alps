package itip

import (
	"fmt"
	"strings"
	"testing"
)

// No zone changes its offset twice in a day. An observance rule that names
// more than one time of a day is not read, as a rule that repeats within a day
// is not, and the observance keeps the onset of its start. A rule that names
// one time more than once names one time, and is read.
func TestAZoneRuleNamingMoreThanOneTimeOfADayKeepsItsStart(t *testing.T) {
	winterSince1601 := winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10")
	for _, test := range []struct {
		rule string
		// The offset on 2026-11-01, after winter's onset of 2026-10-25.
		after string
	}{
		{"FREQ=DAILY;BYHOUR=2,14", "+0100"},
		{"FREQ=DAILY;BYMINUTE=0,30", "+0100"},
		{"FREQ=DAILY;BYSECOND=0,30", "+0100"},
		{"FREQ=WEEKLY;BYDAY=SU;BYHOUR=2,14", "+0100"},
		{"FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=1;BYHOUR=2,3", "+0100"},
		{"FREQ=DAILY;BYHOUR=2,2", "+0200"},
		{"FREQ=DAILY;BYHOUR=2;BYMINUTE=0;BYSECOND=0", "+0200"},
	} {
		cal := testZone(t, winterSince1601+summer("20260301T020000", test.rule))
		for wall, want := range map[string]string{
			"20260215T100000": "+0100",
			"20260916T100000": "+0200",
			"20261101T100000": test.after,
		} {
			if got, _, err := Time(cal, inTestZone(wall)); err != nil || got.Format("-0700") != want {
				t.Errorf("%s: %s read as %v (%v), want offset %s", test.rule, wall, got, err, want)
			}
		}
	}
}

// numbers lists the whole numbers from first to last, joined by commas.
func numbers(first, last int) string {
	var list []string
	for n := first; n <= last; n++ {
		list = append(list, fmt.Sprint(n))
	}
	return strings.Join(list, ",")
}

// Reading a time in a zone whose rule names every time of a day costs about
// what it costs in the same zone with a rule that names one.
func TestAZoneRuleNamingManyTimesOfADayIsReadWithinAFixedAmountOfWork(t *testing.T) {
	everyTime := ";BYHOUR=" + numbers(0, 23) + ";BYMINUTE=" + numbers(0, 59) + ";BYSECOND=" + numbers(0, 59)
	for _, rule := range []string{
		"FREQ=DAILY;COUNT=10000000",
		"FREQ=YEARLY;COUNT=10000000",
		"FREQ=DAILY",
	} {
		zone := winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10") + summer("16010101T020000", rule)
		oneTime := timeCost(t, zone, "20260916T100000")
		manyTimes := timeCost(t, strings.Replace(zone, rule, rule+everyTime, 1), "20260916T100000")
		if manyTimes > 4*oneTime {
			t.Errorf("%s: a time in a zone whose rule names every time of a day took %v, naming one %v", rule, manyTimes, oneTime)
		}
	}
}
