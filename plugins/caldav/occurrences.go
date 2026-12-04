package alpscaldav

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
)

const (
	eventWallTime = "20060102T150405"
	wireWallTime  = "2006-01-02T15:04:05"
	maxRuleSteps  = 250_000
)

type eventOccurrence struct {
	item       *ical.Component
	key        string
	original   time.Time
	start, end time.Time
	// override is item's RECURRENCE-ID when this is the occurrence that item
	// detaches, and nil for one the series or a range of it generates.
	override *ical.Prop
}

type eventOverride struct {
	eventOccurrence
	slot          time.Time
	cancelled     bool
	thisAndFuture bool
	// shift moves the later occurrences of a range as it moved its own.
	shift slotShift
}

// slotShift moves occurrences by the calendar days and clock time one of them
// moved in the series' time zone. A zoned rule repeats at the same local time
// across a change of UTC offset (RFC 5545 §3.8.5.3), so the occurrences a
// range moves keep their local time too: a Saturday 09:00 series moved to
// Sunday stays at 09:00 on the Sunday the clocks change. Floating, UTC and
// all-day times have no offset to change, and move by the exact difference.
type slotShift struct {
	cal   *ical.Calendar
	zone  *ical.Prop
	days  int
	clock time.Duration
	exact time.Duration
}

// newSlotShift measures the move from one start to another in the zone of
// the series' DTSTART.
func newSlotShift(cal *ical.Calendar, seriesStart *ical.Prop, from, to time.Time) slotShift {
	shift := slotShift{exact: to.Sub(from)}
	if seriesStart == nil || seriesStart.Params.Get(ical.ParamTimezoneID) == "" || len(strings.TrimSpace(seriesStart.Value)) != len(eventWallTime) {
		return shift
	}
	before, ok := wallClock(cal, seriesStart, from)
	after, ok2 := wallClock(cal, seriesStart, to)
	if !ok || !ok2 {
		return shift
	}
	shift.cal, shift.zone = cal, seriesStart
	shift.days = int(dateOf(after).Sub(dateOf(before)) / (24 * time.Hour))
	shift.clock = after.Sub(dateOf(after)) - before.Sub(dateOf(before))
	return shift
}

func (s slotShift) apply(at time.Time) time.Time {
	if s.zone == nil || s.days == 0 && s.clock == 0 {
		return at.Add(s.exact)
	}
	if wall, ok := wallClock(s.cal, s.zone, at); ok {
		point := *s.zone
		point.Value = wall.AddDate(0, 0, s.days).Add(s.clock).Format(eventWallTime)
		if moved, _, err := itip.Time(s.cal, &point); err == nil {
			return moved
		}
	}
	return at.Add(s.exact)
}

// wallClock reads an instant as the clock time in a property's zone, with
// that clock time's fields in UTC.
func wallClock(cal *ical.Calendar, zone *ical.Prop, at time.Time) (time.Time, bool) {
	local, ok := itip.ZonedTime(cal, at, zone.Params.Get(ical.ParamTimezoneID))
	if !ok {
		return time.Time{}, false
	}
	return time.Date(local.Year(), local.Month(), local.Day(), local.Hour(), local.Minute(), local.Second(), 0, time.UTC), true
}

// shiftLeeway bounds how far a shift kept in local time can differ from the
// exact one, a change of UTC offset, where a window is estimated from it.
const shiftLeeway = 24 * time.Hour

// occurrenceKey is the original slot within a calendar object. It stays the
// same if this occurrence is moved. DATE and floating values have no offset.
func occurrenceKey(start time.Time, allDay, floating bool) string {
	if allDay {
		return start.Format(time.DateOnly)
	}
	return eventTimeString(start, floating)
}

