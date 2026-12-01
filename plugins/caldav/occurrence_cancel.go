package alpscaldav

import (
	"context"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

const scheduleAgent = "SCHEDULE-AGENT"

// ownedMeetingSeries requires every component to belong to the same
// organizer and event. In server mode the server must be able to handle all
// scheduling for the event through the calendar object write.
func ownedMeetingSeries(cal *ical.Calendar, acct *schedulingAccount) *ical.Component {
	master := occurrenceSeries(cal)
	if master == nil || itip.UID(master) == "" {
		return nil
	}
	organizer := itip.Organizer(master)
	if organizer == nil || !acct.owns(organizer.Address) {
		return nil
	}
	for _, event := range cal.Events() {
		owner := itip.Organizer(event.Component)
		if owner == nil || owner.Address != organizer.Address || itip.UID(event.Component) != itip.UID(master) {
			return nil
		}
		if acct.server {
			for _, guest := range event.Props[ical.PropAttendee] {
				if strings.EqualFold(guest.Params.Get(scheduleAgent), "CLIENT") {
					return nil
				}
			}
		}
	}
	return master
}

func occurrenceCancellation(cal *ical.Calendar, master *ical.Component, selected eventOccurrence, id *ical.Prop, acct *schedulingAccount, now time.Time) ([]letter, string, error) {
	if !selected.end.After(now) {
		return nil, "", nil
	}
	item, err := detachedOccurrenceAt(cal, selected, id)
	if err != nil {
		return nil, "", err
	}
	filterOccurrenceGuests(item, acct)
	guests := itip.Attendees(item)
	if len(guests) == 0 {
		return nil, "", nil
	}
	itip.SetSequence(item, max(itip.Sequence(master), itip.Sequence(item)))

	scoped := calendarWithOccurrence(cal, item)
	if err := includeOccurrenceTimezones(scoped, item); err != nil {
		return nil, "", err
	}
	cancel := itip.Cancel(scoped, nil, now)
	return []letter{{to: guests, cal: cancel}}, itip.Organizer(item).Address, nil
}

// futureSlotsForPastRanges finds the first original slot still to come for
// each range whose anchor ended. That slot starts the cancellation, leaving
// history alone. A later range, an exclusion, or a detached event can take
// a slot away from the range it would otherwise come from.
func futureSlotsForPastRanges(ctx context.Context, cal *ical.Calendar, master *ical.Component, at time.Time) map[*ical.Component]eventOccurrence {
	if master.Name != ical.CompEvent || master.Props.Get(ical.PropRecurrenceID) != nil || !hasNativeRange(cal) {
		return nil
	}
	start, end, _, ok := itemTimes(cal, master)
	if !ok {
		return nil
	}
	allDay := eventIsAllDay(&ical.Event{Component: master})
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	overrides, err := eventOverrides(cal, allDay)
	if err != nil {
		return nil
	}
	var ranges []eventOverride
	excluded := make(map[string]bool, len(overrides))
	for _, override := range overrides {
		excluded[override.key] = true
		if override.thisAndFuture {
			ranges = append(ranges, override)
		}
	}

	lastDate := time.Date(9999, 12, 31, 23, 59, 59, 0, time.UTC)
	firstSlot, lastSlot := lastDate, time.Time{}
	pending := make(map[*ical.Component]bool)
	for i, r := range ranges {
		if r.cancelled || r.end.After(at) {
			continue
		}
		// Convert the current time to the original slot scale using the
		// interval from the anchor's recurrence ID to its effective end.
		from := at.Add(-r.end.Sub(r.slot))
		until := lastDate
		if i+1 < len(ranges) {
			until = ranges[i+1].slot
		}
		if !until.After(from) {
			continue
		}
		pending[r.item] = true
		if from.Before(firstSlot) {
			firstSlot = from
		}
		if until.After(lastSlot) {
			lastSlot = until
		}
	}
	if len(pending) == 0 {
		return nil
	}
	if err := eachExclusion(cal, master, func(when time.Time) {
		excluded[occurrenceKey(when, allDay, floating)] = true
	}); err != nil {
		return nil
	}

	future := make(map[*ical.Component]eventOccurrence, len(pending))
	consider := func(slot, end time.Time) {
		key := occurrenceKey(slot, allDay, floating)
		if excluded[key] {
			return
		}
		occ := occurrenceInRange(master, key, slot, end, ranges)
		if !pending[occ.item] || !occ.end.After(at) {
			return
		}
		if previous, ok := future[occ.item]; !ok || slot.Before(previous.original) {
			future[occ.item] = occ
		}
	}
	length := end.Sub(start)
	if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		// A malformed or unexpandable rule does not prevent deletion or
		// stop confirmed instances, including explicit dates, being told.
		_ = expandRule(ctx, cal, master, rule.Value, firstSlot, lastSlot, func(slot time.Time) bool {
			if !slot.Before(lastSlot) {
				return false
			}
			consider(slot, slot.Add(length))
			return len(future) < len(pending)
		})
	}
	consider(start, end)
	_ = explicitOccurrenceDates(cal, master, length, consider)
	return future
}

func filterOccurrenceGuests(item *ical.Component, acct *schedulingAccount) {
	guests := item.Props[ical.PropAttendee]
	item.Props[ical.PropAttendee] = guests[:0]
	for _, guest := range guests {
		addr := itip.Address(guest.Value)
		if addr == "" || acct.owns(addr) {
			continue
		}
		switch strings.ToUpper(guest.Params.Get(scheduleAgent)) {
		case "", "SERVER", "CLIENT":
			stripSchedulingParameters(&guest)
			item.Props.Add(&guest)
		}
	}
	stripSchedulingParameters(item.Props.Get(ical.PropOrganizer))
}

// RFC 6638 §7 reserves these parameters for scheduling objects.
func stripSchedulingParameters(prop *ical.Prop) {
	if prop == nil {
		return
	}
	prop.Params.Del(scheduleAgent)
	prop.Params.Del("SCHEDULE-FORCE-SEND")
	prop.Params.Del("SCHEDULE-STATUS")
}

var occurrenceTimeProperties = []string{ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropRecurrenceID}

func includeOccurrenceTimezones(scoped *ical.Calendar, item *ical.Component) error {
	// A standalone scheduling message needs a definition for each TZID,
	// including an IANA zone an imported event can refer to by name alone.
	for _, name := range occurrenceTimeProperties {
		prop := item.Props.Get(name)
		if prop == nil {
			continue
		}
		tzid := prop.Params.Get(ical.ParamTimezoneID)
		if tzid == "" || occurrenceTimezone(scoped, tzid) != nil {
			continue
		}
		loc, err := time.LoadLocation(tzid)
		if err != nil {
			return errOccurrenceUnsupported
		}
		scoped.Children = append(scoped.Children, eventTimezone(loc))
	}
	return nil
}

func occurrenceTimezone(cal *ical.Calendar, tzid string) *ical.Component {
	for _, child := range cal.Children {
		if child.Name == ical.CompTimezone {
			if name, _ := child.Props.Text(ical.PropTimezoneID); name == tzid {
				return child
			}
		}
	}
	return nil
}
