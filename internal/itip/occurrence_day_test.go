package itip

import (
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/teambition/rrule-go"
)

func TestOccurrenceDayLimitsRuleExpansion(t *testing.T) {
	series := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
	master := Master(series)
	const denseRule = "FREQ=SECONDLY;INTERVAL=7"

	// A rule that repeats within a day gives times, not days: it is not
	// asked, and the nearer midnight decides unless an RDATE names a day.
	for _, test := range []struct{ name, rule, value, rdate, want string }{
		{"rule repeating within a day", denseRule, "20260922T110000Z", "", "20260922"},
		{"rule repeating within a day, later", denseRule, "20261013T110000Z", "", "20261013"},
		{"explicit date beside such a rule", denseRule, "20261013T110000Z", "20261014", "20261014"},
		{"date rule ignores clock selectors", "FREQ=WEEKLY;BYHOUR=9", "20260922T110000Z", "", "20260923"},
	} {
		t.Run(test.name, func(t *testing.T) {
			item := CloneComponent(master)
			item.Props.Get(ical.PropRecurrenceRule).Value = test.rule
			if test.rdate != "" {
				date := ical.NewProp(ical.PropRecurrenceDates)
				date.Params.Set(ical.ParamValue, string(ical.ValueDate))
				date.Value = test.rdate
				item.Props.Set(date)
			}
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = test.value
			day, err := OccurrenceDay(series, rid, item)
			if err != nil || day.Format("20060102") != test.want {
				t.Fatalf("OccurrenceDay(%q) = %v, %v; want %s", test.value, day, err, test.want)
			}
		})
	}
}

// allDayRuleSeries is an all-day series from start that repeats by rule.
func allDayRuleSeries(t *testing.T, start, rule string) *ical.Calendar {
	t.Helper()
	first, err := time.Parse("20060102", start)
	if err != nil {
		t.Fatal(err)
	}
	return parse(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:days\nDTSTAMP:20260101T000000Z\n"+
		"DTSTART;VALUE=DATE:"+start+"\nDTEND;VALUE=DATE:"+first.AddDate(0, 0, 1).Format("20060102")+"\n"+
		"RRULE:"+rule+"\nSUMMARY:Days\nEND:VEVENT\nEND:VCALENDAR\n")
}

// A UTC time between 10:00 and 12:00 asks the series which of two days it
// has: here Monday, November 30, 2026 or Tuesday, December 1. A series that
// started four centuries ago follows the same calendar as one that started
// ten years ago, and its day is read the same way, at the same cost.
func TestOccurrenceDayDoesNotDependOnTheSeriesAge(t *testing.T) {
	for _, rule := range []string{
		"FREQ=DAILY;BYMONTHDAY=1",
		"FREQ=WEEKLY;BYDAY=TU",
		"FREQ=MONTHLY;BYDAY=1TU",
		"FREQ=YEARLY;BYMONTH=12;BYDAY=1TU",
	} {
		read := func(start string) (float64, time.Time) {
			cal := allDayRuleSeries(t, start, rule)
			master := Master(cal)
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = "20261130T110000Z"
			var day time.Time
			allocations := testing.AllocsPerRun(5, func() {
				var err error
				if day, err = OccurrenceDay(cal, rid, master); err != nil {
					t.Fatal(err)
				}
			})
			return allocations, day
		}
		recent, recentDay := read("20160101")
		old, oldDay := read("16160101")
		if recentDay.Format(time.DateOnly) != "2026-12-01" || !oldDay.Equal(recentDay) {
			t.Errorf("%s: read as %s in a series from 1616, %s in one from 2016; want 2026-12-01",
				rule, oldDay.Format(time.DateOnly), recentDay.Format(time.DateOnly))
		}
		if old > 2*recent {
			t.Errorf("%s: reading the day took %.0f allocations in a series from 1616, %.0f in one from 2016", rule, old, recent)
		}
	}
}

// seriesHasDay asks the all-day series master about one day, as a single
// OccurrenceDay does.
func seriesHasDay(master *ical.Component, day time.Time) bool {
	return newSeriesDays(master).has(day)
}

