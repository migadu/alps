package itip

import (
	"fmt"
	"strings"
	"testing"
)

// A rule of any length is worked out once for each year read: a rule longer
// than a kept name, such as one that names every day of the year, is kept
// under a digest of its text, and the times read after the first in the same
// year cost none of its reading.
func TestALongZoneRuleIsWorkedOutOnceAYear(t *testing.T) {
	for _, rule := range []string{
		"FREQ=YEARLY;BYYEARDAY=" + numbers(1, 366) + ";BYSETPOS=-1",
		"FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU;BYMONTHDAY=25" + strings.Repeat(",25", 120),
	} {
		_, ruleReads := countZoneReads(t)
		keptRules.Lock()
		clear(keptRules.byRule)
		keptRules.Unlock()
		cal := testZone(t, winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10")+summer("16010101T020000", rule))
		if _, _, err := Time(cal, inTestZone("20260901T100000")); err != nil {
			t.Fatal(err)
		}
		first := ruleReads()
		for day := 2; day <= 30; day++ {
			if _, _, err := Time(cal, inTestZone(fmt.Sprintf("202609%02dT100000", day))); err != nil {
				t.Fatal(err)
			}
		}
		if more := ruleReads() - first; more != 0 {
			t.Errorf("%.40s…: the zone's rules were worked out %d times more for 29 more days of the same year, want none", rule, more)
		}
	}
}
