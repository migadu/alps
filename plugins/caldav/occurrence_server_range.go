package alpscaldav

import (
	"context"
	"net/http"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/caldav"
)

// Server-scheduled ranges are stored as exact overrides for interoperability.
// The original cutoff identifies the overrides created by one range edit, so
// editing that range again leaves individually authored exceptions alone.
const explicitRangeProperty = "X-ALPS-EDIT-RANGE-START"

func explicitRange(item *ical.Component) string {
	key, _ := item.Props.Text(explicitRangeProperty)
	return key
}

func serverRangeAvailable(ctx context.Context, cal *ical.Calendar, master *ical.Component, visible []eventOccurrence) bool {
	var earliest time.Time
	for _, slot := range visible {
		if slot.item != master && explicitRange(slot.item) == "" {
			continue
		}
		if earliest.IsZero() || slot.original.Before(earliest) {
			earliest = slot.original
		}
	}
	if earliest.IsZero() {
		return false
	}
	id, err := recurrenceProperty(cal, master.Props.Get(ical.PropDateTimeStart), earliest)
	if err != nil {
		return false
	}
	_, err = boundedFollowing(ctx, cal, master, id)
	return err == nil
}

func (p *plugin) editServerMeetingRange(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, acct *schedulingAccount, master *ical.Component, selected eventOccurrence, id *ical.Prop, start, end time.Time, req eventRequest) error {
	group := explicitRange(selected.item)
	if selected.item != master && group == "" {
		return errOccurrenceUnsupported
	}
	slots, err := boundedFollowing(ctx.Request.Context(), co.Data, master, id)
	if err != nil {
		return alps.NewHTTPError(http.StatusConflict, "server scheduling needs a bounded recurrence without range overrides")
	}
	var shift slotShift
	var duration time.Duration
	var resize bool
	if req.edits("time") {
		shift = newSlotShift(co.Data, master.Props.Get(ical.PropDateTimeStart), selected.start, start)
		duration = end.Sub(start)
		resize = duration != selected.end.Sub(selected.start)
	}
	for _, slot := range slots {
		var previous *ical.Component
		if slot.item != master {
			if group == "" || explicitRange(slot.item) != group {
				continue
			}
			previous = slot.item
		}
		id, err := recurrenceProperty(co.Data, master.Props.Get(ical.PropDateTimeStart), slot.original)
		if err != nil {
			return err
		}
		before, err := detachedOccurrenceAt(co.Data, slot, id)
		if err != nil {
			return err
		}
		event := ical.Event{Component: detachedOccurrence(before, id)}
		// Each occurrence keeps its local time and its own length.
		slotStart := shift.apply(slot.start)
		slotEnd := slotStart.Add(slot.end.Sub(slot.start))
		if resize {
			slotEnd = slotStart.Add(duration)
		}
		if err := applyOccurrenceEdit(co.Data, &event, slotStart, slotEnd, req); err != nil {
			return err
		}
		event.Props.SetText(explicitRangeProperty, selected.key)
		organize(acct, calendarWithOccurrence(co.Data, before), calendarWithOccurrence(co.Data, event.Component), nil, false, clock())
		storeDetachedOccurrence(co.Data, previous, event.Component)
	}
	return p.saveOccurrence(ctx, client, co, nil, nil, "", req.Lang)
}
