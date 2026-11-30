package alpscaldav

import (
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
	item, err := detachedOccurrenceAt(cal, master, selected, id)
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
