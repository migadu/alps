package alpscaldav

import (
	"net/http"
	"net/url"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestDeletingThisAndFollowingUsesOriginalDatesForMovedOccurrences(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "course.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:course
SUMMARY:Course
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260914
DTEND;VALUE=DATE:20260915
RRULE:FREQ=WEEKLY
RDATE;VALUE=DATE:20260930
END:VEVENT
BEGIN:VEVENT
UID:course
SUMMARY:Earlier slot moved after the cutoff
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE:20260921
DTSTART;VALUE=DATE:20261002
DTEND;VALUE=DATE:20261003
END:VEVENT
BEGIN:VEVENT
UID:course
SUMMARY:Later slot moved before the cutoff
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE:20261005
DTSTART;VALUE=DATE:20260923
DTEND;VALUE=DATE:20260924
END:VEVENT
END:VCALENDAR
`))
	opened := h.dav.get(t, path)
	endpoint := "/calendar/events/" + pathParam(path)
	h.expect(h.do("DELETE", endpoint+"?recurrenceId=2026-09-28&following=1&etag=stale", nil), http.StatusPreconditionFailed)
	options := url.Values{"recurrenceId": {"2026-09-28"}, "following": {"1"}, "etag": {opened.ETag}}
	h.expect(h.do("DELETE", endpoint+"?"+options.Encode(), nil), http.StatusOK)
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+opened.ETag+`"` {
		t.Fatalf("range delete used If-Match %v, want %q", got, opened.ETag)
	}

	stored := h.dav.get(t, path)
	master := itip.Master(stored.Data)
	if valueIn(master, ical.PropDateTimeStart) != "20260914" || valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY" {
		t.Fatalf("the series anchor or rule moved: %+v", master.Props)
	}
	var marker *ical.Component
	for _, item := range stored.Data.Events() {
		if valueIn(item.Component, ical.PropStatus) == "CANCELLED" {
			marker = item.Component
		}
	}
	if marker == nil {
		t.Fatal("stored object has no range cancellation")
	}
	id := marker.Props.Get(ical.PropRecurrenceID)
	if id == nil || id.Value != "20260928" || id.ValueType() != ical.ValueDate || id.Params.Get(ical.ParamRange) != "THISANDFUTURE" {
		t.Fatalf("the cancellation uses the wrong original date or range: %+v", id)
	}
	if len(stored.Data.Events()) != 3 {
		t.Fatalf("wanted the master, earlier exception and cancellation, got %+v", stored.Data.Events())
	}

	reply := h.do("GET", "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-10-13T00:00:00Z&instances=1", nil)
	h.expect(reply, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(reply, &listed)
	if len(listed.Events) != 2 || listed.Events[0].RecurrenceID != "2026-09-14" || listed.Events[1].RecurrenceID != "2026-09-21" ||
		listed.Events[1].Start != "2026-10-02T00:00:00Z" || !listed.Events[1].CanEditOccurrence {
		t.Fatalf("only the earlier slots should remain and be editable, got %+v", listed.Events)
	}
}
