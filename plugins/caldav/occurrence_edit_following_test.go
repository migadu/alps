package alpscaldav

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestOrganizerEditsMeetingFromTheOriginalSlotForward(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, 10, 26, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	path := testCalendar + "meeting-edit.ics"
	cal := parseICS(t, strings.Replace(meetingToEdit, ";COUNT=4", "", 1))
	version := h.dav.save(path, cal)
	req := map[string]any{
		"etag": version, "recurrenceId": "2026-10-25T07:00:00Z", "following": true,
		"summary": "Revised weekly meeting", "start": "2026-10-25T09:00:00Z", "end": "2026-10-25T10:00:00Z", "notify": true,
	}
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"
	h.dav.beforePut = func() { h.dav.save(path, cal) }
	h.expect(h.do("POST", endpoint, req), http.StatusPreconditionFailed)
	h.dav.beforePut = nil
	if len(mails.messages()) != 0 {
		t.Fatal("an edit that lost its version race sent a scheduling message")
	}
	h.dav.ifMatch = nil
	current := h.dav.get(t, path).ETag
	req["etag"] = current
	h.expect(h.do("POST", endpoint, req), http.StatusOK)
	stored := h.dav.get(t, path).Data
	assertMeetingRange(t, stored)
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+current+`"` {
		t.Fatalf("range edit used wrong conditional version: %v", got)
	}
	sent := mails.messages()
	if len(sent) != 1 || recipients(sent[0]) != "grace@example.org" {
		t.Fatalf("wanted one message to the guests of the changed range, got %d", len(sent))
	}
	method, message, _ := calendarPart(t, sent[0])
	if method != "REQUEST" || len(message.Events()) != 1 {
		t.Fatalf("wanted one scoped REQUEST, got %s with %d events", method, len(message.Events()))
	}
	assertRangeID(t, message.Events()[0].Component)
}

func TestServerSchedulesEveryExactSlotInFiniteMeetingEdit(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: (&davFront{autoSchedule: true}).wrap})
	path := testCalendar + "meeting-edit.ics"
	const first = "2026-10-25T07:00:00Z"
	cal := parseICS(t, meetingToEdit)
	version := h.dav.save(path, cal)
	req := map[string]any{
		"etag": version, "recurrenceId": first, "following": true,
		"summary": "Revised weekly meeting", "start": "2026-10-25T09:00:00Z", "end": "2026-10-25T10:00:00Z", "notify": true,
	}
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"
	h.expect(h.do("POST", endpoint, req), http.StatusOK)
	stored := h.dav.get(t, path)
	master := itip.Master(stored.Data)
	if len(stored.Data.Events()) != 4 || valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;COUNT=4" ||
		valueIn(master, ical.PropSummary) != "Weekly meeting" || valueIn(stored.Data.Events()[1].Component, ical.PropSummary) != "Detached sibling" {
		t.Fatalf("range edit modified the master, independent occurrence or wrong number of slots: %+v", stored.Data.Events())
	}
	for i, day := range []string{"20261025", "20261108"} {
		item := stored.Data.Events()[i+2].Component
		id := item.Props.Get(ical.PropRecurrenceID)
		if id == nil || id.Value != day+"T070000Z" || id.Params.Get(ical.ParamRange) != "" ||
			valueIn(item, ical.PropDateTimeStart) != day+"T090000Z" || itip.Sequence(item) != 6 ||
			itip.PartyOf(itip.Attendee(item, "grace@example.org")).Status != itip.NeedsAction {
			t.Fatalf("the server did not receive an exact update for %s: %+v", day, item.Props)
		}
	}
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+version+`"` || len(mails.messages()) != 0 {
		t.Fatalf("want a single conditional write with no duplicate email: %v; %d emails", got, len(mails.messages()))
	}

	// Changing this range again should keep its slots together and preserve
	// the exception that was independently authored before either range edit.
	req["etag"] = stored.ETag
	req["summary"] = "Newer weekly meeting"
	h.expect(h.do("POST", endpoint, req), http.StatusOK)
	stored = h.dav.get(t, path)
	if len(stored.Data.Events()) != 4 || valueIn(stored.Data.Events()[3].Component, ical.PropSummary) != "Newer weekly meeting" ||
		valueIn(stored.Data.Events()[1].Component, ical.PropSummary) != "Detached sibling" {
		t.Fatalf("the second range edit lost a future slot or independent exception: %+v", stored.Data.Events())
	}
}

