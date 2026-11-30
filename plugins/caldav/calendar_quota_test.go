package alpscaldav

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"testing"

	"github.com/migadu/go-webdav/caldav"
)

func TestCalendarQuotaUsesByteCountsFromTheirOwnDAVScopes(t *testing.T) {
	const personal = testHome + "personal/"
	const unknown = testHome + "unknown/"
	h := startHarness(t, harnessOptions{wrap: quotaDAV(t, true)})
	h.dav.calendars = []caldav.Calendar{
		{Path: testCalendar, Name: "Work"},
		{Path: personal, Name: "Personal"},
		{Path: unknown, Name: "Unknown"},
	}
	listing := readQuotaListing(h)
	assertQuota(t, listing.Quota, new(uint64(1048576)), new(uint64(0)))
	for _, calendar := range listing.Calendars {
		switch calendar.Path {
		case testCalendar:
			assertQuota(t, calendar.Quota, new(uint64(4096)), new(uint64(2048)))
		case personal:
			assertQuota(t, calendar.Quota, nil, new(uint64(512)))
		case unknown:
			if calendar.Quota != nil {
				t.Fatalf("a missing quota became %+v", calendar.Quota)
			}
		}
	}
}

func TestCalendarQuotaDoesNotBorrowACollectionValueForTheHome(t *testing.T) {
	h := startHarness(t, harnessOptions{wrap: quotaDAV(t, false)})
	listing := readQuotaListing(h)
	if listing.Quota != nil {
		t.Fatalf("home got a quota from one of its calendars: %+v", listing.Quota)
	}
	assertQuota(t, listing.Calendars[0].Quota, new(uint64(4096)), new(uint64(2048)))
}

func TestCalendarQuotaIsAvailableWithAnEmptyHome(t *testing.T) {
	h := startHarness(t, harnessOptions{wrap: quotaDAV(t, true)})
	h.dav.calendars = []caldav.Calendar{}
	listing := readQuotaListing(h)
	if len(listing.Calendars) != 0 {
		t.Fatalf("listed calendars in the empty home: %+v", listing.Calendars)
	}
	assertQuota(t, listing.Quota, new(uint64(1048576)), new(uint64(0)))
}

type testCalendarQuota struct {
	UsedBytes      *uint64 `json:"usedBytes"`
	AvailableBytes *uint64 `json:"availableBytes"`
}

type testQuotaListing struct {
	Quota     *testCalendarQuota
	Calendars []struct {
		Path  string
		Quota *testCalendarQuota
	}
}

func readQuotaListing(h *harness) testQuotaListing {
	r := h.do("GET", "/calendar/calendars", nil)
	h.expect(r, http.StatusOK)
	var listing testQuotaListing
	h.decode(r, &listing)
	return listing
}

func assertQuota(t *testing.T, got *testCalendarQuota, used, available *uint64) {
	t.Helper()
	same := func(a, b *uint64) bool { return a == nil && b == nil || a != nil && b != nil && *a == *b }
	if got == nil || !same(got.UsedBytes, used) || !same(got.AvailableBytes, available) {
		format := func(value *uint64) string {
			if value == nil {
				return "unknown"
			}
			return fmt.Sprint(*value)
		}
		if got == nil {
			t.Fatalf("missing quota, want %s used and %s available", format(used), format(available))
		}
		t.Fatalf("quota %s used and %s available, want %s used and %s available",
			format(got.UsedBytes), format(got.AvailableBytes), format(used), format(available))
	}
}

func quotaDAV(t *testing.T, reportHome bool) func(http.Handler) http.Handler {
	t.Helper()
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != "PROPFIND" {
				next.ServeHTTP(w, r)
				return
			}
			data, err := io.ReadAll(r.Body)
			if err != nil {
				t.Error(err)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			if !bytes.Contains(data, []byte("quota-available-bytes")) ||
				!bytes.Contains(data, []byte("quota-used-bytes")) {
				r.Body = io.NopCloser(bytes.NewReader(data))
				next.ServeHTTP(w, r)
				return
			}
			if r.URL.Path != testHome || r.Header.Get("Depth") != "1" {
				t.Errorf("unexpected quota request: %s, Depth %s", r.URL.Path, r.Header.Get("Depth"))
			}
			w.Header().Set("Content-Type", "application/xml")
			w.WriteHeader(http.StatusMultiStatus)
			fmt.Fprint(w, `<D:multistatus xmlns:D="DAV:">`)
			if reportHome {
				fmt.Fprintf(w, `<D:response><D:href>%s</D:href><D:propstat><D:prop><D:quota-used-bytes>1048576</D:quota-used-bytes><D:quota-available-bytes>0</D:quota-available-bytes></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`, testHome)
			}
			fmt.Fprintf(w, `<D:response><D:href>%s</D:href><D:propstat><D:prop><D:quota-used-bytes>4096</D:quota-used-bytes></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat><D:propstat><D:prop><D:quota-available-bytes>2048</D:quota-available-bytes></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`, testCalendar)
			fmt.Fprintf(w, `<D:response><D:href>%spersonal/</D:href><D:propstat><D:prop><D:quota-used-bytes>-1</D:quota-used-bytes><D:quota-available-bytes>512</D:quota-available-bytes></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`, testHome)
			fmt.Fprintf(w, `<D:response><D:href>%sunknown/</D:href><D:propstat><D:prop><D:quota-used-bytes>12345</D:quota-used-bytes><D:quota-available-bytes>0</D:quota-available-bytes></D:prop><D:status>HTTP/1.1 403 Forbidden</D:status></D:propstat></D:response>`, testHome)
			fmt.Fprint(w, "</D:multistatus>")
		})
	}
}