// occurrenceIdentityReader reads occurrence IDs and exclusions in the form
// their series uses. It remembers an all-day series' days and keeps the
// clock fields of a floating series.
func occurrenceIdentityReader(master *ical.Component, allDay, floating bool) func(*ical.Calendar, *ical.Prop) (time.Time, bool, error) {
	if allDay {
		dayOf := itip.OccurrenceDays(master)
		return func(cal *ical.Calendar, prop *ical.Prop) (time.Time, bool, error) {
			day, err := dayOf(cal, prop)
			return day, true, err
		}
	}
	if floating {
		return func(_ *ical.Calendar, prop *ical.Prop) (time.Time, bool, error) {
			return itip.FloatingOccurrenceTime(prop)
		}
	}
	return itip.Time
}

func floatingTime(property *ical.Prop) bool {
	return property != nil && property.Params.Get(ical.ParamTimezoneID) == "" &&
		len(strings.TrimSpace(property.Value)) == len(eventWallTime)
}

func eventTimeString(value time.Time, floating bool) string {
	if floating {
		return value.Format(wireWallTime)
	}
	return value.UTC().Format(time.RFC3339)
}

func isRecurringEvent(cal *ical.Calendar, master *ical.Component) bool {
	return master.Props.Get(ical.PropRecurrenceRule) != nil ||
		len(master.Props[ical.PropRecurrenceDates]) != 0 ||
		len(master.Props[ical.PropExceptionDates]) != 0 ||
		master.Props.Get(ical.PropRecurrenceID) != nil || len(cal.Events()) > 1
}

func occurrences(ctx context.Context, cal *ical.Calendar, master *ical.Component, from, until time.Time) ([]eventOccurrence, error) {
	baseStart, baseEnd, _, ok := itemTimes(cal, master)
	if !ok {
		return nil, fmt.Errorf("invalid event times")
	}
	event := ical.Event{Component: master}
	allDay := eventIsAllDay(&event)
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	length := baseEnd.Sub(baseStart)
	overrides, err := eventOverrides(cal, allDay, floating)
	if err != nil {
		return nil, err
	}
	var ranges []eventOverride
	earliest, latest := from.Add(-length), until
	for _, override := range overrides {
		if !override.thisAndFuture {
			continue
		}
		ranges = append(ranges, override)
		if !override.cancelled {
			shift := override.shift.exact
			if first := from.Add(-shift).Add(-override.end.Sub(override.start)).Add(-shiftLeeway); first.Before(earliest) {
				earliest = first
			}
			if last := until.Add(-shift).Add(shiftLeeway); last.After(latest) {
				latest = last
			}
		}
	}
	slots := make(map[string]eventOccurrence)
	excluded := make(map[string]bool)
	if master.Props.Get(ical.PropRecurrenceID) == nil {
		add := func(start, end time.Time) {
			occ := occurrenceInRange(master, occurrenceKey(start, allDay, floating), start, end, ranges)
			if occ.item != nil && eventOverlaps(occ.start, occ.end, from, until) {
				slots[occ.key] = occ
			}
		}
		if err := recurrenceSlots(ctx, cal, master, baseStart, baseEnd, earliest, latest, add); err != nil {
			return nil, err
		}
		if err := eachExclusion(cal, master, func(when time.Time) {
			key := occurrenceKey(when, allDay, floating)
			excluded[key] = true
			delete(slots, key)
		}); err != nil {
			return nil, err
		}
	}

	for _, override := range overrides {
		delete(slots, override.key)
		// The first day of a change from a day on can be cancelled on its own.
		// The change still governs the later occurrences.
		if !override.cancelled && !(override.thisAndFuture && excluded[override.key]) &&
			eventOverlaps(override.start, override.end, from, until) {
			slots[override.key] = override.eventOccurrence
		}
	}
	out := slices.Collect(maps.Values(slots))
	slices.SortFunc(out, func(a, b eventOccurrence) int {
		if n := a.start.Compare(b.start); n != 0 {
			return n
		}
		return cmp.Compare(a.key, b.key)
	})
	return out, nil
}

