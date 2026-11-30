package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestEditingThisAndFollowingKeepsOriginalSlotsAndDetachedExceptions(t *testing.T) {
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
DTSTART;VALUE=DATE:20260907
DTEND;VALUE=DATE:20260908
RRULE:FREQ=WEEKLY;COUNT=5
END:VEVENT
BEGIN:VEVENT
UID:course
SUMMARY:Independent lesson
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE:20260921
DTSTART;VALUE=DATE:20260911
DTEND;VALUE=DATE:20260912
END:VEVENT
END:VCALENDAR
`))
	opened := h.dav.get(t, path)
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"
	edit := map[string]any{"recurrenceId": "2026-09-14", "following": true, "etag": "stale", "summary": "Revised course",
		"start": "2026-09-15T00:00:00Z", "end": "2026-09-16T00:00:00Z", "allDay": true}
	h.expect(h.do(http.MethodPost, endpoint, edit), http.StatusPreconditionFailed)
	edit["etag"] = opened.ETag
	h.expect(h.do(http.MethodPost, endpoint, edit), http.StatusOK)
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+opened.ETag+`"` {
		t.Fatalf("range edit used If-Match %v, want %q", got, opened.ETag)
	}
	stored := h.dav.get(t, path)
	master := itip.Master(stored.Data)
	if valueIn(master, ical.PropDateTimeStart) != "20260907" || valueIn(master, ical.PropSummary) != "Course" ||
		valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;COUNT=5" {
		t.Fatalf("range edit changed the master: %+v", master.Props)
	}
	var marker *ical.Prop
	for _, item := range stored.Data.Events() {
		if valueIn(item.Component, ical.PropSummary) == "Revised course" {
			marker = item.Props.Get(ical.PropRecurrenceID)
		}
	}
	if marker == nil || marker.Value != "20260914" || marker.ValueType() != ical.ValueDate || marker.Params.Get(ical.ParamRange) != "THISANDFUTURE" {
		t.Fatalf("range edit did not preserve the original DATE cutoff: %+v", marker)
	}
	// Editing an ordinary slot again after a range must resolve its original
	// day, even though the range shifted its visible day.
	edit["recurrenceId"] = "2026-09-28"
	edit["following"] = false
	edit["etag"] = stored.ETag
	edit["summary"] = "One revised lesson"
	edit["start"] = "2026-09-29T00:00:00Z"
	edit["end"] = "2026-09-30T00:00:00Z"
	h.expect(h.do(http.MethodPost, endpoint, edit), http.StatusOK)

	reply := h.do(http.MethodGet, "/calendar/events?start=2026-09-07T00:00:00Z&end=2026-10-10T00:00:00Z&instances=1", nil)
	h.expect(reply, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(reply, &listed)
	want := []struct{ id, summary, start string }{
		{"2026-09-07", "Course", "2026-09-07T00:00:00Z"},
		{"2026-09-21", "Independent lesson", "2026-09-11T00:00:00Z"},
		{"2026-09-14", "Revised course", "2026-09-15T00:00:00Z"},
		{"2026-09-28", "One revised lesson", "2026-09-29T00:00:00Z"},
		{"2026-10-05", "Revised course", "2026-10-06T00:00:00Z"},
	}
	if len(listed.Events) != len(want) {
		t.Fatalf("range edit listed %+v", listed.Events)
	}
	for i, expected := range want {
		item := listed.Events[i]
		if item.RecurrenceID != expected.id || item.Summary != expected.summary || item.Start != expected.start {
			t.Errorf("occurrence %d = %+v, want %+v", i, item, expected)
		}
	}
}

func TestEditingThisAndFollowingResolvesConflictWithoutSendingTime(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "course-conflict.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:course-conflict
SUMMARY:Course
LOCATION:Room B
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260907
DTEND;VALUE=DATE:20260908
RRULE:FREQ=WEEKLY;COUNT=4
END:VEVENT
END:VCALENDAR
`))
	latest := h.dav.get(t, path)
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"
	resolved := map[string]any{
		"recurrenceId":  "2026-09-14",
		"following":     true,
		"etag":          latest.ETag,
		"resolveFields": []string{"summary"},
		"summary":       "Resolved course",
	}
	h.expect(h.do(http.MethodPost, endpoint, resolved), http.StatusOK)

	stored := h.dav.get(t, path)
	var rangeEvent *ical.Component
	for _, item := range stored.Data.Events() {
		if id := item.Props.Get(ical.PropRecurrenceID); id != nil && id.Value == "20260914" {
			rangeEvent = item.Component
		}
	}
	if rangeEvent == nil {
		t.Fatalf("missing range override after conflict resolution: %+v", stored.Data.Events())
	}
	if id := rangeEvent.Props.Get(ical.PropRecurrenceID); id.Params.Get(ical.ParamRange) != "THISANDFUTURE" {
		t.Fatalf("resolved range edit lost THISANDFUTURE: %+v", id)
	}
	if got := valueIn(rangeEvent, ical.PropSummary); got != "Resolved course" {
		t.Fatalf("resolved summary = %q, want Resolved course", got)
	}
	if got := valueIn(rangeEvent, ical.PropLocation); got != "Room B" {
		t.Fatalf("resolved range edit overwrote latest location: got %q, want Room B", got)
	}
	if got := valueIn(rangeEvent, ical.PropDateTimeStart); got != "20260914" {
		t.Fatalf("resolved range DTSTART = %q, want 20260914", got)
	}
}
