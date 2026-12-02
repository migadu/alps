package itip

import (
	"slices"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/teambition/rrule-go"
)

// Use the calendar's limit on the number of recurrence results inspected.
const maxOccurrenceDayRuleSteps = 250_000

// calendarCycle is how often the Gregorian calendar repeats in years: 146,097
// days, 20,871 weeks.
const calendarCycle = 400

// endOfCalendar is the last time the rule library reaches.
var endOfCalendar = time.Date(9999, 12, 31, 23, 59, 59, 0, time.UTC)

// boundedIterator gives the results of a rule from its DTSTART. The library
// looks for a rule's next result up to the year 9999, however far that is,
// so a rule that follows Gregorian calendar cycles runs closer to year
// 9999 and each result moves back by the same number of cycles. Rules
// without UNTIL use the calendar's endpoint in place of the library's
// default duration of about 292 years.
func boundedIterator(options rrule.ROption) (func() (time.Time, bool), error) {
	years := 0
	// Counting may reach far from DTSTART. Easter also needs the actual
	// calendar year. Other rules can move while keeping any deadline.
	if options.Count == 0 && len(options.Byeaster) == 0 {
		latestYear := max(options.Dtstart.Year(), options.Until.Year())
		years = max(endOfCalendar.Year()-calendarCycle-latestYear, 0) / calendarCycle * calendarCycle
	}
	options.Dtstart = options.Dtstart.AddDate(years, 0, 0)
	if options.Until.IsZero() {
		options.Until = endOfCalendar
	} else {
		options.Until = options.Until.AddDate(years, 0, 0)
	}
	recurrence, err := rrule.NewRRule(options)
	if err != nil {
		return nil, err
	}
	next := recurrence.Iterator()
	return func() (time.Time, bool) {
		at, ok := next()
		return at.AddDate(-years, 0, 0), ok
	}, nil
}

// seriesDays tells which days an all-day series master has: its DTSTART, an
// RDATE, or a day its RRULE reaches. EXDATEs do not matter here: an excluded
// day is still one the series names. It reads the master on the first
// question and keeps each answer, so reading every EXDATE and RECURRENCE-ID
// of a series costs about the same per value however long ago the series
// started and however many RDATEs it has. It does not see later changes to
// the master.
type seriesDays struct {
	master      *ical.Component
	read        bool
	first       time.Time
	dates       map[time.Time]bool
	rule        *rrule.ROption
	known       map[time.Time]bool
	countedNext func() (time.Time, bool)
	countedDays []int64
}

func newSeriesDays(master *ical.Component) *seriesDays {
	if master == nil {
		return nil
	}
	return &seriesDays{master: master}
}

func (s *seriesDays) has(day time.Time) bool {
	if s == nil {
		return false
	}
	if !s.read {
		s.readMaster()
	}
	if s.first.IsZero() {
		return false
	}
	if s.first.Equal(day) || s.dates[day] {
		return true
	}
	if s.rule == nil || day.Before(s.first) {
		return false
	}
	if s.rule.Count != 0 {
		return s.countedRuleHas(day)
	}
	has, ok := s.known[day]
	if !ok {
		has = occurrenceRuleHasDay(*s.rule, s.first, day)
		s.known[day] = has
	}
	return has
}

// A COUNT counts from DTSTART. Read only as far as the furthest day asked
// about and remember the results so earlier questions do not restart the rule.
func (s *seriesDays) countedRuleHas(day time.Time) bool {
	stamp := day.Unix()
	for s.countedNext != nil && (len(s.countedDays) == 0 || s.countedDays[len(s.countedDays)-1] < stamp) {
		at, ok := s.countedNext()
		if !ok {
			s.countedNext = nil
			break
		}
		s.countedDays = append(s.countedDays, at.Unix())
		if len(s.countedDays) == maxOccurrenceDayRuleSteps {
			s.countedNext = nil
		}
	}
	_, found := slices.BinarySearch(s.countedDays, stamp)
	return found
}

func (s *seriesDays) readMaster() {
	s.read = true
	start := s.master.Props.Get(ical.PropDateTimeStart)
	if start == nil {
		return
	}
	first, isDate, err := Time(nil, start)
	if err != nil || !isDate {
		return
	}
	s.first = first
	for _, property := range s.master.Props[ical.PropRecurrenceDates] {
		for _, value := range strings.Split(property.Value, ",") {
			point := property
			point.Value = strings.TrimSpace(value)
			if day, err := RecurrenceDateDay(nil, &point); err == nil {
				if s.dates == nil {
					s.dates = make(map[time.Time]bool)
				}
				s.dates[day] = true
			}
		}
	}
	if rule := s.master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		s.rule = dateRule(rule.Value, first)
		if s.rule == nil {
			return
		}
		if s.rule.Count != 0 {
			s.countedNext, _ = boundedIterator(*s.rule)
		} else {
			s.known = make(map[time.Time]bool)
		}
	}
}

