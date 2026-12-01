package alpscaldav

import (
	"fmt"
	"net/http"
	"net/url"
	"slices"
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

func TestOrganizerCancelsFollowingAfterMovingMeetings(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, time.October, 1, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	for _, cutoff := range []struct {
		name, id, start, until string
		remaining              int
	}{
		{"before the range", "2026-10-18T07:00:00Z", "20261018T070000Z", "", 0},
		{"at the range", "2026-10-25T07:00:00Z", "20261025T090000Z", "FREQ=WEEKLY;UNTIL=20261025T065959Z", 1},
		{"on a detached slot", "2026-11-01T07:00:00Z", "20261101T110000Z", "FREQ=WEEKLY;UNTIL=20261101T065959Z", 2},
		{"inside the range", "2026-11-08T07:00:00Z", "20261108T090000Z", "FREQ=WEEKLY;UNTIL=20261108T065959Z", 3},
	} {
		t.Run(cutoff.name, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL})
			h.dav.returnWholeObjects = true
			path := testCalendar + "moved-meeting-tail.ics"
			cal := parseICS(t, strings.Replace(meetingToEdit, ";COUNT=4", "", 1))
			// This guest attends only a later original slot, moved into
			// October. That slot is in the tail regardless of its new time.
			moved := itip.CloneComponent(cal.Events()[1].Component)
			moved.Props.Get(ical.PropRecurrenceID).Value = "20261115T070000Z"
			moved.Props.Get(ical.PropDateTimeStart).Value = "20261024T130000Z"
			moved.Props.Get(ical.PropDateTimeEnd).Value = "20261024T140000Z"
			itip.SetSequence(moved, 8)
			moved.Props.Del(ical.PropAttendee)
			moved.Props.SetText(ical.PropAttendee, "mailto:sam@example.org")
			cal.Children = append(cal.Children, moved)
			if cutoff.name == "on a detached slot" {
				// Grace attends both the selected exception and the range
				// after it. Her cancellation can cover both from this ID.
				cal.Events()[1].Props.Add(itip.Attendee(itip.Master(cal), "grace@example.org"))
			}
			version := h.dav.save(path, cal)
			endpoint := "/calendar/events/" + pathParam(path)
			h.expect(h.do(http.MethodPost, endpoint+"/edit", map[string]any{
				"etag": version, "recurrenceId": "2026-10-25T07:00:00Z", "following": true,
				"summary": "Revised weekly meeting", "start": "2026-10-25T09:00:00Z", "end": "2026-10-25T10:00:00Z",
				"notify": false,
			}), http.StatusOK)
			before := h.dav.get(t, path)
			query := url.Values{"etag": {before.ETag}, "recurrenceId": {cutoff.id}, "following": {"1"}}
			h.dav.beforePut = func() { h.dav.save(path, before.Data) }
			h.expect(h.do(http.MethodDelete, endpoint+"?"+query.Encode(), nil), http.StatusPreconditionFailed)
			h.dav.beforePut = nil
			if len(mails.messages()) != 0 {
				t.Fatal("an update that won the CalDAV race was followed by a cancellation email")
			}
			h.dav.ifMatch = nil
			query.Set("etag", h.dav.get(t, path).ETag)
			h.expect(h.do(http.MethodDelete, endpoint+"?"+query.Encode(), nil), http.StatusOK)
			if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+query.Get("etag")+`"` {
				t.Fatalf("wrong conditional write: %v", got)
			}

			stored := h.dav.get(t, path).Data
			master := itip.Master(stored)
			if valueIn(master, ical.PropRecurrenceRule) != cutoff.until || itip.Sequence(master) != 9 ||
				valueIn(master, ical.PropDateTimeStart) != "20261018T070000Z" ||
				itip.PartyOf(itip.Attendee(master, "grace@example.org")).Status != itip.Accepted {
				t.Fatalf("wrong series after cancellation: %+v", master.Props)
			}
			r := h.do(http.MethodGet, "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-12-15T00:00:00Z&instances=1", nil)
			h.expect(r, http.StatusOK)
			var listed struct{ Events []EventData }
			h.decode(r, &listed)
			if len(listed.Events) != cutoff.remaining {
				t.Fatalf("wrong occurrences after cancellation: %+v", listed.Events)
			}
			if cutoff.remaining == 3 {
				if !listed.Events[1].CanCancelFollowing || listed.Events[1].Start != "2026-10-25T09:00:00Z" ||
					listed.Events[2].Summary != "Detached sibling" || len(stored.Events()) != 3 {
					t.Fatalf("earlier range or detached occurrence changed: %+v", listed.Events)
				}
			}

			expected := map[string]string{"grace@example.org": cutoff.start, "sam@example.org": "20261024T130000Z"}
			if cutoff.remaining != 3 {
				expected["charles@example.org"] = "20261101T110000Z"
			}
			for _, mail := range mails.messages() {
				recipient := recipients(mail)
				method, message, _ := calendarPart(t, mail)
				item := itip.Master(message)
				id := item.Props.Get(ical.PropRecurrenceID)
				date, err := time.Parse(time.RFC3339, cutoff.id)
				if err != nil {
					t.Fatal(err)
				}
				wantedID, wantedRange := date.Format("20060102T150405Z"), thisAndFuture
				switch recipient {
				case "charles@example.org":
					wantedID, wantedRange = "20261101T070000Z", ""
				case "sam@example.org":
					wantedID, wantedRange = "20261115T070000Z", ""
				}
				if method != "CANCEL" || len(message.Events()) != 1 || id == nil ||
					id.Value != wantedID || id.Params.Get(ical.ParamRange) != wantedRange ||
					valueIn(item, ical.PropDateTimeStart) != expected[recipient] || itip.Sequence(item) != 9 {
					t.Fatalf("wrong cancellation sent to %s: %s %+v", recipient, method, item.Props)
				}
				delete(expected, recipient)
			}
			if len(expected) != 0 {
				t.Fatalf("missing cancellations for %v", expected)
			}
		})
	}
}

