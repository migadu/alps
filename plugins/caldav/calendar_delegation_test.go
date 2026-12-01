package alpscaldav

import (
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
)

func urlQueryEscape(v string) string { return url.QueryEscape(v) }

const (
	readerPrincipal = "/principals/casey/"
	writerPrincipal = "/principals/robin/"
	readerHome      = "/calendars/casey/"
	writerHome      = "/calendars/robin/"
	proxyReader     = readerHome + "personal/"
	proxyWriter     = writerHome + "work/"
)

func TestCalendarDelegationDiscoversDistinctCalendarsAndHonorsProxyAccess(t *testing.T) {
	var metadataReads, reports, writes atomic.Int64
	h := startHarness(t, harnessOptions{wrap: delegationDAV(t, true, &metadataReads, &reports, &writes)})
	r := h.do(http.MethodGet, "/calendar/calendars", nil)
	h.expect(r, http.StatusOK)
	type item struct {
		CalendarData
		Delegated bool `json:"delegated"`
	}
	var listing struct {
		Calendars []item
		Partial   bool
	}
	h.decode(r, &listing)
	if len(listing.Calendars) != 3 || listing.Partial {
		t.Fatalf("expected one owned and two delegated calendars, all of them: %s", r.body)
	}
	byPath := make(map[string]item)
	for _, cal := range listing.Calendars {
		byPath[cal.Path] = cal
	}
	if own := byPath[testCalendar]; own.Delegated || own.Name != "Work" {
		t.Fatalf("a duplicate displaced the owned calendar: %+v", own)
	}
	if reader := byPath[proxyReader]; !reader.Delegated || !reader.ReadOnly {
		t.Fatalf("read proxy access was not preserved: %+v", reader)
	}
	if writer := byPath[proxyWriter]; !writer.Delegated || writer.ReadOnly {
		t.Fatalf("read/write proxy access was not preserved: %+v", writer)
	}
	r = h.do(http.MethodGet, eventPoll, nil)
	h.expect(r, http.StatusOK)
	var events struct{ Events []EventData }
	h.decode(r, &events)
	if len(events.Events) != 1 || events.Events[0].CalendarPath != proxyReader || !events.Events[0].ReadOnly {
		t.Fatalf("the event in the read-only collection was not shown as read-only: %s", r.body)
	}
	if reports.Load() != 2 {
		t.Fatalf("polled %d delegated calendars, want two", reports.Load())
	}
	event := EventData{Summary: "New event", Start: "2026-09-14T10:00:00Z", End: "2026-09-14T11:00:00Z", CalendarPath: proxyReader}
	h.expect(h.do(http.MethodPost, "/calendar/events", event), http.StatusForbidden)
	event.CalendarPath = proxyWriter
	h.expect(h.do(http.MethodPost, "/calendar/events", event), http.StatusOK)
	r = h.do(http.MethodGet, "/calendar/tasks", nil)
	h.expect(r, http.StatusOK)
	var tasks struct {
		Tasks     []TaskData
		Calendars []item
	}
	h.decode(r, &tasks)
	if len(tasks.Calendars) != 3 || len(tasks.Tasks) != 1 || tasks.Tasks[0].CalendarPath != proxyReader || !tasks.Tasks[0].ReadOnly {
		t.Fatalf("the task in the read-only collection was not shown as read-only: %s", r.body)
	}
	h.expect(h.do(http.MethodPost, "/calendar/tasks/"+pathParam(tasks.Tasks[0].Path)+"/complete", map[string]bool{"done": true}), http.StatusForbidden)
	task := TaskInput{Title: "New task", CalendarPath: proxyWriter}
	h.expect(h.do(http.MethodPost, "/calendar/tasks", task), http.StatusOK)

	h.expect(h.do(http.MethodPatch, "/calendar/calendars/"+pathParam(proxyWriter), map[string]string{"name": "Changed"}), http.StatusForbidden)
	h.expect(h.do(http.MethodDelete, "/calendar/calendars/"+pathParam(proxyWriter), nil), http.StatusForbidden)
	if writes.Load() != 2 {
		t.Fatalf("sent %d delegated writes, want event and task creation", writes.Load())
	}
}

func TestCalendarDelegationSkipsProxyDiscoveryWhenTheServerDoesNotAdvertiseIt(t *testing.T) {
	var metadataReads, reports, writes atomic.Int64
	h := startHarness(t, harnessOptions{wrap: delegationDAV(t, false, &metadataReads, &reports, &writes)})
	r := h.do(http.MethodGet, "/calendar/calendars", nil)
	h.expect(r, http.StatusOK)
	var listing struct {
		Calendars []CalendarData
		Partial   bool
	}
	h.decode(r, &listing)
	if len(listing.Calendars) != 1 || listing.Calendars[0].Path != testCalendar || listing.Partial {
		t.Fatalf("ordinary calendar listing: %s", r.body)
	}
	if metadataReads.Load() != 0 {
		t.Fatal("asked a server without calendar-proxy for proxy properties")
	}
}

