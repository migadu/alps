package alpscaldav

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

const (
	maxRepeatValue = 9999
	iCalDate       = "20060102"
	iCalUTC        = "20060102T150405Z"
)

var repeatWeekdays = [...]string{"MO", "TU", "WE", "TH", "FR", "SA", "SU"}

// repeatRule describes the RRULE subset that the event editor can edit.
// UntilDate is an inclusive calendar date in the event's own zone.
type repeatRule struct {
	Frequency string   `json:"frequency"`
	Interval  int      `json:"interval"`
	Weekdays  []string `json:"weekdays,omitempty"`
	Count     int      `json:"count,omitempty"`
	UntilDate string   `json:"untilDate,omitempty"`
}

func supportedFrequency(frequency string) bool {
	switch frequency {
	case "DAILY", "WEEKLY", "MONTHLY", "YEARLY":
		return true
	}
	return false
}

func repeatNumber(value string) (int, bool) {
	n, err := strconv.Atoi(value)
	return n, err == nil && strings.Trim(value, "0123456789") == "" && n > 0 && n <= maxRepeatValue
}

func orderedRepeatDays(days []string) ([]string, bool) {
	var ordered []string
	for _, day := range repeatWeekdays {
		if slices.Contains(days, day) {
			ordered = append(ordered, day)
		}
	}
	return ordered, len(ordered) == len(days)
}

// readRepeatRule exposes only the rules the controls can fully represent.
// The stored RRULE is kept separately so unrelated saves are lossless.
func readRepeatRule(cal *ical.Calendar, event *ical.Component) (*repeatRule, string) {
	prop := event.Props.Get(ical.PropRecurrenceRule)
	start := event.Props.Get(ical.PropDateTimeStart)
	if prop == nil || start == nil {
		return nil, ""
	}
	model := &repeatRule{Interval: 1}
	seen := make(map[string]bool)
	var until string
	for _, part := range strings.Split(strings.ToUpper(prop.Value), ";") {
		key, value, ok := strings.Cut(part, "=")
		if !ok || seen[key] {
			return nil, ""
		}
		seen[key] = true
		switch key {
		case "FREQ":
			model.Frequency = value
		case "INTERVAL":
			model.Interval, ok = repeatNumber(value)
		case "BYDAY":
			model.Weekdays, ok = orderedRepeatDays(strings.Split(value, ","))
		case "COUNT":
			model.Count, ok = repeatNumber(value)
		case "UNTIL":
			until = value
			model.UntilDate, ok = readRepeatEnd(cal, start, until)
		default:
			return nil, ""
		}
		if !ok {
			return nil, ""
		}
	}
	if !supportedFrequency(model.Frequency) || (len(model.Weekdays) > 0 && model.Frequency != "WEEKLY") ||
		(model.Count != 0 && model.UntilDate != "") {
		return nil, ""
	}
	return model, until
}

func readRepeatEnd(cal *ical.Calendar, start *ical.Prop, until string) (string, bool) {
	_, date, err := itip.Time(cal, start)
	if err != nil {
		return "", false
	}
	if date {
		t, err := time.Parse(iCalDate, until)
		return t.Format(time.DateOnly), err == nil
	}
	if floatingTime(start) {
		t, err := time.Parse(eventWallTime, until)
		return t.Format(time.DateOnly), err == nil
	}
	t, err := time.Parse(iCalUTC, until)
	if err != nil {
		return "", false
	}
	tzid := start.Params.Get(ical.ParamTimezoneID)
	if tzid != "" {
		var found bool
		t, found = itip.ZonedTime(cal, t, tzid)
		if !found {
			return "", false
		}
	} else if !strings.HasSuffix(start.Value, "Z") {
		return "", false
	}
	return t.Format(time.DateOnly), true
}

func repeatRuleZone(start *ical.Prop) string {
	if start == nil {
		return ""
	}
	return start.Params.Get(ical.ParamTimezoneID)
}