// The days seriesHasDay finds are those the rule reaches from DTSTART, for
// every kind of rule an all-day series can have, whether each day is asked
// about once or the series is asked about many days.
func TestSeriesHasDayFollowsTheRuleFromItsStart(t *testing.T) {
	rules := []string{
		"FREQ=DAILY",
		"FREQ=DAILY;INTERVAL=3",
		"FREQ=DAILY;INTERVAL=2;BYMONTH=2,3;BYDAY=MO,FR",
		"FREQ=DAILY;INTERVAL=4;UNTIL=20261231T235959Z",
		"FREQ=DAILY;COUNT=500",
		"FREQ=WEEKLY",
		"FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE",
		"FREQ=WEEKLY;INTERVAL=3;WKST=SU;BYDAY=SU,SA",
		"FREQ=WEEKLY;BYDAY=TU,TH;COUNT=100",
		"FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1",
		"FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,WE,SA;BYSETPOS=-1",
		"FREQ=MONTHLY",
		"FREQ=MONTHLY;INTERVAL=5",
		"FREQ=MONTHLY;BYDAY=-1FR",
		"FREQ=MONTHLY;BYMONTHDAY=-1,15;BYSETPOS=1",
		"FREQ=MONTHLY;INTERVAL=2;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
		"FREQ=MONTHLY;UNTIL=20260101",
		"FREQ=YEARLY",
		"FREQ=YEARLY;INTERVAL=2",
		"FREQ=YEARLY;BYWEEKNO=1,52;BYDAY=MO",
		"FREQ=YEARLY;BYYEARDAY=-1,100",
		"FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29",
		"FREQ=YEARLY;INTERVAL=3;BYMONTH=1,7;BYDAY=2TU",
		"FREQ=YEARLY;BYMONTH=3;COUNT=40",
		"FREQ=YEARLY;WKST=SU;BYWEEKNO=-1,53;BYDAY=SA",
	}
	last := time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC)
	for _, start := range []string{"20240131", "20240229", "20230105"} {
		for _, rule := range rules {
			master := Master(allDayRuleSeries(t, start, rule))
			first, _ := time.Parse("20060102", start)
			options, err := rrule.StrToROption(rule)
			if err != nil {
				t.Fatal(err)
			}
			options.Dtstart = first
			recurrence, err := rrule.NewRRule(*options)
			if err != nil {
				t.Fatal(err)
			}
			reached := map[time.Time]bool{first: true}
			for _, at := range recurrence.Between(first, last, true) {
				reached[at] = true
			}
			days := newSeriesDays(master)
			for day := last; !day.Before(first.AddDate(0, 0, -7)); day = day.AddDate(0, 0, -1) {
				if day.YearDay()%3 == 0 || reached[day] {
					if got := seriesHasDay(master, day); got != reached[day] {
						t.Errorf("%s from %s: seriesHasDay(%s) = %t, want %t", rule, start, day.Format(time.DateOnly), got, reached[day])
					}
				}
				if got := days.has(day); got != reached[day] {
					t.Errorf("%s from %s: asked about many days, has(%s) = %t, want %t", rule, start, day.Format(time.DateOnly), got, reached[day])
				}
			}
		}
	}
}

// Reading the day of a value between 10:00 and 12:00 UTC asks the series
// about two days. However its rule is written, the work stays within a fixed
// bound. A rule that repeats within a day gives times, not days, and is not
// walked; a count is walked once, within the expansion limit; and a rule
// that reaches no day is given up within two 400-year cycles of the
// calendar, after which the calendar repeats. Allocations count the work.
func TestOccurrenceDayStaysWithinAFixedBound(t *testing.T) {
	read := func(rule string) float64 {
		cal := allDayRuleSeries(t, "20260916", rule)
		master := Master(cal)
		rid := ical.NewProp(ical.PropRecurrenceID)
		rid.Value = "20260922T110000Z"
		return testing.AllocsPerRun(1, func() {
			if _, err := OccurrenceDay(cal, rid, master); err != nil {
				t.Fatal(err)
			}
		})
	}
	weekly := read("FREQ=WEEKLY")
	for _, rule := range []string{
		"FREQ=MINUTELY;COUNT=400000",
		"FREQ=SECONDLY",
		"FREQ=SECONDLY;BYMONTH=2;BYMONTHDAY=30",
		"FREQ=HOURLY;BYMONTH=2;BYMONTHDAY=30;BYDAY=1MO",
	} {
		if allocations := read(rule); allocations > 2*weekly {
			t.Errorf("%s: reading the day took %.0f allocations, %.0f for a weekly series", rule, allocations, weekly)
		}
	}

	// The first Monday of a February that is its 30th never comes. Walking
	// that rule for two cycles is the most the day may cost.
	const never = "FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30;BYDAY=1MO"
	options, err := rrule.StrToROption(never)
	if err != nil {
		t.Fatal(err)
	}
	options.Dtstart = time.Date(9199, 1, 1, 0, 0, 0, 0, time.UTC)
	cycles := testing.AllocsPerRun(1, func() {
		recurrence, err := rrule.NewRRule(*options)
		if err != nil {
			t.Fatal(err)
		}
		if at, ok := recurrence.Iterator()(); ok {
			t.Fatalf("the rule reached %v", at)
		}
	})
	if allocations := read(never); allocations > cycles {
		t.Errorf("%s: reading the day took %.0f allocations, walking the rule for two cycles %.0f", never, allocations, cycles)
	}
}

