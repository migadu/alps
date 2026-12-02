package alpscaldav

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

var lastRecurrenceDate = time.Date(9999, 12, 31, 23, 59, 59, 0, time.UTC)

func (p *plugin) cancelMeetingFollowing(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, master *ical.Component, id *ical.Prop, acct *schedulingAccount, notify bool, lang string) error {
	cal := co.Data
	cutoff, allDay, err := itip.Time(cal, id)
	if err != nil {
		return errOccurrenceUnsupported
	}
	request := ctx.Request.Context()
	nativeRange := hasNativeRange(cal)
	shorten := nativeRange
	var slots []eventOccurrence
	if !nativeRange {
		slots, err = boundedFollowing(request, cal, master, id)
		shorten = errors.Is(err, errRangeNeedsRuleEnd)
		if err != nil && !shorten {
			return err
		}
	}
	overrides, err := eventOverrides(cal, allDay, floatingTime(master.Props.Get(ical.PropDateTimeStart)))
	if err != nil {
		return errOccurrenceUnsupported
	}
	revision := itip.Sequence(master)
	removed := make(map[*ical.Component]bool)
	for _, override := range overrides {
		revision = max(revision, itip.Sequence(override.item))
		if !override.original.Before(cutoff) {
			removed[override.item] = true
		}
	}
	var letters []letter
	now := clock()
	if !acct.server && notify && (nativeRange || !ended(cal, now)) {
		var rangeStarts []eventOccurrence
		if shorten {
			if nativeRange {
				ranges, err := firstLiveRangeSlots(request, cal, master, cutoff, now)
				if err != nil {
					return err
				}
				for _, slot := range ranges {
					rangeStarts = append(rangeStarts, slot)
				}
				slices.SortFunc(rangeStarts, func(a, b eventOccurrence) int { return a.original.Compare(b.original) })
			} else {
				start, end, _, _ := itemTimes(cal, master)
				rangeStarts = []eventOccurrence{{item: master, original: cutoff, start: cutoff, end: cutoff.Add(end.Sub(start))}}
			}
			for _, override := range overrides {
				if !override.thisAndFuture && !override.cancelled && !override.original.Before(cutoff) {
					slots = append(slots, override.eventOccurrence)
				}
			}
		}
		letters, err = occurrenceRangeLetters(cal, master, rangeStarts, slots, revision+1, acct, now)
		if err != nil {
			return err
		}
	}
	if shorten {
		if err := shortenMeetingRule(request, cal, master, cutoff, allDay); err != nil {
			return err
		}
		// Changing the repeat limit is a new master revision in a CalDAV
		// update. The auto-scheduling server uses it for the attendee copy.
		itip.SetSequence(master, revision+1)
		master.Props.SetDateTime(ical.PropDateTimeStamp, now.UTC())
	} else {
		for _, override := range overrides {
			if override.cancelled && removed[override.item] {
				slots = append(slots, override.eventOccurrence)
			}
		}
		if err := excludeMeetingSlots(cal, master, slots, allDay); err != nil {
			return err
		}
	}
	cal.Children = slices.DeleteFunc(cal.Children, func(item *ical.Component) bool { return removed[item] })
	return p.saveOccurrence(ctx, client, co, acct, letters, itip.Organizer(master).Address, lang)
}

func excludeMeetingSlots(cal *ical.Calendar, master *ical.Component, slots []eventOccurrence, allDay bool) error {
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	excluded := make(map[string]bool)
	if err := eachExclusion(cal, master, func(when time.Time) { excluded[occurrenceKey(when, allDay, floating)] = true }); err != nil {
		return errOccurrenceUnsupported
	}
	for _, slot := range slots {
		if excluded[slot.key] {
			continue
		}
		id, err := recurrenceProperty(cal, master.Props.Get(ical.PropDateTimeStart), slot.original)
		if err != nil {
			return err
		}
		id.Name = ical.PropExceptionDates
		master.Props.Add(id)
	}
	return nil
}

