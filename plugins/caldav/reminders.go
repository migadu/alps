package alpscaldav

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"github.com/emersion/go-ical"
)

// Reminder is an editable DISPLAY alarm. Index identifies the alarm in the
// version the editor opened, alongside the event's ETag. New alarms omit it.
type Reminder struct {
	Index  *int   `json:"index,omitempty"`
	Amount int    `json:"amount"`
	Unit   string `json:"unit"`
	When   string `json:"when"`
}

type reminderUnit struct {
	prefix, suffix string
	seconds        int64
}

var reminderUnits = map[string]reminderUnit{
	"minute": {"PT", "M", 60},
	"hour":   {"PT", "H", 60 * 60},
	"day":    {"P", "D", 24 * 60 * 60},
	"week":   {"P", "W", 7 * 24 * 60 * 60},
}

// The whole seconds representable by a signed nanosecond duration.
const maxReminderSeconds = 9_223_372_036

var simpleReminderOffset = regexp.MustCompile(`^([+-]?)(PT|P)(\d+)([MHDWS])$`)

func remindersOf(item *ical.Component) (editable []Reminder, other bool) {
	for i, alarm := range item.Children {
		if alarm.Name != ical.CompAlarm {
			continue
		}
		if reminder, ok := editableReminder(i, alarm); ok && (item.Name != ical.CompToDo || dueReminder(reminder)) {
			editable = append(editable, reminder)
		} else {
			other = true
		}
	}
	return editable, other
}

func dueReminder(reminder Reminder) bool {
	return reminder.When == "before-end" || reminder.When == "after-end"
}

// taskHasDueAlarm also sees unmodeled reminders that would lose their
// reference time if their DUE were removed.
func taskHasDueAlarm(todo *ical.Component, otherOnly bool) bool {
	for i, alarm := range todo.Children {
		if alarm.Name != ical.CompAlarm {
			continue
		}
		trigger := alarm.Props.Get(ical.PropTrigger)
		if trigger == nil || trigger.ValueType() != ical.ValueDuration || !strings.EqualFold(trigger.Params.Get(ical.ParamRelated), "END") {
			continue
		}
		if _, editable := editableReminder(i, alarm); !otherOnly || !editable {
			return true
		}
	}
	return false
}

func editableReminder(index int, alarm *ical.Component) (Reminder, bool) {
	if alarm.Name != ical.CompAlarm || len(alarm.Children) != 0 {
		return Reminder{}, false
	}
	// Leave repeated, snoozed, acknowledged and provider-specific reminders
	// to the client that wrote them. An ID by itself does not change a trigger.
	for name, props := range alarm.Props {
		if len(props) != 1 || (name != ical.PropAction && name != ical.PropTrigger && name != ical.PropDescription && name != ical.PropUID) {
			return Reminder{}, false
		}
	}
	action, _ := alarm.Props.Text(ical.PropAction)
	trigger := alarm.Props.Get(ical.PropTrigger)
	if !strings.EqualFold(action, "DISPLAY") || trigger == nil || trigger.ValueType() != ical.ValueDuration ||
		alarm.Props.Get(ical.PropDescription) == nil {
		return Reminder{}, false
	}
	for name, values := range trigger.Params {
		if len(values) != 1 || (name != ical.ParamRelated && name != ical.ParamValue) {
			return Reminder{}, false
		}
	}
	related := strings.ToLower(trigger.Params.Get(ical.ParamRelated))
	if related == "" {
		related = "start"
	}
	if related != "start" && related != "end" {
		return Reminder{}, false
	}

	match := simpleReminderOffset.FindStringSubmatch(strings.ToUpper(trigger.Value))
	if match == nil {
		return Reminder{}, false
	}
	amount, err := strconv.ParseInt(match[3], 10, 64)
	if err != nil {
		return Reminder{}, false
	}
	unit := ""
	for name, spec := range reminderUnits {
		if spec.prefix == match[2] && spec.suffix == match[4] {
			unit = name
			break
		}
	}
	if match[2]+match[4] == "PTS" && amount%60 == 0 {
		unit, amount = "minute", amount/60
	}
	spec, ok := reminderUnits[unit]
	if !ok || amount > maxReminderSeconds/spec.seconds {
		return Reminder{}, false
	}
	when := "before-" + related
	if amount != 0 && match[1] != "-" {
		when = "after-" + related
	}
	return Reminder{Index: &index, Amount: int(amount), Unit: unit, When: when}, true
}

func reminderTrigger(reminder Reminder) (*ical.Prop, error) {
	unit, ok := reminderUnits[reminder.Unit]
	if !ok || reminder.Amount < 0 || int64(reminder.Amount) > maxReminderSeconds/unit.seconds {
		return nil, fmt.Errorf("invalid reminder offset")
	}
	var sign, related string
	switch reminder.When {
	case "before-start":
		sign = "-"
	case "after-start":
	case "before-end":
		sign, related = "-", "END"
	case "after-end":
		related = "END"
	default:
		return nil, fmt.Errorf("invalid reminder trigger relationship")
	}
	if reminder.Amount == 0 {
		sign = ""
	}
	trigger := ical.NewProp(ical.PropTrigger)
	// Keep days and weeks nominal across daylight saving changes, as RFC 5545
	// specifies. Converting the whole offset to seconds loses that distinction.
	trigger.Value = sign + unit.prefix + strconv.Itoa(reminder.Amount) + unit.suffix
	if related != "" {
		trigger.Params.Set(ical.ParamRelated, related)
	}
	return trigger, nil
}

// replaceReminders changes only the alarms the editor can represent. Existing
// rows that were kept retain their description and ID. Unmodeled alarms keep
// their position and contents.
func replaceReminders(item *ical.Component, reminders []Reminder) error {
	current, _ := remindersOf(item)
	old := make(map[int]Reminder, len(current))
	for _, reminder := range current {
		old[*reminder.Index] = reminder
	}
	edits := make(map[int]*ical.Prop)
	var added []*ical.Component
	for _, reminder := range reminders {
		if item.Name == ical.CompToDo && !dueReminder(reminder) {
			return fmt.Errorf("a task reminder must be relative to its due date")
		}
		trigger, err := reminderTrigger(reminder)
		if err != nil {
			return err
		}
		if reminder.Index == nil {
			alarm := ical.NewComponent(ical.CompAlarm)
			alarm.Props.SetText(ical.PropAction, "DISPLAY")
			summary, _ := item.Props.Text(ical.PropSummary)
			alarm.Props.SetText(ical.PropDescription, summary)
			alarm.Props.Set(trigger)
			added = append(added, alarm)
			continue
		}
		index := *reminder.Index
		before, exists := old[index]
		if _, duplicate := edits[index]; !exists || duplicate {
			return fmt.Errorf("invalid reminder reference")
		}
		if before.Amount == reminder.Amount && before.Unit == reminder.Unit && before.When == reminder.When {
			trigger = nil // Keep the original spelling and optional parameters.
		}
		edits[index] = trigger
	}
	children := make([]*ical.Component, 0, len(item.Children)+len(added))
	for index, child := range item.Children {
		if _, editable := old[index]; editable {
			trigger, keep := edits[index]
			if !keep {
				continue
			}
			if trigger != nil {
				child.Props.Set(trigger)
			}
		}
		children = append(children, child)
	}
	item.Children = append(children, added...)
	return nil
}
