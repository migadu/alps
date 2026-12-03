package itip

import (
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

// zoneRule reads an observance's rule from start, or nil if it is not read.
// No zone changes its offset within a day, so a rule that repeats that often
// is not read, and the observance keeps the onset of its start.
func zoneRule(rule string, start time.Time) *rrule.ROption {
	opt, err := RecurrenceRule(rule, time.Time{})
	if err != nil || opt.Freq > rrule.DAILY {
		return nil
	}
	opt.Dtstart = start
	return opt
}

// ruleOnset is the last onset at or before through of an observance's rule
// that starts at start, as lastOnset finds it, or the zero time. It is false
// when the rule is not read (see zoneRule). A rule's onsets are worked out
// once for each year read.
func ruleOnset(rule string, start, through time.Time) (time.Time, bool) {
	if len(rule) > maxKeptZoneNameBytes {
		opt := zoneRule(rule, start)
		if opt == nil {
			return time.Time{}, false
		}
		return readRuleOnset(*opt, through), true
	}
	key, year := ruleKey{rule, start.Unix()}, through.Year()
	keptRules.RLock()
	kept := keptRules.byRule[key]
	var onsets *ruleYear
	if kept != nil {
		onsets = kept.years[year]
	}
	keptRules.RUnlock()
	if kept == nil {
		kept = &keptRule{years: make(map[int]*ruleYear), opt: zoneRule(rule, start)}
		key.rule = strings.Clone(rule)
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
