package alpscaldav

import (
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"testing"

	"github.com/migadu/go-webdav/caldav"
)

func TestCalendarSharingListsGrantsChangesAndRevokesNamedAccess(t *testing.T) {
	dav := &sharingDAV{t: t, advertised: true, canShare: true, sharees: map[string]string{"mailto:existing@example.com": "read"}}
	h := startHarness(t, harnessOptions{wrap: dav.wrap})
	route := "/calendar/calendars/" + pathParam(testCalendar) + "/sharing"

	existing := map[string]string{"mailto:existing@example.com": "read"}
	assertCalendarShares(t, h, h.do("GET", route, nil), existing)
	assertCalendarShares(t, h, h.do("PUT", route, map[string]string{"email": "new+calendar@example.com", "access": "read-write"}), map[string]string{
		"mailto:existing@example.com":     "read",
		"mailto:new+calendar@example.com": "read-write",
	})
	assertCalendarShares(t, h, h.do("PUT", route, map[string]string{"href": "mailto:existing@example.com", "access": "read-write"}), map[string]string{
		"mailto:existing@example.com":     "read-write",
		"mailto:new+calendar@example.com": "read-write",
	})
	assertCalendarShares(t, h, h.do("PUT", route, map[string]string{"href": "mailto:new+calendar@example.com", "access": "no-access"}), map[string]string{
		"mailto:existing@example.com": "read-write",
	})
	h.expect(h.do("PUT", route, map[string]string{"href": "mailto:absent@example.com", "access": "no-access"}), http.StatusNotFound)
	h.expect(h.do("PUT", route, map[string]string{"email": "refused@example.com", "access": "read"}), http.StatusForbidden)
	assertCalendarShares(t, h, h.do("GET", route, nil), map[string]string{"mailto:existing@example.com": "read-write"})
	if dav.postCount() != 4 {
		t.Fatalf("sent %d mutations, want four confirmed or refused changes", dav.postCount())
	}
}

// A server that offers only CalendarServer sharing, as Apple Calendar uses
// it, lists the sharees in CS:invite and takes a CS:share document.
func TestCalendarSharingSpeaksCalendarServerSharing(t *testing.T) {
	dav := &sharingDAV{t: t, calendarServer: true, canShare: true, sharees: map[string]string{"mailto:existing@example.com": "read"}}
	h := startHarness(t, harnessOptions{wrap: dav.wrap})
	route := "/calendar/calendars/" + pathParam(testCalendar) + "/sharing"

	assertCalendarShares(t, h, h.do("GET", route, nil), map[string]string{"mailto:existing@example.com": "read"})
	assertCalendarShares(t, h, h.do("PUT", route, map[string]string{"email": "new+calendar@example.com", "access": "read-write"}), map[string]string{
		"mailto:existing@example.com":     "read",
		"mailto:new+calendar@example.com": "read-write",
	})
	assertCalendarShares(t, h, h.do("PUT", route, map[string]string{"href": "mailto:existing@example.com", "access": "read-write"}), map[string]string{
		"mailto:existing@example.com":     "read-write",
		"mailto:new+calendar@example.com": "read-write",
	})
	assertCalendarShares(t, h, h.do("PUT", route, map[string]string{"href": "mailto:new+calendar@example.com", "access": "no-access"}), map[string]string{
		"mailto:existing@example.com": "read-write",
	})
	h.expect(h.do("PUT", route, map[string]string{"email": "refused@example.com", "access": "read"}), http.StatusForbidden)
	if dav.postCount() != 4 {
		t.Fatalf("sent %d mutations, want four confirmed or refused changes", dav.postCount())
	}
}

// A calendar shared with the account carries no DAV:share privilege on a
// CalendarServer-sharing server, so it is not offered for sharing.
func TestCalendarServerSharingIsNotOfferedOnAReceivedShare(t *testing.T) {
	dav := &sharingDAV{t: t, calendarServer: true, sharees: map[string]string{}}
	h := startHarness(t, harnessOptions{wrap: dav.wrap})
	route := "/calendar/calendars/" + pathParam(testCalendar) + "/sharing"
	r := h.do("GET", route, nil)
	h.expect(r, http.StatusOK)
	var state struct{ Available bool }
	h.decode(r, &state)
	if state.Available {
		t.Fatalf("a received share was offered for sharing: %s", r.body)
	}
	h.expect(h.do("PUT", route, map[string]string{"email": "new@example.com", "access": "read"}), http.StatusForbidden)
	if dav.postCount() != 0 {
		t.Fatal("an unavailable share was sent to the server")
	}
}

