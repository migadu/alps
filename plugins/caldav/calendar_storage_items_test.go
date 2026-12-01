package alpscaldav

import (
	"fmt"
	"net/http"
	"net/url"
	"reflect"
	"slices"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/go-webdav/caldav"
)

func TestCalendarStorageListsLargestAccessibleEvents(t *testing.T) {
	const shared = testHome + "shared/"
	const tasks = testHome + "tasks/"
	const outside = testHome + "private/"
	h := startHarness(t, harnessOptions{wrap: quotaDAV(t, true)})
	h.dav.calendars = []caldav.Calendar{
		{Path: testCalendar, Name: "Work"},
		{Path: shared, Name: "Shared", ReadOnly: true},
		{Path: tasks, Name: "Tasks", SupportedComponentSet: []string{ical.CompToDo}},
	}
	save := func(collection, uid, summary string, size int64) {
		h.dav.mu.Lock()
		defer h.dav.mu.Unlock()
		object := h.dav.store(collection+uid+".ics", eventCalendar(uid, summary))
		object.ContentLength = size
		h.dav.objects[object.Path] = object
	}
	save(testCalendar, "unsized", "No reported size", 0)
	save(testCalendar, "smaller", "Smaller item", 4096)
	save(shared, "large", "Shared event", 16384)
	save(outside, "private", "Unlisted event", 65536)
	for i := 1; i <= 10; i++ {
		save(testCalendar, fmt.Sprintf("other-%d", i), "Other event", int64(i))
	}
	res := h.do(http.MethodGet, "/calendar/storage/items", nil)
	h.expect(res, http.StatusOK)
	type item struct {
		Path, UID, Summary, Calendar string
		Bytes                        uint64
	}
	var got struct {
		Items   []item
		Partial bool
	}
	h.decode(res, &got)
	want := []item{
		{Path: shared + "large.ics", UID: "large", Summary: "Shared event", Calendar: "Shared", Bytes: 16384},
		{Path: testCalendar + "smaller.ics", UID: "smaller", Summary: "Smaller item", Calendar: "Work", Bytes: 4096},
	}
	for i := 10; i >= 3; i-- {
		uid := fmt.Sprintf("other-%d", i)
		want = append(want, item{Path: testCalendar + uid + ".ics", UID: uid, Summary: "Other event", Calendar: "Work", Bytes: uint64(i)})
	}
	if got.Partial || !reflect.DeepEqual(got.Items, want) {
		t.Fatalf("storage listing = %+v, want %v", got, want)
	}
	h.dav.mu.Lock()
	queries := slices.Clone(h.dav.queried)
	h.dav.mu.Unlock()
	if !slices.Equal(queries, []string{testCalendar, shared}) {
		t.Fatalf("queried %+v, want only the two accessible event collections", queries)
	}

	// The REPORT above uses chosen byte counts to check that the projected
	// event size comes from DAV rather than from the returned summary.
	// Let the fixture use the encoded body length for the actual GET.
	h.dav.mu.Lock()
	object := h.dav.objects[got.Items[0].Path]
	object.ContentLength = 0
	h.dav.objects[object.Path] = object
	h.dav.mu.Unlock()
	h.expect(h.do(http.MethodGet, linkedEventPath(got.Items[0].Path, got.Items[0].UID, ""), nil), http.StatusOK)
	listing := readQuotaListing(h)
	assertQuota(t, listing.Quota, new(uint64(1048576)), new(uint64(0)))
	assertQuota(t, listing.Calendars[0].Quota, new(uint64(4096)), new(uint64(2048)))
}

func TestCalendarStoragePreservesQuotaWhenTheServerOmitsSizes(t *testing.T) {
	h := startHarness(t, harnessOptions{wrap: quotaDAV(t, true)})
	h.dav.save(testCalendar+"unsized.ics", eventCalendar("unsized", "Unsized event"))
	res := h.do(http.MethodGet, "/calendar/storage/items", nil)
	h.expect(res, http.StatusOK)
	var got struct {
		Items   []any
		Partial bool
	}
	h.decode(res, &got)
	if got.Items == nil || len(got.Items) != 0 || got.Partial {
		t.Fatalf("storage listing = %+v, want an empty list without errors", got)
	}
	listing := readQuotaListing(h)
	assertQuota(t, listing.Quota, new(uint64(1048576)), new(uint64(0)))
}

