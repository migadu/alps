package alpscaldav

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

// Rules that count a weekday's ordinal within a month, where a weekday comes
// round at most five times, and name only ordinals past that.
var rulesWithOrdinalsAMonthCannotHold = []string{
	"FREQ=MONTHLY;BYDAY=-6MO",
	"FREQ=MONTHLY;BYDAY=7FR,-31SU",
	"FREQ=YEARLY;BYMONTH=8;BYDAY=53MO",
	"FREQ=YEARLY;BYMONTH=1,2;BYDAY=-53MO;COUNT=3",
}

// failsOn fails the test when what it defers for ends in a panic.
func failsOn(t *testing.T) {
	t.Helper()
	if r := recover(); r != nil {
		t.Errorf("failed: %v", r)
	}
}

// A series whose rule names only ordinals a month cannot hold reaches no date
// from its rule: it lists only its start, and searching all dates finds that.
func TestARuleWhoseOrdinalsAMonthCannotHoldReachesNoDate(t *testing.T) {
	for _, rule := range rulesWithOrdinalsAMonthCannotHold {
		for _, start := range []string{"DTSTART:20260105T090000Z\nDTEND:20260105T100000Z\n", "DTSTART;TZID=UTC:20260105T090000\nDTEND;TZID=UTC:20260105T100000\n"} {
			name := rule
			if strings.Contains(start, "TZID") {
				name += " in a zone"
			}
			t.Run(name, func(t *testing.T) {
				defer failsOn(t)
				cal := parseICS(t, calendarWith(eventWith(start+"SUMMARY:Never\nRRULE:"+rule+"\n")))
				master := itip.Master(cal)
				first := time.Date(2026, 1, 5, 9, 0, 0, 0, time.UTC)
				listed, err := occurrences(t.Context(), cal, master, first, first.AddDate(1, 0, 0))
				if err != nil || len(listed) != 1 || !listed[0].start.Equal(first) {
					t.Errorf("listed %d occurrences in a year, %v; want only the start", len(listed), err)
				}
				if match, err := matchingOccurrence(t.Context(), cal, master, testNow, "never"); err != nil || !match.start.Equal(first) {
					t.Errorf("searching all dates found %v, %v; want the start", match.start, err)
				}
			})
		}
	}
}

// The ordinals a month holds are listed, beside ones it cannot hold.
func TestTheOrdinalsAMonthHoldsAreListed(t *testing.T) {
	defer failsOn(t)
	cal := parseICS(t, calendarWith(eventWith("DTSTART:20260105T090000Z\nDTEND:20260105T100000Z\nRRULE:FREQ=MONTHLY;BYDAY=1MO,-6MO,7FR\n")))
	listed, err := occurrences(t.Context(), cal, itip.Master(cal), time.Date(2026, 2, 1, 0, 0, 0, 0, time.UTC), time.Date(2026, 4, 1, 0, 0, 0, 0, time.UTC))
	var got []string
	for _, occurrence := range listed {
		got = append(got, occurrence.start.UTC().Format(time.RFC3339))
	}
	if want := []string{"2026-02-02T09:00:00Z", "2026-03-02T09:00:00Z"}; err != nil || !slices.Equal(got, want) {
		t.Errorf("listed %v, %v; want %v", got, err, want)
	}
}

// Such a series is never over, as one without an end, so that a change to it
// still goes to its guests.
func TestASeriesWhoseOrdinalsAMonthCannotHoldIsNeverOver(t *testing.T) {
	for _, rule := range rulesWithOrdinalsAMonthCannotHold {
		t.Run(rule, func(t *testing.T) {
			defer failsOn(t)
			if !strings.Contains(rule, "COUNT") {
				rule += ";COUNT=3"
			}
			cal := parseICS(t, calendarWith(eventWith("DTSTART:20260105T090000Z\nDTEND:20260105T100000Z\nRRULE:"+rule+"\n")))
			if ended(cal, testNow) {
				t.Error("over")
			}
		})
	}
}

// A repeating task whose rule names only ordinals a month cannot hold can be
// saved, and ticking it off completes it: there is no next date to move to.
func TestATaskWhoseOrdinalsAMonthCannotHoldIsCompleted(t *testing.T) {
	for _, rule := range rulesWithOrdinalsAMonthCannotHold {
		t.Run(rule, func(t *testing.T) {
			defer failsOn(t)
			in := TaskInput{Title: "x", Due: "2026-01-05T09:00:00Z", RRule: rule}
			if _, err := in.parse(); err != nil {
				t.Errorf("saving it: %v", err)
			}
			todo := newTodo("x",
				setProp(ical.PropDateTimeStart, "20260105T090000Z"),
				setProp(ical.PropDue, "20260105T090000Z"),
				setProp(ical.PropRecurrenceRule, rule))
			if err := completeTask(todo, true, testNow); err != nil || valueIn(todo, ical.PropStatus) != "COMPLETED" {
				t.Errorf("status %q, %v; want completed", valueIn(todo, ical.PropStatus), err)
			}
		})
	}
}

// Such a series without an end still has a known tail from any occurrence:
// its start alone, which the occurrences from it on can be cancelled by.
func TestTheOccurrencesFollowingInASeriesWhoseOrdinalsAMonthCannotHold(t *testing.T) {
	defer failsOn(t)
	cal := parseICS(t, calendarWith(eventWith("DTSTART:20260105T090000Z\nDTEND:20260105T100000Z\nRRULE:FREQ=MONTHLY;BYDAY=-6MO\n")))
	id := ical.NewProp(ical.PropRecurrenceID)
	id.Value = "20260105T090000Z"
	slots, err := boundedFollowing(t.Context(), cal, itip.Master(cal), id)
	if err != nil || len(slots) != 1 || !slots[0].start.Equal(time.Date(2026, 1, 5, 9, 0, 0, 0, time.UTC)) {
		t.Errorf("the occurrences from the start on are %v, %v; want the start", slots, err)
	}
}
