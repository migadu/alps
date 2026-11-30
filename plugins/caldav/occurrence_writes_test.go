package alpscaldav

import (
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestEditingOneOccurrenceKeepsTheSeriesAndOtherOverrides(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "standup.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:Europe/Berlin
BEGIN:STANDARD
DTSTART:20251026T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:20260329T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:standup
SUMMARY:Standup
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20261018T090000
DTEND;TZID=Europe/Berlin:20261018T093000
RRULE:FREQ=WEEKLY
END:VEVENT
BEGIN:VEVENT
UID:standup
SUMMARY:Already moved
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20261101T090000
DTSTART;TZID=Europe/Berlin:20261031T140000
DTEND;TZID=Europe/Berlin:20261031T143000
END:VEVENT
END:VCALENDAR
`))
	opened := h.dav.get(t, path)
	update := EventData{
		Path: path, ETag: opened.ETag, Summary: "Moved a day",
		Start: "2026-10-26T09:00:00Z", End: "2026-10-26T09:30:00Z",
		RecurrenceID: "2026-10-25T08:00:00Z",
	}
	h.expect(h.saveEvent(update, update.Summary), http.StatusOK)
	saved := h.dav.get(t, path)
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+opened.ETag+`"` {
		t.Fatalf("write used If-Match %v, want %q", got, opened.ETag)
	}
	master := itip.Master(saved.Data)
	if valueIn(master, ical.PropDateTimeStart) != "20261018T090000" || valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY" {
		t.Fatalf("master changed: %+v", master.Props)
	}
	items := saved.Data.Events()
	if len(items) != 3 || valueIn(items[1].Component, ical.PropSummary) != "Already moved" {
		t.Fatalf("stored events %+v, want master and both overrides", items)
	}
	moved := items[2]
	id := moved.Props.Get(ical.PropRecurrenceID)
	start := moved.Props.Get(ical.PropDateTimeStart)
	if got := valueIn(moved.Component, ical.PropUID); got != "standup" {
		t.Fatalf("override UID %q", got)
	}
	if id == nil || id.Value != "20261025T090000" || id.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" ||
		start == nil || start.Value != "20261026T100000" || start.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" {
		t.Fatalf("override has original slot %+v and moved start %+v", id, start)
	}
	if moved.Props.Get(ical.PropRecurrenceRule) != nil {
		t.Fatal("the detached occurrence carries its own recurrence rule")
	}

	// Reopen the moved occurrence using its original slot, then change it again.
	update.ETag = saved.ETag
	h.expect(h.saveEvent(update, "Renamed again"), http.StatusOK)
	saved = h.dav.get(t, path)
	items = saved.Data.Events()
	if len(items) != 3 || valueIn(items[2].Component, ical.PropSummary) != "Renamed again" {
		t.Fatalf("editing the same moved occurrence made new VEVENTs: %+v", items)
	}
	update.RecurrenceID = "2026-10-27T08:00:00Z"
	update.ETag = saved.ETag
	h.expect(h.saveEvent(update, "An occurrence that never existed"), http.StatusNotFound)

	// The series can still be renamed. Moving its anchor would change how
	// its users find the overrides, so that requires a separate operation.
	whole, err := extractEventData(&saved)
	if err != nil {
		t.Fatal(err)
	}
	h.expect(h.saveEvent(whole, "The entire series"), http.StatusOK)
	saved = h.dav.get(t, path)
	whole.ETag = saved.ETag
	whole.Start = "2026-10-18T07:15:00Z"
	h.expect(h.saveEvent(whole, "Would move the entire series"), http.StatusConflict)
	if got := h.dav.get(t, path); len(got.Data.Events()) != 3 || got.ETag != saved.ETag {
		t.Fatalf("refused change altered a series with overrides: %+v", got)
	}
}

func TestDeletingOneOccurrenceAddsADateExclusion(t *testing.T) {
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
END:VEVENT
BEGIN:VEVENT
UID:course
SUMMARY:Moved course
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE:20260921
DTSTART;VALUE=DATE:20260922
DTEND;VALUE=DATE:20260923
END:VEVENT
END:VCALENDAR
`))
	opened := h.dav.get(t, path)
	endpoint := "/calendar/events/" + pathParam(path) + "?recurrenceId=2026-09-21&etag="
	h.expect(h.do("DELETE", endpoint+url.QueryEscape(opened.ETag), nil), http.StatusOK)
	stored := h.dav.get(t, path)
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+opened.ETag+`"` {
		t.Fatalf("write used If-Match %v, want %q", got, opened.ETag)
	}
	master := itip.Master(stored.Data)
	excluded := master.Props.Get(ical.PropExceptionDates)
	if len(stored.Data.Events()) != 1 || excluded == nil || excluded.Value != "20260921" || excluded.ValueType() != ical.ValueDate {
		t.Fatalf("one date exclusion %v, %d remaining components", excluded, len(stored.Data.Events()))
	}
	reply := h.do("GET", "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-09-29T00:00:00Z&instances=1", nil)
	h.expect(reply, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(reply, &listed)
	if len(listed.Events) != 2 || listed.Events[0].RecurrenceID != "2026-09-14" || listed.Events[1].RecurrenceID != "2026-09-28" {
		t.Fatalf("after deleting the moved course, listed %+v", listed.Events)
	}
	if !listed.Events[0].CanEditOccurrence || !listed.Events[1].CanEditOccurrence {
		t.Fatal("the remaining personal occurrences cannot be edited")
	}
	h.expect(h.do("DELETE", endpoint+url.QueryEscape(stored.ETag), nil), http.StatusNotFound)
}

func TestDeletingOneOccurrenceRefusesStaleOrSomeoneElsesSeries(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "meeting.ics"
	cal := eventCalendar("meeting", "Meeting")
	itip.Master(cal).Props.SetText(ical.PropRecurrenceRule, "FREQ=WEEKLY")
	h.dav.save(path, cal)
	endpoint := "/calendar/events/" + pathParam(path) + "?recurrenceId=2026-09-21T09%3A00%3A00Z&etag="
	h.expect(h.do("DELETE", endpoint+"old", nil), http.StatusPreconditionFailed)
	h.expect(h.do("DELETE", "/calendar/events/"+pathParam(path)+"?recurrenceId=", nil), http.StatusBadRequest)
	h.expect(h.do("DELETE", "/calendar/events/"+pathParam(path)+"?recurrenceId=%xx", nil), http.StatusBadRequest)
	organizer := ical.NewProp(ical.PropOrganizer)
	organizer.Value = "mailto:grace@example.org"
	itip.Master(cal).Props.Set(organizer)
	h.dav.save(path, cal)
	opened := h.dav.get(t, path)
	h.expect(h.do("DELETE", endpoint+url.QueryEscape(opened.ETag), nil), http.StatusConflict)
	if got := h.dav.get(t, path); got.ETag != opened.ETag || len(h.dav.ifMatch) != 0 {
		t.Fatalf("refused delete changed the series: %+v", got)
	}
	listed := string(h.do("GET", "/calendar/events?start=2026-09-21T00:00:00Z&end=2026-09-22T00:00:00Z&instances=1", nil).body)
	if strings.Contains(listed, `"canEditOccurrence":true`) || strings.Contains(listed, `"canCancelOccurrence":true`) {
		t.Fatal("the listing offered a scoped write for someone else's meeting")
	}
}