// Each range takes effect after its original slot, up to the next range.
// The anchor itself is a detached occurrence and is applied separately.
func occurrenceInRange(master *ical.Component, key string, start, end time.Time, ranges []eventOverride) eventOccurrence {
	n, _ := slices.BinarySearchFunc(ranges, start, func(o eventOverride, t time.Time) int {
		return o.slot.Compare(t)
	})
	if n == 0 {
		return eventOccurrence{item: master, key: key, original: start, start: start, end: end}
	}
	o := ranges[n-1]
	if o.cancelled {
		return eventOccurrence{}
	}
	moved := o.shift.apply(start)
	return eventOccurrence{item: o.item, key: key, original: start, start: moved, end: moved.Add(o.end.Sub(o.start))}
}

func explicitOccurrenceDates(cal *ical.Calendar, master *ical.Component, length time.Duration, add func(time.Time, time.Time)) error {
	allDay := eventIsAllDay(&ical.Event{Component: master})
	for _, property := range master.Props[ical.PropRecurrenceDates] {
		for _, value := range strings.Split(property.Value, ",") {
			start, end, err := dateOccurrence(cal, &property, strings.TrimSpace(value), length, allDay)
			if err != nil {
				return fmt.Errorf("RDATE: %w", err)
			}
			add(start, end)
		}
	}
	return nil
}

// eventOverrides keys each RECURRENCE-ID in the series' own form, as an EXDATE
// is keyed, so that an occurrence of a floating series that another app moved
// under a UTC slot takes the place of that slot.
func eventOverrides(cal *ical.Calendar, allDay, floating bool) ([]eventOverride, error) {
	var overrides []eventOverride
	var seriesStart *ical.Prop
	series := itip.Master(cal)
	if series != nil && series.Props.Get(ical.PropRecurrenceID) == nil {
		seriesStart = series.Props.Get(ical.PropDateTimeStart)
	}
	readIdentity := occurrenceIdentityReader(series, allDay, floating)
	for _, item := range cal.Events() {
		id := item.Props.Get(ical.PropRecurrenceID)
		if id == nil {
			continue
		}
		original, isDate, err := readIdentity(cal, id)
		if err != nil {
			return nil, fmt.Errorf("RECURRENCE-ID: %w", err)
		}
		key := occurrenceKey(original, isDate || allDay, floating)
		status, _ := item.Props.Text(ical.PropStatus)
		start, end, _, ok := itemTimes(cal, item.Component)
		cancelled := strings.EqualFold(status, "CANCELLED")
		if ok || cancelled {
			override := eventOverride{
				eventOccurrence: eventOccurrence{item: item.Component, key: key, original: original, start: start, end: end, override: id},
				slot:            original,
				cancelled:       cancelled,
				thisAndFuture:   strings.EqualFold(id.Params.Get(ical.ParamRange), "THISANDFUTURE"),
			}
			if override.thisAndFuture && ok {
				override.shift = newSlotShift(cal, seriesStart, original, start)
			}
			overrides = append(overrides, override)
		}
	}
	slices.SortStableFunc(overrides, func(a, b eventOverride) int { return a.slot.Compare(b.slot) })
	return overrides, nil
}

func recurrenceSlots(ctx context.Context, cal *ical.Calendar, master *ical.Component, baseStart, baseEnd, from, until time.Time, add func(time.Time, time.Time)) error {
	length := baseEnd.Sub(baseStart)
	add(baseStart, baseEnd)
	if rule := master.Props.Get(ical.PropRecurrenceRule); rule != nil {
		if err := expandRule(ctx, cal, master, rule.Value, from, until, func(start time.Time) bool {
			add(start, start.Add(length))
			return true
		}); err != nil {
			return err
		}
	}
	return explicitOccurrenceDates(cal, master, length, add)
}

