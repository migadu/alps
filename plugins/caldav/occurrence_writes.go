package alpscaldav

import (
	"context"
	"fmt"
	"maps"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

var errOccurrenceUnsupported = alps.NewHTTPError(http.StatusConflict, "this series does not support editing individual occurrences")

const thisAndFuture = "THISANDFUTURE"

func hasNativeRange(cal *ical.Calendar) bool {
	return slices.ContainsFunc(cal.Events(), func(event ical.Event) bool {
		id := event.Props.Get(ical.PropRecurrenceID)
		return id != nil && id.Params.Get(ical.ParamRange) != ""
	})
}

// occurrenceSeries returns a master ALPS can address by original slot.
func occurrenceSeries(cal *ical.Calendar) *ical.Component {
	master := itip.Master(cal)
	if master == nil || master.Name != ical.CompEvent ||
		master.Props.Get(ical.PropRecurrenceID) != nil || !isRecurringEvent(cal, master) {
		return nil
	}
	for _, item := range cal.Events() {
		id := item.Props.Get(ical.PropRecurrenceID)
		if id != nil && id.Params.Get(ical.ParamRange) != "" && !strings.EqualFold(id.Params.Get(ical.ParamRange), thisAndFuture) {
			return nil
		}
		start := item.Props.Get(ical.PropDateTimeStart)
		if start == nil {
			return nil
		}
		at, date, err := itip.Time(cal, start)
		if err != nil {
			return nil
		}
		if !date && !strings.HasSuffix(start.Value, "Z") && !floatingTime(start) {
			tzid := start.Params.Get(ical.ParamTimezoneID)
			if _, ok := itip.ZonedTime(cal, at, tzid); !ok || tzid == "" {
				return nil
			}
		}
	}
	return master
}

// personalSeries returns a master ALPS can write occurrences of without
// instance-specific scheduling.
func personalSeries(cal *ical.Calendar) *ical.Component {
	if cal == nil {
		return nil
	}
	for _, item := range cal.Events() {
		if item.Props.Get(ical.PropOrganizer) != nil || len(item.Props[ical.PropAttendee]) != 0 {
			return nil
		}
	}
	return occurrenceSeries(cal)
}

// othersMeetingSeries returns the master of a meeting someone else organizes:
// an invitation, or a colleague's meeting in a calendar shared with the user.
// The user's copy of it takes their own details for the entire series; its
// times, repeat rule and guests stay the organizer's.
func othersMeetingSeries(cal *ical.Calendar, acct *schedulingAccount) *ical.Component {
	master := occurrenceSeries(cal)
	if master == nil {
		return nil
	}
	if m := meetingOf(master, acct); m.organizer == nil || m.role == "organizer" {
		return nil
	}
	return master
}

// overrideAt distinguishes a detached occurrence from a later recurrence
// whose displayed values come from the same range component. Like
// eventOverrides, it names a day in an all-day series even when the
// RECURRENCE-ID carries a time.
func overrideAt(cal *ical.Calendar, item *ical.Component, key string) *ical.Prop {
	id := item.Props.Get(ical.PropRecurrenceID)
	if master := itip.Master(cal); id != nil && master != nil {
		when, isDate, err := itip.Time(cal, id)
		allDay := isDate || eventIsAllDay(&ical.Event{Component: master})
		if err == nil && occurrenceKey(when, allDay, floatingTime(id)) == key {
			return id
		}
	}
	return nil
}

func selectOccurrence(ctx context.Context, co *caldav.CalendarObject, master *ical.Component, version, key string) (*ical.Component, eventOccurrence, *ical.Prop, error) {
	var none eventOccurrence
	if version == "" {
		return nil, none, nil, alps.NewHTTPError(http.StatusBadRequest, "an occurrence write needs the series version")
	}
	if !davsave.Same(version, co.ETag) {
		return nil, none, nil, errChangedElsewhere
	}
	if master == nil || !davsave.Strong(co.ETag) {
		return nil, none, nil, errOccurrenceUnsupported
	}
	return findOccurrence(ctx, co.Data, master, key)
}

func findOccurrence(ctx context.Context, cal *ical.Calendar, master *ical.Component, key string) (*ical.Component, eventOccurrence, *ical.Prop, error) {
	var none eventOccurrence
	if master == nil {
		return nil, none, nil, errOccurrenceUnsupported
	}
	selected, slot, err := eventOccurrenceAt(ctx, cal, master, key)
	if err != nil {
		return nil, none, nil, err
	}
	id, err := recurrenceProperty(cal, master.Props.Get(ical.PropDateTimeStart), slot)
	return master, selected, id, err
}

// eventOccurrenceAt resolves an original occurrence ID, even if that
// occurrence is now beyond the date range being shown.
func eventOccurrenceAt(ctx context.Context, cal *ical.Calendar, master *ical.Component, key string) (eventOccurrence, time.Time, error) {
	var none eventOccurrence
	var noTime time.Time
	event := ical.Event{Component: master}
	allDay := eventIsAllDay(&event)
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	layout := time.RFC3339
	switch {
	case allDay:
		layout = time.DateOnly
	case floating:
		layout = wireWallTime
	}
	slot, err := time.Parse(layout, key)
	if err != nil || occurrenceKey(slot, allDay, floating) != key {
		return none, noTime, alps.NewHTTPError(http.StatusBadRequest, "invalid original occurrence date or time")
	}

	// A detached occurrence can have moved completely outside the window
	// around its original start. Look for that identity before expanding.
	overrides, err := eventOverrides(cal, allDay)
	if err != nil {
		return none, noTime, errOccurrenceUnsupported
	}
	var selected eventOccurrence
	var priorRange *eventOverride
	for i := range overrides {
		override := &overrides[i]
		if override.slot.Before(slot) && override.thisAndFuture {
			priorRange = override
		}
		if override.key == key {
			if override.cancelled || selected.item != nil {
				return none, noTime, errGone
			}
			selected = override.eventOccurrence
		}
	}
	if selected.item == nil {
		displayed := slot
		if priorRange != nil {
			if priorRange.cancelled {
				return none, noTime, errGone
			}
			displayed = slot.Add(priorRange.start.Sub(priorRange.slot))
		}
		listed, err := occurrences(ctx, cal, master, displayed, displayed.Add(time.Second))
		if err != nil {
			return none, noTime, errOccurrenceUnsupported
		}
		for _, occurrence := range listed {
			if occurrence.key == key {
				selected = occurrence
				break
			}
		}
	}
	if selected.item == nil {
		return none, noTime, errGone
	}
	return selected, slot, nil
}

// recurrenceProperty writes the original slot using the master's DTSTART
// form. A DATE stays a DATE, including for an exclusion, and a timed slot
// keeps its original zone when written onto a detached VEVENT.
func recurrenceProperty(cal *ical.Calendar, start *ical.Prop, slot time.Time) (*ical.Prop, error) {
	_, date, err := itip.Time(cal, start)
	if err != nil {
		return nil, errOccurrenceUnsupported
	}
	id := ical.NewProp(ical.PropRecurrenceID)
	if date {
		id.SetDate(slot)
	} else if floatingTime(start) {
		id.Value = slot.Format(eventWallTime)
	} else if tzid := start.Params.Get(ical.ParamTimezoneID); tzid != "" {
		local, ok := itip.ZonedTime(cal, slot, tzid)
		if !ok {
			return nil, errOccurrenceUnsupported
		}
		id.Params.Set(ical.ParamTimezoneID, tzid)
		id.Value = local.Format(eventWallTime)
	} else {
		id.SetDateTime(slot.UTC())
	}
	if roundTrip, _, err := itip.Time(cal, id); err != nil || !roundTrip.Equal(slot) {
		return nil, errOccurrenceUnsupported
	}
	return id, nil
}

func (p *plugin) editEventOccurrence(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, req eventRequest) error {
	if req.Following && req.ReplaceRepeat && req.edits("rrule") && len(req.Attendees) == 0 && req.RRule == "" {
		return p.changeFollowingRepeat(ctx, client, co, req)
	}
	if req.RRule != "" || req.RepeatDraft != nil {
		return alps.NewHTTPError(http.StatusBadRequest, "an individual occurrence cannot change the repeat rule")
	}
	master := personalSeries(co.Data)
	var acct *schedulingAccount
	var before *ical.Component
	if master != nil {
		if req.edits("attendees") && len(req.Attendees) != 0 {
			return alps.NewHTTPError(http.StatusBadRequest, "a personal occurrence cannot add meeting guests")
		}
	} else {
		if req.Following && req.edits("attendees") && req.Attendees != nil {
			return alps.NewHTTPError(http.StatusBadRequest, "a range edit cannot change the guests")
		}
		acct = p.scheduling(ctx, client)
		master = ownedMeetingSeries(co.Data, acct)
	}
	master, selected, id, err := selectOccurrence(ctx.Request.Context(), co, master, req.ETag, req.RecurrenceID)
	if err != nil {
		return err
	}
	req.Floating = !req.AllDay && floatingTime(selected.item.Props.Get(ical.PropDateTimeStart))
	start, end, err := eventEditorTimes(req)
	if err != nil {
		return err
	}
	override := overrideAt(co.Data, selected.item, selected.key)
	rangeAnchor := override != nil && override.Params.Get(ical.ParamRange) != ""
	event := ical.Event{Component: selected.item}
	if acct != nil && req.edits("time") && req.AllDay != eventIsAllDay(&event) {
		return alps.NewHTTPError(http.StatusBadRequest, "a meeting occurrence must keep its original date or time type")
	}
	if req.Following {
		if acct != nil && acct.server {
			return p.editServerMeetingRange(ctx, client, co, acct, master, selected, id, start, end, req)
		}
		if (override != nil && !rangeAnchor) || (acct == nil && req.edits("time") && req.AllDay != eventIsAllDay(&ical.Event{Component: master})) {
			return errOccurrenceUnsupported
		}
		id.Params.Set(ical.ParamRange, thisAndFuture)
	} else if rangeAnchor {
		return errOccurrenceUnsupported
	}
	var previous *ical.Component
	if override != nil {
		previous = selected.item
	}
	if acct != nil {
		before, err = detachedOccurrenceAt(co.Data, selected, id)
		if err != nil {
			return err
		}
		event.Component = itip.CloneComponent(before)
	} else if previous == nil {
		event.Component = detachedOccurrence(selected.item, id)
		if !req.edits("time") {
			// The first override takes the selected occurrence's times. Its
			// copy of the master or prior range still starts at an earlier slot.
			if err := setEventTimes(co.Data, &event, selected.start, selected.end, eventIsAllDay(&event)); err != nil {
				return err
			}
		}
	}
	if err := applyOccurrenceEdit(co.Data, &event, start, end, req); err != nil {
		return err
	}
	if !req.Following {
		event.Props.Del(explicitRangeProperty)
	}

	var letters []letter
	var from string
	if before != nil {
		var guests []itip.Party
		editGuests := !req.Following && req.edits("attendees") && req.Attendees != nil
		if editGuests {
			guests, err = partiesOf(req.Attendees)
			if err != nil {
				return err
			}
		}
		prior := calendarWithOccurrence(co.Data, before)
		after := calendarWithOccurrence(co.Data, event.Component)
		now := clock()
		// The anchor may be in the past while other occurrences within the
		// range are live. Keep those guests informed even when the edited
		// anchor itself stays over.
		suppressPast := !req.Following || rangeEditEnded(co.Data, selected.end, end, now)
		letters, from = organizeChange(acct, prior, after, guests, editGuests, now, suppressPast)
		if event.Props.Get(ical.PropOrganizer) == nil {
			// The master is still a meeting when this occurrence excludes all
			// its guests. Keep its owner so it can be edited again.
			event.Props.Set(before.Props.Get(ical.PropOrganizer))
		} else if len(itip.Attendees(before)) == 0 && len(itip.Attendees(event.Component)) != 0 {
			// A new invitation supersedes any earlier cancellation of this slot.
			sequence := itip.Sequence(before) + 1
			itip.SetSequence(event.Component, sequence)
			for _, mail := range letters {
				itip.SetSequence(itip.Master(mail.cal), sequence)
			}
		}
		if acct.server || req.Notify != nil && !*req.Notify {
			letters = nil
		} else {
			prepared := letters[:0]
			for _, mail := range letters {
				item := itip.Master(mail.cal)
				filterOccurrenceGuests(item, acct)
				mail.to = slices.DeleteFunc(mail.to, func(guest itip.Party) bool {
					return itip.Attendee(item, guest.Address) == nil
				})
				if len(mail.to) == 0 {
					continue
				}
				if err := includeOccurrenceTimezones(mail.cal, item); err != nil {
					return err
				}
				prepared = append(prepared, mail)
			}
			letters = prepared
		}
	}
	storeDetachedOccurrence(co.Data, previous, event.Component)
	return p.saveOccurrence(ctx, client, co, acct, letters, from, req.Lang)
}

func rangeEditEnded(series *ical.Calendar, previousEnd, updatedEnd, now time.Time) bool {
	return ended(series, now.Add(-max(updatedEnd.Sub(previousEnd), 0)))
}

func applyOccurrenceEdit(cal *ical.Calendar, event *ical.Event, start, end time.Time, req eventRequest) error {
	if err := applyEventEdit(cal, event, start, end, req); err != nil {
		return err
	}
	if req.edits("conferenceLink") && req.ConferenceLink != nil {
		if err := setConferenceLink(event.Props, *req.ConferenceLink); err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
	}
	return nil
}

func storeDetachedOccurrence(cal *ical.Calendar, previous, item *ical.Component) {
	if previous == nil {
		cal.Children = append(cal.Children, item)
	} else if previous != item {
		cal.Children[slices.Index(cal.Children, previous)] = item
	}
}

func detachedOccurrenceAt(cal *ical.Calendar, selected eventOccurrence, id *ical.Prop) (*ical.Component, error) {
	item := detachedOccurrence(selected.item, id)
	if overrideAt(cal, selected.item, selected.key) == nil {
		event := ical.Event{Component: item}
		if err := setEventTimes(cal, &event, selected.start, selected.end, id.ValueType() == ical.ValueDate); err != nil {
			return nil, err
		}
	}
	return item, nil
}

// detachedOccurrence copies the properties of one generated slot without the
// properties that define the recurrence set. Its caller supplies the dates.
func detachedOccurrence(master *ical.Component, id *ical.Prop) *ical.Component {
	item := itip.CloneComponent(master)
	item.Props.Del(ical.PropRecurrenceRule)
	item.Props.Del(ical.PropRecurrenceDates)
	item.Props.Del(ical.PropExceptionDates)
	item.Props.Set(id)
	return item
}
func (p *plugin) deleteEventOccurrence(ctx *alps.Context, client *caldav.Client, objectPath, version, key string, following, notify bool, lang string) error {
	co, err := client.GetCalendarObject(ctx.Request.Context(), objectPath)
	if err != nil {
		if notFound(err) {
			return errGone
		}
		return fmt.Errorf("failed to get CalDAV event: %w", err)
	}
	if co.ReadOnly {
		return errCalendarReadOnly
	}
	master := personalSeries(co.Data)
	var acct *schedulingAccount
	if master == nil {
		acct = p.scheduling(ctx, client)
		master = ownedMeetingSeries(co.Data, acct)
	}
	master, selected, id, err := selectOccurrence(ctx.Request.Context(), co, master, version, key)
	if err != nil {
		return err
	}
	if following {
		if acct != nil {
			return p.cancelMeetingFollowing(ctx, client, co, master, id, acct, notify, lang)
		}
		if err := cancelFollowing(co.Data, master, id); err != nil {
			return err
		}
		return p.saveOccurrence(ctx, client, co, nil, nil, "", "")
	}
	override := overrideAt(co.Data, selected.item, selected.key)
	if override != nil && override.Params.Get(ical.ParamRange) != "" {
		return errOccurrenceUnsupported
	}
	var letters []letter
	var from string
	if acct != nil && !acct.server && notify {
		letters, from, err = occurrenceCancellation(co.Data, master, selected, id, acct, clock())
		if err != nil {
			return err
		}
	}
	if override != nil {
		co.Data.Children = slices.DeleteFunc(co.Data.Children, func(item *ical.Component) bool { return item == selected.item })
	}
	exclusion := *id
	exclusion.Name = ical.PropExceptionDates
	master.Props[exclusion.Name] = append(master.Props[exclusion.Name], exclusion)
	return p.saveOccurrence(ctx, client, co, acct, letters, from, lang)
}

func (p *plugin) saveOccurrence(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, acct *schedulingAccount, letters []letter, from, lang string) error {
	version, err := p.putCalendar(ctx, client, co.Path, co.Data, co.ETag)
	if err != nil {
		return err
	}
	saved := eventSaved{OK: "true", Saved: Saved{Path: co.Path, ETag: version}}
	if len(letters) != 0 {
		saved.Sent, saved.SendFailed = p.tell(ctx, acct, from, lang, letters)
	}
	return ctx.JSON(http.StatusOK, saved)
}

// cancelFollowing writes an open-ended cancellation and removes exceptions
// whose original slots are in it. RFC 5545 applies a range by RECURRENCE-ID,
// and separately stored overrides would otherwise survive that range.
func cancelFollowing(cal *ical.Calendar, master *ical.Component, id *ical.Prop) error {
	cutoff, isDate, err := itip.Time(cal, id)
	if err != nil {
		return errOccurrenceUnsupported
	}
	removed := make(map[*ical.Component]bool)
	for _, item := range cal.Events() {
		original := item.Props.Get(ical.PropRecurrenceID)
		if original == nil {
			continue
		}
		slot, date, err := itip.Time(cal, original)
		if err != nil || date != isDate {
			return errOccurrenceUnsupported
		}
		if !slot.Before(cutoff) {
			removed[item.Component] = true
		}
	}
	marker := ical.NewComponent(ical.CompEvent)
	marker.Props.SetText(ical.PropUID, itip.UID(master))
	marker.Props.SetDateTime(ical.PropDateTimeStamp, time.Now().UTC())
	marker.Props.SetText(ical.PropStatus, "CANCELLED")
	start := *id
	start.Name = ical.PropDateTimeStart
	start.Params = maps.Clone(id.Params)
	marker.Props.Set(&start)
	id.Params.Set(ical.ParamRange, "THISANDFUTURE")
	marker.Props.Set(id)
	cal.Children = slices.DeleteFunc(cal.Children, func(item *ical.Component) bool { return removed[item] })
	cal.Children = append(cal.Children, marker)
	return nil
}