func TestCalendarSharingRequiresTheProfileAndSharePrivilege(t *testing.T) {
	for _, test := range []struct {
		name                string
		advertised, allowed bool
		access              string
		readOnly            bool
	}{
		{name: "ordinary CalDAV", allowed: true},
		{name: "no sharing privilege", advertised: true},
		{name: "received share", advertised: true, allowed: true, access: "read-write"},
		{name: "read-only calendar", advertised: true, allowed: true, readOnly: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			dav := &sharingDAV{t: t, advertised: test.advertised, canShare: test.allowed, access: test.access}
			h := startHarness(t, harnessOptions{wrap: dav.wrap})
			if test.readOnly {
				h.dav.calendars = []caldav.Calendar{{Path: testCalendar, ReadOnly: true, SupportedComponentSet: []string{"VEVENT"}}}
			}
			route := "/calendar/calendars/" + pathParam(testCalendar) + "/sharing"
			r := h.do("GET", route, nil)
			h.expect(r, http.StatusOK)
			var state struct{ Available bool }
			h.decode(r, &state)
			if state.Available {
				t.Fatalf("unsupported sharing was offered: %s", r.body)
			}
			h.expect(h.do("PUT", route, map[string]string{"email": "new@example.com", "access": "read"}), http.StatusForbidden)
			if dav.postCount() != 0 {
				t.Fatal("an unavailable share was sent to the server")
			}
		})
	}
}

// A CalDAV server that turns the account's DAV credentials down for a share
// refuses it like any other change it does not allow. The answer is never a
// 401, which tells the browser that its ALPS session has ended and signs the
// user out.
func TestCalendarSharingRefusedCredentialsAreARefusal(t *testing.T) {
	for _, code := range []int{http.StatusUnauthorized, http.StatusProxyAuthRequired} {
		t.Run(http.StatusText(code), func(t *testing.T) {
			dav := &sharingDAV{t: t, advertised: true, canShare: true, sharees: map[string]string{}}
			h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
				return refuseMethod(http.MethodPost, code, dav.wrap(next))
			}})
			route := "/calendar/calendars/" + pathParam(testCalendar) + "/sharing"
			h.expect(h.do("PUT", route, map[string]string{"email": "new@example.com", "access": "read"}), http.StatusForbidden)
		})
	}
}

// refuseMethod answers every request with the method given with code, and
// passes the others to next.
func refuseMethod(method string, code int, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == method {
			_, _ = io.Copy(io.Discard, r.Body)
			w.WriteHeader(code)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func assertCalendarShares(t *testing.T, h *harness, r response, want map[string]string) {
	t.Helper()
	h.expect(r, http.StatusOK)
	var state struct {
		Available bool
		Sharees   []struct{ Href, Access, Status string }
	}
	h.decode(r, &state)
	if !state.Available || len(state.Sharees) != len(want) {
		t.Fatalf("read-back did not report %v: %s", want, r.body)
	}
	for _, sharee := range state.Sharees {
		if sharee.Access != want[sharee.Href] || sharee.Status != "accepted" {
			t.Errorf("unexpected sharee: %+v", sharee)
		}
	}
}

type sharingDAV struct {
	t          *testing.T
	advertised bool
	// calendarServer makes the server offer CalendarServer sharing alone,
	// as calendsd does.
	calendarServer bool
	canShare       bool
	access         string

	mu      sync.Mutex
	sharees map[string]string
	posts   int
}

func (d *sharingDAV) postCount() int {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.posts
}

func (d *sharingDAV) wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != testCalendar {
			next.ServeHTTP(w, r)
			return
		}
		switch r.Method {
		case http.MethodOptions:
			w.Header().Add("DAV", "1, calendar-access")
			if d.calendarServer {
				w.Header().Add("DAV", "calendarserver-sharing")
			}
			if d.advertised {
				w.Header().Add("DAV", "resource-sharing")
			}
		case "PROPFIND":
			data, err := io.ReadAll(r.Body)
			if err != nil {
				d.t.Error(err)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			if !bytes.Contains(data, []byte("invite")) {
				r.Body = io.NopCloser(bytes.NewReader(data))
				next.ServeHTTP(w, r)
				return
			}
			if r.Header.Get("Depth") != "0" {
				d.t.Errorf("expected Depth: 0, got %q", r.Header.Get("Depth"))
			}
			d.list(w)
		case http.MethodPost:
			d.change(w, r)
		default:
			next.ServeHTTP(w, r)
		}
	})
}

