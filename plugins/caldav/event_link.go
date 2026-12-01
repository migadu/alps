package alpscaldav

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

func linkCalendar(path string, calendars []caldav.Calendar) *caldav.Calendar {
	for i := range calendars {
		calendar := &calendars[i]
		if strings.HasPrefix(path, normalizeDAVPath(calendar.Path)+"/") {
			return calendar
		}
	}
	return nil
}

func linkedMaster(co *caldav.CalendarObject, uid string) *ical.Component {
	if master := itip.Master(co.Data); master != nil && master.Name == ical.CompEvent && itip.UID(master) == uid {
		return master
	}
	return nil
}

// A UID can occur in different calendars. The given path identifies the
// intended object. Once that path is gone then a single accessible match
// identifies a move, while several matches are ambiguous.
func readLinkedEvent(ctx context.Context, c *caldav.Client, calendars []caldav.Calendar, path, uid string) (*caldav.CalendarObject, *caldav.Calendar, error) {
	if calendar := linkCalendar(path, calendars); calendar != nil {
		co, err := c.GetCalendarObject(ctx, path)
		if err == nil && linkedMaster(co, uid) != nil {
			co.Path = path
			return co, calendar, nil
		}
		if err != nil && !notFound(err) {
			return nil, nil, err
		}
	}
	var match *caldav.CalendarObject
	var holding *caldav.Calendar
	for i := range calendars {
		calendar := &calendars[i]
		if !holdsComponent(*calendar, ical.CompEvent) {
			continue
		}
		objects, err := calendarObjectsByUID(ctx, c, calendar.Path, ical.CompEvent, uid)
		if err != nil {
			return nil, nil, err
		}
		for j := range objects {
			candidate := &objects[j]
			if !strings.HasPrefix(normalizeDAVPath(candidate.Path), normalizeDAVPath(calendar.Path)+"/") || linkedMaster(candidate, uid) == nil {
				continue
			}
			if match != nil {
				return nil, nil, errGone
			}
			match, holding = candidate, calendar
		}
	}
	if match == nil {
		return nil, nil, errGone
	}
	return match, holding, nil
}

func (p *plugin) linkedEvent(ctx *alps.Context) error {
	path, uid := ctx.QueryParam("path"), ctx.QueryParam("uid")
	if path == "" || uid == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "an event link needs the event path and UID")
	}
	request := ctx.Request.Context()
	c, calendars, _, err := p.clientWithAccessibleCalendars(request, ctx.Session)
	if err != nil {
		return err
	}
	co, calendar, err := readLinkedEvent(request, c, calendars, normalizeDAVPath(path), uid)
	if err != nil {
		return fmt.Errorf("failed to resolve linked event: %w", err)
	}
	master := linkedMaster(co, uid)
	acct := p.scheduling(ctx, c)
	now := clock()
	isEnded := eventSeriesEnded(request, co.Data, master, now)
	event := listedEvent(co, master, *calendar, acct, isEnded)
	result := struct {
		Event        EventData  `json:"event"`
		SeriesMaster *EventData `json:"seriesMaster,omitempty"`
	}{Event: event}
	if key := ctx.QueryParam("occurrence"); key != "" {
		if !isRecurringEvent(co.Data, master) && master.Props.Get(ical.PropRecurrenceID) == nil {
			return errGone
		}
		occurrence, _, err := eventOccurrenceAt(request, co.Data, master, key)
		if err != nil {
			return err
		}
		override := occurrence.override
		if override != nil && strings.EqualFold(override.Params.Get(ical.ParamRange), thisAndFuture) &&
			master.Props.Get(ical.PropRecurrenceID) == nil {
			// The range remains available to later occurrences even when
			// its first instance was cancelled.
			excluded := false
			if err := eachExclusion(co.Data, master, func(when time.Time) {
				excluded = excluded || occurrenceKey(when, event.AllDay, event.Floating) == key
			}); err != nil {
				return fmt.Errorf("failed to read linked event exclusions: %w", err)
			}
			if excluded {
				return errGone
			}
		}
		result.Event = listedEvent(co, occurrence.item, *calendar, acct, isEnded)
		result.Event.RecurrenceID = occurrence.key
		result.Event.Start = eventTimeString(occurrence.start, result.Event.Floating)
		result.Event.End = eventTimeString(occurrence.end, result.Event.Floating)
		result.Event.RRule = ""
		writable := !result.Event.ReadOnly && davsave.Strong(co.ETag)
		canEditOccurrence := writable && personalSeries(co.Data) != nil
		canMoveFollowing := canEditOccurrence && movablePersonalSeries(co.Data) != nil
		canCancelOccurrence := writable && !canEditOccurrence && ownedMeetingSeries(co.Data, acct) != nil
		serverRange := canCancelOccurrence && acct.server && serverRangeAvailable(request, co.Data, master, []eventOccurrence{occurrence})
		rangeAnchor := override != nil && override.Params.Get(ical.ParamRange) != ""
		if canEditOccurrence || canCancelOccurrence {
			result.Event.CanEditOccurrence = !rangeAnchor
			result.Event.CanEditFollowing = (canEditOccurrence || !acct.server) && (override == nil || rangeAnchor) ||
				serverRange && (occurrence.item == master || explicitRange(occurrence.item) != "")
			result.Event.CanMoveFollowing = canMoveFollowing
			result.Event.CanCancelOccurrence = canCancelOccurrence && !rangeAnchor
			result.Event.CanCancelFollowing = canCancelOccurrence
			if canCancelOccurrence {
				result.Event.Ended = !occurrence.end.After(now)
			}
		}
		if writable && event.Role == "attendee" && occurrenceSeries(co.Data) != nil {
			result.Event.CanRespondOccurrence = result.Event.Role == "attendee" && !rangeAnchor
		}
		if master.Props.Get(ical.PropRecurrenceID) == nil {
			result.SeriesMaster = &event
		}
	}
	return ctx.JSON(http.StatusOK, result)
}
