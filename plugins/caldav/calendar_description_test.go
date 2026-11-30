package alpscaldav

import (
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"testing"
)

func TestCalendarDescriptionCanBeSetAndClearedAlone(t *testing.T) {
	const ns = "urn:ietf:params:xml:ns:caldav"
	const description = "Planning & on-call <rota>\nNext week"
	for _, method := range []string{"PROPPATCH", http.MethodPost} {
		t.Run(method, func(t *testing.T) {
			type properties struct {
				Name        *string `xml:"DAV: displayname"`
				Description *string `xml:"urn:ietf:params:xml:ns:caldav calendar-description"`
			}
			type action struct {
				Prop properties `xml:"DAV: prop"`
			}
			type update struct {
				Set    action `xml:"DAV: set"`
				Remove action `xml:"DAV: remove"`
			}
			var mu sync.Mutex
			var requests []update
			h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if r.Method != "PROPPATCH" && r.Method != http.MethodPost {
						next.ServeHTTP(w, r)
						return
					}
					if r.Method != method {
						w.WriteHeader(http.StatusMethodNotAllowed)
						return
					}
					var req update
					if err := xml.NewDecoder(r.Body).Decode(&req); err != nil {
						t.Errorf("decode calendar update: %v", err)
						w.WriteHeader(http.StatusBadRequest)
						return
					}
					mu.Lock()
					requests = append(requests, req)
					mu.Unlock()
					w.WriteHeader(http.StatusMultiStatus)
					fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="%s"><D:response><D:href>%s</D:href><D:propstat><D:prop><C:calendar-description/></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, ns, r.URL.Path)
				})
			}})

			path := "/calendar/calendars/" + pathParam(testCalendar)
			for _, value := range []string{description, ""} {
				h.expect(h.do(http.MethodPatch, path, map[string]string{"description": value}), http.StatusOK)
			}
			mu.Lock()
			defer mu.Unlock()
			if len(requests) != 2 {
				t.Fatalf("calendar updates = %d, want 2", len(requests))
			}
			if got := requests[0]; got.Set.Prop.Description == nil || *got.Set.Prop.Description != description || got.Remove.Prop.Description != nil || got.Set.Prop.Name != nil || got.Remove.Prop.Name != nil {
				t.Fatalf("set description alone: %+v", got)
			}
			if got := requests[1]; got.Remove.Prop.Description == nil || got.Set.Prop.Description != nil || got.Set.Prop.Name != nil || got.Remove.Prop.Name != nil {
				t.Fatalf("remove description alone: %+v", got)
			}
		})
	}
}

func TestCalendarUpdateChecksTheDescriptionStatus(t *testing.T) {
	resp := &http.Response{StatusCode: http.StatusMultiStatus, Body: io.NopCloser(strings.NewReader(`
<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:response>
    <D:href>/calendar/</D:href>
    <D:propstat><D:prop><D:displayname/></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat>
    <D:propstat><D:prop><C:calendar-description/></D:prop><D:status>HTTP/1.1 403 Forbidden</D:status></D:propstat>
  </D:response>
</D:multistatus>`))}
	properties := []xml.Name{calendarDisplayNameProperty, calendarDescriptionProperty}
	if err := calendarUpdateAnswered(resp, "PROPPATCH", properties); err == nil || !strings.Contains(err.Error(), "calendar-description: HTTP/1.1 403") {
		t.Fatalf("calendar update error = %v, want the description refusal", err)
	}
}
