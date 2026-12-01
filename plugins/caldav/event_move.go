package alpscaldav

import (
	"errors"
	"fmt"
	"net/http"
	"path"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
)

func (p *plugin) moveEvent(ctx *alps.Context) error {
	var req struct {
		CalendarPath string `json:"calendarPath"`
		ETag         string `json:"etag"`
		RecurrenceID string `json:"recurrenceId"`
	}
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	if !davsave.Strong(req.ETag) {
		return alps.NewHTTPError(http.StatusPreconditionRequired, "moving an event requires a strong event version")
	}
	source, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	c, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	source, err = requireCalendarObjectPath(source, calendars)
	if err != nil {
		return err
	}
	target, err := requireCalendarPath(req.CalendarPath, calendars)
	if err != nil {
		return err
	}
	if normalizeDAVPath(calendarHolding(source, calendars)) == target {
		return alps.NewHTTPError(http.StatusBadRequest, "the event is already in this calendar")
	}
	for _, calendar := range calendars {
		if normalizeDAVPath(calendar.Path) == target && !holdsComponent(calendar, ical.CompEvent) {
			return alps.NewHTTPError(http.StatusBadRequest, "the destination calendar does not accept events")
		}
	}
	co, err := c.GetCalendarObject(ctx.Request.Context(), source)
	if err != nil {
		if notFound(err) {
			return errGone
		}
		return fmt.Errorf("failed to read CalDAV event: %w", err)
	}
	if co.ReadOnly {
		return errCalendarReadOnly
	}
	if !davsave.Same(req.ETag, co.ETag) {
		return errChangedElsewhere
	}
	master := itip.Master(co.Data)
	if master == nil || master.Name != ical.CompEvent {
		return alps.NewHTTPError(http.StatusBadRequest, "the calendar object is not an event")
	}
	destination := path.Join(target, path.Base(source))
	if req.RecurrenceID != "" {
		if movablePersonalSeries(co.Data) == nil {
			return errMoveFollowingUnsupported
		}
		_, _, id, err := findOccurrence(ctx.Request.Context(), co.Data, master, req.RecurrenceID)
		if err != nil {
			return err
		}
		cut, _, err := itip.Time(co.Data, id)
		if err != nil {
			return errMoveFollowingUnsupported
		}
		past, future, earlier, err := dividePersonalSeries(ctx.Request.Context(), co.Data, master, cut)
		if err != nil {
			return err
		}
		if past != nil {
			// The destination retains the original anchor so BY rules stay in phase.
			if err := excludeMoveSlots(future, itip.Master(future), earlier); err != nil {
				return err
			}
			saved, err := p.writePersonalSeriesSplit(ctx, c, co, source, destination, req.RecurrenceID, past, future)
			if errors.Is(err, errSeriesSplitUnconfirmed) {
				return errMoveUnconfirmed
			}
			if errors.Is(err, errSplitCopyChanged) {
				return err
			}
			if err != nil {
				return moveRequestError(err)
			}
			return ctx.JSON(http.StatusOK, saved)
		}
	}

	// A calendar-to-calendar MOVE preserves the object bytes and does no
	// scheduling operation (RFC 6638 §3.2.3.4).
	conn := p.requestConnection(ctx)
	endpoint := *conn.url
	endpoint.User = nil
	err = davsave.Move(ctx.Request.Context(), p.httpClient(ctx), davsave.URL(&endpoint, source), davsave.URL(&endpoint, destination), co.ETag)
	if err != nil {
		return moveRequestError(err)
	}
	p.reports.invalidate(conn.cacheKey, source)
	p.reports.invalidate(conn.cacheKey, destination)
	return ctx.JSON(http.StatusOK, Saved{Path: destination})
}

func moveRequestError(err error) error {
	if errors.Is(err, davsave.ErrConflict) {
		return alps.NewHTTPError(http.StatusPreconditionFailed, "the event changed or the destination is occupied")
	}
	var refused *davsave.StatusError
	if errors.As(err, &refused) {
		switch refused.Code {
		case http.StatusNotFound:
			return errGone
		case http.StatusMethodNotAllowed, http.StatusNotImplemented:
			return alps.NewHTTPError(http.StatusNotImplemented, "the calendar server does not support moving this event")
		case http.StatusForbidden, http.StatusConflict, http.StatusLocked:
			return alps.NewHTTPError(refused.Code, "the calendar server refused the move")
		}
	}
	return fmt.Errorf("failed to move CalDAV event: %w", err)
}
