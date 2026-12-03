package itip

import (
	"testing"
	"time"

	"github.com/emersion/go-ical"
)

// Easter falls between March 22 and April 25, so an offset from it of -80 to
// +250 days names a day of Easter's own year in every year. A rule with an
// offset outside that range names no day: the series has the days its
// DTSTART and RDATEs name, as with any rule the calendar does not read.
func TestOccurrenceDayReadsEasterOffsetsWithinTheYear(t *testing.T) {
	for _, test := range []struct{ name, start, rule, rdate, value, want string }{
		{"first day of the year from the earliest Easter", "18170101", "FREQ=YEARLY;BYEASTER=-80", "", "18171231T110000Z", "1818-01-01"},
		{"last day of the year from the latest Easter", "20380101", "FREQ=YEARLY;BYEASTER=250", "", "20381230T110000Z", "2038-12-31"},
		{"last day of a leap year from the latest Easter", "37840101", "FREQ=YEARLY;BYEASTER=250", "", "37841230T110000Z", "3784-12-31"},
		{"a day before the year of the earliest Easter", "18170101", "FREQ=YEARLY;BYEASTER=-81", "", "18171231T110000Z", "1817-12-31"},
		{"yearly, after the end of the year", "20260101", "FREQ=YEARLY;BYEASTER=300", "", "20260922T110000Z", "2026-09-22"},
		{"daily, before the start of the year", "20260101", "FREQ=DAILY;BYEASTER=-200", "", "20260922T110000Z", "2026-09-22"},
		{"weekly with a count", "20260101", "FREQ=WEEKLY;BYEASTER=400;COUNT=3", "", "20260922T110000Z", "2026-09-22"},
		{"an explicit date beside such a rule", "20260101", "FREQ=YEARLY;BYEASTER=300", "20260923", "20260922T110000Z", "2026-09-23"},
	} {
		t.Run(test.name, func(t *testing.T) {
			defer func() {
				if r := recover(); r != nil {
					t.Fatalf("OccurrenceDay(%q) with %s failed: %v", test.value, test.rule, r)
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
				t.Fatalf("OccurrenceDay(%q) with %s = %v, %v; want %s", test.value, test.rule, day, err, test.want)
			}
		})
	}
}

// An observance of a VTIMEZONE whose rule has an Easter offset outside the
// year begins at its DTSTART alone, and the zone's other rules still apply.
func TestTimeReadsZoneRulesWithEasterOffsetsWithinTheYear(t *testing.T) {
	cal := parse(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:test\nBEGIN:VTIMEZONE\nTZID:Test Zone\n"+
		"BEGIN:STANDARD\nDTSTART:16010101T030000\nTZOFFSETFROM:+0200\nTZOFFSETTO:+0100\nRRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10\nEND:STANDARD\n"+
		"BEGIN:DAYLIGHT\nDTSTART:16010101T020000\nTZOFFSETFROM:+0100\nTZOFFSETTO:+0200\nRRULE:FREQ=YEARLY;BYEASTER=300\nEND:DAYLIGHT\n"+
		"END:VTIMEZONE\nEND:VCALENDAR\n")
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("reading a time in the zone failed: %v", r)
		}
	}()
	prop := ical.NewProp(ical.PropDateTimeStart)
	prop.Value = "20260701T120000"
	prop.Params.Set(ical.ParamTimezoneID, "Test Zone")
	if got, _, err := Time(cal, prop); err != nil || got.Format("-0700") != "+0100" {
		t.Fatalf("%s read as %v (%v), want offset +0100", prop.Value, got, err)
	}
}
