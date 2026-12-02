package alpscaldav

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"maps"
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
	// errSplitCopyChanged answers a split whose new event was changed
	// elsewhere before it could be confirmed: both objects stay.
	errSplitCopyChanged = alps.NewHTTPError(http.StatusConflict, "calendar_split_copy_changed")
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
	past = itip.Clone(cal)
	if eventIsAllDay(&ical.Event{Component: master}) {
		if err := normalizeSplitExceptions(past, master); err != nil {
			return nil, nil, nil, errMoveFollowingUnsupported
		}
	}
	future = itip.Clone(past)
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

// Interpret exceptions against the original series and write them in its own
// form, so they keep their dates when either half gets a different rule.
func normalizeSplitExceptions(cal *ical.Calendar, original *ical.Component) error {
	start := original.Props.Get(ical.PropDateTimeStart)
	dayOf := itip.OccurrenceDays(original)
	normalize := func(prop *ical.Prop) error {
		values := strings.Split(prop.Value, ",")
		var form *ical.Prop
		changed := false
		for i, value := range values {
			point := *prop
			point.Value = strings.TrimSpace(value)
			day, err := dayOf(cal, &point)
			if err != nil {
				return err
			}
			form, err = recurrenceProperty(cal, start, day)
			if err != nil {
				return err
			}
			changed = changed || form.Value != point.Value
			values[i] = form.Value
		}
		if changed {
			prop.Value = strings.Join(values, ",")
			prop.SetValueType(form.ValueType())
			prop.Params.Del(ical.ParamTimezoneID)
		}
		return nil
	}
	master := itip.Master(cal)
	for i := range master.Props[ical.PropExceptionDates] {
		if err := normalize(&master.Props[ical.PropExceptionDates][i]); err != nil {
			return err
		}
	}
	for _, event := range cal.Events() {
		if id := event.Props.Get(ical.PropRecurrenceID); id != nil {
			if err := normalize(id); err != nil {
				return err
			}
		}
	}
	return nil
}

