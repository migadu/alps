package alpscaldav

import (
	"net/http"
	"reflect"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestChangeFollowingRepeatPreservesEarlierSlotsAndIndependentChanges(t *testing.T) {
	const source = testCalendar + "weekly.ics"
	for _, refusal := range []bool{false, true} {
		name := "new recurrence"
		if refusal {
			name = "source refusal rolls back new recurrence"
		}
		t.Run(name, func(t *testing.T) {
			var writes []followingWrite
			h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if r.Method == http.MethodPut || r.Method == http.MethodDelete {
						writes = append(writes, followingWrite{r.Method, r.URL.Path, r.Header.Get("If-Match"), r.Header.Get("If-None-Match")})
					}
					if refusal && r.Method == http.MethodPut && r.URL.Path == source {
						w.WriteHeader(http.StatusPreconditionFailed)
						return
					}
					next.ServeHTTP(w, r)
				})
			}})
			h.dav.returnWholeObjects = true
			version := h.dav.save(source, parseICS(t, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//phone//EN
BEGIN:VEVENT
UID:original-weekly
SUMMARY:Original lesson
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260907
DTEND;VALUE=DATE:20260908
RRULE:FREQ=WEEKLY;COUNT=5
RDATE;VALUE=DATE:20260911,20261002
EXDATE;VALUE=DATE:20260921
END:VEVENT
BEGIN:VEVENT
UID:original-weekly
SUMMARY:Earlier independently edited lesson
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE:20260907
DTSTART;VALUE=DATE:20260920
DTEND;VALUE=DATE:20260921
END:VEVENT
BEGIN:VEVENT
UID:original-weekly
SUMMARY:Later independently edited lesson
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE:20260928
DTSTART;VALUE=DATE:20261001
DTEND;VALUE=DATE:20261002
END:VEVENT
END:VCALENDAR
`))
			req := map[string]any{
				"summary": "New cadence", "start": "2026-09-14T00:00:00Z", "end": "2026-09-15T00:00:00Z", "allDay": true,
				"calendarPath": testCalendar, "etag": version, "recurrenceId": "2026-09-14", "following": true, "replaceRepeat": true,
				"repeatDraft": repeatRule{Frequency: "DAILY", Interval: 1, Count: 2},
			}
			r := h.do(http.MethodPost, "/calendar/events/"+pathParam(source)+"/edit", req)
			if refusal {
				h.expect(r, http.StatusPreconditionFailed)
				if got := h.dav.get(t, source); got.ETag != version {
					t.Fatal("refused split changed the original series")
				}
				objects, err := h.dav.ListCalendarObjects(t.Context(), testCalendar, nil)
				if err != nil || len(objects) != 1 || len(writes) != 3 || writes[2].method != http.MethodDelete || writes[2].ifMatch == "" {
					t.Fatalf("refusal left %d objects or omitted conditional compensation: %+v, %v", len(objects), writes, err)
				}
				return
			}
			h.expect(r, http.StatusOK)
			var saved Saved
			h.decode(r, &saved)
			if saved.Path == source || saved.Path == "" || len(writes) != 2 || writes[0].ifNoneMatch != "*" || writes[1].ifMatch != `"`+version+`"` {
				t.Fatalf("expected a conditional split into two resources, got %+v, %+v", saved, writes)
			}
			past, future := h.dav.get(t, source).Data, h.dav.get(t, saved.Path).Data
			if old, new := itip.UID(itip.Master(past)), itip.UID(itip.Master(future)); old != "original-weekly" || new == "" || new == old {
				t.Fatalf("original and new series UIDs are %q, %q", old, new)
			}
			if start := valueIn(itip.Master(future), ical.PropDateTimeStart); start != "20260914" {
				t.Fatalf("new cadence started at %q", start)
			}
			from := time.Date(2026, 9, 1, 0, 0, 0, 0, time.UTC)
			for _, check := range []struct {
				cal    *ical.Calendar
				wanted map[string]string
			}{
				{past, map[string]string{"2026-09-07": "2026-09-20", "2026-09-11": "2026-09-11"}},
				{future, map[string]string{"2026-09-14": "2026-09-14", "2026-09-15": "2026-09-15", "2026-09-28": "2026-10-01", "2026-10-02": "2026-10-02"}},
			} {
				master := itip.Master(check.cal)
				items, err := occurrences(t.Context(), check.cal, master, from, from.AddDate(0, 2, 0))
				if err != nil {
					t.Fatal(err)
				}
				starts := make(map[string]string)
				for _, occurrence := range items {
					starts[occurrence.key] = occurrence.start.Format(time.DateOnly)
					if itip.UID(occurrence.item) != itip.UID(master) {
						t.Fatal("detached event used a different UID from its master")
					}
				}
				if !reflect.DeepEqual(starts, check.wanted) {
					t.Fatalf("series %q has %v, want %v", itip.UID(master), starts, check.wanted)
				}
			}
		})
	}
}

func TestChangeFollowingRepeatKeepsFloatingTime(t *testing.T) {
	const source = testCalendar + "floating-weekly.ics"
	h := startHarness(t, harnessOptions{})
	version := h.dav.save(source, parseICS(t, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//phone//EN
BEGIN:VEVENT
UID:floating-weekly
SUMMARY:Weekly talk
DTSTAMP:20260901T000000Z
DTSTART:20260907T093000
DTEND:20260907T100000
RRULE:FREQ=WEEKLY;COUNT=5
END:VEVENT
END:VCALENDAR
`))
	r := h.do(http.MethodPost, "/calendar/events/"+pathParam(source)+"/edit", map[string]any{
		"summary": "Daily talk", "start": "2026-09-14T09:30:00", "end": "2026-09-14T10:00:00",
		"calendarPath": testCalendar, "etag": version, "recurrenceId": "2026-09-14T09:30:00", "following": true, "replaceRepeat": true,
		"repeatDraft": repeatRule{Frequency: "DAILY", Interval: 1, UntilDate: "2026-09-15"},
	})
	h.expect(r, http.StatusOK)
	var saved Saved
	h.decode(r, &saved)
	item := itip.Master(h.dav.get(t, saved.Path).Data)
	if start, rule := valueIn(item, ical.PropDateTimeStart), valueIn(item, ical.PropRecurrenceRule); start != "20260914T093000" || rule != "FREQ=DAILY;UNTIL=20260915T235959" {
		t.Fatalf("floating start is %q and rule is %q", start, rule)
	}
}

