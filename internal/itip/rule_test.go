package itip

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
)

// repeatValues writes each value list of rule times over.
func repeatValues(rule string, times int) string {
	parts := strings.Split(rule, ";")
	for i, part := range parts {
		if key, values, ok := strings.Cut(part, "="); ok && strings.HasPrefix(key, "BY") {
			parts[i] = key + "=" + strings.TrimSuffix(strings.Repeat(values+",", times), ",")
		}
	}
	return strings.Join(parts, ";")
}

// Each list of a repeat rule holds a value once, in the order it was first
// written.
func TestRecurrenceRuleReadsEachListValueOnce(t *testing.T) {
	for written, once := range map[string]string{
		"FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1,1,1":      "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1",
		"FREQ=MONTHLY;BYDAY=MO,1MO,MO,-1FR,1MO":                 "FREQ=MONTHLY;BYDAY=MO,1MO,-1FR",
		"FREQ=YEARLY;BYMONTH=3,1,3;BYMONTHDAY=-1,15,-1,15":      "FREQ=YEARLY;BYMONTH=3,1;BYMONTHDAY=-1,15",
		"FREQ=YEARLY;BYYEARDAY=100,-1,100;BYWEEKNO=1,52,1":      "FREQ=YEARLY;BYYEARDAY=100,-1;BYWEEKNO=1,52",
		"FREQ=DAILY;BYHOUR=9,17,9;BYMINUTE=0,30,0;BYSECOND=0,0": "FREQ=DAILY;BYHOUR=9,17;BYMINUTE=0,30;BYSECOND=0",
		"FREQ=YEARLY;BYEASTER=0,1,0":                            "FREQ=YEARLY;BYEASTER=0,1",
		"FREQ=WEEKLY;COUNT=3":                                   "FREQ=WEEKLY;COUNT=3",
	} {
		got, err := RecurrenceRule(written, time.Time{})
		if err != nil {
			t.Errorf("%s: %v", written, err)
			continue
		}
		want, err := RecurrenceRule(once, time.Time{})
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("%s read as %s, want %s", written, got.RRuleString(), want.RRuleString())
		}
	}
	if _, err := RecurrenceRule("FREQ=SOMETIMES", time.Time{}); err == nil {
		t.Error("a rule without a frequency was read")
	}
}

// Easter falls between March 22 and April 25, so an Easter offset from 80
// days before it to 250 days after names a day of its own year, whatever the
// year. A rule with another offset is refused.
func TestRecurrenceRuleKeepsEasterOffsetsWithinTheYear(t *testing.T) {
	// Easter of 2285 is on March 22, and Easter of 2038 on April 25.
	for offset, first := range map[string]time.Time{
		"-80": time.Date(2285, 1, 1, 0, 0, 0, 0, time.UTC),
		"250": time.Date(2038, 12, 31, 0, 0, 0, 0, time.UTC),
	} {
		options, err := RecurrenceRule("FREQ=YEARLY;BYEASTER="+offset, time.Time{})
		if err != nil {
			t.Errorf("BYEASTER=%s: %v", offset, err)
			continue
		}
		options.Dtstart = time.Date(first.Year(), 1, 1, 0, 0, 0, 0, time.UTC)
		next, err := boundedIterator(*options)
		if err != nil {
			t.Fatal(err)
		}
		if at, ok := next(); !ok || !at.Equal(first) {
			t.Errorf("BYEASTER=%s from %d reached %v, %v; want %s", offset, first.Year(), at, ok, first.Format(time.DateOnly))
		}
	}
	for _, offset := range []string{"-81", "251", "400", "0,-200"} {
		if _, err := RecurrenceRule("FREQ=YEARLY;BYEASTER="+offset, time.Time{}); err == nil {
			t.Errorf("BYEASTER=%s was read", offset)
		}
	}
}

