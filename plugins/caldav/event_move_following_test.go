package alpscaldav

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

const (
	followingSource      = testCalendar + "following.ics"
	followingDestination = testMeetings + "following.ics"
	followingCutoff      = "2026-10-25T08:00:00Z"
)

type followingWrite struct {
	method, resource, ifMatch, ifNoneMatch string
}

// The generic test DAV backend does not enforce If-None-Match on creation or
// If-Match on deletion. This fixture models both and can drop a reply after
// the server commits a write.
func followingMoveHarness(t *testing.T, fault string) (*harness, *[]followingWrite, string) {
	t.Helper()
	var h *harness
	var writes []followingWrite
	h = startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			resource := r.URL.Path
			if (r.Method != http.MethodPut && r.Method != http.MethodDelete) || (resource != followingSource && resource != followingDestination) {
				next.ServeHTTP(w, r)
				return
			}
			write := followingWrite{r.Method, resource, r.Header.Get("If-Match"), r.Header.Get("If-None-Match")}
			writes = append(writes, write)
			if r.Method == http.MethodDelete {
				if fault == "destination changed" {
					h.dav.save(resource, eventCalendar("following", "Updated on another device"))
				}
				h.dav.mu.Lock()
				defer h.dav.mu.Unlock()
				stored, found := h.dav.objects[resource]
				if !found || write.ifMatch != `"`+stored.ETag+`"` {
					w.WriteHeader(http.StatusPreconditionFailed)
					return
				}
				delete(h.dav.objects, resource)
				w.WriteHeader(http.StatusNoContent)
				return
			}
			if resource == followingSource && (fault == "source refused" || fault == "destination changed") {
				w.WriteHeader(http.StatusPreconditionFailed)
				return
			}
			if resource == followingDestination {
				_, err := h.dav.GetCalendarObject(r.Context(), resource, nil)
				if write.ifNoneMatch != "*" || err == nil {
					w.WriteHeader(http.StatusPreconditionFailed)
					return
				}
			}
			if resource == followingDestination && (fault == "destination stored modified" || fault == "destination edited after creation" ||
				fault == "destination zone renamed" || fault == "destination zone rules changed") {
				// A server that stores a modified copy must not return an
				// ETag for it (RFC 4791 §5.3.4).
				body, err := io.ReadAll(r.Body)
				if err != nil {
					t.Error(err)
				}
				switch fault {
				case "destination zone renamed":
					// Lagos keeps one hour ahead of UTC all year; Berlin is an
					// hour ahead only until its clocks go forward.
					body = bytes.ReplaceAll(body, []byte("TZID=Europe/Berlin"), []byte("TZID=Africa/Lagos"))
				case "destination zone rules changed":
					// Berlin's offset as now, but summer time from April.
					body = bytes.Replace(body, []byte("BEGIN:VEVENT\r\n"), []byte(berlinFromApril+"BEGIN:VEVENT\r\n"), 1)
				default:
					body = bytes.Replace(body, []byte("BEGIN:VEVENT\r\n"), []byte("BEGIN:VEVENT\r\nX-SERVER-STAMP:1\r\n"), 1)
				}
				r.Body, r.ContentLength = io.NopCloser(bytes.NewReader(body)), int64(len(body))
				recorded := httptest.NewRecorder()
				next.ServeHTTP(recorded, r)
				if fault == "destination edited after creation" {
					// Another client edits the new copy before ALPS reads it.
					edited := h.dav.get(t, resource).Data
					master := itip.Master(edited)
					master.Props.SetText(ical.PropSummary, "Edited on a phone")
					master.Props.SetDateTime(ical.PropDateTimeStamp, time.Date(2026, 9, 14, 12, 5, 0, 0, time.UTC))
					h.dav.save(resource, edited)
				}
				w.WriteHeader(recorded.Code)
				return
			}
			if (resource == followingSource && fault == "source reply lost") || (resource == followingDestination && fault == "destination reply lost") {
				recorded := httptest.NewRecorder()
				next.ServeHTTP(recorded, r)
				if recorded.Code/100 != 2 {
					t.Errorf("write before disconnect returned %d", recorded.Code)
				}
				connection, _, err := w.(http.Hijacker).Hijack()
				if err != nil {
					t.Error(err)
					return
				}
				_ = connection.Close()
				return
			}
			next.ServeHTTP(w, r)
			if resource == followingSource && fault == "destination removed during split" {
				h.dav.mu.Lock()
				delete(h.dav.objects, followingDestination)
				h.dav.mu.Unlock()
			}
		})
	}})
	h.dav.calendars = threeCalendars()
	h.dav.returnWholeObjects = true
	version := h.dav.save(followingSource, parseICS(t, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//phone//EN
BEGIN:VEVENT
UID:following
SUMMARY:Workshop
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20261018T090000
DTEND;TZID=Europe/Berlin:20261018T100000
RRULE:FREQ=WEEKLY;COUNT=6;BYDAY=SU
RDATE;TZID=Europe/Berlin:20261019T090000,20261105T090000
EXDATE;TZID=Europe/Berlin:20261101T090000
END:VEVENT
BEGIN:VEVENT
UID:following
SUMMARY:Earlier slot moved later
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20261018T090000
DTSTART;TZID=Europe/Berlin:20261103T090000
DTEND;TZID=Europe/Berlin:20261103T100000
END:VEVENT
BEGIN:VEVENT
UID:following
SUMMARY:Later slot moved earlier
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20261108T090000
DTSTART;TZID=Europe/Berlin:20261020T090000
DTEND;TZID=Europe/Berlin:20261020T100000
END:VEVENT
END:VCALENDAR
`))
	return h, &writes, version
}

func requestFollowingMove(h *harness, version string) response {
	return h.do(http.MethodPost, eventMovePath(followingSource), map[string]string{
		"calendarPath": testMeetings, "etag": version, "recurrenceId": followingCutoff,
	})
}

func TestMoveFollowingPreservesOriginalSlots(t *testing.T) {
	h, writes, version := followingMoveHarness(t, "")
	h.expect(requestFollowingMove(h, version), http.StatusOK)
	wantWrites := []followingWrite{
		{http.MethodPut, followingDestination, "", "*"},
		{http.MethodPut, followingSource, `"` + version + `"`, ""},
	}
	if !reflect.DeepEqual(*writes, wantWrites) {
		t.Fatalf("writes = %+v, want %+v", *writes, wantWrites)
	}
	for _, tc := range []struct {
		path, rule string
		starts     map[string]string
	}{
		{followingSource, "FREQ=WEEKLY;BYDAY=SU;COUNT=1", map[string]string{
			"2026-10-18T07:00:00Z": "2026-11-03T08:00:00Z",
			"2026-10-19T07:00:00Z": "2026-10-19T07:00:00Z",
		}},
		{followingDestination, "FREQ=WEEKLY;COUNT=6;BYDAY=SU", map[string]string{
			followingCutoff:        followingCutoff,
			"2026-11-05T08:00:00Z": "2026-11-05T08:00:00Z",
			"2026-11-08T08:00:00Z": "2026-10-20T07:00:00Z",
			"2026-11-15T08:00:00Z": "2026-11-15T08:00:00Z",
			"2026-11-22T08:00:00Z": "2026-11-22T08:00:00Z",
		}},
	} {
		co := h.dav.get(t, tc.path)
		master := itip.Master(co.Data)
		if itip.UID(master) != "following" || valueIn(master, ical.PropRecurrenceRule) != tc.rule {
			t.Fatalf("master in %s = %+v", tc.path, master.Props)
		}
		start := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
		items, err := occurrences(t.Context(), co.Data, master, start, start.AddDate(0, 2, 0))
		if err != nil {
			t.Fatal(err)
		}
		starts := make(map[string]string)
		for _, item := range items {
			starts[item.key] = item.start.UTC().Format(time.RFC3339)
		}
		if !reflect.DeepEqual(starts, tc.starts) {
			t.Errorf("occurrences at %s = %v, want %v", tc.path, starts, tc.starts)
		}
	}
}

func TestMoveFollowingLeavesOriginalsOnRefusal(t *testing.T) {
	for _, fault := range []string{"destination occupied", "source refused", "destination changed"} {
		t.Run(fault, func(t *testing.T) {
			h, writes, version := followingMoveHarness(t, fault)
			if fault == "destination occupied" {
				h.dav.save(followingDestination, eventCalendar("another", "Existing destination"))
			}
			code := http.StatusPreconditionFailed
			if fault == "destination changed" {
				code = http.StatusConflict
			}
			h.expect(requestFollowingMove(h, version), code)
			if got := h.dav.get(t, followingSource); got.ETag != version {
				t.Fatalf("source changed on refusal: %+v", got)
			}
			switch fault {
			case "destination occupied":
				if len(*writes) != 1 || summaryOf(t, h.dav.get(t, followingDestination)) != "Existing destination" {
					t.Fatalf("destination collision caused other writes: %+v", *writes)
				}
			case "source refused":
				if _, err := h.dav.GetCalendarObject(t.Context(), followingDestination, nil); !notFound(err) {
					t.Fatalf("temporary destination remains after rollback: %v", err)
				}
			case "destination changed":
				if summaryOf(t, h.dav.get(t, followingDestination)) != "Updated on another device" {
					t.Fatal("rollback removed a concurrent change")
				}
			}
			if fault != "destination occupied" && (len(*writes) != 3 || (*writes)[2].method != http.MethodDelete || (*writes)[2].ifMatch == "") {
				t.Fatalf("rollback must use a conditional DELETE: %+v", *writes)
			}
		})
	}
}

func TestMoveFollowingReconcilesMissingReplyAfterCommit(t *testing.T) {
	for _, fault := range []string{"destination reply lost", "source reply lost"} {
		t.Run(fault, func(t *testing.T) {
			h, writes, version := followingMoveHarness(t, fault)
			h.expect(requestFollowingMove(h, version), http.StatusOK)
			if len(*writes) != 2 || h.dav.get(t, followingSource).ETag == version ||
				!strings.Contains(valueIn(itip.Master(h.dav.get(t, followingDestination).Data), ical.PropRecurrenceRule), "COUNT=6") {
				t.Fatalf("ambiguous reply caused a duplicate write or an incomplete move: %+v", *writes)
			}
		})
	}
}

func TestMoveFollowingRestoresSourceWhenDestinationDisappears(t *testing.T) {
	h, writes, version := followingMoveHarness(t, "destination removed during split")
	before := h.dav.get(t, followingSource).Data
	h.expect(requestFollowingMove(h, version), http.StatusConflict)
	if got := h.dav.get(t, followingSource).Data; !reflect.DeepEqual(got, before) {
		t.Fatalf("source lost part of its recurrence set: %+v", itip.Master(got).Props)
	}
	if len(*writes) != 3 || (*writes)[2].method != http.MethodPut || (*writes)[2].resource != followingSource ||
		(*writes)[2].ifMatch == "" || (*writes)[2].ifMatch == (*writes)[1].ifMatch {
		t.Fatalf("the original must be restored only over the exact split: %+v", *writes)
	}
}

// A server may store a normalised copy and withhold its ETag. A copy that
// still holds every occurrence and the revision the split wrote is its own,
// so the split completes: the source keeps only the earlier occurrences.
func TestMoveFollowingConfirmsANormalisedCopyByItsContents(t *testing.T) {
	h, writes, version := followingMoveHarness(t, "destination stored modified")
	h.expect(requestFollowingMove(h, version), http.StatusOK)
	wantWrites := []followingWrite{
		{http.MethodPut, followingDestination, "", "*"},
		{http.MethodPut, followingSource, `"` + version + `"`, ""},
	}
	if !reflect.DeepEqual(*writes, wantWrites) {
		t.Fatalf("writes = %+v, want %+v", *writes, wantWrites)
	}
	source, destination := itip.Master(h.dav.get(t, followingSource).Data), itip.Master(h.dav.get(t, followingDestination).Data)
	if valueIn(source, ical.PropRecurrenceRule) != "FREQ=WEEKLY;BYDAY=SU;COUNT=1" {
		t.Fatalf("the source still holds the later occurrences: %+v", source.Props)
	}
	if valueIn(destination, ical.PropRecurrenceRule) != "FREQ=WEEKLY;COUNT=6;BYDAY=SU" || valueIn(destination, "X-SERVER-STAMP") != "1" {
		t.Fatalf("the destination is not the server's copy of the later occurrences: %+v", destination.Props)
	}
}

// A copy another client changed before the split could read it back is not
// the split's to complete or remove. Both objects stay for the user.
func TestMoveFollowingKeepsACopyChangedElsewhere(t *testing.T) {
	h, writes, version := followingMoveHarness(t, "destination edited after creation")
	r := requestFollowingMove(h, version)
	if _, err := h.dav.GetCalendarObject(t.Context(), followingDestination, nil); err != nil {
		t.Fatalf("the copy changed elsewhere was removed (%d %s): %v", r.status, r.body, err)
	}
	if valueIn(itip.Master(h.dav.get(t, followingDestination).Data), ical.PropSummary) != "Edited on a phone" {
		t.Fatal("the change made elsewhere was lost")
	}
	h.expect(r, http.StatusConflict)
	if !bytes.Contains(r.body, []byte("calendar_split_copy_changed")) {
		t.Fatalf("answered %s", r.body)
	}
	if got := h.dav.get(t, followingSource); got.ETag != version {
		t.Fatal("the source was shortened against a copy it could not confirm")
	}
	if len(*writes) != 1 {
		t.Fatalf("writes = %+v, want only the creation", *writes)
	}
}

const berlinFromApril = "BEGIN:VTIMEZONE\r\nTZID:Europe/Berlin\r\n" +
	"BEGIN:STANDARD\r\nDTSTART:19701025T030000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nEND:STANDARD\r\n" +
	"BEGIN:DAYLIGHT\r\nDTSTART:19700405T020000\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nRRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU\r\nEND:DAYLIGHT\r\n" +
	"END:VTIMEZONE\r\n"

// A server can store the copy with another time zone that agrees with the
// original today but not after the clocks next change. The later occurrences
// would then move, so the split keeps both objects and shortens nothing.
func TestMoveFollowingKeepsACopyWhoseOccurrencesMove(t *testing.T) {
	for _, fault := range []string{"destination zone renamed", "destination zone rules changed"} {
		t.Run(fault, func(t *testing.T) {
			h, writes, _ := followingMoveHarness(t, fault)
			// Weekly on Sundays at 09:00 in winter time, until after
			// Berlin's clocks go forward on 28 March 2027.
			version := h.dav.save(followingSource, parseICS(t, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//phone//EN
BEGIN:VEVENT
UID:following
SUMMARY:Workshop
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20261025T090000
DTEND;TZID=Europe/Berlin:20261025T100000
RRULE:FREQ=WEEKLY;COUNT=30;BYDAY=SU
END:VEVENT
END:VCALENDAR
`))
			r := h.do(http.MethodPost, eventMovePath(followingSource), map[string]string{
				"calendarPath": testMeetings, "etag": version, "recurrenceId": "2026-11-01T08:00:00Z",
			})
			if got := h.dav.get(t, followingSource); got.ETag != version {
				t.Fatalf("the source was shortened against a copy whose later occurrences move (%d %s)", r.status, r.body)
			}
			h.expect(r, http.StatusConflict)
			if !bytes.Contains(r.body, []byte("calendar_split_copy_changed")) {
				t.Fatalf("answered %s", r.body)
			}
			if _, err := h.dav.GetCalendarObject(t.Context(), followingDestination, nil); err != nil || len(*writes) != 1 {
				t.Fatalf("the copy should stay as the only write: %v, %+v", err, *writes)
			}
		})
	}
}

func TestEventLinkPersonalSeriesCanMoveFollowing(t *testing.T) {
	h, _, _ := followingMoveHarness(t, "")
	r := h.do(http.MethodGet, linkedEventPath(followingSource, "following", followingCutoff), nil)
	h.expect(r, http.StatusOK)
	var linked struct{ Event map[string]any }
	h.decode(r, &linked)
	if linked.Event["canMoveFollowing"] != true {
		t.Fatalf("event link for personal occurrence omitted canMoveFollowing: %+v", linked.Event)
	}
}
