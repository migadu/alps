package alpscaldav

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/maildir"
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

// Each DAV account keeps its own calendar order. One account's slow order
// save holds up neither the calendar listing nor the order save of another,
// even one whose connection key once shared the first account's lock.
func TestCalendarOrderSaveDoesNotHoldUpAnotherAccount(t *testing.T) {
	const home = testHome + "home/"
	reached, release := make(chan struct{}), make(chan struct{})
	defer close(release)
	orders := map[string]string{testCalendar: "0", home: "1"}
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return stallOrderWrites(testUser, reached, release, calendarOrderDAV(t, orders, "")(next))
	}})
	h.dav.calendars = []caldav.Calendar{{Path: testCalendar, Name: "Work"}, {Path: home, Name: "Home"}}
	other := accountOnTheSameOrderLock(t, h)

	saving := goRequest(h, "PUT", "/calendar/calendars/order", map[string]any{"paths": []string{home, testCalendar}})
	select {
	case <-reached:
	case status := <-saving:
		t.Fatalf("the first account's order save ended (%d) before reaching its server", status)
	case <-time.After(5 * time.Second):
		t.Fatal("the first account's order save never reached its server")
	}

	for _, request := range []struct {
		name, method, path string
		body               any
	}{
		{"calendar listing", "GET", "/calendar/calendars", nil},
		{"order save", "PUT", "/calendar/calendars/order", map[string]any{"paths": []string{home, testCalendar}}},
	} {
		select {
		case status := <-goRequest(other, request.method, request.path, request.body):
			if status != http.StatusOK {
				t.Fatalf("the other account's %s answered %d", request.name, status)
			}
		case <-time.After(5 * time.Second):
			t.Fatalf("the other account's %s waited for the first account's order save", request.name)
		}
	}
}

// A second order save for the same account waits for the first, but only as
// long as its own request lasts.
func TestCalendarOrderSaveStopsWaitingWhenItsRequestEnds(t *testing.T) {
	const home = testHome + "home/"
	reached, release := make(chan struct{}), make(chan struct{})
	orders := map[string]string{testCalendar: "0", home: "1"}
	server := httptest.NewServer(stallOrderWrites("", reached, release, calendarOrderDAV(t, orders, "")(http.NotFoundHandler())))
	defer server.Close()
	defer close(release)
	u, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	conn := &requestConnection{url: u, client: server.Client(), cacheKey: "account"}
	ordered := []caldav.Calendar{{Path: home}, {Path: testCalendar}}
	p := &plugin{}

	first := make(chan bool, 1)
	go func() { first <- p.writeCalendarOrder(context.Background(), conn, testHome, ordered) }()
	select {
	case <-reached:
	case <-first:
		t.Fatal("the first order save ended before reaching its server")
	case <-time.After(5 * time.Second):
		t.Fatal("the first order save never reached its server")
	}

	ended, cancel := context.WithCancel(context.Background())
	cancel()
	second := make(chan bool, 1)
	go func() { second <- p.writeCalendarOrder(ended, conn, testHome, ordered) }()
	select {
	case persisted := <-second:
		if persisted {
			t.Fatal("an order save whose request had ended reported the order saved")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("an order save kept waiting for the account's lock after its request ended")
	}
}

// An account's lock is kept only while a request holds it or waits for it.
func TestCalendarOrderLocksAreDroppedWhenUnused(t *testing.T) {
	var locks accountLocks
	release, err := locks.lock(context.Background(), "account")
	if err != nil {
		t.Fatal(err)
	}
	ended, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := locks.lock(ended, "account"); err == nil {
		t.Fatal("a request whose context had ended took a lock already held")
	}
	release()
	if len(locks.locks) != 0 {
		t.Fatalf("unused locks were kept: %v", locks.locks)
	}
}

// stallOrderWrites holds the property updates of the DAV user named, of any
// user when the name is empty, until release is closed, and closes reached
// when the first one arrives. Requests reach next one at a time.
func stallOrderWrites(user string, reached, release chan struct{}, next http.Handler) http.Handler {
	var mu sync.Mutex
	var once sync.Once
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if name, _, _ := r.BasicAuth(); r.Method == "PROPPATCH" && (user == "" || name == user) {
			once.Do(func() { close(reached) })
			select {
			case <-release:
			case <-r.Context().Done():
				return
			}
		}
		mu.Lock()
		defer mu.Unlock()
		next.ServeHTTP(w, r)
	})
}

// accountOnTheSameOrderLock signs in a second mail account with a DAV login of
// its own, chosen so that its connection key falls on the harness account's
// lock under the order locks' former striping: one of 32, picked by the first
// byte of the key's SHA-256 hash.
func accountOnTheSameOrderLock(t *testing.T, h *harness) *harness {
	t.Helper()
	stripe := func(session *alps.Session) int {
		t.Helper()
		resolved, err := session.ResolveDAVConnection(provider.ServiceCalDAV, h.davURL)
		if err != nil {
			t.Fatal(err)
		}
		sum := sha256.Sum256([]byte(resolved.CacheKey))
		return int(sum[0]) % 32
	}
	want := stripe(connectionSession(t, h))

	const otherUser = "grace@example.com"
	file, err := os.OpenFile(h.passwd, os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := file.WriteString(otherUser + ":{PLAIN}" + testPassword + "\n"); err != nil {
		t.Fatal(err)
	}
	if err := file.Close(); err != nil {
		t.Fatal(err)
	}
	if err := maildir.NewProvider(filepath.Join(filepath.Dir(h.passwd), "grace"), otherUser).CreateMailbox("INBOX"); err != nil {
		t.Fatal(err)
	}
	session, err := h.srv.Sessions.Put(otherUser, testPassword)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; ; i++ {
		if i == 1000 {
			t.Fatal("found no DAV login on the harness account's lock")
		}
		saveConnection(t, session, h.davURL, "", fmt.Sprintf("grace-%d", i), "grace password")
		if stripe(session) == want {
			break
		}
	}

	jar, _ := cookiejar.New(nil)
	other := *h
	other.client = &http.Client{Jar: jar}
	other.expect(other.do("POST", "/session", map[string]string{"username": otherUser, "password": testPassword}), http.StatusOK)
	return &other
}

// goRequest sends a request on its own goroutine and gives its status, or 0
// when it could not be sent.
func goRequest(h *harness, method, path string, body any) <-chan int {
	h.t.Helper()
	var data []byte
	if body != nil {
		var err error
		if data, err = json.Marshal(body); err != nil {
			h.t.Fatal(err)
		}
	}
	status := make(chan int, 1)
	go func() {
		req, err := http.NewRequest(method, h.url+path, bytes.NewReader(data))
		if err != nil {
			status <- 0
			return
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", h.url)
		res, err := h.client.Do(req)
		if err != nil {
			status <- 0
			return
		}
		_, _ = io.Copy(io.Discard, res.Body)
		_ = res.Body.Close()
		status <- res.StatusCode
	}()
	return status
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
