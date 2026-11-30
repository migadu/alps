package alpscaldav

import (
	"errors"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

func (p *plugin) cancelMeetingFollowing(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, master *ical.Component, id *ical.Prop, acct *schedulingAccount, notify bool, lang string) error {
	cal := co.Data
	cutoff, allDay, err := itip.Time(cal, id)
	if err != nil {
		return errOccurrenceUnsupported
	}
	slots, err := boundedFollowing(ctx.Request.Context(), cal, master, id)
	shorten := errors.Is(err, errRangeNeedsRuleEnd)
	if err != nil && !shorten {
		return err
	}
	overrides, err := eventOverrides(cal, allDay)
	if err != nil {
		return errOccurrenceUnsupported
	}
	revision := itip.Sequence(master)
	removed := make(map[*ical.Component]bool)
	for _, override := range overrides {
		if !override.original.Before(cutoff) {
			removed[override.item] = true
			revision = max(revision, itip.Sequence(override.item))
		}
	}
	var letters []letter
	now := clock()
	if !acct.server && notify {
		letters, err = occurrenceRangeLetters(cal, master, cutoff, id, slots, overrides, shorten, revision+1, acct, now)
		if err != nil {
			return err
		}
	}
	if shorten {
		if err := shortenMeetingRule(cal, master, cutoff, allDay); err != nil {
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

// shortenMeetingRule represents an open or large tail on the master. A
// conditional PUT allows the scheduling server to deliver this revision.
func shortenMeetingRule(cal *ical.Calendar, master *ical.Component, cutoff time.Time, allDay bool) error {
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
		parts := slices.DeleteFunc(strings.Split(rule.Value, ";"), func(part string) bool {
			key, _, _ := strings.Cut(strings.ToUpper(part), "=")
			return key == "COUNT" || key == "UNTIL"
		})
		until := cutoff.UTC().Add(-time.Second).Format("20060102T150405Z")
		if allDay {
			until = cutoff.AddDate(0, 0, -1).Format("20060102")
		} else if floating {
			until = cutoff.Add(-time.Second).Format(eventWallTime)
		}
		rule.Value = strings.Join(append(parts, "UNTIL="+until), ";")
	}
	var dates []ical.Prop
	for _, property := range master.Props[ical.PropRecurrenceDates] {
		var kept []string
		for _, raw := range strings.Split(property.Value, ",") {
			when, _, err := dateOccurrence(cal, &property, strings.TrimSpace(raw), end.Sub(start))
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

func occurrenceRangeLetters(cal *ical.Calendar, master *ical.Component, cutoff time.Time, id *ical.Prop, slots []eventOccurrence, overrides []eventOverride, shorten bool, revision int, acct *schedulingAccount, now time.Time) ([]letter, error) {
	if ended(cal, now) {
		return nil, nil
	}
	var sequence []letter
	byRecipient := make(map[string]int)
	add := func(item *ical.Component, skip map[string]bool) error {
		filterOccurrenceGuests(item, acct)
		seen := make(map[string]bool)
		for _, guest := range itip.Attendees(item) {
			if skip[guest.Address] || seen[guest.Address] {
				continue
			}
			seen[guest.Address] = true
			index, exists := byRecipient[guest.Address]
			only := itip.CloneComponent(item)
			only.Props[ical.PropAttendee] = []ical.Prop{*itip.Attendee(only, guest.Address)}
			itip.SetSequence(only, revision)
			only.Props.SetText(ical.PropStatus, "CANCELLED")
			if !exists {
				index = len(sequence)
				byRecipient[guest.Address] = index
				sequence = append(sequence, letter{to: []itip.Party{guest}, cal: calendarWithOccurrence(cal, only)})
			} else {
				sequence[index].cal.Children = append(sequence[index].cal.Children, only)
			}
			if err := includeOccurrenceTimezones(sequence[index].cal, only); err != nil {
				return err
			}
		}
		return nil
	}
	var skip map[string]bool
	if shorten {
		start, end, _, _ := itemTimes(cal, master)
		atCutoff := eventOccurrence{item: master, start: cutoff, end: cutoff.Add(end.Sub(start))}
		rangeID := *id
		rangeID.Params = maps.Clone(id.Params)
		rangeID.Params.Set(ical.ParamRange, "THISANDFUTURE")
		item, err := detachedOccurrenceAt(cal, master, atCutoff, &rangeID)
		if err != nil {
			return nil, err
		}
		if err := add(item, nil); err != nil {
			return nil, err
		}
		skip = make(map[string]bool, len(byRecipient))
		for address := range byRecipient {
			skip[address] = true
		}
		for _, override := range overrides {
			if !override.cancelled && !override.original.Before(cutoff) {
				slots = append(slots, override.eventOccurrence)
			}
		}
	}
	for _, slot := range slots {
		if !slot.end.After(now) {
			continue
		}
		original, err := recurrenceProperty(cal, master.Props.Get(ical.PropDateTimeStart), slot.original)
		if err != nil {
			return nil, err
		}
		item, err := detachedOccurrenceAt(cal, master, slot, original)
		if err != nil {
			return nil, err
		}
		if err := add(item, skip); err != nil {
			return nil, err
		}
	}
	for index := range sequence {
		sequence[index].cal = itip.Message(sequence[index].cal, itip.MethodCancel, now)
	}
	return sequence, nil
}
