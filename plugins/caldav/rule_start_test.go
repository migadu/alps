package alpscaldav

import (
	"errors"
	"net/http"
	"net/url"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
)

// A listing, or a search across all dates, leaves out a series whose rule
// would be read from before year 1, says that it is incomplete, and answers
// with the rest of the calendar.
func TestListingAnswersBesideARuleFromBeforeYearOne(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	event := func(uid, start, rule string) *ical.Calendar {
		return parseICS(t, calendarWith("BEGIN:VEVENT\nUID:"+uid+"\nDTSTAMP:20260801T000000Z\nSUMMARY:Workshop "+uid+"\n"+
			"DTSTART:"+start+"\nDTEND:"+start[:9]+"230000Z\nRRULE:"+rule+"\nEND:VEVENT\n"))
	}
	h.dav.save(testCalendar+"early.ics", event("early", "00000105T220000Z", "FREQ=YEARLY;BYEASTER=0;COUNT=2"))
	h.dav.save(testCalendar+"weekly.ics", event("weekly", "20260907T220000Z", "FREQ=WEEKLY;COUNT=6"))

	for name, query := range map[string]url.Values{
		"window":    {"start": {"2026-09-01T00:00:00Z"}, "end": {"2026-10-01T00:00:00Z"}, "instances": {"1"}},
		"all dates": {"query": {"workshop"}, "search_all": {"1"}, "instances": {"1"}},
	} {
		r := h.do(http.MethodGet, "/calendar/events?"+query.Encode(), nil)
		if r.status != http.StatusOK {
			t.Errorf("%s: status %d, want 200: %s", name, r.status, r.body)
			continue
		}
		var data struct {
			Events          []EventData
			FailedCalendars int
		}
		h.decode(r, &data)
		if len(data.Events) == 0 || data.FailedCalendars != 1 {
			t.Errorf("%s: listed %+v with %d failed calendars, want the weekly series and one failed calendar", name, data.Events, data.FailedCalendars)
		}
		for _, event := range data.Events {
			if event.Summary != "Workshop weekly" {
				t.Errorf("%s: listed %q at %s", name, event.Summary, event.Start)
			}
		}
	}
}

// A task's repeat rule is read from year 1 on, after the first instant of
// it, which the rule library takes for no start and reads from today.
func TestTaskRepeatRulesReadFromYearOne(t *testing.T) {
	for name, start := range map[string]string{
		"from year 0":                      "00000105T090000Z",
		"from the first instant of year 1": "00010101T000000Z",
	} {
		t.Run(name, func(t *testing.T) {
			defer func() {
				if r := recover(); r != nil {
					t.Fatalf("completing the task failed: %v", r)
				}
			}()
			todo := newTodo("x",
				setProp(ical.PropDateTimeStart, start),
				setProp(ical.PropDue, start),
				setProp(ical.PropRecurrenceRule, "FREQ=DAILY;COUNT=3"))
			err := completeTask(todo, true, time.Date(2026, 9, 14, 12, 0, 0, 0, time.UTC))
			var httpErr *alps.HTTPError
			if !errors.As(err, &httpErr) || httpErr.Code != http.StatusUnprocessableEntity {
				t.Fatalf("completing the task returned %v and moved it to %s, want a 422", err, valueIn(todo, ical.PropDue))
			}
		})
	}
}