func TestApplyingRangeRequestKeepsEarlierAndSeparateOccurrences(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, 10, 26, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	path := testCalendar + "meeting-edit.ics"
	series := strings.NewReplacer("mailto:ada@example.com", "mailto:boss@example.org", "mailto:grace@example.org", "mailto:ada@example.com", ";COUNT=4", "").Replace(meetingToEdit)
	h.dav.save(path, parseICS(t, series))
	uid := h.deliver("boss@example.org", "future meetings moved", `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
METHOD:REQUEST
BEGIN:VEVENT
UID:meeting-edit
SUMMARY:Revised weekly meeting
DTSTAMP:20260916T080000Z
RECURRENCE-ID;RANGE=THISANDFUTURE:20261025T070000Z
DTSTART:20261025T090000Z
DTEND:20261025T100000Z
ORGANIZER:mailto:boss@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com
SEQUENCE:6
END:VEVENT
END:VCALENDAR
`)
	if view := h.invitation(uid); view.State != invUpdate {
		t.Fatalf("the organizer's scoped update was not offered: %+v", view)
	}
	h.dav.ifMatch = nil
	current := h.dav.get(t, path).ETag
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	assertMeetingRange(t, h.dav.get(t, path).Data)
	if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+current+`"` {
		t.Fatalf("applying range request used wrong conditional version: %v", got)
	}
	h.expect(h.do("POST", "/calendar/invitation/respond", invitationRequest{Mailbox: "INBOX", UID: uid, Status: "tentative"}), http.StatusOK)
	stored := h.dav.get(t, path).Data
	assertMeetingRange(t, stored)
	if statusOf(t, stored, "ada@example.com") != itip.Accepted ||
		itip.PartyOf(itip.Attendee(stored.Events()[2].Component, "ada@example.com")).Status != itip.Tentative {
		t.Fatal("the answer changed the entire series instead of only the affected range")
	}
	sent := mails.messages()
	if len(sent) != 1 || recipients(sent[0]) != "boss@example.org" {
		t.Fatalf("wanted one scoped reply to the organizer, got %d", len(sent))
	}
	method, reply, _ := calendarPart(t, sent[0])
	if method != "REPLY" || len(reply.Events()) != 1 {
		t.Fatalf("wanted one scoped REPLY, got %s with %d events", method, len(reply.Events()))
	}
	assertRangeID(t, reply.Events()[0].Component)
}

func assertMeetingRange(t *testing.T, cal *ical.Calendar) {
	t.Helper()
	master := itip.Master(cal)
	if cal.Props.Get(ical.PropMethod) != nil || len(cal.Events()) != 3 ||
		valueIn(master, ical.PropSummary) != "Weekly meeting" || itip.Sequence(master) != 5 ||
		valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY" ||
		valueIn(cal.Events()[1].Component, ical.PropSummary) != "Detached sibling" {
		t.Fatalf("the range edit modified the series master or another detached instance: %+v", cal.Events())
	}
	assertRangeID(t, cal.Events()[2].Component)
	from := time.Date(2026, 10, 18, 0, 0, 0, 0, time.UTC)
	instances, err := occurrences(context.Background(), cal, master, from, from.AddDate(0, 0, 22))
	if err != nil || len(instances) != 4 || instances[0].start.Hour() != 7 || instances[1].start.Hour() != 9 ||
		instances[2].start.Hour() != 11 || instances[3].start.Hour() != 9 ||
		valueIn(instances[3].item, ical.PropSummary) != "Revised weekly meeting" {
		t.Fatalf("the earlier occurrence, exception or changed dates were wrong: %+v, %v", instances, err)
	}
}