// dateRule reads the RRULE of an all-day series from first. Rules without a
// count can be restarted near a question once they are known to reach a day.
func dateRule(value string, first time.Time) *rrule.ROption {
	options, err := rrule.StrToROption(value)
	if err != nil {
		return nil
	}
	// Leave room for the iterator's calendar arithmetic. iCalendar dates
	// have four-digit years, so even a secondly rule cannot use this many
	// intervals to reach another period within the calendar.
	const calendarSeconds = int64(10_000 * 366 * 86_400)
	if int64(options.Interval) > calendarSeconds {
		return nil
	}
	options.Interval = max(options.Interval, 1)
	// A rule that repeats within a day gives times, not days, and RFC 5545
	// §3.3.10 has no clock parts on a DATE start: it says nothing about which
	// days an all-day series has.
	if options.Freq > rrule.DAILY {
		return nil
	}
	// RFC 5545 §3.3.10 ignores clock selectors on DATE rules.
	options.Byhour, options.Byminute, options.Bysecond = nil, nil, nil
	if options.Freq == rrule.DAILY {
		// A day has at most one candidate when there are no clock
		// selectors. The iterator would look past the cutoff for a position
		// that can never be reached.
		positions := options.Bysetpos
		if len(positions) != 0 && !slices.Contains(positions, 1) && !slices.Contains(positions, -1) {
			return nil
		}
	}
	// Days, weekdays and months the rule takes from DTSTART when it names
	// none, as the library does, so that a later start keeps them.
	if len(options.Byweekno) == 0 && len(options.Byyearday) == 0 && len(options.Bymonthday) == 0 &&
		len(options.Byweekday) == 0 && len(options.Byeaster) == 0 {
		switch options.Freq {
		case rrule.YEARLY:
			if len(options.Bymonth) == 0 {
				options.Bymonth = []int{int(first.Month())}
			}
			options.Bymonthday = []int{first.Day()}
		case rrule.MONTHLY:
			options.Bymonthday = []int{first.Day()}
		case rrule.WEEKLY:
			options.Byweekday = []rrule.Weekday{[...]rrule.Weekday{rrule.MO, rrule.TU, rrule.WE, rrule.TH, rrule.FR, rrule.SA, rrule.SU}[mondayFirst(first)]}
		}
	}
	options.Dtstart = first
	// Only use a probe to rule out a match when the same phases and day
	// selectors repeat every Gregorian cycle. Otherwise the first match
	// may be many cycles from DTSTART.
	cyclePeriods := [...]int{rrule.YEARLY: calendarCycle, rrule.MONTHLY: 12 * calendarCycle,
		rrule.WEEKLY: 20_871, rrule.DAILY: 146_097}
	if options.Count != 0 || len(options.Byeaster) != 0 || cyclePeriods[options.Freq]%options.Interval != 0 {
		return options
	}
	next, err := boundedIterator(*options)
	if err != nil {
		return nil
	}
	if _, ok := next(); !ok {
		return nil
	}
	return options
}

// mondayFirst numbers the weekday of t from Monday, as the library does.
func mondayFirst(t time.Time) int {
	return (int(t.Weekday()) + 6) % 7
}

// occurrenceRuleHasDay reports whether the rule dateRule read from first
// reaches day. It starts the rule at the latest of its periods that begins
// by day, so the walk covers about one period wherever day is. Periods are
// counted from first: the interval selects the same ones from there.
func occurrenceRuleHasDay(options rrule.ROption, first, day time.Time) bool {
	if !options.Until.IsZero() && day.After(options.Until) {
		return false
	}
	n := options.Interval
	start := first
	switch options.Freq {
	case rrule.YEARLY:
		if years := (day.Year() - first.Year()) / n * n; years > 0 {
			start = time.Date(first.Year()+years, time.January, 1, 0, 0, 0, 0, time.UTC)
		}
	case rrule.MONTHLY:
		if months := ((day.Year()-first.Year())*12 + int(day.Month()) - int(first.Month())) / n * n; months > 0 {
			start = time.Date(first.Year(), first.Month()+time.Month(months), 1, 0, 0, 0, 0, time.UTC)
		}
	case rrule.WEEKLY:
		// A later week starts on WKST: the library reads only the rest of
		// the week its start falls in, and BYSETPOS counts the whole week.
		if weeks := (day.Unix() - first.Unix()) / 86_400 / 7 / int64(n) * int64(n); weeks > 0 {
			start = first.AddDate(0, 0, int(weeks)*7-(mondayFirst(first)-options.Wkst.Day()+7)%7)
		}
	case rrule.DAILY:
		elapsed := (day.Unix() - first.Unix()) / 86_400
		start = first.AddDate(0, 0, int(elapsed/int64(n)*int64(n)))
	}
	options.Dtstart = start
	next, err := boundedIterator(options)
	if err != nil {
		return false
	}
	// A period holds at most 366 days, and the walk ends at the first
	// result from day on.
	for range 367 {
		at, ok := next()
		if !ok || !at.Before(day) {
			return ok && at.Equal(day)
		}
	}
	return false
}
