package alpscaldav

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestCalendarAnswersOnlyTheSelectedOccurrence(t *testing.T) {
	for _, server := range []bool{false, true} {
		mode := "smtp"
		if server {
			mode = "caldav"
		}
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			front := &davFront{autoSchedule: server}
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: front.wrap})
			h.dav.returnWholeObjects = true
			path := testCalendar + "recurring-invitation.ics"
			series := itip.Stored(parseICS(t, strings.Replace(request, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=4\nSUMMARY:", 1)))
			master := itip.Master(series)
			moved := itip.CloneComponent(master)
			moved.Props.Del(ical.PropRecurrenceRule)
			original := time.Date(2026, time.September, 30, 8, 0, 0, 0, time.UTC)
			actual := original.AddDate(0, 0, 1)
			moved.Props.SetDateTime(ical.PropRecurrenceID, original)
			moved.Props.SetDateTime(ical.PropDateTimeStart, actual)
			moved.Props.SetDateTime(ical.PropDateTimeEnd, actual.Add(time.Hour))
			itip.Attendee(moved, testUser).Params.Set(ical.ParamParticipationStatus, itip.Declined)
			series.Children = append(series.Children, moved)
			h.dav.save(path, series)
			object := h.dav.get(t, path)

			endpoint := "/calendar/events/" + pathParam(path) + "/respond"
			const slot = "2026-09-23T08:00:00Z"
			answer := h.do("POST", endpoint, map[string]string{
				"status": "tentative", "etag": object.ETag, "recurrenceId": slot,
			})
			h.expect(answer, http.StatusOK)
			var saved Saved
			h.decode(answer, &saved)

			updated := h.dav.get(t, path)
			bySlot := map[string]*ical.Component{}
			for _, item := range itip.Items(updated.Data) {
				bySlot[valueIn(item, ical.PropRecurrenceID)] = item
			}
			const recurrenceID = "20260923T080000Z"
			changed := bySlot[recurrenceID]
			if len(bySlot) != 3 || changed == nil || valueIn(changed, ical.PropDateTimeStart) != recurrenceID ||
				valueIn(changed, ical.PropDateTimeEnd) != "20260923T090000Z" || changed.Props.Get(ical.PropRecurrenceRule) != nil {
				t.Fatalf("expected a detached copy at the selected occurrence, got %+v", bySlot)
			}
			for id, want := range map[string]string{
				"": itip.NeedsAction, recurrenceID: itip.Tentative, "20260930T080000Z": itip.Declined,
			} {
				item := bySlot[id]
				if item == nil || itip.PartyOf(itip.Attendee(item, testUser)).Status != want {
					t.Errorf("slot %q should have status %q", id, want)
				}
			}

			sent := mails.messages()
			if server {
				if saved.Sent || saved.SendFailed || len(sent) != 0 {
					t.Fatalf("server scheduling produced SMTP mail: %+v, %d emails", saved, len(sent))
				}
			} else {
				if !saved.Sent || saved.SendFailed || len(sent) != 1 || recipients(sent[0]) != "grace@example.org" {
					t.Fatalf("expected one reply to the organizer: %+v, %d emails", saved, len(sent))
				}
				method, reply, _ := calendarPart(t, sent[0])
				items := itip.Items(reply)
				if method != "REPLY" || len(items) != 1 || valueIn(items[0], ical.PropRecurrenceID) != recurrenceID {
					t.Fatalf("wrong reply scope: method %s, items %+v", method, items)
				}
				if attendees := itip.Attendees(items[0]); len(attendees) != 1 || attendees[0].Address != testUser || attendees[0].Status != itip.Tentative {
					t.Fatalf("reply has the wrong attendee or status: %+v", attendees)
				}
			}

			// A write against the pre-reply version must not alter this occurrence.
			h.expect(h.do("POST", endpoint, map[string]string{
				"status": "declined", "etag": object.ETag, "recurrenceId": slot,
			}), http.StatusPreconditionFailed)
			if after := h.dav.get(t, path); after.ETag != updated.ETag || len(mails.messages()) != len(sent) {
				t.Fatal("the stale reply changed the calendar or sent mail")
			}
		})
	}
}

