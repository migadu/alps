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

// maxOccurrenceDayRuleWork bounds the work of reading a counted rule from its
// DTSTART, as ruleWork counts it: about 680 years of a daily rule with three
// lists, or 2,700 of a daily rule with none.
const maxOccurrenceDayRuleWork = 1_000_000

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
	recurrence, err := NewRule(options)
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
// A day further from DTSTART than maxOccurrenceDayRuleWork allows gets no
// answer from the rule.
func (s *seriesDays) countedRuleHas(day time.Time) bool {
	if ruleWork(*s.rule, s.first, day) > maxOccurrenceDayRuleWork {
		return false
	}
	// Only a day the rule reaches without its count can be one of its days.
	// Reading towards one stops there, or sooner where the count runs out,
	// never at a later day of the rule however far that lies.
	uncounted := *s.rule
	uncounted.Count = 0
	if !occurrenceRuleHasDay(uncounted, s.first, day) {
		return false
	}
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

// ruleWork is the work of reading a rule from first through day: each period
// on the way checks each of its days against every value of the rule's lists.
func ruleWork(options rrule.ROption, first, day time.Time) int64 {
	elapsed := (day.Unix() - first.Unix()) / 86_400
	periods, length := elapsed, int64(1)
	switch options.Freq {
	case rrule.YEARLY:
		periods, length = int64(day.Year()-first.Year()), 366
	case rrule.MONTHLY:
		periods, length = int64((day.Year()-first.Year())*12+int(day.Month())-int(first.Month())), 31
	case rrule.WEEKLY:
		periods, length = elapsed/7, 7
	}
	values := len(options.Bysetpos) + len(options.Bymonth) + len(options.Bymonthday) + len(options.Byyearday) +
		len(options.Byweekno) + len(options.Byweekday) + len(options.Byeaster)
	return (periods/int64(options.Interval) + 1) * length * int64(1+values)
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
	options, err := RecurrenceRule(value, time.Time{})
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
	if options.Count != 0 && !dateRuleCanMatch(*options) {
		return nil
	}
	return options
}

// dateRuleCanMatch probes whether a counted rule can ever reach a day. Using
// INTERVAL=1 without COUNT or UNTIL tests a superset of the rule's periods; if
// that finds nothing, the counted rule cannot match either. Daily rules are
// probed by year when constrained by day selectors, since rrule-go applies the
// same day masks to both frequencies and ignores BYDAY ordinals on DAILY.
func dateRuleCanMatch(options rrule.ROption) bool {
	options.Count = 0
	options.Until = time.Time{}
	options.Interval = 1
	if options.Freq == rrule.DAILY {
		if len(options.Byweekno) == 0 && len(options.Byyearday) == 0 &&
			len(options.Bymonthday) == 0 && len(options.Byweekday) == 0 && len(options.Byeaster) == 0 {
			return true
		}
		options.Freq = rrule.YEARLY
		options.Bysetpos = nil
		if len(options.Byweekday) != 0 {
			weekdays := make([]rrule.Weekday, len(options.Byweekday))
			for i, w := range options.Byweekday {
				weekdays[i] = w.Nth(0)
			}
			options.Byweekday = weekdays
		}
	}
	next, err := boundedIterator(options)
	if err != nil {
		return false
	}
	_, ok := next()
	return ok
}

// mondayFirst numbers the weekday of t from Monday, as the library does.
func mondayFirst(t time.Time) int {
	return (int(t.Weekday()) + 6) % 7
}

// occurrenceRuleHasDay reports whether the rule dateRule read from first
// reaches day. It inspects only the single aligned period that holds day, so
// the walk covers at most one period even when the rule matches no day.
func occurrenceRuleHasDay(options rrule.ROption, first, day time.Time) bool {
	if day.After(endOfCalendar) || (!options.Until.IsZero() && day.After(options.Until)) {
		return false
	}
	n := options.Interval
	start := first
	switch options.Freq {
	case rrule.YEARLY:
		years := day.Year() - first.Year()
		if years%n != 0 {
			return false
		}
		if years > 0 {
			start = time.Date(day.Year(), time.January, 1, 0, 0, 0, 0, time.UTC)
		}
	case rrule.MONTHLY:
		months := (day.Year()-first.Year())*12 + int(day.Month()) - int(first.Month())
		if months%n != 0 {
			return false
		}
		if months > 0 {
			start = time.Date(day.Year(), day.Month(), 1, 0, 0, 0, 0, time.UTC)
		}
	case rrule.WEEKLY:
		// A later week starts on WKST: the library reads only the rest of
		// the week its start falls in, and BYSETPOS counts the whole week.
		weekStart := first.AddDate(0, 0, -(mondayFirst(first)-options.Wkst.Day()+7)%7)
		weeks := (day.Unix() - weekStart.Unix()) / 86_400 / 7
		if weeks%int64(n) != 0 {
			return false
		}
		if weeks > 0 {
			start = weekStart.AddDate(0, 0, int(weeks)*7)
		}
	case rrule.DAILY:
		elapsed := (day.Unix() - first.Unix()) / 86_400
		if elapsed%int64(n) != 0 {
			return false
		}
		start = day
	}
	if options.Freq >= rrule.WEEKLY {
		if has, read := periodHasDayByYear(options, start, day); read || len(options.Byeaster) != 0 {
			return has
		}
	}
	if len(options.Byeaster) == 0 {
		shift := max(endOfCalendar.Year()-calendarCycle-day.Year(), 0) / calendarCycle * calendarCycle
		start = start.AddDate(shift, 0, 0)
		day = day.AddDate(shift, 0, 0)
	}
	options.Dtstart = start
	options.Until = day
	// Only the aligned period starting at start can contain day; advancing
	// past the end of the calendar stops rrule-go if this period has no match.
	remainingYears := endOfCalendar.Year() - start.Year() + 2
	switch options.Freq {
	case rrule.YEARLY:
		options.Interval = remainingYears
	case rrule.MONTHLY:
		options.Interval = remainingYears * 12
	case rrule.WEEKLY:
		options.Interval = remainingYears * 53
	case rrule.DAILY:
		options.Interval = remainingYears * 366
	}
	recurrence, err := NewRule(options)
	if err != nil {
		return false
	}
	next := recurrence.Iterator()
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

// periodHasDayByYear reports whether the daily or weekly period of a rule
// that runs from start holds day, at about the cost of a day of a yearly
// rule. It reads a yearly rule of the period's year and months, which passes
// the same days: a daily or weekly rule's lists, without BYDAY ordinals,
// filter the days of a year as a yearly rule's do, and a rule that names no
// day passes each one. BYSETPOS then picks among the days of the period that
// pass. The yearly rule runs in the period's actual year, so an
// Easter-relative rule needs no other reading. A week that runs into the
// next year is not read, nor a period before year 1, which the rule library
// does not read, and read is false.
func periodHasDayByYear(options rrule.ROption, start, day time.Time) (has, read bool) {
	end := start.AddDate(0, 0, 1)
	if options.Freq == rrule.WEEKLY {
		end = start.AddDate(0, 0, 7-(mondayFirst(start)-options.Wkst.Day()+7)%7)
	}
	if end.AddDate(0, 0, -1).Year() != start.Year() {
		return false, false
	}
	// Only the months of the period hold its days, so the yearly rule reads
	// no other.
	months := []int{int(start.Month())}
	if last := end.AddDate(0, 0, -1); last.Month() != start.Month() {
		months = append(months, int(last.Month()))
	}
	if len(options.Bymonth) != 0 {
		months = slices.DeleteFunc(months, func(month int) bool { return !slices.Contains(options.Bymonth, month) })
		if len(months) == 0 {
			return false, true
		}
	}
	options.Bymonth = months
	positions := options.Bysetpos
	options.Freq = rrule.YEARLY
	options.Dtstart = start
	options.Interval = endOfCalendar.Year() - start.Year() + 2
	options.Count, options.Until, options.Bysetpos = 0, time.Time{}, nil
	if len(options.Byweekday) != 0 {
		weekdays := make([]rrule.Weekday, len(options.Byweekday))
		for i, w := range options.Byweekday {
			weekdays[i] = w.Nth(0)
		}
		options.Byweekday = weekdays
	} else if len(options.Byweekno) == 0 && len(options.Byyearday) == 0 && len(options.Bymonthday) == 0 && len(options.Byeaster) == 0 {
		// A yearly rule that names no day repeats on the day of its start
		// (RFC 5545 §3.3.10).
		options.Byweekday = []rrule.Weekday{rrule.MO, rrule.TU, rrule.WE, rrule.TH, rrule.FR, rrule.SA, rrule.SU}
	}
	recurrence, err := NewRule(options)
	if err != nil {
		return false, false
	}
	next := recurrence.Iterator()
	var passed []time.Time
	for {
		at, ok := next()
		if !ok || !at.Before(end) {
			break
		}
		passed = append(passed, at)
	}
	if len(positions) == 0 {
		return slices.ContainsFunc(passed, day.Equal), true
	}
	for _, position := range positions {
		i := position - 1
		if position < 0 {
			i = len(passed) + position
		}
		if i >= 0 && i < len(passed) && passed[i].Equal(day) {
			return true, true
		}
	}
	return false, true
}
