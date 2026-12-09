package alpscarddav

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

// numericZoneDates stands in front of the CardDAV server and writes its dates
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
// as Purelymail, gave a 500 for the contacts list.
func TestContactsFromServerWithNumericZoneDates(t *testing.T) {
	dates := &numericZoneDates{}
	h := newHarnessWrapping(t, dates.wrap)
	objectPath := testBook + "grace.vcf"
	h.dav.save(objectPath, grace("+1 555 0100"))

	r := h.do("GET", "/contacts", nil)
	h.expect(r, http.StatusOK)
	var list struct{ Contacts []ContactData }
	h.decode(r, &list)
	if len(list.Contacts) != 1 || list.Contacts[0].Name != "Grace Hopper" {
		t.Fatalf("listing: %s", r.body)
	}
	if dates.properties.Load() == 0 {
		t.Fatal("the listing had no getlastmodified with a zone offset")
	}

	if got := h.opened(objectPath); got.Name != "Grace Hopper" {
		t.Fatalf("opened %q, want Grace Hopper", got.Name)
	}
	if dates.headers.Load() == 0 {
		t.Fatal("opening the card had no Last-Modified with a zone offset")
	}
}
