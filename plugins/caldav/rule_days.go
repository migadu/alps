package alpscaldav

import (
	"slices"
	"time"

	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
)

// dayWalk reads a rule that repeats within a day a day at a time, so that
// each of its dates costs about what the next day of a daily rule costs,
// however rarely its days come round. Its times are wall clock times read as
// UTC.
//
// The rule's dates fall only on the days its day lists (BYMONTH, BYMONTHDAY,
// BYYEARDAY, BYWEEKNO, BYDAY and BYEASTER) let through, the days a daily rule
// with the same lists gives. On such a day the rule gives the times it gives
// without its day lists, so its times are read without them, from the start
// of one of its periods on its own step from DTSTART at or before the day.
// They are read on across the following days while the next day with dates
// is at most a day of the rule's periods ahead, and otherwise read again from
// that day. A day without dates is not read through, but passed over.
type dayWalk struct {
	first time.Time // DTSTART
	// unit is the seconds in one of the rule's periods, step the seconds
	// between the starts of two of them, and daily its periods in a day.
	unit, step, daily int64

	// days gives the days that pass the day lists, at midnight; day is the
	// one whose times are read.
	days rrule.Next
	day  time.Time

	// times is the rule without its day lists or count, read by next from
	// start; at is the last time read.
	times     rrule.ROption
	next      rrule.Next
	start, at time.Time

	// done is the work of the earlier readings of times and of the days
	// passed over, and given the work when the last date was given.
	done, given int64
	// over tells that reading stopped because the next date would have
	// cost more than maxRuleWork.
	over bool
}

// walkByDay starts reading a rule that repeats within a day at the first of
// its days on or after from's, or at DTSTART when that is later.
func walkByDay(options rrule.ROption, from time.Time) (*dayWalk, error) {
	first := options.Dtstart
	if from.Before(first) {
		from = first
	}
	w := &dayWalk{first: first, unit: 1}
	// A rule without UNTIL ends where it ends read from DTSTART, and the
	// minutes and seconds it takes from DTSTART when it names none are
	// written out, so that a later start keeps them.
	if options.Until.IsZero() {
		options.Until = first.Add(time.Duration(1<<63 - 1))
	}
	switch options.Freq {
	case rrule.HOURLY:
		w.unit = 3_600
		if len(options.Byminute) == 0 {
			options.Byminute = []int{first.Minute()}
		}
		if len(options.Bysecond) == 0 {
			options.Bysecond = []int{first.Second()}
		}
	case rrule.MINUTELY:
		w.unit = 60
		if len(options.Bysecond) == 0 {
			options.Bysecond = []int{first.Second()}
		}
	}
	w.step = w.unit * int64(max(options.Interval, 1))
	w.daily = 86_400 / w.unit

	// The days are read at their last second, so that the first is from's
	// own day when it has dates, and the last is UNTIL's.
	days := options
	days.Freq, days.Interval, days.Count, days.Bysetpos = rrule.DAILY, 1, 0, nil
	days.Byhour, days.Byminute, days.Bysecond = []int{23}, []int{59}, []int{59}
	days.Dtstart = from
	days.Until = midnight(days.Until).Add(24*time.Hour - time.Second)
	dayRule, err := itip.NewRule(days)
	if err != nil {
		return nil, err
	}
	lastSeconds := dayRule.Iterator()
	w.days = func() (time.Time, bool) {
		at, ok := lastSeconds()
		return midnight(at), ok
	}
	w.day = midnight(from)

	options.Count = 0
	options.Bymonth, options.Bymonthday, options.Byyearday, options.Byweekno = nil, nil, nil, nil
	options.Byweekday, options.Byeaster = nil, nil
	w.times = options
	return w, nil
}

