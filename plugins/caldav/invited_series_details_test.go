package alpscaldav

import (
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

// someoneElsesSeries stores a weekly meeting Grace organizes, with the
// 23 September occurrence detached: answered on its own when Ada is a guest,
// or moved by Grace when the calendar is a colleague's, shared with Ada.
func someoneElsesSeries(t *testing.T, h *harness, path string, invited bool) {
	t.Helper()
	ics := strings.Replace(request, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=4\nSUMMARY:", 1)
	if !invited {
		ics = strings.Replace(ics, "mailto:ada@example.com", "mailto:linus@example.org", 1)
	}
	series := itip.Stored(parseICS(t, ics))
	detached := itip.CloneComponent(itip.Master(series))
	detached.Props.Del(ical.PropRecurrenceRule)
	original := time.Date(2026, time.September, 23, 8, 0, 0, 0, time.UTC)
	detached.Props.SetDateTime(ical.PropRecurrenceID, original)
	if invited {
		itip.Attendee(detached, testUser).Params.Set(ical.ParamParticipationStatus, itip.Accepted)
	} else {
		detached.Props.SetDateTime(ical.PropDateTimeStart, original.Add(2*time.Hour))
		detached.Props.SetDateTime(ical.PropDateTimeEnd, original.Add(3*time.Hour))
	}
	series.Children = append(series.Children, detached)
	h.dav.save(path, series)
}

// listedSeries is the series master as the calendar page lists it, which the
// editor opens for "Edit entire series".
func listedSeries(h *harness, path string) EventData {
	h.t.Helper()
	r := h.do(http.MethodGet, "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-10-14T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var page struct{ Series map[string]EventData }
	h.decode(r, &page)
	master, ok := page.Series[path]
	if !ok {
		h.t.Fatalf("%s lists no series master: %s", path, r.body)
	}
	return master
}

func TestSomeoneElsesSeriesWithADetachedOccurrenceSavesItsDetails(t *testing.T) {
	for name, invited := range map[string]bool{"invitation": true, "colleague's meeting": false} {
		t.Run(name, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL})
			h.dav.returnWholeObjects = true
			path := testCalendar + "review.ics"
			someoneElsesSeries(t, h, path, invited)
			before := h.dav.get(t, path)

			master := listedSeries(h, path)
			if !master.SeriesDetailsOnly {
				t.Error("the series does not say only its details can change, so the editor offers its times")
			}

			h.expect(h.saveEvent(master, "Compiler review (bring notes)"), http.StatusOK)

			stored := h.dav.get(t, path)
			items := itip.Items(stored.Data)
			if len(items) != 2 {
				t.Fatalf("stored %d components, want the series and its detached occurrence", len(items))
			}
			series, detached := items[0], items[1]
			if valueIn(series, ical.PropSummary) != "Compiler review (bring notes)" {
				t.Errorf("series summary %q", valueIn(series, ical.PropSummary))
			}
			for _, name := range []string{ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropRecurrenceRule, ical.PropSequence} {
				if got, want := valueIn(series, name), valueIn(itip.Items(before.Data)[0], name); got != want {
					t.Errorf("series %s became %q, want %q", name, got, want)
				}
			}
			was := itip.Items(before.Data)[1]
			for _, name := range []string{ical.PropRecurrenceID, ical.PropDateTimeStart, ical.PropSummary} {
				if got, want := valueIn(detached, name), valueIn(was, name); got != want {
					t.Errorf("detached occurrence %s became %q, want %q", name, got, want)
				}
			}
			if invited && itip.PartyOf(itip.Attendee(detached, testUser)).Status != itip.Accepted {
				t.Error("the answer given for the detached occurrence was lost")
			}
			if sent := mails.messages(); len(sent) != 0 {
				t.Errorf("the organizer's meeting sent %d emails for the user's own copy", len(sent))
			}
		})
	}
}

func TestSomeoneElsesSeriesWithADetachedOccurrenceKeepsTheOrganizersTimes(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "review.ics"
	someoneElsesSeries(t, h, path, true)
	before := h.dav.get(t, path)

	master := listedSeries(h, path)
	start, _ := time.Parse(time.RFC3339, master.Start)
	end, _ := time.Parse(time.RFC3339, master.End)
	master.Start = start.Add(time.Hour).Format(time.RFC3339)
	master.End = end.Add(time.Hour).Format(time.RFC3339)
	h.expect(h.saveEvent(master, master.Summary), http.StatusConflict)
	if after := h.dav.get(t, path); after.ETag != before.ETag {
		t.Fatal("a refused edit changed the stored series")
	}
}