func TestCalendarStorageFiltersToRequestedCalendar(t *testing.T) {
	const shared = testHome + "shared/"
	const tasks = testHome + "tasks/"
	const outside = testHome + "private/"
	h := startHarness(t, harnessOptions{wrap: quotaDAV(t, true)})
	h.dav.calendars = []caldav.Calendar{
		{Path: testCalendar, Name: "Work"},
		{Path: shared, Name: "Shared", ReadOnly: true},
		{Path: tasks, Name: "Tasks", SupportedComponentSet: []string{ical.CompToDo}},
	}
	save := func(collection, uid, summary string, size int64) {
		h.dav.mu.Lock()
		defer h.dav.mu.Unlock()
		object := h.dav.store(collection+uid+".ics", eventCalendar(uid, summary))
		object.ContentLength = size
		h.dav.objects[object.Path] = object
	}
	save(testCalendar, "large-work", "Large work event", 4096)
	save(testCalendar, "small-work", "Small work event", 512)
	save(shared, "shared-huge", "Shared event", 16384)
	save(outside, "private", "Unlisted event", 65536)

	type item struct {
		Path, UID, Summary, Calendar string
		Bytes                        uint64
	}
	type result struct {
		Items   []item
		Partial bool
	}

	res := h.do(http.MethodGet, "/calendar/storage/items?calendar="+url.QueryEscape(testCalendar), nil)
	h.expect(res, http.StatusOK)
	var work result
	h.decode(res, &work)
	wantWork := []item{
		{Path: testCalendar + "large-work.ics", UID: "large-work", Summary: "Large work event", Calendar: "Work", Bytes: 4096},
		{Path: testCalendar + "small-work.ics", UID: "small-work", Summary: "Small work event", Calendar: "Work", Bytes: 512},
	}
	if work.Partial || !reflect.DeepEqual(work.Items, wantWork) {
		t.Fatalf("work storage listing = %+v, want %+v", work, wantWork)
	}
	h.dav.mu.Lock()
	queries := slices.Clone(h.dav.queried)
	h.dav.queried = nil
	h.dav.mu.Unlock()
	if !slices.Equal(queries, []string{testCalendar}) {
		t.Fatalf("queried %+v, want only %s", queries, testCalendar)
	}

	res = h.do(http.MethodGet, "/calendar/storage/items?calendar="+url.QueryEscape(shared), nil)
	h.expect(res, http.StatusOK)
	var sharedGot result
	h.decode(res, &sharedGot)
	wantShared := []item{
		{Path: shared + "shared-huge.ics", UID: "shared-huge", Summary: "Shared event", Calendar: "Shared", Bytes: 16384},
	}
	if sharedGot.Partial || !reflect.DeepEqual(sharedGot.Items, wantShared) {
		t.Fatalf("shared storage listing = %+v, want %+v", sharedGot, wantShared)
	}
	h.dav.mu.Lock()
	queries = slices.Clone(h.dav.queried)
	h.dav.queried = nil
	h.dav.mu.Unlock()
	if !slices.Equal(queries, []string{shared}) {
		t.Fatalf("queried %+v, want only %s", queries, shared)
	}

	res = h.do(http.MethodGet, "/calendar/storage/items?calendar="+url.QueryEscape(tasks), nil)
	h.expect(res, http.StatusOK)
	var tasksGot result
	h.decode(res, &tasksGot)
	if tasksGot.Partial || len(tasksGot.Items) != 0 {
		t.Fatalf("tasks storage listing = %+v, want empty", tasksGot)
	}
	h.dav.mu.Lock()
	queries = slices.Clone(h.dav.queried)
	h.dav.mu.Unlock()
	if len(queries) != 0 {
		t.Fatalf("queried %+v for task-only calendar, want none", queries)
	}

	h.expect(h.do(http.MethodGet, "/calendar/storage/items?calendar="+url.QueryEscape(outside), nil), http.StatusForbidden)
}

func TestCalendarStorageSupportsDelegatedCalendar(t *testing.T) {
	var metadataReads, reports, writes atomic.Int64
	h := startHarness(t, harnessOptions{wrap: delegationDAV(t, true, &metadataReads, &reports, &writes)})

	res := h.do(http.MethodGet, "/calendar/storage/items?calendar="+url.QueryEscape(proxyReader), nil)
	h.expect(res, http.StatusOK)
	var got struct {
		Items []struct {
			Path, UID, Summary, Calendar string
			Bytes                        uint64
		}
		Partial bool
	}
	h.decode(res, &got)
	if got.Partial || len(got.Items) != 1 || got.Items[0].Path != proxyReader+"event.ics" || got.Items[0].Bytes != 8192 {
		t.Fatalf("delegated storage listing = %+v, want delegated event (8192 B)", got)
	}
	if reports.Load() != 1 {
		t.Fatalf("delegated reports = %d, want 1", reports.Load())
	}
}

func TestCalendarStorageWithoutACalendarScansOnlyTheUsersOwn(t *testing.T) {
	var metadataReads, reports, writes atomic.Int64
	h := startHarness(t, harnessOptions{wrap: delegationDAV(t, true, &metadataReads, &reports, &writes)})

	res := h.do(http.MethodGet, "/calendar/storage/items", nil)
	h.expect(res, http.StatusOK)
	var got struct {
		Items []struct{ Path string }
	}
	h.decode(res, &got)
	for _, item := range got.Items {
		if strings.HasPrefix(item.Path, readerHome) || strings.HasPrefix(item.Path, writerHome) {
			t.Errorf("the listing of the user's own calendars includes delegated %s", item.Path)
		}
	}
	// Delegated calendars are scanned one at a time, when the request names one.
	if n := metadataReads.Load(); n != 0 {
		t.Errorf("delegations looked up %d times, want none", n)
	}
	if n := reports.Load(); n != 0 {
		t.Errorf("delegated calendars scanned %d times, want none", n)
	}
}
