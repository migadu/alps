package alpscaldav

import (
	"context"
	"fmt"
	"maps"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
)

func matchingOccurrence(ctx context.Context, cal *ical.Calendar, master *ical.Component, at time.Time, text string) (eventOccurrence, error) {
	baseStart, baseEnd, _, ok := itemTimes(cal, master)
	if !ok {
		return eventOccurrence{}, fmt.Errorf("invalid event times")
	}
	allDay := eventIsAllDay(&ical.Event{Component: master})
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	overrides, err := eventOverrides(cal, allDay, floating)
	if err != nil {
		return eventOccurrence{}, err
	}

	// Match each component once. A detached occurrence can match even when
	// the master's title, description and location are unrelated.
	matches := make(map[*ical.Component]bool, len(overrides)+1)
	match := func(item *ical.Component) bool {
		if allowed, ok := matches[item]; ok {
			return allowed
		}
		allowed := componentMatches(item, text)
		matches[item] = allowed
		return allowed
	}
	var next, previous eventOccurrence
	consider := func(occ eventOccurrence) {
		if occ.item == nil || !match(occ.item) {
			return
		}
		if occ.start.Before(at) {
			if previous.item == nil || occ.start.After(previous.start) ||
				occ.start.Equal(previous.start) && occ.key < previous.key {
				previous = occ
			}
		} else if next.item == nil || occ.start.Before(next.start) ||
			occ.start.Equal(next.start) && occ.key < next.key {
			next = occ
		}
	}

	var ranges []eventOverride
	var earliestShift, latestShift time.Duration
	blocked := make(map[string]bool, len(overrides))
	excluded := make(map[string]bool)
	if master.Props.Get(ical.PropRecurrenceID) == nil {
		if err := eachExclusion(cal, master, func(when time.Time) { excluded[occurrenceKey(when, allDay, floating)] = true }); err != nil {
			return eventOccurrence{}, err
		}
	}
	ruleMatches := match(master)
	for _, override := range overrides {
		blocked[override.key] = true
		// As in a listing, an excluded first day of a range stays excluded.
		if !override.cancelled && !(override.thisAndFuture && excluded[override.key]) {
			consider(override.eventOccurrence)
		}
		if override.thisAndFuture {
			ranges = append(ranges, override)
			if !override.cancelled {
				earliestShift = min(earliestShift, override.shift.exact-shiftLeeway)
				latestShift = max(latestShift, override.shift.exact+shiftLeeway)
				ruleMatches = ruleMatches || match(override.item)
			}
		}
	}

	if master.Props.Get(ical.PropRecurrenceID) == nil && ruleMatches {
		maps.Copy(blocked, excluded)
		add := func(start, end time.Time) {
			key := occurrenceKey(start, allDay, floating)
			if !blocked[key] {
				consider(occurrenceInRange(master, key, start, end, ranges))
			}
		}
		length := baseEnd.Sub(baseStart)
		if err := explicitOccurrenceDates(cal, master, length, add); err != nil {
			return eventOccurrence{}, err
		}
		add(baseStart, baseEnd)
		if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
			limit := time.Date(9999, 12, 31, 23, 59, 59, 0, time.UTC)
			if len(ranges) > 0 {
				tail := ranges[len(ranges)-1]
				if tail.cancelled || !match(tail.item) {
					limit = tail.slot
				}
			}
			visit := func(slot time.Time) bool {
				// All detached occurrences and explicit dates were examined
				// first. A later rule slot only matters if a range could
				// move it to the current best start or earlier.
				if !slot.Before(limit) || (next.item != nil && slot.Add(earliestShift).After(next.start)) {
					return false
				}
				add(slot, slot.Add(length))
				return true
			}
			if options, err := itip.RecurrenceRule(rule.Value, time.Time{}); err != nil || options.Count != 0 || options.Freq > rrule.DAILY {
				// A COUNT counts from DTSTART, and a rule that repeats within
				// a day is read from there within the step limit, as in a
				// listing.
				if err := expandRule(ctx, cal, master, rule.Value, baseStart, limit, visit); err != nil {
					return eventOccurrence{}, err
				}
			} else if reaches, err := reachesSlot(ctx, cal, master, rule.Value, baseStart, limit); err != nil {
				return eventOccurrence{}, err
			} else if reaches {
				// Any other rule is read from near the slots it is asked for,
				// as in a listing, so a series that started long ago is
				// searched as a recent one is. A slot before at-latestShift
				// cannot be moved to at or later. When nothing matches from
				// there on, the search steps back in growing spans, up to the
				// series' start, until no earlier slot can come after the
				// last match before at. Each of these readings can run on to
				// the year 9999 when the rule reaches no slot after it, so a
				// rule that reaches none at all is not read this way.
				from := at.Add(-latestShift)
				if from.Before(baseStart) {
					from = baseStart
				}
				if err := expandRule(ctx, cal, master, rule.Value, from, limit, visit); err != nil {
					return eventOccurrence{}, err
				}
				for hi, years := from, 1; next.item == nil && hi.After(baseStart) &&
					(previous.item == nil || hi.Add(latestShift).After(previous.start)); years = min(2*years, 64) {
					lo := hi.AddDate(-years, 0, 0)
					if lo.Before(baseStart) {
						lo = baseStart
					}
					if err := expandRule(ctx, cal, master, rule.Value, lo, hi, visit); err != nil {
						return eventOccurrence{}, err
					}
					hi = lo
				}
			}
		}
	}
	if next.item != nil {
		return next, nil
	}
	return previous, nil
}

// reachesSlot reports whether a rule has a slot from from on, before until.
// It reads the rule from from to its first slot, or, for a rule that
// reaches none, once up to the year 9999, where the rule library stops
// looking for one.
func reachesSlot(ctx context.Context, cal *ical.Calendar, master *ical.Component, rule string, from, until time.Time) (bool, error) {
	reaches := false
	err := expandRule(ctx, cal, master, rule, from, until, func(time.Time) bool {
		reaches = true
		return false
	})
	return reaches, err
}

func componentMatches(item *ical.Component, lower string) bool {
	if lower == "" {
		return true
	}
	for _, name := range []string{ical.PropSummary, ical.PropDescription, ical.PropLocation} {
		value, _ := item.Props.Text(name)
		if strings.Contains(strings.ToLower(value), lower) {
			return true
		}
	}
	return false
}
