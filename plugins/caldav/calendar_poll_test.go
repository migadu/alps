package alpscaldav

import (
	"net/http"
	"net/http/httptest"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/migadu/go-webdav/caldav"
)

const eventPoll = "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-09-30T00:00:00Z"

func TestCalendarPollReusesOnlyMatchingCollectionRevisionsAndRanges(t *testing.T) {
	const home = testHome + "home/"
	const unversioned = testHome + "untagged/"
	h := newHarness(t)
	h.dav.calendars = []caldav.Calendar{
		{Path: testCalendar, SyncToken: "urn:sync:1"},
		{Path: home, CTag: "one"},
		{Path: unversioned},
	}
	work := testCalendar + "work.ics"
	h.dav.save(work, eventCalendar("work", "Work"))
	h.dav.save(home+"home.ics", eventCalendar("home", "Home"))
	h.dav.save(unversioned+"other.ics", eventCalendar("other", "Other"))

	for i := 0; i < 2; i++ {
		h.assertPollEvents(eventPoll, "Home", "Other", "Work")
	}
	assertReports(t, h, testCalendar, home, unversioned, unversioned)

	h.dav.save(work, eventCalendar("work", "Updated work"))
	h.dav.calendars[0].SyncToken = "urn:sync:2"
	h.dav.calendars = slices.Delete(h.dav.calendars, 1, 2)
	h.assertPollEvents(eventPoll, "Other", "Updated work")
	h.assertPollEvents("/calendar/events?start=2026-10-01T00:00:00Z&end=2026-10-31T00:00:00Z")
	assertReports(t, h, testCalendar, home, unversioned, unversioned, testCalendar, unversioned, testCalendar, unversioned)
}

func TestTaskPollUsesOneReportForActiveAndClosedTasks(t *testing.T) {
	h := newHarness(t)
	h.dav.calendars = []caldav.Calendar{{Path: testCalendar, CTag: "one", SupportedComponentSet: []string{"VTODO"}}}
	h.expect(h.do("POST", "/calendar/tasks", TaskInput{Title: "Do this"}), http.StatusOK)
	h.expect(h.do("POST", "/calendar/tasks", TaskInput{Title: "Done", Status: taskCompleted}), http.StatusOK)
	active := h.listTasks("?scope=active")
	closed := h.listTasks("?scope=closed")
	if len(active.Tasks) != 1 || active.Tasks[0].Title != "Do this" || len(closed.Tasks) != 1 || closed.Tasks[0].Title != "Done" {
		t.Fatalf("active tasks: %+v, closed tasks: %+v", active.Tasks, closed.Tasks)
	}
	assertReports(t, h, testCalendar)
}

func TestCalendarPollRefreshesOnlyTheLocallyWrittenCollection(t *testing.T) {
	const other = testHome + "other/"
	h := newHarness(t)
	h.dav.calendars = []caldav.Calendar{{Path: testCalendar, CTag: "one"}, {Path: other, CTag: "one"}}
	h.dav.save(other+"other.ics", eventCalendar("other", "Other"))
	h.assertPollEvents(eventPoll, "Other")

	h.expect(h.do("POST", "/calendar/events", EventData{
		Summary: "Added", CalendarPath: testCalendar,
		Start: "2026-09-14T09:00:00Z", End: "2026-09-14T10:00:00Z",
	}), http.StatusOK)

	h.assertPollEvents(eventPoll, "Added", "Other")
	h.assertPollEvents(eventPoll, "Added", "Other")
	assertReports(t, h, testCalendar, other, testCalendar)
}

func TestCalendarPollRetriesAFailedReportEvenWithTheSameRevision(t *testing.T) {
	var reports atomic.Int64
	wrap := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "REPORT" && reports.Add(1) == 1 {
				w.WriteHeader(http.StatusServiceUnavailable)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
	h := startHarness(t, harnessOptions{wrap: wrap})
	h.dav.calendars = []caldav.Calendar{{Path: testCalendar, SyncToken: "urn:sync:1"}}
	h.dav.save(testCalendar+"work.ics", eventCalendar("work", "Work"))
	first := h.do("GET", eventPoll, nil)
	h.expect(first, http.StatusOK)
	var listing struct{ FailedCalendars int }
	h.decode(first, &listing)
	if listing.FailedCalendars != 1 {
		t.Fatalf("the first, failed report was reported as complete: %s", first.body)
	}
	h.assertPollEvents(eventPoll, "Work")
	h.assertPollEvents(eventPoll, "Work")
	if count := reports.Load(); count != 2 {
		t.Fatalf("made %d REPORTs, want one failed and one successful report", count)
	}
}

func TestAnInFlightPollCannotRestoreResultsAfterAnEventDelete(t *testing.T) {
	held := make(chan struct{})
	release := make(chan struct{})
	var released sync.Once
	unblock := func() { released.Do(func() { close(release) }) }
	defer unblock()
	var first atomic.Bool
	wrap := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != "REPORT" || first.Swap(true) {
				next.ServeHTTP(w, r)
				return
			}
			// Hold a complete old REPORT answer behind a successful local write.
			answer := httptest.NewRecorder()
			next.ServeHTTP(answer, r)
			close(held)
			select {
			case <-release:
			case <-r.Context().Done():
				return
			}
			for k, values := range answer.Header() {
				w.Header()[k] = values
			}
			w.WriteHeader(answer.Code)
			_, _ = w.Write(answer.Body.Bytes())
		})
	}
	h := startHarness(t, harnessOptions{wrap: wrap})
	h.dav.calendars = []caldav.Calendar{{Path: testCalendar, SyncToken: "urn:sync:1"}}
	old := testCalendar + "old.ics"
	h.dav.save(old, eventCalendar("old", "Old"))
	done := make(chan response, 1)
	go func() { done <- h.do("GET", eventPoll, nil) }()
	select {
	case <-held:
	case <-time.After(5 * time.Second):
		t.Fatal("the old poll never reached CalDAV")
	}
	h.expect(h.do("DELETE", "/calendar/events/"+pathParam(old), nil), http.StatusOK)
	unblock()
	select {
	case r := <-done:
		h.expect(r, http.StatusOK)
	case <-time.After(5 * time.Second):
		t.Fatal("the old poll did not complete")
	}
	// This fixture keeps the same token even for an ALPS write. The first
	// refresh has to fetch, and the next one can reuse the empty result.
	h.assertPollEvents(eventPoll)
	h.assertPollEvents(eventPoll)
	assertReports(t, h, testCalendar, testCalendar)
}

func (h *harness) assertPollEvents(route string, want ...string) {
	h.t.Helper()
	r := h.do("GET", route, nil)
	h.expect(r, http.StatusOK)
	var body struct{ Events []EventData }
	h.decode(r, &body)
	var summaries []string
	for _, event := range body.Events {
		summaries = append(summaries, event.Summary)
	}
	slices.Sort(summaries)
	if !slices.Equal(summaries, want) {
		h.t.Fatalf("events %v, want %v", summaries, want)
	}
}

func assertReports(t *testing.T, h *harness, want ...string) {
	t.Helper()
	h.dav.mu.Lock()
	defer h.dav.mu.Unlock()
	if !slices.Equal(h.dav.queried, want) {
		t.Fatalf("DAV REPORT paths %v, want %v", h.dav.queried, want)
	}
}
