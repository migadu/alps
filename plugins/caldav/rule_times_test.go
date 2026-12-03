package alpscaldav

import (
	"context"
	"os"
	"os/exec"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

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

// Rules within a day whose times never come round from a start at midnight
// UTC: an hour, minute or second the interval never steps onto, a position
// past the times one period holds, or days no date falls on.
var rulesWithoutTimes = []string{
	"FREQ=HOURLY;INTERVAL=2;BYHOUR=1;COUNT=3",
	"FREQ=MINUTELY;INTERVAL=60;BYMINUTE=30",
	"FREQ=SECONDLY;INTERVAL=86400;BYHOUR=3",
	"FREQ=MINUTELY;INTERVAL=1440;BYHOUR=9;BYMINUTE=0",
	"FREQ=SECONDLY;BYSETPOS=2",
	"FREQ=MINUTELY;BYSETPOS=-2;UNTIL=20270101T000000Z",
	"FREQ=HOURLY;BYMINUTE=0,30;BYSETPOS=3",
	"FREQ=SECONDLY;BYHOUR=9;BYMONTH=2;BYMONTHDAY=30",
	"FREQ=HOURLY;BYMONTH=4;BYMONTHDAY=31",
}

// A repeat rule whose times can never come round reaches no date: a series
// with one lists only its start, and searching all dates finds that.
func TestARuleWhoseTimesNeverComeRoundReachesNoDate(t *testing.T) {
	t.Parallel()
	if !returnsWithin(t, 20*time.Second) {
		return
	}
	for _, rule := range rulesWithoutTimes {
		for _, start := range []string{"DTSTART:20260101T000000Z\nDTEND:20260101T010000Z\n", "DTSTART;TZID=UTC:20260101T000000\nDTEND;TZID=UTC:20260101T010000\n"} {
			name := rule
			if strings.Contains(start, "TZID") {
				name += " in a zone"
			}
			t.Run(name, func(t *testing.T) {
				cal := parseICS(t, calendarWith(eventWith(start+"SUMMARY:Never\nRRULE:"+rule+"\n")))
				master := itip.Master(cal)
				first := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
				listed, err := occurrences(t.Context(), cal, master, first, first.AddDate(1, 0, 0))
				if err != nil || len(listed) != 1 || !listed[0].start.Equal(first) {
					t.Errorf("listed %d occurrences in 2026, %v; want only the start", len(listed), err)
				}
				if listed, err := occurrences(t.Context(), cal, master, time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)); err != nil || len(listed) != 0 {
					t.Errorf("listed %d occurrences in December 2026, %v", len(listed), err)
				}
				if match, err := matchingOccurrence(t.Context(), cal, master, testNow, "never"); err != nil || !match.start.Equal(first) {
					t.Errorf("searching all dates found %v, %v; want the start", match.start, err)
				}
			})
		}
	}
}

// Whether a series is over does not wait on a rule whose times never come
// round. Such a series is never over, as one without an end, so that a
// change to it still goes to its guests.
func TestASeriesWhoseTimesNeverComeRoundIsNeverOver(t *testing.T) {
	t.Parallel()
	if !returnsWithin(t, 20*time.Second) {
		return
	}
	for _, rule := range rulesWithoutTimes {
		t.Run(rule, func(t *testing.T) {
			if !strings.Contains(rule, "COUNT") && !strings.Contains(rule, "UNTIL") {
				rule += ";COUNT=3"
			}
			cal := parseICS(t, calendarWith(eventWith("DTSTART:20260101T000000Z\nDTEND:20260101T010000Z\nRRULE:"+rule+"\n")))
			if ended(cal, testNow) {
				t.Error("over")
			}
		})
	}
}

// Ticking off a repeating task whose rule's times never come round completes
// it: there is no next date to move to.
func TestATaskWhoseTimesNeverComeRoundIsCompleted(t *testing.T) {
	t.Parallel()
	if !returnsWithin(t, 20*time.Second) {
		return
	}
	for _, rule := range rulesWithoutTimes {
		t.Run(rule, func(t *testing.T) {
			todo := newTodo("x",
				setProp(ical.PropDateTimeStart, "20260101T000000Z"),
				setProp(ical.PropDue, "20260101T000000Z"),
				setProp(ical.PropRecurrenceRule, rule))
			if err := completeTask(todo, true, testNow); err != nil || valueIn(todo, ical.PropStatus) != "COMPLETED" {
				t.Errorf("status %q, %v; want completed", valueIn(todo, ical.PropStatus), err)
			}
		})
	}
}

// A rule within a day whose times do come round still lists them: the hours,
// minutes and seconds an interval steps onto are read across days.
func TestARuleWhoseTimesComeRoundListsThem(t *testing.T) {
	t.Parallel()
	if !returnsWithin(t, 20*time.Second) {
		return
	}
	for _, test := range []struct {
		start, rule string
		want        []string
	}{
		{"20260101T010000Z", "FREQ=HOURLY;INTERVAL=2;BYHOUR=1", []string{"2026-12-01T01:00:00Z", "2026-12-02T01:00:00Z"}},
		// Five hours steps onto every hour of the day in five days.
		{"20260101T000000Z", "FREQ=HOURLY;INTERVAL=5;BYHOUR=1", []string{"2026-12-03T01:00:00Z", "2026-12-08T01:00:00Z"}},
		{"20260101T000000Z", "FREQ=MINUTELY;INTERVAL=90;BYHOUR=1;BYMINUTE=30", []string{"2026-12-01T01:30:00Z", "2026-12-02T01:30:00Z"}},
		{"20260101T000000Z", "FREQ=HOURLY;BYHOUR=9;BYMINUTE=0,30;BYSETPOS=2", []string{"2026-12-01T09:30:00Z", "2026-12-02T09:30:00Z"}},
		{"20260101T000000Z", "FREQ=SECONDLY;INTERVAL=3600;BYHOUR=9;BYMONTH=12;BYMONTHDAY=1,2", []string{"2026-12-01T09:00:00Z", "2026-12-02T09:00:00Z"}},
		{"20260101T000000Z", "FREQ=HOURLY;BYHOUR=0;BYMONTH=2;BYMONTHDAY=29", []string{"2028-02-29T00:00:00Z"}},
	} {
		t.Run(test.rule, func(t *testing.T) {
			start, err := time.Parse("20060102T150405Z", test.start)
			if err != nil {
				t.Fatal(err)
			}
			cal := parseICS(t, calendarWith(eventWith("DTSTART:"+test.start+"\nDTEND:"+start.Add(time.Minute).Format("20060102T150405Z")+"\nRRULE:"+test.rule+"\n")))
			first, err := time.Parse(time.RFC3339, test.want[0])
			if err != nil {
				t.Fatal(err)
			}
			listed, err := occurrences(t.Context(), cal, itip.Master(cal), first, first.AddDate(0, 0, 9))
			if err != nil {
				t.Fatal(err)
			}
			var got []string
			for _, occurrence := range listed {
				got = append(got, occurrence.start.UTC().Format(time.RFC3339))
			}
			if len(got) < len(test.want) || !slices.Equal(got[:len(test.want)], test.want) {
				t.Errorf("listed %v, want %v first", got, test.want)
			}
		})
	}
}