func TestOccurrenceDayDoesNotWalkCountPastTheQueriedDay(t *testing.T) {
	allocations := func(count string) float64 {
		cal := allDayRuleSeries(t, "20260916", "FREQ=MONTHLY;BYDAY=1MO;COUNT="+count)
		master := Master(cal)
		rid := ical.NewProp(ical.PropRecurrenceID)
		rid.Value = "20260916T110000Z"
		return testing.AllocsPerRun(5, func() {
			day, err := OccurrenceDay(cal, rid, master)
			if err != nil || day.Format(time.DateOnly) != "2026-09-16" {
				t.Fatalf("OccurrenceDay returned %v, %v; want September 16", day, err)
			}
		})
	}
	short, long := allocations("2"), allocations("600")
	if long > 2*short {
		t.Errorf("looking at the start used %.0f allocations with COUNT=600 and %.0f with COUNT=2", long, short)
	}
}

func TestOccurrenceDayKeepsTheCalendarYearForEaster(t *testing.T) {
	cal := allDayRuleSeries(t, "20250420", "FREQ=YEARLY;BYEASTER=0")
	rid := ical.NewProp(ical.PropRecurrenceID)
	rid.Value = "20290331T110000Z"
	day, err := OccurrenceDay(cal, rid, Master(cal))
	if err != nil || day.Format(time.DateOnly) != "2029-04-01" {
		t.Fatalf("Easter occurrence ID resolved to %v, %v; want April 1, 2029", day, err)
	}
}

func TestOccurrenceDayKeepsLongRuleIntervals(t *testing.T) {
	for _, tc := range []struct {
		name, start, rule, id, want string
	}{
		{"count with a later deadline", "20000101", "FREQ=YEARLY;INTERVAL=800;COUNT=2;UNTIL=30000101", "27991231T110000Z", "2800-01-01"},
		{"first matching period far from start", "20000916", "FREQ=YEARLY;INTERVAL=800;BYMONTH=4;BYMONTHDAY=1", "28000331T110000Z", "2800-04-01"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cal := allDayRuleSeries(t, tc.start, tc.rule)
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = tc.id
			day, err := OccurrenceDay(cal, rid, Master(cal))
			if err != nil || day.Format(time.DateOnly) != tc.want {
				t.Fatalf("OccurrenceDay returned %v, %v; want %s", day, err, tc.want)
			}
		})
	}
}

