package alpscaldav

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/provider/maildir"
	"github.com/migadu/go-webdav/caldav"
)

const testImportCalendar = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//ALPS tests//EN
METHOD:REQUEST
BEGIN:VTIMEZONE
TZID:North/Test
BEGIN:STANDARD
DTSTART:19700101T000000
TZOFFSETFROM:+0200
TZOFFSETTO:+0200
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:series
DTSTAMP:20260901T080000Z
DTSTART;TZID=North/Test:20260914T090000
DTEND;TZID=North/Test:20260914T100000
RRULE:FREQ=DAILY;COUNT=3
SUMMARY:Whole series
ORGANIZER;SCHEDULE-FORCE-SEND=REPLY:mailto:ada@example.com
ATTENDEE;SCHEDULE-FORCE-SEND=REQUEST:mailto:guest@example.com
END:VEVENT
BEGIN:VEVENT
UID:series
DTSTAMP:20260901T080000Z
RECURRENCE-ID;TZID=North/Test:20260915T090000
DTSTART;TZID=North/Test:20260915T103000
SUMMARY:Moved instance
END:VEVENT
BEGIN:VEVENT
UID:present
DTSTAMP:20260901T080000Z
DTSTART:20260914T090000Z
SUMMARY:Do not replace
END:VEVENT
BEGIN:VEVENT
UID:refused
DTSTAMP:20260901T080000Z
DTSTART:20260914T090000Z
SUMMARY:Refused by server
END:VEVENT
BEGIN:VEVENT
DTSTAMP:20260901T080000Z
DTSTART:20260914T090000Z
SUMMARY:Missing UID
END:VEVENT
BEGIN:VEVENT
UID:bad-date
DTSTAMP:20260901T080000Z
DTSTART:invalid
SUMMARY:Invalid start
END:VEVENT
BEGIN:VEVENT
UID:ordinary
DTSTAMP:20260901T080000Z
DTSTART:20260916T090000Z
SUMMARY:Ordinary event
END:VEVENT
END:VCALENDAR
`

func TestCalendarImportKeepsSeriesAndReportsDuplicatesAndFailedItems(t *testing.T) {
	wrap := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPut {
				next.ServeHTTP(w, r)
				return
			}
			if r.Header.Get("If-None-Match") != "*" {
				t.Error("an import was not a create-only write")
			}
			data, err := io.ReadAll(r.Body)
			if err != nil {
				t.Error(err)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			if bytes.Contains(data, []byte("UID:refused")) {
				w.WriteHeader(http.StatusInsufficientStorage)
				return
			}
			r.Body = io.NopCloser(bytes.NewReader(data))
			next.ServeHTTP(w, r)
		})
	}
	h := startHarness(t, harnessOptions{wrap: wrap})
	existing := testCalendar + "external-name.ics"
	original := h.dav.save(existing, eventCalendar("present", "Original event"))

	r := h.importCalendar(testCalendar, testImportCalendar)
	h.expect(r, http.StatusOK)
	var result struct {
		Imported int
		Issues   []struct{ Title, Reason string }
	}
	h.decode(r, &result)
	if result.Imported != 2 || len(result.Issues) != 4 {
		t.Fatalf("import outcome: %s", r.body)
	}
	reasons := make(map[string]string)
	for _, issue := range result.Issues {
		reasons[issue.Title] = issue.Reason
	}
	if reasons["Do not replace"] != "duplicate" || reasons["Missing UID"] != "invalid" ||
		reasons["Invalid start"] != "invalid" || reasons["Refused by server"] != "saveFailed" {
		t.Fatalf("import issues: %+v", reasons)
	}
	if got := h.dav.get(t, existing); got.ETag != original || summaryOf(t, got) != "Original event" {
		t.Fatal("the existing resource was modified")
	}

	h.dav.mu.Lock()
	var series *ical.Calendar
	for _, object := range h.dav.objects {
		for _, event := range object.Data.Events() {
			if uid, _ := event.Props.Text(ical.PropUID); uid == "series" {
				series = object.Data
			}
		}
	}
	n := len(h.dav.objects)
	h.dav.mu.Unlock()
	if n != 3 || series == nil || len(series.Events()) != 2 {
		t.Fatalf("stored %d resources, series not kept together: %+v", n, series)
	}
	events := series.Events()
	if len(series.Children) != 3 || series.Children[0].Name != ical.CompTimezone ||
		events[0].Props.Get(ical.PropRecurrenceRule) == nil || events[1].Props.Get(ical.PropRecurrenceID) == nil {
		t.Fatal("the time zone, repeat rule, or detached instance was lost")
	}
	for _, prop := range []string{ical.PropOrganizer, ical.PropAttendee} {
		person := events[0].Props.Get(prop)
		if person == nil || person.Params.Get("SCHEDULE-AGENT") != "NONE" || person.Params.Get("SCHEDULE-FORCE-SEND") != "" {
			t.Errorf("%s can schedule from the imported copy: %+v", prop, person)
		}
	}
	if series.Props.Get(ical.PropMethod) != nil {
		t.Error("a CalDAV resource kept the file's scheduling METHOD")
	}

	r = h.importCalendar(testCalendar, testImportCalendar)
	h.expect(r, http.StatusOK)
	h.decode(r, &result)
	if result.Imported != 0 || len(result.Issues) != 6 {
		t.Fatalf("retry wrote previously imported events or lost errors: %s", r.body)
	}
}

func TestCalendarImportRejectsATruncatedFileBeforeAnyWrites(t *testing.T) {
	h := newHarness(t)
	h.expect(h.importCalendar(testCalendar, testImportCalendar+"BEGIN:VCALENDAR\nBEGIN:VEVENT\n"), http.StatusBadRequest)
	h.dav.mu.Lock()
	defer h.dav.mu.Unlock()
	if len(h.dav.objects) != 0 {
		t.Fatalf("a truncated file wrote %d events", len(h.dav.objects))
	}
}

func TestCalendarImportRequiresAWritableEventCollection(t *testing.T) {
	const readOnly = testHome + "read-only/"
	const tasks = testHome + "tasks/"
	h := newHarness(t)
	h.dav.calendars = []caldav.Calendar{
		{Path: readOnly, ReadOnly: true, SupportedComponentSet: []string{"VEVENT"}},
		{Path: tasks, SupportedComponentSet: []string{"VTODO"}},
	}
	h.expect(h.importCalendar(readOnly, testImportCalendar), http.StatusForbidden)
	h.expect(h.importCalendar(tasks, testImportCalendar), http.StatusBadRequest)
	h.expect(h.importCalendar(testHome+"missing/", testImportCalendar), http.StatusForbidden)
}

func TestCalendarImportRefreshesAPolledCollectionWithAnUnchangedTag(t *testing.T) {
	h := newHarness(t)
	h.dav.calendars = []caldav.Calendar{{Path: testCalendar, CTag: "constant"}}
	h.assertPollEvents(eventPoll)
	h.expect(h.importCalendar(testCalendar, `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//ALPS tests//EN