func (rule repeatRule) encode(cal *ical.Calendar, startProp *ical.Prop, old *ical.Component) (string, error) {
	if startProp == nil || !supportedFrequency(rule.Frequency) || rule.Interval < 1 || rule.Interval > maxRepeatValue ||
		rule.Count < 0 || rule.Count > maxRepeatValue || (rule.Count > 0 && rule.UntilDate != "") {
		return "", fmt.Errorf("invalid repeat interval or end condition")
	}
	start, date, err := itip.Time(cal, startProp)
	if err != nil {
		return "", err
	}
	days, ok := orderedRepeatDays(rule.Weekdays)
	if !ok || (len(days) != 0 && rule.Frequency != "WEEKLY") {
		return "", fmt.Errorf("invalid weekly repeat days")
	}
	if len(days) > 0 {
		// Sunday is zero in time.Weekday, and comes last in the iCalendar list.
		if day := repeatWeekdays[(int(start.Weekday())+6)%7]; !slices.Contains(days, day) {
			return "", fmt.Errorf("weekly repeat days must include the event's start day")
		}
	}
	parts := []string{"FREQ=" + rule.Frequency}
	if rule.Interval != 1 {
		parts = append(parts, "INTERVAL="+strconv.Itoa(rule.Interval))
	}
	if len(days) > 0 {
		parts = append(parts, "BYDAY="+strings.Join(days, ","))
	}
	if rule.Count != 0 {
		parts = append(parts, "COUNT="+strconv.Itoa(rule.Count))
	}
	if rule.UntilDate != "" {
		until, err := repeatCutoff(cal, startProp, start, date, rule.UntilDate, old)
		if err != nil {
			return "", err
		}
		parts = append(parts, "UNTIL="+until)
	}
	return strings.Join(parts, ";"), nil
}

func repeatCutoff(cal *ical.Calendar, startProp *ical.Prop, start time.Time, date bool, day string, old *ical.Component) (string, error) {
	bound, err := time.Parse(time.DateOnly, day)
	if err != nil || bound.Year() < 1 {
		return "", fmt.Errorf("invalid repeat end date")
	}
	layout := iCalUTC
	if date {
		layout = iCalDate
	} else if floatingTime(startProp) {
		layout = eventWallTime
		bound = time.Date(bound.Year(), bound.Month(), bound.Day(), 23, 59, 59, 0, time.UTC)
	} else {
		// A timed rule ends after the chosen day in the event's zone.
		// RFC 5545 requires that cutoff to be written in UTC.
		point := *startProp
		point.Value = bound.Format(iCalDate) + "T235959"
		if repeatRuleZone(startProp) == "" {
			point.Value += "Z"
		}
		bound, _, err = itip.Time(cal, &point)
		if err != nil {
			return "", fmt.Errorf("invalid repeat end time: %w", err)
		}
		if zone := repeatRuleZone(startProp); zone != "" {
			if local, ok := itip.ZonedTime(cal, bound, zone); !ok || local.Format(time.DateOnly) != day {
				return "", fmt.Errorf("repeat end date could not be resolved in the series time zone")
			}
		}
	}
	if old != nil {
		// Editing an interval or weekdays should preserve an imported
		// cutoff's exact time when its date and representation still match.
		if previous, raw := readRepeatRule(cal, old); previous != nil && previous.UntilDate == day {
			oldStart := old.Props.Get(ical.PropDateTimeStart)
			_, oldDate, err := itip.Time(cal, oldStart)
			if err == nil && oldDate == date && floatingTime(oldStart) == floatingTime(startProp) && repeatRuleZone(oldStart) == repeatRuleZone(startProp) {
				if exact, err := time.Parse(layout, raw); err == nil {
					bound = exact
				}
			}
		}
	}
	if bound.Before(start) {
		return "", fmt.Errorf("repeat end date is before the event")
	}
	if bound.UTC().Year() > 9999 {
		return "", fmt.Errorf("repeat end date is outside the iCalendar date range")
	}
	return bound.UTC().Format(layout), nil
}