func TestOccurrenceDayBoundsEmptyDailyAndCountedRules(t *testing.T) {
	read := func(start, rule string) float64 {
		cal := allDayRuleSeries(t, start, rule)
		master := Master(cal)
		rid := ical.NewProp(ical.PropRecurrenceID)
		rid.Value = "20260922T110000Z"
		return testing.AllocsPerRun(1, func() {
			if _, err := OccurrenceDay(cal, rid, master); err != nil {
				t.Fatal(err)
			}
		})
	}

	weekly := read("20260916", "FREQ=WEEKLY")
	for _, rule := range []string{
		"FREQ=DAILY;BYEASTER=1;BYMONTH=1",
		"FREQ=DAILY;BYMONTH=2;BYMONTHDAY=31;BYWEEKNO=1",
		"FREQ=DAILY;BYMONTH=2;BYMONTHDAY=31;BYWEEKNO=1;INTERVAL=10",
		"FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30;BYDAY=1MO",
	} {
		if allocations := read("16000101", rule); allocations > 2*weekly {
			t.Errorf("%s: reading the day took %.0f allocations, %.0f for a weekly series", rule, allocations, weekly)
		}
	}

	// Counted rules that can never match are ruled out within two Gregorian
	// cycles rather than scanning from DTSTART to the end of the calendar.
	twoCycles := func(rule string) float64 {
		options, err := rrule.StrToROption(rule)
		if err != nil {
			t.Fatal(err)
		}
		options.Dtstart = time.Date(9199, 1, 1, 0, 0, 0, 0, time.UTC)
		return testing.AllocsPerRun(1, func() {
			recurrence, err := rrule.NewRRule(*options)
			if err != nil {
				t.Fatal(err)
			}
			if at, ok := recurrence.Iterator()(); ok {
				t.Fatalf("the rule reached %v", at)
			}
		})
	}
	yearlyTwoCycles := twoCycles("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=31;BYWEEKNO=1")
	for _, rule := range []string{
		"FREQ=DAILY;BYMONTH=2;BYMONTHDAY=31;BYWEEKNO=1;COUNT=1",
		"FREQ=DAILY;BYMONTH=2;BYMONTHDAY=31;BYWEEKNO=1;INTERVAL=10;COUNT=1",
		"FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=31;BYWEEKNO=1;COUNT=1",
	} {
		if allocations := read("16000101", rule); allocations > yearlyTwoCycles+weekly {
			t.Errorf("%s: reading the day took %.0f allocations, walking two yearly cycles %.0f", rule, allocations, yearlyTwoCycles)
		}
	}
	monthlyTwoCycles := twoCycles("FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30;BYDAY=1MO")
	if allocations := read("16000101", "FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30;BYDAY=1MO;COUNT=1"); allocations > monthlyTwoCycles+weekly {
		t.Errorf("monthly empty counted rule took %.0f allocations, walking two monthly cycles %.0f", allocations, monthlyTwoCycles)
	}

	// An Easter-relative counted daily rule probes by year rather than day.
	easterYearly := read("16000101", "FREQ=YEARLY;BYEASTER=1;BYMONTH=1;COUNT=1")
	if allocations := read("16000101", "FREQ=DAILY;BYEASTER=1;BYMONTH=1;COUNT=1"); allocations > 2*easterYearly {
		t.Errorf("daily Easter empty counted rule took %.0f allocations, %.0f for yearly", allocations, easterYearly)
	}
}

func TestOccurrenceDayKeepsValidDailyAndEasterCountedRules(t *testing.T) {
	for _, tc := range []struct {
		name, start, rule, id, want string
	}{
		{"daily bymonth only with count", "20260130", "FREQ=DAILY;BYMONTH=2;COUNT=10", "20260131T110000Z", "2026-02-01"},
		{"daily ordinal byday with count", "20260916", "FREQ=DAILY;BYDAY=1MO;COUNT=5", "20260920T110000Z", "2026-09-21"},
		{"daily easter without count", "20250420", "FREQ=DAILY;BYEASTER=0", "20290331T110000Z", "2029-04-01"},
		{"daily easter with count", "20250420", "FREQ=DAILY;BYEASTER=0;COUNT=5", "20290331T110000Z", "2029-04-01"},
		{"weekly skipped week after midweek start", "20260916", "FREQ=WEEKLY;INTERVAL=2;WKST=MO;BYDAY=MO,WE", "20260920T110000Z", "2026-09-20"},
		{"weekly matching week after midweek start", "20260916", "FREQ=WEEKLY;INTERVAL=2;WKST=MO;BYDAY=MO,WE", "20260927T110000Z", "2026-09-28"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cal := allDayRuleSeries(t, tc.start, tc.rule)
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = tc.id
			day, err := OccurrenceDay(cal, rid, Master(cal))
			if err != nil || day.Format(time.DateOnly) != tc.want {
				t.Fatalf("OccurrenceDay(%q) = %v, %v; want %s", tc.id, day, err, tc.want)
			}
		})
	}
}
