package alpscaldav

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
)

func availabilityHarness(t *testing.T, outbox string, post func(http.ResponseWriter, *http.Request)) *harness {
	t.Helper()
	return startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "PROPFIND" && r.URL.Path == "/ada/" {
				body, _ := io.ReadAll(r.Body)
				if bytes.Contains(body, []byte("schedule-outbox-URL")) {
					w.Header().Set("Content-Type", "application/xml")
					w.WriteHeader(http.StatusMultiStatus)
					outboxProp := ""
					if outbox != "" {
						outboxProp = "<C:schedule-outbox-URL><D:href>" + xmlEscape(outbox) + "</D:href></C:schedule-outbox-URL>"
					}
					fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
<D:response><D:href>/ada/</D:href><D:propstat><D:prop>
<C:calendar-user-address-set><D:href>mailto:calendar-ada@example.org</D:href></C:calendar-user-address-set>%s
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, outboxProp)
					return
				}
				r.Body = io.NopCloser(bytes.NewReader(body))
			}
			if r.Method == http.MethodPost && r.URL.Path == "/ada/outbox/" {
				post(w, r)
				return
			}
			next.ServeHTTP(w, r)
		})
	}})
}

func availabilityLookup(h *harness) response {
	return h.do(http.MethodPost, "/calendar/availability", map[string]any{
		"start": "2026-09-21T09:00:00Z", "end": "2026-09-21T10:00:00Z",
		"attendees": []Person{
			{Email: "grace@example.org"}, {Email: "free@example.org"},
			{Email: "private@example.org"}, {Email: "missing@example.org"},
			{Email: "no-access@example.org"},
		},
		// The request organizer comes from the authenticated DAV principal.
		"organizer": "someone-else@example.org",
	})
}