// From a start, a rule within a day whose times can never come round reaches
// no date, and one whose times do is read. The zero time only reads the rule,
// and a value outside its range is refused as the library refuses it.
func TestRecurrenceRuleFromAStartKnowsWhetherItsTimesComeRound(t *testing.T) {
	at := func(clock string) time.Time {
		t.Helper()
		parsed, err := time.Parse("20060102T150405", "20260105T"+clock)
		if err != nil {
			t.Fatal(err)
		}
		return parsed
	}
	for _, test := range []struct {
		start, rule string
		comeRound   bool
	}{
		{"000000", "FREQ=HOURLY;INTERVAL=2;BYHOUR=1", false},
		{"010000", "FREQ=HOURLY;INTERVAL=2;BYHOUR=1", true},
		{"030000", "FREQ=HOURLY;INTERVAL=2;BYHOUR=1", true},
		{"000000", "FREQ=HOURLY;INTERVAL=5;BYHOUR=1", true},
		{"000000", "FREQ=HOURLY;INTERVAL=48;BYHOUR=0,12", true},
		{"000000", "FREQ=HOURLY;INTERVAL=48;BYHOUR=12", false},
		{"000000", "FREQ=MINUTELY;INTERVAL=60;BYMINUTE=30", false},
		{"003000", "FREQ=MINUTELY;INTERVAL=60;BYMINUTE=30", true},
		{"000000", "FREQ=MINUTELY;INTERVAL=90;BYHOUR=1;BYMINUTE=30", true},
		{"000000", "FREQ=MINUTELY;INTERVAL=90;BYHOUR=1;BYMINUTE=0", false},
		{"000000", "FREQ=SECONDLY;INTERVAL=86400;BYHOUR=3", false},
		{"000007", "FREQ=SECONDLY;INTERVAL=3600;BYMINUTE=0;BYSECOND=7", true},
		{"000007", "FREQ=SECONDLY;INTERVAL=3600;BYMINUTE=0;BYSECOND=0", false},
		{"000000", "FREQ=SECONDLY;INTERVAL=400000000000", false},
		{"000000", "FREQ=HOURLY;BYMINUTE=0,30;BYSETPOS=2,-2", true},
		{"000000", "FREQ=HOURLY;BYMINUTE=0,30;BYSETPOS=3,-3", false},
		{"000000", "FREQ=MINUTELY;BYSETPOS=-1", true},
		{"000000", "FREQ=SECONDLY;BYSETPOS=2", false},
		{"000000", "FREQ=HOURLY;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO", true},
		{"000000", "FREQ=HOURLY;BYMONTH=4;BYMONTHDAY=31", false},
		{"000000", "FREQ=MINUTELY;BYDAY=1MO;BYMONTH=2;BYMONTHDAY=30", false},
		{"000000", "FREQ=MINUTELY;BYEASTER=0;BYMONTH=1", false},
		{"000000", "FREQ=WEEKLY;INTERVAL=2;BYHOUR=1", true},
	} {
		options, err := RecurrenceRule(test.rule, at(test.start))
		if test.comeRound && (err != nil || !options.Dtstart.Equal(at(test.start))) {
			t.Errorf("%s from %s: %v", test.rule, test.start, err)
		}
		if !test.comeRound && !errors.Is(err, ErrRuleReachesNoDate) {
			t.Errorf("%s from %s: %v, want no date", test.rule, test.start, err)
		}
		if _, err := RecurrenceRule(test.rule, time.Time{}); err != nil {
			t.Errorf("%s alone: %v", test.rule, err)
		}
	}
	if _, err := RecurrenceRule("FREQ=HOURLY;BYHOUR=24", at("000000")); err == nil || errors.Is(err, ErrRuleReachesNoDate) {
		t.Errorf("an hour out of range: %v", err)
	}
}

// An all-day series whose rule repeats the values of its lists tells which
// day a UTC time names as the same rule with each value once does, at about
// the same cost. Allocations count the work.
func TestOccurrenceDayReadsEachRuleValueOnce(t *testing.T) {
	// The last weekday of each month: in February 2027, Friday the 26th.
	for _, once := range []string{
		"FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
		"FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=40",
	} {
		read := func(rule string) ([]string, float64) {
			cal := allDayRuleSeries(t, "20260130", rule)
			master := Master(cal)
			var days []string
			allocations := testing.AllocsPerRun(1, func() {
				days = days[:0]
				dayOf := OccurrenceDays(master)
				for at := time.Date(2027, 2, 20, 11, 0, 0, 0, time.UTC); at.Before(time.Date(2027, 3, 4, 0, 0, 0, 0, time.UTC)); at = at.AddDate(0, 0, 1) {
					rid := ical.NewProp(ical.PropRecurrenceID)
					rid.Value = at.Format("20060102T150405Z")
					day, err := dayOf(cal, rid)
					if err != nil {
						t.Fatal(err)
					}
					days = append(days, day.Format(time.DateOnly))
				}
			})
			return days, allocations
		}
		onceDays, onceCost := read(once)
		repeatedDays, repeatedCost := read(repeatValues(once, 300))
		if !slices.Equal(onceDays, repeatedDays) || !strings.Contains(strings.Join(onceDays, " "), "2027-02-26 2027-02-26") {
			t.Errorf("%s: with its values repeated, read the days %v; once, %v", once, repeatedDays, onceDays)
		}
		if repeatedCost > 2*onceCost {
			t.Errorf("%s: with its values repeated, reading the days took %.0f allocations; once, %.0f", once, repeatedCost, onceCost)
		}
	}
}

