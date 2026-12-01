package alpscaldav

import (
	"net/http"
	"reflect"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestShiftedLastOccurrenceKeepsSeriesNotificationsAvailable(t *testing.T) {
	previousNow := testNow
	testNow = time.Date(2026, time.November, 8, 8, 30, 0, 0, time.UTC)
	t.Cleanup(func() { testNow = previousNow })
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	h.dav.returnWholeObjects = true
	path := testCalendar + "live-shifted-tail.ics"
	endpoint := "/calendar/events/" + pathParam(path)
	data := parseICS(t, meetingToEdit)
	version := h.dav.save(path, data)
	anchor := "2026-10-25T07:00:00Z"
	h.expect(h.do(http.MethodPost, endpoint+"/edit", map[string]any{
		"etag": version, "recurrenceId": anchor, "following": true, "notify": false,
		"summary": "Later weekly meeting", "start": "2026-10-25T09:00:00Z", "end": "2026-10-25T10:00:00Z",
	}), http.StatusOK)

	r := h.do(http.MethodGet, "/calendar/events?start=2026-10-25T00:00:00Z&end=2026-11-09T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct {
		Events []EventData
		Series map[string]EventData
	}
	h.decode(r, &listed)
	if len(listed.Events) != 3 || !listed.Events[0].Ended || listed.Events[2].Ended || listed.Events[2].Start != "2026-11-08T09:00:00Z" {
		t.Fatalf("expected a past range anchor and an upcoming shifted occurrence: %+v", listed.Events)
	}
	if listed.Series[path].Ended {
		t.Error("the calendar list reported the series ended before the shifted occurrence")
	}
	r = h.do(http.MethodGet, linkedEventPath(path, itip.UID(itip.Master(data)), anchor), nil)
	h.expect(r, http.StatusOK)
	var link struct {
		Event        EventData
		SeriesMaster *EventData
	}
	h.decode(r, &link)
	if !link.Event.Ended || link.SeriesMaster == nil || link.SeriesMaster.Ended {
		t.Errorf("the linked event did not distinguish the ended anchor and live series: %+v", link)
	}
	var master EventData
	r = h.do(http.MethodGet, endpoint, nil)
	h.expect(r, http.StatusOK)
	h.decode(r, &master)
	if master.Ended {
		t.Error("the master returned for conflict review was marked ended before the shifted occurrence")
	}
	h.expect(h.do(http.MethodPost, endpoint+"/edit", map[string]any{
		"etag": master.ETag, "resolveFields": []string{"summary"}, "summary": "Revised master title", "notify": true,
	}), http.StatusOK)
	if messages := mails.messages(); len(messages) != 1 || recipients(messages[0]) != "grace@example.org" {
		t.Fatalf("the confirmed series update did not notify its guest, got %d messages", len(messages))
	}
}

func TestOrganizerEditsMasterAfterNativeRange(t *testing.T) {
	now := time.Date(2026, time.October, 26, 10, 0, 0, 0, time.UTC)
	previousClock := clock
	clock = func() time.Time { return now }
	t.Cleanup(func() { clock = previousClock })
	for _, mode := range []string{"email", "caldav"} {
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: (&davFront{autoSchedule: mode == "caldav"}).wrap})
			h.dav.returnWholeObjects = true
			path := testCalendar + "series-range-title.ics"
			data := parseICS(t, meetingToEdit)
			master := itip.Master(data)
			originalRange := data.Events()[1].Component
			originalRange.Props.Get(ical.PropRecurrenceID).Params.Set(ical.ParamRange, thisAndFuture)
			originalRange.Props.Get(ical.PropAttendee).Value = "mailto:grace@example.org"
			originalRange.Props.SetText(ical.PropSummary, "Previously edited tail")
			itip.SetSequence(originalRange, 42)
			version := h.dav.save(path, data)
			endpoint := "/calendar/events/" + pathParam(path)
			link := linkedEventPath(path, itip.UID(master), "2026-11-08T07:00:00Z")
			for _, target := range []struct {
				path string
				get  func(map[string]any) map[string]any
			}{
				{endpoint, func(data map[string]any) map[string]any { return data }},
				{"/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-15T00:00:00Z&instances=1", func(data map[string]any) map[string]any {
					return data["series"].(map[string]any)[path].(map[string]any)
				}},
				{link, func(data map[string]any) map[string]any { return data["seriesMaster"].(map[string]any) }},
			} {
				r := h.do(http.MethodGet, target.path, nil)
				h.expect(r, http.StatusOK)
				var payload map[string]any
				h.decode(r, &payload)
				series := target.get(payload)
				if series["seriesDetailsOnly"] != true || series["start"] != "2026-10-18T07:00:00Z" {
					t.Fatalf("%s did not offer a detail edit at the original anchor: %+v", target.path, series)
				}
			}
			body := eventRequest{EventData: EventData{
				ETag: version, Summary: "New master title", Start: "2026-10-18T07:00:00Z", End: "2026-10-18T08:00:00Z", RRule: "FREQ=WEEKLY;COUNT=4",
			}}
			r := h.do(http.MethodPost, endpoint+"/edit", body)
			h.expect(r, http.StatusOK)
			stored := h.dav.get(t, path).Data
			if newMaster := itip.Master(stored); valueIn(newMaster, ical.PropSummary) != body.Summary || itip.Sequence(newMaster) != 6 {
				t.Fatalf("master title or sequence lost: %+v", newMaster.Props)
			}
			for _, key := range []string{ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropRecurrenceRule} {
				if !reflect.DeepEqual(itip.Master(stored).Props[key], master.Props[key]) {
					t.Errorf("changed recurrence property %s", key)
				}
			}
			if events := stored.Events(); len(events) != 2 || !reflect.DeepEqual(events[1].Component, originalRange) {
				t.Fatalf("the saved range changed: %+v", events)
			}
			messages := mails.messages()
			if mode == "caldav" {
				if len(messages) != 0 {
					t.Fatal("a server-mode edit also sent an email")
				}
				return
			}
			if len(messages) != 1 || recipients(messages[0]) != "grace@example.org" {
				t.Fatalf("expected a master update to the existing guest, got %d messages", len(messages))
			}
			method, request, _ := calendarPart(t, messages[0])
			if method != itip.MethodRequest || valueIn(itip.Master(request), ical.PropSummary) != body.Summary ||
				!itip.Newer(itip.Master(request), master) {
				t.Fatalf("incorrect master update: %+v", request.Events())
			}
			copy := itip.Update(data, request, "grace@example.org")
			if events := copy.Events(); len(events) != 2 || !reflect.DeepEqual(events[1].Component, originalRange) {
				t.Fatalf("applying the master update changed the guest's range: %+v", events)
			}
		})
	}
}

