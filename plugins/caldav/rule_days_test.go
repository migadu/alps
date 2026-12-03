package alpscaldav

import (
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
)

// Read a day at a time, a rule that repeats within a day gives the dates it
// gives read whole, from its start and from any later day: with intervals
// that step across days or skip them, on few days of the week, month or
// year, with BYSETPOS and UNTIL, and from starts at odd times.
func TestReadingARuleWithinADayByItsDaysGivesItsDates(t *testing.T) {
	rules := []string{
		"FREQ=HOURLY",
		"FREQ=HOURLY;INTERVAL=5",
		"FREQ=HOURLY;INTERVAL=7;BYMINUTE=0,30",
		"FREQ=HOURLY;BYMINUTE=0,15,30,45;BYSETPOS=2,-1",
		"FREQ=HOURLY;INTERVAL=13;BYDAY=MO,FR",
		"FREQ=HOURLY;INTERVAL=48;BYHOUR=9;BYDAY=MO,TU,WE",
		"FREQ=HOURLY;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
		"FREQ=HOURLY;INTERVAL=5;BYHOUR=9;BYMONTH=2;BYMONTHDAY=29",
		"FREQ=HOURLY;BYDAY=1MO,-1FR;BYHOUR=8,17",
		"FREQ=HOURLY;BYYEARDAY=1,100,-1;BYHOUR=0,23",
		"FREQ=HOURLY;BYWEEKNO=1,20,53;BYHOUR=12",
		"FREQ=HOURLY;BYEASTER=0,1;BYHOUR=10",
		"FREQ=MINUTELY;INTERVAL=7;BYHOUR=9,10",
		"FREQ=MINUTELY;INTERVAL=90;BYDAY=SA,SU",
		"FREQ=MINUTELY;INTERVAL=1441;BYHOUR=9;BYMINUTE=0,1,2,3,4,5",
		"FREQ=MINUTELY;BYHOUR=9;BYMINUTE=0,30;BYMONTHDAY=1,15,-1",
		"FREQ=MINUTELY;BYSECOND=0,30;BYSETPOS=-1;BYHOUR=23;BYMONTH=12",
		"FREQ=MINUTELY;INTERVAL=13;BYMONTH=3,10;BYDAY=-1SU;BYHOUR=1,2,3",
		"FREQ=SECONDLY;BYHOUR=9;BYMINUTE=0;BYSECOND=0,1;BYDAY=MO",
		"FREQ=SECONDLY;INTERVAL=7;BYHOUR=9;BYMINUTE=0;BYDAY=TU,TH",
		"FREQ=SECONDLY;INTERVAL=86401;BYHOUR=9;BYMINUTE=0;BYMONTHDAY=1,2,3,4,5,6,7,8,9,10",
		"FREQ=SECONDLY;INTERVAL=3599;BYMINUTE=0;BYMONTH=1,2",
		"FREQ=SECONDLY;INTERVAL=600;BYDAY=MO;BYMONTH=1;BYSETPOS=1",
	}
	starts := []time.Time{
		time.Date(2016, 2, 29, 9, 0, 0, 0, time.UTC),
		time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC),
		time.Date(2021, 3, 27, 23, 41, 17, 0, time.UTC),
		time.Date(2023, 10, 29, 1, 30, 45, 0, time.UTC),
	}
	for _, rule := range rules {
		t.Run(rule, func(t *testing.T) {
			for _, start := range starts {
				options, err := itip.RecurrenceRule(rule, start)
				if errors.Is(err, itip.ErrRuleReachesNoDate) {
					continue
				} else if err != nil {
					t.Fatal(err)
				}
				// Years of a rule on few days, and weeks of one by the second.
				days := len(options.Bymonth) + len(options.Bymonthday) + len(options.Byyearday) + len(options.Byweekno) + len(options.Byeaster)
				switch {
				case options.Freq < rrule.SECONDLY && days != 0:
					options.Until = start.AddDate(9, 0, 0)
				case options.Freq < rrule.SECONDLY:
					options.Until = start.AddDate(3, 0, 0)
				case days != 0:
					options.Until = start.AddDate(2, 0, 0)
				default:
					options.Until = start.AddDate(0, 0, 40)
				}
				whole, err := itip.NewRule(*options)
				if err != nil {
					t.Fatal(err)
				}
				all := whole.All()
				for _, from := range []time.Time{start, start.AddDate(0, 0, 3).Add(5 * time.Hour), start.AddDate(1, 2, 0)} {
					walk, err := walkByDay(*options, from)
					if err != nil {
						t.Fatal(err)
					}
					var got []time.Time
					for at, ok := walk.nextDate(); ok; at, ok = walk.nextDate() {
						got = append(got, at)
					}
					want := slices.DeleteFunc(slices.Clone(all), func(at time.Time) bool { return at.Before(midnight(from)) })
					if walk.over || !slices.EqualFunc(got, want, time.Time.Equal) {
						i := 0
						for i < min(len(got), len(want)) && got[i].Equal(want[i]) {
							i++
						}
						t.Errorf("%s from %s, read from %s: %d dates, want %d; from the %dth, %v, want %v", rule, start.Format(time.DateTime), from.Format(time.DateTime),
							len(got), len(want), i+1, got[i:min(i+1, len(got))], want[i:min(i+1, len(want))])
					}
				}
			}
		})
	}
}

// A rule whose interval steps onto its times only on days it leaves out is
// given up once finding its next date costs more than maxRuleWork: here every
// seven seconds or minutes from a Wednesday at 09:00, which comes round to
// 09:00 every seventh day, a Wednesday, on Tuesdays.
func TestReadingARuleWithinADayWhoseStepMissesItsDaysEnds(t *testing.T) {
	start := time.Date(2026, 1, 7, 9, 0, 0, 0, time.UTC)
	for _, rule := range []string{
		"FREQ=SECONDLY;INTERVAL=7;BYHOUR=9;BYMINUTE=0;BYSECOND=0;BYDAY=TU",
		"FREQ=MINUTELY;INTERVAL=7;BYHOUR=9;BYMINUTE=0;BYDAY=TU",
	} {
		options, err := itip.RecurrenceRule(rule, start)
		if err != nil {
			t.Fatal(err)
		}
		walk, err := walkByDay(*options, start)
		if err != nil {
			t.Fatal(err)
		}
		if at, ok := walk.nextDate(); ok || !walk.over || walk.work() > 2*maxRuleWork {
			t.Errorf("%s: gave %s, %t, over %t after %d", rule, at, ok, walk.over, walk.work())
		}
	}
}
