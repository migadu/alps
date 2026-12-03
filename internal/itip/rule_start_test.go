package itip

import (
	"testing"
	"time"

	"github.com/emersion/go-ical"
)

// The rule library reads dates from year 1 on. A rule that would be read from
// an earlier start names no day: the series has the days its DTSTART and
// RDATEs name. A rule read from a later period of the series, as one without
// a count is, still names its days.
func TestOccurrenceDayReadsRulesFromYearOne(t *testing.T) {
	for _, test := range []struct{ name, start, rule, rdate, value, want string }{
		{"a count from year 1", "00010105", "FREQ=WEEKLY;COUNT=3", "", "00010111T110000Z", "0001-01-12"},
		{"no count from year 0", "00000105", "FREQ=WEEKLY", "", "00000111T110000Z", "0000-01-12"},
		{"a count from year 0", "00000105", "FREQ=WEEKLY;COUNT=3", "", "00000111T110000Z", "0000-01-11"},
		{"Easter from year 0", "00000105", "FREQ=YEARLY;BYEASTER=0", "", "00000111T110000Z", "0000-01-11"},
		{"daily Easter with a count from year 0", "00000105", "FREQ=DAILY;BYEASTER=0;COUNT=2", "", "00000111T110000Z", "0000-01-11"},
		{"an explicit date beside such a rule", "00000105", "FREQ=WEEKLY;COUNT=3", "00000112", "00000111T110000Z", "0000-01-12"},
	} {
		t.Run(test.name, func(t *testing.T) {
			defer func() {
				if r := recover(); r != nil {
					t.Fatalf("OccurrenceDay(%q) with %s from %s failed: %v", test.value, test.rule, test.start, r)
				}
			}()
			cal := allDayRuleSeries(t, test.start, test.rule)
			if test.rdate != "" {
				date := ical.NewProp(ical.PropRecurrenceDates)
				date.Params.Set(ical.ParamValue, string(ical.ValueDate))
				date.Value = test.rdate
				Master(cal).Props.Set(date)
			}
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = test.value
			day, err := OccurrenceDay(cal, rid, Master(cal))
			if err != nil || day.Format(time.DateOnly) != test.want {
				t.Fatalf("OccurrenceDay(%q) with %s from %s = %v, %v; want %s", test.value, test.rule, test.start, day, err, test.want)
			}
		})
	}
}

// An observance whose rule would be read from before year 1 begins at its
// DTSTART alone. One whose rule is read from a later year keeps it.
func TestTimeReadsZoneRulesFromYearOne(t *testing.T) {
	for name, test := range map[string]struct {
		rule    string
		offsets map[string]string
	}{
		"a count from year 0":  {"FREQ=YEARLY;COUNT=3;BYDAY=-1SU;BYMONTH=3", map[string]string{"20260701T120000": "+0100", "00000301T120000": "+0200"}},
		"monthly from year 0":  {"FREQ=MONTHLY", map[string]string{"20260701T120000": "+0100", "00000301T120000": "+0200"}},
		"no count from year 0": {"FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3", map[string]string{"20260701T120000": "+0200", "20261201T120000": "+0100"}},
	} {
		t.Run(name, func(t *testing.T) {
			cal := parse(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:test\nBEGIN:VTIMEZONE\nTZID:Test Zone\n"+
				"BEGIN:STANDARD\nDTSTART:16010101T030000\nTZOFFSETFROM:+0200\nTZOFFSETTO:+0100\nRRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10\nEND:STANDARD\n"+
				"BEGIN:DAYLIGHT\nDTSTART:00000105T020000\nTZOFFSETFROM:+0100\nTZOFFSETTO:+0200\nRRULE:"+test.rule+"\nEND:DAYLIGHT\n"+
				"END:VTIMEZONE\nEND:VCALENDAR\n")
			for wall, want := range test.offsets {
				func() {
					defer func() {
						if r := recover(); r != nil {
							t.Errorf("reading %s in the zone failed: %v", wall, r)
						}
					}()
					prop := ical.NewProp(ical.PropDateTimeStart)
					prop.Value = wall
					prop.Params.Set(ical.ParamTimezoneID, "Test Zone")
					if got, _, err := Time(cal, prop); err != nil || got.Format("-0700") != want {
						t.Errorf("%s read as %v (%v), want offset %s", wall, got, err, want)
					}
				}()
			}
		})
	}
}

// A rule that repeats within a day, read from a start before year 1, is not
// read.
func TestRecurrenceRuleReadsFromYearOne(t *testing.T) {
	for _, rule := range []string{"FREQ=HOURLY;BYEASTER=0", "FREQ=MINUTELY;BYEASTER=0;COUNT=2"} {
		func() {
			defer func() {
				if r := recover(); r != nil {
					t.Errorf("reading %s from year 0 failed: %v", rule, r)
				}
			}()
			if _, err := RecurrenceRule(rule, time.Date(0, time.January, 5, 9, 0, 0, 0, time.UTC)); err == nil {
				t.Errorf("%s is read from year 0", rule)
			}
		}()
	}
}
