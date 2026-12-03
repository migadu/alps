package itip

import (
	"crypto/sha256"
	"path"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/teambition/rrule-go"
)

// Bound the zones and names kept, the bytes retained per name, and the zone
// rules kept with the years worked out of each. A full set starts over, so
// that what one calendar names cannot keep out what others name later.
const (
	maxKeptZones         = 1024
	maxKeptZoneNameBytes = 256
	maxKeptRules         = 256
	maxKeptRuleYears     = 256
	// A zone changes its clocks once or twice a year. A rule with more
	// onsets in a year is worked out afresh for each time read in it.
	maxYearOnsets = 4
)

// keptZones holds the system zones loaded, each under its own name, and the
// names the system does not know. LoadLocation reads and parses a zone's
// file, or looks in every place one could be before it fails, and recurrence
// expansion can ask for the same zone several times per occurrence. Outlook
// names its zones the Windows way ("W. Europe Standard Time"), which no zone
// database knows, and a series from Outlook asked for the name again for
// each. A kept zone, or name not known, is read again after restart.
var keptZones = struct {
	sync.RWMutex
	byName  map[string]*time.Location
	unknown map[string]bool
}{byName: make(map[string]*time.Location), unknown: make(map[string]bool)}

// loadSystemZone and readRuleOnset are time.LoadLocation and lastOnset, as
// variables so that a test can count what reaches them.
var (
	loadSystemZone = time.LoadLocation
	readRuleOnset  = lastOnset
)

// loadLocation asks the system for a TZID's zone once. A zone is kept under
// its own name only: through a zoneinfo directory, Europe//Berlin and
// Europe/./Berlin reach Europe/Berlin too, and are read each time rather than
// take places of their own.
func loadLocation(tzid string) (*time.Location, bool) {
	keptZones.RLock()
	loc := keptZones.byName[tzid]
	unknown := loc == nil && keptZones.unknown[tzid]
	keptZones.RUnlock()
	if loc != nil {
		return loc, true
	}
	if unknown {
		return nil, false
	}
	if len(tzid) > maxKeptZoneNameBytes {
		loc, err := loadSystemZone(tzid)
		return loc, err == nil
	}
	// The location can retain its name. Copy it before loading so a cached
	// zone owns only its name even when the input is part of a larger string.
	name := strings.Clone(tzid)
	loc, err := loadSystemZone(name)
	if err == nil && path.Clean(name) != name {
		return loc, true
	}
	keptZones.Lock()
	defer keptZones.Unlock()
	if err != nil {
		keep(keptZones.unknown, maxKeptZones, name, true)
		return nil, false
	}
	keep(keptZones.byName, maxKeptZones, name, loc)
	return loc, true
}

// keptRules holds the rules of the VTIMEZONE observances read, each with its
// onsets worked out year by year. Without them a series in a zone a calendar
// defines worked out the zone's rules for each time read, again for every
// occurrence. A rule is kept by its own text and start, not by the TZID it
// serves: one name can stand for different definitions in different
// calendars, and each is read from its own.
var keptRules = struct {
	sync.RWMutex
	byRule map[ruleKey]*keptRule
}{byRule: make(map[ruleKey]*keptRule)}

type ruleKey struct {
	rule string
	// The observance's DTSTART, a clock time read as UTC, in seconds.
	start int64
}

// keptRule is a rule as parsed, nil when it does not parse, and its onsets by
// year.
type keptRule struct {
	opt   *rrule.ROption
	years map[int]*ruleYear
}

// ruleYear is a rule's onsets in one year, in order, and its last onset before
// that year, the zero time if none. A dense year, with more onsets than
// maxYearOnsets, lists none.
type ruleYear struct {
	onsets []time.Time
	before time.Time
	dense  bool
}

// zoneRule reads an observance's rule from start, or nil if it is not read,
// and the observance then keeps the onset of its start. So that each period
// of a rule costs a fixed amount to read, a rule is read only with the shape
// of the rules time zones have:
//   - No zone changes its offset twice in a day, so a rule that repeats
//     within a day, or names more than one time of a day, is not read.
//   - A rule that picks more than one BYSETPOS position of its periods is not
//     read: the library looks up every position in every day of a period.
//   - An Easter offset (BYEASTER) is the library's, not iCalendar's, and its
//     dates do not repeat with the calendar, so a rule with one is not read.
//
// A rule with a count is read for its first maxCountedObservanceSteps
// onsets at most.
func zoneRule(rule string, start time.Time) *rrule.ROption {
	opt, err := RecurrenceRule(rule, time.Time{})
	if err != nil || opt.Freq > rrule.DAILY || len(opt.Byhour) > 1 || len(opt.Byminute) > 1 || len(opt.Bysecond) > 1 ||
		len(opt.Bysetpos) > 1 || len(opt.Byeaster) != 0 {
		return nil
	}
	opt.Count = min(opt.Count, maxCountedObservanceSteps)
	opt.Dtstart = start
	return opt
}