// The page forgets a hidden calendar that a listing leaves out. The delegated
// calendars are looked up at the end, briefly, and a lookup that fails leaves
// them out of the listing, which then says it is partial.
func TestCalendarDelegationListingSaysWhenItMayLackDelegatedCalendars(t *testing.T) {
	for _, tc := range []struct {
		name  string
		fails func(r *http.Request, body []byte) bool
	}{
		{"the server's features", func(r *http.Request, _ []byte) bool {
			return r.Method == http.MethodOptions && r.URL.Path == "/ada/"
		}},
		{"the account's delegations", func(r *http.Request, body []byte) bool {
			return r.Method == "PROPFIND" && bytes.Contains(body, []byte("calendar-proxy-read-for"))
		}},
		{"a delegating account's calendar home", func(r *http.Request, _ []byte) bool {
			return r.Method == "PROPFIND" && r.URL.Path == writerPrincipal
		}},
		{"the calendars in a delegated home", func(r *http.Request, _ []byte) bool {
			return r.Method == "PROPFIND" && r.URL.Path == writerHome
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var metadataReads, reports, writes atomic.Int64
			dav := delegationDAV(t, true, &metadataReads, &reports, &writes)
			h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
				server := dav(next)
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					body, err := io.ReadAll(r.Body)
					if err != nil {
						t.Error(err)
					}
					r.Body = io.NopCloser(bytes.NewReader(body))
					if tc.fails(r, body) {
						w.WriteHeader(http.StatusServiceUnavailable)
						return
					}
					server.ServeHTTP(w, r)
				})
			}})
			r := h.do(http.MethodGet, "/calendar/calendars", nil)
			h.expect(r, http.StatusOK)
			var listing struct {
				Calendars []CalendarData
				Partial   bool
			}
			h.decode(r, &listing)
			if len(listing.Calendars) == 0 || listing.Calendars[0].Path != testCalendar {
				t.Fatalf("the owned calendar was not listed: %s", r.body)
			}
			if len(listing.Calendars) == 3 || !listing.Partial {
				t.Fatalf("a listing that may lack delegated calendars was not marked partial: %s", r.body)
			}
		})
	}
}

func TestCalendarDelegationExportsReadableCalendar(t *testing.T) {
	var metadataReads, reports, writes atomic.Int64
	h := startHarness(t, harnessOptions{wrap: delegationDAV(t, true, &metadataReads, &reports, &writes)})
	r := h.do(http.MethodGet, "/calendar/calendars/"+pathParam(proxyReader)+"/export", nil)
	h.expect(r, http.StatusOK)
	if !bytes.Contains(r.body, []byte("UID:read-proxy-event")) {
		t.Fatalf("export omitted the delegated event: %s", r.body)
	}
	h.expect(h.do(http.MethodGet, "/calendar/calendars/"+pathParam("/calendars/ungranted/calendar/")+"/export", nil), http.StatusForbidden)
	if reports.Load() != 1 || writes.Load() != 0 {
		t.Fatalf("expected one read-only report, got %d reports and %d writes", reports.Load(), writes.Load())
	}
}

func TestCalendarDelegationSupportsImportSingleReadMoveAndLinks(t *testing.T) {
	var metadataReads, reports, writes atomic.Int64
	h := startHarness(t, harnessOptions{wrap: delegationDAV(t, true, &metadataReads, &reports, &writes)})

	h.expect(h.importCalendar(proxyReader, testImportCalendar), http.StatusForbidden)
	h.expect(h.importCalendar(proxyWriter, testImportCalendar), http.StatusOK)

	h.expect(h.do(http.MethodGet, "/calendar/events/"+pathParam(proxyReader+"event.ics"), nil), http.StatusOK)
	h.expect(h.do(http.MethodGet, "/calendar/linked-event?path="+urlQueryEscape(proxyReader+"event.ics")+"&uid=read-proxy-event", nil), http.StatusOK)

	created := h.do(http.MethodPost, "/calendar/events", EventData{
		Summary: "Movable", Start: "2026-09-14T09:00:00Z", End: "2026-09-14T10:00:00Z", CalendarPath: testCalendar,
	})
	h.expect(created, http.StatusOK)
	var saved Saved
	h.decode(created, &saved)
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(saved.Path)+"/move", map[string]string{"calendarPath": proxyReader, "etag": saved.ETag}), http.StatusForbidden)
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(saved.Path)+"/move", map[string]string{"calendarPath": proxyWriter, "etag": saved.ETag}), http.StatusOK)

	// Delegated calendars are not owned, so sharing management stays forbidden.
	h.expect(h.do(http.MethodGet, "/calendar/calendars/"+pathParam(proxyWriter)+"/sharing", nil), http.StatusForbidden)
}

