package itip

import (
	"errors"

	"github.com/teambition/rrule-go"
)

var errRuleStartsBeforeYearOne = errors.New("the repeat rule starts before year 1")

// NewRule builds a rule as rrule.NewRRule does, from options.Dtstart on. The
// rule library's calendar starts in year 1, and it takes the zero time for no
// start at all, so a rule is built only from a start after the zero time in
// year 1 or later. Every rule is built through here.
func NewRule(options rrule.ROption) (*rrule.RRule, error) {
	if options.Dtstart.Year() < 1 || options.Dtstart.IsZero() {
		return nil, errRuleStartsBeforeYearOne
	}
	return rrule.NewRRule(options)
}