// A zone whose rules repeat the values of their lists reads a time as the
// same rules with each value once do, at about the same cost.
func TestTimeReadsEachZoneRuleValueOnce(t *testing.T) {
	const october, march = "FREQ=YEARLY;BYMONTH=10;BYDAY=SU;BYSETPOS=-1", "FREQ=YEARLY;BYMONTH=3;BYDAY=SU;BYSETPOS=-1"
	read := func(standard, daylight string) (time.Time, float64) {
		cal := parse(t, strings.NewReplacer(
			"RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10", "RRULE:"+standard,
			"RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3", "RRULE:"+daylight,
		).Replace(outlookRequest))
		start := Master(cal).Props.Get(ical.PropDateTimeStart)
		var at time.Time
		allocations := testing.AllocsPerRun(5, func() {
			// The zone rules kept are let go, so that each reading works the
			// rules out, as the first reading of a year does.
			keptRules.Lock()
			clear(keptRules.byRule)
			keptRules.Unlock()
			var err error
			if at, _, err = Time(cal, start); err != nil {
				t.Fatal(err)
			}
		})
		return at, allocations
	}
	onceAt, once := read(october, march)
	repeatedAt, repeated := read(repeatValues(october, 300), repeatValues(march, 300))
	// Mid-September is summer time, UTC+2.
	if want := time.Date(2026, 9, 16, 8, 0, 0, 0, time.UTC); !onceAt.Equal(want) || !repeatedAt.Equal(want) {
		t.Errorf("read %v with the zone's values once and %v with them repeated, want %v", onceAt.UTC(), repeatedAt.UTC(), want)
	}
	if repeated > 2*once {
		t.Errorf("with the zone's values repeated, reading a time took %.0f allocations; once, %.0f", repeated, once)
	}
}

// separateRunEnv names the test a separate run of the test binary repeats.
const separateRunEnv = "ALPS_TEST_SEPARATE_RUN"

// returnsWithin repeats the calling test in a separate run of the test binary
// and fails it if that run has not finished within limit: a test that runs
// on cannot be stopped within this run, and would hold up or slow down every
// test after it. It reports whether this is the separate run, which
// makes the calls itself.
func returnsWithin(t *testing.T, limit time.Duration) bool {
	t.Helper()
	if os.Getenv(separateRunEnv) == t.Name() {
		return true
	}
	ctx, cancel := context.WithTimeout(context.Background(), limit)
	defer cancel()
	run := exec.CommandContext(ctx, os.Args[0], "-test.run=^"+regexp.QuoteMeta(t.Name())+"$", "-test.count=1", "-test.v")
	run.Env = append(os.Environ(), separateRunEnv+"="+t.Name())
	output, err := run.CombinedOutput()
	switch {
	case ctx.Err() != nil:
		// The last test it started is the one still running.
		started := regexp.MustCompile(`=== RUN +(\S+)`).FindAllSubmatch(output, -1)
		last := "nothing"
		if len(started) > 0 {
			last = string(started[len(started)-1][1])
		}
		t.Fatalf("%s was still running after %v", last, limit)
	case err != nil:
		t.Fatalf("%v:\n%s", err, output)
	case !strings.Contains(string(output), "--- PASS: "+t.Name()+" "):
		t.Fatalf("the separate run did not run the test:\n%s", output)
	}
	return false
}

// Reading a time in a zone does not wait on an observance whose rule repeats
// within a day, whether its times never come round or come round every
// minute since 1601. No zone changes its offset that often: such a rule is
// not read, and the observance keeps the onset of its start.
func TestTimeDoesNotWaitOnAZoneRuleWithinADay(t *testing.T) {
	t.Parallel()
	if !returnsWithin(t, 20*time.Second) {
		return
	}
	for _, rule := range []string{
		// From 03:00, two hours step onto odd hours only.
		"FREQ=HOURLY;INTERVAL=2;BYHOUR=2",
		"FREQ=SECONDLY;BYSETPOS=2",
		"FREQ=MINUTELY",
	} {
		t.Run(rule, func(t *testing.T) {
			cal := parse(t, strings.Replace(outlookRequest, "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10", "RRULE:"+rule, 1))
			start := Master(cal).Props.Get(ical.PropDateTimeStart)
			// Summer time from the last Sunday of March is UTC+2.
			if got, _, err := Time(cal, start); err != nil || !got.Equal(time.Date(2026, 9, 16, 8, 0, 0, 0, time.UTC)) {
				t.Errorf("read %v, %v; want 08:00 UTC", got.UTC(), err)
			}
		})
	}
}