func eachExclusion(cal *ical.Calendar, master *ical.Component, visit func(time.Time)) error {
	allDay := eventIsAllDay(&ical.Event{Component: master})
	floating := floatingTime(master.Props.Get(ical.PropDateTimeStart))
	readIdentity := occurrenceIdentityReader(master, allDay, floating)
	for _, property := range master.Props[ical.PropExceptionDates] {
		for _, value := range strings.Split(property.Value, ",") {
			point := property
			point.Value = strings.TrimSpace(value)
			when, _, err := readIdentity(cal, &point)
			if err != nil {
				return fmt.Errorf("EXDATE: %w", err)
			}
			visit(when)
		}
	}
	return nil
}

// An instant event belongs to the view whose half-open range contains it.
// An event that takes time belongs to every view it overlaps.
func eventOverlaps(start, end, from, until time.Time) bool {
	return start.Before(until) && (end.After(from) || start.Equal(end) && !start.Before(from))
}

// ruleStart is the start a series' rule is read from: in a time zone, the
// wall time of DTSTART on that zone's clock, written as UTC, and otherwise
// DTSTART itself.
func ruleStart(cal *ical.Calendar, master *ical.Component) (time.Time, error) {
	start := master.Props.Get(ical.PropDateTimeStart)
	if start == nil {
		return time.Time{}, fmt.Errorf("missing DTSTART")
	}
	if start.Params.Get(ical.ParamTimezoneID) == "" {
		at, _, err := itip.Time(cal, start)
		return at, err
	}
	return time.Parse(eventWallTime, strings.TrimSpace(start.Value))
}

