package alpscaldav

import (
	"context"
	"reflect"
	"slices"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
)

type receivedOccurrence struct {
	selected *ical.Component
	id       *ical.Prop
}

func (scope *receivedOccurrence) replacesSingleWithRange() bool {
	return scope != nil && scope.selected != nil && scope.id.Params.Get(ical.ParamRange) == thisAndFuture &&
		scope.selected.Props.Get(ical.PropRecurrenceID).Params.Get(ical.ParamRange) == ""
}

// matchOccurrenceRequest resolves the slot in the attendee's copy. It lets
// the ordinary invitation policy compare revisions and verify the organizer
// against the selected occurrence, including one synthesized from the master.
func (inv *invitation) matchOccurrenceRequest(ctx context.Context) bool {
	incoming := inv.item.Props.Get(ical.PropRecurrenceID)
	scope := strings.ToUpper(incoming.Params.Get(ical.ParamRange))
	if (scope != "" && scope != thisAndFuture) || len(itip.Items(inv.msg.cal)) != 1 ||
		inv.item.Props.Get(ical.PropRecurrenceRule) != nil ||
		len(inv.item.Props[ical.PropRecurrenceDates]) != 0 || len(inv.item.Props[ical.PropExceptionDates]) != 0 {
		return false
	}
	slot, date, err := itip.Time(inv.msg.cal, incoming)
	if err != nil {
		return false
	}
	if tzid := incoming.Params.Get(ical.ParamTimezoneID); tzid != "" {
		if _, ok := itip.ZonedTime(inv.msg.cal, slot, tzid); !ok {
			return false
		}
	}
	cal := inv.copy.Data
	// A previously filed standalone invitation can keep using the existing
	// update path if both messages name the same single slot.
	if existing := inv.copyItem.Props.Get(ical.PropRecurrenceID); existing != nil {
		if scope != "" || existing.Params.Get(ical.ParamRange) != "" || len(itip.Items(cal)) != 1 {
			return false
		}
		if eventIsAllDay(&ical.Event{Component: inv.copyItem}) {
			// An all-day occurrence is a day, whichever form names it: the
			// copy can hold the form the organizer's app first wrote, a time
			// at its midnight, and the update another. Its DTSTART says it is
			// all-day, as it does for itip.Update and itip.ApplyCancel.
			day, err := itip.OccurrenceDay(cal, existing, inv.copyItem)
			if err != nil {
				return false
			}
			// The copy holds only this occurrence, so its day is the one the
			// series is known to have.
			occurrence := ical.NewComponent(ical.CompEvent)
			occurrence.Props.SetDate(ical.PropDateTimeStart, day)
			named, err := itip.OccurrenceDay(inv.msg.cal, incoming, occurrence)
			return err == nil && named.Equal(day)
		}
		at, allDay, err := itip.Time(cal, existing)
		return err == nil && date == allDay && (allDay || floatingTime(incoming) == floatingTime(existing)) && at.Equal(slot)
	}

	master := occurrenceSeries(cal)
	if master == nil || !davsave.Strong(inv.copy.ETag) {
		return false
	}
	event := ical.Event{Component: master}
	updated := ical.Event{Component: inv.item}
	allDay := eventIsAllDay(&event)
	if allDay && !date {
		day, err := itip.OccurrenceDay(inv.msg.cal, incoming, master)
		if err != nil {
			return false
		}
		slot, date = day, true
	}
	if date != allDay || date != eventIsAllDay(&updated) ||
		(!allDay && floatingTime(incoming) != floatingTime(master.Props.Get(ical.PropDateTimeStart))) {
		return false
	}
	_, selected, id, err := findOccurrence(ctx, cal, master, occurrenceKey(slot, date, floatingTime(incoming)))
	if err != nil {
		return false
	}
	var previous *ical.Component
	if override := selected.override; override != nil {
		// The earlier range must survive a message about just its first
		// occurrence. A single component cannot store both at the same ID.
		if scope == "" && override.Params.Get(ical.ParamRange) != "" {
			return false
		}
		previous = selected.item
	}
	if scope != "" {
		id.Params.Set(ical.ParamRange, thisAndFuture)
		if selected.override != nil && selected.override.Params.Get(ical.ParamRange) == "" {
			// A change from this day on answers for every day it covers, its
			// first included. It replaces the day's own override, since one
			// RECURRENCE-ID names one component, and starts from what governed
			// the later days, the series or an earlier range, not from the
			// answer and reminders given for this one day.
			if selected, err = governingOccurrence(cal, master, selected); err != nil {
				return false
			}
		}
	}
	current, err := detachedOccurrenceAt(cal, selected, id)
	if err != nil {
		return false
	}
	oldOrganizer, newOrganizer := itip.Organizer(current), itip.Organizer(inv.item)
	if oldOrganizer == nil || newOrganizer == nil || oldOrganizer.Address != newOrganizer.Address {
		return false
	}
	inv.copyItem = current
	inv.occurrence = &receivedOccurrence{selected: previous, id: id}
	return true
}

