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

// A weekday comes round at most five times in a month, and 53 times in a
// year, the most the library takes.
const (
	maxMonthOrdinal = 5
	maxYearOrdinal  = 53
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
// It keeps only the BYSETPOS positions a period of the rule can reach, which
// give the same dates, so a period costs the same however many positions
// the rule names. Where a rule counts a weekday's ordinal within a month, it
// keeps only the ordinals a month holds, and a rule whose BYDAY names none of
// them, and only ordinals in the library's range, is ErrRuleReachesNoDate.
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
	// A monthly rule, and a yearly one with BYMONTH, count a weekday's
	// ordinal within a month. One past what a month holds, within the range
	// the library takes, names no day, and the library is not asked for it.
	// One out of that range is refused as the library refuses it, and so is
	// any other value out of range in a rule left with no ordinal.
	if options.Freq == rrule.MONTHLY || options.Freq == rrule.YEARLY && len(options.Bymonth) != 0 {
		written := *options
		options.Byweekday = slices.DeleteFunc(slices.Clone(options.Byweekday), func(day rrule.Weekday) bool {
			n := max(day.N(), -day.N())
			return maxMonthOrdinal < n && n <= maxYearOrdinal
		})
		if len(written.Byweekday) != 0 && len(options.Byweekday) == 0 {
			written.Byweekday = nil
			written.Dtstart = time.Date(2000, time.January, 1, 0, 0, 0, 0, time.UTC)
			if _, err := NewRule(written); err != nil {
				return nil, err
			}
			return nil, ErrRuleReachesNoDate
		}
	}
	options.Bysetpos = positionsInReach(*options)
	if start.IsZero() {
		return options, nil
	}
	options.Dtstart = start
	if options.Freq > rrule.DAILY {
		// A value out of its range is refused as the library refuses it,
		// rather than taken for a time that never comes.
		if _, err := NewRule(*options); err != nil {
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

// mostPositions is the furthest position BYSETPOS may name, from either end.
const mostPositions = 366

// positionsInReach keeps the BYSETPOS positions that some period of a rule
// can reach: a position counts from one end of the dates a period holds, and
// no period holds more than periodHolds. A position past that gives no
// date, and is dropped so that it adds no work to any period. A rule with no
// position in reach keeps its first, and reaches no date, as before. A value
// outside 1 to 366 either way is kept, so that the rule is refused when it is
// built.
func positionsInReach(options rrule.ROption) []int {
	if len(options.Bysetpos) == 0 {
		return options.Bysetpos
	}
	held := periodHolds(options)
	kept := make([]int, 0, len(options.Bysetpos))
	for _, position := range options.Bysetpos {
		if distance := max(position, -position); distance == 0 || distance > mostPositions || distance <= held {
			kept = append(kept, position)
		}
	}
	if len(kept) == 0 {
		kept = append(kept, options.Bysetpos[0])
	}
	return kept
}

// periodHolds bounds the dates one period of a rule holds, up to
// mostPositions: the days of the period that can pass the rule's day lists,
// times the times of day each has. A day passes every list, so each list
// bounds the days on its own: each BYMONTHDAY value names a day of each
// month, each BYYEARDAY value and Easter offset a day of each year, each
// BYDAY weekday a day of each week, each BYDAY with an ordinal a day of each
// month, or of each year or BYMONTH month of a yearly rule, and each
// BYWEEKNO value a week, with the days of the weeks around the year that
// count for the first and last. A rule that names no day takes it from
// DTSTART, and a yearly one its month too unless it names one.
func periodHolds(options rrule.ROption) int {
	times := 1
	switch options.Freq {
	case rrule.YEARLY, rrule.MONTHLY, rrule.WEEKLY, rrule.DAILY:
		times = max(len(options.Byhour), 1) * max(len(options.Byminute), 1) * max(len(options.Bysecond), 1)
	case rrule.HOURLY:
		times = max(len(options.Byminute), 1) * max(len(options.Bysecond), 1)
	case rrule.MINUTELY:
		times = max(len(options.Bysecond), 1)
	}
	if times >= mostPositions {
		return mostPositions
	}

	weekdays, ordinals := 0, 0
	for _, day := range options.Byweekday {
		if day.N() == 0 || options.Freq > rrule.MONTHLY {
			weekdays++
		} else {
			ordinals++
		}
	}
	months, monthDays := len(options.Bymonth), len(options.Bymonthday)
	if len(options.Byweekno)+len(options.Byyearday)+monthDays+len(options.Byweekday)+len(options.Byeaster) == 0 {
		switch options.Freq {
		case rrule.YEARLY:
			monthDays, months = 1, max(months, 1)
		case rrule.MONTHLY:
			monthDays = 1
		case rrule.WEEKLY:
			weekdays = 1
		}
	}

	// The days of a period, and the months, years, ordinal ranges and
	// turns of each weekday it spans.
	var days, inMonths, inYears, ranges, turns int
	switch options.Freq {
	case rrule.YEARLY:
		inMonths, ranges = 12, 1
		if months > 0 {
			inMonths, ranges = months, months
		}
		days, inYears, turns = min(366, 31*inMonths), 1, min(53, 5*inMonths)
	case rrule.MONTHLY:
		days, inMonths, inYears, ranges, turns = 31, 1, 1, 1, 5
	case rrule.WEEKLY:
		// A week can run into the next month and the next year.
		days, inMonths, inYears, ranges, turns = 7, 2, 2, 1, 1
	default:
		days, inMonths, inYears, ranges, turns = 1, 1, 1, 1, 1
	}
	for _, bound := range []struct{ values, each int }{
		{monthDays, inMonths},
		{len(options.Byyearday), inYears},
		{len(options.Byeaster), 1},
		{weekdays, turns},
		{ordinals, ranges},
	} {
		if bound.values > 0 {
			days = min(days, bound.values*bound.each)
		}
	}
	if weeks := len(options.Byweekno); weeks > 0 {
		days = min(days, 7*(weeks+2))
	}
	return min(days*times, mostPositions)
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
