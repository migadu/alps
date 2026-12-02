package itip

import (
	"strings"
	"time"

	"github.com/emersion/go-ical"
)

// floating reports whether prop holds a clock time with neither a zone nor UTC.
func floating(prop *ical.Prop) bool {
	return prop != nil && prop.Params.Get(ical.ParamTimezoneID) == "" &&
		len(strings.TrimSpace(prop.Value)) == len("20060102T150405")
}

// FloatingOccurrenceTime reads the written clock fields of a recurrence ID
// or exclusion for a floating series. UTC only holds the fields; the input's
// time zone cannot shift the floating slot, even across a clock change.
func FloatingOccurrenceTime(prop *ical.Prop) (time.Time, bool, error) {
	if prop.Params.Get(ical.ParamTimezoneID) == "" {
		return Time(nil, prop)
	}
	wall := *prop
	wall.Params = ical.Params{ical.ParamValue: prop.Params[ical.ParamValue]}
	return Time(nil, &wall)
}

func floatingOccurrenceName(prop *ical.Prop) (string, error) {
	wall, date, err := FloatingOccurrenceTime(prop)
	if err != nil {
		return prop.Value, err
	}
	if date {
		return wall.Format("20060102"), nil
	}
	return wall.Format("20060102T150405"), nil
}
