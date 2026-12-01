package alpscaldav

import (
	"fmt"
	"io"
	"maps"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

// The inbox is a projection of pending mail and the authenticated user's
// scheduling inbox. Opening the list must not act on either source.
func TestInvitationInboxListsOnlyCurrentPendingMail(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	h.deliver("grace@example.org", "review-old", request)
	latest := strings.NewReplacer("SEQUENCE:0", "SEQUENCE:2", "Compiler review", "Latest review").Replace(request)
	latestUID := h.deliver("grace@example.org", "review-latest", latest)
	stale := strings.NewReplacer("SEQUENCE:0", "SEQUENCE:1", "DTSTAMP:20260914T101500Z", "DTSTAMP:20260915T101500Z").Replace(request)
	h.deliver("grace@example.org", "review-stale", stale)
	unrelated := strings.ReplaceAll(request, "review@example.org", "other@example.org")
	h.deliver("grace@example.org", "cancelled-request", unrelated)
	h.deliver("grace@example.org", "cancelled-update", withMethod(strings.Replace(unrelated, "SEQUENCE:0", "SEQUENCE:1", 1), "CANCEL"))

	page := readInvitationInbox(t, h)
	if len(page.Items) != 1 || page.Items[0].MessageUID != latestUID || page.Items[0].Summary != "Latest review" || page.Items[0].Method != "request" || !page.Items[0].CanRespond {
		t.Fatalf("expected only the latest request for review: %+v", page.Items)
	}
	if len(h.copies()) != 0 || len(mails.messages()) != 0 {
		t.Fatal("opening the invitation list acted on an item")
	}

	h.expect(h.do("POST", "/calendar/invitation/respond", invitationRequest{Mailbox: "INBOX", UID: latestUID, Status: "accepted"}), http.StatusOK)
	if page = readInvitationInbox(t, h); len(page.Items) != 0 || len(mails.messages()) != 1 {
		t.Fatalf("answering leaves no pending item and sends one reply: %+v, %d replies", page.Items, len(mails.messages()))
	}
}

func TestInvitationInboxKeepsPendingRepliesForDifferentGuests(t *testing.T) {
	h := newHarness(t)
	const ownedUID = "organized-here@example.org"
	owned, err := ical.NewDecoder(strings.NewReader(request)).Decode()
	if err != nil {
		t.Fatal(err)
	}
	item := itip.Master(owned)
	item.Props.SetText(ical.PropUID, ownedUID)
	item.Props.Get(ical.PropOrganizer).Value = "mailto:" + testUser
	item.Props.Del(ical.PropAttendee)
	for _, email := range []string{"grace@example.org", "alan@example.org"} {
		party := ical.NewProp(ical.PropAttendee)
		party.Value = "mailto:" + email
		item.Props.Add(party)
	}
	h.dav.save(testCalendar+"organized.ics", itip.Stored(owned))
	for _, email := range []string{"grace@example.org", "alan@example.org"} {
		reply := strings.NewReplacer(
			"METHOD:REQUEST", "METHOD:REPLY",
			"UID:review@example.org", "UID:"+ownedUID,
			"ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER:mailto:"+testUser,
			"ATTENDEE;CN=Grace Hopper;PARTSTAT=ACCEPTED;RSVP=TRUE:mailto:grace@example.org\n", "",
			"ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com", "ATTENDEE;PARTSTAT=ACCEPTED:mailto:"+email,
		).Replace(request)
		h.deliver(email, "reply-"+email, reply)
	}
	cancelled, err := ical.NewDecoder(strings.NewReader(request)).Decode()
	if err != nil {
		t.Fatal(err)
	}
	h.dav.save(testCalendar+"cancelled.ics", itip.Stored(cancelled))
	h.deliver("grace@example.org", "pending-cancel", withMethod(strings.Replace(request, "SEQUENCE:0", "SEQUENCE:1", 1), "CANCEL"))

	var replies, cancels int
	for _, row := range readInvitationInbox(t, h).Items {
		if row.CanRespond {
			t.Fatalf("a %s must not count as a pending RSVP", row.Method)
		}
		switch row.Method {
		case "reply":
			replies++
		case "cancel":
			cancels++
		}
	}
	if replies != 2 || cancels != 1 || len(h.dav.ifMatch) != 0 {
		t.Fatalf("listed %d replies and %d cancellations after %d calendar writes", replies, cancels, len(h.dav.ifMatch))
	}
}

func TestInvitationInboxCombinesDAVAndMailWithoutDuplicateActions(t *testing.T) {
	const inboxPath = "/ada/scheduling/inbox/"
	const storedPath = testCalendar + "review.ics"
	server := &davFront{autoSchedule: true, addresses: []string{testUser}}
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: func(next http.Handler) http.Handler {
		next = server.wrap(next)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "PROPFIND" && r.URL.Path == "/ada/" {
				data, _ := io.ReadAll(r.Body)
				if strings.Contains(string(data), "schedule-inbox-URL") {
					w.Header().Set("Content-Type", "application/xml")
					w.WriteHeader(http.StatusMultiStatus)
					fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:response><D:href>/ada/</D:href><D:propstat><D:prop><C:schedule-inbox-URL><D:href>%s</D:href></C:schedule-inbox-URL></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, inboxPath)
					return
				}
				r.Body = io.NopCloser(strings.NewReader(string(data)))
			}
			if r.Method == "REPORT" && r.URL.Path == inboxPath {
				w.Header().Set("Content-Type", "application/xml")
				w.WriteHeader(http.StatusMultiStatus)
				fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:response><D:href>%sreview-request.ics</D:href><D:propstat><D:prop><C:calendar-data>%s</C:calendar-data></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, inboxPath, xmlEscape(request))
				return
			}
			next.ServeHTTP(w, r)
		})
	}})
	review, err := ical.NewDecoder(strings.NewReader(request)).Decode()
	if err != nil {
		t.Fatal(err)
	}
	storedVersion := h.dav.save(storedPath, itip.Stored(review))
	h.deliver("grace@example.org", "review-email-copy", request)
	otherUID := h.deliver("grace@example.org", "mail-only", strings.ReplaceAll(request, "review@example.org", "other@example.org"))

	page := readInvitationInbox(t, h)
	if len(page.Items) != 2 {
		t.Fatalf("wanted one DAV copy and one email item, got %+v", page.Items)
	}
	var davItem, mailItem invitationInboxTestItem
	for _, item := range page.Items {
		if item.Source == "server" {
			davItem = item
		} else {
			mailItem = item
		}
	}
	if davItem.Copy == nil || davItem.Copy.Path != storedPath || davItem.MessageUID != "" || !davItem.CanRespond || mailItem.MessageUID != otherUID || !mailItem.CanRespond {
		t.Fatalf("DAV item %+v, mail item %+v", davItem, mailItem)
	}
	if h.dav.get(t, storedPath).ETag != storedVersion || len(mails.messages()) != 0 {
		t.Fatal("listing wrote to an already processed server event")
	}

	h.expect(h.do("POST", "/calendar/events/"+pathParam(storedPath)+"/respond", map[string]string{"status": "accepted", "etag": davItem.Copy.ETag}), http.StatusOK)
	page = readInvitationInbox(t, h)
	if len(page.Items) != 1 || page.Items[0].MessageUID != otherUID || len(mails.messages()) != 0 {
		t.Fatalf("DAV RSVP did not settle just the one row without email: %+v", page.Items)
	}
}

