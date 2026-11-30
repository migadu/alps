package alpscaldav

import (
	"net/http"
	"net/url"
	"sync"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestEventConflictRecoveryReadsAndWritesTheReviewedVersion(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "review.ics"
	latest := eventCalendar("review", "Latest title")
	master := itip.Master(latest)
	master.Props.SetText(ical.PropLocation, "Room B")
	h.dav.save(path, latest)

	apiPath := "/calendar/events/" + pathParam(path)
	r := h.do(http.MethodGet, apiPath, nil)
	h.expect(r, http.StatusOK)
	var reviewed EventData
	h.decode(r, &reviewed)
	if reviewed.Summary != "Latest title" || reviewed.Location != "Room B" || reviewed.ETag == "" {
		t.Fatalf("reviewed %+v", reviewed)
	}

	// The stale draft names Room A and the user selected only its title.
	draft := map[string]any{"summary": "My title", "location": "Room A", "etag": reviewed.ETag, "resolveFields": []string{"summary"}}
	once := sync.Once{}
	h.dav.beforePut = func() {
		once.Do(func() {
			newer := itip.Clone(latest)
			itip.Master(newer).Props.SetText(ical.PropLocation, "Room C")
			h.dav.save(path, newer)
		})
	}
	h.expect(h.do(http.MethodPost, apiPath+"/edit", draft), http.StatusPreconditionFailed)
	if len(h.dav.ifMatch) != 1 || h.dav.ifMatch[0] != `"`+reviewed.ETag+`"` {
		t.Fatalf("PUT preconditions %q, want If-Match on %q", h.dav.ifMatch, reviewed.ETag)
	}

	r = h.do(http.MethodGet, apiPath, nil)
	h.expect(r, http.StatusOK)
	h.decode(r, &reviewed)
	if reviewed.Location != "Room C" || reviewed.Summary != "Latest title" {
		t.Fatalf("reviewed %+v after the second conflict", reviewed)
	}
	draft["etag"] = reviewed.ETag
	h.expect(h.do(http.MethodPost, apiPath+"/edit", draft), http.StatusOK)
	stored := itip.Master(h.dav.get(t, path).Data)
	location, _ := stored.Props.Text(ical.PropLocation)
	if got := summaryOf(t, h.dav.get(t, path)); got != "My title" || location != "Room C" {
		t.Fatalf("stored title %q and location %q", got, location)
	}
}

func TestEventConflictRecoveryRequiresAStrongETag(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "review.ics"
	h.dav.save(path, eventCalendar("review", "Original title"))
	body := meetingBody("New title")
	body["resolveFields"] = []string{"summary"}
	for _, etag := range []string{"", `W/"v1"`} {
		body["etag"] = etag
		h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", body), http.StatusPreconditionRequired)
	}
}

func TestEventConflictRecoveryProtectsAndAppliesExtendedFields(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "extended.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//ALPS//EN
VERSION:2.0
BEGIN:VEVENT
UID:extended
SUMMARY:Latest title
LOCATION:Room B
CLASS:PRIVATE
CONFERENCE;VALUE=URI;FEATURE=VIDEO:https://meet.example.com/latest
DTSTAMP:20260901T000000Z
DTSTART:20260916T080000Z
DTEND:20260916T090000Z
RRULE:FREQ=DAILY;COUNT=4
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT30M
DESCRIPTION:Reminder
END:VALARM
END:VEVENT
END:VCALENDAR
`))

	apiPath := "/calendar/events/" + pathParam(path)
	r := h.do(http.MethodGet, apiPath, nil)
	h.expect(r, http.StatusOK)
	var reviewed EventData
	h.decode(r, &reviewed)

	// Selecting only summary must leave conferenceLink, classification, reminders, and rrule untouched.
	draft := map[string]any{
		"summary":        "My title",
		"conferenceLink": "https://meet.example.com/stale",
		"classification": "PUBLIC",
		"reminders":      []map[string]any{{"amount": 5, "unit": "minute", "when": "before-start"}},
		"repeatDraft":    map[string]any{"frequency": "WEEKLY", "interval": 1},
		"etag":           reviewed.ETag,
		"resolveFields":  []string{"summary"},
	}
	h.expect(h.do(http.MethodPost, apiPath+"/edit", draft), http.StatusOK)
	stored := itip.Master(h.dav.get(t, path).Data)
	link, _ := eventLinks(stored.Props)
	if got := summaryOf(t, h.dav.get(t, path)); got != "My title" {
		t.Fatalf("summary = %q, want My title", got)
	}
	if link == nil || *link != "https://meet.example.com/latest" {
		t.Fatalf("conferenceLink overwritten to %v, want latest", link)
	}
	if got := eventClassification(stored.Props); got != "PRIVATE" {
		t.Fatalf("classification overwritten to %q, want PRIVATE", got)
	}
	if reminders, _ := remindersOf(stored); len(reminders) != 1 || reminders[0].Amount != 30 || reminders[0].Unit != "minute" {
		t.Fatalf("reminders overwritten to %+v, want 30m", reminders)
	}
	if prop := stored.Props.Get(ical.PropRecurrenceRule); prop == nil || prop.Value != "FREQ=DAILY;COUNT=4" {
		t.Fatalf("rrule overwritten to %v, want FREQ=DAILY;COUNT=4", prop)
	}

	// Selecting extended fields explicitly applies only those fields and keeps location and rrule.
	r = h.do(http.MethodGet, apiPath, nil)
	h.expect(r, http.StatusOK)
	h.decode(r, &reviewed)
	extendedDraft := map[string]any{
		"conferenceLink": "https://meet.example.com/draft",
		"classification": "CONFIDENTIAL",
		"reminders":      []map[string]any{{"amount": 10, "unit": "minute", "when": "before-start"}},
		"location":       "Stale Room",
		"etag":           reviewed.ETag,
		"resolveFields":  []string{"conferenceLink", "classification", "reminders"},
	}
	h.expect(h.do(http.MethodPost, apiPath+"/edit", extendedDraft), http.StatusOK)
	stored = itip.Master(h.dav.get(t, path).Data)
	link, _ = eventLinks(stored.Props)
	loc, _ := stored.Props.Text(ical.PropLocation)
	if link == nil || *link != "https://meet.example.com/draft" || eventClassification(stored.Props) != "CONFIDENTIAL" || loc != "Room B" {
		t.Fatalf("extended resolution got link=%v class=%q loc=%q", link, eventClassification(stored.Props), loc)
	}
	if reminders, _ := remindersOf(stored); len(reminders) != 1 || reminders[0].Amount != 10 || reminders[0].Unit != "minute" {
		t.Fatalf("reminders after extended resolution = %+v, want 10m", reminders)
	}
}

func TestEventConflictRecoveryReadsReadOnlyEvent(t *testing.T) {
	h := newHarness(t)
	h.dav.calendars = threeCalendars()
	h.dav.calendars[0].ReadOnly = true
	path := testCalendar + "shared.ics"
	h.dav.save(path, eventCalendar("shared", "Shared meeting"))

	r := h.do(http.MethodGet, "/calendar/events/"+pathParam(path), nil)
	h.expect(r, http.StatusOK)
	var latest EventData
	h.decode(r, &latest)
	if !latest.ReadOnly || latest.Summary != "Shared meeting" {
		t.Fatalf("read-only GET event returned %+v, want ReadOnly=true", latest)
	}
	h.expect(h.do(http.MethodGet, "/calendar/events/"+pathParam("/other/cal/x.ics"), nil), http.StatusForbidden)
}

func TestOccurrenceConflictRecoveryUsesTheOriginalSlot(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "class.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VEVENT
UID:class
SUMMARY:Class
LOCATION:Room B
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260914
DTEND;VALUE=DATE:20260916
RRULE:FREQ=WEEKLY
END:VEVENT
END:VCALENDAR
`))
	apiPath := "/calendar/events/" + pathParam(path)
	key := "2026-09-21"
	r := h.do(http.MethodGet, apiPath+"?recurrenceId="+url.QueryEscape(key), nil)
	h.expect(r, http.StatusOK)
	var reviewed EventData
	h.decode(r, &reviewed)
	if reviewed.RecurrenceID != key || reviewed.Start != "2026-09-21T00:00:00Z" || reviewed.End != "2026-09-23T00:00:00Z" {
		t.Fatalf("reviewed the wrong occurrence: %+v", reviewed)
	}

	draft := map[string]any{"summary": "Revised class", "etag": reviewed.ETag, "recurrenceId": key, "resolveFields": []string{"summary"}}
	h.expect(h.do(http.MethodPost, apiPath+"/edit", draft), http.StatusOK)
	stored := h.dav.get(t, path)
	items := stored.Data.Events()
	if len(items) != 2 || valueIn(items[0].Component, ical.PropSummary) != "Class" {
		t.Fatalf("a reviewed occurrence edit changed its series: %+v", items)
	}
	override := items[1].Component
	if valueIn(override, ical.PropRecurrenceID) != "20260921" ||
		valueIn(override, ical.PropDateTimeStart) != "20260921" ||
		valueIn(override, ical.PropDateTimeEnd) != "20260923" ||
		valueIn(override, ical.PropSummary) != "Revised class" ||
		valueIn(override, ical.PropLocation) != "Room B" {
		t.Fatalf("review changed the occurrence's identity, times or location: %+v", override.Props)
	}
}
