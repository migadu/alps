package itip

import (
	"strings"
	"testing"
	"time"
)

// An observance rule that picks more than one BYSETPOS position of its
// periods, or that counts from Easter (BYEASTER, which iCalendar does not
// have), is not read, and the observance keeps the onset of its start. A rule
// that picks one position is read.
func TestAZoneRuleOfManyPositionsOrFromEasterKeepsItsStart(t *testing.T) {
	winterSince1601 := winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10")
	for _, test := range []struct {
		rule string
		// The offset at a time after winter's onset of 2026-10-25, and the
		// time.
		wall, want string
	}{
		{"FREQ=MONTHLY;BYMONTHDAY=1,15;BYSETPOS=1,2", "20261101T100000", "+0100"},
		{"FREQ=YEARLY;BYMONTH=11;BYDAY=SU;BYSETPOS=1,-1", "20261101T100000", "+0100"},
		{"FREQ=MONTHLY;BYMONTHDAY=1,15;BYSETPOS=1", "20261101T100000", "+0200"},
		{"FREQ=YEARLY;BYMONTH=11;BYDAY=SU;BYSETPOS=1", "20261101T100000", "+0200"},
		// Easter 2027 is March 28.
		{"FREQ=YEARLY;BYEASTER=0", "20270410T100000", "+0100"},
		{"FREQ=DAILY;BYEASTER=0", "20270410T100000", "+0100"},
		{"FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "20270410T100000", "+0200"},
	} {
		cal := testZone(t, winterSince1601+summer("20260301T020000", test.rule))
		for wall, want := range map[string]string{
			"20260215T100000": "+0100",
			"20260916T100000": "+0200",
			test.wall:         test.want,
		} {
			if got, _, err := Time(cal, inTestZone(wall)); err != nil || got.Format("-0700") != want {
				t.Errorf("%s: %s read as %v (%v), want offset %s", test.rule, wall, got, err, want)
			}
		}
	}
}

// A rule with a count is counted from its observance's start for its first
// 1,000 intervals and at most its first 1,000 onsets, a yearly rule as the
// others, and a later time keeps the rule's last onset within them.
func TestACountedZoneRuleIsReadForItsFirstThousandOnsets(t *testing.T) {
	for name, test := range map[string]struct {
		observances string
		offsets     map[string]string
	}{
		// 2020-01-01 and 1,000 days are 2022-09-27.
		"summer from each day of the year": {
			summer("20200101T020000", "FREQ=YEARLY;COUNT=5000;BYDAY=MO,TU,WE,TH,FR,SA,SU") + winter("20200101T140000", "FREQ=DAILY"),
			map[string]string{"20220926T100000": "+0200", "20220927T100000": "+0100", "20260916T100000": "+0100"},
		},
		// 1,000 years from 1000 end with 1999.
		"summer from each March from the year 1000": {
			winter("10000101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10") + summer("10000101T020000", "FREQ=YEARLY;COUNT=5000;BYDAY=-1SU;BYMONTH=3"),
			map[string]string{"19990701T120000": "+0200", "20260701T120000": "+0100"},
		},
	} {
		cal := testZone(t, test.observances)
		for wall, want := range test.offsets {
			if got, _, err := Time(cal, inTestZone(wall)); err != nil || got.Format("-0700") != want {
				t.Errorf("%s: %s read as %v (%v), want offset %s", name, wall, got, err, want)
			}
		}
	}
}

// Reading a time in a zone costs about what it costs in the same zone
// defined from shortly before, however long before the zone is defined from,
// whatever its rules.
func TestAZoneRuleIsReadWithinAFixedAmountOfWorkWhateverItsStart(t *testing.T) {
	everyDay := "BYDAY=MO,TU,WE,TH,FR,SA,SU"
	for _, test := range []struct {
		rule, far, near, wall string
	}{
		{"FREQ=YEARLY;COUNT=10000000;BYYEARDAY=" + numbers(1, 366) + ";BYSETPOS=" + numbers(1, 366) + "," + strings.ReplaceAll("-"+numbers(1, 366), ",", ",-"), "16010101T020000", "20250101T020000", "20260916T100000"},
		{"FREQ=YEARLY;COUNT=99999999;" + everyDay + ";BYSETPOS=" + numbers(1, 52), "16010101T020000", "20250101T020000", "20260916T100000"},
		{"FREQ=MONTHLY;COUNT=10000000;BYMONTHDAY=" + numbers(1, 31) + ";BYSETPOS=" + numbers(1, 31), "16010101T020000", "20250101T020000", "20260916T100000"},
		{"FREQ=YEARLY;COUNT=10000000;" + everyDay, "16010101T020000", "20250101T020000", "20260916T100000"},
		{"FREQ=YEARLY;COUNT=10000000;" + everyDay, "00010101T020000", "99980101T020000", "99990916T100000"},
		{"FREQ=YEARLY;" + everyDay, "16040229T020000", "20240229T020000", "20270916T100000"},
	} {
		zone := winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10") + summer(test.far, test.rule)
		far := timeCost(t, zone, test.wall)
		near := timeCost(t, strings.Replace(zone, "DTSTART:"+test.far, "DTSTART:"+test.near, 1), test.wall)
		if far > 4*near+200*time.Microsecond {
			name := test.rule
			if len(name) > 60 {
				name = name[:60] + "…"
			}
			t.Errorf("%s: a time in %s in a zone from %s took %v, from %s %v", name, test.wall[:4], test.far[:8], far, test.near[:8], near)
		}
	}
}
