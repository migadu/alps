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
