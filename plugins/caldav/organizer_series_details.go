package alpscaldav

import (
	"net/http"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

func (p *plugin) editOrganizerSeriesDetails(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, master *ical.Component, req eventRequest, acct *schedulingAccount) error {
	if req.ETag == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "a series edit needs the current version")
	}
	if !davsave.Strong(co.ETag) || !davsave.Same(req.ETag, co.ETag) {
		return errChangedElsewhere
	}
	if hasNativeRange(co.Data) {
		return errOccurrenceUnsupported
	}
	for _, item := range co.Data.Events() {
		if item.Component != master && item.Props.Get(ical.PropRecurrenceID) == nil {
			return errOccurrenceUnsupported
		}
	}
	req.Floating = !req.AllDay && floatingTime(master.Props.Get(ical.PropDateTimeStart))
	start, end, err := eventEditorTimes(req)
	if err != nil {
		return err
	}
	event := &ical.Event{Component: master}
	oldStart, oldEnd, _, ok := itemTimes(co.Data, master)
	rule := master.Props.Get(ical.PropRecurrenceRule)
	changedTime := req.edits("time") && (!start.Equal(oldStart) || !end.Equal(oldEnd) || req.AllDay != eventIsAllDay(event))
	repeatChanged := req.edits("rrule") && (req.RepeatDraft != nil || (req.RRule != "" && (rule == nil || req.RRule != rule.Value)))
	guestsChanged := req.edits("attendees") && req.Attendees != nil
	if !ok || changedTime || repeatChanged || guestsChanged {
		return alps.NewHTTPError(http.StatusConflict, "a detail edit keeps the series times, repeat rule, and guests")
	}
	before := itip.CloneComponent(master)
	event.Props.SetDateTime(ical.PropDateTimeStamp, time.Now().UTC())
	if err := applyEventDetails(event, req); err != nil {
		return err
	}
	if req.edits("conferenceLink") && req.ConferenceLink != nil {
		if err := setConferenceLink(event.Props, *req.ConferenceLink); err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
	}
	var letters []letter
	now := clock()
	if itip.Revised(before, master) && !ended(co.Data, now) {
		itip.SetSequence(master, itip.Sequence(before)+1)
		if !acct.server && (req.Notify == nil || *req.Notify) {
			letters, err = organizerSeriesLetters(co.Data, master, acct, now)
			if err != nil {
				return err
			}
		}
	}
	return p.saveOccurrence(ctx, client, co, acct, letters, itip.Organizer(master).Address, req.Lang)
}

// Each guest receives the updated master and only their own detached
// occurrences. An exception they do not attend excludes that original
// date in their copy (RFC 6638 §3.2.6).
func organizerSeriesLetters(cal *ical.Calendar, master *ical.Component, acct *schedulingAccount, now time.Time) ([]letter, error) {
	series := itip.CloneComponent(master)
	filterOccurrenceGuests(series, acct)
	var letters []letter
	seen := make(map[string]bool)
	for _, guest := range itip.Attendees(series) {
		if seen[guest.Address] {
			continue
		}
		seen[guest.Address] = true
		root := itip.CloneComponent(series)
		scoped := calendarWithOccurrence(cal, root)
		if err := includeOccurrenceTimezones(scoped, root); err != nil {
			return nil, err
		}
		for _, event := range cal.Events() {
			if event.Component == master {
				continue
			}
			attendee := itip.Attendee(event.Component, guest.Address)
			status, _ := event.Props.Text(ical.PropStatus)
			if attendee == nil || strings.EqualFold(status, "CANCELLED") {
				if err := excludeGuestOccurrence(cal, root, event.Props.Get(ical.PropRecurrenceID)); err != nil {
					return nil, err
				}
				continue
			}
			item := itip.CloneComponent(event.Component)
			filterOccurrenceGuests(item, acct)
			if err := includeOccurrenceTimezones(scoped, item); err != nil {
				return nil, err
			}
			scoped.Children = append(scoped.Children, item)
		}
		letters = append(letters, letter{to: []itip.Party{guest}, cal: itip.Message(scoped, itip.MethodRequest, now)})
	}
	return letters, nil
}

func excludeGuestOccurrence(cal *ical.Calendar, master *ical.Component, rid *ical.Prop) error {
	slot, _, err := itip.Time(cal, rid)
	if err != nil {
		return errOccurrenceUnsupported
	}
	for _, property := range master.Props[ical.PropExceptionDates] {
		for _, value := range strings.Split(property.Value, ",") {
			point := property
			point.Value = strings.TrimSpace(value)
			when, _, err := itip.Time(cal, &point)
			if err == nil && when.Equal(slot) {
				return nil
			}
		}
	}
	id, err := recurrenceProperty(cal, master.Props.Get(ical.PropDateTimeStart), slot)
	if err != nil {
		return err
	}
	id.Name = ical.PropExceptionDates
	master.Props.Add(id)
	return nil
}
