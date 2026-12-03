package alpscaldav

import (
	"context"
	"errors"
	"maps"
	"slices"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

// A server can schedule a finite group of changes by its exact identifiers.
// Limit the number of VEVENTs or exclusions one action needs to produce.
const maxExplicitRangeSlots = 512

var errRangeNeedsRuleEnd = errors.New("recurring range requires changing the rule end")

// boundedFollowing enumerates a finite tail by original date. Its start and
// end describe the visible instance, which an existing exception may move.
func boundedFollowing(ctx context.Context, cal *ical.Calendar, master *ical.Component, id *ical.Prop) ([]eventOccurrence, error) {
	cutoff, allDay, err := itip.Time(cal, id)
	if err != nil {
		return nil, err
	}
	if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		// A rule that reaches no date adds nothing to the tail.
		options, err := itip.RecurrenceRule(rule.Value, time.Time{})
		if err != nil && !errors.Is(err, itip.ErrRuleReachesNoDate) {
			return nil, err
		}
		if err == nil && options.Count == 0 && options.Until.IsZero() {
			return nil, errRangeNeedsRuleEnd
		}
	}
	baseStart, baseEnd, _, ok := itemTimes(cal, master)
	if !ok {
		return nil, errOccurrenceUnsupported
	}
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	slots := make(map[string]eventOccurrence)
	add := func(start, end time.Time) {
		if start.Before(cutoff) || len(slots) > maxExplicitRangeSlots {
			return
		}
		key := occurrenceKey(start, allDay, floating)
		slots[key] = eventOccurrence{item: master, key: key, original: start, start: start, end: end}
	}
	if err := recurrenceSlots(ctx, cal, master, baseStart, baseEnd, cutoff, time.Date(9999, 12, 30, 0, 0, 0, 0, time.UTC), add); err != nil {
		return nil, err
	}
	if len(slots) > maxExplicitRangeSlots {
		return nil, errRangeNeedsRuleEnd
	}
	if err := eachExclusion(cal, master, func(when time.Time) { delete(slots, occurrenceKey(when, allDay, floating)) }); err != nil {
		return nil, err
	}
	overrides, err := eventOverrides(cal, allDay, floating)
	if err != nil {
		return nil, err
	}
	for _, override := range overrides {
		if override.thisAndFuture {
			return nil, errOccurrenceUnsupported
		}
		if override.slot.Before(cutoff) {
			continue
		}
		delete(slots, override.key)
		if !override.cancelled {
			slots[override.key] = override.eventOccurrence
		}
	}
	if len(slots) > maxExplicitRangeSlots {
		return nil, errRangeNeedsRuleEnd
	}
	result := slices.Collect(maps.Values(slots))
	slices.SortFunc(result, func(a, b eventOccurrence) int { return a.original.Compare(b.original) })
	return result, nil
}
