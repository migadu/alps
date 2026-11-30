package alpscaldav

import (
	"net/http"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestCalendarCreatesZonedRepeatAcrossClockChange(t *testing.T) {
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	body := map[string]any{
		"summary": "Team meeting", "start": "2026-10-18T09:00", "end": "2026-10-18T10:00", "timeZone": "Europe/Berlin",
		"repeatDraft": map[string]any{"frequency": "WEEKLY", "interval": 1, "untilDate": "2026-11-01"},
	}
	r := h.do("POST", "/calendar/events", body)
	h.expect(r, http.StatusOK)
	var saved eventSaved
	h.decode(r, &saved)
	stored := h.dav.get(t, saved.Path)
	item := itip.Master(stored.Data)
	start := item.Props.Get(ical.PropDateTimeStart)
	end := item.Props.Get(ical.PropDateTimeEnd)
	if start.Value != "20261018T090000" || start.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" ||
		end.Value != "20261018T100000" || end.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" {
		t.Fatalf("event times are %+v and %+v", start, end)
	}
	if rule := valueIn(item, ical.PropRecurrenceRule); rule != "FREQ=WEEKLY;UNTIL=20261101T225959Z" {
		t.Fatalf("repeat ending %q, want UTC cutoff for the last Berlin day", rule)
	}
	var zone *ical.Component
	for _, child := range stored.Data.Children {
		if child.Name == ical.CompTimezone {
			zone = child
		}
	}
	if zone == nil || valueIn(zone, ical.PropTimezoneID) != "Europe/Berlin" {
		t.Fatalf("saved object has no matching VTIMEZONE: %+v", zone)
	}

	// An independent reader with no matching name can use the object's
	// definition on both sides of the clock change, including decades ahead.
	const exported = "test/berlin"
	exportedCal := ical.NewCalendar()
	exportedZone := itip.CloneComponent(zone)
	exportedZone.Props.SetText(ical.PropTimezoneID, exported)
	exportedCal.Children = append(exportedCal.Children, exportedZone)
	loc, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		t.Fatal(err)
	}
	for _, date := range []string{"2026-01-18", "2026-10-18", "2026-10-25", "2046-05-12", "2050-12-04", "2400-04-01"} {
		want, err := time.ParseInLocation("2006-01-02T15:04", date+"T09:00", loc)
		if err != nil {
			t.Fatal(err)
		}
		got, ok := itip.ZonedTime(exportedCal, want.UTC(), exported)
		if !ok || got.Format(time.RFC3339) != want.Format(time.RFC3339) {
			t.Fatalf("embedded zone at %s: got %s, want %s", date, got, want)
		}
	}

	r = h.do("GET", "/calendar/events?start=2026-10-17T00:00:00Z&end=2026-11-02T00:00:00Z&instances=1", nil)
	h.expect(r, http.StatusOK)
	var listed struct{ Events []EventData }
	h.decode(r, &listed)
	want := []string{"2026-10-18T07:00:00Z", "2026-10-25T08:00:00Z", "2026-11-01T08:00:00Z"}
	if len(listed.Events) != len(want) {
		t.Fatalf("listed %+v, want three occurrences at 09:00 Berlin time", listed.Events)
	}
	for i, event := range listed.Events {
		if event.Start != want[i] {
			t.Errorf("occurrence %d starts %s, want %s", i, event.Start, want[i])
		}
	}
}

