package alpscaldav

import (
	"net/http"
	"net/url"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

const weeklyMeeting = `BEGIN:VCALENDAR
PRODID:-//Example//EN
VERSION:2.0
BEGIN:VEVENT
UID:weekly-sync@example.com
SUMMARY:Weekly sync
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20261018T090000
DTEND;TZID=Europe/Berlin:20261018T100000
RRULE:FREQ=WEEKLY;COUNT=4
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
END:VEVENT
END:VCALENDAR
`

// cancelledMeetingSlot is the second Sunday, 25 October, the day Berlin's
// clocks go back: 09:00 there is 08:00 UTC.
const cancelledMeetingSlot = "2026-10-25T08:00:00Z"

// meetingWithACancelledOccurrence stores the weekly meeting Ada organizes and
// cancels one occurrence of it, as Delete this occurrence does: the series
// excludes that date.
func meetingWithACancelledOccurrence(t *testing.T, h *harness, path string) {
	t.Helper()
	h.dav.save(path, parseICS(t, weeklyMeeting))
	q := url.Values{"recurrenceId": {cancelledMeetingSlot}, "etag": {h.dav.get(t, path).ETag}, "notify": {"0"}}
	h.expect(h.do(http.MethodDelete, "/calendar/events/"+pathParam(path)+"?"+q.Encode(), nil), http.StatusOK)
	if exdates := h.dav.get(t, path).Data.Events()[0].Props[ical.PropExceptionDates]; len(exdates) == 0 {
		t.Fatal("cancelling the occurrence stored no excluded date")
	}
}

func meetingStarts(h *harness) []string {
	h.t.Helper()
	r := h.do(http.MethodGet, "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-20T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var page struct{ Events []EventData }
	h.decode(r, &page)
	var starts []string
	for _, ev := range page.Events {
		starts = append(starts, ev.Start)
	}
	return starts
}

func seriesMasterOf(h *harness, path string) EventData {
	h.t.Helper()
	r := h.do(http.MethodGet, "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-20T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var page struct{ Series map[string]EventData }
	h.decode(r, &page)
	master, ok := page.Series[path]
	if !ok {
		h.t.Fatalf("%s lists no series master: %s", path, r.body)
	}
	return master
}

func TestMeetingWithACancelledOccurrenceKeepsItsSeriesTimes(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	h.dav.returnWholeObjects = true
	path := testCalendar + "weekly-sync.ics"
	meetingWithACancelledOccurrence(t, h, path)
	before := h.dav.get(t, path)
	listed := meetingStarts(h)

	master := seriesMasterOf(h, path)
	start, _ := time.Parse(time.RFC3339, master.Start)
	end, _ := time.Parse(time.RFC3339, master.End)
	master.Start = start.Add(time.Hour).Format(time.RFC3339)
	master.End = end.Add(time.Hour).Format(time.RFC3339)
	if r := h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", master); r.status != http.StatusConflict {
		t.Errorf("status %d, want 409: %s", r.status, r.body)
	}

	if after := h.dav.get(t, path); after.ETag != before.ETag {
		t.Errorf("a refused move changed the stored meeting; it lists %v", meetingStarts(h))
	}
	if got := meetingStarts(h); len(got) != 3 || len(listed) != 3 {
		t.Errorf("listed %v before and %v after, want the three occurrences left", listed, got)
	}
	if sent := mails.messages(); len(sent) != 0 {
		t.Errorf("sent %d emails for a refused move", len(sent))
	}
}

func TestMeetingWithACancelledOccurrenceStillTakesDetailsAndGuests(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	h.dav.returnWholeObjects = true
	path := testCalendar + "weekly-sync.ics"
	meetingWithACancelledOccurrence(t, h, path)

	master := seriesMasterOf(h, path)
	master.Summary = "Weekly sync (room 4)"
	master.Attendees = append(master.Attendees, Person{Email: "linus@example.org"})
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", master), http.StatusOK)

	stored := h.dav.get(t, path).Data.Events()[0]
	if valueIn(stored.Component, ical.PropSummary) != "Weekly sync (room 4)" || itip.Attendee(stored.Component, "linus@example.org") == nil {
		t.Fatalf("the edit was not saved: summary %q", valueIn(stored.Component, ical.PropSummary))
	}
	if got := meetingStarts(h); len(got) != 3 {
		t.Fatalf("the cancelled occurrence came back: %v", got)
	}
	if len(mails.messages()) == 0 {
		t.Fatal("the guests were not told about the change")
	}
}
