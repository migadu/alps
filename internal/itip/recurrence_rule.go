package itip

import (
	"errors"

	"github.com/teambition/rrule-go"
)

// Easter falls between March 22 and April 25, the 81st to the 116th day of
// the year. An offset from it within these bounds names a day of Easter's
// own year in every year, which is the year the rule library reads the
// offsets in.
const (
	earliestEasterOffset = -80
	latestEasterOffset   = 250
)

var errEasterOffset = errors.New("BYEASTER offset outside Easter's year")

// RecurrenceRule reads an RRULE value as rrule.StrToROption does, and refuses
// a rule CheckRecurrenceRule refuses. A rule ALPS expands is read here, so
// that a refused rule is treated as one the calendar cannot read.
func RecurrenceRule(value string) (*rrule.ROption, error) {
	options, err := rrule.StrToROption(value)
	if err != nil {
		return nil, err
	}
	if err := CheckRecurrenceRule(options); err != nil {
		return nil, err
	}
	return options, nil
}

// CheckRecurrenceRule refuses a rule the rule library does not expand in
// every year: one with a BYEASTER offset that names a day outside Easter's
// year in some year. BYEASTER is the library's extension, not part of RFC
// 5545. It is for options read by another parser, such as go-ical's
// Props.RecurrenceRule.
func CheckRecurrenceRule(options *rrule.ROption) error {
	for _, offset := range options.Byeaster {
		if offset < earliestEasterOffset || offset > latestEasterOffset {
			return errEasterOffset
		}
	}
	return nil
}