// A guest's app can name an occurrence of an all-day series with a time in
// its own zone. The reply is for the occurrence of that day.
func TestOrganizerRecordsAReplyWithATimeForAnAllDayOccurrence(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "all-day-series.ics"
	mine := strings.Replace(request, "ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com", 1)
	mine = strings.Replace(mine, "ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", 1)
	mine = strings.NewReplacer("DTSTART:20260916T080000Z", "DTSTART;VALUE=DATE:20260916", "DTEND:20260916T090000Z", "DTEND;VALUE=DATE:20260917").Replace(mine)
	h.dav.save(path, itip.Stored(parseICS(t, strings.Replace(mine, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1))))

	reply := strings.NewReplacer("DTSTART;VALUE=DATE:20260916", "RECURRENCE-ID;TZID=Europe/Berlin:20260923T000000\nDTSTART;VALUE=DATE:20260923",
		"DTEND;VALUE=DATE:20260917", "DTEND;VALUE=DATE:20260924").Replace(withMethod(mine, "REPLY"))
	reply = strings.Replace(reply, "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE", 1)
	reply = strings.Replace(reply, "ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "", 1)
	uid := h.deliver("grace@example.org", "Tentative", reply)
	if view := h.invitation(uid); view.State != invReply || !view.AutoApply {
		t.Fatalf("a reply with a time for an all-day occurrence should be ready to record, got %q", view.State)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	items := itip.Items(h.dav.get(t, path).Data)
	if len(items) != 2 || valueIn(items[1], ical.PropRecurrenceID) != "20260923" ||
		valueIn(items[1], ical.PropDateTimeStart) != "20260923" || valueIn(items[1], ical.PropDateTimeEnd) != "20260924" ||
		itip.PartyOf(itip.Attendee(items[1], "grace@example.org")).Status != itip.Tentative ||
		itip.PartyOf(itip.Attendee(items[0], "grace@example.org")).Status != itip.NeedsAction {
		t.Fatalf("reply should change only the occurrence of that day, got %+v", items)
	}
	if view := h.invitation(uid); view.State != invReplied {
		t.Fatalf("already recorded reply has state %q", view.State)
	}
}

func TestOrganizerKeepsTheDateOfAnAllDayReplyAtUTCMidnight(t *testing.T) {
	meeting := strings.NewReplacer(
		"ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com",
		"ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION",
		"DTSTART:20260916T080000Z", "DTSTART;VALUE=DATE:20260916",
		"DTEND:20260916T090000Z", "DTEND;VALUE=DATE:20260917",
	).Replace(request)
	series := strings.Replace(meeting, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1)

	for _, tc := range []struct {
		name, recurrenceID, start, end string
		wantApply                      bool
	}{
		{"missing Tuesday at UTC midnight", "20260922T000000Z", "20260922", "20260923", false},
		{"Wednesday at UTC midnight", "20260923T000000Z", "20260923", "20260924", true},
		{"Wednesday at Berlin midnight in UTC", "20260922T220000Z", "20260923", "20260924", true},
		{"missing Tuesday at New York midnight in UTC", "20260922T040000Z", "20260922", "20260923", false},
		{"missing Thursday at Tokyo midnight in UTC", "20260923T150000Z", "20260924", "20260925", false},
		{"Wednesday at Auckland summer midnight in UTC", "20260922T110000Z", "20260923", "20260924", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "all-day-wednesdays.ics"
			version := h.dav.save(path, itip.Stored(parseICS(t, series)))

			reply := strings.NewReplacer(
				"DTSTART;VALUE=DATE:20260916", "RECURRENCE-ID:"+tc.recurrenceID+"\nDTSTART;VALUE=DATE:"+tc.start,
				"DTEND;VALUE=DATE:20260917", "DTEND;VALUE=DATE:"+tc.end,
				"ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE",
				"ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "",
			).Replace(withMethod(meeting, "REPLY"))
			uid := h.deliver("grace@example.org", "Tentative", reply)
			if view := h.invitation(uid); (view.State == invReply) != tc.wantApply || view.AutoApply != tc.wantApply {
				t.Errorf("reply state %q (auto-apply %v), want recordable %v", view.State, view.AutoApply, tc.wantApply)
			}

			r := h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid})
			after := h.dav.get(t, path)
			if !tc.wantApply {
				if r.status != http.StatusConflict || after.ETag != version {
					t.Fatalf("reply for a missing occurrence changed the calendar: HTTP %d, ETag %q, want %q", r.status, after.ETag, version)
				}
				return
			}
			h.expect(r, http.StatusOK)
			items := itip.Items(after.Data)
			if len(items) != 2 || valueIn(items[1], ical.PropRecurrenceID) != tc.start ||
				itip.PartyOf(itip.Attendee(items[1], "grace@example.org")).Status != itip.Tentative {
				t.Fatalf("reply should record a tentative answer on %s, got %+v", tc.start, items)
			}
		})
	}
}

