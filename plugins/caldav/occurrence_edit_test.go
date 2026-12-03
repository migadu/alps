package alpscaldav

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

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
			if mode == "email" {
				guest := itip.Attendee(itip.Master(cal), "grace@example.org")
				guest.Params.Set("SCHEDULE-AGENT", "CLIENT")
				guest.Params.Set("SCHEDULE-STATUS", "2.0")
			}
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
			mailedGuest := itip.Attendee(message.Events()[0].Component, "grace@example.org")
			if guest.Params.Get("SCHEDULE-AGENT") != "CLIENT" || mailedGuest == nil ||
				mailedGuest.Params.Get("SCHEDULE-AGENT") != "" || mailedGuest.Params.Get("SCHEDULE-STATUS") != "" {
				t.Fatal("the scheduling parameters did not stay on the stored calendar only")
			}

			notify = false
			req.Summary = "Renamed without email"
			req.ETag = saved.ETag
			h.expect(h.do("POST", endpoint, req), http.StatusOK)
			events := h.dav.get(t, path).Data.Events()
			if len(events) != 3 || len(mails.messages()) != 1 || valueIn(events[2].Component, ical.PropSummary) != req.Summary ||
				valueIn(events[2].Component, ical.PropRecurrenceID) != "20261025T070000Z" || itip.Sequence(events[2].Component) != 7 {
				t.Fatal("the second edit should revise the same occurrence without email")
			}
		})
	}
}

func TestApplyingAnOccurrenceRequestRetainsTheAttendeesSeries(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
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

	r := h.do("POST", "/calendar/invitation/respond", invitationRequest{Mailbox: "INBOX", UID: uid, Status: "tentative"})
	h.expect(r, http.StatusOK)
	stored := h.dav.get(t, path).Data
	assertRecurringMeetingEdit(t, stored)
	if statusOf(t, stored, "ada@example.com") != itip.Accepted ||
		itip.PartyOf(itip.Attendee(stored.Events()[2].Component, "ada@example.com")).Status != itip.Tentative {
		t.Fatal("the answer changed the series instead of the occurrence")
	}
	sent := mails.messages()
	if len(sent) != 1 || recipients(sent[0]) != "boss@example.org" {
		t.Fatalf("wrong reply audience: %d messages", len(sent))
	}
	method, message, _ := calendarPart(t, sent[0])
	if method != "REPLY" || len(message.Events()) != 1 {
		t.Fatalf("the reply covers other slots: %s %+v", method, message.Events())
	}
	assertMovedMeetingOccurrence(t, message.Events()[0].Component)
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

// The organizer's app names one day of an all-day series with a Berlin time
// in an update of that day, or of that day and the following ones. ALPS
// applies it to the day it names, stores it as a date, the series' own form,
// and keeps the attendee's answer and reminder.
func TestApplyingAnAllDayOccurrenceUpdateNamedWithATime(t *testing.T) {
	const item = `BEGIN:VEVENT
UID:offsite
DTSTAMP:20260901T000000Z
SEQUENCE:1
DTSTART;VALUE=DATE:20260916
DTEND;VALUE=DATE:20260917
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:ada@example.com
SUMMARY:Offsite
END:VEVENT
`
	const alarm = "BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Offsite\nTRIGGER:-PT15M\nEND:VALARM\n"
	for name, test := range map[string]struct {
		scope string
		want  []string
	}{
		"that day": {"", []string{"2026-09-16 Offsite", "2026-09-23 Offsite in room 4", "2026-09-30 Offsite"}},
		"that day and the following ones": {";RANGE=THISANDFUTURE",
			[]string{"2026-09-16 Offsite", "2026-09-23 Offsite in room 4", "2026-09-30 Offsite in room 4"}},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite.ics"
			series := strings.Replace(item, "SUMMARY:Offsite\n", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:Offsite\n"+alarm, 1)
			h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+series+"END:VCALENDAR\n"))

			update := strings.NewReplacer(
				"DTSTAMP:20260901T000000Z\nSEQUENCE:1\nDTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
				"DTSTAMP:20260914T000000Z\nSEQUENCE:2\nRECURRENCE-ID"+test.scope+";TZID=Europe/Berlin:20260923T000000\n"+
					"DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924",
				"ATTENDEE;PARTSTAT=ACCEPTED:mailto:ada@example.com", "ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com",
				"SUMMARY:Offsite", "SUMMARY:Offsite in room 4").Replace(item)
			uid := h.deliver("grace@example.org", "Offsite on the 23rd changed",
				"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+update+"END:VCALENDAR\n")
			if view := h.invitation(uid); view.State != invUpdate {
				t.Fatalf("the update of the 23rd is %q", view.State)
			}
			h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)

			r := h.do("GET", "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-10-05T00:00:00Z&instances=1", nil)
			h.expect(r, http.StatusOK)
			var listed struct{ Events []EventData }
			h.decode(r, &listed)
			var got []string
			for _, event := range listed.Events {
				got = append(got, event.RecurrenceID+" "+event.Summary)
			}
			if strings.Join(got, "\n") != strings.Join(test.want, "\n") {
				t.Fatalf("listed\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(test.want, "\n"))
			}
			items := h.dav.get(t, path).Data.Events()
			if len(items) != 2 {
				t.Fatalf("stored %d components, want the series and the 23rd", len(items))
			}
			changed := items[1].Component
			id := changed.Props.Get(ical.PropRecurrenceID)
			if id == nil || id.Value != "20260923" || id.Params.Get(ical.ParamValue) != string(ical.ValueDate) ||
				id.Params.Get(ical.ParamRange) != strings.TrimPrefix(test.scope, ";RANGE=") {
				t.Fatalf("the 23rd is stored under %+v, want a date", id)
			}
			if itip.PartyOf(itip.Attendee(changed, "ada@example.com")).Status != itip.Accepted || len(changed.Children) != 1 {
				t.Fatalf("the 23rd lost Ada's answer or reminder: %+v", changed)
			}
		})
	}
}

