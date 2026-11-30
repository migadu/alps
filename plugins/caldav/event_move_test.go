package alpscaldav

import (
	"net/http"
	"net/url"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func eventMovePath(source string) string {
	return "/calendar/events/" + pathParam(source) + "/move"
}

type moveCall struct {
	method, source, destination, ifMatch, overwrite string
}

// The stock CalDAV test handler has no optional MOVE storage backend. Model a
// single resource's move and both preconditions under the same store lock.
func moveHarness(t *testing.T, beforeMove func(*harness)) (*harness, *[]moveCall) {
	t.Helper()
	var h *harness
	var calls []moveCall
	h = startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodPut || r.Method == http.MethodDelete {
				calls = append(calls, moveCall{method: r.Method})
			}
			if r.Method != "MOVE" {
				next.ServeHTTP(w, r)
				return
			}
			if beforeMove != nil {
				beforeMove(h)
			}
			dst, err := url.Parse(r.Header.Get("Destination"))
			if err != nil || dst.Host != r.Host || dst.User != nil || dst.Path == r.URL.Path {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			call := moveCall{r.Method, r.URL.Path, dst.Path, r.Header.Get("If-Match"), r.Header.Get("Overwrite")}
			calls = append(calls, call)
			h.dav.mu.Lock()
			defer h.dav.mu.Unlock()
			co, found := h.dav.objects[call.source]
			_, occupied := h.dav.objects[call.destination]
			if !found || call.ifMatch != `"`+co.ETag+`"` || occupied && call.overwrite == "F" {
				w.WriteHeader(http.StatusPreconditionFailed)
				return
			}
			co.Path = call.destination
			h.dav.objects[call.destination] = co
			delete(h.dav.objects, call.source)
			w.WriteHeader(http.StatusCreated)
		})
	}})
	h.dav.calendars = threeCalendars()
	return h, &calls
}

func TestMoveEventKeepsTheSeriesAndSchedulingProperties(t *testing.T) {
	h, calls := moveHarness(t, nil)
	src := testCalendar + "weekly.ics"
	dst := testMeetings + "weekly.ics"
	cal := eventCalendar("weekly", "Planning")
	master := itip.Master(cal)
	master.Props.SetText(ical.PropRecurrenceRule, "FREQ=WEEKLY")
	master.Props.SetText(ical.PropOrganizer, "mailto:"+testUser)
	guest := ical.NewProp(ical.PropAttendee)
	guest.Value = "mailto:grace@example.org"
	guest.Params.Set(ical.ParamParticipationStatus, "ACCEPTED")
	master.Props.Set(guest)
	override := itip.CloneComponent(master)
	override.Props.Del(ical.PropRecurrenceRule)
	override.Props.Set(ical.NewProp(ical.PropRecurrenceID))
	override.Props.Get(ical.PropRecurrenceID).Value = "20260921T090000Z"
	cal.Children = append(cal.Children, override)
	version := h.dav.save(src, cal)

	r := h.do(http.MethodPost, eventMovePath(src), map[string]string{"calendarPath": testMeetings, "etag": version})
	h.expect(r, http.StatusOK)
	var moved struct{ Path string }
	h.decode(r, &moved)
	if moved.Path != dst {
		t.Fatalf("moved path %q, want %q", moved.Path, dst)
	}
	if len(*calls) != 1 || (*calls)[0] != (moveCall{"MOVE", src, dst, `"` + version + `"`, "F"}) {
		t.Fatalf("writes sent to CalDAV: %+v", *calls)
	}
	if _, err := h.dav.GetCalendarObject(t.Context(), src, nil); !notFound(err) {
		t.Fatalf("source after moving: %v", err)
	}
	got := h.dav.get(t, dst)
	if got.Data != cal || len(got.Data.Events()) != 2 || itip.UID(itip.Master(got.Data)) != "weekly" {
		t.Fatalf("the move did not preserve the original calendar object: %+v", got)
	}
}

