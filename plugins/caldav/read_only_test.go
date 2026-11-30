package alpscaldav

import (
	"net/http"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestReadOnlyCollectionsAreListedButDoNotTakeWrites(t *testing.T) {
	h := newHarness(t)
	h.dav.calendars = threeCalendars()
	h.dav.calendars[0].ReadOnly = true
	const eventPath = testCalendar + "meeting.ics"
	const taskPath = testCalendar + "work.ics"
	h.dav.save(eventPath, eventCalendar("meeting", "Read the agenda"))
	h.dav.save(taskPath, calendarOf(newTodo("work", setProp(ical.PropSummary, "Read the notes"))))

	for _, route := range []string{
		"/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z",
		"/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z&instances=1",
		"/calendar/tasks",
	} {
		r := h.do(http.MethodGet, route, nil)
		h.expect(r, http.StatusOK)
		var listing struct {
			Events []struct{ ReadOnly bool }
			Tasks  []struct{ ReadOnly bool }
		}
		h.decode(r, &listing)
		if items := append(listing.Events, listing.Tasks...); len(items) != 1 || !items[0].ReadOnly {
			t.Errorf("read-only objects listed by %s: %s", route, r.body)
		}
	}

	event := EventData{Summary: "New", Start: "2026-09-14T09:00:00Z", End: "2026-09-14T10:00:00Z"}
	task := TaskInput{Title: "New"}
	for _, tc := range []struct {
		route, available string
		input            any
	}{
		{"/calendar/events", testMeetings, event},
		{"/calendar/tasks", testReminders, task},
	} {
		r := h.do(http.MethodPost, tc.route, tc.input)
		h.expect(r, http.StatusOK)
		var saved struct{ Path string }
		h.decode(r, &saved)
		if !strings.HasPrefix(saved.Path, tc.available) {
			t.Errorf("%s saved in %s, want %s", tc.route, saved.Path, tc.available)
		}
	}

	noTrailingSlash := strings.TrimSuffix(testCalendar, "/")
	for _, action := range []struct {
		method, route string
		input         any
	}{
		{http.MethodPost, "/calendar/events", EventData{Summary: event.Summary, Start: event.Start, End: event.End, CalendarPath: testCalendar}},
		{http.MethodPost, "/calendar/events", EventData{Summary: event.Summary, Start: event.Start, End: event.End, CalendarPath: noTrailingSlash}},
		{http.MethodPost, "/calendar/tasks", TaskInput{Title: task.Title, CalendarPath: testCalendar}},
		{http.MethodPost, "/calendar/tasks", TaskInput{Title: task.Title, CalendarPath: noTrailingSlash}},
		{http.MethodPatch, "/calendar/calendars/" + pathParam(testCalendar), map[string]string{"name": "New"}},
		{http.MethodDelete, "/calendar/calendars/" + pathParam(testCalendar), nil},
		{http.MethodPost, "/calendar/events/" + pathParam(eventPath) + "/edit", event},
		{http.MethodDelete, "/calendar/events/" + pathParam(eventPath), nil},
		{http.MethodPost, "/calendar/events/" + pathParam(eventPath) + "/respond", map[string]string{"status": "accepted"}},
		{http.MethodPost, "/calendar/tasks/" + pathParam(taskPath) + "/edit", task},
		{http.MethodDelete, "/calendar/tasks/" + pathParam(taskPath), nil},
		{http.MethodPost, "/calendar/tasks/" + pathParam(taskPath) + "/complete", map[string]bool{"done": true}},
		{http.MethodPost, "/calendar/tasks/" + pathParam(taskPath) + "/respond", map[string]string{"status": "accepted"}},
	} {
		t.Run(action.method+" "+action.route, func(t *testing.T) {
			r := h.do(action.method, action.route, action.input)
			if r.status != http.StatusForbidden {
				t.Errorf("status %d, want 403: %s", r.status, r.body)
			}
		})
	}
}

func TestMailActionsKeepAReadOnlyCalendarCopy(t *testing.T) {
	h := newHarness(t)
	h.dav.calendars = threeCalendars()
	h.dav.calendars[0].ReadOnly = true
	const objectPath = testCalendar + "review.ics"
	h.dav.save(objectPath, itip.Stored(parseICS(t, request)))
	update := strings.Replace(request, "SEQUENCE:0", "SEQUENCE:1", 1)
	uid := h.deliver("grace@example.org", "Updated invitation", update)
	view := h.invitation(uid)
	if view.Copy == nil || !view.Copy.ReadOnly || view.AutoApply || view.State != invUpdate {
		t.Fatalf("update to read-only copy: %+v", view)
	}
	write := invitationRequest{Mailbox: "INBOX", UID: uid, Status: "accepted"}
	h.expect(h.do(http.MethodPost, "/calendar/invitation/respond", write), http.StatusForbidden)
	h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", write), http.StatusForbidden)
}