// offsiteDay is the attendee's copy of one all-day occurrence, the 23rd of
// the organizer's offsite series, or the organizer's update of it.
func offsiteDay(sequence int, id, summary, ada string) string {
	return fmt.Sprintf(`BEGIN:VEVENT
UID:offsite
DTSTAMP:20260914T00%02d00Z
SEQUENCE:%d
RECURRENCE-ID%s
DTSTART;VALUE=DATE:20260923
DTEND;VALUE=DATE:20260924
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=%s:mailto:ada@example.com
SUMMARY:%s
END:VEVENT
`, sequence, sequence, id, ada, summary)
}

// The attendee was invited to the 23rd alone, stored as a date. The
// organizer's app names that day with a Berlin time in one update and as a
// date in the next, or the other way round. Both apply, and the copy keeps
// naming the day as a date.
func TestApplyingUpdatesOfAStandaloneAllDayOccurrenceInEitherForm(t *testing.T) {
	const date, berlin = ";VALUE=DATE:20260923", ";TZID=Europe/Berlin:20260923T000000"
	for name, forms := range map[string][2]string{
		"a Berlin time, then a date": {berlin, date},
		"a date, then a Berlin time": {date, berlin},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite-23rd.ics"
			h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+
				offsiteDay(1, date, "Offsite", "ACCEPTED")+"END:VCALENDAR\n"))
			for i, form := range forms {
				summary := fmt.Sprintf("Offsite in room %d", i+4)
				uid := h.deliver("grace@example.org", summary,
					"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+
						offsiteDay(i+2, form, summary, "NEEDS-ACTION")+"END:VCALENDAR\n")
				if view := h.invitation(uid); view.State != invUpdate {
					t.Fatalf("update %d, named %q, is %q", i+1, form, view.State)
				}
				h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
				items := h.dav.get(t, path).Data.Events()
				if len(items) != 1 || valueIn(items[0].Component, ical.PropSummary) != summary {
					t.Fatalf("update %d stored %+v", i+1, items)
				}
				id := items[0].Props.Get(ical.PropRecurrenceID)
				if id.Value != "20260923" || id.Params.Get(ical.ParamValue) != string(ical.ValueDate) {
					t.Errorf("update %d, named %q, renamed the stored 23rd to %+v", i+1, form, id)
				}
				if itip.PartyOf(itip.Attendee(items[0].Component, "ada@example.com")).Status != itip.Accepted {
					t.Fatalf("update %d dropped Ada's answer", i+1)
				}
			}
		})
	}
}