// Every Calendar page reads the inbox, which looks for each invitation's copy
// in the calendars. What that costs the CalDAV server follows the calendars,
// not the invitations: forty pending requests take no more DAV requests to
// list than twenty, with a server that matches text and with one that cannot,
// and the copies are still found wherever they are.
func TestInvitationInboxRequestsDoNotGrowWithInvitations(t *testing.T) {
	for _, matchesText := range []bool{true, false} {
		t.Run(fmt.Sprintf("matchesText=%v", matchesText), func(t *testing.T) {
			var requests atomic.Int64
			h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					requests.Add(1)
					if !matchesText && r.Method == "REPORT" {
						data, _ := io.ReadAll(r.Body)
						if strings.Contains(string(data), "text-match") {
							http.Error(w, "text-match is not supported", http.StatusNotImplemented)
							return
						}
						r.Body = io.NopCloser(strings.NewReader(string(data)))
					}
					next.ServeHTTP(w, r)
				})
			}})
			for i := range 5 {
				h.dav.calendars = append(h.dav.calendars, caldav.Calendar{Path: fmt.Sprintf("%scal%d/", testHome, i), Name: fmt.Sprint(i), SupportedComponentSet: []string{"VEVENT"}})
			}
			invite := func(i int) string {
				return strings.NewReplacer("UID:review@example.org", fmt.Sprintf("UID:review-%d@example.org", i), "Compiler review", fmt.Sprintf("Review %d", i)).Replace(request)
			}
			store := func(p, ics string) {
				cal, err := ical.NewDecoder(strings.NewReader(ics)).Decode()
				if err != nil {
					t.Fatal(err)
				}
				h.dav.save(p, itip.Stored(cal))
			}
			// Request 3 is answered in the fourth calendar; request 13 is
			// filed in the last one and still waits for an answer.
			store(testHome+"cal3/answered.ics", strings.Replace(invite(3), "PARTSTAT=NEEDS-ACTION", "PARTSTAT=ACCEPTED", 1))
			store(testHome+"cal4/pending.ics", invite(13))

			readInvitationInbox(t, h) // what the plugin learns about the server once
			read := func(from, to int) int64 {
				t.Helper()
				for i := from; i < to; i++ {
					h.deliver("grace@example.org", fmt.Sprintf("review-%d", i), invite(i))
				}
				before := requests.Load()
				page := readInvitationInbox(t, h)
				cost := requests.Load() - before
				if len(page.Items) != to-1 {
					t.Fatalf("listed %d of %d requests, want all but the answered one", len(page.Items), to)
				}
				for _, row := range page.Items {
					if row.Summary == "Review 3" || !row.CanRespond {
						t.Fatalf("row %+v", row)
					}
				}
				return cost
			}
			read(0, 4)
			twenty := read(4, 20)
			forty := read(20, 40)
			if forty > twenty {
				t.Fatalf("listing 40 invitations took %d DAV requests, 20 took %d", forty, twenty)
			}
		})
	}
}