// ruleOnset is the last onset at or before through of an observance's rule
// that starts at start, as lastOnset finds it, or the zero time. It is false
// when the rule is not read (see zoneRule). A rule's onsets are worked out
// once for each year read.
func ruleOnset(rule string, start, through time.Time) (time.Time, bool) {
	// A rule longer than a kept name is kept under a digest of its text,
	// which no rule's own text, being printable, can be.
	name := rule
	if len(rule) > maxKeptZoneNameBytes {
		sum := sha256.Sum256([]byte(rule))
		name = "\x00" + string(sum[:])
	}
	key, year := ruleKey{name, start.Unix()}, through.Year()
	keptRules.RLock()
	kept := keptRules.byRule[key]
	var onsets *ruleYear
	if kept != nil {
		onsets = kept.years[year]
	}
	keptRules.RUnlock()
	if kept == nil {
		kept = &keptRule{years: make(map[int]*ruleYear), opt: zoneRule(rule, start)}
		key.rule = strings.Clone(name)
		keptRules.Lock()
		if held := keptRules.byRule[key]; held != nil {
			kept = held
		} else {
			keep(keptRules.byRule, maxKeptRules, key, kept)
		}
		keptRules.Unlock()
	}
	if kept.opt == nil {
		return time.Time{}, false
	}
	if onsets == nil {
		onsets = yearOnsets(*kept.opt, year)
		keptRules.Lock()
		keep(kept.years, maxKeptRuleYears, year, onsets)
		keptRules.Unlock()
	}
	if onsets.dense {
		return readRuleOnset(*kept.opt, through), true
	}
	for _, t := range slices.Backward(onsets.onsets) {
		if !t.After(through) {
			return t, true
		}
	}
	return onsets.before, true
}

// yearOnsets works out a rule's onsets in a year, from the last at or before
// its end back to the last before it.
func yearOnsets(opt rrule.ROption, year int) *ruleYear {
	from := time.Date(year, time.January, 1, 0, 0, 0, 0, time.UTC)
	var onsets []time.Time
	t := readRuleOnset(opt, from.AddDate(1, 0, 0).Add(-time.Nanosecond))
	for !t.IsZero() && !t.Before(from) {
		if len(onsets) == maxYearOnsets {
			return &ruleYear{dense: true}
		}
		onsets = append(onsets, t)
		t = readRuleOnset(opt, t.Add(-time.Nanosecond))
	}
	slices.Reverse(onsets)
	return &ruleYear{onsets: onsets, before: t}
}

// keep puts a value into a map of at most limit entries, emptying it first
// when it is full.
func keep[K comparable, V any](m map[K]V, limit int, key K, value V) {
	if _, held := m[key]; !held && len(m) >= limit {
		clear(m)
	}
	m[key] = value
}

// maxCountedObservanceSteps is how many of its intervals, and at most how
// many of its onsets, a rule with a count is counted for, from its
// observance's start.
const maxCountedObservanceSteps = 1000

// frequentOnset is lastOnset for a rule that changes a zone's clocks daily,
// weekly or monthly, within a fixed amount of work however long ago its
// observance starts. Outlook defines its zones from 1601.
//
// A rule without a count has the same onsets from any of its own periods on,
// so it is read from one near through: from the period one interval back,
// then from one a year back, then from one a 400-year calendar cycle back,
// over which the calendar repeats. An onset further back is not looked for.
// A rule with a count is counted from DTSTART, for its first
// maxCountedObservanceSteps intervals, and a time past them reads its last
// onset within them. A rule that reaches no day, or whose BYSETPOS names no
// time of a day, has no onset.
func frequentOnset(opt rrule.ROption, through time.Time) time.Time {
	end := through
	if !opt.Until.IsZero() && opt.Until.Before(end) {
		end = opt.Until
	}
	if end.Before(opt.Dtstart) || !dayPositionsReachable(opt) || !dateRuleCanMatch(opt) {
		return time.Time{}
	}
	if opt.Count != 0 {
		if last, ok := afterIntervals(opt, opt.Dtstart, maxCountedObservanceSteps); ok && !end.Before(last) {
			end = last.Add(-time.Second)
		}
		return onsetBy(opt, end)
	}
	// An interval too long for the calendar leaves the zero time, and the
	// rule is read from DTSTART.
	back, _ := afterIntervals(opt, end, -1)
	for _, from := range []time.Time{back, end.AddDate(-1, 0, 0), end.AddDate(-calendarCycle, 0, 0)} {
		near, later := periodNear(opt, from)
		if t := onsetBy(near, end); !t.IsZero() || !later {
			return t
		}
	}
	return time.Time{}
}

