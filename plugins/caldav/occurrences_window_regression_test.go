package alpscaldav

import (
	"net/http"
	"net/url"
	"strings"
	"testing"
)

func TestListingKeepsMonthEndWithOffsetBounds(t *testing.T) {
	const event = `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VEVENT
UID:billing
DTSTAMP:20250101T000000Z
DTSTART:20250131T120000Z
DTEND:20250131T130000Z
RRULE:FREQ=MONTHLY;BYMONTHDAY=-1
SUMMARY:Billing
END:VEVENT
END:VCALENDAR
`
	for _, bounds := range [][2]string{
		{"2026-02-28T12:00:00Z", "2026-02-28T18:00:00Z"},
		{"2026-03-01T02:00:00+14:00", "2026-03-01T08:00:00+14:00"},
	} {
		t.Run(bounds[0], func(t *testing.T) {
			checkOneListedStart(t, event, bounds, "2026-02-28T12:00:00Z")
		})
	}
}

func TestListingRetainsEasterRuleDates(t *testing.T) {
	const event = `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VEVENT
UID:easter
DTSTAMP:20250101T000000Z
DTSTART:20250420T120000Z
DTEND:20250420T130000Z
RRULE:FREQ=YEARLY;BYEASTER=0
SUMMARY:Easter
END:VEVENT
END:VCALENDAR
`
	checkOneListedStart(t, event, [2]string{"2029-03-01T00:00:00Z", "2029-06-01T00:00:00Z"}, "2029-04-01T12:00:00Z")
}

func checkOneListedStart(t *testing.T, event string, bounds [2]string, want string) {
	t.Helper()
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"sample.ics", parseICS(t, event))
	params := url.Values{"start": {bounds[0]}, "end": {bounds[1]}, "instances": {"1"}}
	r := h.do(http.MethodGet, "/calendar/events?"+params.Encode(), nil)
	h.expect(r, http.StatusOK)
	var data struct{ Events []EventData }
	h.decode(r, &data)
	var starts []string
	for _, event := range data.Events {
		starts = append(starts, event.Start)
	}
	if len(starts) != 1 || starts[0] != want {
		t.Fatalf("listed [%s], want %s", strings.Join(starts, ", "), want)
	}
}