func TestInvitedSeriesConflictCanLoadAndResolveAgainstLatestMaster(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "review-conflict.ics"
	someoneElsesSeries(t, h, path, true)
	opened := listedSeries(h, path)
	remote := h.dav.get(t, path).Data
	itip.Master(remote).Props.SetText(ical.PropLocation, "Different room")
	version := h.dav.save(path, remote)
	h.expect(h.saveEvent(opened, "My edited title"), http.StatusPreconditionFailed)
	response := h.do(http.MethodGet, "/calendar/events/"+pathParam(path), nil)
	h.expect(response, http.StatusOK)
	var latest EventData
	h.decode(response, &latest)
	if !latest.SeriesDetailsOnly || latest.UID != opened.UID || latest.ETag != version || latest.Location != "Different room" {
		t.Fatalf("conflict review did not read the latest master: %+v", latest)
	}
	opened.Summary = "My edited title"
	opened.ETag = latest.ETag
	resolution := eventRequest{EventData: opened, ResolveFields: []string{"summary"}}
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", resolution), http.StatusOK)
	master := itip.Master(h.dav.get(t, path).Data)
	if got := valueIn(master, ical.PropSummary); got != "My edited title" {
		t.Errorf("resolved summary %q", got)
	}
	if got := valueIn(master, ical.PropLocation); got != "Different room" {
		t.Errorf("resolution overwrote the newer location: %q", got)
	}
}

func TestInvitedSeriesLocalDetailsKeepOrganizerRevisionTimestamp(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "review-stamp.ics"
	someoneElsesSeries(t, h, path, true)
	originalStamp := valueIn(itip.Master(h.dav.get(t, path).Data), ical.PropDateTimeStamp)
	opened := listedSeries(h, path)
	h.expect(h.saveEvent(opened, "Title in my calendar"), http.StatusOK)
	if stamp := valueIn(itip.Master(h.dav.get(t, path).Data), ical.PropDateTimeStamp); stamp != originalStamp {
		t.Errorf("organizer's DTSTAMP became %q, want %q", stamp, originalStamp)
	}

	update := strings.NewReplacer("SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=4\nSUMMARY:", "DTSTAMP:20260914T101500Z", "DTSTAMP:20260914T110000Z", "Room 4", "Updated room").Replace(request)
	uid := h.deliver("grace@example.org", "Delayed detail update", update)
	if got := h.invitation(uid).State; got != invUpdate {
		t.Fatalf("newer organizer update classified as %s, want %s", got, invUpdate)
	}
}

func TestInvitedSeriesDetailsKeepOriginalTimesAndRecurrence(t *testing.T) {
	for _, allDay := range []bool{false, true} {
		name := "midnight date-time"
		if allDay {
			name = "all-day duration"
		}
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "review-rdate.ics"
			someoneElsesSeries(t, h, path, true)
			stored := h.dav.get(t, path).Data
			items := itip.Items(stored)
			master, detached := items[0], items[1]
			master.Props.Del(ical.PropRecurrenceRule)
			first := time.Date(2026, time.September, 16, 0, 0, 0, 0, time.UTC)
			second := first.AddDate(0, 0, 7)
			if allDay {
				master.Props.SetDate(ical.PropDateTimeStart, first)
				master.Props.Del(ical.PropDateTimeEnd)
				duration := ical.NewProp(ical.PropDuration)
				duration.Value = "P2D"
				master.Props.Set(duration)
				master.Props.SetDate(ical.PropRecurrenceDates, second)
				detached.Props.SetDate(ical.PropRecurrenceID, second)
				detached.Props.SetDate(ical.PropDateTimeStart, second)
				detached.Props.SetDate(ical.PropDateTimeEnd, second.AddDate(0, 0, 2))
			} else {
				master.Props.SetDateTime(ical.PropDateTimeStart, first)
				master.Props.SetDateTime(ical.PropDateTimeEnd, first.AddDate(0, 0, 1))
				master.Props.SetDateTime(ical.PropRecurrenceDates, second)
				detached.Props.SetDateTime(ical.PropRecurrenceID, second)
				detached.Props.SetDateTime(ical.PropDateTimeStart, second)
				detached.Props.SetDateTime(ical.PropDateTimeEnd, second.AddDate(0, 0, 1))
			}
			h.dav.save(path, stored)
			h.expect(h.saveEvent(listedSeries(h, path), "Title in my calendar"), http.StatusOK)
			after := itip.Items(h.dav.get(t, path).Data)
			if len(after) != 2 {
				t.Fatalf("stored %d components, want 2", len(after))
			}
			for _, name := range []string{ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropDuration, ical.PropRecurrenceDates, ical.PropRecurrenceRule} {
				if got, want := after[0].Props[name], master.Props[name]; !reflect.DeepEqual(got, want) {
					t.Errorf("master %s became %+v, want %+v", name, got, want)
				}
			}
			if !reflect.DeepEqual(after[1], detached) {
				t.Error("the local title edit changed the detached occurrence")
			}
		})
	}
}
