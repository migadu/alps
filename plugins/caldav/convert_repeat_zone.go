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
)

const editorClock = "15:04:05"

var errZoneConversionUnsupported = alps.NewHTTPError(http.StatusConflict, "calendar_repeat_zone_unsupported")

type seriesZoneRequest struct {
	ETag     string `json:"etag"`
	TimeZone string `json:"timeZone"`
	WallTime string `json:"wallTime"`
	Apply    bool   `json:"apply"`
	Lang     string `json:"lang"`
}

type seriesZoneOccurrence struct {
	Start time.Time `json:"start"`
	End   time.Time `json:"end"`
}

type seriesZonePreview struct {
	TimeZone string                 `json:"timeZone"`
	WallTime string                 `json:"wallTime"`
	Before   []seriesZoneOccurrence `json:"before"`
	After    []seriesZoneOccurrence `json:"after"`
}

func (p *plugin) convertSeriesZone(ctx *alps.Context) error {
	var req seriesZoneRequest
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	if req.ETag == "" || req.Apply && req.WallTime == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "conversion needs the opened series version and an explicit local time")
	}
	loc, err := time.LoadLocation(req.TimeZone)
	if err != nil || loc == time.UTC || req.TimeZone == "Local" {
		return errRepeatWallTime
	}
	objectPath, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	c, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	objectPath, err = requireCalendarObjectPath(objectPath, calendars)
	if err != nil {
		return err
	}
	object, err := c.GetCalendarObject(ctx.Request.Context(), objectPath)
	if err != nil {
		if notFound(err) {
			return errGone
		}
		return fmt.Errorf("failed to get calendar object: %w", err)
	}
	if object.ReadOnly {
		return errCalendarReadOnly
	}
	if !davsave.Same(req.ETag, object.ETag) {
		return errChangedElsewhere
	}
	if !davsave.Strong(object.ETag) {
		return errZoneConversionUnsupported
	}
	acct := p.scheduling(ctx, c)
	converted, wallTime, err := convertedSeries(object.Data, loc, req.WallTime, acct)
	if err != nil {
		return err
	}
	if !req.Apply {
		preview, err := zoneConversionPreview(ctx.Request.Context(), object.Data, converted, loc, wallTime)
		if err != nil {
			return err
		}
		return ctx.JSON(http.StatusOK, preview)
	}

	now := time.Now()
	for _, item := range converted.Events() {
		item.Props.SetDateTime(ical.PropDateTimeStamp, now.UTC())
	}
	letters, from := organize(acct, object.Data, converted, nil, false, now)
	etag, err := p.putCalendar(ctx, c, objectPath, converted, object.ETag)
	if err != nil {
		return err
	}
	saved := eventSaved{OK: "true", Saved: Saved{Path: objectPath, ETag: etag}}
	saved.Sent, saved.SendFailed = p.tell(ctx, acct, from, req.Lang, letters)
	return ctx.JSON(http.StatusOK, saved)
}

func utcRepeat(item *ical.Component) bool {
	if item == nil || item.Name != ical.CompEvent || item.Props.Get(ical.PropRecurrenceID) != nil ||
		item.Props.Get(ical.PropRecurrenceRule) == nil {
		return false
	}
	start := item.Props.Get(ical.PropDateTimeStart)
	return start != nil && start.Params.Get(ical.ParamTimezoneID) == "" && strings.HasSuffix(start.Value, "Z") &&
		!eventIsAllDay(&ical.Event{Component: item})
}

