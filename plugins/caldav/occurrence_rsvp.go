package alpscaldav

import (
	"context"
	"net/http"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

// respondToOccurrence answers only the selected slot of an invitation. In
// server scheduling mode the PUT is the server's signal to send the reply
// (RFC 6638 §3.2.2). For email, send just that VEVENT (RFC 5546 §3.2.3).
func (p *plugin) respondToOccurrence(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, version, key, status, lang string) error {
	master, selected, id, err := selectOccurrence(ctx.Request.Context(), co, occurrenceSeries(co.Data), version, key)
	if err != nil {
		return err
	}
	if !selected.end.After(clock()) {
		return errEventOver
	}
	acct := p.scheduling(ctx, client)
	m := meetingOf(selected.item, acct)
	if m.role != "attendee" || m.organizer == nil {
		return alps.NewHTTPError(http.StatusConflict, "you are not invited to this occurrence")
	}

	item := selected.item
	if item == master {
		item, err = detachForReply(co.Data, selected, id)
		if err != nil {
			return err
		}
		co.Data.Children = append(co.Data.Children, item)
	}
	itip.Attendee(item, m.me).Params.Set(ical.ParamParticipationStatus, status)
	etag, err := p.putCalendar(ctx, client, co.Path, co.Data, co.ETag)
	if err != nil {
		return err
	}

	saved, _ := p.sendReply(ctx, acct, calendarWithOccurrence(co.Data, item), m.me, lang)
	saved.Path, saved.ETag = co.Path, etag
	return ctx.JSON(http.StatusOK, saved)
}

// applyInvitationReply uses the organizer's dates when an attendee answers a
// generated occurrence. The same attendee and revision checks apply to that
// occurrence as to a reply where the organizer already has an override.
func applyInvitationReply(ctx context.Context, stored, reply *ical.Calendar) (bool, error) {
	items := itip.Items(reply)
	if len(items) != 1 || items[0].Name != ical.CompEvent {
		return itip.ApplyReply(stored, reply)
	}
	rid := items[0].Props.Get(ical.PropRecurrenceID)
	if rid == nil {
		return itip.ApplyReply(stored, reply)
	}
	master := occurrenceSeries(stored)
	if master == nil {
		return itip.ApplyReply(stored, reply)
	}
	// A guest's app can name an occurrence of an all-day series with a time.
	// The series names it by its day, as itip.ApplyReply then does.
	allDay := eventIsAllDay(&ical.Event{Component: master})
	start, isDate, err := itip.Time(reply, rid)
	date := isDate || allDay
	if err != nil {
		return false, err
	}
	// A guest's app can write the RECURRENCE-ID of a floating series in UTC.
	// The occurrence is named in the series' own form, as an EXDATE is.
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	_, selected, id, err := findOccurrence(ctx, stored, master, occurrenceKey(start, date, floating))
	if err != nil {
		return false, err
	}
	if selected.item != master {
		return itip.ApplyReply(stored, reply)
	}
	item, err := detachForReply(stored, selected, id)
	if err != nil {
		return false, err
	}
	changed, err := itip.ApplyReply(calendarWithOccurrence(stored, item), reply)
	if changed && err == nil {
		stored.Children = append(stored.Children, item)
	}
	return changed, err
}

func detachForReply(cal *ical.Calendar, selected eventOccurrence, id *ical.Prop) (*ical.Component, error) {
	item := detachedOccurrence(selected.item, id)
	// The selected recurrence ID supplies the exact start of a generated
	// slot. Retain DURATION or an implicit end and move any explicit end.
	start := *id
	start.Name = ical.PropDateTimeStart
	item.Props.Set(&start)
	if item.Props.Get(ical.PropDateTimeEnd) != nil {
		if start.ValueType() == ical.ValueDate {
			item.Props.SetDate(ical.PropDateTimeEnd, selected.end.UTC())
		} else if err := setEventTime(cal, item.Props, ical.PropDateTimeEnd, selected.end); err != nil {
			return nil, err
		}
	}
	return item, nil
}

// calendarWithOccurrence keeps the definitions needed to read the selected
// instance. Its callers clone it or change only the selected component.
func calendarWithOccurrence(cal *ical.Calendar, item *ical.Component) *ical.Calendar {
	scoped := ical.NewCalendar()
	scoped.Props = cal.Props
	for _, child := range cal.Children {
		if child.Name == ical.CompTimezone {
			scoped.Children = append(scoped.Children, child)
		}
	}
	scoped.Children = append(scoped.Children, item)
	return scoped
}