// The attendee was invited to the 23rd alone, and the copy names that day as
// the organizer's app first did: as a date, with a time at Berlin midnight,
// in Berlin or in UTC, or at UTC midnight. The next update can name the day
// in any of these forms. It is the same all-day occurrence, as it is for a
// cancellation, so the update applies and keeps Ada's answer. The copy then
// names the day as the update does, unless it named it as a date.
func TestApplyingUpdatesOfAStandaloneAllDayOccurrenceStoredInAnyForm(t *testing.T) {
	type form struct{ name, id, value, valueType, tzid string }
	date := form{"a date", ";VALUE=DATE:20260923", "20260923", string(ical.ValueDate), ""}
	forms := []form{
		date,
		{"a Berlin time", ";TZID=Europe/Berlin:20260923T000000", "20260923T000000", "", "Europe/Berlin"},
		{"a UTC time", ":20260922T220000Z", "20260922T220000Z", "", ""},
		{"UTC midnight", ":20260923T000000Z", "20260923T000000Z", "", ""},
	}
	for _, stored := range forms {
		for _, sent := range forms {
			if sent == stored {
				continue
			}
			t.Run("stored as "+stored.name+", sent as "+sent.name, func(t *testing.T) {
				h := newHarness(t)
				h.dav.returnWholeObjects = true
				path := testCalendar + "offsite-23rd.ics"
				h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+
					offsiteDay(1, stored.id, "Offsite", "ACCEPTED")+"END:VCALENDAR\n"))
				const summary = "Offsite in room 4"
				uid := h.deliver("grace@example.org", summary,
					"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+
						offsiteDay(2, sent.id, summary, "NEEDS-ACTION")+"END:VCALENDAR\n")
				if view := h.invitation(uid); view.State != invUpdate || !view.AutoApply {
					t.Fatalf("an update of the stored 23rd reads as %q (applied on opening: %v), want an update", view.State, view.AutoApply)
				}
				h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
				items := h.dav.get(t, path).Data.Events()
				if len(items) != 1 || valueIn(items[0].Component, ical.PropSummary) != summary {
					t.Fatalf("the update stored %+v", items)
				}
				want := sent
				if stored == date {
					want = date
				}
				if id := items[0].Props.Get(ical.PropRecurrenceID); id.Value != want.value ||
					id.Params.Get(ical.ParamValue) != want.valueType || id.Params.Get(ical.ParamTimezoneID) != want.tzid {
					t.Errorf("the updated 23rd is stored under %+v, want %s", id, want.name)
				}
				if itip.PartyOf(itip.Attendee(items[0].Component, "ada@example.com")).Status != itip.Accepted {
					t.Fatal("the update dropped Ada's answer")
				}
			})
		}
	}
}