func TestOrganizerCancelsAnAdditionalDateAfterTheFiniteRange(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "finite-meeting-tail.ics"
	cal := parseICS(t, strings.Replace(meetingToEdit, "COUNT=4", "COUNT=3\nRDATE:20261122T070000Z", 1))
	version := h.dav.save(path, cal)
	endpoint := "/calendar/events/" + pathParam(path)
	h.expect(h.do(http.MethodPost, endpoint+"/edit", map[string]any{
		"etag": version, "recurrenceId": "2026-10-25T07:00:00Z", "following": true, "notify": false,
		"summary": "Revised weekly meeting", "start": "2026-10-25T09:00:00Z", "end": "2026-10-25T10:00:00Z",
	}), http.StatusOK)
	query := url.Values{"etag": {h.dav.get(t, path).ETag}, "recurrenceId": {"2026-11-22T07:00:00Z"}, "following": {"1"}, "notify": {"0"}}
	h.expect(h.do(http.MethodDelete, endpoint+"?"+query.Encode(), nil), http.StatusOK)

	r := h.do(http.MethodGet, "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-12-15T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(r, &listed)
	if len(listed.Events) != 3 || listed.Events[1].Start != "2026-10-25T09:00:00Z" ||
		listed.Events[2].RecurrenceID != "2026-11-01T07:00:00Z" {
		t.Fatalf("cancelling the later date changed the original recurrence: %+v", listed.Events)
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

// The attendee's copy holds the organizer's change from the 23rd on. A
// cancellation of just the 23rd, which the organizer's app names with a time,
// removes that day and leaves the change on the 30th.
func TestApplyingACancellationOfARangeFirstDayKeepsTheRange(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "offsite.ics"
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
	series := strings.Replace(item, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1)
	changed := strings.NewReplacer("DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
		"RECURRENCE-ID;RANGE=THISANDFUTURE;VALUE=DATE:20260923\nDTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924",
		"SUMMARY:Offsite", "SUMMARY:Offsite at the new venue").Replace(item)
	h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+series+changed+"END:VCALENDAR\n"))

	cancel := strings.NewReplacer("DTSTAMP:20260901T000000Z\nSEQUENCE:1\nDTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
		"DTSTAMP:20260914T000000Z\nSEQUENCE:2\nRECURRENCE-ID;TZID=Europe/Berlin:20260923T000000\nDTSTART;VALUE=DATE:20260923\nSTATUS:CANCELLED").Replace(item)
	uid := h.deliver("grace@example.org", "Offsite on the 23rd cancelled",
		"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:CANCEL\n"+cancel+"END:VCALENDAR\n")
	if view := h.invitation(uid); view.State != invCancel {
		t.Fatalf("the cancellation of the 23rd is %q", view.State)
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
	if want := []string{"2026-09-16 Offsite", "2026-09-30 Offsite at the new venue"}; strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Fatalf("listed\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}

	h.expect(h.do(http.MethodGet, linkedEventPath(path, "offsite", "2026-09-23"), nil), http.StatusNotFound)
	r = h.do(http.MethodGet, linkedEventPath(path, "offsite", "2026-09-30"), nil)
	h.expect(r, http.StatusOK)
	var linked struct{ Event EventData }
	h.decode(r, &linked)
	if linked.Event.RecurrenceID != "2026-09-30" || linked.Event.Summary != "Offsite at the new venue" {
		t.Fatalf("the link to the 30th opened %+v", linked.Event)
	}

	// A search finds the next day at the new venue, not the cancelled one.
	r = h.do("GET", "/calendar/events?query=venue&search_all=1&instances=1", nil)
	h.expect(r, http.StatusOK)
	h.decode(r, &listed)
	if len(listed.Events) != 1 || listed.Events[0].RecurrenceID != "2026-09-30" {
		t.Fatalf("searching found %+v, want the 30th", listed.Events)
	}
}

// offsite is one VEVENT of an attendee's weekly all-day offsite; the tests
// below rewrite it into the series, its changes and the organizer's messages.
const offsite = `BEGIN:VEVENT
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

// offsiteOn23rd is offsite moved to the 23rd under recurrenceID, with summary.
func offsiteOn23rd(recurrenceID, summary string) string {
	return strings.NewReplacer("DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
		"RECURRENCE-ID"+recurrenceID+"\nDTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924",
		"SUMMARY:Offsite", "SUMMARY:"+summary).Replace(offsite)
}

// listedOffsite lists the five weeks of the offsite as "day summary".
func listedOffsite(t *testing.T, h *harness) []string {
	t.Helper()
	r := h.do("GET", "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-10-20T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(r, &listed)
	var got []string
	for _, event := range listed.Events {
		got = append(got, event.RecurrenceID+" "+event.Summary)
	}
	return got
}

// The attendee's copy holds the 23rd on its own, as a date. The organizer
// cancels the series from the 23rd on and names that day with a Berlin time.
// Nothing from the 23rd on is left.
func TestApplyingARangeCancellationNamedWithATimeRemovesTheDaysFromIt(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	series := strings.Replace(offsite, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=5\nSUMMARY:", 1)
	h.dav.save(testCalendar+"offsite.ics", parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+
		series+offsiteOn23rd(";VALUE=DATE:20260923", "Offsite moved room")+"END:VCALENDAR\n"))

	cancel := strings.NewReplacer("DTSTAMP:20260901T000000Z\nSEQUENCE:1\nDTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
		"DTSTAMP:20260914T000000Z\nSEQUENCE:2\nRECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20260923T000000\n"+
			"DTSTART;VALUE=DATE:20260923\nSTATUS:CANCELLED").Replace(offsite)
	uid := h.deliver("grace@example.org", "Offsite cancelled from the 23rd",
		"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:CANCEL\n"+cancel+"END:VCALENDAR\n")
	if view := h.invitation(uid); view.State != invCancel {
		t.Fatalf("the cancellation from the 23rd on is %q", view.State)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	if got := listedOffsite(t, h); strings.Join(got, "\n") != "2026-09-16 Offsite" {
		t.Fatalf("listed\n%s\nwant only the 16th", strings.Join(got, "\n"))
	}
}

// The attendee's copy holds a change from the 23rd on. The organizer's app
// sends an update of just the 23rd. One RECURRENCE-ID names one component, so
// that day cannot be stored apart from the change: the update is shown as one
// ALPS cannot apply, and the change keeps governing the 23rd and later days.
func TestAnUpdateOfARangeFirstDayAloneIsNotApplied(t *testing.T) {
	for name, id := range map[string]string{
		"named as a date":          ";VALUE=DATE:20260923",
		"named with a Berlin time": ";TZID=Europe/Berlin:20260923T000000",
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			series := strings.Replace(offsite, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=5\nSUMMARY:", 1)
			h.dav.save(testCalendar+"offsite.ics", parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+
				series+offsiteOn23rd(";RANGE=THISANDFUTURE;VALUE=DATE:20260923", "Offsite at the new venue")+"END:VCALENDAR\n"))
			want := listedOffsite(t, h)

			update := strings.NewReplacer("DTSTAMP:20260901T000000Z", "DTSTAMP:20260914T000000Z", "SEQUENCE:1", "SEQUENCE:2").
				Replace(offsiteOn23rd(id, "Offsite in room 4"))
			uid := h.deliver("grace@example.org", "Offsite on the 23rd changed",
				"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+update+"END:VCALENDAR\n")
			if view := h.invitation(uid); view.State != invUnsupported {
				t.Fatalf("the update of the 23rd alone is %q", view.State)
			}
			h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusConflict)
			if got := listedOffsite(t, h); strings.Join(got, "\n") != strings.Join(want, "\n") || len(got) != 5 ||
				got[1] != "2026-09-23 Offsite at the new venue" {
				t.Fatalf("listed\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
			}
		})
	}
}

// days lists every day from the 16th of September through the last, as
// listedOffsite names them, with summaries.
func days(last int, summaries map[int]string, skip ...int) []string {
	var out []string
	for day := 16; day <= last; day++ {
		if slices.Contains(skip, day) {
			continue
		}
		summary := "Offsite"
		if s, ok := summaries[day]; ok {
			summary = s
		}
		out = append(out, fmt.Sprintf("2026-09-%02d %s", day, summary))
	}
	return out
}

// Another app east of UTC stored an excluded day and a changed day of a daily
// all-day series in UTC: 20260917T220000Z is the Berlin 18th, and
// 20260918T220000Z the Berlin 19th. They are read as those days.
func TestAllDayValuesStoredInUTCAreReadAsTheirLocalDays(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	series := strings.Replace(offsite, "SUMMARY:", "RRULE:FREQ=DAILY;COUNT=10\nEXDATE:20260917T220000Z\nSUMMARY:", 1)
	changed := strings.NewReplacer("DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
		"RECURRENCE-ID:20260918T220000Z\nDTSTART;VALUE=DATE:20260919\nDTEND;VALUE=DATE:20260920",
		"SUMMARY:Offsite", "SUMMARY:Offsite moved room").Replace(offsite)
	h.dav.save(testCalendar+"offsite.ics", parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+series+changed+"END:VCALENDAR\n"))
	want := days(25, map[int]string{19: "Offsite moved room"}, 18)
	if got := listedOffsite(t, h); strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Fatalf("listed\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

// The organizer's app in Berlin names the 23rd of a daily all-day series in
// UTC, 20260922T220000Z, to cancel that day or that day and the following
// ones. The cancellation starts at the 23rd, not the 22nd.
func TestApplyingAnAllDayCancellationInUTCStartsAtItsLocalDay(t *testing.T) {
	for name, test := range map[string]struct {
		id   string
		want []string
	}{
		"the 23rd":                        {":20260922T220000Z", days(25, nil, 23)},
		"the 23rd and the following days": {";RANGE=THISANDFUTURE:20260922T220000Z", days(22, nil)},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			series := strings.Replace(offsite, "SUMMARY:", "RRULE:FREQ=DAILY;COUNT=10\nSUMMARY:", 1)
			h.dav.save(testCalendar+"offsite.ics", parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+series+"END:VCALENDAR\n"))
			cancel := strings.NewReplacer("DTSTAMP:20260901T000000Z\nSEQUENCE:1\nDTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
				"DTSTAMP:20260914T000000Z\nSEQUENCE:2\nRECURRENCE-ID"+test.id+"\nDTSTART;VALUE=DATE:20260923\nSTATUS:CANCELLED").Replace(offsite)
			uid := h.deliver("grace@example.org", "Offsite cancelled",
				"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:CANCEL\n"+cancel+"END:VCALENDAR\n")
			h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
			if got := listedOffsite(t, h); strings.Join(got, "\n") != strings.Join(test.want, "\n") {
				t.Fatalf("listed\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(test.want, "\n"))
			}
		})
	}
}

// The organizer's app in Berlin names the 23rd of a weekly all-day series in
// UTC in an update of that day. It applies to the 23rd, stored as a date.
func TestApplyingAnAllDayOccurrenceUpdateInUTCChangesItsLocalDay(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "offsite.ics"
	series := strings.Replace(offsite, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=5\nSUMMARY:", 1)
	h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+series+"END:VCALENDAR\n"))
	update := strings.NewReplacer("DTSTAMP:20260901T000000Z", "DTSTAMP:20260914T000000Z", "SEQUENCE:1", "SEQUENCE:2").
		Replace(offsiteOn23rd(":20260922T220000Z", "Offsite in room 4"))
	uid := h.deliver("grace@example.org", "Offsite on the 23rd changed",
		"BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+update+"END:VCALENDAR\n")
	if view := h.invitation(uid); view.State != invUpdate {
		t.Fatalf("the update of the 23rd is %q", view.State)
	}
	h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
	want := []string{"2026-09-16 Offsite", "2026-09-23 Offsite in room 4", "2026-09-30 Offsite", "2026-10-07 Offsite", "2026-10-14 Offsite"}
	if got := listedOffsite(t, h); strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Fatalf("listed\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
	if items := h.dav.get(t, path).Data.Events(); len(items) != 2 || valueIn(items[1].Component, ical.PropRecurrenceID) != "20260923" {
		t.Fatalf("the 23rd is not stored on its own as a date: %+v", items)
	}
}

// Updates named in UTC from Berlin, 20260922T220000Z for the 23rd, keep the
// copy's DATE name of that day, and a change from that day on still takes
// the series' answer rather than the one given for that day alone.
func TestUpdatesNamedInUTCKeepTheDayAndTheRangeAnswer(t *testing.T) {
	t.Run("one occurrence, then the same day as a date", func(t *testing.T) {
		h := newHarness(t)
		h.dav.returnWholeObjects = true
		path := testCalendar + "offsite-23rd.ics"
		h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+
			offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", "ACCEPTED")+"END:VCALENDAR\n"))
		for i, form := range []string{":20260922T220000Z", ";VALUE=DATE:20260923"} {
			summary := fmt.Sprintf("Offsite in room %d", i+4)
			uid := h.deliver("grace@example.org", summary, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+
				offsiteDay(i+2, form, summary, "NEEDS-ACTION")+"END:VCALENDAR\n")
			h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
			item := h.dav.get(t, path).Data.Events()[0].Component
			if id := item.Props.Get(ical.PropRecurrenceID); valueIn(item, ical.PropSummary) != summary ||
				id.Value != "20260923" || id.Params.Get(ical.ParamValue) != string(ical.ValueDate) {
				t.Fatalf("update %d, named %q, stored %+v", i+1, form, item.Props)
			}
		}
	})
	t.Run("a change from that day on", func(t *testing.T) {
		h := newHarness(t)
		h.dav.returnWholeObjects = true
		path := testCalendar + "offsite.ics"
		series := strings.NewReplacer("RECURRENCE-ID;VALUE=DATE:20260923\n", "", "DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924",
			"DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917\nRRULE:FREQ=WEEKLY;COUNT=3").
			Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", "ACCEPTED"))
		tentative := strings.Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", "TENTATIVE"),
			"END:VEVENT", "BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Bring the slides\nTRIGGER:-PT1H\nEND:VALARM\nEND:VEVENT", 1)
		h.dav.save(path, parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+series+tentative+"END:VCALENDAR\n"))
		uid := h.deliver("grace@example.org", "Offsite moves from the 23rd on", "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:REQUEST\n"+
			offsiteDay(2, ";RANGE=THISANDFUTURE:20260922T220000Z", "Offsite at the new venue", "NEEDS-ACTION")+"END:VCALENDAR\n")
		h.expect(h.do("POST", "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)
		items := h.dav.get(t, path).Data.Events()
		if len(items) != 2 {
			t.Fatalf("stored %+v, want the series and its change from the 23rd on", items)
		}
		changed := items[1].Component
		id := changed.Props.Get(ical.PropRecurrenceID)
		if id.Value != "20260923" || id.Params.Get(ical.ParamRange) == "" ||
			itip.PartyOf(itip.Attendee(changed, "ada@example.com")).Status != itip.Accepted || len(changed.Children) != 0 {
			t.Fatalf("the change from the 23rd on is %+v with %d reminders", changed.Props, len(changed.Children))
		}
	})
}
