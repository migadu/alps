package itip

import (
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/teambition/rrule-go"
)

// A weekday comes round at most five times in a month. Where a rule counts a
// weekday's ordinal within a month, as a monthly rule and a yearly one with
// BYMONTH do, an ordinal past five names no day: it is left out, and a rule
// whose BYDAY names only such ordinals reaches no date, with a start or
// without one. A yearly rule without BYMONTH counts within the year, where a
// weekday comes round up to 53 times, and a daily or weekly rule reads no
// ordinal.
func TestRecurrenceRuleKeepsTheOrdinalsAMonthHolds(t *testing.T) {
	for _, test := range []struct {
		rule string
		want []rrule.Weekday
	}{
		{"FREQ=MONTHLY;BYDAY=1MO,-6MO,7FR,-5SU", []rrule.Weekday{rrule.MO.Nth(1), rrule.SU.Nth(-5)}},
		{"FREQ=YEARLY;BYMONTH=8;BYDAY=5MO,53MO,TU", []rrule.Weekday{rrule.MO.Nth(5), rrule.TU}},
		{"FREQ=YEARLY;BYDAY=53MO,-53FR", []rrule.Weekday{rrule.MO.Nth(53), rrule.FR.Nth(-53)}},
		{"FREQ=WEEKLY;BYDAY=MO,FR", []rrule.Weekday{rrule.MO, rrule.FR}},
		{"FREQ=MONTHLY;BYDAY=-6MO", nil},
		{"FREQ=MONTHLY;BYDAY=7FR,-31SU;COUNT=3", nil},
		{"FREQ=YEARLY;BYMONTH=8;BYDAY=53MO", nil},
		{"FREQ=YEARLY;BYMONTH=1;BYDAY=-53MO", nil},
	} {
		for _, start := range []time.Time{{}, time.Date(2026, time.January, 5, 9, 0, 0, 0, time.UTC)} {
			options, err := RecurrenceRule(test.rule, start)
			var got []rrule.Weekday
			if options != nil {
				got = options.Byweekday
			}
			if test.want == nil {
				if !errors.Is(err, ErrRuleReachesNoDate) {
					t.Errorf("%s from %v: read BYDAY as %v, %v; want a rule that reaches no date", test.rule, start.Year(), got, err)
				}
				continue
			}
			if err != nil || !slices.Equal(got, test.want) {
				t.Errorf("%s from %v: read BYDAY as %v, %v; want %v", test.rule, start.Year(), got, err, test.want)
			}
		}
	}
}

// A time zone's observance whose rule names only ordinals a month cannot hold
// keeps the onset of its start.
func TestAZoneRuleWhoseOrdinalsAMonthCannotHoldKeepsItsStart(t *testing.T) {
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("reading a time in the zone failed: %v", r)
		}
	}()
	cal := testZone(t, winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10")+
		summer("16010325T020000", "FREQ=YEARLY;BYMONTH=3;BYDAY=-53SU"))
	for wall, want := range map[string]string{"16010401T120000": "+0200", "20260701T120000": "+0100"} {
		if got, _, err := Time(cal, inTestZone(wall)); err != nil || got.Format("-0700") != want {
			t.Errorf("%s read as %v (%v), want offset %s", wall, got, err, want)
		}
	}
}

// The days of an all-day series follow the ordinals a month holds, and a
// series whose rule names only others has the day of its start.
func TestAnAllDaySeriesKeepsTheOrdinalsAMonthHolds(t *testing.T) {
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("reading the days of the series failed: %v", r)
		}
	}()
	for rule, want := range map[string]map[string]bool{
		"FREQ=MONTHLY;BYDAY=-6MO":                 {"2026-01-05": true, "2026-02-02": false, "2026-03-30": false},
		"FREQ=YEARLY;BYMONTH=1,2;BYDAY=-53MO":     {"2026-01-05": true, "2027-01-04": false, "2027-02-22": false},
		"FREQ=MONTHLY;BYDAY=1MO,-6MO":             {"2026-01-05": true, "2026-02-02": true, "2026-02-23": false},
		"FREQ=YEARLY;BYMONTH=2;BYDAY=-1MO,53MO":   {"2026-02-23": true, "2027-02-22": true, "2027-02-01": false},
		"FREQ=MONTHLY;COUNT=3;BYDAY=1MO,7MO,-7MO": {"2026-02-02": true, "2026-03-02": true, "2026-04-06": false},
	} {
		days := newSeriesDays(Master(allDayRuleSeries(t, "20260105", rule)))
		for day, has := range want {
			at, _ := time.Parse(time.DateOnly, day)
			if got := days.has(at); got != has {
				t.Errorf("%s: has(%s) = %t, want %t", rule, day, got, has)
			}
		}
	}
}

// A value out of its range is refused as the library refuses it, in a rule
// that counts a weekday's ordinal within a month as in any other: an ordinal
// past 53, and any other value out of range in a rule whose BYDAY names only
// ordinals a month cannot hold.
func TestARuleWithAValueOutOfRangeIsRefusedWhateverItsOrdinals(t *testing.T) {
	start := time.Date(2026, 1, 5, 9, 0, 0, 0, time.UTC)
	for _, rule := range []string{
		"FREQ=MONTHLY;BYDAY=54MO",
		"FREQ=MONTHLY;BYDAY=1MO,54MO",
		"FREQ=YEARLY;BYMONTH=8;BYDAY=-54MO",
		"FREQ=MONTHLY;BYDAY=-6MO;BYMONTHDAY=40",
		"FREQ=MONTHLY;BYDAY=-6MO;BYHOUR=25",
		"FREQ=YEARLY;BYMONTH=8;BYDAY=53MO;BYSETPOS=0",
	} {
		err := func() error {
			opt, err := RecurrenceRule(rule, start)
			if err != nil {
				return err
			}
			_, err = NewRule(*opt)
			return err
		}()
		if err == nil || errors.Is(err, ErrRuleReachesNoDate) {
			t.Errorf("%s: read with %v, want it refused", rule, err)
		}
	}
}