func TestOrganizerEditsSeriesDetailsWithoutChangingDetachedOccurrences(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, time.October, 1, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	for _, mode := range []string{"email", "caldav"} {
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: (&davFront{autoSchedule: mode == "caldav"}).wrap})
			h.dav.returnWholeObjects = true
			path := testCalendar + "series-details.ics"
			data := parseICS(t, meetingToEdit)
			master := itip.Master(data)
			guest := ical.NewProp(ical.PropAttendee)
			guest.Value = "mailto:sam@example.org"
			master.Props.Add(guest)
			extra := ical.NewProp(ical.PropRecurrenceDates)
			extra.Value = "20261030T070000Z"
			master.Props.Add(extra)
			excluded := ical.NewProp(ical.PropExceptionDates)
			excluded.Value = "20261108T070000Z"
			master.Props.Add(excluded)
			// The first detached event is for a different guest. The second
			// is shared with only one of the master's two guests.
			privateChild := data.Events()[1].Component
			sharedChild := itip.CloneComponent(privateChild)
			sharedChild.Props.SetText(ical.PropSummary, "Only Grace's detached meeting")
			sharedChild.Props.Get(ical.PropRecurrenceID).Value = "20261025T070000Z"
			sharedChild.Props.Get(ical.PropDateTimeStart).Value = "20261026T110000Z"
			sharedChild.Props.Get(ical.PropDateTimeEnd).Value = "20261026T120000Z"
			sharedChild.Props.Get(ical.PropAttendee).Value = "mailto:grace@example.org"
			data.Children = append(data.Children, sharedChild)
			version := h.dav.save(path, data)
			endpoint := "/calendar/events/" + pathParam(path) + "/edit"
			body := eventRequest{EventData: EventData{
				ETag: version, Summary: "Revised recurring meeting", Description: "New details on the master",
				Start: "2026-10-18T07:00:00Z", End: "2026-10-18T08:00:00Z", RRule: "FREQ=WEEKLY;COUNT=4",
			}}
			h.dav.beforePut = func() { h.dav.save(path, data) }
			h.expect(h.do(http.MethodPost, endpoint, body), http.StatusPreconditionFailed)
			h.dav.beforePut = nil
			if len(mails.messages()) != 0 {
				t.Fatal("a conflicting write sent a meeting update")
			}
			h.dav.ifMatch = nil
			body.ETag = h.dav.get(t, path).ETag
			changedRule := body
			changedRule.RRule = "FREQ=DAILY"
			h.expect(h.do(http.MethodPost, endpoint, changedRule), http.StatusConflict)
			changedGuests := body
			changedGuests.Attendees = []Person{{Email: "elsewhere@example.org"}}
			h.expect(h.do(http.MethodPost, endpoint, changedGuests), http.StatusConflict)
			if len(h.dav.ifMatch) != 0 || len(mails.messages()) != 0 {
				t.Fatal("an out-of-scope edit wrote or notified")
			}
			r := h.do(http.MethodPost, endpoint, body)
			h.expect(r, http.StatusOK)
			var saved eventSaved
			h.decode(r, &saved)
			if got := h.dav.ifMatch; len(got) != 1 || got[0] != `"`+body.ETag+`"` {
				t.Fatalf("wrong conditional write: %v", got)
			}
			stored := h.dav.get(t, path).Data
			newMaster := itip.Master(stored)
			if valueIn(newMaster, ical.PropSummary) != body.Summary || valueIn(newMaster, ical.PropDescription) != body.Description ||
				itip.Sequence(newMaster) != 6 || itip.PartyOf(itip.Attendee(newMaster, "grace@example.org")).Status != itip.Accepted {
				t.Fatalf("the master did not retain its guest and receive the new details: %+v", newMaster.Props)
			}
			for _, key := range []string{ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropRecurrenceRule, ical.PropRecurrenceDates, ical.PropExceptionDates} {
				if !reflect.DeepEqual(newMaster.Props[key], master.Props[key]) {
					t.Errorf("changed recurrence property %s", key)
				}
			}
			if events := stored.Events(); len(events) != 3 || !reflect.DeepEqual(events[1].Component, privateChild) ||
				!reflect.DeepEqual(events[2].Component, sharedChild) {
				t.Fatalf("detached events changed: %+v", events)
			}
			outgoing := mails.messages()
			if mode == "caldav" {
				if len(outgoing) != 0 || saved.Sent || saved.SendFailed {
					t.Fatalf("a server-mode edit also triggered SMTP: %+v", saved)
				}
				return
			}
			if len(outgoing) != 2 || !saved.Sent {
				t.Fatalf("expected separate messages to both master guests, got %d", len(outgoing))
			}
			seen := make(map[string]bool)
			for _, message := range outgoing {
				recipient := recipients(message)
				seen[recipient] = true
				method, request, _ := calendarPart(t, message)
				master := itip.Master(request)
				if method != "REQUEST" || valueIn(master, ical.PropSummary) != body.Summary || itip.Sequence(master) != 6 {
					t.Fatalf("wrong master update for %s: %+v", recipient, master.Props)
				}
				dates := make(map[string]bool)
				for _, excluded := range master.Props[ical.PropExceptionDates] {
					dates[excluded.Value] = true
				}
				if !dates["20261101T070000Z"] || !dates["20261108T070000Z"] {
					t.Fatalf("%s was missing the original exclusions: %v", recipient, dates)
				}
				if recipient == "grace@example.org" {
					if len(request.Events()) != 2 || dates["20261025T070000Z"] ||
						valueIn(request.Events()[1].Component, ical.PropSummary) != "Only Grace's detached meeting" {
						t.Fatal("Grace's private occurrence was lost or a different one was shared")
					}
				} else if recipient != "sam@example.org" || len(request.Events()) != 1 || !dates["20261025T070000Z"] {
					t.Fatalf("an unrelated guest received detached details: %s %+v", recipient, request.Events())
				}
			}
			if !seen["grace@example.org"] || !seen["sam@example.org"] {
				t.Fatalf("wrong recipients: %v", seen)
			}
		})
	}
}