func TestOrganizerOccurrenceGuestConflictResolution(t *testing.T) {
	h := startHarness(t, harnessOptions{wrap: (&davFront{autoSchedule: true}).wrap})
	path := testCalendar + "meeting-conflict-guests.ics"
	version := h.dav.save(path, parseICS(t, meetingToEdit))
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"

	// A single-occurrence conflict resolution can keep guest changes.
	r := h.do(http.MethodPost, endpoint, map[string]any{
		"etag":          version,
		"recurrenceId":  "2026-10-25T07:00:00Z",
		"resolveFields": []string{"attendees"},
		"attendees":     []Person{{Email: "erin@example.org"}},
		"notify":        false,
	})
	h.expect(r, http.StatusOK)
	stored := h.dav.get(t, path)
	instance := stored.Data.Events()[2].Component
	if itip.Attendee(instance, "erin@example.org") == nil || itip.Attendee(instance, "grace@example.org") != nil {
		t.Fatalf("occurrence conflict resolution did not apply guests: %+v", instance.Props)
	}

	// Range conflict resolution still refuses guest changes.
	r = h.do(http.MethodPost, endpoint, map[string]any{
		"etag":          stored.ETag,
		"recurrenceId":  "2026-10-25T07:00:00Z",
		"following":     true,
		"resolveFields": []string{"attendees"},
		"attendees":     []Person{{Email: "erin@example.org"}},
		"notify":        false,
	})
	h.expect(r, http.StatusBadRequest)
}