// dayPositionsReachable reports whether a daily rule's BYSETPOS, if any, names
// one of the times of a day it picks among.
func dayPositionsReachable(opt rrule.ROption) bool {
	if opt.Freq != rrule.DAILY || len(opt.Bysetpos) == 0 {
		return true
	}
	held := max(len(opt.Byhour), 1) * max(len(opt.Byminute), 1) * max(len(opt.Bysecond), 1)
	return slices.ContainsFunc(opt.Bysetpos, func(position int) bool {
		return position != 0 && -held <= position && position <= held
	})
}

// afterIntervals is from moved by k of a daily, weekly or monthly rule's
// intervals. It is false past ten thousand years, further than any date.
func afterIntervals(opt rrule.ROption, from time.Time, k int) (time.Time, bool) {
	const days, months = 10_000 * 366, 10_000 * 12
	n := int64(min(max(opt.Interval, 1), days)) * int64(k)
	if opt.Freq == rrule.MONTHLY {
		if n > months || n < -months {
			return time.Time{}, false
		}
		return from.AddDate(0, int(n), 0), true
	}
	if opt.Freq == rrule.WEEKLY {
		n *= 7
	}
	if n > days || n < -days {
		return time.Time{}, false
	}
	return from.AddDate(0, 0, int(n)), true
}

// periodNear starts a daily, weekly or monthly rule at the latest of its
// periods that begins by at and that its interval reaches from DTSTART: from
// there on it has the same onsets. A weekly period begins on WKST, so that it
// holds its whole week. The weekday or day of the month the rule takes from
// DTSTART when it names no day, and the times of day, are written out first.
// It is false, and the rule is unchanged, when that period does not begin
// after DTSTART.
func periodNear(opt rrule.ROption, at time.Time) (rrule.ROption, bool) {
	first := opt.Dtstart
	n := max(opt.Interval, 1)
	firstDay := time.Date(first.Year(), first.Month(), first.Day(), 0, 0, 0, 0, time.UTC)
	var start time.Time
	switch opt.Freq {
	case rrule.MONTHLY:
		months := (at.Year()-first.Year())*12 + int(at.Month()) - int(first.Month())
		start = time.Date(first.Year(), first.Month()+time.Month(months/n*n), 1, 0, 0, 0, 0, time.UTC)
	case rrule.WEEKLY:
		weekStart := firstDay.AddDate(0, 0, -(mondayFirst(first)-opt.Wkst.Day()+7)%7)
		days := int((at.Unix() - weekStart.Unix()) / 86_400)
		start = weekStart.AddDate(0, 0, days/(7*n)*(7*n))
	case rrule.DAILY:
		days := int((at.Unix() - firstDay.Unix()) / 86_400)
		start = firstDay.AddDate(0, 0, days/n*n)
	default:
		return opt, false
	}
	if !start.After(first) {
		return opt, false
	}
	if len(opt.Byweekno) == 0 && len(opt.Byyearday) == 0 && len(opt.Bymonthday) == 0 &&
		len(opt.Byweekday) == 0 && len(opt.Byeaster) == 0 {
		switch opt.Freq {
		case rrule.MONTHLY:
			opt.Bymonthday = []int{first.Day()}
		case rrule.WEEKLY:
			opt.Byweekday = []rrule.Weekday{[...]rrule.Weekday{rrule.MO, rrule.TU, rrule.WE, rrule.TH, rrule.FR, rrule.SA, rrule.SU}[mondayFirst(first)]}
		}
	}
	if len(opt.Byhour) == 0 {
		opt.Byhour = []int{first.Hour()}
	}
	if len(opt.Byminute) == 0 {
		opt.Byminute = []int{first.Minute()}
	}
	if len(opt.Bysecond) == 0 {
		opt.Bysecond = []int{first.Second()}
	}
	opt.Dtstart = start
	return opt, true
}

// onsetBy is a rule's last onset at or before end, read from its DTSTART. The
// rule is read whole 400-year calendar cycles later, as near the year 9999 as
// end allows, and its onset moved back by as much: the calendar is the same
// there, and reading past end ends within a cycle. Easter dates do not repeat
// every 400 years, so an Easter-relative rule is read in its actual years.
func onsetBy(opt rrule.ROption, end time.Time) time.Time {
	years := 0
	if len(opt.Byeaster) == 0 {
		years = max(endOfCalendar.Year()-end.Year(), 0) / calendarCycle * calendarCycle
	}
	opt.Dtstart = opt.Dtstart.AddDate(years, 0, 0)
	opt.Until = end.AddDate(years, 0, 0)
	r, err := NewRule(opt)
	if err != nil {
		return time.Time{}
	}
	t := r.Before(opt.Until, true)
	if t.IsZero() {
		return t
	}
	return t.AddDate(-years, 0, 0)
}