// A copy can hold only some occurrences of an all-day series, without the
// series itself, so ALPS cannot address the series by slot. A guest's app can
// still name an occurrence it holds with a time in its own zone, and that is
// the occurrence of that day, as itip.ApplyReply reads it.
func TestOrganizerRecordsAReplyWithATimeForAnAllDayOccurrenceItHolds(t *testing.T) {
	const recurrenceRange = ";RANGE=THISANDFUTURE"
	for _, tc := range []struct {
		name, storedRange, replyRange string
		wantState                     string
	}{
		{name: "single occurrence", wantState: invReply},
		{name: "range", storedRange: recurrenceRange, replyRange: recurrenceRange, wantState: invReply},
		{name: "single occurrence of a range", storedRange: recurrenceRange, wantState: invUnsupported},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			path := testCalendar + "all-day-occurrence.ics"
			mine := strings.Replace(request, "ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com", 1)
			mine = strings.Replace(mine, "ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", 1)
			mine = strings.NewReplacer("DTSTART:20260916T080000Z", "DTSTART;VALUE=DATE:20260916", "DTEND:20260916T090000Z", "DTEND;VALUE=DATE:20260917").Replace(mine)
			stored := strings.NewReplacer("DTSTART;VALUE=DATE:20260916", "RECURRENCE-ID"+tc.storedRange+";VALUE=DATE:20260923\nDTSTART;VALUE=DATE:20260923",
				"DTEND;VALUE=DATE:20260917", "DTEND;VALUE=DATE:20260924").Replace(mine)
			version := h.dav.save(path, itip.Stored(parseICS(t, stored)))

			reply := strings.NewReplacer("DTSTART;VALUE=DATE:20260916", "RECURRENCE-ID"+tc.replyRange+";TZID=Europe/Berlin:20260923T000000\nDTSTART;VALUE=DATE:20260923",
				"DTEND;VALUE=DATE:20260917", "DTEND;VALUE=DATE:20260924").Replace(withMethod(mine, "REPLY"))
			reply = strings.Replace(reply, "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE", 1)
			reply = strings.Replace(reply, "ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "", 1)
			uid := h.deliver("grace@example.org", "Tentative", reply)
			if item, ok := inboxItem(t, h, uid); !ok || item.State != tc.wantState {
				t.Errorf("the inbox lists Grace's answer as %+v (listed: %v), want %q", item, ok, tc.wantState)
			}
			if view := h.invitation(uid); view.State != tc.wantState || view.AutoApply != (tc.wantState == invReply) {
				t.Errorf("Grace's answer reads as %q (applied on opening: %v), want %q", view.State, view.AutoApply, tc.wantState)
			}
			r := h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid})
			obj := h.dav.get(t, path)
			if tc.wantState == invUnsupported {
				if r.status != http.StatusConflict || obj.ETag != version {
					t.Fatalf("a single-occurrence reply changed the range: HTTP %d, body %s", r.status, r.body)
				}
				return
			}
			h.expect(r, http.StatusOK)
			items := itip.Items(obj.Data)
			if len(items) != 1 || valueIn(items[0], ical.PropRecurrenceID) != "20260923" ||
				itip.PartyOf(itip.Attendee(items[0], "grace@example.org")).Status != itip.Tentative {
				t.Fatalf("reply should be recorded on the occurrence of that day, got %+v", items)
			}
		})
	}
}

func TestOrganizerLeavesRepliesWithInvalidRecurrenceIDsUnapplied(t *testing.T) {
	for _, tc := range []struct {
		name, storedID, replyID string
	}{
		{name: "empty ID against a non-recurring event", replyID: "RECURRENCE-ID:\n"},
		{name: "unparseable ID in both copies", storedID: "RECURRENCE-ID:unknown\n", replyID: "RECURRENCE-ID:unknown\n"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			path := testCalendar + "organizer-meeting.ics"
			mine := strings.Replace(request, "ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com", 1)
			mine = strings.Replace(mine, "ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", 1)
			stored := strings.Replace(mine, "DTSTART:", tc.storedID+"DTSTART:", 1)
			version := h.dav.save(path, itip.Stored(parseICS(t, stored)))

			reply := strings.Replace(withMethod(mine, "REPLY"), "DTSTART:", tc.replyID+"DTSTART:", 1)
			reply = strings.Replace(reply, "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE", 1)
			reply = strings.Replace(reply, "ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "", 1)
			uid := h.deliver("grace@example.org", "Tentative", reply)
			if view := h.invitation(uid); view.State != invUnsupported || view.AutoApply {
				t.Errorf("reply with invalid recurrence ID is %q (auto-apply %v), want unsupported", view.State, view.AutoApply)
			}
			r := h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid})
			if r.status != http.StatusConflict || h.dav.get(t, path).ETag != version {
				t.Fatalf("applying changed the event: HTTP %d, body %s", r.status, r.body)
			}
		})
	}
}

