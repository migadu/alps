package alpscaldav

import (
	"net/http"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

const meetingToEdit = `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:meeting-edit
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
UID:meeting-edit
SUMMARY:Detached sibling
DTSTAMP:20260901T000000Z
RECURRENCE-ID:20261101T070000Z
DTSTART:20261101T110000Z
DTEND:20261101T120000Z
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=TENTATIVE:mailto:charles@example.org
SEQUENCE:6
END:VEVENT
END:VCALENDAR
`

func TestOrganizerEditsOnlyTheSelectedOccurrence(t *testing.T) {
	for _, mode := range []string{"email", "caldav"} {
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: (&davFront{autoSchedule: mode == "caldav"}).wrap})
			path := testCalendar + "meeting-edit.ics"
			cal := parseICS(t, meetingToEdit)
			version := h.dav.save(path, cal)
			notify := true
			req := eventRequest{EventData: EventData{
				Path: path, ETag: version, RecurrenceID: "2026-10-25T07:00:00Z",
				Summary: "Moved weekly meeting", Start: "2026-10-26T14:00:00Z", End: "2026-10-26T15:00:00Z",
			}, Notify: &notify}
			endpoint := "/calendar/events/" + pathParam(path) + "/edit"
			h.dav.beforePut = func() { h.dav.save(path, cal) }
			h.expect(h.do("POST", endpoint, req), http.StatusPreconditionFailed)
			h.dav.beforePut = nil
			if len(mails.messages()) != 0 {
				t.Fatal("a competing update produced a scheduling message")
			}
			h.dav.ifMatch = nil
			req.ETag = h.dav.get(t, path).ETag
			r := h.do("POST", endpoint, req)
			h.expect(r, http.StatusOK)
			var saved eventSaved
			h.decode(r, &saved)

			stored := h.dav.get(t, path).Data
			if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+req.ETag+`"` {
				t.Fatalf("wrong conditional write: %v", got)
			}
			assertRecurringMeetingEdit(t, stored)
			item := stored.Events()[2].Component
			guest := itip.Attendee(item, "grace@example.org")
			if guest == nil || itip.PartyOf(guest).Status != itip.NeedsAction {
				t.Fatal("the rescheduled guest was not asked again")
			}
			if mode == "caldav" {
				if len(mails.messages()) != 0 || saved.Sent || saved.SendFailed {
					t.Fatalf("server scheduling duplicated email: %+v", saved)
				}
				return
			}
			sent := mails.messages()
			if len(sent) != 1 || !saved.Sent || recipients(sent[0]) != "grace@example.org" {
				t.Fatalf("wrong audience for the edit: %+v, %d emails", saved, len(sent))
			}
			method, message, _ := calendarPart(t, sent[0])
			if method != "REQUEST" || len(message.Events()) != 1 {
				t.Fatalf("the message covers other slots: %s %+v", method, message.Events())
			}
			assertMovedMeetingOccurrence(t, message.Events()[0].Component)
		})
	}
}

func TestApplyingAnOccurrenceRequestRetainsTheAttendeesSeries(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "meeting-edit.ics"
	serialized := strings.NewReplacer("mailto:ada@example.com", "mailto:boss@example.org", "mailto:grace@example.org", "mailto:ada@example.com").Replace(meetingToEdit)
	h.dav.save(path, parseICS(t, serialized))
	// The organizer emails an iTIP REQUEST for a generated occurrence.
	uid := h.deliver("boss@example.org", "one meeting occurrence moved", `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
METHOD:REQUEST
BEGIN:VEVENT
UID:meeting-edit
SUMMARY:Moved weekly meeting
DTSTAMP:20260916T080000Z
RECURRENCE-ID:20261025T070000Z
DTSTART:20261026T140000Z
DTEND:20261026T150000Z
ORGANIZER:mailto:boss@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com
SEQUENCE:6
END:VEVENT
END:VCALENDAR
`)
	if view := h.invitation(uid); view.State != invUpdate {
		t.Fatalf("the attendee was not offered an update: %+v", view)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	assertRecurringMeetingEdit(t, h.dav.get(t, path).Data)
}

func assertRecurringMeetingEdit(t *testing.T, cal *ical.Calendar) {
	t.Helper()
	master := itip.Master(cal)
	if cal.Props.Get(ical.PropMethod) != nil || valueIn(master, ical.PropSummary) != "Weekly meeting" ||
		itip.Sequence(master) != 5 || valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;COUNT=4" ||
		len(cal.Events()) != 3 || valueIn(cal.Events()[1].Component, ical.PropSummary) != "Detached sibling" {
		t.Fatalf("update changed the series or a sibling: %+v", cal.Events())
	}
	assertMovedMeetingOccurrence(t, cal.Events()[2].Component)
}

func TestEventLinkOrganizerMeetingOccurrenceCanEdit(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "meeting-edit.ics"
	h.dav.save(path, parseICS(t, meetingToEdit))
	r := h.do(http.MethodGet, linkedEventPath(path, "meeting-edit", "2026-10-25T07:00:00Z"), nil)
	h.expect(r, http.StatusOK)
	var linked struct{ Event EventData }
	h.decode(r, &linked)
	if !linked.Event.CanEditOccurrence || !linked.Event.CanCancelOccurrence {
		t.Fatalf("organizer meeting occurrence link permissions = {edit:%v cancel:%v}, want {true true}",
			linked.Event.CanEditOccurrence, linked.Event.CanCancelOccurrence)
	}
}

func TestOrganizerOccurrenceEditResolvesConflictWithoutSendingTime(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "all-day-meeting.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:all-day-meeting
SUMMARY:Weekly offsite
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20261018
DTEND;VALUE=DATE:20261019
RRULE:FREQ=WEEKLY;COUNT=3
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
SEQUENCE:2
END:VEVENT
END:VCALENDAR
`))
	version := h.dav.get(t, path).ETag
	req := map[string]any{
		"path":         path,
		"etag":         version,
		"recurrenceId": "2026-10-25",
		"summary":      "Revised offsite",
		"fields":       []string{"summary"},
		"notify":       false,
	}
	r := h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", req)
	h.expect(r, http.StatusOK)
	stored := h.dav.get(t, path).Data
	if len(stored.Events()) != 2 || valueIn(stored.Events()[1].Component, ical.PropSummary) != "Revised offsite" {
		t.Fatalf("conflict resolution did not update occurrence summary: %+v", stored.Events())
	}
}

func assertMovedMeetingOccurrence(t *testing.T, item *ical.Component) {
	t.Helper()
	if itip.UID(item) != "meeting-edit" || valueIn(item, ical.PropRecurrenceID) != "20261025T070000Z" ||
		valueIn(item, ical.PropDateTimeStart) != "20261026T140000Z" || valueIn(item, ical.PropDateTimeEnd) != "20261026T150000Z" ||
		itip.Sequence(item) != 6 || item.Props.Get(ical.PropRecurrenceRule) != nil {
		t.Fatalf("the moved occurrence has the wrong identity or details: %+v", item.Props)
	}
}
