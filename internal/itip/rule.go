package itip

import (
	"errors"
	"slices"
	"time"

	"github.com/teambition/rrule-go"
)

// Easter falls between March 22 and April 25. An offset from 80 days before
// it to 250 days after names a day of its own year, whatever the year.
const (
	earliestEasterOffset = -80
	latestEasterOffset   = 250
)

// ErrRuleReachesNoDate is a repeat rule that gives no date from its start.
// It is not a fault of the calendar object: its series has its start and any
// extra dates, and a task with it has no next date.
var ErrRuleReachesNoDate = errors.New("the repeat rule reaches no date")

// RecurrenceRule reads an RRULE value with each value of its lists once, in
// the order first written. The rule library reads every list in full for
// each period of the rule, so a value written again adds its work to every
// period and changes no date. The library refuses values outside their
// range when the rule is built, except Easter offsets, which this refuses.
// Every RRULE is read through here.
//
// Given a start, it sets DTSTART, and a rule that repeats within a day is
// ErrRuleReachesNoDate when its times can never come round from there. A
// caller that reads only the rule's frequency, COUNT or UNTIL passes the zero
// time.
func RecurrenceRule(value string, start time.Time) (*rrule.ROption, error) {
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
	if start.IsZero() {
		return options, nil
	}
	options.Dtstart = start
	if options.Freq > rrule.DAILY {
		// A value out of its range is refused as the library refuses it,
		// rather than taken for a time that never comes.
		if _, err := rrule.NewRRule(*options); err != nil {
			return nil, err
		}
		if !timesComeRound(*options) {
			return nil, ErrRuleReachesNoDate
		}
	}
	return options, nil
}

// timesComeRound reports whether a rule that repeats within a day gives any
// time from its DTSTART. A rule that gives none reaches no date, and is known
// as such here, before the rule library is asked for one.
func timesComeRound(options rrule.ROption) bool {
	// Each step moves the clock a whole number of hours, minutes or seconds,
	// so an interval far past the calendar's last day reaches no other time
	// within it.
	const calendarSeconds = int64(10_000 * 366 * 86_400)
	if int64(options.Interval) > calendarSeconds {
		return false
	}

	// The clock. The hours, minutes and seconds that count are the units the
	// rule steps in and those above them. Across days, stepping by INTERVAL
	// from DTSTART shows exactly the times of day that differ from DTSTART's
	// by a multiple of the greatest common divisor of INTERVAL and a day in
	// those units.
	hour, minute, second := options.Dtstart.Clock()
	lists := [][]int{options.Byhour, options.Byminute, options.Bysecond}
	sizes := []int{24, 60, 60}
	clock := []int{hour, minute, second}
	parts := map[rrule.Frequency]int{rrule.HOURLY: 1, rrule.MINUTELY: 2, rrule.SECONDLY: 3}[options.Freq]
	day, at := 1, 0
	for i := range parts {
		day, at = day*sizes[i], at*sizes[i]+clock[i]
	}
	step := gcd(max(options.Interval, 1), day)
	var reached func(part, sum int) bool
	reached = func(part, sum int) bool {
		if part == parts {
			return (sum-at)%step == 0
		}
		if len(lists[part]) == 0 {
			// Any value: the clock reaches one of them unless a later part
			// rules it out, so only the remainders matter.
			for value := range min(sizes[part], step) {
				if reached(part+1, sum*sizes[part]+value) {
					return true
				}
			}
			return false
		}
		for _, value := range lists[part] {
			if value >= 0 && value < sizes[part] && reached(part+1, sum*sizes[part]+value) {
				return true
			}
		}
		return false
	}
	if !reached(0, 0) {
		return false
	}

	// The positions. A period is one hour, minute or second of a day. It
	// holds a time for each BYMINUTE and BYSECOND of an hourly rule, for each
	// BYSECOND of a minutely one, and one time for a secondly one.
	if len(options.Bysetpos) != 0 {
		held := 1
		switch options.Freq {
		case rrule.HOURLY:
			held = max(len(options.Byminute), 1) * max(len(options.Bysecond), 1)
		case rrule.MINUTELY:
			held = max(len(options.Bysecond), 1)
		}
		if !slices.ContainsFunc(options.Bysetpos, func(position int) bool { return position != 0 && -held <= position && position <= held }) {
			return false
		}
	}

	// The days. Each period has one day, which the rule's day lists filter
	// as a daily rule's.
	days := options
	days.Freq, days.Byhour, days.Byminute, days.Bysecond = rrule.DAILY, nil, nil, nil
	return dateRuleCanMatch(days)
}

func gcd(a, b int) int {
	for b != 0 {
		a, b = b, a%b
	}
	return a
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