func TestOrganizerSeriesDetailsConflictReviewAndResolution(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "series-conflict.ics"
	version := h.dav.save(path, parseICS(t, meetingToEdit))

	// Conflict review reads the series master even when detached occurrences exist.
	r := h.do(http.MethodGet, "/calendar/events/"+pathParam(path), nil)
	h.expect(r, http.StatusOK)
	var latest map[string]any
	h.decode(r, &latest)
	if latest["seriesDetailsOnly"] != true {
		t.Fatalf("series master did not advertise seriesDetailsOnly: %+v", latest)
	}

	// Resolving only summary must not fail because time was omitted.
	resolved := map[string]any{
		"etag":          version,
		"resolveFields": []string{"summary"},
		"summary":       "Resolved series title",
		"notify":        false,
	}
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", resolved), http.StatusOK)
	stored := h.dav.get(t, path).Data
	if got := valueIn(itip.Master(stored), ical.PropSummary); got != "Resolved series title" {
		t.Fatalf("summary = %q, want Resolved series title", got)
	}
	if len(stored.Events()) != 2 || valueIn(stored.Events()[1].Component, ical.PropSummary) != "Detached sibling" {
		t.Fatalf("detached occurrence changed during conflict resolution: %+v", stored.Events())
	}
}

func TestOrganizerEditsMasterWithoutNotifyingDifferentRangeGuests(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, time.October, 20, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	h.dav.returnWholeObjects = true
	path := testCalendar + "series-with-range.ics"
	version := h.dav.save(path, parseICS(t, `BEGIN:VCALENDAR
PRODID:-//fixture//EN
VERSION:2.0
BEGIN:VEVENT
UID:series-with-range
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
UID:series-with-range
SUMMARY:Revised tail
DTSTAMP:20260902T000000Z
RECURRENCE-ID;RANGE=THISANDFUTURE:20261025T070000Z
DTSTART:20261025T090000Z
DTEND:20261025T100000Z
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:sam@example.org
SEQUENCE:6
END:VEVENT
END:VCALENDAR
`))
	r := h.do(http.MethodGet, "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-15T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct {
		Series map[string]map[string]any `json:"series"`
	}
	h.decode(r, &listed)
	if listed.Series[path]["seriesDetailsOnly"] != true {
		t.Fatalf("series with different range guests did not offer a master edit: %+v", listed.Series[path])
	}
	body := eventRequest{EventData: EventData{
		ETag: version, Summary: "Updated master", Start: "2026-10-18T07:00:00Z", End: "2026-10-18T08:00:00Z", RRule: "FREQ=WEEKLY;COUNT=4",
	}}
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"
	refused := h.do(http.MethodPost, endpoint, body)
	h.expect(refused, http.StatusConflict)
	// The editor recognizes the reason, and offers to save without notifying.
	var reason struct{ Error string }
	h.decode(refused, &reason)
	if reason.Error != "calendar_series_notify_unavailable" {
		t.Fatalf("refused with %q, want calendar_series_notify_unavailable", reason.Error)
	}
	if len(h.dav.ifMatch) != 0 || len(mails.messages()) != 0 {
		t.Fatal("a master update that cannot preserve recipient scope wrote or notified")
	}
	quiet := false
	body.Notify = &quiet
	h.expect(h.do(http.MethodPost, endpoint, body), http.StatusOK)
	stored := h.dav.get(t, path).Data
	if len(mails.messages()) != 0 || valueIn(itip.Master(stored), ical.PropSummary) != body.Summary ||
		itip.Attendee(stored.Events()[1].Component, "sam@example.org") == nil {
		t.Fatalf("the local master edit changed the range or sent email: %+v", stored.Events())
	}
}