func assertRangeID(t *testing.T, item *ical.Component) {
	t.Helper()
	id := item.Props.Get(ical.PropRecurrenceID)
	if id == nil || id.Value != "20261025T070000Z" || id.Params.Get(ical.ParamRange) != "THISANDFUTURE" ||
		item.Props.Get(ical.PropRecurrenceRule) != nil {
		t.Fatalf("expected the original recurrence identity and range: %+v", item.Props)
	}
}

func TestEventLinkOrganizerMeetingRangePermissions(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "meeting-range.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:meeting-range
SUMMARY:Weekly meeting
DTSTAMP:20260901T000000Z
DTSTART:20261018T070000Z
DTEND:20261018T080000Z
RRULE:FREQ=WEEKLY;COUNT=4
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
SEQUENCE:5
END:VEVENT
BEGIN:VEVENT
UID:meeting-range
SUMMARY:Revised weekly meeting
DTSTAMP:20260902T000000Z
RECURRENCE-ID;RANGE=THISANDFUTURE:20261025T070000Z
DTSTART:20261025T090000Z
DTEND:20261025T100000Z
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:grace@example.org
SEQUENCE:6
END:VEVENT
END:VCALENDAR
`))
	r := h.do(http.MethodGet, linkedEventPath(path, "meeting-range", "2026-10-25T07:00:00Z"), nil)
	h.expect(r, http.StatusOK)
	var anchor struct{ Event map[string]any }
	h.decode(r, &anchor)
	if anchor.Event["canEditOccurrence"] == true || anchor.Event["canEditFollowing"] != true ||
		anchor.Event["canCancelOccurrence"] == true || anchor.Event["canCancelFollowing"] != true {
		t.Fatalf("meeting range anchor link permissions = %+v", anchor.Event)
	}
	later := h.do(http.MethodGet, linkedEventPath(path, "meeting-range", "2026-11-01T07:00:00Z"), nil)
	h.expect(later, http.StatusOK)
	var shifted struct{ Event map[string]any }
	h.decode(later, &shifted)
	if shifted.Event["canEditOccurrence"] != true || shifted.Event["canEditFollowing"] != true ||
		shifted.Event["canCancelOccurrence"] != true || shifted.Event["canCancelFollowing"] != true {
		t.Fatalf("meeting shifted occurrence link permissions = %+v", shifted.Event)
	}
}

func TestOrganizerServerMeetingRangeResolvesConflictWithoutSendingTime(t *testing.T) {
	h := startHarness(t, harnessOptions{wrap: (&davFront{autoSchedule: true}).wrap})
	path := testCalendar + "server-range-conflict.ics"
	version := h.dav.save(path, parseICS(t, meetingToEdit))
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"
	req := map[string]any{
		"etag":          version,
		"recurrenceId":  "2026-10-25T07:00:00Z",
		"following":     true,
		"resolveFields": []string{"summary"},
		"summary":       "Resolved server range",
	}
	h.expect(h.do(http.MethodPost, endpoint, req), http.StatusOK)
	stored := h.dav.get(t, path).Data
	if len(stored.Events()) != 4 {
		t.Fatalf("expected 4 components after server range conflict resolution, got %d", len(stored.Events()))
	}
	for i, day := range []string{"20261025", "20261108"} {
		item := stored.Events()[i+2].Component
		if valueIn(item, ical.PropSummary) != "Resolved server range" ||
			valueIn(item, ical.PropDateTimeStart) != day+"T070000Z" ||
			valueIn(item, ical.PropDateTimeEnd) != day+"T080000Z" {
			t.Fatalf("server range conflict resolution shifted or missed slot %s: %+v", day, item.Props)
		}
	}
}

// saturdayMeeting is at 09:00 in Berlin, whose clocks go back an hour early
// on Sunday 25 October 2026.
const saturdayMeeting = `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:saturday
SUMMARY:Weekly meeting
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20261017T090000
DTEND;TZID=Europe/Berlin:20261017T100000
RRULE:FREQ=WEEKLY;COUNT=4
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
SEQUENCE:1
END:VEVENT
END:VCALENDAR
`

func TestServerRangeMovesEveryOccurrenceToTheSameLocalTime(t *testing.T) {
	h := startHarness(t, harnessOptions{wrap: (&davFront{autoSchedule: true}).wrap})
	path := testCalendar + "saturday.ics"
	version := h.dav.save(path, parseICS(t, saturdayMeeting))
	// Saturday 09:00 to Sunday 09:00, both still in summer time.
	h.expect(h.do("POST", "/calendar/events/"+pathParam(path)+"/edit", map[string]any{
		"etag": version, "recurrenceId": "2026-10-17T07:00:00Z", "following": true,
		"summary": "Weekly meeting", "start": "2026-10-18T07:00:00Z", "end": "2026-10-18T08:00:00Z",
	}), http.StatusOK)

	starts := map[string]string{}
	for _, event := range h.dav.get(t, path).Data.Events() {
		if id := event.Props.Get(ical.PropRecurrenceID); id != nil {
			starts[id.Value] = valueIn(event.Component, ical.PropDateTimeStart) + "-" + valueIn(event.Component, ical.PropDateTimeEnd)
		}
	}
	for slot, want := range map[string]string{
		"20261017T090000": "20261018T090000-20261018T100000",
		"20261024T090000": "20261025T090000-20261025T100000",
		"20261031T090000": "20261101T090000-20261101T100000",
		"20261107T090000": "20261108T090000-20261108T100000",
	} {
		if starts[slot] != want {
			t.Errorf("Saturday %s moved to %q, want %q in Berlin", slot, starts[slot], want)
		}
	}
}

func TestRangeMovesLaterOccurrencesToTheSameLocalTime(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "saturday.ics"
	// The organizer moved the meeting from Saturday to Sunday from the first
	// occurrence on, as email scheduling stores it.
	h.dav.save(path, parseICS(t, strings.Replace(saturdayMeeting, "END:VEVENT\nEND:VCALENDAR", `END:VEVENT
BEGIN:VEVENT
UID:saturday
SUMMARY:Weekly meeting
DTSTAMP:20260902T000000Z
RECURRENCE-ID;TZID=Europe/Berlin;RANGE=THISANDFUTURE:20261017T090000
DTSTART;TZID=Europe/Berlin:20261018T090000
DTEND;TZID=Europe/Berlin:20261018T100000
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
SEQUENCE:2
END:VEVENT
END:VCALENDAR`, 1)))

	r := h.do("GET", "/calendar/events?start=2026-10-12T00:00:00Z&end=2026-11-16T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(r, &listed)
	want := []string{"2026-10-18T07:00:00Z", "2026-10-25T08:00:00Z", "2026-11-01T08:00:00Z", "2026-11-08T08:00:00Z"}
	var got []string
	for _, event := range listed.Events {
		got = append(got, event.Start)
	}
	if strings.Join(got, " ") != strings.Join(want, " ") {
		t.Errorf("listed Sunday occurrences at %v, want 09:00 in Berlin: %v", got, want)
	}

	linked := h.do(http.MethodGet, linkedEventPath(path, "saturday", "2026-10-24T07:00:00Z"), nil)
	h.expect(linked, http.StatusOK)
	var opened struct{ Event EventData }
	h.decode(linked, &opened)
	if opened.Event.Start != "2026-10-25T08:00:00Z" || opened.Event.End != "2026-10-25T09:00:00Z" {
		t.Errorf("the linked occurrence opened at %s-%s, want 09:00 in Berlin", opened.Event.Start, opened.Event.End)
	}
}
