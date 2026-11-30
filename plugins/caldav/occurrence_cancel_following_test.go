package alpscaldav

import (
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestOrganizerCancelsAllRemainingMeetingOccurrences(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, time.October, 1, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	for _, mode := range []string{"email", "caldav"} {
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: (&davFront{autoSchedule: mode == "caldav"}).wrap})
			h.dav.returnWholeObjects = true
			path := testCalendar + "scheduled-tail.ics"
			// The moved November slot displays before the October cutoff.
			// Its guest belongs to that original slot alone.
			cal := parseICS(t, strings.NewReplacer(
				"20261101T110000Z", "20261024T110000Z", "20261101T120000Z", "20261024T120000Z",
			).Replace(meetingToEdit))
			// An already-cancelled additional date must not be restored when
			// the range operation removes its detached cancellation marker.
			added := ical.NewProp(ical.PropRecurrenceDates)
			added.Value = "20261115T070000Z"
			itip.Master(cal).Props.Add(added)
			cancelled := itip.CloneComponent(cal.Events()[1].Component)
			cancelled.Props.Get(ical.PropRecurrenceID).Value = added.Value
			cancelled.Props.SetText(ical.PropStatus, "CANCELLED")
			cal.Children = append(cal.Children, cancelled)
			version := h.dav.save(path, cal)
			options := url.Values{"etag": {version}, "recurrenceId": {"2026-10-25T07:00:00Z"}, "following": {"1"}}
			endpoint := "/calendar/events/" + pathParam(path) + "?"
			h.dav.beforePut = func() { h.dav.save(path, cal) }
			h.expect(h.do("DELETE", endpoint+options.Encode(), nil), http.StatusPreconditionFailed)
			h.dav.beforePut = nil
			if len(mails.messages()) != 0 {
				t.Fatal("a competing event update produced a cancellation")
			}
			h.dav.ifMatch = nil
			options.Set("etag", h.dav.get(t, path).ETag)
			r := h.do("DELETE", endpoint+options.Encode(), nil)
			h.expect(r, http.StatusOK)
			var saved eventSaved
			h.decode(r, &saved)
			stored := h.dav.get(t, path).Data
			master := itip.Master(stored)
			if len(stored.Events()) != 1 || itip.Sequence(master) != 5 ||
				valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;COUNT=4" ||
				len(master.Props[ical.PropExceptionDates]) != 4 {
				t.Fatalf("only the four original slots should be excluded: %+v", stored.Events())
			}
			if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+options.Get("etag")+`"` {
				t.Fatalf("wrong conditional write: %v", got)
			}
			r = h.do("GET", "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-16T00:00:00Z&instances=1", nil)
			h.expect(r, http.StatusOK)
			var listed struct{ Events []EventData }
			h.decode(r, &listed)
			if len(listed.Events) != 1 || listed.Events[0].RecurrenceID != "2026-10-18T07:00:00Z" {
				t.Fatalf("expected only the earlier occurrence: %+v", listed.Events)
			}

			sent := mails.messages()
			if mode == "caldav" {
				if len(sent) != 0 || saved.Sent || saved.SendFailed {
					t.Fatalf("server scheduling also triggered SMTP: %+v", saved)
				}
				return
			}
			if len(sent) != 2 || !saved.Sent {
				t.Fatalf("expected one email per affected guest: %+v, %d emails", saved, len(sent))
			}
			wanted := map[string]string{
				"grace@example.org":   "20261025T070000Z,20261108T070000Z",
				"charles@example.org": "20261101T070000Z",
			}
			for _, outgoing := range sent {
				recipient := recipients(outgoing)
				method, message, _ := calendarPart(t, outgoing)
				var ids []string
				for _, event := range message.Events() {
					guests := itip.Attendees(event.Component)
					id := event.Props.Get(ical.PropRecurrenceID)
					if id == nil || id.Params.Get(ical.ParamRange) != "" || len(guests) != 1 ||
						guests[0].Address != recipient || itip.UID(event.Component) != "meeting-edit" ||
						itip.Sequence(event.Component) != 7 || valueIn(event.Component, ical.PropStatus) != "CANCELLED" {
						t.Fatalf("unexpected cancellation component for %s: %+v", recipient, event.Props)
					}
					ids = append(ids, id.Value)
				}
				if method != "CANCEL" || strings.Join(ids, ",") != wanted[recipient] {
					t.Fatalf("unexpected cancellation for %s: %s %v", recipient, method, ids)
				}
				delete(wanted, recipient)
			}
			if len(wanted) != 0 {
				t.Fatalf("missing cancellations for %v", wanted)
			}
		})
	}
}

