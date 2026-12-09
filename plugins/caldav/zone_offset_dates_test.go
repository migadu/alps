package alpscaldav

import (
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"sync/atomic"
	"testing"
)

// getLastModifiedInGMT is a getlastmodified property as go-webdav's server
// writes it, with the zone GMT.
var getLastModifiedInGMT = regexp.MustCompile(`(getlastmodified[^>]*>[^<]*) GMT<`)

// numericZoneDates stands in front of the CalDAV server and writes its dates
// with a numeric zone offset in place of GMT, as Purelymail does:
// "Tue, 10 Feb 2026 17:43:31 +0000". It counts the properties and the header
// fields it rewrote, so that a test knows it saw one.
type numericZoneDates struct {
	properties, headers atomic.Int32
}

func (z *numericZoneDates) wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rec := httptest.NewRecorder()
		next.ServeHTTP(rec, r)
		for name, values := range rec.Header() {
			w.Header()[name] = values
		}
		if date, ok := strings.CutSuffix(rec.Header().Get("Last-Modified"), " GMT"); ok {
			w.Header().Set("Last-Modified", date+" +0000")
			z.headers.Add(1)
		}
		body := rec.Body.Bytes()
		if n := len(getLastModifiedInGMT.FindAllIndex(body, -1)); n > 0 {
			body = getLastModifiedInGMT.ReplaceAll(body, []byte("$1 +0000<"))
			z.properties.Add(int32(n))
		}
		w.Header().Del("Content-Length")
		w.WriteHeader(rec.Code)
		w.Write(body)
	})
}

// Issue #1299: a server which sends its dates with a numeric zone offset, such
// as Purelymail, gave a 500 for the contacts list. Its calendars were listed
// as failed, with none of their events.
func TestEventsFromServerWithNumericZoneDates(t *testing.T) {
	dates := &numericZoneDates{}
	h := startHarness(t, harnessOptions{wrap: dates.wrap})
	objectPath := testCalendar + "review.ics"
	h.dav.save(objectPath, eventCalendar("review", "Review"))

	if got := h.listed(objectPath); got.Summary != "Review" {
		t.Fatalf("listed %q, want Review", got.Summary)
	}
	if dates.properties.Load() == 0 {
		t.Fatal("the listing had no getlastmodified with a zone offset")
	}

	r := h.do("GET", "/calendar/events/"+pathParam(objectPath), nil)
	h.expect(r, http.StatusOK)
	var opened EventData
	h.decode(r, &opened)
	if opened.Summary != "Review" {
		t.Fatalf("opened %q, want Review", opened.Summary)
	}
	if dates.headers.Load() == 0 {
		t.Fatal("opening the event had no Last-Modified with a zone offset")
	}
}