func convertedSeries(before *ical.Calendar, loc *time.Location, wallTime string, acct *schedulingAccount) (*ical.Calendar, string, error) {
	master := itip.Master(before)
	if !utcRepeat(master) || len(master.Props[ical.PropRecurrenceRule]) != 1 {
		return nil, "", errZoneConversionUnsupported
	}
	rule, until := readRepeatRule(before, master)
	if rule == nil {
		return nil, "", errZoneConversionUnsupported
	}
	// A simple meeting can be rescheduled by an ordinary organizer update.
	// Meetings with exceptions would also have to address their old IDs on
	// the guests' copies. A personal series can move its exceptions in place.
	events := before.Events()
	for _, event := range events {
		if itip.UID(event.Component) != itip.UID(master) || event.Component != master && event.Props.Get(ical.PropRecurrenceID) == nil {
			return nil, "", errZoneConversionUnsupported
		}
		if event.Props.Get(ical.PropOrganizer) != nil || len(event.Props[ical.PropAttendee]) != 0 {
			if event.Component != master || meetingOf(master, acct).role != "organizer" ||
				len(events) != 1 || len(master.Props[ical.PropRecurrenceDates]) != 0 ||
				len(master.Props[ical.PropExceptionDates]) != 0 {
				return nil, "", errZoneConversionUnsupported
			}
		}
	}
	for _, child := range before.Children {
		if child.Name == ical.CompTimezone {
			if name, _ := child.Props.Text(ical.PropTimezoneID); name == loc.String() {
				return nil, "", errZoneConversionUnsupported
			}
		}
	}
	old, err := time.Parse(iCalUTC, master.Props.Get(ical.PropDateTimeStart).Value)
	if err != nil {
		return nil, "", errZoneConversionUnsupported
	}
	local := old.In(loc)
	if wallTime == "" {
		wallTime = local.Format(editorClock)
	} else if len(wallTime) == len("09:00") {
		wallTime += ":00"
	}
	requested, err := time.Parse(editorClock, wallTime)
	if err != nil || requested.Format(editorClock) != wallTime {
		return nil, "", errRepeatWallTime
	}
	wall := time.Date(local.Year(), local.Month(), local.Day(), requested.Hour(), requested.Minute(), requested.Second(), 0, time.UTC)
	if wall.Format(time.DateOnly) != old.Format(time.DateOnly) &&
		(rule.Frequency == "MONTHLY" || rule.Frequency == "YEARLY" || len(rule.Weekdays) != 0) {
		return nil, "", errZoneConversionUnsupported
	}
	shift := wall.Sub(old)
	after := itip.Clone(before)
	for _, event := range after.Events() {
		if id := event.Props.Get(ical.PropRecurrenceID); id != nil {
			if id.Params.Get(ical.ParamRange) != "" || event.Props.Get(ical.PropRecurrenceRule) != nil {
				return nil, "", errZoneConversionUnsupported
			}
		}
		if err := moveExplicitEventTimes(event.Props, loc, shift); err != nil {
			return nil, "", err
		}
		for _, name := range []string{ical.PropRecurrenceID, ical.PropRecurrenceDates, ical.PropExceptionDates} {
			for i := range event.Props[name] {
				prop := &event.Props[name][i]
				if err := convertUTCProperty(prop, loc, shift); err != nil {
					return nil, "", err
				}
			}
		}
	}
	if until != "" {
		cutoff, err := moveUTCWallTime(until, loc, shift)
		if err != nil {
			return nil, "", err
		}
		prop := itip.Master(after).Props.Get(ical.PropRecurrenceRule)
		parts := strings.Split(prop.Value, ";")
		for i, part := range parts {
			if strings.HasPrefix(strings.ToUpper(part), "UNTIL=") {
				parts[i] = "UNTIL=" + cutoff.UTC().Format(iCalUTC)
			}
		}
		prop.Value = strings.Join(parts, ";")
	}
	after.Children = append(after.Children, eventTimezone(loc))
	return after, wallTime, nil
}