// The attendee answered the 23rd on its own, tentatively, and set a reminder
// for it. The organizer then changes the series from the 23rd on. That
// change answers for the 23rd and every later day, so it takes the series'
// answer and reminders, not the ones Ada gave that day alone.
func TestARangeUpdateDoesNotTakeOneDaysAnswer(t *testing.T) {
	for name, id := range map[string]string{
		"named as a date":          ";RANGE=THISANDFUTURE;VALUE=DATE:20260923",
		"named with a Berlin time": ";RANGE=THISANDFUTURE;TZID=Europe/Berlin:20260923T000000",
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite.ics"
			series := strings.NewReplacer("RECURRENCE-ID;VALUE=DATE:20260923\n", "", "DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924",
				"DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917\nRRULE:FREQ=WEEKLY;COUNT=3").
				Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", "ACCEPTED"))
			tentative := strings.Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", "TENTATIVE"),
				"END:VEVENT", "BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Bring the slides\nTRIGGER:-PT1H\nEND:VALARM\nEND:VEVENT", 1)
			h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+series+tentative+"END:VCALENDAR\n"))

			uid := h.deliver("grace@example.org", "Offsite moves from the 23rd on",
				"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+
					offsiteDay(2, id, "Offsite at the new venue", "NEEDS-ACTION")+"END:VCALENDAR\n")
			if view := h.invitation(uid); view.State != invUpdate {
				t.Fatalf("the change from the 23rd on is %q", view.State)
			}
			h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
			items := h.dav.get(t, path).Data.Events()
			if len(items) != 2 || valueIn(items[1].Component, ical.PropSummary) != "Offsite at the new venue" {
				t.Fatalf("stored %+v, want the series and its change from the 23rd on", items)
			}
			changed := items[1].Component
			if changed.Props.Get(ical.PropRecurrenceID).Params.Get(ical.ParamRange) == "" {
				t.Fatalf("the change from the 23rd on is stored for that day alone: %+v", changed.Props)
			}
			if status := itip.PartyOf(itip.Attendee(changed, "ada@example.com")).Status; status != itip.Accepted || len(changed.Children) != 0 {
				t.Fatalf("the change from the 23rd on took that day's answer %s or its %d reminders", status, len(changed.Children))
			}
		})
	}
}

func TestADelayedRangeUpdateKeepsNewerOccurrences(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, 9, 15, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })

	const header = "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"
	const date = ";VALUE=DATE:20260923"
	const rangeDate = ";RANGE=THISANDFUTURE;VALUE=DATE:20260923"
	const originalDates = "DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924"
	const earlierDates = "DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917"
	series := strings.NewReplacer("RECURRENCE-ID"+date+"\n", "", originalDates, earlierDates+"\nRRULE:FREQ=WEEKLY;COUNT=3").
		Replace(offsiteDay(1, date, "Offsite", itip.Accepted))
	earlierRange := strings.Replace(offsiteDay(3, ";RANGE=THISANDFUTURE;VALUE=DATE:20260916", "Newer range", itip.Accepted),
		originalDates, earlierDates, 1)

	for _, test := range []struct {
		name, ranges string
		single       int
	}{
		{"newer one-off", "", 3},
		{"newer governing range", earlierRange, 1},
	} {
		t.Run(test.name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite.ics"
			stored := series + test.ranges + offsiteDay(test.single, date, "Single change", itip.Tentative)
			version := h.dav.save(path, parseICS(t, header+stored+"END:VCALENDAR\n"))
			uid := h.deliver("grace@example.org", "Delayed range update", header+"METHOD:REQUEST\n"+
				offsiteDay(2, rangeDate, "Delayed range", itip.NeedsAction)+"END:VCALENDAR\n")
			if view := h.invitation(uid); view.State != invOutdated || view.AutoApply || view.Me != "" {
				t.Errorf("the delayed range update should be outdated with no actions, got %+v", view)
			}
			req := invitationRequest{Mailbox: "INBOX", UID: uid, Status: "accepted"}
			for _, action := range []string{"apply", "respond"} {
				if r := h.do(http.MethodPost, "/calendar/invitation/"+action, req); r.status != http.StatusConflict {
					t.Errorf("%s on a delayed range update returned HTTP %d, want 409", action, r.status)
				}
				if saved := h.dav.get(t, path); saved.ETag != version {
					t.Fatalf("%s rewrote the calendar copy from %s to %s", action, version, saved.ETag)
				}
			}
		})
	}
}