BEGIN:VEVENT
UID:imported-into-a-warm-calendar
DTSTAMP:20260901T080000Z
DTSTART:20260914T090000Z
SUMMARY:Imported into a warm calendar
END:VEVENT
END:VCALENDAR
`), http.StatusOK)
	h.assertPollEvents(eventPoll, "Imported into a warm calendar")
}

func TestCalendarImportStreamsProcessedObjectsBeforeAllWritesFinish(t *testing.T) {
	gate := make(chan struct{})
	unblock := sync.OnceFunc(func() { close(gate) })
	defer unblock()
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodPut {
				data, err := io.ReadAll(r.Body)
				if err != nil {
					t.Error(err)
					w.WriteHeader(http.StatusBadRequest)
					return
				}
				if bytes.Contains(data, []byte("UID:refused")) {
					w.WriteHeader(http.StatusInsufficientStorage)
					return
				}
				if bytes.Contains(data, []byte("UID:ordinary")) {
					select {
					case <-gate:
					case <-r.Context().Done():
						return
					}
				}
				r.Body = io.NopCloser(bytes.NewReader(data))
			}
			next.ServeHTTP(w, r)
		})
	}})
	h.dav.save(testCalendar+"existing.ics", eventCalendar("present", "Original event"))

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost,
		h.url+"/calendar/calendars/"+pathParam(testCalendar)+"/import", strings.NewReader(testImportCalendar))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", ical.MIMEType)
	req.Header.Set("X-Requested-With", "XMLHttpRequest")
	req.Header.Set("Origin", h.url)
	req.Header.Set("Accept", "application/x-ndjson")
	got, err := h.client.Do(req)
	if err != nil {
		t.Fatalf("waiting for progress while the last PUT is blocked: %v", err)
	}
	defer got.Body.Close()
	if got.StatusCode != http.StatusOK || !strings.HasPrefix(got.Header.Get("Content-Type"), "application/x-ndjson") {
		t.Fatalf("import response = %s, Content-Type = %q", got.Status, got.Header.Get("Content-Type"))
	}
	decoder := json.NewDecoder(got.Body)
	type counts struct{ Imported, Skipped, Failed int }
	type frame struct {
		Processed, Total int
		counts
		Result *struct {
			counts
			Issues []struct{ Title, Reason string }
		}
	}
	read := func() frame {
		var message frame
		if err := decoder.Decode(&message); err != nil {
			t.Fatalf("read import progress: %v", err)
		}
		return message
	}
	for _, want := range []frame{
		{Processed: 2, Total: 6, counts: counts{Failed: 2}},
		{Processed: 3, Total: 6, counts: counts{Imported: 1, Failed: 2}},
		{Processed: 4, Total: 6, counts: counts{Imported: 1, Skipped: 1, Failed: 2}},
		{Processed: 5, Total: 6, counts: counts{Imported: 1, Skipped: 1, Failed: 3}},
	} {
		if message := read(); message != want {
			t.Fatalf("progress before last PUT = %+v, want %+v", message, want)
		}
	}
	unblock()
	message := read()
	if message.Result == nil || message.Processed != 6 || message.Total != 6 ||
		message.Result.counts != (counts{Imported: 2, Skipped: 1, Failed: 3}) || len(message.Result.Issues) != 4 {
		t.Fatalf("final import progress = %+v, result = %+v", message, message.Result)
	}
}

// An import keeps the events of its file in memory until its last write, so
// an account runs one import at a time. While one runs, a second import for
// the same account is refused with 429 and writes nothing. Another account
// imports meanwhile, and the first account imports again once its import is
// done.
func TestCalendarImportRunsOneImportPerAccountAtATime(t *testing.T) {
	reached := make(chan struct{})
	release := make(chan struct{})
	reach := sync.OnceFunc(func() { close(reached) })
	unblock := sync.OnceFunc(func() { close(release) })
	defer unblock()
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodPut {
				data, err := io.ReadAll(r.Body)
				if err != nil {
					w.WriteHeader(http.StatusBadRequest)
					return
				}
				if bytes.Contains(data, []byte("UID:held")) {
					reach()
					select {
					case <-release:
					case <-r.Context().Done():
						return
					}
				}
				r.Body = io.NopCloser(bytes.NewReader(data))
			}
			next.ServeHTTP(w, r)
		})
	}})
	other := signInAnotherAccount(t, h, "grace@example.com")
	file := func(uid string) string {
		return "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//ALPS tests//EN\nBEGIN:VEVENT\nUID:" + uid +
			"\nDTSTAMP:20260901T080000Z\nDTSTART:20260914T090000Z\nSUMMARY:" + uid + "\nEND:VEVENT\nEND:VCALENDAR\n"
	}
	stored := func(uid string) bool {
		h.dav.mu.Lock()
		defer h.dav.mu.Unlock()
		for _, object := range h.dav.objects {
			for _, event := range object.Data.Events() {
				if got, _ := event.Props.Text(ical.PropUID); got == uid {
					return true
				}
			}
		}
		return false
	}

	first := make(chan int, 1)
	go func() {
		req, err := http.NewRequest(http.MethodPost, h.url+"/calendar/calendars/"+pathParam(testCalendar)+"/import", strings.NewReader(file("held")))
		if err != nil {
			first <- 0
			return
		}
		req.Header.Set("Content-Type", ical.MIMEType)
		req.Header.Set("X-Requested-With", "XMLHttpRequest")
		req.Header.Set("Origin", h.url)
		res, err := h.client.Do(req)
		if err != nil {
			first <- 0
			return
		}
		_, _ = io.Copy(io.Discard, res.Body)
		_ = res.Body.Close()
		first <- res.StatusCode
	}()
	select {
	case <-reached:
	case <-time.After(5 * time.Second):
		t.Fatal("the first import did not reach its write")
	}

	if r := h.importCalendar(testCalendar, file("second")); r.status != http.StatusTooManyRequests || stored("second") {
		t.Fatalf("a second import while the first runs: status %d, stored %v, want 429 and nothing stored", r.status, stored("second"))
	}
	other.expect(other.importCalendar(testCalendar, file("other")), http.StatusOK)
	if !stored("other") {
		t.Fatal("another account's import was not stored")
	}

	unblock()
	if status := <-first; status != http.StatusOK {
		t.Fatalf("the first import ended with %d", status)
	}
	h.expect(h.importCalendar(testCalendar, file("second")), http.StatusOK)
	if !stored("held") || !stored("second") {
		t.Fatal("the account's imports were not stored")
	}
}

// signInAnotherAccount adds a mail account to the harness's server, signs it
// in from a browser of its own, and returns a harness for that browser.
func signInAnotherAccount(t *testing.T, h *harness, user string) *harness {
	t.Helper()
	file, err := os.OpenFile(h.passwd, os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := file.WriteString(user + ":{PLAIN}" + testPassword + "\n"); err != nil {
		t.Fatal(err)
	}
	if err := file.Close(); err != nil {
		t.Fatal(err)
	}
	if err := maildir.NewProvider(filepath.Join(filepath.Dir(h.passwd), strings.Split(user, "@")[0]), user).CreateMailbox("INBOX"); err != nil {
		t.Fatal(err)
	}
	jar, _ := cookiejar.New(nil)
	other := *h
	other.client = &http.Client{Jar: jar}
	other.expect(other.do("POST", "/session", map[string]string{"username": user, "password": testPassword}), http.StatusOK)
	return &other
}

func (h *harness) importCalendar(path, data string) response {
	h.t.Helper()
	req, err := http.NewRequest(http.MethodPost, h.url+"/calendar/calendars/"+pathParam(path)+"/import", strings.NewReader(data))
	if err != nil {
		h.t.Fatal(err)
	}
	req.Header.Set("Content-Type", ical.MIMEType)
	req.Header.Set("X-Requested-With", "XMLHttpRequest")
	req.Header.Set("Origin", h.url)
	got, err := h.client.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer got.Body.Close()
	body, err := io.ReadAll(got.Body)
	if err != nil {
		h.t.Fatal(err)
	}
	return response{status: got.StatusCode, body: body}
}