// The conversion chooses a start clock. An explicit end stays the same
// elapsed time later, including when the converted interval crosses a DST
// change. An event's existing DURATION and implicit end stay as written.
func moveExplicitEventTimes(props ical.Props, loc *time.Location, shift time.Duration) error {
	start := props.Get(ical.PropDateTimeStart)
	if start == nil || !utcDateTime(start) {
		return errZoneConversionUnsupported
	}
	oldStart, err := time.Parse(iCalUTC, start.Value)
	if err != nil {
		return errZoneConversionUnsupported
	}
	movedStart, err := moveUTCWallTime(start.Value, loc, shift)
	if err != nil {
		return err
	}
	start.Value = movedStart.Format(eventWallTime)
	start.Params.Set(ical.ParamTimezoneID, loc.String())

	if end := props.Get(ical.PropDateTimeEnd); end != nil {
		if !utcDateTime(end) {
			return errZoneConversionUnsupported
		}
		oldEnd, err := time.Parse(iCalUTC, end.Value)
		if err != nil || oldEnd.Before(oldStart) {
			return errZoneConversionUnsupported
		}
		newEnd := movedStart.Add(oldEnd.Sub(oldStart)).In(loc)
		// time.Sub saturates on spans longer than a representable Duration.
		if !oldStart.Add(oldEnd.Sub(oldStart)).Equal(oldEnd) {
			return errZoneConversionUnsupported
		}
		_, offset := newEnd.Zone()
		if _, unique := itip.ResolveWallTime(civilClock(newEnd, offset), loc); !unique ||
			newEnd.Year() < 1 || newEnd.Year() > 9999 {
			return errRepeatWallTime
		}
		end.Value = newEnd.Format(eventWallTime)
		end.Params.Set(ical.ParamTimezoneID, loc.String())
	}
	return nil
}

func utcDateTime(prop *ical.Prop) bool {
	return prop.ValueType() == ical.ValueDateTime && prop.Params.Get(ical.ParamTimezoneID) == ""
}

func convertUTCProperty(prop *ical.Prop, loc *time.Location, shift time.Duration) error {
	if !utcDateTime(prop) {
		return errZoneConversionUnsupported
	}
	values := strings.Split(prop.Value, ",")
	for i, raw := range values {
		moved, err := moveUTCWallTime(raw, loc, shift)
		if err != nil {
			return err
		}
		values[i] = moved.Format(eventWallTime)
	}
	prop.Value = strings.Join(values, ",")
	prop.Params.Set(ical.ParamTimezoneID, loc.String())
	return nil
}

func moveUTCWallTime(raw string, loc *time.Location, shift time.Duration) (time.Time, error) {
	original, err := time.Parse(iCalUTC, raw)
	if err != nil {
		return time.Time{}, errZoneConversionUnsupported
	}
	wall := original.Add(shift)
	moved, unique := itip.ResolveWallTime(wall, loc)
	if !unique || moved.Year() < 1 || moved.Year() > 9999 || moved.Format(eventWallTime) != wall.Format(eventWallTime) {
		return time.Time{}, errRepeatWallTime
	}
	return moved, nil
}

func zoneConversionPreview(ctx context.Context, before, after *ical.Calendar, loc *time.Location, wallTime string) (seriesZonePreview, error) {
	preview := seriesZonePreview{TimeZone: loc.String(), WallTime: wallTime}
	var err error
	preview.Before, err = zoneConversionSample(ctx, before)
	if err != nil {
		return preview, err
	}
	preview.After, err = zoneConversionSample(ctx, after)
	return preview, err
}

func zoneConversionSample(ctx context.Context, cal *ical.Calendar) ([]seriesZoneOccurrence, error) {
	master := itip.Master(cal)
	anchor, _, err := itip.Time(cal, master.Props.Get(ical.PropDateTimeStart))
	if err != nil {
		return nil, errZoneConversionUnsupported
	}
	start := clock()
	items, err := occurrences(ctx, cal, master, start, start.AddDate(1, 0, 0))
	if err != nil {
		return nil, errZoneConversionUnsupported
	}
	if len(items) == 0 {
		items, err = occurrences(ctx, cal, master, anchor, anchor.AddDate(1, 0, 0))
		if err != nil {
			return nil, errZoneConversionUnsupported
		}
	}
	sample := make([]seriesZoneOccurrence, 0, min(4, len(items)))
	for _, item := range items[:min(4, len(items))] {
		sample = append(sample, seriesZoneOccurrence{Start: item.start.UTC(), End: item.end.UTC()})
	}
	return sample, nil
}