// asDailyRule rewrites a rule that repeats within a day as the daily rule
// with the same dates, when there is one that names at most 1,440 times a
// day: when the rule has no BYSETPOS, and its
// interval divides a day into whole steps of hours, an hour into whole steps
// of minutes, or a minute into whole steps of seconds. Each of its days then
// has the same times, every combination of the hours, minutes and seconds the
// rule's step from DTSTART reaches and its lists name, and its day lists
// leave out the same days as the daily rule's. The library reads the daily
// rule a day at a time, rather than stepping through every hour, minute or
// second of each day. A daily rule keeps the times of a day in memory, so a
// rule with more of them is stepped through as before. It reports whether it
// rewrote the rule.
func asDailyRule(options *rrule.ROption) bool {
	if options.Freq <= rrule.DAILY || len(options.Bysetpos) != 0 {
		return false
	}
	first, n := options.Dtstart, max(options.Interval, 1)
	// every is a list the rule names, or every value when it names none.
	every := func(list []int, size int) []int {
		if len(list) != 0 {
			return list
		}
		values := make([]int, size)
		for v := range values {
			values[v] = v
		}
		return values
	}
	// stepped is every value of a list that the rule's step from from
	// reaches.
	stepped := func(list []int, size, from int) []int {
		return slices.DeleteFunc(slices.Clone(every(list, size)), func(v int) bool { return (v-from)%n != 0 })
	}
	// An hourly rule takes the minute and second of DTSTART when it names
	// none, and a minutely rule the second.
	minutes, seconds := options.Byminute, options.Bysecond
	if len(minutes) == 0 && options.Freq == rrule.HOURLY {
		minutes = []int{first.Minute()}
	}
	if len(seconds) == 0 && options.Freq != rrule.SECONDLY {
		seconds = []int{first.Second()}
	}
	var hours []int
	switch {
	case options.Freq == rrule.HOURLY && 24%n == 0:
		hours = stepped(options.Byhour, 24, first.Hour())
	case options.Freq == rrule.MINUTELY && 60%n == 0:
		hours, minutes = every(options.Byhour, 24), stepped(minutes, 60, first.Minute())
	case options.Freq == rrule.SECONDLY && 60%n == 0:
		hours, minutes, seconds = every(options.Byhour, 24), every(minutes, 60), stepped(seconds, 60, first.Second())
	default:
		return false
	}
	if times := len(hours) * len(minutes) * len(seconds); times == 0 || times > 1_440 {
		return false
	}
	options.Freq, options.Interval = rrule.DAILY, 1
	options.Byhour, options.Byminute, options.Bysecond = hours, minutes, seconds
	return true
}

// midnight is the start of the day of t, a time in UTC.
func midnight(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

// work is what reading the rule has cost so far, as ruleWork counts it: each
// day passed over counts as one, and each of the rule's periods read as one.
func (w *dayWalk) work() int64 {
	return w.done + ruleWork(&w.times, w.start, w.at)
}

// nextDate gives the rule's next date. It gives false when there is none, or
// when finding it would cost more than maxRuleWork, which over then tells;
// every date before day has been given then.
func (w *dayWalk) nextDate() (time.Time, bool) {
	for {
		if w.next == nil {
			day, ok := w.days()
			if !ok || !w.readFrom(day, w.day) {
				return time.Time{}, false
			}
			continue
		}
		at, ok := w.next()
		if !ok {
			return time.Time{}, false
		}
		w.at = at
		day := midnight(at)
		if day.After(w.day) {
			// The day whose times were read is over: the next day with
			// dates is this one or a later one. One more than a day of the
			// rule's periods ahead is read from afresh.
			for w.day.Before(day) {
				if w.day, ok = w.days(); !ok {
					return time.Time{}, false
				}
			}
			if w.day.After(day) && (w.day.Unix()-at.Unix())/w.step > w.daily {
				if !w.readFrom(w.day, day) {
					return time.Time{}, false
				}
				continue
			}
		}
		if day.Equal(w.day) {
			w.given = w.work()
			return at, true
		}
		// A time on a day without dates.
		if w.work()-w.given > maxRuleWork {
			w.over = true
			return time.Time{}, false
		}
	}
}

// readFrom reads the rule's times for day, a day with dates, from the start
// of the last of its periods at or before the day's, or from DTSTART. The
// days from passed to it are passed over. It gives false when finding the
// next date would cost more than maxRuleWork.
func (w *dayWalk) readFrom(day, passed time.Time) bool {
	w.done += ruleWork(&w.times, w.start, w.at) + (day.Unix()-passed.Unix())/86_400
	start := w.first
	if steps := (day.Unix() - w.first.Unix()) / w.step; steps > 0 {
		start = time.Unix(w.first.Unix()+steps*w.step, 0).UTC().Truncate(time.Duration(w.unit) * time.Second)
	}
	w.day, w.start, w.at = day, start, start
	if w.work()-w.given > maxRuleWork {
		w.over = true
		return false
	}
	options := w.times
	options.Dtstart = start
	rule, err := itip.NewRule(options)
	if err != nil {
		return false
	}
	w.next = rule.Iterator()
	return true
}
