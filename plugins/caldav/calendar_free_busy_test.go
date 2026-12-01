package alpscaldav

import (
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"sync"
	"testing"

	"github.com/migadu/go-webdav/caldav"
)

func TestCalendarFreeBusyReportsSupportedStateAndKeepsOtherProperties(t *testing.T) {
	const unavailable = testHome + "unavailable/"
	const protected = testHome + "protected/"
	h := startHarness(t, harnessOptions{wrap: freeBusyDAV(t, protected)})
	h.dav.calendars = []caldav.Calendar{
		{Path: testCalendar, Name: "Work", Description: "Notes", Color: "#f0a"},
		{Path: unavailable, Name: "Unavailable"},
		{Path: protected, Name: "Protected"},
	}
	type busyCalendar struct {
		CalendarData
		IncludeInFreeBusy *bool `json:"includeInFreeBusy"`
	}
	read := func() map[string]busyCalendar {
		r := h.do("GET", "/calendar/calendars", nil)
		h.expect(r, http.StatusOK)
		var listing struct {
			Calendars []busyCalendar
		}
		h.decode(r, &listing)
		byPath := make(map[string]busyCalendar)
		for _, cal := range listing.Calendars {
			byPath[cal.Path] = cal
		}
		return byPath
	}
	cals := read()
	if cals[testCalendar].IncludeInFreeBusy == nil || !*cals[testCalendar].IncludeInFreeBusy ||
		cals[protected].IncludeInFreeBusy == nil || *cals[protected].IncludeInFreeBusy ||
		cals[unavailable].IncludeInFreeBusy != nil {
		t.Fatalf("incorrectly listed calendar free/busy states: %+v", cals)
	}
	route := func(path string) string {
		return "/calendar/calendars/" + pathParam(path) + "/free-busy"
	}
	h.expect(h.do("PUT", route(unavailable), map[string]bool{"includeInFreeBusy": false}), http.StatusConflict)
	h.expect(h.do("PUT", route(protected), map[string]bool{"includeInFreeBusy": true}), http.StatusForbidden)
	h.expect(h.do("PUT", route(testCalendar), map[string]bool{"includeInFreeBusy": false}), http.StatusOK)
	work := read()[testCalendar]
	if work.IncludeInFreeBusy == nil || *work.IncludeInFreeBusy {
		t.Fatalf("Work is still included in free/busy: %+v", work)
	}
	if work.Name != "Work" || work.Description != "Notes" || work.Color != "#ff00aa" {
		t.Fatalf("writing free/busy changed other properties: %+v", work)
	}
	h.expect(h.do("PUT", route(testCalendar), map[string]bool{"includeInFreeBusy": true}), http.StatusOK)
	work = read()[testCalendar]
	if work.IncludeInFreeBusy == nil || !*work.IncludeInFreeBusy {
		t.Fatalf("Work is still excluded from free/busy: %+v", work)
	}
}

// A CalDAV server that turns the account's DAV credentials down for the
// free/busy setting refuses the change. The answer is never a 401, which
// tells the browser that its ALPS session has ended and signs the user out.
func TestCalendarFreeBusyRefusedCredentialsAreARefusal(t *testing.T) {
	for _, code := range []int{http.StatusUnauthorized, http.StatusProxyAuthRequired} {
		t.Run(http.StatusText(code), func(t *testing.T) {
			h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
				return refuseMethod("PROPPATCH", code, freeBusyDAV(t, "")(next))
			}})
			route := "/calendar/calendars/" + pathParam(testCalendar) + "/free-busy"
			h.expect(h.do("PUT", route, map[string]bool{"includeInFreeBusy": false}), http.StatusForbidden)
		})
	}
}

func freeBusyDAV(t *testing.T, protected string) func(http.Handler) http.Handler {
	t.Helper()
	var lock sync.Mutex
	states := map[string]string{testCalendar: "opaque", protected: "transparent"}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			data, err := io.ReadAll(r.Body)
			if err != nil {
				t.Error(err)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			if !bytes.Contains(data, []byte("schedule-calendar-transp")) {
				r.Body = io.NopCloser(bytes.NewReader(data))
				next.ServeHTTP(w, r)
				return
			}

			lock.Lock()
			defer lock.Unlock()
			w.Header().Set("Content-Type", "application/xml")
			w.WriteHeader(http.StatusMultiStatus)
			fmt.Fprint(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">`)
			switch r.Method {
			case "PROPFIND":
				for path, mode := range states {
					fmt.Fprintf(w, `<D:response><D:href>%s</D:href><D:propstat><D:prop><C:schedule-calendar-transp><C:%s/></C:schedule-calendar-transp></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`, path, mode)
				}
			case "PROPPATCH":
				var body struct {
					Set struct {
						Prop struct {
							Transp struct {
								Mode struct{ XMLName xml.Name } `xml:",any"`
							} `xml:"urn:ietf:params:xml:ns:caldav schedule-calendar-transp"`
							Unexpected []struct{ XMLName xml.Name } `xml:",any"`
						} `xml:"DAV: prop"`
					} `xml:"DAV: set"`
				}
				if err := xml.Unmarshal(data, &body); err != nil || len(body.Set.Prop.Unexpected) != 0 {
					t.Errorf("not a property-only change: %s (%v)", data, err)
				}
				mode := body.Set.Prop.Transp.Mode.XMLName
				if mode.Space != "urn:ietf:params:xml:ns:caldav" || (mode.Local != "opaque" && mode.Local != "transparent") {
					t.Errorf("invalid free/busy mode: %s", data)
				}
				status := "200 OK"
				switch r.URL.Path {
				case protected:
					status = "403 Forbidden"
				case testCalendar:
					states[r.URL.Path] = mode.Local
				default:
					t.Errorf("unsupported collection received a write: %s", r.URL.Path)
				}
				fmt.Fprintf(w, `<D:response><D:href>%s</D:href><D:propstat><D:prop><C:schedule-calendar-transp/></D:prop><D:status>HTTP/1.1 %s</D:status></D:propstat></D:response>`, r.URL.Path, status)
			default:
				t.Errorf("unexpected method %s", r.Method)
			}
			fmt.Fprint(w, "</D:multistatus>")
		})
	}
}