func TestChangeFollowingRepeatConflictAndShiftedRDateCutoff(t *testing.T) {
	const source = testCalendar + "rdate-cutoff.ics"
	h := startHarness(t, harnessOptions{})
	version := h.dav.save(source, parseICS(t, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//phone//EN
BEGIN:VEVENT
UID:rdate-cutoff
SUMMARY:Updated elsewhere
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260907
DTEND;VALUE=DATE:20260908
RRULE:FREQ=WEEKLY;COUNT=2
RDATE;VALUE=DATE:20260910,20260925
END:VEVENT
END:VCALENDAR
`))
	// Conflict resolution applying only rrule preserves remote summary.
	r := h.do(http.MethodPost, "/calendar/events/"+pathParam(source)+"/edit", map[string]any{
		"etag":          version,
		"recurrenceId":  "2026-09-14",
		"following":     true,
		"replaceRepeat": true,
		"resolveFields": []string{"rrule"},
		"summary":       "Stale title",
		"repeatDraft":   repeatRule{Frequency: "DAILY", Interval: 1, Count: 2},
	})
	h.expect(r, http.StatusOK)
	var saved Saved
	h.decode(r, &saved)
	future := h.dav.get(t, saved.Path).Data
	if got := valueIn(itip.Master(future), ical.PropSummary); got != "Updated elsewhere" {
		t.Fatalf("conflict resolution overwrote remote summary with %q", got)
	}

	// Shifting an RDATE-backed cutoff occurrence does not leave a ghost RDATE at the old cutoff.
	const source2 = testCalendar + "rdate-shift.ics"
	version2 := h.dav.save(source2, parseICS(t, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//phone//EN
BEGIN:VEVENT
UID:rdate-shift
SUMMARY:Extra session
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260907
DTEND;VALUE=DATE:20260908
RRULE:FREQ=WEEKLY;COUNT=2
RDATE;VALUE=DATE:20260910
END:VEVENT
END:VCALENDAR
`))
	r2 := h.do(http.MethodPost, "/calendar/events/"+pathParam(source2)+"/edit", map[string]any{
		"summary":       "Moved session",
		"start":         "2026-09-11T00:00:00Z",
		"end":           "2026-09-12T00:00:00Z",
		"allDay":        true,
		"calendarPath":  testCalendar,
		"etag":          version2,
		"recurrenceId":  "2026-09-10",
		"following":     true,
		"replaceRepeat": true,
		"repeatDraft":   repeatRule{Frequency: "DAILY", Interval: 1, Count: 2},
	})
	h.expect(r2, http.StatusOK)
	var saved2 Saved
	h.decode(r2, &saved2)
	future2 := h.dav.get(t, saved2.Path).Data
	from := time.Date(2026, 9, 1, 0, 0, 0, 0, time.UTC)
	items, err := occurrences(t.Context(), future2, itip.Master(future2), from, from.AddDate(0, 1, 0))
	if err != nil {
		t.Fatal(err)
	}
	starts := make(map[string]bool)
	for _, occ := range items {
		starts[occ.start.Format(time.DateOnly)] = true
	}
	if starts["2026-09-10"] || !starts["2026-09-11"] || !starts["2026-09-12"] {
		t.Fatalf("shifted RDATE cutoff left unexpected dates: %v", starts)
	}
}

// An excluded date names a deleted occurrence by its original start. A new
// repeat pattern from a different time no longer generates that start, so
// the deleted occurrence would return at the new time.
func TestChangeFollowingRepeatKeepsDeletedOccurrencesDeleted(t *testing.T) {
	const source = testCalendar + "standup.ics"
	for _, change := range []struct {
		name, recurrenceID, start, end string
		refused                        bool
	}{
		{"new time from the first occurrence", "2026-09-21T07:00:00Z", "2026-09-21T08:00:00Z", "2026-09-21T08:15:00Z", true},
		{"new time from a later occurrence", "2026-09-22T07:00:00Z", "2026-09-22T08:00:00Z", "2026-09-22T08:15:00Z", true},
		{"same time from a later occurrence", "2026-09-22T07:00:00Z", "2026-09-22T07:00:00Z", "2026-09-22T07:15:00Z", false},
	} {
		t.Run(change.name, func(t *testing.T) {
			h := startHarness(t, harnessOptions{})
			h.dav.returnWholeObjects = true
			version := h.dav.save(source, parseICS(t, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//phone//EN
BEGIN:VEVENT
UID:standup
SUMMARY:Standup
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20260921T090000
DTEND;TZID=Europe/Berlin:20260921T091500
RRULE:FREQ=DAILY;COUNT=10
EXDATE;TZID=Europe/Berlin:20260923T090000
END:VEVENT
END:VCALENDAR
`))
			r := h.do(http.MethodPost, "/calendar/events/"+pathParam(source)+"/edit", map[string]any{
				"summary": "Standup", "start": change.start, "end": change.end,
				"calendarPath": testCalendar, "etag": version, "recurrenceId": change.recurrenceID,
				"following": true, "replaceRepeat": true,
				"repeatDraft": repeatRule{Frequency: "DAILY", Interval: 1, Count: 5},
			})

			objects, err := h.dav.ListCalendarObjects(t.Context(), testCalendar, nil)
			if err != nil {
				t.Fatal(err)
			}
			from := time.Date(2026, 9, 20, 0, 0, 0, 0, time.UTC)
			for _, object := range objects {
				items, err := occurrences(t.Context(), object.Data, itip.Master(object.Data), from, from.AddDate(0, 0, 14))
				if err != nil {
					t.Fatal(err)
				}
				for _, occurrence := range items {
					if occurrence.start.Format(time.DateOnly) == "2026-09-23" {
						t.Errorf("the deleted occurrence of 23 September came back at %s", occurrence.start.Format(time.RFC3339))
					}
				}
			}
			if !change.refused {
				h.expect(r, http.StatusOK)
				return
			}
			h.expect(r, http.StatusConflict)
			if len(objects) != 1 || h.dav.get(t, source).ETag != version {
				t.Fatalf("a refused change left %d objects or changed the series", len(objects))
			}
		})
	}
}
