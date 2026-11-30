package alpscaldav

import (
	"net/http"
	"net/url"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestOrganizerCancelsOnlyTheSelectedOccurrence(t *testing.T) {
	for _, server := range []bool{false, true} {
		mode := "email"
		if server {
			mode = "caldav"
		}
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			front := &davFront{autoSchedule: server}
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: front.wrap})
			h.dav.returnWholeObjects = true
			path := testCalendar + "scheduled-series.ics"
			cal := parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:scheduled-series
SUMMARY:Weekly meeting
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20261018T090000
DTEND;TZID=Europe/Berlin:20261018T100000
RRULE:FREQ=WEEKLY;COUNT=4
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=TENTATIVE:mailto:charles@example.org
SEQUENCE:5
END:VEVENT
BEGIN:VEVENT
UID:scheduled-series
SUMMARY:Moved meeting
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20261025T090000
DTSTART;TZID=Europe/Berlin:20261026T140000
DTEND;TZID=Europe/Berlin:20261026T150000
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
SEQUENCE:7
END:VEVENT
BEGIN:VEVENT
UID:scheduled-series
SUMMARY:Other override
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20261101T090000
DTSTART;TZID=Europe/Berlin:20261101T110000
DTEND;TZID=Europe/Berlin:20261101T120000
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=TENTATIVE:mailto:charles@example.org
SEQUENCE:6
END:VEVENT
END:VCALENDAR
`)
			if server {
				loc, err := time.LoadLocation("Europe/Berlin")
				if err != nil {
					t.Fatal(err)
				}
				cal.Children = append(cal.Children, eventTimezone(loc))
			}
			h.dav.save(path, cal)
			original := h.dav.get(t, path)
			endpoint := "/calendar/events/" + pathParam(path)
			query := url.Values{"recurrenceId": {"2026-10-25T08:00:00Z"}, "etag": {"stale"}, "notify": {"1"}}
			h.expect(h.do("DELETE", endpoint+"?"+query.Encode(), nil), http.StatusPreconditionFailed)
			if len(mails.messages()) != 0 || len(h.dav.ifMatch) != 0 {
				t.Fatal("a stale deletion wrote the object or sent mail")
			}

			query.Set("etag", original.ETag)
			h.dav.beforePut = func() { h.dav.save(path, cal) }
			h.expect(h.do("DELETE", endpoint+"?"+query.Encode(), nil), http.StatusPreconditionFailed)
			h.dav.beforePut = nil
			if len(mails.messages()) != 0 || len(h.dav.ifMatch) != 1 ||
				itip.Master(h.dav.get(t, path).Data).Props.Get(ical.PropExceptionDates) != nil {
				t.Fatal("a competing write was overwritten or produced a cancellation")
			}
			h.dav.ifMatch = nil
			original = h.dav.get(t, path)
			query.Set("etag", original.ETag)
			r := h.do("DELETE", endpoint+"?"+query.Encode(), nil)
			h.expect(r, http.StatusOK)
			var saved eventSaved
			h.decode(r, &saved)
			if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+original.ETag+`"` {
				t.Fatalf("occurrence cancellation used If-Match %v, want %q", got, original.ETag)
			}

			after := h.dav.get(t, path).Data
			master := itip.Master(after)
			exdate := master.Props.Get(ical.PropExceptionDates)
			if after.Props.Get(ical.PropMethod) != nil || exdate == nil ||
				exdate.Value != "20261025T090000" || exdate.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" {
				t.Fatalf("stored object has the wrong scope or time form: %v", exdate)
			}
			if itip.Sequence(master) != 5 || valueIn(master, ical.PropRecurrenceRule) != "FREQ=WEEKLY;COUNT=4" ||
				len(after.Events()) != 2 || valueIn(after.Events()[1].Component, ical.PropSummary) != "Other override" {
				t.Fatalf("cancelling one occurrence altered the master or sibling: %+v", after.Events())
			}
			sent := mails.messages()
			if server {
				if len(sent) != 0 || saved.Sent || saved.SendFailed {
					t.Fatalf("server scheduling produced SMTP mail: %+v, %d emails", saved, len(sent))
				}
			} else {
				if len(sent) != 1 || !saved.Sent || recipients(sent[0]) != "grace@example.org" {
					t.Fatalf("expected one scoped cancellation: %+v, %d emails", saved, len(sent))
				}
				method, message, _ := calendarPart(t, sent[0])
				item := itip.Master(message)
				id := item.Props.Get(ical.PropRecurrenceID)
				if method != "CANCEL" || len(message.Events()) != 1 || itip.UID(item) != "scheduled-series" ||
					id == nil || id.Value != "20261025T090000" || id.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" ||
					id.Params.Get(ical.ParamRange) != "" || itip.Sequence(item) != 8 ||
					valueIn(item, ical.PropStatus) != "CANCELLED" || valueIn(item, ical.PropDateTimeStart) != "20261026T140000" {
					t.Fatalf("email cancels the wrong occurrence: %s %+v", method, item.Props)
				}
				hasZone := false
				for _, child := range message.Children {
					if child.Name == ical.CompTimezone && valueIn(child, ical.PropTimezoneID) == "Europe/Berlin" {
						hasZone = true
					}
				}
				if !hasZone {
					t.Fatal("the standalone cancellation lacks the occurrence time zone")
				}
				if guests := itip.Attendees(item); len(guests) != 1 || guests[0].Address != "grace@example.org" {
					t.Fatalf("email names attendees of other occurrences: %+v", guests)
				}
			}
			r = h.do("GET", "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-10T00:00:00Z&instances=1", nil)
			h.expect(r, http.StatusOK)
			var listed struct{ Events []EventData }
			h.decode(r, &listed)
			if len(listed.Events) != 3 || listed.Events[1].Summary != "Other override" {
				t.Fatalf("only the selected occurrence should disappear, listed %+v", listed.Events)
			}
		})
	}
}
