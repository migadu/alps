package alpscaldav

import (
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata" // A server can be installed without a system zoneinfo database.

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/itip"
)

const editorWallTime = "2006-01-02T15:04"

var errRepeatWallTime = alps.NewHTTPError(http.StatusBadRequest, "calendar_invalid_repeat_wall_time")

func newRepeatTimes(req eventRequest) (time.Time, time.Time, error) {
	loc, err := time.LoadLocation(req.TimeZone)
	if err != nil || req.TimeZone == "Local" {
		return time.Time{}, time.Time{}, errRepeatWallTime
	}
	parse := func(value string) (time.Time, bool) {
		wall, err := time.Parse(editorWallTime, value)
		if err != nil || wall.Year() < 1 || wall.Format(editorWallTime) != value {
			return time.Time{}, false
		}
		resolved, unique := itip.ResolveWallTime(wall, loc)
		return resolved, unique && resolved.Format(editorWallTime) == value
	}
	start, uniqueStart := parse(req.Start)
	end, uniqueEnd := parse(req.End)
	if !uniqueStart || !uniqueEnd || end.Before(start) {
		return time.Time{}, time.Time{}, errRepeatWallTime
	}
	return start, end, nil
}

type zoneState struct {
	name   string
	offset int
	isDST  bool
}

func stateAt(t time.Time) zoneState {
	name, offset := t.Zone()
	return zoneState{name: name, offset: offset, isDST: t.IsDST()}
}

type zoneTransition struct {
	from int
	to   zoneState
}

// eventTimezone covers all four-digit iCalendar years so later edits can move
// the series earlier. Go exposes the transitions and recurring tzdata rules
// through ZoneBounds. VTIMEZONE expresses onsets in their previous offset.
func eventTimezone(loc *time.Location) *ical.Component {
	component := ical.NewComponent(ical.CompTimezone)
	component.Props.SetText(ical.PropTimezoneID, loc.String())
	first := time.Date(1, time.January, 1, 0, 0, 0, 0, time.UTC)
	// Begin the lookup after the zero time, before any IANA transition.
	start := first.AddDate(0, 0, 1).In(loc)
	baseline := stateAt(start)
	initial := zoneTransition{from: baseline.offset, to: baseline}
	component.Children = append(component.Children, observance(initial, first))

	dates := make(map[zoneTransition][]time.Time)
	var order []zoneTransition
	limit := time.Date(10000, time.January, 2, 0, 0, 0, 0, time.UTC)
	for at := start; at.Before(limit); {
		next := nextZoneBoundary(at)
		if next.IsZero() || !next.Before(limit) {
			break
		}
		from, to := stateAt(at), stateAt(next)
		at = next
		if from == to {
			continue
		}
		wall := civilClock(at, from.offset)
		if wall.Year() > 9999 {
			break
		}
		change := zoneTransition{from: from.offset, to: to}
		if _, seen := dates[change]; !seen {
			order = append(order, change)
		}
		dates[change] = append(dates[change], wall)
	}
	for _, change := range order {
		transitions := dates[change]
		split, rule := annualObservance(transitions)
		if split > 0 {
			each := observance(change, transitions[0])
			// RDATE is a list of separate local onsets. Keep properties small
			// when the zone has many irregular or historical changes.
			for i := 1; i < split; i += 128 {
				var values []string
				for _, date := range transitions[i:min(i+128, split)] {
					values = append(values, date.Format(eventWallTime))
				}
				prop := ical.NewProp(ical.PropRecurrenceDates)
				prop.Value = strings.Join(values, ",")
				each.Props[prop.Name] = append(each.Props[prop.Name], *prop)
			}
			component.Children = append(component.Children, each)
		}
		if rule != "" {
			each := observance(change, transitions[split])
			setZoneProp(each, ical.PropRecurrenceRule, rule)
			component.Children = append(component.Children, each)
		}
	}
	return component
}