func TestMoveEventRefusesACollisionAndAConcurrentEdit(t *testing.T) {
	for _, concurrent := range []bool{false, true} {
		name := "occupied destination"
		if concurrent {
			name = "concurrent source edit"
		}
		t.Run(name, func(t *testing.T) {
			src, dst := testCalendar+"weekly.ics", testMeetings+"weekly.ics"
			h, calls := moveHarness(t, func(h *harness) {
				if concurrent {
					h.dav.save(src, eventCalendar("weekly", "Updated by another client"))
				}
			})
			version := h.dav.save(src, eventCalendar("weekly", "Source"))
			if !concurrent {
				h.dav.save(dst, eventCalendar("another", "Destination"))
			}
			h.expect(h.do(http.MethodPost, eventMovePath(src), map[string]string{"calendarPath": testMeetings, "etag": version}), http.StatusPreconditionFailed)
			if len(*calls) != 1 || (*calls)[0].method != "MOVE" {
				t.Fatalf("writes sent to CalDAV: %+v", *calls)
			}
			if concurrent {
				if got := summaryOf(t, h.dav.get(t, src)); got != "Updated by another client" {
					t.Fatalf("source title %q", got)
				}
				if _, err := h.dav.GetCalendarObject(t.Context(), dst, nil); !notFound(err) {
					t.Fatalf("destination after refused move: %v", err)
				}
			} else if summaryOf(t, h.dav.get(t, src)) != "Source" || summaryOf(t, h.dav.get(t, dst)) != "Destination" {
				t.Fatal("one of the events changed after a name collision")
			}
		})
	}
}

func TestMoveEventRequiresWritableCalendarsAndAStrongVersion(t *testing.T) {
	h, calls := moveHarness(t, nil)
	src := testCalendar + "weekly.ics"
	version := h.dav.save(src, eventCalendar("weekly", "Source"))
	move := func(calendar, version string, code int) {
		t.Helper()
		h.expect(h.do(http.MethodPost, eventMovePath(src), map[string]string{"calendarPath": calendar, "etag": version}), code)
	}
	move(testMeetings, "", http.StatusPreconditionRequired)
	move(testMeetings, "old", http.StatusPreconditionFailed)
	move(testReminders, version, http.StatusBadRequest)
	h.dav.calendars[0].ReadOnly = true
	move(testMeetings, version, http.StatusForbidden)
	h.dav.calendars[0].ReadOnly = false
	h.dav.calendars[2].ReadOnly = true
	move(testMeetings, version, http.StatusForbidden)
	if len(*calls) != 0 {
		t.Fatalf("ineligible moves sent writes %v", *calls)
	}
}

func TestMoveEventInvalidatesSourceAndDestinationReportCaches(t *testing.T) {
	h, _ := moveHarness(t, nil)
	h.dav.calendars[0].CTag = "src-ctag"
	h.dav.calendars[2].CTag = "dst-ctag"
	src := testCalendar + "cached.ics"
	version := h.dav.save(src, eventCalendar("cached", "Cached event"))

	// Prime the report cache for both source and destination collections.
	r := h.do(http.MethodGet, eventPoll, nil)
	h.expect(r, http.StatusOK)
	var before struct{ Events []EventData }
	h.decode(r, &before)
	if len(before.Events) != 1 || before.Events[0].CalendarPath != testCalendar {
		t.Fatalf("events before move = %+v, want 1 in %s", before.Events, testCalendar)
	}

	h.expect(h.do(http.MethodPost, eventMovePath(src), map[string]string{
		"calendarPath": testMeetings,
		"etag":         version,
	}), http.StatusOK)

	// Even when the server keeps the same CTags, moving must invalidate both
	// source and destination report cache entries.
	r = h.do(http.MethodGet, eventPoll, nil)
	h.expect(r, http.StatusOK)
	var after struct{ Events []EventData }
	h.decode(r, &after)
	if len(after.Events) != 1 || after.Events[0].CalendarPath != testMeetings {
		t.Fatalf("events after move = %+v, want 1 in %s", after.Events, testMeetings)
	}
}
