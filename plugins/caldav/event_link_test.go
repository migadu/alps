package alpscaldav

import (
	"net/http"
	"net/url"
	"testing"
)

func linkedEventPath(path, uid, occurrence string) string {
	return "/calendar/linked-event?" + url.Values{
		"path": {path}, "uid": {uid}, "occurrence": {occurrence},
	}.Encode()
}

func TestEventLinkReadsAMovedDetachedOccurrenceInAReadOnlyCalendar(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.calendars = threeCalendars()
	h.dav.calendars[2].ReadOnly = true
	source := testCalendar + "series.ics"
	destination := testMeetings + "series.ics"
	h.dav.save(destination, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:series
DTSTAMP:20260901T000000Z
DTSTART:20260914T090000Z
DTEND:20260914T100000Z
RRULE:FREQ=WEEKLY;COUNT=3
EXDATE:20260928T090000Z
SUMMARY:Series
END:VEVENT
BEGIN:VEVENT
UID:series
DTSTAMP:20260901T000000Z
RECURRENCE-ID:20260921T090000Z
DTSTART:20261002T110000Z
DTEND:20261002T120000Z
SUMMARY:Moved occurrence
END:VEVENT
END:VCALENDAR
`))
	r := h.do(http.MethodGet, linkedEventPath(source, "series", "2026-09-21T09:00:00Z"), nil)
	h.expect(r, http.StatusOK)
	var linked struct {
		Event        EventData
		SeriesMaster *EventData
	}
	h.decode(r, &linked)
	if linked.Event.Path != destination || linked.Event.Summary != "Moved occurrence" ||
		linked.Event.Start != "2026-10-02T11:00:00Z" ||
		linked.Event.RecurrenceID != "2026-09-21T09:00:00Z" ||
		!linked.Event.ReadOnly || linked.Event.CanEditOccurrence || linked.SeriesMaster == nil {
		t.Fatalf("link opened %+v", linked)
	}
	h.expect(h.do(http.MethodGet, linkedEventPath(destination, "series", "2026-09-28T09:00:00Z"), nil), http.StatusNotFound)
}

func TestEventLinkRefusesAnUnlistedResourceAndAnAmbiguousMovedUID(t *testing.T) {
	h := newHarness(t)
	h.dav.calendars = threeCalendars()
	const foreign = "/another-user/calendars/private/secret.ics"
	h.dav.save(foreign, eventCalendar("outside", "Private event"))
	h.expect(h.do(http.MethodGet, linkedEventPath(foreign, "outside", ""), nil), http.StatusNotFound)

	const direct = testCalendar + "first.ics"
	h.dav.save(direct, eventCalendar("duplicate", "The original"))
	h.dav.save(testMeetings+"second.ics", eventCalendar("duplicate", "Another copy"))
	r := h.do(http.MethodGet, linkedEventPath(direct, "duplicate", ""), nil)
	h.expect(r, http.StatusOK)
	var linked struct{ Event EventData }
	h.decode(r, &linked)
	if linked.Event.Path != direct {
		t.Fatalf("the linked path opened %+v", linked.Event)
	}
	h.expect(h.do(http.MethodGet, linkedEventPath(testCalendar+"gone.ics", "duplicate", ""), nil), http.StatusNotFound)
}

func TestEventLinkRangeAnchorUsesFollowingScope(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "ranged.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:ranged
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260907
DTEND;VALUE=DATE:20260908
RRULE:FREQ=WEEKLY;COUNT=4
SUMMARY:Course
END:VEVENT
BEGIN:VEVENT
UID:ranged
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE;RANGE=THISANDFUTURE:20260914
DTSTART;VALUE=DATE:20260915
DTEND;VALUE=DATE:20260916
SUMMARY:Revised course
END:VEVENT
END:VCALENDAR
`))
	r := h.do(http.MethodGet, linkedEventPath(path, "ranged", "2026-09-14"), nil)
	h.expect(r, http.StatusOK)
	var linked struct{ Event EventData }
	h.decode(r, &linked)
	if linked.Event.CanEditOccurrence || !linked.Event.CanEditFollowing {
		t.Fatalf("range anchor link permissions = {single:%v following:%v}, want {false true}",
			linked.Event.CanEditOccurrence, linked.Event.CanEditFollowing)
	}
	// A later occurrence shifted by the prior range resolves via its original slot.
	later := h.do(http.MethodGet, linkedEventPath(path, "ranged", "2026-09-21"), nil)
	h.expect(later, http.StatusOK)
	var shifted struct{ Event EventData }
	h.decode(later, &shifted)
	if shifted.Event.Summary != "Revised course" || shifted.Event.Start != "2026-09-22T00:00:00Z" ||
		!shifted.Event.CanEditOccurrence || !shifted.Event.CanEditFollowing {
		t.Fatalf("shifted link opened %+v", shifted.Event)
	}
}
