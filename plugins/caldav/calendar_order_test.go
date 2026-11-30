package alpscaldav

import (
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"testing"

	"github.com/migadu/go-webdav/caldav"
)

func TestCalendarOrderReadsAndWritesTheServerProperties(t *testing.T) {
	const home = testHome + "home/"
	const later = testHome + "later/"
	const newCal = testHome + "new calendar/"
	orders := map[string]string{testCalendar: "7", home: " 3 ", later: "3", newCal: "bad"}
	h := startHarness(t, harnessOptions{wrap: calendarOrderDAV(t, orders, "")})
	h.dav.calendars = []caldav.Calendar{
		{Path: testCalendar, Name: "Work", Description: "Project notes", Color: "#f0a"},
		{Path: home, Name: "Home"},
		{Path: newCal, Name: "New"},
		{Path: later, Name: "Later"},
	}

	listed := func() []CalendarData {
		r := h.do("GET", "/calendar/calendars", nil)
		h.expect(r, http.StatusOK)
		var body struct{ Calendars []CalendarData }
		h.decode(r, &body)
		return body.Calendars
	}
	assertOrder := func(cals []CalendarData, want ...string) {
		t.Helper()
		var paths []string
		for _, cal := range cals {
			paths = append(paths, cal.Path)
		}
		if !slices.Equal(paths, want) {
			t.Fatalf("listed %v, want %v", paths, want)
		}
	}
	assertOrder(listed(), home, later, testCalendar, newCal)
	want := []string{newCal, home, later, testCalendar}
	r := h.do("PUT", "/calendar/calendars/order", map[string]any{"paths": want})
	h.expect(r, http.StatusOK)
	var result struct{ Persisted bool }
	h.decode(r, &result)
	if !result.Persisted {
		t.Fatalf("order was not persisted: %s", r.body)
	}
	cals := listed()
	assertOrder(cals, want...)
	if work := cals[3]; work.Name != "Work" || work.Description != "Project notes" || work.Color != "#ff00aa" {
		t.Fatalf("ordering changed other properties: %+v", work)
	}
}

func TestCalendarOrderRestoresServerRanksWhenAWriteIsRefused(t *testing.T) {
	const home = testHome + "home/"
	orders := map[string]string{testCalendar: "2", home: "4"}
	h := startHarness(t, harnessOptions{wrap: calendarOrderDAV(t, orders, testCalendar)})
	h.dav.calendars = []caldav.Calendar{{Path: testCalendar, Name: "Work"}, {Path: home, Name: "Home"}}

	r := h.do("PUT", "/calendar/calendars/order", map[string]any{"paths": []string{home, testCalendar}})
	h.expect(r, http.StatusOK)
	var result struct{ Persisted bool }
	h.decode(r, &result)
	if result.Persisted {
		t.Fatalf("reported persistence after a refused property: %s", r.body)
	}
	r = h.do("GET", "/calendar/calendars", nil)
	h.expect(r, http.StatusOK)
	var body struct{ Calendars []CalendarData }
	h.decode(r, &body)
	if len(body.Calendars) != 2 || body.Calendars[0].Path != testCalendar || body.Calendars[1].Path != home {
		t.Fatalf("server order after rollback: %s", r.body)
	}
}

func calendarOrderDAV(t *testing.T, orders map[string]string, refusedPath string) func(http.Handler) http.Handler {
	t.Helper()
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != "PROPFIND" && r.Method != "PROPPATCH" {
				next.ServeHTTP(w, r)
				return
			}
			data, err := io.ReadAll(r.Body)
			if err != nil {
				t.Error(err)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			if !bytes.Contains(data, []byte("calendar-order")) {
				r.Body = io.NopCloser(bytes.NewReader(data))
				next.ServeHTTP(w, r)
				return
			}

			if r.Method == "PROPFIND" && (r.URL.Path != testHome || r.Header.Get("Depth") != "1") {
				t.Errorf("calendar order PROPFIND was not depth 1 on the home: %s", r.URL.Path)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/xml")
			w.WriteHeader(http.StatusMultiStatus)
			fmt.Fprint(w, `<D:multistatus xmlns:D="DAV:" xmlns:A="http://apple.com/ns/ical/">`)
			if r.Method == "PROPFIND" {
				for path, rank := range orders {
					href := (&url.URL{Path: path}).EscapedPath()
					fmt.Fprintf(w, `<D:response><D:href>%s</D:href><D:propstat><D:prop><A:calendar-order>%s</A:calendar-order></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`, href, rank)
				}
			} else {
				var patch struct {
					Set struct {
						Prop struct {
							Order *string `xml:"http://apple.com/ns/ical/ calendar-order"`
						} `xml:"DAV: prop"`
					} `xml:"DAV: set"`
					Remove struct {
						Prop struct {
							Order *struct{} `xml:"http://apple.com/ns/ical/ calendar-order"`
						} `xml:"DAV: prop"`
					} `xml:"DAV: remove"`
				}
				status := "200 OK"
				switch {
				case r.URL.Path == refusedPath:
					status = "403 Forbidden"
				case xml.Unmarshal(data, &patch) != nil:
					t.Errorf("unreadable property update: %s", data)
					status = "400 Bad Request"
				case patch.Set.Prop.Order != nil:
					orders[r.URL.Path] = *patch.Set.Prop.Order
				case patch.Remove.Prop.Order != nil:
					delete(orders, r.URL.Path)
				default:
					t.Errorf("update missing calendar-order: %s", data)
					status = "400 Bad Request"
				}
				fmt.Fprintf(w, `<D:response><D:href>%s</D:href><D:propstat><D:prop><A:calendar-order/></D:prop><D:status>HTTP/1.1 %s</D:status></D:propstat></D:response>`, r.URL.EscapedPath(), status)
			}
			fmt.Fprint(w, "</D:multistatus>")
		})
	}
}
