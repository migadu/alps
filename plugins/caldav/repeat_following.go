package alpscaldav

import (
	"encoding/json"
	"errors"
	"net/http"
	"path"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/google/uuid"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

var errRepeatUnconfirmed = alps.NewHTTPError(http.StatusConflict, "calendar_repeat_unconfirmed")

func (p *plugin) changeFollowingRepeat(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, req eventRequest) error {
	request := ctx.Request.Context()
	master, selected, originalID, err := selectOccurrence(request, co, movablePersonalSeries(co.Data), req.ETag, req.RecurrenceID)
	if err != nil {
		return err
	}
	if selected.item != master || (req.edits("time") && req.AllDay != eventIsAllDay(&ical.Event{Component: master})) {
		return errOccurrenceUnsupported
	}
	cut, _, err := itip.Time(co.Data, originalID)
	if err != nil {
		return errOccurrenceUnsupported
	}
	past, future, _, err := dividePersonalSeries(request, co.Data, master, cut)
	if err != nil {
		if errors.Is(err, errMoveFollowingUnsupported) {
			return errOccurrenceUnsupported
		}
		return err
	}
	item := itip.Master(future)
	item.Props.Del(ical.PropRecurrenceRule)
	if err := removeRDateAt(future, item, cut); err != nil {
		return err
	}
	event := ical.Event{Component: item}
	req.Floating = !req.AllDay && floatingTime(item.Props.Get(ical.PropDateTimeStart))
	start, end, err := eventEditorTimes(req)
	if err != nil {
		return err
	}
	if !req.edits("time") {
		if err := setEventTimes(future, &event, selected.start, selected.end, eventIsAllDay(&event)); err != nil {
			return err
		}
	}
	if err := applyEventEdit(future, &event, start, end, req); err != nil {
		return err
	}
	if req.edits("conferenceLink") && req.ConferenceLink != nil {
		if err := setConferenceLink(event.Props, *req.ConferenceLink); err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
	}
	if req.RepeatDraft != nil && len(item.Props[ical.PropExceptionDates]) != 0 {
		// The excluded dates left after the cut name deleted occurrences by
		// their original start. A new rule from the selected occurrence's own
		// start keeps that time of day, so they stay excluded. From another
		// start it would bring each one back at the new time: Edit entire
		// series refuses that change for the same reason.
		moved, _, err := itip.Time(future, item.Props.Get(ical.PropDateTimeStart))
		if err != nil || !moved.Equal(selected.start) {
			return errSeriesExceptions
		}
	}
	if req.RepeatDraft != nil {
		rule, err := req.RepeatDraft.encode(future, item.Props.Get(ical.PropDateTimeStart), master)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
		created := ical.NewProp(ical.PropRecurrenceRule)
		created.Value = rule
		item.Props.Set(created)
	}
	// An independent exception still has its original date even if the new
	// rule does not generate that date. Keep the date in the recurrence set.
	for _, instance := range future.Events() {
		if id := instance.Props.Get(ical.PropRecurrenceID); id != nil {
			rdate := *id
			rdate.Name = ical.PropRecurrenceDates
			item.Props[rdate.Name] = append(item.Props[rdate.Name], rdate)
		}
	}
	if past == nil {
		co.Data = future
		return p.saveOccurrence(ctx, client, co, nil, nil, "", "")
	}
	// The same collection cannot contain two resources with the original
	// UID. A retry of the same opened revision and draft uses the same UID.
	draft, err := json.Marshal(req)
	if err != nil {
		return err
	}
	id := uuid.NewSHA1(uuid.NameSpaceURL, append([]byte(co.Path+"\x00"+co.ETag+"\x00"), draft...)).String()
	for _, instance := range future.Events() {
		instance.Props.SetText(ical.PropUID, id)
	}
	// Keep the planned replacement stable if a reply is lost after creation.
	if stamp := master.Props.Get(ical.PropDateTimeStamp); stamp != nil {
		item.Props.Set(stamp)
	}
	target := path.Join(path.Dir(co.Path), id+".ics")
	saved, err := p.writePersonalSeriesSplit(ctx, client, co, co.Path, target, req.RecurrenceID, past, future)
	if errors.Is(err, errSeriesSplitUnconfirmed) {
		return errRepeatUnconfirmed
	}
	if errors.Is(err, davsave.ErrConflict) {
		return errChangedElsewhere
	}
	if err != nil {
		return err
	}
	return ctx.JSON(http.StatusOK, eventSaved{OK: "true", Saved: saved})
}

func removeRDateAt(cal *ical.Calendar, master *ical.Component, cut time.Time) error {
	allDay := eventIsAllDay(&ical.Event{Component: master})
	var kept []ical.Prop
	for _, prop := range master.Props[ical.PropRecurrenceDates] {
		var values []string
		for _, value := range strings.Split(prop.Value, ",") {
			at, _, err := dateOccurrence(cal, &prop, strings.TrimSpace(value), 0, allDay)
			if err != nil {
				return errOccurrenceUnsupported
			}
			if !at.Equal(cut) {
				values = append(values, value)
			}
		}
		if len(values) > 0 {
			prop.Value = strings.Join(values, ",")
			kept = append(kept, prop)
		}
	}
	master.Props.Del(ical.PropRecurrenceDates)
	if len(kept) > 0 {
		master.Props[ical.PropRecurrenceDates] = kept
	}
	return nil
}
