package alpscaldav

import (
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

const scheduleAgent = "SCHEDULE-AGENT"

// cancellableMeetingSeries requires every component to belong to the same
// organizer and event. In server mode the server must be able to handle all
// scheduling for the event through the calendar object write.
func cancellableMeetingSeries(cal *ical.Calendar, acct *schedulingAccount) *ical.Component {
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
	item := detachedOccurrence(selected.item, id)
	guests := item.Props[ical.PropAttendee]
	item.Props[ical.PropAttendee] = guests[:0]
	for _, guest := range guests {
		addr := itip.Address(guest.Value)
		if addr != "" && !acct.owns(addr) && !strings.EqualFold(guest.Params.Get(scheduleAgent), "NONE") {
			item.Props.Add(&guest)
		}
	}
	if len(item.Props[ical.PropAttendee]) == 0 {
		return nil, "", nil
	}
	if selected.item == master {
		event := ical.Event{Component: item}
		if err := setEventTimes(cal, &event, selected.start, selected.end, id.ValueType() == ical.ValueDate); err != nil {
			return nil, "", err
		}
	}
	itip.SetSequence(item, max(itip.Sequence(master), itip.Sequence(item)))

	scoped := calendarWithOccurrence(cal, item)
	zones := make(map[string]bool)
	for _, child := range scoped.Children {
		if child.Name == ical.CompTimezone {
			name, _ := child.Props.Text(ical.PropTimezoneID)
			zones[name] = true
		}
	}
	// An imported event can use an IANA TZID without supplying its
	// definition. The standalone cancellation sends its own definition.
	for _, name := range []string{ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropRecurrenceID} {
		prop := item.Props.Get(name)
		if prop == nil {
			continue
		}
		tzid := prop.Params.Get(ical.ParamTimezoneID)
		if tzid == "" || zones[tzid] {
			continue
		}
		loc, err := time.LoadLocation(tzid)
		if err != nil {
			return nil, "", errOccurrenceUnsupported
		}
		scoped.Children = append(scoped.Children, eventTimezone(loc))
		zones[tzid] = true
	}
	cancel := itip.Cancel(scoped, nil, now)
	return []letter{{to: itip.Attendees(item), cal: cancel}}, itip.Organizer(item).Address, nil
}