// visit returns false once the caller has enough occurrences.
func expandRule(ctx context.Context, cal *ical.Calendar, master *ical.Component, value string, from, until time.Time, visit func(time.Time) bool) error {
	start := master.Props.Get(ical.PropDateTimeStart)
	tzid := start.Params.Get(ical.ParamTimezoneID)
	wallStart, err := ruleStart(cal, master)
	if err != nil {
		return err
	}
	options, err := itip.RecurrenceRule(value, wallStart.UTC())
	if errors.Is(err, itip.ErrRuleReachesNoDate) {
		// Its times never come round from the series start.
		return nil
	} else if err != nil {
		return err
	}
	asDailyRule(options)
	deadline := options.Until
	count := options.Count
	if tzid != "" {
		// Generate local dates and times independently of their changing UTC
		// offsets. Resolve each wall time through the original TZID later.
		// RFC 5545 counts only real dates and times and gives zoned UNTIL
		// as a UTC instant. Give the wall time iterator room on either
		// side of such a UTC boundary for the UTC offset.
		if !deadline.IsZero() {
			options.Until = deadline.Add(24 * time.Hour)
		}
		options.Count = 0
	}
	limit := until.UTC()
	firstWall := from.UTC()
	if tzid != "" {
		limit = limit.Add(24 * time.Hour)
		firstWall = firstWall.Add(-24 * time.Hour)
	}
	if count == 0 {
		// A rule without COUNT gives the same dates from any of its periods
		// on, so it starts near the window instead of at DTSTART on every
		// listing. A COUNT counts from DTSTART.
		startNear(options, firstWall)
	}
	// maxRuleSteps counts only the dates the library gives. To give them it
	// goes through every period from the start of the walk, and every
	// BYSETPOS position in each, whether or not they give a date. A rule read
	// from DTSTART, as one with COUNT is, can take a long way to the window,
	// so that is bounded too.
	walkStart := options.Dtstart
	// The rule library looks for a rule's next date up to the year 9999,
	// and without UNTIL it ends the rule about 292 years after its start.
	// The calendar repeats every 400 years, weekdays included: the rule is
	// read whole cycles later, as near the year 9999 as the window allows,
	// and each date moved back. A rule that reaches no date is then given
	// up after at most a cycle and the window.
	latest := limit
	if options.Dtstart.After(latest) {
		latest = options.Dtstart
	}
	years := 0
	// Easter dates use the actual year, across Gregorian calendar cycles.
	if len(options.Byeaster) == 0 {
		years = max(lastRecurrenceDate.Year()-latest.Year(), 0) / calendarCycle * calendarCycle
	}
	options.Dtstart = options.Dtstart.AddDate(years, 0, 0)
	if options.Until.IsZero() {
		options.Until = lastRecurrenceDate
	} else {
		options.Until = options.Until.AddDate(years, 0, 0)
	}
	rule, err := itip.NewRule(*options)
	if err != nil {
		return err
	}
	// A rule with BYSETPOS is read only when it can give a date before the
	// limit.
	if !reachesBefore(*options, limit.AddDate(years, 0, 0)) {
		return ctx.Err()
	}
	next := rule.Iterator()
	work := func(wall time.Time) int64 { return ruleWork(options, walkStart, wall) }
	var walk *dayWalk
	if options.Freq > rrule.DAILY {
		// A rule that repeats within a day is read a day at a time: from
		// the window's first day when it has no COUNT, as other rules are
		// read from near the window, and otherwise from DTSTART.
		from := options.Dtstart
		if count == 0 {
			from = firstWall.AddDate(years, 0, 0)
		}
		if walk, err = walkByDay(*options, from); err != nil {
			return err
		}
		next = walk.nextDate
		work = func(time.Time) int64 { return walk.work() }
	}
	for step, valid := 0, 0; step < maxRuleSteps; step++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		wall, ok := next()
		if !ok {
			if walk != nil && walk.over && walk.day.AddDate(-years, 0, 0).Before(limit) {
				return fmt.Errorf("recurrence exceeds %d days of rule periods in the requested range", maxRuleWork)
			}
			return nil
		}
		if wall = wall.AddDate(-years, 0, 0); !wall.Before(limit) {
			return nil
		}
		if work(wall) > maxRuleWork {
			return fmt.Errorf("recurrence exceeds %d days of rule periods in the requested range", maxRuleWork)
		}
		if count == 0 && wall.Before(firstWall) {
			continue
		}
		at := wall
		if tzid != "" {
			point := *start
			point.Value = wall.Format(eventWallTime)
			at, _, err = itip.Time(cal, &point)
			if err != nil {
				return err
			}
			// A rule skips wall times lost when the clock jumps forward.
			// Preserve the original DTSTART, which does not come from here.
			if local, ok := itip.ZonedTime(cal, at, tzid); ok && local.Format(eventWallTime) != point.Value && !wall.Equal(wallStart) {
				continue
			}
			if !deadline.IsZero() && at.After(deadline) {
				return nil
			}
		}
		if !at.Before(from) && !visit(at) {
			return nil
		}
		valid++
		if count > 0 && valid == count {
			return nil
		}
	}
	return fmt.Errorf("recurrence exceeds %d rule steps in the requested range", maxRuleSteps)
}

// reachesBefore reports whether a rule can give a date before limit, as far
// as its BYSETPOS positions tell; a rule without them is taken to. BYSETPOS
// picks among the dates each period of the rule gives without it, so where
// the rule without BYSETPOS and COUNT gives no date, neither does the rule.
// A stretch without one is read here at the cost of the rule without
// positions.
func reachesBefore(options rrule.ROption, limit time.Time) bool {
	if len(options.Bysetpos) == 0 {
		return true
	}
	options.Bysetpos, options.Count = nil, 0
	rule, err := itip.NewRule(options)
	if err != nil {
		return true
	}
	at, ok := rule.Iterator()()
	return ok && at.Before(limit)
}

// calendarCycle is how often the Gregorian calendar repeats in years: 146,097
// days, 20,871 weeks.
const calendarCycle = 400

