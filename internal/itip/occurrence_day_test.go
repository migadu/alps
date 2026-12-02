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

	for _, test := range []struct{ name, rule, value, rdate, want string }{
		{"rule within budget", denseRule, "20260922T110000Z", "", "20260923"},
		{"rule beyond budget", denseRule, "20261013T110000Z", "", "20261013"},
		{"explicit date beyond budget", denseRule, "20261013T110000Z", "20261014", "20261014"},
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
		"FREQ=HOURLY;INTERVAL=6",
		"FREQ=MINUTELY;INTERVAL=2880;COUNT=300",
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
