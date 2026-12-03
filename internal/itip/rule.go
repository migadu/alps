package itip

import "github.com/teambition/rrule-go"

// RecurrenceRule reads an RRULE value.
func RecurrenceRule(value string) (*rrule.ROption, error) {
	return rrule.StrToROption(value)
}