// shortenMeetingRule removes the tail from the master. A conditional PUT
// allows the scheduling server to deliver this revision.
func shortenMeetingRule(ctx context.Context, cal *ical.Calendar, master *ical.Component, cutoff time.Time, allDay bool) error {
	start, end, _, ok := itemTimes(cal, master)
	if !ok {
		return errOccurrenceUnsupported
	}
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	if !start.Before(cutoff) {
		master.Props.Del(ical.PropRecurrenceRule)
		if err := excludeMeetingSlots(cal, master, []eventOccurrence{{key: occurrenceKey(start, allDay, floating), original: start}}, allDay); err != nil {
			return err
		}
	} else if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		parts := strings.Split(rule.Value, ";")
		count := len(parts)
		parts = slices.DeleteFunc(parts, func(part string) bool {
			key, _, _ := strings.Cut(strings.ToUpper(part), "=")
			return key == "COUNT" || key == "UNTIL"
		})
		trimRule := len(parts) == count
		if !trimRule {
			// A later RDATE or detached occurrence may come after the
			// original rule already ended. Keep that earlier limit.
			err := expandRule(ctx, cal, master, rule.Value, cutoff, lastRecurrenceDate, func(time.Time) bool {
				trimRule = true
				return false
			})
			if err != nil {
				return err
			}
		}
		if trimRule {
			until := cutoff.UTC().Add(-time.Second).Format("20060102T150405Z")
			if allDay {
				until = cutoff.AddDate(0, 0, -1).Format("20060102")
			} else if floating {
				until = cutoff.Add(-time.Second).Format(eventWallTime)
			}
			rule.Value = strings.Join(append(parts, "UNTIL="+until), ";")
		}
	}
	var dates []ical.Prop
	for _, property := range master.Props[ical.PropRecurrenceDates] {
		var kept []string
		for _, raw := range strings.Split(property.Value, ",") {
			when, _, err := dateOccurrence(cal, &property, strings.TrimSpace(raw), end.Sub(start), allDay)
			if err != nil {
				return errOccurrenceUnsupported
			}
			if when.Before(cutoff) {
				kept = append(kept, raw)
			}
		}
		if len(kept) != 0 {
			property.Value = strings.Join(kept, ",")
			dates = append(dates, property)
		}
	}
	if len(dates) == 0 {
		master.Props.Del(ical.PropRecurrenceDates)
	} else {
		master.Props[ical.PropRecurrenceDates] = dates
	}
	return nil
}

func occurrenceRangeLetters(cal *ical.Calendar, master *ical.Component, ranges, slots []eventOccurrence, revision int, acct *schedulingAccount, now time.Time) ([]letter, error) {
	var sequence []letter
	byRecipient := make(map[string]int)
	rangeStarts := make(map[string]time.Time)
	add := func(slot eventOccurrence, following bool) error {
		original, err := recurrenceProperty(cal, master.Props.Get(ical.PropDateTimeStart), slot.original)
		if err != nil {
			return err
		}
		item, err := detachedOccurrenceAt(cal, slot, original)
		if err != nil {
			return err
		}
		filterOccurrenceGuests(item, acct)
		seen := make(map[string]bool)
		for _, guest := range itip.Attendees(item) {
			first, covered := rangeStarts[guest.Address]
			if (covered && !slot.original.Before(first)) || seen[guest.Address] {
				continue
			}
			seen[guest.Address] = true
			index, exists := byRecipient[guest.Address]
			only := itip.CloneComponent(item)
			only.Props[ical.PropAttendee] = []ical.Prop{*itip.Attendee(only, guest.Address)}
			itip.SetSequence(only, revision)
			only.Props.SetText(ical.PropStatus, "CANCELLED")
			// A guest can attend a detached slot before their first
			// ordinary slot in the tail. Start their range there too.
			if following || covered {
				only.Props.Get(ical.PropRecurrenceID).Params.Set(ical.ParamRange, thisAndFuture)
				rangeStarts[guest.Address] = slot.original
			}
			if !exists {
				index = len(sequence)
				byRecipient[guest.Address] = index
				sequence = append(sequence, letter{to: []itip.Party{guest}, cal: calendarWithOccurrence(cal, only)})
			} else if covered {
				sequence[index].cal = calendarWithOccurrence(cal, only)
			} else {
				sequence[index].cal.Children = append(sequence[index].cal.Children, only)
			}
			if err := includeOccurrenceTimezones(sequence[index].cal, only); err != nil {
				return err
			}
		}
		return nil
	}
	for _, slot := range ranges {
		if err := add(slot, true); err != nil {
			return nil, err
		}
	}
	for _, slot := range slots {
		if !slot.end.After(now) {
			continue
		}
		if err := add(slot, false); err != nil {
			return nil, err
		}
	}
	for index := range sequence {
		sequence[index].cal = itip.Message(sequence[index].cal, itip.MethodCancel, now)
	}
	return sequence, nil
}
