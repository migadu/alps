package alpscaldav

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

const moveSplitProperty = "X-ALPS-MOVE-SPLIT-ID"

var (
	errMoveFollowingUnsupported = alps.NewHTTPError(http.StatusUnprocessableEntity, "this series cannot move selected occurrences")
	errMoveUnconfirmed          = alps.NewHTTPError(http.StatusConflict, "calendar_move_unconfirmed")
)

func movablePersonalSeries(cal *ical.Calendar) *ical.Component {
	master := personalSeries(cal)
	if master == nil || len(master.Props[ical.PropRecurrenceRule]) > 1 || master.Props.Get("EXRULE") != nil {
		return nil
	}
	for _, event := range cal.Events() {
		id := event.Props.Get(ical.PropRecurrenceID)
		if id != nil && id.Params.Get(ical.ParamRange) != "" {
			return nil
		}
	}
	return master
}

// A second calendar object keeps the original UID and recurrence anchor.
// Remove its earlier slots explicitly so that BY rules retain their phase.
// The source needs only a shorter rule and its own exceptions.
func dividePersonalSeries(ctx context.Context, cal *ical.Calendar, master *ical.Component, cut time.Time) (past, future *ical.Calendar, err error) {
	startProp := master.Props.Get(ical.PropDateTimeStart)
	start, _, err := itip.Time(cal, startProp)
	if err != nil {
		return nil, nil, errMoveFollowingUnsupported
	}
	past, future = itip.Clone(cal), itip.Clone(cal)
	pastMaster, futureMaster := itip.Master(past), itip.Master(future)
	var earlierRuleSlots []time.Time
	if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		err := expandRule(ctx, cal, master, rule.Value, start, cut, func(at time.Time) {
			if at.Before(cut) {
				earlierRuleSlots = append(earlierRuleSlots, at)
			}
		})
		if err != nil {
			return nil, nil, errMoveFollowingUnsupported
		}
		if len(earlierRuleSlots) == 0 {
			pastMaster.Props.Del(ical.PropRecurrenceRule)
		} else {
			parts := strings.Split(rule.Value, ";")
			parts = slices.DeleteFunc(parts, func(part string) bool {
				name, _, _ := strings.Cut(part, "=")
				return strings.EqualFold(name, "COUNT") || strings.EqualFold(name, "UNTIL")
			})
			pastMaster.Props.Get(ical.PropRecurrenceRule).Value = strings.Join(append(parts, "COUNT="+strconv.Itoa(len(earlierRuleSlots))), ";")
		}
	}
	hasPastDates, err := separateSeriesExceptions(past, pastMaster, cut, true)
	if err != nil {
		return nil, nil, err
	}
	if _, err := separateSeriesExceptions(future, futureMaster, cut, false); err != nil {
		return nil, nil, err
	}
	if len(earlierRuleSlots) == 0 && !start.Before(cut) && !hasPastDates {
		// The whole object belongs at the destination. Its original MOVE has
		// one atomic write and keeps the original calendar bytes.
		return nil, nil, nil
	}
	if start.Before(cut) {
		earlierRuleSlots = append(earlierRuleSlots, start)
	} else if err := excludeMoveSlots(past, pastMaster, []time.Time{start}); err != nil {
		return nil, nil, err
	}
	if err := excludeMoveSlots(future, futureMaster, earlierRuleSlots); err != nil {
		return nil, nil, err
	}
	return past, future, nil
}

func separateSeriesExceptions(cal *ical.Calendar, master *ical.Component, cut time.Time, keepEarlier bool) (bool, error) {
	hasDates := false
	for _, name := range []string{ical.PropRecurrenceDates, ical.PropExceptionDates} {
		var selected []ical.Prop
		for _, prop := range master.Props[name] {
			var values []string
			for _, value := range strings.Split(prop.Value, ",") {
				at, _, err := dateOccurrence(cal, &prop, strings.TrimSpace(value), 0)
				if err != nil {
					return false, errMoveFollowingUnsupported
				}
				if at.Before(cut) == keepEarlier {
					values = append(values, value)
				}
			}
			if len(values) > 0 {
				prop.Value = strings.Join(values, ",")
				selected = append(selected, prop)
			}
		}
		master.Props.Del(name)
		if len(selected) > 0 {
			master.Props[name] = selected
			hasDates = hasDates || name == ical.PropRecurrenceDates
		}
	}
	kept := cal.Children[:0]
	for _, item := range cal.Children {
		id := item.Props.Get(ical.PropRecurrenceID)
		if item.Name == ical.CompEvent && id != nil {
			at, _, err := itip.Time(cal, id)
			if err != nil {
				return false, errMoveFollowingUnsupported
			}
			if at.Before(cut) != keepEarlier {
				continue
			}
			hasDates = true
		}
		kept = append(kept, item)
	}
	cal.Children = kept
	return hasDates, nil
}

func excludeMoveSlots(cal *ical.Calendar, master *ical.Component, slots []time.Time) error {
	if len(slots) == 0 {
		return nil
	}
	start := master.Props.Get(ical.PropDateTimeStart)
	slices.SortFunc(slots, time.Time.Compare)
	var added *ical.Prop
	var values []string
	for _, at := range slices.CompactFunc(slots, time.Time.Equal) {
		date, err := recurrenceProperty(cal, start, at)
		if err != nil {
			return errMoveFollowingUnsupported
		}
		if added == nil {
			added = date
		}
		values = append(values, date.Value)
	}
	added.Name = ical.PropExceptionDates
	added.Value = strings.Join(values, ",")
	master.Props[added.Name] = append(master.Props[added.Name], *added)
	return nil
}