// governingOccurrence is the occurrence the series, or a range of it,
// generates at the original slot of a detached occurrence.
func governingOccurrence(cal *ical.Calendar, master *ical.Component, detached eventOccurrence) (eventOccurrence, error) {
	start, end, _, ok := itemTimes(cal, master)
	if !ok {
		return eventOccurrence{}, errOccurrenceUnsupported
	}
	event := ical.Event{Component: master}
	overrides, err := eventOverrides(cal, eventIsAllDay(&event), floatingTime(master.Props.Get(ical.PropDateTimeStart)))
	if err != nil {
		return eventOccurrence{}, err
	}
	var ranges []eventOverride
	for _, override := range overrides {
		if override.thisAndFuture {
			ranges = append(ranges, override)
		}
	}
	occurrence := occurrenceInRange(master, detached.key, detached.original, detached.original.Add(end.Sub(start)), ranges)
	if occurrence.item == nil {
		return eventOccurrence{}, errGone
	}
	return occurrence, nil
}

// updatedOccurrenceCopy merges or answers the invitation in its original
// slot. The scoped calendar shares that one item with the full copy for a
// response, so the answer and scheduling message stay on the same occurrence.
func (inv *invitation) updatedOccurrenceCopy() (*ical.Calendar, *ical.Calendar, error) {
	whole := itip.Clone(inv.copy.Data)
	scope := inv.occurrence
	var item *ical.Component
	if inv.state == invUpdate {
		before := calendarWithOccurrence(inv.copy.Data, inv.copyItem)
		item = itip.Master(itip.Update(before, inv.msg.cal, inv.me))
		item.Props.Set(scope.id)
		if err := mergeOccurrenceTimezones(whole, inv.msg.cal, item); err != nil {
			return nil, nil, err
		}
	} else {
		item = itip.CloneComponent(inv.copyItem)
	}
	var previous *ical.Component
	if scope.selected != nil {
		previous = whole.Children[slices.Index(inv.copy.Data.Children, scope.selected)]
	}
	storeDetachedOccurrence(whole, previous, item)
	return whole, calendarWithOccurrence(whole, item), nil
}

func mergeOccurrenceTimezones(stored, received *ical.Calendar, item *ical.Component) error {
	for _, name := range occurrenceTimeProperties {
		prop := item.Props.Get(name)
		if prop == nil {
			continue
		}
		tzid := prop.Params.Get(ical.ParamTimezoneID)
		if tzid == "" {
			continue
		}
		old, incoming := occurrenceTimezone(stored, tzid), occurrenceTimezone(received, tzid)
		if incoming != nil && old == nil {
			stored.Children = append(stored.Children, itip.CloneComponent(incoming))
		}
		// Keep the definition already shared by the stored series. A
		// custom definition from the message must agree with it.
		if old != nil && incoming != nil {
			if _, err := time.LoadLocation(tzid); err != nil && !reflect.DeepEqual(old, incoming) {
				return errOccurrenceUnsupported
			}
		}
	}
	return includeOccurrenceTimezones(stored, item)
}