func TestInvitationInboxOmitsUnanswerableRangeRequest(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, 9, 15, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })

	const header = "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"
	const date = ";VALUE=DATE:20260923"
	const rangeDate = ";RANGE=THISANDFUTURE;VALUE=DATE:20260923"
	const originalDates = "DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924"
	const earlierDates = "DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917"
	series := strings.NewReplacer("RECURRENCE-ID"+date+"\n", "", originalDates, earlierDates+"\nRRULE:FREQ=WEEKLY;COUNT=3").
		Replace(offsiteDay(1, date, "Offsite", itip.NeedsAction))

	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "offsite.ics"
	stored := series + offsiteDay(1, date, "Single change", itip.Tentative)
	h.dav.save(path, parseICS(t, header+stored+"END:VCALENDAR\n"))

	uid := h.deliver("grace@example.org", "Same-revision range request", header+"METHOD:REQUEST\n"+
		offsiteDay(1, rangeDate, "Offsite range", itip.NeedsAction)+"END:VCALENDAR\n")
	if view := h.invitation(uid); view.State != invAnswer || view.Me != "" {
		t.Fatalf("same-revision range request view = %+v, want state %q with empty Me", view, invAnswer)
	}
	h.expect(h.do(http.MethodPost, "/calendar/invitation/respond", invitationRequest{Mailbox: "INBOX", UID: uid, Status: "accepted"}), http.StatusConflict)
	if page := readInvitationInbox(t, h); len(page.Items) != 0 {
		t.Fatalf("invitation inbox listed unanswerable range request: %+v", page.Items)
	}

	// A newer range update replacing the same single override can be installed
	// and answered, so the inbox still lists it.
	newerUID := h.deliver("grace@example.org", "Newer range update", header+"METHOD:REQUEST\n"+
		offsiteDay(2, rangeDate, "Offsite range updated", itip.NeedsAction)+"END:VCALENDAR\n")
	page := readInvitationInbox(t, h)
	if len(page.Items) != 1 || page.Items[0].MessageUID != newerUID || !page.Items[0].CanRespond {
		t.Fatalf("invitation inbox = %+v, want newer range update %q with CanRespond=true", page.Items, newerUID)
	}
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
		"path":          path,
		"etag":          version,
		"recurrenceId":  "2026-10-25",
		"summary":       "Revised offsite",
		"resolveFields": []string{"summary"},
		"notify":        false,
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

