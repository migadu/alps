package alpscaldav

import (
	"context"
	"reflect"
	"slices"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
)

type receivedOccurrence struct {
	selected *ical.Component
	id       *ical.Prop
}

// matchOccurrenceRequest resolves the slot in the attendee's copy. It lets
// the ordinary invitation policy compare revisions and verify the organizer
// against the selected occurrence, including one synthesized from the master.
func (inv *invitation) matchOccurrenceRequest(ctx context.Context) bool {
	incoming := inv.item.Props.Get(ical.PropRecurrenceID)
	if incoming.Params.Get(ical.ParamRange) != "" || len(itip.Items(inv.msg.cal)) != 1 ||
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
		at, allDay, err := itip.Time(cal, existing)
		return len(itip.Items(cal)) == 1 && err == nil && date == allDay && floatingTime(incoming) == floatingTime(existing) && at.Equal(slot)
	}

	master := occurrenceSeries(cal)
	if master == nil || !davsave.Strong(inv.copy.ETag) {
		return false
	}
	event := ical.Event{Component: master}
	updated := ical.Event{Component: inv.item}
	if date != eventIsAllDay(&event) || date != eventIsAllDay(&updated) || floatingTime(incoming) != floatingTime(master.Props.Get(ical.PropDateTimeStart)) {
		return false
	}
	_, selected, id, err := findOccurrence(ctx, cal, master, occurrenceKey(slot, date, floatingTime(incoming)))
	if err != nil {
		return false
	}
	current, err := detachedOccurrenceAt(cal, master, selected, id)
	if err != nil {
		return false
	}
	oldOrganizer, newOrganizer := itip.Organizer(current), itip.Organizer(inv.item)
	if oldOrganizer == nil || newOrganizer == nil || oldOrganizer.Address != newOrganizer.Address {
		return false
	}
	inv.copyItem = current
	inv.occurrence = &receivedOccurrence{selected: selected.item, id: id}
	return true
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
	selected := whole.Children[slices.Index(inv.copy.Data.Children, scope.selected)]
	storeDetachedOccurrence(whole, selected, itip.Master(whole), item)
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
