package itip

import (
	"slices"
	"time"

	"github.com/teambition/rrule-go"
)

// Use the calendar's limit on the number of recurrence results inspected.
const maxOccurrenceDayRuleSteps = 250_000

func occurrenceRuleHasDay(rule string, first, day time.Time) bool {
	options, err := rrule.StrToROption(rule)
	if err != nil || !options.Until.IsZero() && day.After(options.Until) {
		return false
	}
	// Leave room for the iterator's calendar arithmetic. iCalendar dates
	// have four-digit years, so even a secondly rule cannot use this many
	// intervals to reach another period within the calendar.
	const calendarSeconds = int64(10_000 * 366 * 86_400)
	if int64(options.Interval) > calendarSeconds {
		return false
	}
	// RFC 5545 §3.3.10 ignores clock selectors on DATE rules.
	options.Byhour, options.Byminute, options.Bysecond = nil, nil, nil
	if options.Freq >= rrule.DAILY {
		// A day or shorter period has at most one candidate when there are
		// no clock selectors. The iterator would look past the cutoff for
		// a position that can never be reached.
		positions := options.Bysetpos
		if len(positions) != 0 && !slices.Contains(positions, 1) && !slices.Contains(positions, -1) {
			return false
		}
	}
	if options.Freq > rrule.DAILY {
		// Skip dense rules whose frequency and interval place the candidate
		// beyond the expansion budget.
		unit := [...]int64{3600, 60, 1}[options.Freq-rrule.HOURLY]
		if (day.Unix()-first.Unix())/unit/int64(max(options.Interval, 1)) >= maxOccurrenceDayRuleSteps {
			return false
		}
	}
	options.Dtstart = first
	recurrence, err := rrule.NewRRule(*options)
	if err != nil {
		return false
	}
	next := recurrence.Iterator()
	for range maxOccurrenceDayRuleSteps {
		at, ok := next()
		if !ok || !at.Before(day) {
			return ok && at.Equal(day)
		}
	}
	return false
}