func delegationDAV(t *testing.T, advertised bool, metadataReads, reports, writes *atomic.Int64) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			location := r.URL.Path
			if r.Method == http.MethodOptions && location == "/ada/" {
				w.Header().Set("DAV", "1, calendar-access")
				if advertised {
					w.Header().Add("DAV", "calendar-proxy")
				}
				w.WriteHeader(http.StatusOK)
				return
			}
			if r.Method == "PROPFIND" {
				data, err := io.ReadAll(r.Body)
				if err != nil {
					t.Error(err)
					w.WriteHeader(http.StatusBadRequest)
					return
				}
				r.Body = io.NopCloser(bytes.NewReader(data))
				switch {
				case location == "/ada/" && bytes.Contains(data, []byte("calendar-proxy-read-for")):
					metadataReads.Add(1)
					delegationMultiStatus(w, delegationProperties(location,
						`<P:calendar-proxy-read-for><D:href>`+readerPrincipal+`</D:href><D:href>`+writerPrincipal+`</D:href></P:calendar-proxy-read-for>`+
							`<P:calendar-proxy-write-for><D:href>`+writerPrincipal+`</D:href></P:calendar-proxy-write-for>`))
					return
				case location == readerPrincipal:
					delegationMultiStatus(w, delegationProperties(location, `<C:calendar-home-set><D:href>`+readerHome+`</D:href></C:calendar-home-set>`))
					return
				case location == writerPrincipal:
					delegationMultiStatus(w, delegationProperties(location, `<C:calendar-home-set><D:href>`+writerHome+`</D:href></C:calendar-home-set>`))
					return
				case location == readerHome:
					delegationMultiStatus(w, fakeDelegatedCalendar(proxyReader, "Read-only schedule"), fakeDelegatedCalendar(testCalendar, "Duplicate"))
					return
				case location == writerHome:
					delegationMultiStatus(w, fakeDelegatedCalendar(proxyWriter, "Editable schedule"))
					return
				}
			}
			if r.Method == "REPORT" && (location == proxyReader || location == proxyWriter) {
				reports.Add(1)
				if location == proxyReader {
					data, err := io.ReadAll(r.Body)
					if err != nil {
						t.Error(err)
						w.WriteHeader(http.StatusBadRequest)
						return
					}
					const event = "BEGIN:VEVENT\r\nUID:read-proxy-event\r\nDTSTAMP:20260901T000000Z\r\nDTSTART:20260914T090000Z\r\nSUMMARY:Delegated event\r\nEND:VEVENT\r\n"
					const task = "BEGIN:VTODO\r\nUID:read-proxy-task\r\nDTSTAMP:20260901T000000Z\r\nSUMMARY:Delegated task\r\nEND:VTODO\r\n"
					component, file := event, "event.ics"
					if bytes.Contains(data, []byte("VTODO")) {
						component, file = task, "task.ics"
					}
					ics := "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ALPS//EN\r\n" + component + "END:VCALENDAR\r\n"
					var encoded bytes.Buffer
					_ = xml.EscapeText(&encoded, []byte(ics))
					sizeProp := ""
					if bytes.Contains(data, []byte("getcontentlength")) {
						sizeProp = `<D:getcontentlength>8192</D:getcontentlength>`
					}
					delegationMultiStatus(w, delegationProperties(proxyReader+file, `<D:getetag>"1"</D:getetag>`+sizeProp+`<C:calendar-data>`+encoded.String()+`</C:calendar-data>`))
				} else {
					delegationMultiStatus(w)
				}
				return
			}
			if r.Method == http.MethodGet && location == proxyReader+"event.ics" {
				const ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ALPS//EN\r\nBEGIN:VEVENT\r\nUID:read-proxy-event\r\nDTSTAMP:20260901T000000Z\r\nDTSTART:20260914T090000Z\r\nSUMMARY:Delegated event\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"
				w.Header().Set("Content-Type", "text/calendar; charset=utf-8")
				w.Header().Set("ETag", `"1"`)
				w.WriteHeader(http.StatusOK)
				_, _ = io.WriteString(w, ics)
				return
			}
			if r.Method == "MOVE" && strings.Contains(r.Header.Get("Destination"), proxyWriter) {
				writes.Add(1)
				w.Header().Set("ETag", `"moved"`)
				w.WriteHeader(http.StatusCreated)
				return
			}
			if r.Method == http.MethodPut && (strings.HasPrefix(location, proxyReader) || strings.HasPrefix(location, proxyWriter)) {
				writes.Add(1)
				w.Header().Set("ETag", `"created"`)
				w.WriteHeader(http.StatusCreated)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func delegationMultiStatus(w http.ResponseWriter, responses ...string) {
	w.Header().Set("Content-Type", "application/xml")
	w.WriteHeader(http.StatusMultiStatus)
	fmt.Fprint(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:P="http://calendarserver.org/ns/">`, strings.Join(responses, ""), "</D:multistatus>")
}

func delegationProperties(path, props string) string {
	return fmt.Sprintf(`<D:response><D:href>%s</D:href><D:propstat><D:prop>%s</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`, path, props)
}

func fakeDelegatedCalendar(path, name string) string {
	return delegationProperties(path, `<D:resourcetype><D:collection/><C:calendar/></D:resourcetype><D:displayname>`+name+`</D:displayname>`)
}