// A request or a cancellation for an event that has ended is not listed,
// and no calendar is asked for its copy.
func TestInvitationInboxLooksForNoCopyOfWhatHasEnded(t *testing.T) {
	var requests atomic.Int64
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			requests.Add(1)
			next.ServeHTTP(w, r)
		})
	}})
	read := func() int64 {
		t.Helper()
		before := requests.Load()
		if page := readInvitationInbox(t, h); len(page.Items) != 0 {
			t.Fatalf("listed %+v", page.Items)
		}
		return requests.Load() - before
	}
	read()
	empty := read()
	past := strings.NewReplacer("20260916T08", "20260910T08", "20260916T09", "20260910T09").Replace(request)
	h.deliver("grace@example.org", "past-request", strings.ReplaceAll(past, "review@example.org", "past@example.org"))
	h.deliver("grace@example.org", "past-cancel", withMethod(strings.ReplaceAll(past, "review@example.org", "gone@example.org"), "CANCEL"))
	if cost := read(); cost != empty {
		t.Fatalf("listing what has ended took %d DAV requests, an empty inbox %d", cost, empty)
	}
}

// limitListings stands in front of a server that limits how many objects a
// query may return (RFC 4791 §7.8): a calendar-query that matches no text,
// such as a listing of a calendar's UIDs, is refused outright, or answered
// with nothing but a 507 that says the results were cut short.
func limitListings(truncate bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "REPORT" {
				data, _ := io.ReadAll(r.Body)
				if strings.Contains(string(data), "calendar-query") && !strings.Contains(string(data), "text-match") {
					w.Header().Set("Content-Type", "application/xml; charset=utf-8")
					if truncate {
						w.WriteHeader(http.StatusMultiStatus)
						fmt.Fprintf(w, `<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:"><D:response><D:href>%s</D:href><D:status>HTTP/1.1 507 Insufficient Storage</D:status><D:error><D:number-of-matches-within-limits/></D:error></D:response></D:multistatus>`, r.URL.Path)
					} else {
						w.WriteHeader(http.StatusForbidden)
						io.WriteString(w, `<?xml version="1.0" encoding="utf-8"?><D:error xmlns:D="DAV:"><D:number-of-matches-within-limits/></D:error>`)
					}
					return
				}
				r.Body = io.NopCloser(strings.NewReader(string(data)))
			}
			next.ServeHTTP(w, r)
		})
	}
}