func TestOrganizerRecordsAnOccurrenceReplyWithoutAnExistingOverride(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "organizers-series.ics"
	mine := strings.Replace(request, "ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com", 1)
	mine = strings.Replace(mine, "ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", 1)
	recurring := strings.Replace(mine, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1)
	h.dav.save(path, itip.Stored(parseICS(t, recurring)))

	reply := strings.ReplaceAll(withMethod(mine, "REPLY"), "20260916T", "20260923T")
	reply = strings.Replace(reply, "DTSTART:", "RECURRENCE-ID:20260923T080000Z\nDTSTART:", 1)
	reply = strings.Replace(reply, "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE", 1)
	reply = strings.Replace(reply, "ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "", 1)
	uid := h.deliver("grace@example.org", "Tentative", reply)
	if view := h.invitation(uid); view.State != invReply || !view.AutoApply {
		t.Fatalf("a new occurrence reply should be ready to record, got %q", view.State)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	obj := h.dav.get(t, path)
	items := itip.Items(obj.Data)
	if len(items) != 2 || valueIn(items[1], ical.PropRecurrenceID) != "20260923T080000Z" ||
		valueIn(items[1], ical.PropDateTimeStart) != "20260923T080000Z" || valueIn(items[1], ical.PropDateTimeEnd) != "20260923T090000Z" ||
		itip.PartyOf(itip.Attendee(items[1], "grace@example.org")).Status != itip.Tentative ||
		itip.PartyOf(itip.Attendee(items[0], "grace@example.org")).Status != itip.NeedsAction {
		t.Fatalf("reply should change only the organizer's selected occurrence, got %+v", items)
	}
	if view := h.invitation(uid); view.State != invReplied {
		t.Fatalf("already recorded reply has state %q", view.State)
	}
}

// A guest's app can name an occurrence of a floating series in UTC. The reply
// is for the floating occurrence with the same date and time.
func TestOrganizerRecordsAUTCOccurrenceReplyForAFloatingSeries(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "floating-series.ics"
	mine := strings.Replace(request, "ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com", 1)
	mine = strings.Replace(mine, "ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", 1)
	floating := strings.NewReplacer("DTSTART:20260916T080000Z", "DTSTART:20260916T080000", "DTEND:20260916T090000Z", "DTEND:20260916T090000").Replace(mine)
	h.dav.save(path, itip.Stored(parseICS(t, strings.Replace(floating, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1))))

	reply := strings.ReplaceAll(withMethod(mine, "REPLY"), "20260916T", "20260923T")
	reply = strings.Replace(reply, "DTSTART:", "RECURRENCE-ID:20260923T080000Z\nDTSTART:", 1)
	reply = strings.Replace(reply, "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE", 1)
	reply = strings.Replace(reply, "ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "", 1)
	uid := h.deliver("grace@example.org", "Tentative", reply)
	if view := h.invitation(uid); view.State != invReply || !view.AutoApply {
		t.Fatalf("a UTC reply to a floating occurrence should be ready to record, got %q", view.State)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	items := itip.Items(h.dav.get(t, path).Data)
	if len(items) != 2 || valueIn(items[1], ical.PropRecurrenceID) != "20260923T080000" ||
		valueIn(items[1], ical.PropDateTimeStart) != "20260923T080000" || valueIn(items[1], ical.PropDateTimeEnd) != "20260923T090000" ||
		itip.PartyOf(itip.Attendee(items[1], "grace@example.org")).Status != itip.Tentative ||
		itip.PartyOf(itip.Attendee(items[0], "grace@example.org")).Status != itip.NeedsAction {
		t.Fatalf("reply should change only the floating occurrence, got %+v", items)
	}
	if view := h.invitation(uid); view.State != invReplied {
		t.Fatalf("already recorded reply has state %q", view.State)
	}
}

// A floating time is a clock time, the same in every zone. A guest's app can
// name an occurrence of a floating series at that clock time in its own zone,
// and the reply is for the floating occurrence at that clock time, whether the
// organizer's copy generates it or already holds it apart.
func TestOrganizerRecordsAZonedOccurrenceReplyForAFloatingSeries(t *testing.T) {
	mine := strings.Replace(request, "ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com", 1)
	mine = strings.Replace(mine, "ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", 1)
	floating := strings.NewReplacer("DTSTART:20260916T080000Z", "DTSTART:20260916T080000", "DTEND:20260916T090000Z", "DTEND:20260916T090000").Replace(mine)
	reply := strings.NewReplacer(
		"DTSTART:20260916T080000Z", "RECURRENCE-ID;TZID=Europe/Berlin:20260923T080000\nDTSTART;TZID=Europe/Berlin:20260923T080000",
		"DTEND:20260916T090000Z", "DTEND;TZID=Europe/Berlin:20260923T090000",
		"ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE",
		"ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "",
	).Replace(withMethod(mine, "REPLY"))

	for _, tc := range []struct {
		name string
		held bool
	}{
		{name: "generated occurrence"},
		{name: "occurrence held apart", held: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			path := testCalendar + "floating-series.ics"
			series := itip.Stored(parseICS(t, strings.Replace(floating, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1)))
			if tc.held {
				held := itip.CloneComponent(itip.Master(series))
				held.Props.Del(ical.PropRecurrenceRule)
				for name, value := range map[string]string{
					ical.PropRecurrenceID: "20260923T080000", ical.PropDateTimeStart: "20260923T080000",
					ical.PropDateTimeEnd: "20260923T090000", ical.PropLocation: "Room 9",
				} {
					prop := ical.NewProp(name)
					prop.Value = value
					held.Props.Set(prop)
				}
				series.Children = append(series.Children, held)
			}
			h.dav.save(path, series)

			uid := h.deliver("grace@example.org", "Tentative", reply)
			if item, ok := inboxItem(t, h, uid); !ok || item.State != invReply {
				t.Errorf("the inbox lists Grace's answer as %+v (listed: %v), want a reply to record", item, ok)
			}
			if view := h.invitation(uid); view.State != invReply || !view.AutoApply {
				t.Fatalf("a zoned reply to a floating occurrence reads as %q (applied on opening: %v), want one to record", view.State, view.AutoApply)
			}
			h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
			items := itip.Items(h.dav.get(t, path).Data)
			if len(items) != 2 || valueIn(items[1], ical.PropRecurrenceID) != "20260923T080000" ||
				items[1].Props.Get(ical.PropRecurrenceID).Params.Get(ical.ParamTimezoneID) != "" ||
				itip.PartyOf(itip.Attendee(items[1], "grace@example.org")).Status != itip.Tentative ||
				itip.PartyOf(itip.Attendee(items[0], "grace@example.org")).Status != itip.NeedsAction {
				t.Fatalf("reply should change only the floating occurrence at 08:00, got %+v", items)
			}
			if tc.held && valueIn(items[1], ical.PropLocation) != "Room 9" {
				t.Fatalf("reply should be recorded on the occurrence the copy holds, got %+v", items[1])
			}
			if view := h.invitation(uid); view.State != invReplied {
				t.Fatalf("a recorded reply reads as %q", view.State)
			}
		})
	}
}

// storeRangedInvitation keeps a weekly invitation whose organizer moved the
// occurrences from 23 September on to 09:00 in Room 9, as email scheduling
// delivers it: one RECURRENCE-ID;RANGE=THISANDFUTURE override.
func storeRangedInvitation(t *testing.T, h *harness, path string) {
	t.Helper()
	series := itip.Stored(parseICS(t, strings.Replace(request, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=6\nSUMMARY:", 1)))
	later := itip.CloneComponent(itip.Master(series))
	later.Props.Del(ical.PropRecurrenceRule)
	id := ical.NewProp(ical.PropRecurrenceID)
	id.SetDateTime(time.Date(2026, time.September, 23, 8, 0, 0, 0, time.UTC))
	id.Params.Set(ical.ParamRange, thisAndFuture)
	later.Props.Set(id)
	start := time.Date(2026, time.September, 23, 9, 0, 0, 0, time.UTC)
	later.Props.SetDateTime(ical.PropDateTimeStart, start)
	later.Props.SetDateTime(ical.PropDateTimeEnd, start.Add(time.Hour))
	later.Props.SetText(ical.PropLocation, "Room 9")
	series.Children = append(series.Children, later)
	h.dav.save(path, series)
}

func TestAnsweringAnOccurrenceInARangeAnswersOnlyThatOccurrence(t *testing.T) {
	for _, server := range []bool{false, true} {
		mode := "smtp"
		if server {
			mode = "caldav"
		}
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			front := &davFront{autoSchedule: server}
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: front.wrap})
			h.dav.returnWholeObjects = true
			path := testCalendar + "ranged-invitation.ics"
			storeRangedInvitation(t, h, path)
			object := h.dav.get(t, path)

			h.expect(h.do("POST", "/calendar/events/"+pathParam(path)+"/respond", map[string]string{
				"status": "declined", "etag": object.ETag, "recurrenceId": "2026-09-30T08:00:00Z",
			}), http.StatusOK)

			updated := h.dav.get(t, path)
			bySlot := map[string]*ical.Component{}
			for _, item := range itip.Items(updated.Data) {
				bySlot[valueIn(item, ical.PropRecurrenceID)] = item
			}
			const answered = "20260930T080000Z"
			for id, want := range map[string]string{"": itip.NeedsAction, "20260923T080000Z": itip.NeedsAction, answered: itip.Declined} {
				if bySlot[id] == nil {
					t.Errorf("slot %q is missing", id)
				} else if got := itip.PartyOf(itip.Attendee(bySlot[id], testUser)).Status; got != want {
					t.Errorf("slot %q has status %q, want %q", id, got, want)
				}
			}
			if t.Failed() {
				t.FailNow()
			}
			ranged, single := bySlot["20260923T080000Z"], bySlot[answered]
			if len(bySlot) != 3 || ranged.Props.Get(ical.PropRecurrenceID).Params.Get(ical.ParamRange) != thisAndFuture ||
				single.Props.Get(ical.PropRecurrenceID).Params.Get(ical.ParamRange) != "" {
				t.Fatalf("the range must stay a range and the answer a single occurrence: %+v", bySlot)
			}
			// The answered occurrence keeps the range's time and place.
			if valueIn(single, ical.PropDateTimeStart) != "20260930T090000Z" || valueIn(single, ical.PropDateTimeEnd) != "20260930T100000Z" ||
				valueIn(single, ical.PropLocation) != "Room 9" {
				t.Fatalf("the answered occurrence lost the range's details: %+v", single.Props)
			}

			sent := mails.messages()
			if server {
				if len(sent) != 0 {
					t.Fatalf("server scheduling produced %d emails", len(sent))
				}
				return
			}
			if len(sent) != 1 {
				t.Fatalf("expected one reply to the organizer, got %d emails", len(sent))
			}
			method, reply, _ := calendarPart(t, sent[0])
			items := itip.Items(reply)
			if method != "REPLY" || len(items) != 1 {
				t.Fatalf("wrong reply: method %s, items %+v", method, items)
			}
			id := items[0].Props.Get(ical.PropRecurrenceID)
			if id == nil || id.Value != answered || id.Params.Get(ical.ParamRange) != "" {
				t.Fatalf("the reply must name only the answered occurrence, got %+v", id)
			}
			if attendees := itip.Attendees(items[0]); len(attendees) != 1 || attendees[0].Status != itip.Declined {
				t.Fatalf("reply has the wrong attendee or status: %+v", attendees)
			}
		})
	}
}

// The first occurrence of a range is the range's own component, so it cannot
// be answered apart from the occurrences after it. It is answered with the
// entire series instead.
func TestTheFirstOccurrenceOfARangeIsAnsweredWithTheSeries(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	h.dav.returnWholeObjects = true
	path := testCalendar + "ranged-invitation.ics"
	storeRangedInvitation(t, h, path)
	object := h.dav.get(t, path)

	r := h.do("GET", "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var page struct{ Events []EventData }
	h.decode(r, &page)
	offered := map[string]bool{}
	for _, event := range page.Events {
		offered[event.RecurrenceID] = event.CanRespondOccurrence
	}
	want := map[string]bool{"2026-09-16T08:00:00Z": true, "2026-09-23T08:00:00Z": false, "2026-09-30T08:00:00Z": true}
	if len(offered) != len(want) {
		t.Fatalf("listed occurrences %+v, want %+v", offered, want)
	}
	for id, can := range want {
		if offered[id] != can {
			t.Errorf("occurrence %s offers an answer of its own: %v, want %v", id, offered[id], can)
		}
	}
	linked := h.do(http.MethodGet, linkedEventPath(path, "review@example.org", "2026-09-23T08:00:00Z"), nil)
	h.expect(linked, http.StatusOK)
	var anchor struct{ Event EventData }
	h.decode(linked, &anchor)
	if anchor.Event.CanRespondOccurrence {
		t.Error("the linked first occurrence of a range offers an answer of its own")
	}

	h.expect(h.do("POST", "/calendar/events/"+pathParam(path)+"/respond", map[string]string{
		"status": "declined", "etag": object.ETag, "recurrenceId": "2026-09-23T08:00:00Z",
	}), http.StatusConflict)
	if after := h.dav.get(t, path); after.ETag != object.ETag || len(mails.messages()) != 0 {
		t.Fatal("a refused occurrence answer changed the calendar or sent mail")
	}
}

// exchangeRoles turns Grace's meeting with Ada as a guest into Ada's meeting
// with Grace as a guest: every test signs in as Ada.
func exchangeRoles(t *testing.T, cal *ical.Calendar) string {
	t.Helper()
	var text strings.Builder
	if err := ical.NewEncoder(&text).Encode(cal); err != nil {
		t.Fatal(err)
	}
	return strings.NewReplacer(
		"\r\n", "\n",
		"mailto:ada@example.com", "mailto:grace@example.org",
		"mailto:grace@example.org", "mailto:ada@example.com",
		"CN=Ada", "CN=Grace Hopper",
		"CN=Grace Hopper", "CN=Ada",
	).Replace(text.String())
}

// rangedReplyRoundTrip has the guest's calendar answer the occurrence of
// 30 September in a ranged meeting, and gives the organizer's copy of that
// meeting and the reply the organizer receives.
func rangedReplyRoundTrip(t *testing.T) (organizerCopy, reply string) {
	t.Helper()
	mails, smtpURL := startMailRecorder(t)
	guest := startHarness(t, harnessOptions{smtp: smtpURL})
	guest.dav.returnWholeObjects = true
	path := testCalendar + "ranged-invitation.ics"
	storeRangedInvitation(t, guest, path)
	object := guest.dav.get(t, path)
	guest.expect(guest.do("POST", "/calendar/events/"+pathParam(path)+"/respond", map[string]string{
		"status": "declined", "etag": object.ETag, "recurrenceId": "2026-09-30T08:00:00Z",
	}), http.StatusOK)
	sent := mails.messages()
	if len(sent) != 1 {
		t.Fatalf("the guest's calendar sent %d replies", len(sent))
	}
	_, answer, _ := calendarPart(t, sent[0])
	return exchangeRoles(t, object.Data), exchangeRoles(t, answer)
}

func inboxItem(t *testing.T, h *harness, messageUID string) (invitationInboxItem, bool) {
	t.Helper()
	r := h.do("GET", "/calendar/invitation-inbox", nil)
	h.expect(r, http.StatusOK)
	var page struct{ Items []invitationInboxItem }
	h.decode(r, &page)
	for _, item := range page.Items {
		if item.MessageUID == messageUID {
			return item, true
		}
	}
	return invitationInboxItem{}, false
}

func TestOrganizerRecordsAnAnswerToOneOccurrenceInARange(t *testing.T) {
	organizerCopy, reply := rangedReplyRoundTrip(t)
	h := newHarness(t)
	path := testCalendar + "ranged-meeting.ics"
	h.dav.save(path, parseICS(t, organizerCopy))
	uid := h.deliver("Grace Hopper <grace@example.org>", "Declined 30 September", reply)

	if item, ok := inboxItem(t, h, uid); !ok || item.State != invReply {
		t.Fatalf("the inbox lists Grace's answer as %+v (listed: %v), want a reply to record", item, ok)
	}
	if view := h.invitation(uid); view.State != invReply || !view.AutoApply {
		t.Fatalf("Grace's answer reads as %q", view.State)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)

	bySlot := map[string]*ical.Component{}
	for _, item := range itip.Items(h.dav.get(t, path).Data) {
		bySlot[valueIn(item, ical.PropRecurrenceID)] = item
	}
	const answered = "20260930T080000Z"
	for id, want := range map[string]string{"": itip.NeedsAction, "20260923T080000Z": itip.NeedsAction, answered: itip.Declined} {
		if bySlot[id] == nil {
			t.Errorf("slot %q is missing", id)
		} else if got := itip.PartyOf(itip.Attendee(bySlot[id], "grace@example.org")).Status; got != want {
			t.Errorf("Grace's answer for slot %q is %q, want %q", id, got, want)
		}
	}
	if t.Failed() {
		t.FailNow()
	}
	if single := bySlot[answered]; len(bySlot) != 3 || single.Props.Get(ical.PropRecurrenceID).Params.Get(ical.ParamRange) != "" ||
		valueIn(single, ical.PropDateTimeStart) != "20260930T090000Z" || valueIn(single, ical.PropLocation) != "Room 9" {
		t.Fatalf("the answer should be recorded on that occurrence alone, at the range's time and place: %+v", bySlot)
	}
	if view := h.invitation(uid); view.State != invReplied {
		t.Fatalf("a recorded answer reads as %q", view.State)
	}
}

// Another calendar program can answer the first occurrence of a range on its
// own. That occurrence is the range's component, which answers for every
// occurrence the range covers, so the answer cannot be recorded for it alone.
// The inbox lists it as one that cannot be acted on, and nothing changes.
func TestOrganizerInboxListsAnAnswerItCannotRecord(t *testing.T) {
	organizerCopy, reply := rangedReplyRoundTrip(t)
	firstOfRange := strings.ReplaceAll(reply, "20260930T", "20260923T")
	h := newHarness(t)
	path := testCalendar + "ranged-meeting.ics"
	version := h.dav.save(path, parseICS(t, organizerCopy))
	uid := h.deliver("Grace Hopper <grace@example.org>", "Declined 23 September", firstOfRange)

	if item, ok := inboxItem(t, h, uid); !ok || item.State != invUnsupported {
		t.Fatalf("the inbox lists Grace's answer as %+v (listed: %v), want one that cannot be acted on", item, ok)
	}
	if view := h.invitation(uid); view.State != invUnsupported || view.AutoApply {
		t.Fatalf("Grace's answer reads as %q (applied on opening: %v)", view.State, view.AutoApply)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusConflict)
	if h.dav.get(t, path).ETag != version {
		t.Fatal("an answer that cannot be recorded changed the meeting")
	}
}

func TestOrganizerKeepsAFloatingReplyAtItsClockTimeDuringAGap(t *testing.T) {
	mine := strings.NewReplacer(
		"ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER;CN=Ada:mailto:ada@example.com",
		"ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED", "ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION",
	).Replace(request)
	series := strings.NewReplacer(
		"DTSTART:20260916T080000Z", "DTSTART:20270327T023000",
		"DTEND:20260916T090000Z", "DTEND:20270327T030000",
		"SUMMARY:", "RRULE:FREQ=DAILY;COUNT=3\nRDATE:20270328T033000\nSUMMARY:",
	).Replace(mine)
	// The organizer's clock times are floating. The guest's app attaches
	// its zone to 02:30 on the day the clocks in Berlin skip that hour.
	reply := strings.NewReplacer(
		"DTSTART:20260916T080000Z", "RECURRENCE-ID;TZID=Europe/Berlin:20270328T023000\nDTSTART;TZID=Europe/Berlin:20270328T023000",
		"DTEND:20260916T090000Z", "DTEND;TZID=Europe/Berlin:20270328T030000",
		"ATTENDEE;CN=Grace Hopper;PARTSTAT=NEEDS-ACTION", "ATTENDEE;CN=Grace Hopper;PARTSTAT=TENTATIVE",
		"ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com\n", "",
	).Replace(withMethod(mine, "REPLY"))

	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "floating-series.ics"
	h.dav.save(path, itip.Stored(parseICS(t, series)))
	uid := h.deliver("grace@example.org", "Tentative at 02:30", reply)
	if view := h.invitation(uid); view.State != invReply || !view.AutoApply {
		t.Fatalf("reply with literal clock time reads as %q (auto-apply %v)", view.State, view.AutoApply)
	}
	h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	items := itip.Items(h.dav.get(t, path).Data)
	if len(items) != 2 {
		t.Fatalf("saved %d components, want the series and one reply", len(items))
	}
	if id := valueIn(items[1], ical.PropRecurrenceID); id != "20270328T023000" {
		t.Fatalf("the reply should update 02:30, got recurrence ID %q", id)
	}
	if status := itip.PartyOf(itip.Attendee(items[1], "grace@example.org")).Status; status != itip.Tentative {
		t.Fatalf("the reply should record TENTATIVE, got %q", status)
	}
}