func separateSeriesExceptions(cal *ical.Calendar, master *ical.Component, cut time.Time, keepEarlier bool) (bool, error) {
	allDay := eventIsAllDay(&ical.Event{Component: master})
	hasDates := false
	for _, name := range []string{ical.PropRecurrenceDates, ical.PropExceptionDates} {
		var selected []ical.Prop
		for _, prop := range master.Props[name] {
			var values []string
			for _, value := range strings.Split(prop.Value, ",") {
				at, _, err := dateOccurrence(cal, &prop, strings.TrimSpace(value), 0, allDay)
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

// sameSplitCopy allows metadata added by the server and reordering of rule
// fields. The written event properties, alarms and referenced time zone
// definitions must still agree. Comparing the inputs covers the entire
// recurrence, including additional dates beyond the rule.
func sameSplitCopy(ctx context.Context, stored, planned *ical.Calendar) bool {
	if mark, _ := stored.Props.Text(seriesSplitProperty); mark != "" {
		if want, _ := planned.Props.Text(seriesSplitProperty); mark != want {
			return false
		}
	}
	got, want := splitCopyEvents(stored), splitCopyEvents(planned)
	if got == nil || len(want) == 0 || len(got) != len(want) {
		return false
	}
	zones := make(map[string]bool)
	for key, item := range want {
		if ctx.Err() != nil || !sameSplitComponent(got[key], item, true) {
			return false
		}
		collectSplitZones(item, zones)
	}
	for tzid := range zones {
		have, unique := splitZone(stored, tzid)
		written, plannedUnique := splitZone(planned, tzid)
		if !unique || !plannedUnique || !sameSplitComponent(have, written, false) {
			return false
		}
	}
	return true
}

func sameSplitComponent(stored, planned *ical.Component, allowServerMetadata bool) bool {
	if stored == nil || planned == nil {
		return stored == planned
	}
	if stored.Name != planned.Name {
		return false
	}
	for name, props := range planned.Props {
		if !slices.EqualFunc(stored.Props[name], props, sameSplitProperty) {
			return false
		}
	}
	for name, props := range stored.Props {
		if _, written := planned.Props[name]; written || len(props) == 0 {
			continue
		}
		if !allowServerMetadata || (name != ical.PropLastModified && !strings.HasPrefix(name, "X-")) {
			return false
		}
	}
	return slices.EqualFunc(stored.Children, planned.Children, func(have, want *ical.Component) bool {
		return sameSplitComponent(have, want, false)
	})
}

func sameSplitProperty(stored, planned ical.Prop) bool {
	if stored.Name != planned.Name || !maps.EqualFunc(stored.Params, planned.Params, slices.Equal[[]string]) {
		return false
	}
	if stored.Value == planned.Value {
		return true
	}
	if planned.Name != ical.PropRecurrenceRule {
		return false
	}
	have, want := splitRuleFields(stored.Value), splitRuleFields(planned.Value)
	return have != nil && want != nil && maps.Equal(have, want)
}

// Rule field order may change, but duplicate fields are ambiguous.
func splitRuleFields(value string) map[string]string {
	fields := make(map[string]string)
	for _, part := range strings.Split(value, ";") {
		name, val, ok := strings.Cut(part, "=")
		if !ok || name == "" || val == "" || fields[name] != "" {
			return nil
		}
		fields[name] = val
	}
	return fields
}

func collectSplitZones(item *ical.Component, zones map[string]bool) {
	for _, props := range item.Props {
		for _, prop := range props {
			if tzid := prop.Params.Get(ical.ParamTimezoneID); tzid != "" {
				zones[tzid] = true
			}
		}
	}
	for _, child := range item.Children {
		collectSplitZones(child, zones)
	}
}

// A referenced TZID must not have competing VTIMEZONE definitions.
func splitZone(cal *ical.Calendar, tzid string) (*ical.Component, bool) {
	var zone *ical.Component
	for _, child := range cal.Children {
		if child.Name != ical.CompTimezone {
			continue
		}
		if id, _ := child.Props.Text(ical.PropTimezoneID); id == tzid {
			if zone != nil {
				return nil, false
			}
			zone = child
		}
	}
	return zone, true
}

func splitCopyEvents(cal *ical.Calendar) map[string]*ical.Component {
	events := make(map[string]*ical.Component)
	for _, event := range cal.Events() {
		key := itip.UID(event.Component)
		if id := event.Props.Get(ical.PropRecurrenceID); id != nil {
			at, _, err := itip.Time(cal, id)
			if err != nil {
				return nil
			}
			key += "\x00" + at.UTC().Format(time.RFC3339) + "\x00" + strings.ToUpper(id.Params.Get(ical.ParamRange))
		}
		if _, ok := events[key]; ok {
			return nil
		}
		events[key] = event.Component
	}
	return events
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
	createdVersion, createErr := davsave.Create(operation, conn.client, destURL, ical.MIMEType, futureBytes)
	destVersion := createdVersion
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
			if createErr != nil || created == nil || created.Data == nil {
				return Saved{}, errSeriesSplitUnconfirmed
			}
			// The server created the copy but stored it changed, without an
			// ETag (RFC 4791 §5.3.4). Read back the stored version and
			// continue only if it still holds the event as written.
			if !sameSplitCopy(operation, created.Data, future) {
				return Saved{}, errSplitCopyChanged
			}
		}
		destVersion = created.ETag
	}
	if created == nil || !davsave.Strong(destVersion) || !davsave.Same(created.ETag, destVersion) {
		if createErr == nil && davsave.Strong(createdVersion) {
			_ = davsave.Delete(operation, conn.client, destURL, createdVersion, nil)
		}
		return Saved{}, errSeriesSplitUnconfirmed
	}
	newSourceVersion, writeErr := davsave.Put(operation, conn.client, sourceURL, ical.MIMEType, pastBytes, original.ETag)
	storedSource, _ := client.GetCalendarObject(operation, source)
	storedDest, destReadErr := client.GetCalendarObject(operation, destination)
	sourceMoved := matchesMovedCalendar(storedSource, pastBytes) ||
		(writeErr == nil && davsave.Strong(newSourceVersion) && storedSource != nil && davsave.Same(storedSource.ETag, newSourceVersion))
	destPresent := storedDest != nil && davsave.Same(storedDest.ETag, destVersion)
	if destPresent {
		// A successful source PUT that normalized the event can also omit
		// its ETag. Readback can confirm success without authorizing a restore.
		sourceConfirmed := sourceMoved || (writeErr == nil && !davsave.Strong(newSourceVersion) &&
			storedSource != nil && storedSource.Data != nil && sameSplitCopy(operation, storedSource.Data, past))
		if sourceConfirmed {
			return Saved{Path: destination, ETag: destVersion}, nil
		}
	}
	destinationChanged := storedDest != nil && !destPresent || notFound(destReadErr)
	if sourceMoved && destinationChanged && davsave.Strong(storedSource.ETag) {
		// The destination no longer holds the verified tail. Restore the
		// original only over our verified source split.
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
	// Only a strong ETag from the successful creation identifies the
	// version we wrote. A GET after creation may see another client's edit.
	if createErr != nil || !davsave.Strong(createdVersion) {
		return Saved{}, errSeriesSplitUnconfirmed
	}
	// Check for an already-completed deletion if its reply is lost.
	if err := davsave.Delete(operation, conn.client, destURL, createdVersion, nil); err != nil {
		if _, readErr := client.GetCalendarObject(operation, destination); !notFound(readErr) {
			return Saved{}, errSeriesSplitUnconfirmed
		}
	}
	return Saved{}, writeErr
}
