package itip

import (
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/teambition/rrule-go"
)

// positionsWithin writes the BYSETPOS positions from first to last from
// either end, nearest first, and gives them as read.
func positionsWithin(first, last int) (string, []int) {
	var written []string
	var read []int
	for n := first; n <= last; n++ {
		written = append(written, strconv.Itoa(n), strconv.Itoa(-n))
		read = append(read, n, -n)
	}
	return strings.Join(written, ","), read
}

// A repeat rule is read with the BYSETPOS positions one of its periods can
// reach, in the order written, so a period costs the same however many
// positions the rule names. A period holds the days of it that can pass the
// rule's day lists, times the times of each day. A rule with no position in
// reach keeps its first, and reaches no date as before. A position outside
// 1 to 366 stays, so that the rule is refused when it is built.
func TestRecurrenceRuleKeepsThePositionsAPeriodCanReach(t *testing.T) {
	every, _ := positionsWithin(1, 366)
	within := func(last int) []int {
		_, read := positionsWithin(1, last)
		return read
	}
	for _, test := range []struct {
		rule string
		want []int
	}{
		{"FREQ=DAILY;BYSETPOS=" + every, within(1)},
		{"FREQ=DAILY;BYHOUR=9,17;BYMINUTE=0,30;BYSETPOS=" + every, within(4)},
		{"FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30;BYSETPOS=" + every, within(1)},
		{"FREQ=HOURLY;BYMINUTE=0,30;BYSETPOS=" + every, within(2)},
		{"FREQ=SECONDLY;BYSETPOS=2,-1", []int{-1}},
		// A weekly rule that names no day repeats on DTSTART's weekday.
		{"FREQ=WEEKLY;BYSETPOS=" + every, within(1)},
		{"FREQ=WEEKLY;BYDAY=MO,WE,FR;BYSETPOS=" + every, within(3)},
		{"FREQ=WEEKLY;BYMONTHDAY=1;BYSETPOS=" + every, within(2)},
		// Each weekday comes round at most five times a month.
		{"FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=" + every, within(25)},
		{"FREQ=MONTHLY;BYMONTHDAY=1,15,-1;BYSETPOS=" + every, within(3)},
		{"FREQ=MONTHLY;BYDAY=1MO,-1FR;BYSETPOS=" + every, within(2)},
		{"FREQ=YEARLY;BYSETPOS=" + every, within(1)},
		{"FREQ=YEARLY;BYMONTH=3,10;BYSETPOS=" + every, within(2)},
		{"FREQ=YEARLY;BYEASTER=0;BYSETPOS=" + every, within(1)},
		{"FREQ=YEARLY;BYEASTER=0;BYMONTH=1;BYSETPOS=" + every, within(1)},
		{"FREQ=YEARLY;BYMONTH=10;BYDAY=SU;BYSETPOS=" + every, within(5)},
		{"FREQ=YEARLY;BYMONTH=3,10;BYDAY=-1SU;BYSETPOS=" + every, within(2)},
		{"FREQ=YEARLY;BYDAY=20MO;BYSETPOS=" + every, within(1)},
		{"FREQ=YEARLY;BYYEARDAY=1,100,-1;BYSETPOS=" + every, within(3)},
		// Three weeks: the one named, and those at either end of the year
		// that count as the first or last.
		{"FREQ=YEARLY;BYWEEKNO=20;BYSETPOS=" + every, within(21)},
		{"FREQ=YEARLY;BYMONTH=1;BYDAY=MO;BYHOUR=9,17;BYSETPOS=" + every, within(10)},
		// Every day of the year: every position is in reach.
		{"FREQ=YEARLY;BYDAY=MO,TU,WE,TH,FR,SA,SU;BYSETPOS=" + every, within(366)},
		{"FREQ=DAILY;BYSETPOS=2,3,-2", []int{2}},
		{"FREQ=DAILY;BYSETPOS=400,1,2", []int{400, 1}},
		{"FREQ=DAILY;BYSETPOS=0,2", []int{0}},
	} {
		options, err := RecurrenceRule(test.rule, time.Time{})
		if err != nil {
			t.Errorf("%.60s: %v", test.rule, err)
			continue
		}
		if !slices.Equal(options.Bysetpos, test.want) {
			t.Errorf("%.60s: read %d positions from %v, want %d from %v", test.rule, len(options.Bysetpos), options.Bysetpos[:min(len(options.Bysetpos), 4)], len(test.want), test.want[:min(len(test.want), 4)])
		}
	}
	for _, rule := range []string{"FREQ=DAILY;BYSETPOS=400,1,2", "FREQ=DAILY;BYSETPOS=0,2"} {
		options, err := RecurrenceRule(rule, time.Time{})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := rrule.NewRRule(*options); err == nil {
			t.Errorf("%s was built", rule)
		}
	}
}