func moveCalendarBytes(calendar *ical.Calendar) ([]byte, error) {
	var buffer bytes.Buffer
	err := ical.NewEncoder(&buffer).Encode(calendar)
	return buffer.Bytes(), err
}

func matchesMovedCalendar(stored *caldav.CalendarObject, planned []byte) bool {
	if stored == nil || stored.Data == nil {
		return false
	}
	body, err := moveCalendarBytes(stored.Data)
	return err == nil && bytes.Equal(body, planned)
}

func definiteDAVRefusal(err error) bool {
	var refusal *davsave.StatusError
	return errors.Is(err, davsave.ErrConflict) || (errors.As(err, &refusal) && refusal.Code/100 == 4)
}

func (p *plugin) movePersonalSuffix(ctx *alps.Context, client *caldav.Client, original *caldav.CalendarObject,
	source, destination, key string, past, future *ical.Calendar) error {
	mark := fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join([]string{source, destination, original.ETag, key}, "\x00"))))
	past.Props.SetText(moveSplitProperty, mark)
	future.Props.SetText(moveSplitProperty, mark)
	before, err := moveCalendarBytes(original.Data)
	if err != nil {
		return err
	}
	pastBytes, err := moveCalendarBytes(past)
	if err != nil {
		return err
	}
	futureBytes, err := moveCalendarBytes(future)
	if err != nil {
		return err
	}
	request := ctx.Request.Context()
	if err := request.Err(); err != nil {
		return err
	}
	// A browser that leaves during a move must not interrupt cleanup after
	// either write. Bound the detached write and verification phase.
	operation, cancel := context.WithTimeout(context.WithoutCancel(request), 15*time.Second)
	defer cancel()
	conn := p.requestConnection(ctx)
	sourceURL := davsave.URL(conn.url, source)
	destURL := davsave.URL(conn.url, destination)
	defer p.reports.invalidate(conn.cacheKey, source)
	defer p.reports.invalidate(conn.cacheKey, destination)
	destVersion, createErr := davsave.Create(operation, conn.client, destURL, ical.MIMEType, futureBytes)
	if createErr != nil && !errors.Is(createErr, davsave.ErrConflict) && definiteDAVRefusal(createErr) {
		return moveRequestError(createErr)
	}
	created, _ := client.GetCalendarObject(operation, destination)
	if createErr != nil || !davsave.Strong(destVersion) {
		// The operation marker distinguishes a successful retry from an
		// independently created copy, including when a response was lost.
		if !matchesMovedCalendar(created, futureBytes) {
			if errors.Is(createErr, davsave.ErrConflict) {
				return moveRequestError(createErr)
			}
			return errMoveUnconfirmed
		}
		destVersion = created.ETag
	}
	if created == nil || !davsave.Strong(destVersion) || !davsave.Same(created.ETag, destVersion) {
		if createErr == nil && davsave.Strong(destVersion) {
			_ = davsave.Delete(operation, conn.client, destURL, destVersion, nil)
		}
		return errMoveUnconfirmed
	}
	newSourceVersion, writeErr := davsave.Put(operation, conn.client, sourceURL, ical.MIMEType, pastBytes, original.ETag)
	storedSource, _ := client.GetCalendarObject(operation, source)
	storedDest, destReadErr := client.GetCalendarObject(operation, destination)
	sourceMoved := matchesMovedCalendar(storedSource, pastBytes) ||
		(writeErr == nil && davsave.Strong(newSourceVersion) && storedSource != nil && davsave.Same(storedSource.ETag, newSourceVersion))
	destPresent := storedDest != nil && davsave.Same(storedDest.ETag, destVersion)
	if sourceMoved && destPresent {
		return ctx.JSON(http.StatusOK, Saved{Path: destination, ETag: destVersion})
	}
	var destinationMark string
	if storedDest != nil && storedDest.Data != nil {
		destinationMark, _ = storedDest.Data.Props.Text(moveSplitProperty)
	}
	destGone := notFound(destReadErr) || (storedDest != nil && destinationMark != mark)
	if sourceMoved && destGone && davsave.Strong(storedSource.ETag) {
		// The destination can disappear or be replaced during the source
		// update. Restore the original only over our verified source split.
		_, _ = davsave.Put(operation, conn.client, sourceURL, ical.MIMEType, before, storedSource.ETag)
		return errMoveUnconfirmed
	}
	if storedSource == nil || storedSource.Data == nil || (!davsave.Same(storedSource.ETag, original.ETag) && !definiteDAVRefusal(writeErr)) {
		return errMoveUnconfirmed
	}
	currentMark, _ := storedSource.Data.Props.Text(moveSplitProperty)
	if currentMark == mark {
		return errMoveUnconfirmed
	}
	if writeErr == nil {
		return errMoveUnconfirmed
	}
	// A conditional rollback can never delete a copy that another client
	// changed. Check for an already-completed deletion if its reply is lost.
	if err := davsave.Delete(operation, conn.client, destURL, destVersion, nil); err != nil {
		if _, readErr := client.GetCalendarObject(operation, destination); !notFound(readErr) {
			return errMoveUnconfirmed
		}
	}
	return moveRequestError(writeErr)
}