func TestCalendarCreatesOneTimedEventWithItsChosenZone(t *testing.T) {
	h := newHarness(t)
	r := h.do("POST", "/calendar/events", map[string]any{
		"summary": "Berlin appointment", "start": "2026-10-25T09:00", "end": "2026-10-25T10:00", "timeZone": "Europe/Berlin",
	})
	h.expect(r, http.StatusOK)
	var saved eventSaved
	h.decode(r, &saved)
	stored := h.dav.get(t, saved.Path)
	event := itip.Master(stored.Data)
	for prop, want := range map[string]string{ical.PropDateTimeStart: "20261025T090000", ical.PropDateTimeEnd: "20261025T100000"} {
		got := event.Props.Get(prop)
		if got == nil || got.Value != want || got.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" {
			t.Fatalf("expected %s in Europe/Berlin, got %+v", prop, got)
		}
	}
	if event.Props.Get(ical.PropRecurrenceRule) != nil || len(stored.Data.Children) != 2 ||
		stored.Data.Children[0].Name != ical.CompTimezone || valueIn(stored.Data.Children[0], ical.PropTimezoneID) != "Europe/Berlin" {
		t.Fatalf("expected one event and a matching VTIMEZONE, got %+v", stored.Data.Children)
	}

	r = h.do("POST", "/calendar/events", map[string]any{
		"summary": "Ambiguous appointment", "start": "2026-10-25T02:30", "end": "2026-10-25T03:30", "timeZone": "Europe/Berlin",
	})
	h.expect(r, http.StatusBadRequest)
	var rejected struct{ Error string }
	h.decode(r, &rejected)
	if rejected.Error != "calendar_invalid_repeat_wall_time" {
		t.Fatalf("expected a wall-clock refusal, got %+v", rejected)
	}
}

func TestCalendarRejectsMissingAndRepeatedLocalTimesOnCreate(t *testing.T) {
	h := newHarness(t)
	for _, day := range []string{"2026-03-29", "2026-10-25"} {
		t.Run(day, func(t *testing.T) {
			r := h.do("POST", "/calendar/events", map[string]any{
				"summary": "No guess", "start": day + "T02:30", "end": day + "T04:00", "timeZone": "Europe/Berlin",
				"rrule": "FREQ=WEEKLY",
			})
			h.expect(r, http.StatusBadRequest)
			var body struct{ Error string }
			h.decode(r, &body)
			if body.Error != "calendar_invalid_repeat_wall_time" {
				t.Fatalf("expected a wall time refusal, got %+v", body)
			}
		})
	}
}

func TestCalendarCreatesAnExplicitUTCRepeatWithoutAnEmbeddedZone(t *testing.T) {
	h := newHarness(t)
	r := h.do("POST", "/calendar/events", map[string]any{
		"summary": "UTC meeting", "start": "2026-10-18T09:00", "end": "2026-10-18T10:00", "timeZone": "UTC",
		"rrule": "FREQ=WEEKLY",
	})
	h.expect(r, http.StatusOK)
	var saved eventSaved
	h.decode(r, &saved)
	stored := h.dav.get(t, saved.Path)
	start := itip.Master(stored.Data).Props.Get(ical.PropDateTimeStart)
	if start.Value != "20261018T090000Z" || start.Params.Get(ical.ParamTimezoneID) != "" || len(stored.Data.Children) != 1 {
		t.Fatalf("UTC event times are %+v, with %d components", start, len(stored.Data.Children))
	}

	edit := h.do("POST", "/calendar/events/"+pathParam(saved.Path)+"/edit", map[string]any{
		"summary": "Edit existing", "start": "2026-10-18T09:00", "end": "2026-10-18T10:00", "timeZone": "Europe/Berlin",
		"rrule": "FREQ=WEEKLY", "etag": stored.ETag,
	})
	h.expect(edit, http.StatusBadRequest)
	if got := h.dav.get(t, saved.Path); got.ETag != stored.ETag {
		t.Fatalf("zone-changing edit modified the legacy UTC event")
	}
}

func TestCalendarCreatesAllDayRepeatWithDateValues(t *testing.T) {
	h := newHarness(t)
	r := h.do("POST", "/calendar/events", map[string]any{
		"summary": "All-day series", "start": "2026-10-18T00:00:00Z", "end": "2026-10-19T00:00:00Z", "allDay": true,
		"repeatDraft": map[string]any{"frequency": "WEEKLY", "interval": 1, "count": 2},
	})
	h.expect(r, http.StatusOK)
	var saved eventSaved
	h.decode(r, &saved)
	object := h.dav.get(t, saved.Path)
	event := itip.Master(object.Data)
	start := event.Props.Get(ical.PropDateTimeStart)
	end := event.Props.Get(ical.PropDateTimeEnd)
	if start.ValueType() != ical.ValueDate || start.Value != "20261018" ||
		end.ValueType() != ical.ValueDate || end.Value != "20261019" || len(object.Data.Children) != 1 {
		t.Fatalf("expected date-only start and end, got %+v and %+v with %d components", start, end, len(object.Data.Children))
	}
}
