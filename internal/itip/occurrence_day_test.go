package itip

import (
	"testing"

	"github.com/emersion/go-ical"
)

func TestOccurrenceDayLimitsRuleExpansion(t *testing.T) {
	series := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
	master := Master(series)
	const denseRule = "FREQ=SECONDLY;INTERVAL=7"

	for _, test := range []struct{ name, rule, value, rdate, want string }{
		{"rule within budget", denseRule, "20260922T110000Z", "", "20260923"},
		{"rule beyond budget", denseRule, "20261013T110000Z", "", "20261013"},
		{"explicit date beyond budget", denseRule, "20261013T110000Z", "20261014", "20261014"},
		{"date rule ignores clock selectors", "FREQ=WEEKLY;BYHOUR=9", "20260922T110000Z", "", "20260923"},
	} {
		t.Run(test.name, func(t *testing.T) {
			item := CloneComponent(master)
			item.Props.Get(ical.PropRecurrenceRule).Value = test.rule
			if test.rdate != "" {
				date := ical.NewProp(ical.PropRecurrenceDates)
				date.Params.Set(ical.ParamValue, string(ical.ValueDate))
				date.Value = test.rdate
				item.Props.Set(date)
			}
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = test.value
			day, err := OccurrenceDay(series, rid, item)
			if err != nil || day.Format("20060102") != test.want {
				t.Fatalf("OccurrenceDay(%q) = %v, %v; want %s", test.value, day, err, test.want)
			}
		})
	}
}
