package alpscaldav

import (
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
)

// Whether a series in a time zone is over is read on that zone's clock, as
// the calendar lists it: its last occurrence is the one the listing gives,
// and the series is over once that has ended.
func TestASeriesInATimeZoneIsOverWhenItsListedLastOccurrenceEnds(t *testing.T) {
	for name, c := range map[string]struct {
		event string
		// The listing's last occurrence starts at last.
		last time.Time
	}{
		// Monday 08:00 in Auckland is Sunday 19:00 UTC.
		"Mondays in Auckland": {
			"DTSTART;TZID=Pacific/Auckland:20260105T080000\nDTEND;TZID=Pacific/Auckland:20260105T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=3\n",
			time.Date(2026, 1, 18, 19, 0, 0, 0, time.UTC),
		},
		// 02:30 on 29 March does not happen in Berlin, which is not counted.
		"nights in Berlin across the spring change": {
			"DTSTART;TZID=Europe/Berlin:20260327T023000\nDTEND;TZID=Europe/Berlin:20260327T030000\nRRULE:FREQ=DAILY;COUNT=3\n",
			time.Date(2026, 3, 30, 0, 30, 0, 0, time.UTC),
		},
		// 09:00 in Berlin is 07:00 UTC in summer.
		"mornings in Berlin into summer": {
			"DTSTART;TZID=Europe/Berlin:20260302T090000\nDTEND;TZID=Europe/Berlin:20260302T100000\nRRULE:FREQ=MONTHLY;COUNT=7\n",
			time.Date(2026, 9, 2, 7, 0, 0, 0, time.UTC),
		},
		"mornings in Berlin until a summer day": {
			"DTSTART;TZID=Europe/Berlin:20260302T090000\nDTEND;TZID=Europe/Berlin:20260302T100000\nRRULE:FREQ=MONTHLY;UNTIL=20260902T070000Z\n",
			time.Date(2026, 9, 2, 7, 0, 0, 0, time.UTC),
		},
	} {
		t.Run(name, func(t *testing.T) {
			cal := parseICS(t, calendarWith(eventWith(c.event)))
			listed, err := occurrences(t.Context(), cal, itip.Master(cal), c.last.AddDate(0, -2, 0), c.last.AddDate(0, 2, 0))
			if err != nil || len(listed) == 0 || !listed[len(listed)-1].start.Equal(c.last) {
				t.Fatalf("listed %v (%v), want the last at %v", listed, err, c.last)
			}
			end := listed[len(listed)-1].end
			if ended(cal, end.Add(-time.Minute)) {
				t.Errorf("over a minute before its last occurrence ends, at %v", end)
			}
			if !ended(cal, end) {
				t.Errorf("not over once its last occurrence ends, at %v", end)
			}
		})
	}
}
