package itip

import (
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/teambition/rrule-go"
)

// A counted all-day rule is read from its start, and no further than the day
// asked about: a day the rule does not reach is answered without reading
// towards the rule's next day, however far that lies.
func TestSeriesHasDayReadsACountedRuleNoFurtherThanTheDayAsked(t *testing.T) {
	asked := time.Date(2026, 9, 22, 0, 0, 0, 0, time.UTC)
	for _, rule := range []string{
		// The next Monday, February 29 is in 2044.
		"FREQ=DAILY;COUNT=10;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
		"FREQ=WEEKLY;COUNT=10;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
		"FREQ=MONTHLY;COUNT=10;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
		"FREQ=YEARLY;COUNT=10;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
	} {
		days := newSeriesDays(Master(allDayRuleSeries(t, "20260101", rule)))
		if days.has(asked) {
			t.Errorf("%s: the series has %s", rule, asked.Format(time.DateOnly))
		}
		for _, at := range days.countedDays {
			if at > asked.Unix() {
				t.Errorf("%s: asked about %s, the rule was read to %s", rule, asked.Format(time.DateOnly), time.Unix(at, 0).UTC().Format(time.DateOnly))
				break
			}
		}
	}
}

// A counted rule is read from its start only within a fixed amount of work:
// the periods from the start to the day asked about, times the days in each
// and the values of the rule's lists. Past it the rule gives no answer, and
// the nearer midnight decides, as for a rule that repeats within a day.
func TestOccurrenceDayReadsACountedRuleWithinAFixedAmountOfWork(t *testing.T) {
	// Every Monday, February 29: 9988 and 2044 have one.
	const rule = "FREQ=DAILY;COUNT=250000;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO"
	// Every day of the year, so the rule keeps its days.
	yearDays := make([]string, 366)
	for i := range yearDays {
		yearDays[i] = strconv.Itoa(i + 1)
	}
	for _, test := range []struct{ name, start, rule, value, want string }{
		{"a century from the start", "99000101", rule, "99880228T110000Z", "9988-02-29"},
		{"nine thousand years from the start", "10000101", rule, "99880228T110000Z", "9988-02-28"},
		{"a long list, a century and a half from the start", "19000101", rule + ";BYYEARDAY=" + strings.Join(yearDays, ","), "20440228T110000Z", "2044-02-28"},
		{"a short list, a century and a half from the start", "19000101", rule + ";BYSETPOS=1", "20440228T110000Z", "2044-02-29"},
	} {
		t.Run(test.name, func(t *testing.T) {
			cal := allDayRuleSeries(t, test.start, test.rule)
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = test.value
			day, err := OccurrenceDay(cal, rid, Master(cal))
			if err != nil || day.Format(time.DateOnly) != test.want {
				t.Errorf("OccurrenceDay(%s) = %v, %v; want %s", test.value, day.Format(time.DateOnly), err, test.want)
			}
		})
	}
}

// The days an Easter-relative all-day rule that repeats daily or weekly has
// are those the rule reaches from DTSTART.
func TestSeriesHasDayFollowsAnEasterRuleFromItsStart(t *testing.T) {
	last := time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC)
	for _, start := range []string{"20240101", "20250419"} {
		for _, rule := range []string{
			"FREQ=DAILY;BYEASTER=-2,0,1",
			"FREQ=DAILY;INTERVAL=3;BYEASTER=-46,0,49,60;UNTIL=20261001",
			"FREQ=WEEKLY;BYEASTER=-7,0,7,39",
			"FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYEASTER=-3,-2,-1,0,1,2,3;BYDAY=MO,TU,SU;BYSETPOS=1,-1",
			"FREQ=WEEKLY;BYEASTER=-1,0;COUNT=4",
		} {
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
			for day := first; !day.After(last); day = day.AddDate(0, 0, 1) {
				if day.YearDay()%7 != 0 && !reached[day] {
					continue
				}
				if got := days.has(day); got != reached[day] {
					t.Errorf("%s from %s: has(%s) = %t, want %t", rule, start, day.Format(time.DateOnly), got, reached[day])
				}
			}
		}
	}
}

