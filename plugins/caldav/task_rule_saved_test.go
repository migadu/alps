package alpscaldav

import (
	"testing"
	"time"

	"github.com/emersion/go-ical"
)

// Ticking off a repeating task with a count saves its rule in the form ALPS
// reads it, with the count lowered by the dates it moves past: each list value
// once, only the BYSETPOS positions one period can reach and only the weekday
// ordinals a month holds. The task's dates are the same. A task without a
// count keeps its rule as written.
func TestTickingOffACountedTaskSavesItsRuleAsRead(t *testing.T) {
	const read = "FREQ=MONTHLY;COUNT=4;BYSETPOS=2;BYDAY=MO"
	for _, test := range []struct{ rule, saved string }{
		{"FREQ=MONTHLY;COUNT=5;BYDAY=MO;BYSETPOS=2", read},
		{"FREQ=MONTHLY;COUNT=5;BYDAY=MO;BYSETPOS=2,6,-6", read},
		{"FREQ=MONTHLY;COUNT=5;BYDAY=MO,MO;BYSETPOS=2,2", read},
		{"FREQ=MONTHLY;COUNT=5;BYDAY=2MO,-6MO", "FREQ=MONTHLY;COUNT=4;BYDAY=+2MO"},
		{"FREQ=MONTHLY;BYDAY=MO;BYSETPOS=2,6,-6", "FREQ=MONTHLY;BYDAY=MO;BYSETPOS=2,6,-6"},
	} {
		// The second Monday of January 2026, ticked off the day after.
		todo := newTodo("x",
			setProp(ical.PropDateTimeStart, "20260112T090000Z"),
			setProp(ical.PropDue, "20260112T090000Z"),
			setProp(ical.PropRecurrenceRule, test.rule))
		if err := completeTask(todo, true, time.Date(2026, 1, 13, 0, 0, 0, 0, time.UTC)); err != nil {
			t.Fatalf("%s: %v", test.rule, err)
		}
		if due := valueIn(todo, ical.PropDue); due != "20260209T090000Z" {
			t.Errorf("%s: moved to %s, want the second Monday of February", test.rule, due)
		}
		if saved := valueIn(todo, ical.PropRecurrenceRule); saved != test.saved {
			t.Errorf("%s: saved as %s, want %s", test.rule, saved, test.saved)
		}
	}
}
