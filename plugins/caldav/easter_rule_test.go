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

// A rule may count days from Easter only within Easter's year: -80 to +250
// days in every year. A rule with an offset outside that range is not read,
// as a rule the calendar cannot read is not.
const easterBeyondTheYear = "FREQ=YEARLY;BYEASTER=300"

// A listing leaves out a series whose rule it does not read, says that it is
// incomplete, and answers with the rest of the calendar.
func TestListingAnswersBesideAnEasterRuleOutsideTheYear(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	event := func(uid, start, extra string) *ical.Calendar {
		return parseICS(t, calendarWith("BEGIN:VEVENT\nUID:"+uid+"\nDTSTAMP:20260801T000000Z\nSUMMARY:Workshop "+uid+"\n"+
			"DTSTART:"+start+"\nDTEND:"+start[:9]+"230000Z\n"+extra+"END:VEVENT\n"))
	}
	h.dav.save(testCalendar+"easter.ics", event("easter", "20250101T220000Z", "RRULE:"+easterBeyondTheYear+"\n"))
	h.dav.save(testCalendar+"weekly.ics", event("weekly", "20260907T220000Z", "RRULE:FREQ=WEEKLY;COUNT=6\n"))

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

// Whether a series is over is not known from a rule that is not read.
func TestEndedReadsEasterOffsetsWithinTheYear(t *testing.T) {
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("ended failed: %v", r)
		}
	}()
	cal := parseICS(t, calendarWith(eventWith("DTSTART:20250105T080000Z\nDTEND:20250105T090000Z\nRRULE:"+easterBeyondTheYear+";COUNT=3\n")))
	if ended(cal, testNow) {
		t.Fatal("a series with a rule that is not read is over")
	}
}

func TestTaskRepeatRulesKeepEasterOffsetsWithinTheYear(t *testing.T) {
	status := func(err error) int {
		var httpErr *alps.HTTPError
		if errors.As(err, &httpErr) {
			return httpErr.Code
		}
		return 0
	}

	t.Run("a new rule is refused", func(t *testing.T) {
		in := TaskInput{Title: "x", Due: "2026-09-16T12:00:00Z", RRule: easterBeyondTheYear}
		if _, err := in.parse(); status(err) != http.StatusBadRequest {
			t.Fatalf("parse returned %v, want a 400", err)
		}
	})

	t.Run("a saved rule is not rolled forward", func(t *testing.T) {
		defer func() {
			if r := recover(); r != nil {
				t.Fatalf("completing the task failed: %v", r)
			}
		}()
		todo := newTodo("x",
			setProp(ical.PropDateTimeStart, "20260914T090000Z"),
			setProp(ical.PropDue, "20260914T090000Z"),
			setProp(ical.PropRecurrenceRule, easterBeyondTheYear))
		if err := completeTask(todo, true, time.Date(2026, 9, 14, 12, 0, 0, 0, time.UTC)); status(err) != http.StatusUnprocessableEntity {
			t.Fatalf("completing the task returned %v, want a 422", err)
		}
	})
}
