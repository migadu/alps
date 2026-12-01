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

const seriesSplitProperty = "X-ALPS-MOVE-SPLIT-ID"

var (
	errMoveFollowingUnsupported = alps.NewHTTPError(http.StatusUnprocessableEntity, "this series cannot move selected occurrences")
	errMoveUnconfirmed          = alps.NewHTTPError(http.StatusConflict, "calendar_move_unconfirmed")
	errSeriesSplitUnconfirmed   = errors.New("calendar split could not be confirmed")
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

// Partition the original rule and exceptions by recurrence ID. Return the
// earlier rule slots for callers that keep the original recurrence anchor.
func dividePersonalSeries(ctx context.Context, cal *ical.Calendar, master *ical.Component, cut time.Time) (past, future *ical.Calendar, earlierRuleSlots []time.Time, err error) {
	startProp := master.Props.Get(ical.PropDateTimeStart)
	start, _, err := itip.Time(cal, startProp)
	if err != nil {
		return nil, nil, nil, errMoveFollowingUnsupported
	}
	past, future = itip.Clone(cal), itip.Clone(cal)
	pastMaster, futureMaster := itip.Master(past), itip.Master(future)
	if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		err := expandRule(ctx, cal, master, rule.Value, start, cut, func(at time.Time) bool {
			if at.Before(cut) {
				earlierRuleSlots = append(earlierRuleSlots, at)
			}
			return true
		})
		if err != nil {
			return nil, nil, nil, errMoveFollowingUnsupported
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
		return nil, nil, nil, err
	}
	if _, err := separateSeriesExceptions(future, futureMaster, cut, false); err != nil {
		return nil, nil, nil, err
	}
	if len(earlierRuleSlots) == 0 && !start.Before(cut) && !hasPastDates {
		return nil, future, nil, nil
	}
	if start.Before(cut) {
		earlierRuleSlots = append(earlierRuleSlots, start)
	} else if err := excludeMoveSlots(past, pastMaster, []time.Time{start}); err != nil {
		return nil, nil, nil, err
	}
	return past, future, earlierRuleSlots, nil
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

func (p *plugin) writePersonalSeriesSplit(ctx *alps.Context, client *caldav.Client, original *caldav.CalendarObject,
	source, destination, key string, past, future *ical.Calendar) (Saved, error) {
	mark := fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join([]string{source, destination, original.ETag, key}, "\x00"))))
	past.Props.SetText(seriesSplitProperty, mark)
	future.Props.SetText(seriesSplitProperty, mark)
	before, err := moveCalendarBytes(original.Data)
	if err != nil {
		return Saved{}, err
	}
	pastBytes, err := moveCalendarBytes(past)
	if err != nil {
		return Saved{}, err
	}
	futureBytes, err := moveCalendarBytes(future)
	if err != nil {
		return Saved{}, err
	}
	request := ctx.Request.Context()
	if err := request.Err(); err != nil {
		return Saved{}, err
	}
	// A browser that leaves during a split must not interrupt cleanup after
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
		return Saved{}, createErr
	}
	created, _ := client.GetCalendarObject(operation, destination)
	if createErr != nil || !davsave.Strong(destVersion) {
		// The operation marker distinguishes a successful retry from an
		// independently created copy, including when a response was lost.
		if !matchesMovedCalendar(created, futureBytes) {
			if errors.Is(createErr, davsave.ErrConflict) {
				return Saved{}, createErr
			}
			if createErr == nil && created != nil && created.Data != nil && davsave.Strong(created.ETag) &&
				itip.UID(itip.Master(created.Data)) == itip.UID(itip.Master(future)) {
				// The server created the copy but stored it modified, without
				// an ETag (RFC 4791 §5.3.4). Whether it still holds every later
				// occurrence is unknown, so the source is not shortened. Remove
				// the copy at the version read, or the later occurrences would
				// stay in both calendars and a retry would find it occupied.
				_ = davsave.Delete(operation, conn.client, destURL, created.ETag, nil)
			}
			return Saved{}, errSeriesSplitUnconfirmed
		}
		destVersion = created.ETag
	}
	if created == nil || !davsave.Strong(destVersion) || !davsave.Same(created.ETag, destVersion) {
		if createErr == nil && davsave.Strong(destVersion) {
			_ = davsave.Delete(operation, conn.client, destURL, destVersion, nil)
		}
		return Saved{}, errSeriesSplitUnconfirmed
	}
	newSourceVersion, writeErr := davsave.Put(operation, conn.client, sourceURL, ical.MIMEType, pastBytes, original.ETag)
	storedSource, _ := client.GetCalendarObject(operation, source)
	storedDest, destReadErr := client.GetCalendarObject(operation, destination)
	sourceMoved := matchesMovedCalendar(storedSource, pastBytes) ||
		(writeErr == nil && davsave.Strong(newSourceVersion) && storedSource != nil && davsave.Same(storedSource.ETag, newSourceVersion))
	destPresent := storedDest != nil && davsave.Same(storedDest.ETag, destVersion)
	if sourceMoved && destPresent {
		return Saved{Path: destination, ETag: destVersion}, nil
	}
	var destinationMark string
	if storedDest != nil && storedDest.Data != nil {
		destinationMark, _ = storedDest.Data.Props.Text(seriesSplitProperty)
	}
	destGone := notFound(destReadErr) || (storedDest != nil && destinationMark != mark)
	if sourceMoved && destGone && davsave.Strong(storedSource.ETag) {
		// The destination can disappear or be replaced during the source
		// update. Restore the original only over our verified source split.
		_, _ = davsave.Put(operation, conn.client, sourceURL, ical.MIMEType, before, storedSource.ETag)
		return Saved{}, errSeriesSplitUnconfirmed
	}
	if storedSource == nil || storedSource.Data == nil || (!davsave.Same(storedSource.ETag, original.ETag) && !definiteDAVRefusal(writeErr)) {
		return Saved{}, errSeriesSplitUnconfirmed
	}
	currentMark, _ := storedSource.Data.Props.Text(seriesSplitProperty)
	if currentMark == mark {
		return Saved{}, errSeriesSplitUnconfirmed
	}
	if writeErr == nil {
		return Saved{}, errSeriesSplitUnconfirmed
	}
	// A conditional rollback can never delete a copy that another client
	// changed. Check for an already-completed deletion if its reply is lost.
	if err := davsave.Delete(operation, conn.client, destURL, destVersion, nil); err != nil {
		if _, readErr := client.GetCalendarObject(operation, destination); !notFound(readErr) {
			return Saved{}, errSeriesSplitUnconfirmed
		}
	}
	return Saved{}, writeErr
}