// ruleCycle is how many years a rule's dates take to come round to the same
// days: as many cycles of the calendar as its interval needs to step onto
// the start of one. A rule with an Easter offset has none here, since its
// dates follow Easter rather than the calendar, nor one that comes round
// only after the year 9999.
func ruleCycle(options *rrule.ROption) (years int, ok bool) {
	var periods int64 // in a cycle of the calendar
	switch options.Freq {
	case rrule.YEARLY:
		periods = calendarCycle
	case rrule.MONTHLY:
		periods = 12 * calendarCycle
	case rrule.WEEKLY:
		periods = 20871
	case rrule.DAILY:
		periods = 146097
	case rrule.HOURLY:
		periods = 146097 * 24
	case rrule.MINUTELY:
		periods = 146097 * 1440
	case rrule.SECONDLY:
		periods = 146097 * 86400
	default:
		return 0, false
	}
	if len(options.Byeaster) != 0 {
		return 0, false
	}
	n := int64(max(options.Interval, 1))
	cycles := n / gcd(n, periods)
	if cycles > int64(lastRecurrenceDate.Year()/calendarCycle) {
		return 0, false
	}
	return int(cycles) * calendarCycle, true
}

// ruleMayGiveDateAfter reports whether a series' rule may give a date that
// starts after the instant after. Read from the series start, as a count
// is, a rule that gives no further date would be read towards the year
// 9999. On the clock it is written in, a rule's dates come round with the
// calendar's after ruleCycle's years, so the rule is read here on that
// clock, without its count or end, for that many years and a week, up to
// the year 9999 at most. The read starts before after by the most a UTC
// offset can be, or at the rule's start if that is later. A rule that
// gives no date there gives none later, and a time zone's clock can only
// skip some of them. The week is for a weekly rule's first week, which the
// rule library reads from the series start rather than from the week's
// first day, so that BYSETPOS can pick fewer dates there than in the same
// week a cycle later. A rule ruleCycle has no span for, or one that costs
// more work or gives more dates on the way than a listing reads, may give
// a date.
func ruleMayGiveDateAfter(options rrule.ROption, wallStart, after time.Time) bool {
	asDailyRule(&options)
	years, ok := ruleCycle(&options)
	if !ok {
		return true
	}
	// A wall time is less than five days from its instant: a UTC offset is
	// read as at most 99 hours, 99 minutes and 99 seconds.
	from := after.UTC().AddDate(0, 0, -5)
	if wallStart.After(from) {
		from = wallStart
	}
	// Up to the last second of the year 9999, as a listing reads.
	until := from.AddDate(years, 0, 7)
	if last := lastRecurrenceDate.Add(time.Second); until.After(last) {
		until = last
	}
	options.Count = 0
	startNear(&options, from)
	// The rule library looks for a date up to the year 9999, whatever the
	// rule's end: as in a listing, the rule is read whole cycles of the
	// calendar later, as near the year 9999 as the span allows.
	years = max(lastRecurrenceDate.Year()-until.Year(), 0) / calendarCycle * calendarCycle
	options.Dtstart = options.Dtstart.AddDate(years, 0, 0)
	from, until = from.AddDate(years, 0, 0), until.AddDate(years, 0, 0)
	options.Until = until
	var next rrule.Next
	var walk *dayWalk
	if options.Freq > rrule.DAILY {
		var err error
		if walk, err = walkByDay(options, from); err != nil {
			return true
		}
		next = walk.nextDate
	} else {
		rule, err := itip.NewRule(options)
		if err != nil {
			return true
		}
		next = rule.Iterator()
	}
	for range maxRuleSteps {
		at, ok := next()
		if !ok {
			return walk != nil && walk.over
		}
		if !at.Before(until) {
			return false
		}
		if !at.Before(from) {
			return true
		}
	}
	return true
}

func gcd(a, b int64) int64 {
	for b != 0 {
		a, b = b, a%b
	}
	return a
}