// Read with the positions in its reach, a rule gives the dates it gives as
// written. With every position BYSETPOS allows, a rule gives every date its
// periods hold, so a period that held more than the positions kept would
// lose dates here. The rules run for years, or weeks when they repeat within
// a day, from starts on different weekdays and in leap and common years. A
// rule with no position in reach gives no date either way, here from the
// year 9990, so that reading it to the end of the calendar stays short.
func TestRecurrenceRulePositionsInReachGiveTheSameDates(t *testing.T) {
	every, _ := positionsWithin(1, 366)
	starts := []time.Time{
		time.Date(2020, 1, 1, 9, 0, 0, 0, time.UTC),
		time.Date(2021, 12, 29, 9, 0, 0, 0, time.UTC),
		time.Date(2023, 6, 18, 9, 0, 0, 0, time.UTC),
	}
	same := func(written string, start time.Time) {
		t.Helper()
		options, err := rrule.StrToROption(written)
		if err != nil {
			t.Fatal(err)
		}
		read, err := RecurrenceRule(written, time.Time{})
		if err != nil {
			t.Fatal(err)
		}
		until := start.AddDate(12, 0, 0)
		switch {
		case options.Freq > rrule.DAILY:
			until = start.AddDate(0, 0, 21)
		case options.Freq > rrule.MONTHLY:
			until = start.AddDate(4, 0, 0)
		}
		dates := func(options rrule.ROption) []time.Time {
			options.Dtstart, options.Until = start, until
			recurrence, err := rrule.NewRRule(options)
			if err != nil {
				t.Fatal(err)
			}
			return recurrence.All()
		}
		if want, got := dates(*options), dates(*read); !slices.EqualFunc(want, got, time.Time.Equal) {
			t.Errorf("%.80s from %s: read with %d positions it gives %d dates; as written, %d",
				written, start.Format(time.DateOnly), len(read.Bysetpos), len(got), len(want))
		}
	}
	for _, rule := range []string{
		"FREQ=YEARLY;BYDAY=MO,TU,WE,TH,FR,SA,SU",
		"FREQ=YEARLY;BYDAY=SA,SU",
		"FREQ=YEARLY;BYMONTH=2,12;BYDAY=MO,FR",
		"FREQ=YEARLY;BYMONTH=1,7;BYMONTHDAY=1,2,3,-1,-2",
		"FREQ=YEARLY;BYMONTHDAY=29,30,31",
		"FREQ=YEARLY;BYDAY=1MO,-1MO,10TU,-53SU,53TH",
		"FREQ=YEARLY;BYMONTH=2,5,8;BYDAY=1SU,-1SU,2WE",
		"FREQ=YEARLY;BYYEARDAY=1,59,60,61,-1,-365,-366,366",
		"FREQ=YEARLY;BYWEEKNO=1,52,53,-1",
		"FREQ=YEARLY;BYWEEKNO=1,2;WKST=SU",
		"FREQ=YEARLY;BYEASTER=-2,0,1,39,49",
		"FREQ=YEARLY;BYMONTH=4;BYDAY=TU;BYHOUR=8,12,18",
		"FREQ=YEARLY",
		"FREQ=YEARLY;BYMONTH=6,9",
		"FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR",
		"FREQ=MONTHLY;BYDAY=SU",
		"FREQ=MONTHLY;BYMONTHDAY=1,15,28,29,30,31,-1,-31",
		"FREQ=MONTHLY;BYDAY=1MO,2MO,-1FR,5TH",
		"FREQ=MONTHLY;BYYEARDAY=32,60,-300",
		"FREQ=MONTHLY;BYWEEKNO=1,10,53",
		"FREQ=MONTHLY;BYEASTER=0,1,30",
		"FREQ=MONTHLY;INTERVAL=5",
		"FREQ=WEEKLY;BYDAY=MO,WE,FR",
		"FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU;WKST=TH",
		"FREQ=WEEKLY;BYMONTHDAY=1,31,30,-1",
		"FREQ=WEEKLY;BYYEARDAY=1,2,-1,-2",
		"FREQ=WEEKLY;BYWEEKNO=1,53",
		"FREQ=WEEKLY;BYEASTER=-3,-2,-1,0,1,2,3",
		"FREQ=WEEKLY;INTERVAL=3;BYHOUR=7,19",
		"FREQ=WEEKLY",
		"FREQ=DAILY;BYHOUR=9,17;BYMINUTE=0,30",
		"FREQ=DAILY;BYMONTH=2;BYMONTHDAY=29",
		"FREQ=DAILY;INTERVAL=3",
		"FREQ=HOURLY;BYMINUTE=0,15,30,45",
		"FREQ=HOURLY;BYMINUTE=0,30;BYSECOND=0,10,20",
		"FREQ=HOURLY;INTERVAL=5;BYDAY=MO",
		"FREQ=MINUTELY;INTERVAL=7;BYSECOND=0,1,2;BYHOUR=9",
		"FREQ=MINUTELY;INTERVAL=13;BYHOUR=9,10",
	} {
		for _, start := range starts {
			for _, positions := range []string{every, "-1,3,-2,7", "1"} {
				same(rule+";BYSETPOS="+positions, start)
			}
		}
	}
	for _, rule := range []string{"FREQ=DAILY;BYSETPOS=2,3,-2", "FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU;BYSETPOS=2"} {
		same(rule, time.Date(9990, 1, 1, 9, 0, 0, 0, time.UTC))
	}
}
