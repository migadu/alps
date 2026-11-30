package alpscaldav

import (
	"context"
	"fmt"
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

// personalSeries returns a master ALPS can write one occurrence of. Meetings
// need instance-specific scheduling messages. Range overrides can apply to
// many instances, and a floating time has no instant in the listing's zone.
func personalSeries(cal *ical.Calendar) *ical.Component {
	master := itip.Master(cal)
	if master == nil || master.Name != ical.CompEvent ||
		master.Props.Get(ical.PropRecurrenceID) != nil || !isRecurringEvent(cal, master) {
		return nil
	}
	for _, item := range cal.Events() {
		if item.Props.Get(ical.PropOrganizer) != nil || len(item.Props[ical.PropAttendee]) != 0 {
			return nil
		}
		id := item.Props.Get(ical.PropRecurrenceID)
		if id != nil && id.Params.Get(ical.ParamRange) != "" {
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
		if !date && !strings.HasSuffix(start.Value, "Z") {
			tzid := start.Params.Get(ical.ParamTimezoneID)
			if _, ok := itip.ZonedTime(cal, at, tzid); !ok || tzid == "" {
				return nil
			}
		}
	}
	return master
}

func selectOccurrence(ctx context.Context, co *caldav.CalendarObject, version, key string) (*ical.Component, eventOccurrence, *ical.Prop, error) {
	var none eventOccurrence
	if version == "" {
		return nil, none, nil, alps.NewHTTPError(http.StatusBadRequest, "an occurrence write needs the series version")
	}
	if !davsave.Same(version, co.ETag) {
		return nil, none, nil, errChangedElsewhere
	}
	master := personalSeries(co.Data)
	if master == nil || !davsave.Strong(co.ETag) {
		return nil, none, nil, errOccurrenceUnsupported
	}
	event := ical.Event{Component: master}
	allDay := eventIsAllDay(&event)
	layout := time.RFC3339
	if allDay {
		layout = time.DateOnly
	}
	slot, err := time.Parse(layout, key)
	if err != nil || occurrenceKey(slot, allDay) != key {
		return nil, none, nil, alps.NewHTTPError(http.StatusBadRequest, "invalid original occurrence date or time")
	}

	// A detached occurrence can have moved completely outside the window
	// around its original start. Look for that identity before expanding.
	overrides, err := eventOverrides(co.Data, allDay)
	if err != nil {
		return nil, none, nil, errOccurrenceUnsupported
	}
	var selected eventOccurrence
	for _, override := range overrides {
		if override.key == key {
			if override.cancelled || selected.item != nil {
				return nil, none, nil, errGone
			}
			selected = override.eventOccurrence
		}
	}
	if selected.item == nil {
		listed, err := occurrences(ctx, co.Data, master, slot, slot.Add(time.Second))
		if err != nil {
			return nil, none, nil, errOccurrenceUnsupported
		}
		for _, occurrence := range listed {
			if occurrence.key == key {
				selected = occurrence
				break
			}
		}
	}
	if selected.item == nil {
		return nil, none, nil, errGone
	}
	id, err := recurrenceProperty(co.Data, master.Props.Get(ical.PropDateTimeStart), slot)
	return master, selected, id, err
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
	if len(req.Attendees) != 0 || req.RRule != "" || req.RepeatDraft != nil {
		return alps.NewHTTPError(http.StatusBadRequest, "an individual occurrence cannot change the guests or repeat rule")
	}
	start, end, err := eventEditorTimes(req)
	if err != nil {
		return err
	}
	master, selected, id, err := selectOccurrence(ctx.Request.Context(), co, req.ETag, req.RecurrenceID)
	if err != nil {
		return err
	}
	event := ical.Event{Component: selected.item}
	if selected.item == master {
		event.Component = itip.CloneComponent(master)
		event.Props.Del(ical.PropRecurrenceRule)
		event.Props.Del(ical.PropRecurrenceDates)
		event.Props.Del(ical.PropExceptionDates)
		event.Props.Set(id)
		if !req.edits("time") {
			// The first override takes the selected occurrence's times. Its
			// copy of the master still starts at the series' first slot.
			if err := setEventTimes(co.Data, &event, selected.start, selected.end, eventIsAllDay(&event)); err != nil {
				return err
			}
		}
		co.Data.Children = append(co.Data.Children, event.Component)
	}
	if err := applyEventEdit(co.Data, &event, start, end, req); err != nil {
		return err
	}
	if req.edits("conferenceLink") && req.ConferenceLink != nil {
		if err := setConferenceLink(event.Props, *req.ConferenceLink); err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
	}
	return p.saveOccurrence(ctx, client, co)
}

func (p *plugin) deleteEventOccurrence(ctx *alps.Context, client *caldav.Client, objectPath, version, key string) error {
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
	master, selected, exclusion, err := selectOccurrence(ctx.Request.Context(), co, version, key)
	if err != nil {
		return err
	}
	if selected.item != master {
		co.Data.Children = slices.DeleteFunc(co.Data.Children, func(item *ical.Component) bool { return item == selected.item })
	}
	exclusion.Name = ical.PropExceptionDates
	master.Props[exclusion.Name] = append(master.Props[exclusion.Name], *exclusion)
	return p.saveOccurrence(ctx, client, co)
}

func (p *plugin) saveOccurrence(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject) error {
	version, err := p.putCalendar(ctx, client, co.Path, co.Data, co.ETag)
	if err != nil {
		return err
	}
	return ctx.JSON(http.StatusOK, eventSaved{OK: "true", Saved: Saved{Path: co.Path, ETag: version}})
}