// Reading the day of a value between 10:00 and 12:00 UTC asks an
// Easter-relative series about two days. A rule that repeats daily or weekly
// reads each like a yearly rule reads it: one year, at about the same cost.
// The cheapest of several readings is compared, so a busy machine slows both
// alike.
func TestOccurrenceDayReadsAnEasterRuleOneYearAtATime(t *testing.T) {
	cost := func(rule string) time.Duration {
		cal := allDayRuleSeries(t, "16000101", rule)
		master := Master(cal)
		rid := ical.NewProp(ical.PropRecurrenceID)
		rid.Value = "20260922T110000Z"
		cheapest := time.Duration(1<<63 - 1)
		for range 15 {
			began := time.Now()
			if _, err := OccurrenceDay(cal, rid, master); err != nil {
				t.Fatal(err)
			}
			cheapest = min(cheapest, time.Since(began))
		}
		return cheapest
	}
	for _, lists := range []string{"BYEASTER=0", "BYEASTER=1;BYMONTH=1", "BYEASTER=-2,0,1;BYDAY=FR,SU,MO"} {
		yearly := cost("FREQ=YEARLY;" + lists)
		for _, freq := range []string{"DAILY", "WEEKLY"} {
			if took := cost("FREQ=" + freq + ";" + lists); took > 10*yearly {
				t.Errorf("FREQ=%s;%s: reading the day took %v, %v for a yearly rule", freq, lists, took, yearly)
			}
		}
	}
}

// dayReadingCost is the cheapest of several readings of the day of a value
// between 10:00 and 12:00 UTC on Tuesday, September 22, 2026, in an all-day
// series from Tuesday, January 4, 1600, so a busy machine slows every reading
// alike.
func dayReadingCost(t *testing.T, rule string) time.Duration {
	t.Helper()
	cal := allDayRuleSeries(t, "16000104", rule)
	master := Master(cal)
	rid := ical.NewProp(ical.PropRecurrenceID)
	rid.Value = "20260922T110000Z"
	cheapest := time.Duration(1<<63 - 1)
	for range 15 {
		began := time.Now()
		if _, err := OccurrenceDay(cal, rid, master); err != nil {
			t.Fatal(err)
		}
		cheapest = min(cheapest, time.Since(began))
	}
	return cheapest
}

// Reading the day of a value between 10:00 and 12:00 UTC asks the series about
// two days. A rule that repeats daily or weekly reads each like a yearly rule
// reads it: one year, at about the same cost.
func TestOccurrenceDayReadsADailyOrWeeklyRuleOneYearAtATime(t *testing.T) {
	yearly := dayReadingCost(t, "FREQ=YEARLY")
	for _, rule := range []string{
		"FREQ=DAILY",
		"FREQ=DAILY;INTERVAL=3",
		"FREQ=DAILY;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO",
		"FREQ=WEEKLY",
		"FREQ=WEEKLY;BYDAY=MO,TU",
		"FREQ=WEEKLY;BYDAY=MO,TU,WE;BYSETPOS=2",
	} {
		if took := dayReadingCost(t, rule); took > 4*yearly {
			t.Errorf("%s: reading the day took %v, %v for a yearly rule", rule, took, yearly)
		}
	}
}

// The days an all-day rule that repeats daily or weekly has are those the rule
// reaches from DTSTART, in a week that runs into the next year too.
func TestSeriesHasDayFollowsADailyOrWeeklyRuleFromItsStart(t *testing.T) {
	last := time.Date(2027, 1, 20, 0, 0, 0, 0, time.UTC)
	for _, start := range []string{"20240101", "20251229"} {
		for _, rule := range []string{
			"FREQ=DAILY",
			"FREQ=DAILY;INTERVAL=3;UNTIL=20261001",
			"FREQ=DAILY;BYMONTH=1,12;BYMONTHDAY=1,15,-1;BYDAY=MO,WE,TH,SU",
			"FREQ=DAILY;BYYEARDAY=1,100,-1",
			"FREQ=DAILY;BYWEEKNO=1,53;BYDAY=MO,FR",
			"FREQ=DAILY;BYDAY=1MO,-1FR;BYSETPOS=1",
			"FREQ=DAILY;COUNT=400;BYDAY=TU,SA",
			"FREQ=WEEKLY",
			"FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=MO,TH,SU",
			"FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1,-1",
			"FREQ=WEEKLY;BYMONTH=1,12;BYMONTHDAY=1,2,3,-1",
			"FREQ=WEEKLY;BYWEEKNO=1,52,53;BYDAY=MO,TH",
			"FREQ=WEEKLY;BYYEARDAY=1,2,3,-3,-2,-1",
			"FREQ=WEEKLY;COUNT=40;BYDAY=WE,SA",
		} {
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
			for day := first; !day.After(last); day = day.AddDate(0, 0, 1) {
				if got := days.has(day); got != reached[day] {
					t.Errorf("%s from %s: has(%s) = %t, want %t", rule, start, day.Format(time.DateOnly), got, reached[day])
				}
			}
		}
	}
}