// A moved occurrence of an all-day series can name its day with a time, as
// some apps write it. It is the detached occurrence of that day all the same.
func TestAllDaySeriesTakesAnOccurrenceMovedUnderATimeAsDetached(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "retreat.ics"
	h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VEVENT
UID:retreat
SUMMARY:Retreat
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260914
DTEND;VALUE=DATE:20260915
RRULE:FREQ=DAILY;COUNT=3
END:VEVENT
BEGIN:VEVENT
UID:retreat
SUMMARY:Moved retreat
DTSTAMP:20260901T000000Z
RECURRENCE-ID:20260915T000000Z
DTSTART;VALUE=DATE:20260918
DTEND;VALUE=DATE:20260919
END:VEVENT
END:VCALENDAR
`))
	list := func(want ...string) []EventData {
		t.Helper()
		r := h.do(http.MethodGet, "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-09-21T00:00:00Z&instances=1", nil)
		h.expect(r, http.StatusOK)
		var listing struct{ Events []EventData }
		h.decode(r, &listing)
		var got []string
		for _, event := range listing.Events {
			got = append(got, event.RecurrenceID+" "+event.Start+" "+event.Summary)
		}
		if !slices.Equal(got, want) {
			t.Fatalf("listed\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
		}
		return listing.Events
	}
	moved := list(
		"2026-09-14 2026-09-14T00:00:00Z Retreat",
		"2026-09-16 2026-09-16T00:00:00Z Retreat",
		"2026-09-15 2026-09-18T00:00:00Z Moved retreat",
	)[2]
	if !moved.CanEditOccurrence || moved.CanEditFollowing {
		t.Fatalf("the moved occurrence is not offered as a detached one: %+v", moved)
	}

	// An edit changes that occurrence rather than detaching the day again.
	edit := map[string]any{"etag": moved.ETag, "recurrenceId": moved.RecurrenceID, "summary": "Later retreat", "allDay": true,
		"start": "2026-09-19T00:00:00Z", "end": "2026-09-20T00:00:00Z"}
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", edit), http.StatusOK)
	if events := h.dav.get(t, path).Data.Events(); len(events) != 2 {
		t.Fatalf("the edit stored %d components, want the series and its one moved occurrence", len(events))
	}
	list(
		"2026-09-14 2026-09-14T00:00:00Z Retreat",
		"2026-09-16 2026-09-16T00:00:00Z Retreat",
		"2026-09-15 2026-09-19T00:00:00Z Later retreat",
	)
}

func TestStandaloneAllDayUpdateInUTCKeepsItsAnswerAndAlarm(t *testing.T) {
	const header = "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"
	const alarm = "BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Reminder\nTRIGGER:-PT15M\nEND:VALARM\n"
	onSeptember30 := strings.NewReplacer("20260923", "20260930", "20260924", "20261001")
	stored := onSeptember30.Replace(offsiteDay(1, ";TZID=Europe/Berlin:20260923T000000", "Offsite", itip.Accepted))
	stored = strings.Replace(stored, "END:VEVENT", alarm+"END:VEVENT", 1)
	// The same day, named in UTC by a client in Auckland during summer time.
	update := onSeptember30.Replace(offsiteDay(2, ":20260929T110000Z", "Offsite in room 4", itip.NeedsAction))

	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "offsite.ics"
	h.dav.save(path, parseICS(t, header+stored+"END:VCALENDAR\n"))
	uid := h.deliver("grace@example.org", "Offsite in room 4", header+"METHOD:REQUEST\n"+update+"END:VCALENDAR\n")
	if view := h.invitation(uid); view.State != invUpdate || !view.AutoApply {
		t.Fatalf("same-day update reads as %q, auto-apply %v", view.State, view.AutoApply)
	}
	h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	item := itip.Master(h.dav.get(t, path).Data)
	if status := itip.PartyOf(itip.Attendee(item, "ada@example.com")).Status; status != itip.Accepted || len(item.Children) != 1 {
		t.Fatalf("the update lost the attendee's answer or alarm: status %s, alarms %d", status, len(item.Children))
	}
	if id := item.Props.Get(ical.PropRecurrenceID); id.Value != "20260930" || id.Params.Get(ical.ParamValue) != string(ical.ValueDate) {
		t.Errorf("the confirmed original date was stored as %+v", id)
	}

	const finalSummary = "Offsite in room 7"
	next := onSeptember30.Replace(offsiteDay(3, ";VALUE=DATE:20260923", finalSummary, itip.NeedsAction))
	uid = h.deliver("grace@example.org", finalSummary, header+"METHOD:REQUEST\n"+next+"END:VCALENDAR\n")
	if view := h.invitation(uid); view.State != invUpdate || !view.AutoApply {
		t.Fatalf("the next date-named update reads as %q, auto-apply %v", view.State, view.AutoApply)
	}
	h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	item = itip.Master(h.dav.get(t, path).Data)
	if valueIn(item, ical.PropSummary) != finalSummary ||
		itip.PartyOf(itip.Attendee(item, "ada@example.com")).Status != itip.Accepted || len(item.Children) != 1 {
		t.Fatalf("the second update did not keep the occurrence, answer, and alarm: %+v", item)
	}
}
