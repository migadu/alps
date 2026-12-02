package alpscaldav

import (
	"net/http"
	"testing"
)

func TestAnAllDayExtraPeriodStillHonorsItsExclusion(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"offsite.ics", parseICS(t, `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VEVENT
UID:offsite
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260916
DTEND;VALUE=DATE:20260917
RRULE:FREQ=WEEKLY;COUNT=3
RDATE;VALUE=PERIOD:20260921T220000Z/20260922T220000Z
EXDATE:20260921T110000Z
SUMMARY:Offsite
END:VEVENT
END:VCALENDAR
`))
	r := h.do(http.MethodGet, "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-05T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(r, &listed)
	if len(listed.Events) != 3 {
		t.Fatalf("calendar showed the excluded RDATE period: %+v", listed.Events)
	}
}
