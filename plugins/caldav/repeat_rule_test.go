package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestCalendarAuthorsRepeatIntervalDaysAndCount(t *testing.T) {
	h := newHarness(t)
	body := map[string]any{
		"summary": "Planning", "start": "2026-09-14T09:00:00Z", "end": "2026-09-14T10:00:00Z",
		"repeatDraft": map[string]any{"frequency": "WEEKLY", "interval": 2, "weekdays": []string{"WE", "MO"}, "count": 5},
	}
	resp := h.do("POST", "/calendar/events", body)
	h.expect(resp, http.StatusOK)
	var result eventSaved
	h.decode(resp, &result)
	stored := h.dav.get(t, result.Path)
	const want = "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=5"
	if got := valueIn(itip.Master(stored.Data), ical.PropRecurrenceRule); got != want {
		t.Fatalf("RRULE %q, want %q", got, want)
	}
	resp = h.do("GET", "/calendar/events?start=2026-09-14T00:00:00Z&end=2026-09-15T00:00:00Z", nil)
	h.expect(resp, http.StatusOK)
	var listed struct {
		Events []struct {
			Repeat struct {
				Frequency string
				Interval  int
				Weekdays  []string
				Count     int
			}
		}
	}
	h.decode(resp, &listed)
	if len(listed.Events) != 1 {
		t.Fatalf("listed events %+v", listed.Events)
	}
	rule := listed.Events[0].Repeat
	if rule.Frequency != "WEEKLY" || rule.Interval != 2 || rule.Count != 5 || len(rule.Weekdays) != 2 || rule.Weekdays[0] != "MO" {
		t.Fatalf("rule offered to the editor: %+v", rule)
	}
	body["repeatDraft"] = map[string]any{"frequency": "WEEKLY", "interval": 1, "weekdays": []string{"TU"}}
	h.expect(h.do("POST", "/calendar/events", body), http.StatusBadRequest)
	body["repeatDraft"] = map[string]any{"frequency": "DAILY", "interval": 1, "count": 5, "untilDate": "2026-09-23"}
	h.expect(h.do("POST", "/calendar/events", body), http.StatusBadRequest)
}

func TestCalendarWritesRepeatEndDateInTheStoredTimeForm(t *testing.T) {
	h := newHarness(t)
	body := map[string]any{
		"summary": "Holiday", "start": "2026-09-14T00:00:00Z", "end": "2026-09-15T00:00:00Z", "allDay": true,
		"repeatDraft": map[string]any{"frequency": "DAILY", "interval": 1, "untilDate": "2026-09-23"},
	}
	resp := h.do("POST", "/calendar/events", body)
	h.expect(resp, http.StatusOK)
	var result eventSaved
	h.decode(resp, &result)
	stored := h.dav.get(t, result.Path)
	if got := valueIn(itip.Master(stored.Data), ical.PropRecurrenceRule); got != "FREQ=DAILY;UNTIL=20260923" {
		t.Fatalf("all-day RRULE %q", got)
	}
	body["start"], body["end"], body["allDay"] = "2026-09-14T09:00:00Z", "2026-09-14T10:00:00Z", false
	resp = h.do("POST", "/calendar/events", body)
	h.expect(resp, http.StatusOK)
	h.decode(resp, &result)
	stored = h.dav.get(t, result.Path)
	if got := valueIn(itip.Master(stored.Data), ical.PropRecurrenceRule); got != "FREQ=DAILY;UNTIL=20260923T235959Z" {
		t.Fatalf("UTC RRULE %q", got)
	}

	zonedPath := testCalendar + "meeting.ics"
	cal := eventCalendar("planning", "Planning")
	master := itip.Master(cal)
	master.Props.Del(ical.PropDateTimeStart)
	master.Props.Del(ical.PropDateTimeEnd)
	setProp(ical.PropDateTimeStart, "20260914T090000", "TZID", "Europe/Berlin")(master)
	setProp(ical.PropDateTimeEnd, "20260914T100000", "TZID", "Europe/Berlin")(master)
	setProp(ical.PropRecurrenceRule, "FREQ=DAILY;UNTIL=20261025T080000Z")(master)
	h.dav.save(zonedPath, cal)
	update := map[string]any{
		"summary": "Planning", "start": "2026-09-14T07:00:00Z", "end": "2026-09-14T08:00:00Z",
		"repeatDraft": map[string]any{"frequency": "DAILY", "interval": 2, "untilDate": "2026-10-25"},
	}
	h.expect(h.do("POST", "/calendar/events/"+pathParam(zonedPath)+"/edit", update), http.StatusOK)
	stored = h.dav.get(t, zonedPath)
	if got := valueIn(itip.Master(stored.Data), ical.PropRecurrenceRule); got != "FREQ=DAILY;INTERVAL=2;UNTIL=20261025T080000Z" {
		t.Fatalf("editing the interval changed the pre-existing cutoff: %q", got)
	}
	update["repeatDraft"] = map[string]any{"frequency": "DAILY", "interval": 2, "untilDate": "2026-10-26"}
	h.expect(h.do("POST", "/calendar/events/"+pathParam(zonedPath)+"/edit", update), http.StatusOK)
	stored = h.dav.get(t, zonedPath)
	if got := valueIn(itip.Master(stored.Data), ical.PropRecurrenceRule); got != "FREQ=DAILY;INTERVAL=2;UNTIL=20261026T225959Z" {
		t.Fatalf("Berlin end date was not inclusive in its zone after DST: %q", got)
	}
}

func TestCalendarPreservesUnsupportedRuleDuringTitleEdit(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	path := testCalendar + "custom.ics"
	const custom = "BYDAY=-1MO;FREQ=MONTHLY;BYSETPOS=1;UNTIL=20261025T090000"
	cal := eventCalendar("unsupported", "From my phone")
	master := itip.Master(cal)
	master.Props.Get(ical.PropDateTimeStart).Value = "20260914T090000"
	master.Props.Get(ical.PropDateTimeEnd).Value = "20260914T100000"
	setProp(ical.PropRecurrenceRule, custom, "X-WRITER", "Phone")(master)
	h.dav.save(path, cal)
	opened := h.listed(path)
	h.expect(h.saveEvent(opened, "New title"), http.StatusOK)
	stored := h.dav.get(t, path)
	rule := itip.Master(stored.Data).Props.Get(ical.PropRecurrenceRule)
	if rule == nil || rule.Value != custom || rule.Params.Get("X-WRITER") != "Phone" {
		t.Fatalf("unsupported rule changed: %+v", rule)
	}
	if got := valueIn(itip.Master(stored.Data), ical.PropDateTimeStart); got != "20260914T090000" {
		t.Fatalf("start with a floating repeat changed to %q", got)
	}
}
