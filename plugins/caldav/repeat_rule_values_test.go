package alpscaldav

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

// repeatRuleValues writes each value list of rule times over.
func repeatRuleValues(rule string, times int) string {
	parts := strings.Split(rule, ";")
	for i, part := range parts {
		if key, values, ok := strings.Cut(part, "="); ok && strings.HasPrefix(key, "BY") {
			parts[i] = key + "=" + strings.TrimSuffix(strings.Repeat(values+",", times), ",")
		}
	}
	return strings.Join(parts, ";")
}

// A series or a task whose repeat rule repeats the values of its lists has
// the dates of the same rule with each value once, and costs about the same
// to read. Allocations count the work.
func TestRepeatRuleValuesAreReadOnce(t *testing.T) {
	// The last weekday of each month.
	const once = "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1"
	compare := func(t *testing.T, read func(rule string) (string, float64)) {
		t.Helper()
		onceResult, onceCost := read(once)
		repeatedResult, repeatedCost := read(repeatRuleValues(once, 300))
		if repeatedResult != onceResult {
			if len(repeatedResult) > 120 {
				repeatedResult = repeatedResult[:120] + "..."
			}
			t.Errorf("with the rule's values repeated, read %s; once, %s", repeatedResult, onceResult)
		}
		if repeatedCost > 2*onceCost {
			t.Errorf("with the rule's values repeated, reading took %.0f allocations; once, %.0f", repeatedCost, onceCost)
		}
	}

	t.Run("a listing", func(t *testing.T) {
		compare(t, func(rule string) (string, float64) {
			cal := parseICS(t, calendarWith(eventWith("DTSTART:20260130T090000Z\nDTEND:20260130T100000Z\nRRULE:"+rule+"\n")))
			master := itip.Master(cal)
			from, until := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2028, 1, 1, 0, 0, 0, 0, time.UTC)
			var starts []string
			allocations := testing.AllocsPerRun(3, func() {
				listed, err := occurrences(t.Context(), cal, master, from, until)
				if err != nil {
					t.Fatal(err)
				}
				starts = starts[:0]
				for _, occurrence := range listed {
					starts = append(starts, occurrence.start.Format(time.DateOnly))
				}
			})
			if len(starts) != 12 || !slices.Contains(starts, "2027-12-31") {
				t.Errorf("listed %v in 2027", starts)
			}
			return strings.Join(starts, " "), allocations
		})
	})

	t.Run("whether a counted series is over", func(t *testing.T) {
		compare(t, func(rule string) (string, float64) {
			// The last of eight dates is August 31, 2026.
			cal := parseICS(t, calendarWith(eventWith("DTSTART:20260130T090000Z\nDTEND:20260130T100000Z\nRRULE:"+rule+";COUNT=8\n")))
			var over bool
			allocations := testing.AllocsPerRun(3, func() { over = ended(cal, testNow) })
			if !over {
				t.Error("not over in September")
			}
			return fmt.Sprintf("over: %t", over), allocations
		})
	})

	t.Run("the next date of a task", func(t *testing.T) {
		compare(t, func(rule string) (string, float64) {
			var todo *ical.Component
			allocations := testing.AllocsPerRun(3, func() {
				todo = newTodo("x",
					setProp(ical.PropDateTimeStart, "20260130T090000Z"),
					setProp(ical.PropDue, "20260130T090000Z"),
					setProp(ical.PropRecurrenceRule, rule+";COUNT=12"))
				if err := completeTask(todo, true, testNow); err != nil {
					t.Fatal(err)
				}
			})
			if due := valueIn(todo, ical.PropDue); due != "20260227T090000Z" {
				t.Errorf("moved to %s, want the last weekday of February", due)
			}
			return "due " + valueIn(todo, ical.PropDue) + ", " + valueIn(todo, ical.PropRecurrenceRule), allocations
		})
	})
}

// A task's repeat rule names Easter offsets within Easter's own year.
func TestTaskRepeatRuleKeepsEasterOffsetsWithinTheYear(t *testing.T) {
	for rule, valid := range map[string]bool{
		"FREQ=YEARLY;BYEASTER=-2":  true,
		"FREQ=YEARLY;BYEASTER=400": false,
	} {
		in := TaskInput{Title: "x", Due: "2026-09-15T00:00:00Z", AllDay: true, RRule: rule}
		if _, err := in.parse(); (err == nil) != valid {
			t.Errorf("%s: accepted %t, want %t (%v)", rule, err == nil, valid, err)
		}
	}
}