// startNear moves the start of a rule without COUNT to the latest of its
// periods that begins by at and that its interval reaches from DTSTART: the
// dates from there on are the same. A weekly period starts on WKST, since the
// library reads only the rest of the week its start falls in. The months,
// weekdays, days and times the rule takes from DTSTART when it names none
// are written out first, as the library takes them. A rule that repeats
// within a day keeps its start: walkByDay reads it from near at instead.
func startNear(options *rrule.ROption, at time.Time) {
	first := options.Dtstart
	n := max(options.Interval, 1)
	firstDay := time.Date(first.Year(), first.Month(), first.Day(), 0, 0, 0, 0, time.UTC)
	weekday := (int(first.Weekday()) + 6) % 7 // Monday first, as the library counts
	var start time.Time
	switch options.Freq {
	case rrule.YEARLY:
		start = time.Date(first.Year()+(at.Year()-first.Year())/n*n, time.January, 1, 0, 0, 0, 0, time.UTC)
	case rrule.MONTHLY:
		months := (at.Year()-first.Year())*12 + int(at.Month()) - int(first.Month())
		start = time.Date(first.Year(), first.Month()+time.Month(months/n*n), 1, 0, 0, 0, 0, time.UTC)
	case rrule.WEEKLY:
		days := int((at.Unix() - firstDay.Unix()) / 86_400)
		start = firstDay.AddDate(0, 0, days/(7*n)*(7*n)-(weekday-options.Wkst.Day()+7)%7)
	case rrule.DAILY:
		days := int((at.Unix() - firstDay.Unix()) / 86_400)
		start = firstDay.AddDate(0, 0, days/n*n)
	default:
		return
	}
	if !start.After(first) {
		return
	}
	if len(options.Byweekno) == 0 && len(options.Byyearday) == 0 && len(options.Bymonthday) == 0 &&
		len(options.Byweekday) == 0 && len(options.Byeaster) == 0 {
		switch options.Freq {
		case rrule.YEARLY:
			if len(options.Bymonth) == 0 {
				options.Bymonth = []int{int(first.Month())}
			}
			options.Bymonthday = []int{first.Day()}
		case rrule.MONTHLY:
			options.Bymonthday = []int{first.Day()}
		case rrule.WEEKLY:
			options.Byweekday = []rrule.Weekday{[...]rrule.Weekday{rrule.MO, rrule.TU, rrule.WE, rrule.TH, rrule.FR, rrule.SA, rrule.SU}[weekday]}
		}
	}
	if len(options.Byhour) == 0 {
		options.Byhour = []int{first.Hour()}
	}
	if len(options.Byminute) == 0 {
		options.Byminute = []int{first.Minute()}
	}
	if len(options.Bysecond) == 0 {
		options.Bysecond = []int{first.Second()}
	}
	options.Dtstart = start
}

// dateOccurrence reads one RDATE value. Another app can add a day to an
// all-day series as a time, the midnight of that day in its zone. In an
// all-day series the occurrence then starts on the day itip.RecurrenceDateDay
// reads, as an EXDATE or RECURRENCE-ID that names the day does, and a period
// keeps its length.
func dateOccurrence(cal *ical.Calendar, property *ical.Prop, value string, length time.Duration, allDay bool) (start, end time.Time, err error) {
	point := *property
	first, last, period := strings.Cut(value, "/")
	if period {
		point.Params = maps.Clone(point.Params)
		point.Params.Del(ical.ParamValue)
	}
	point.Value = first
	var isDate bool
	start, isDate, err = itip.Time(cal, &point)
	if err != nil {
		return start, end, err
	}
	var moved time.Duration
	if allDay && !isDate {
		day, err := itip.RecurrenceDateDay(cal, &point)
		if err != nil {
			return start, end, err
		}
		moved, start = day.Sub(start), day
	}
	if !period {
		return start, start.Add(length), nil
	}
	point.Value = last
	if strings.HasPrefix(last, "P") || strings.HasPrefix(last, "+P") {
		duration := ical.NewProp(ical.PropDuration)
		duration.Value = last
		d, err := duration.Duration()
		return start, start.Add(d), err
	}
	end, _, err = itip.Time(cal, &point)
	return start, end.Add(moved), err
}
