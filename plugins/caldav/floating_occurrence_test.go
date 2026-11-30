package alpscaldav

import (
	"net/http"
	"net/url"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestFloatingSeriesWritesKeepWallTimeAndOriginalOccurrence(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "opening.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VEVENT
UID:opening
SUMMARY:Opening
DTSTAMP:20260601T000000Z
DTSTART:20260601T003000
DTEND:20260601T010000
RRULE:FREQ=WEEKLY;COUNT=4
END:VEVENT
END:VCALENDAR
`))
	opened := h.do(http.MethodGet, "/calendar/events?start=2026-06-08T07:00:00Z&end=2026-06-09T07:00:00Z&instances=1&wall_start=2026-06-08T00:00:00&wall_end=2026-06-09T00:00:00", nil)
	h.expect(opened, http.StatusOK)
	var listing struct{ Events []EventData }
	h.decode(opened, &listing)
	if len(listing.Events) != 1 {
		t.Fatalf("local day omitted a floating event before 07:00: %+v", listing.Events)
	}
	occurrence := listing.Events[0]
	if occurrence.Start != "2026-06-08T00:30:00" || occurrence.End != "2026-06-08T01:00:00" ||
		occurrence.RecurrenceID != "2026-06-08T00:30:00" || !occurrence.CanEditOccurrence || !occurrence.CanEditFollowing {
		t.Fatalf("floating occurrence has an incorrect wall time or scope: %+v", occurrence)
	}
	edit := map[string]any{"etag": occurrence.ETag, "recurrenceId": occurrence.RecurrenceID, "summary": "One later opening",
		"start": "2026-06-08T01:30:00", "end": "2026-06-08T02:00:00"}
	endpoint := "/calendar/events/" + pathParam(path)
	h.expect(h.do(http.MethodPost, endpoint+"/edit", edit), http.StatusOK)
	stored := h.dav.get(t, path)
	if len(stored.Data.Events()) != 2 || valueIn(itip.Master(stored.Data), ical.PropDateTimeStart) != "20260601T003000" {
		t.Fatalf("scoped edit changed the floating master: %+v", stored.Data.Events())
	}
	for _, component := range stored.Data.Events() {
		if id := valueIn(component.Component, ical.PropRecurrenceID); id != "" &&
			(id != "20260608T003000" || valueIn(component.Component, ical.PropDateTimeStart) != "20260608T013000") {
			t.Fatalf("detached event gained a time zone or changed its identity: %+v", component.Props)
		}
	}
	deleteOptions := url.Values{"etag": {stored.ETag}, "recurrenceId": {occurrence.RecurrenceID}}
	h.expect(h.do(http.MethodDelete, endpoint+"?"+deleteOptions.Encode(), nil), http.StatusOK)
	stored = h.dav.get(t, path)
	if len(stored.Data.Events()) != 1 || valueIn(itip.Master(stored.Data), ical.PropExceptionDates) != "20260608T003000" {
		t.Fatalf("delete did not use a floating EXDATE: %+v", stored.Data.Events())
	}
}

func TestFloatingOccurrenceLinksAndConflictReadKeepWallTime(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "floating-read.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VEVENT
UID:floating-read
SUMMARY:Opening
DTSTAMP:20260601T000000Z
DTSTART:20260601T003000
DTEND:20260601T010000
RRULE:FREQ=WEEKLY;COUNT=4
END:VEVENT
END:VCALENDAR
`))
	const slot = "2026-06-08T00:30:00"
	r := h.do(http.MethodGet, linkedEventPath(path, "floating-read", slot), nil)
	h.expect(r, http.StatusOK)
	var linked struct{ Event EventData }
	h.decode(r, &linked)
	if linked.Event.Start != "2026-06-08T00:30:00" || linked.Event.End != "2026-06-08T01:00:00" {
		t.Fatalf("linked floating occurrence returned %+v", linked.Event)
	}

	read := h.do(http.MethodGet, "/calendar/events/"+pathParam(path)+"?recurrenceId="+url.QueryEscape(slot), nil)
	h.expect(read, http.StatusOK)
	var latest EventData
	h.decode(read, &latest)
	if latest.Start != "2026-06-08T00:30:00" || latest.End != "2026-06-08T01:00:00" {
		t.Fatalf("conflict read of floating occurrence returned %+v", latest)
	}
}
