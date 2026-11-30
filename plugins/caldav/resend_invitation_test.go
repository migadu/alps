package alpscaldav

import (
	"fmt"
	"io"
	"net/http"
	"reflect"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

const resendObject = testCalendar + "send-again.ics"
const resendTarget = "guest@example.org"

func TestCalendarResendUsesOneGuestAndPreservesTheEvent(t *testing.T) {
	for _, repeat := range []string{"", "RRULE:FREQ=WEEKLY;COUNT=3\r\n"} {
		t.Run(repeat, func(t *testing.T) {
			front := &davFront{autoSchedule: true}
			h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
				return front.wrap(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
					if req.Method == http.MethodGet && req.URL.Path == resendObject && req.Header.Get("Accept-Encoding") != "identity" {
						t.Error("the event version was requested for a compressed representation")
					}
					if req.Method == "PROPFIND" && req.URL.Path == resendObject {
						writeResendObjectPrivileges(w, "")
						return
					}
					next.ServeHTTP(w, req)
				}))
			}})
			stored := resendCalendar(t, testUser, repeat, "")
			etag := h.dav.save(resendObject, stored)
			listed := h.listed(resendObject)
			var view struct {
				Events []struct {
					Attendees []struct {
						Email     string
						CanResend bool
					}
				}
			}
			r := h.do(http.MethodGet, "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil)
			h.expect(r, http.StatusOK)
			h.decode(r, &view)
			if len(view.Events) != 1 || len(view.Events[0].Attendees) != 2 || !view.Events[0].Attendees[0].CanResend || !view.Events[0].Attendees[1].CanResend {
				t.Errorf("server-managed guests can be selected irrespective of RSVP: %s", r.body)
			}
			h.expect(resendInvitation(h, resendTarget, listed.ETag), http.StatusOK)
			if len(h.dav.ifMatch) != 1 || h.dav.ifMatch[0] != `"`+etag+`"` {
				t.Fatalf("conditional writes were %q, want the single observed version %q", h.dav.ifMatch, etag)
			}
			sent := h.dav.get(t, resendObject).Data
			attendees := itip.Master(sent).Props[ical.PropAttendee]
			for i, attendee := range attendees {
				var expected string
				if i == 0 {
					expected = "REQUEST"
				}
				if got := attendee.Params.Get("SCHEDULE-FORCE-SEND"); got != expected {
					t.Fatalf("force-send on guest %d was %q, want %q", i, got, expected)
				}
				attendee.Params.Del("SCHEDULE-FORCE-SEND")
			}
			if !reflect.DeepEqual(stored, sent) {
				t.Fatal("resend changed stored calendar data besides the transient force-send parameter")
			}
		})
	}
}

func TestCalendarResendRefusesIneligibleActionsBeforeWriting(t *testing.T) {
	for _, tc := range []struct {
		name, organizer, attendeeAgent, recipient, version string
		server, readOnly                                   bool
		status                                             int
	}{
		{"missing version", testUser, "", resendTarget, "", true, false, http.StatusPreconditionRequired},
		{"weak version", testUser, "", resendTarget, `W/"v1"`, true, false, http.StatusPreconditionRequired},
		{"stale version", testUser, "", resendTarget, "old", true, false, http.StatusPreconditionFailed},
		{"no auto scheduling", testUser, "", resendTarget, "current", false, false, http.StatusConflict},
		{"read-only calendar", testUser, "", resendTarget, "current", true, true, http.StatusForbidden},
		{"another organizer", "someone@example.org", "", resendTarget, "current", true, false, http.StatusForbidden},
		{"guest not on event", testUser, "", "unlisted@example.org", "current", true, false, http.StatusConflict},
		{"client-managed guest", testUser, ";SCHEDULE-AGENT=CLIENT", resendTarget, "current", true, false, http.StatusConflict},
		{"scheduling disabled for guest", testUser, ";SCHEDULE-AGENT=NONE", resendTarget, "current", true, false, http.StatusConflict},
	} {
		t.Run(tc.name, func(t *testing.T) {
			front := &davFront{autoSchedule: tc.server}
			h := startHarness(t, harnessOptions{wrap: front.wrap})
			if tc.readOnly {
				h.dav.mu.Lock()
				h.dav.calendars = []caldav.Calendar{{Path: testCalendar, Name: "Work", ReadOnly: true}}
				h.dav.mu.Unlock()
			}
			etag := h.dav.save(resendObject, resendCalendar(t, tc.organizer, "", tc.attendeeAgent))
			if tc.version != "current" {
				etag = tc.version
			}
			h.expect(resendInvitation(h, tc.recipient, etag), tc.status)
			if len(h.dav.ifMatch) != 0 {
				t.Fatalf("refused resend nevertheless sent a DAV write: %q", h.dav.ifMatch)
			}
		})
	}
}

func TestCalendarResendChecksTheObjectsOwnWriteContentPrivilege(t *testing.T) {
	front := &davFront{autoSchedule: true}
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return front.wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "PROPFIND" && r.URL.Path == resendObject {
				body, _ := io.ReadAll(r.Body)
				if !strings.Contains(string(body), "current-user-privilege-set") {
					t.Errorf("requested unexpected object properties: %s", body)
				}
				writeResendObjectPrivileges(w, `<D:privilege><D:read/></D:privilege><D:privilege><D:write-properties/></D:privilege>`)
				return
			}
			next.ServeHTTP(w, r)
		}))
	}})
	etag := h.dav.save(resendObject, resendCalendar(t, testUser, "", ""))
	h.expect(resendInvitation(h, resendTarget, etag), http.StatusForbidden)
	if len(h.dav.ifMatch) != 0 {
		t.Fatalf("the read-only event received a DAV write: %q", h.dav.ifMatch)
	}
}

func writeResendObjectPrivileges(w http.ResponseWriter, privileges string) {
	w.Header().Set("Content-Type", "application/xml")
	w.WriteHeader(http.StatusMultiStatus)
	fmt.Fprint(w, `<D:multistatus xmlns:D="DAV:"><D:response><D:href>`+resendObject+`</D:href><D:propstat><D:prop>`+
		`<D:current-user-privilege-set>`+privileges+`</D:current-user-privilege-set>`+
		`</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`)
}

func resendInvitation(h *harness, recipient, etag string) response {
	return h.do(http.MethodPost, "/calendar/events/"+pathParam(resendObject)+"/resend", map[string]string{"recipient": recipient, "etag": etag})
}

func resendCalendar(t *testing.T, organizer, repeat, agent string) *ical.Calendar {
	t.Helper()
	ics := fmt.Sprintf("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ALPS//EN\r\nBEGIN:VEVENT\r\nUID:resend\r\nSEQUENCE:11\r\nDTSTAMP:20260901T000000Z\r\nDTSTART:20260914T140000Z\r\nDTEND:20260914T150000Z\r\nSUMMARY:Review\r\n%sORGANIZER:mailto:%s\r\nATTENDEE;PARTSTAT=DECLINED;RSVP=TRUE%s:mailto:%s\r\nATTENDEE;PARTSTAT=ACCEPTED:mailto:other@example.org\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n", repeat, organizer, agent, resendTarget)
	cal, err := ical.NewDecoder(strings.NewReader(ics)).Decode()
	if err != nil {
		t.Fatal(err)
	}
	return cal
}