func (d *sharingDAV) list(w http.ResponseWriter) {
	d.mu.Lock()
	defer d.mu.Unlock()
	w.Header().Set("Content-Type", "application/xml")
	w.WriteHeader(http.StatusMultiStatus)
	fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:" xmlns:CS="http://calendarserver.org/ns/"><D:response><D:href>%s</D:href><D:propstat><D:prop><D:current-user-privilege-set>`, testCalendar)
	if d.canShare {
		fmt.Fprint(w, `<D:privilege><D:share/></D:privilege>`)
	}
	fmt.Fprint(w, `</D:current-user-privilege-set>`)
	if d.calendarServer {
		// calendsd lists the sharees in CS:invite and has neither
		// DAV:share-access nor DAV:invite.
		fmt.Fprint(w, `<CS:invite>`)
		for href, level := range d.sharees {
			fmt.Fprint(w, "<CS:user><D:href>")
			_ = xml.EscapeText(w, []byte(href))
			fmt.Fprintf(w, `</D:href><CS:invite-accepted/><CS:access><CS:%s/></CS:access></CS:user>`, level)
		}
		fmt.Fprint(w, `</CS:invite></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat>`)
		fmt.Fprint(w, `<D:propstat><D:prop><D:share-access/><D:invite/></D:prop><D:status>HTTP/1.1 404 Not Found</D:status></D:propstat></D:response></D:multistatus>`)
		return
	}
	access := d.access
	if access == "" {
		access = "not-shared"
		if len(d.sharees) != 0 {
			access = "shared-owner"
		}
	}
	fmt.Fprintf(w, `<D:share-access><D:%s/></D:share-access><D:invite>`, access)
	for href, level := range d.sharees {
		fmt.Fprint(w, "<D:sharee><D:href>")
		_ = xml.EscapeText(w, []byte(href))
		fmt.Fprintf(w, `</D:href><D:invite-accepted/><D:share-access><D:%s/></D:share-access></D:sharee>`, level)
	}
	fmt.Fprint(w, `</D:invite></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`)
}

func (d *sharingDAV) change(w http.ResponseWriter, r *http.Request) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.posts++
	if d.calendarServer {
		d.changeCalendarServer(w, r)
		return
	}
	if r.Header.Get("Content-Type") != "application/davsharing+xml" {
		d.t.Errorf("wrong sharing content type: %q", r.Header.Get("Content-Type"))
	}
	var update struct {
		XMLName xml.Name `xml:"DAV: share-resource"`
		Sharee  struct {
			Href   string `xml:"DAV: href"`
			Access struct {
				Level struct{ XMLName xml.Name } `xml:",any"`
			} `xml:"DAV: share-access"`
		} `xml:"DAV: sharee"`
	}
	if err := xml.NewDecoder(r.Body).Decode(&update); err != nil {
		d.t.Error(err)
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	level := update.Sharee.Access.Level.XMLName
	if !d.canShare || update.Sharee.Href == "mailto:refused@example.com" {
		w.WriteHeader(http.StatusForbidden)
		return
	}
	if level.Space != "DAV:" {
		d.t.Errorf("sharing privilege has namespace %q", level.Space)
	}
	if level.Local == "no-access" {
		delete(d.sharees, update.Sharee.Href)
	} else {
		d.sharees[update.Sharee.Href] = level.Local
	}
	w.WriteHeader(http.StatusNoContent)
}

// changeCalendarServer applies a CS:share document, as calendsd and
// SabreDAV read it.
func (d *sharingDAV) changeCalendarServer(w http.ResponseWriter, r *http.Request) {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/xml") {
		d.t.Errorf("wrong sharing content type: %q", r.Header.Get("Content-Type"))
	}
	var share struct {
		XMLName xml.Name `xml:"http://calendarserver.org/ns/ share"`
		Set     []struct {
			Href      string    `xml:"DAV: href"`
			Read      *struct{} `xml:"http://calendarserver.org/ns/ read"`
			ReadWrite *struct{} `xml:"http://calendarserver.org/ns/ read-write"`
		} `xml:"http://calendarserver.org/ns/ set"`
		Remove []struct {
			Href string `xml:"DAV: href"`
		} `xml:"http://calendarserver.org/ns/ remove"`
	}
	if err := xml.NewDecoder(r.Body).Decode(&share); err != nil {
		d.t.Error(err)
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	if len(share.Set)+len(share.Remove) != 1 {
		d.t.Errorf("a change names %d sharees, want one", len(share.Set)+len(share.Remove))
	}
	for _, set := range share.Set {
		if !d.canShare || set.Href == "mailto:refused@example.com" {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		switch {
		case set.ReadWrite != nil && set.Read == nil:
			d.sharees[set.Href] = "read-write"
		case set.Read != nil && set.ReadWrite == nil:
			d.sharees[set.Href] = "read"
		default:
			d.t.Errorf("a share for %s names no single access level", set.Href)
		}
	}
	for _, remove := range share.Remove {
		delete(d.sharees, remove.Href)
	}
	w.WriteHeader(http.StatusOK)
}