func TestOrganizerCancelsFollowingOfAnOpenMeeting(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, time.October, 1, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	for _, mode := range []string{"email", "caldav"} {
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: (&davFront{autoSchedule: mode == "caldav"}).wrap})
			path := testCalendar + "open-meeting-tail.ics"
			cal := parseICS(t, strings.Replace(meetingToEdit, "FREQ=WEEKLY;COUNT=4", "FREQ=WEEKLY", 1))
			version := h.dav.save(path, cal)
			query := url.Values{"etag": {version}, "recurrenceId": {"2026-10-25T07:00:00Z"}, "following": {"1"}}
			h.expect(h.do("DELETE", "/calendar/events/"+pathParam(path)+"?"+query.Encode(), nil), http.StatusOK)

			stored := h.dav.get(t, path).Data
			master := itip.Master(stored)
			if len(stored.Events()) != 1 || itip.Sequence(master) != 7 ||
				valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;UNTIL=20261025T065959Z" ||
				valueIn(master, ical.PropDateTimeStart) != "20261018T070000Z" ||
				itip.PartyOf(itip.Attendee(master, "grace@example.org")).Status != itip.Accepted {
				t.Fatalf("open meeting was not shortened while retaining its earlier state: %+v", master.Props)
			}
			if mode == "caldav" {
				if len(mails.messages()) != 0 {
					t.Fatal("ALPS sent mail in server scheduling mode")
				}
				return
			}
			if len(mails.messages()) != 2 {
				t.Fatalf("got %d emails", len(mails.messages()))
			}
			for _, mail := range mails.messages() {
				method, message, _ := calendarPart(t, mail)
				item := itip.Master(message)
				id := item.Props.Get(ical.PropRecurrenceID)
				if method != "CANCEL" || id == nil || itip.Sequence(item) != 7 {
					t.Fatalf("wrong cancellation: %s %+v", method, item.Props)
				}
				if recipients(mail) == "grace@example.org" {
					if id.Value != "20261025T070000Z" || id.Params.Get(ical.ParamRange) != "THISANDFUTURE" {
						t.Fatalf("master guest received wrong scope: %+v", id)
					}
				} else if recipients(mail) != "charles@example.org" || id.Value != "20261101T070000Z" || id.Params.Get(ical.ParamRange) != "" {
					t.Fatalf("detached guest received wrong scope: %s %+v", recipients(mail), id)
				}
			}
		})
	}
}

func TestApplyingARangeCancellationKeepsEarlierAndNewerOccurrences(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, time.October, 1, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "received-range-cancellation.ics"
	copy := parseICS(t, strings.NewReplacer(
		"mailto:ada@example.com", "mailto:grace@example.org",
		"mailto:grace@example.org", "mailto:ada@example.com",
		"mailto:charles@example.org", "mailto:ada@example.com",
		"20261101T110000Z", "20261024T110000Z", "20261101T120000Z", "20261024T120000Z",
	).Replace(meetingToEdit))
	late := itip.CloneComponent(copy.Events()[1].Component)
	late.Props.Get(ical.PropRecurrenceID).Value = "20261108T070000Z"
	late.Props.Get(ical.PropDateTimeStart).Value = "20261108T100000Z"
	late.Props.Get(ical.PropDateTimeEnd).Value = "20261108T110000Z"
	itip.SetSequence(late, 9)
	copy.Children = append(copy.Children, late)
	h.dav.save(path, copy)
	const cancelled = `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
METHOD:CANCEL
BEGIN:VEVENT
UID:meeting-edit
DTSTAMP:20261001T120000Z
RECURRENCE-ID;RANGE=THISANDFUTURE:20261025T070000Z
DTSTART:20261025T070000Z
DTEND:20261025T080000Z
ORGANIZER:mailto:grace@example.org
ATTENDEE:mailto:ada@example.com
STATUS:CANCELLED
SEQUENCE:7
END:VEVENT
END:VCALENDAR
`
	uid := h.deliver("grace@example.org", "Remaining meetings cancelled", cancelled)
	r := h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid})
	h.expect(r, http.StatusOK)
	var saved Saved
	h.decode(r, &saved)
	if saved.Removed {
		t.Fatal("a range cancellation removed the whole resource")
	}
	stored := h.dav.get(t, path).Data
	master := itip.Master(stored)
	if itip.Sequence(master) != 5 || valueIn(master, ical.PropDateTimeStart) != "20261018T070000Z" ||
		itip.PartyOf(itip.Attendee(master, "ada@example.com")).Status != itip.Accepted {
		t.Fatalf("range changed the earlier master or RSVP: %+v", master.Props)
	}
	r = h.do("GET", "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-15T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(r, &listed)
	if len(listed.Events) != 2 || listed.Events[0].RecurrenceID != "2026-10-18T07:00:00Z" ||
		listed.Events[1].RecurrenceID != "2026-11-08T07:00:00Z" {
		t.Fatalf("cancelled slots remained or an earlier/newer instance was lost: %+v", listed.Events)
	}
}