// A server that limits its listings still has each invitation's copy found:
// every invitation is listed, with the state its copy gives it.
func TestInvitationInboxListsEveryInvitationWhenTheServerLimitsListings(t *testing.T) {
	for _, truncate := range []bool{false, true} {
		t.Run(fmt.Sprintf("truncate=%v", truncate), func(t *testing.T) {
			h := startHarness(t, harnessOptions{wrap: limitListings(truncate)})
			for i := range 2 {
				h.dav.calendars = append(h.dav.calendars, caldav.Calendar{Path: fmt.Sprintf("%scal%d/", testHome, i), Name: fmt.Sprint(i), SupportedComponentSet: []string{"VEVENT"}})
			}
			invite := func(i int) string {
				return strings.NewReplacer("UID:review@example.org", fmt.Sprintf("UID:review-%d@example.org", i), "Compiler review", fmt.Sprintf("Review %d", i)).Replace(request)
			}
			store := func(p, ics string) {
				cal, err := ical.NewDecoder(strings.NewReader(ics)).Decode()
				if err != nil {
					t.Fatal(err)
				}
				h.dav.save(p, itip.Stored(cal))
			}
			// Request 1 is answered in the second calendar, request 4 waits
			// there for an answer, and meeting 6, filed in the first one, is
			// cancelled.
			store(testHome+"cal1/answered.ics", strings.Replace(invite(1), "PARTSTAT=NEEDS-ACTION", "PARTSTAT=ACCEPTED", 1))
			store(testHome+"cal1/pending.ics", invite(4))
			store(testHome+"cal0/cancelled.ics", invite(6))
			for i := range 6 {
				h.deliver("grace@example.org", fmt.Sprintf("review-%d", i), invite(i))
			}
			h.deliver("grace@example.org", "cancel-6", withMethod(strings.Replace(invite(6), "SEQUENCE:0", "SEQUENCE:1", 1), "CANCEL"))

			got := map[string]string{}
			for _, row := range readInvitationInbox(t, h).Items {
				got[row.Summary] = fmt.Sprintf("%s canRespond=%v", row.Method, row.CanRespond)
			}
			want := map[string]string{
				"Review 0": "request canRespond=true",
				"Review 2": "request canRespond=true",
				"Review 3": "request canRespond=true",
				"Review 4": "request canRespond=true",
				"Review 5": "request canRespond=true",
				"Review 6": "cancel canRespond=false",
			}
			if !maps.Equal(got, want) {
				t.Fatalf("listed %v, want %v", got, want)
			}
		})
	}
}

// A limited read can show confirmed pending invitations and report that
// others could not be checked. Exhausting the budget is no evidence that
// an invitation has never been answered.
func TestInvitationInboxBoundsQueriesWhenTheServerLimitsListings(t *testing.T) {
	var requests atomic.Int64
	limit := limitListings(false)
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		next = limit(next)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			requests.Add(1)
			next.ServeHTTP(w, r)
		})
	}})
	for i := range 5 {
		h.dav.calendars = append(h.dav.calendars, caldav.Calendar{Path: fmt.Sprintf("%scal%d/", testHome, i), Name: fmt.Sprint(i), SupportedComponentSet: []string{"VEVENT"}})
	}
	readInvitationInbox(t, h)
	for i := range 40 {
		h.deliver("grace@example.org", fmt.Sprintf("review-%d", i), strings.ReplaceAll(request, "review@example.org", fmt.Sprintf("review-%d@example.org", i)))
	}
	answered := strings.NewReplacer(
		"UID:review@example.org", "UID:review-0@example.org",
		"PARTSTAT=NEEDS-ACTION", "PARTSTAT=ACCEPTED",
	).Replace(request)
	cal, err := ical.NewDecoder(strings.NewReader(answered)).Decode()
	if err != nil {
		t.Fatal(err)
	}
	h.dav.save(testHome+"cal4/answered.ics", itip.Stored(cal))
	before := requests.Load()
	page := readInvitationInbox(t, h)
	if cost := requests.Load() - before; cost > uidQueryBudget+3*int64(len(h.dav.calendars)) {
		t.Fatalf("listing 40 invitations took %d DAV requests", cost)
	}
	if !page.CalendarError || len(page.Items) == 0 || len(page.Items) >= 39 {
		t.Fatalf("expected a partial listing of confirmed requests, got %d rows, calendarError=%v", len(page.Items), page.CalendarError)
	}
	for _, row := range page.Items {
		if row.Method != "request" || !row.CanRespond {
			t.Fatalf("row %+v", row)
		}
	}
}

type invitationInboxTestItem struct {
	Summary    string
	Method     string
	Source     string
	MessageUID string
	Copy       *CopyRef
	CanRespond bool
}

func readInvitationInbox(t *testing.T, h *harness) (page struct {
	Items         []invitationInboxTestItem
	CalendarError bool
}) {
	t.Helper()
	r := h.do("GET", "/calendar/invitation-inbox", nil)
	h.expect(r, http.StatusOK)
	h.decode(r, &page)
	return page
}
