package itip

import (
	"errors"

	"github.com/teambition/rrule-go"
)

// Easter falls between March 22 and April 25. An offset from 80 days before
// it to 250 days after names a day of its own year, whatever the year.
const (
	earliestEasterOffset = -80
	latestEasterOffset   = 250
)

// RecurrenceRule reads an RRULE value with each value of its lists once, in
// the order first written. The rule library reads every list in full for
// each period of the rule, so a value written again adds its work to every
// period and changes no date. The library refuses values outside their
// range when the rule is built, except Easter offsets, which this refuses.
// Every RRULE is read through here.
func RecurrenceRule(value string) (*rrule.ROption, error) {
	options, err := rrule.StrToROption(value)
	if err != nil {
		return nil, err
	}
	for _, list := range []*[]int{
		&options.Bysetpos, &options.Bymonth, &options.Bymonthday, &options.Byyearday, &options.Byweekno,
		&options.Byhour, &options.Byminute, &options.Bysecond, &options.Byeaster,
	} {
		*list = once(*list)
	}
	options.Byweekday = once(options.Byweekday)
	for _, offset := range options.Byeaster {
		if offset < earliestEasterOffset || offset > latestEasterOffset {
			return nil, errors.New("byeaster must be between -80 and 250")
		}
	}
	return options, nil
}

// once keeps the first of each value.
func once[T comparable](values []T) []T {
	if len(values) < 2 {
		return values
	}
	seen := make(map[T]bool, len(values))
	kept := values[:0]
	for _, value := range values {
		if !seen[value] {
			seen[value] = true
			kept = append(kept, value)
		}
	}
	return kept
}