func TestGuestAvailabilityUsesTheAuthenticatedOutboxAndOnlyReturnsBusyTimes(t *testing.T) {
	h := availabilityHarness(t, "/ada/outbox/", func(w http.ResponseWriter, r *http.Request) {
		cal, err := ical.NewDecoder(r.Body).Decode()
		if err != nil || !strings.HasPrefix(r.Header.Get("Content-Type"), "text/calendar") {
			t.Errorf("invalid free/busy request: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		comp := cal.Children[0]
		if valueIn(cal.Component, ical.PropMethod) != "REQUEST" || comp.Name != ical.CompFreeBusy ||
			valueIn(comp, ical.PropOrganizer) != "mailto:calendar-ada@example.org" ||
			valueIn(comp, ical.PropDateTimeStart) != "20260921T090000Z" ||
			valueIn(comp, ical.PropDateTimeEnd) != "20260921T100000Z" ||
			len(comp.Props.Values(ical.PropAttendee)) != 5 {
			t.Errorf("unexpected request properties %+v", comp.Props)
		}
		const reply = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//server//EN\r\nMETHOD:REPLY\r\nBEGIN:VFREEBUSY\r\n" +
			"UID:%s\r\nDTSTAMP:20260921T080000Z\r\nDTSTART:20260921T090000Z\r\nDTEND:20260921T100000Z\r\n" +
			"ORGANIZER:mailto:calendar-ada@example.org\r\nATTENDEE:mailto:%s\r\n%sEND:VFREEBUSY\r\nEND:VCALENDAR\r\n"
		replyData := func(email, payload string) string {
			return xmlEscape(fmt.Sprintf(reply, valueIn(comp, ical.PropUID), email, payload))
		}
		w.Header().Set("Content-Type", "application/xml")
		fmt.Fprintf(w, `<C:schedule-response xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:D="DAV:">
<C:response><C:recipient><D:href>mailto:grace@example.org</D:href></C:recipient><C:request-status>2.0;Success</C:request-status><C:calendar-data>%s</C:calendar-data></C:response>
<C:response><C:recipient><D:href>mailto:free@example.org</D:href></C:recipient><C:request-status>2.0;Success</C:request-status><C:calendar-data>%s</C:calendar-data></C:response>
<C:response><C:recipient><D:href>mailto:private@example.org</D:href></C:recipient><C:request-status>3.8;No authority</C:request-status></C:response>
<C:response><C:recipient><D:href>mailto:no-access@example.org</D:href></C:recipient><C:request-status>2.0;Success</C:request-status><C:calendar-data>%s</C:calendar-data></C:response>
</C:schedule-response>`,
			replyData("grace@example.org", "FREEBUSY:20260921T085000Z/PT30M\r\nSUMMARY:Confidential visitor\r\n"),
			replyData("free@example.org", "FREEBUSY;FBTYPE=FREE:20260921T090000Z/PT1H\r\n"),
			replyData("no-access@example.org", "REQUEST-STATUS:3.8;No authority\r\nFREEBUSY:20260921T090000Z/PT1H\r\n"))
	})
	r := availabilityLookup(h)
	h.expect(r, http.StatusOK)
	var got struct {
		Status string
		Guests []struct {
			Email, Status string
			Busy          []struct{ Start, End string }
		}
	}
	h.decode(r, &got)
	if got.Status != "ok" || len(got.Guests) != 5 {
		t.Fatalf("unexpected availability response: %s", r.body)
	}
	for i, status := range []string{"busy", "free", "restricted", "unavailable", "restricted"} {
		if got.Guests[i].Status != status || status != "busy" && len(got.Guests[i].Busy) > 0 {
			t.Fatalf("guest %d status %q, want %q", i, got.Guests[i].Status, status)
		}
	}
	busy := got.Guests[0].Busy
	if len(busy) != 1 || busy[0].Start != "2026-09-21T09:00:00Z" || busy[0].End != "2026-09-21T09:20:00Z" ||
		strings.Contains(string(r.body), "Confidential visitor") {
		t.Fatalf("busy intervals or privacy boundary: %s", r.body)
	}
}

func TestGuestAvailabilityDistinguishesUnsupportedAndRefusedOutboxes(t *testing.T) {
	for _, tc := range []struct {
		path   string
		code   int
		status string
	}{
		{"", 0, "unsupported"},
		{"/ada/outbox/", http.StatusForbidden, "restricted"},
		{"/ada/outbox/", http.StatusServiceUnavailable, "unavailable"},
	} {
		t.Run(tc.status, func(t *testing.T) {
			h := availabilityHarness(t, tc.path, func(w http.ResponseWriter, r *http.Request) {
				if tc.code == 0 {
					t.Error("availability posted without a scheduling outbox")
				}
				w.WriteHeader(tc.code)
			})
			r := availabilityLookup(h)
			h.expect(r, http.StatusOK)
			var got struct{ Status string }
			h.decode(r, &got)
			if got.Status != tc.status {
				t.Fatalf("status %q, want %q", got.Status, tc.status)
			}
		})
	}
}

func TestGuestAvailabilityResolvesSelectedTimeZone(t *testing.T) {
	var seenStart, seenEnd string
	h := availabilityHarness(t, "/ada/outbox/", func(w http.ResponseWriter, r *http.Request) {
		cal, err := ical.NewDecoder(r.Body).Decode()
		if err != nil {
			t.Errorf("invalid free/busy request: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		comp := cal.Children[0]
		seenStart = valueIn(comp, ical.PropDateTimeStart)
		seenEnd = valueIn(comp, ical.PropDateTimeEnd)
		reply := fmt.Sprintf("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//server//EN\r\nMETHOD:REPLY\r\nBEGIN:VFREEBUSY\r\n"+
			"UID:%s\r\nDTSTAMP:20260921T080000Z\r\nDTSTART:%s\r\nDTEND:%s\r\n"+
			"ORGANIZER:mailto:calendar-ada@example.org\r\nATTENDEE:mailto:grace@example.org\r\nEND:VFREEBUSY\r\nEND:VCALENDAR\r\n",
			valueIn(comp, ical.PropUID), seenStart, seenEnd)
		w.Header().Set("Content-Type", "application/xml")
		fmt.Fprintf(w, `<C:schedule-response xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:D="DAV:">
<C:response><C:recipient><D:href>mailto:grace@example.org</D:href></C:recipient><C:request-status>2.0;Success</C:request-status><C:calendar-data>%s</C:calendar-data></C:response>
</C:schedule-response>`, xmlEscape(reply))
	})
	// 09:00-10:00 Europe/Berlin on 2026-09-21 (CEST, UTC+2) is 07:00-08:00 UTC.
	r := h.do(http.MethodPost, "/calendar/availability", map[string]any{
		"start":     "2026-09-21T09:00",
		"end":       "2026-09-21T10:00",
		"timeZone":  "Europe/Berlin",
		"attendees": []Person{{Email: "grace@example.org"}},
	})
	h.expect(r, http.StatusOK)
	if seenStart != "20260921T070000Z" || seenEnd != "20260921T080000Z" {
		t.Fatalf("availability queried %s..%s, want 20260921T070000Z..20260921T080000Z", seenStart, seenEnd)
	}
}