func nextZoneBoundary(at time.Time) time.Time {
	_, next := at.ZoneBounds()
	if next.IsZero() || next.After(at) {
		return next
	}
	// Go's synthetic POSIX bound can fall on day 365 of a leap year.
	// Cross the rest of that UTC year, checking for an actual change.
	yearEnd := time.Date(at.UTC().Year()+1, time.January, 1, 0, 0, 0, 0, time.UTC).In(at.Location())
	from := stateAt(at)
	if stateAt(yearEnd) == from {
		return yearEnd
	}
	seconds := sort.Search(int(yearEnd.Sub(at)/time.Second), func(i int) bool {
		return stateAt(at.Add(time.Duration(i)*time.Second)) != from
	})
	return at.Add(time.Duration(seconds) * time.Second)
}

func civilClock(instant time.Time, offset int) time.Time {
	return instant.UTC().Add(time.Duration(offset) * time.Second)
}

func observance(change zoneTransition, wall time.Time) *ical.Component {
	name := ical.CompTimezoneStandard
	if change.to.isDST {
		name = ical.CompTimezoneDaylight
	}
	item := ical.NewComponent(name)
	setZoneProp(item, ical.PropDateTimeStart, wall.Format(eventWallTime))
	setZoneProp(item, ical.PropTimezoneOffsetFrom, formatZoneOffset(change.from))
	setZoneProp(item, ical.PropTimezoneOffsetTo, formatZoneOffset(change.to.offset))
	item.Props.SetText(ical.PropTimezoneName, change.to.name)
	return item
}

func setZoneProp(item *ical.Component, name, value string) {
	prop := ical.NewProp(name)
	prop.Value = value
	item.Props.Set(prop)
}

func formatZoneOffset(seconds int) string {
	sign := "+"
	if seconds < 0 {
		sign = "-"
		seconds = -seconds
	}
	offset := fmt.Sprintf("%s%02d%02d", sign, seconds/3600, seconds/60%60)
	if seconds%60 != 0 {
		offset += fmt.Sprintf("%02d", seconds%60)
	}
	return offset
}

// annualObservance replaces a stable tail with a rule after verifying the
// candidate against a complete 400-year Gregorian cycle. Earlier exceptions
// and rules no single yearly pattern can describe remain explicit onsets.
func annualObservance(dates []time.Time) (int, string) {
	const cycleYears = 400
	first := len(dates) - cycleYears
	if first < 0 || dates[len(dates)-1].Year() != 9999 {
		return len(dates), ""
	}
	model := dates[first]
	month, weekday := model.Month(), model.Weekday()
	h, m, s := model.Clock()
	sameWeekday := true
	var days [32]bool
	for i, t := range dates[first:] {
		th, tm, ts := t.Clock()
		if t.Year() != model.Year()+i || t.Month() != month || th != h || tm != m || ts != s {
			return len(dates), ""
		}
		days[t.Day()] = true
		sameWeekday = sameWeekday && t.Weekday() == weekday
	}
	matches := func(actual time.Time) bool {
		ah, am, as := actual.Clock()
		if actual.Month() != month || ah != h || am != m || as != s {
			return false
		}
		var match int
		for day := 1; day <= 31; day++ {
			if !days[day] {
				continue
			}
			t := time.Date(actual.Year(), month, day, h, m, s, 0, time.UTC)
			if t.Month() != month || (sameWeekday && t.Weekday() != weekday) {
				continue
			}
			if match != 0 {
				return false
			}
			match = day
		}
		return match == actual.Day()
	}
	for _, actual := range dates[first:] {
		if !matches(actual) {
			return len(dates), ""
		}
	}
	for first > 0 && dates[first-1].Year()+1 == dates[first].Year() && matches(dates[first-1]) {
		first--
	}
	var daysText []string
	for day, used := range days {
		if used {
			daysText = append(daysText, strconv.Itoa(day))
		}
	}
	rule := fmt.Sprintf("FREQ=YEARLY;BYMONTH=%d;BYMONTHDAY=%s", month, strings.Join(daysText, ","))
	if sameWeekday {
		rule += ";BYDAY=" + repeatWeekdays[(int(weekday)+6)%7]
	}
	return first, rule
}
