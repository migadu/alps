package alpscaldav

import (
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"testing"
)

const (
	shareNotificationHome = "/notifications/ada/"
	shareAcceptedCalendar = "/ada/calendars/shared-team/"
)

func TestCalendarShareInvitationsFollowTheServersReplyTargets(t *testing.T) {
	fixture := &shareInvitationFixture{advertised: true, pending: map[string]bool{"accept.xml": true, "decline.xml": true, "dismiss.xml": true}}
	h := startHarness(t, harnessOptions{wrap: fixture.wrap(t)})
	list := h.do(http.MethodGet, "/calendar/share-invitations", nil)
	h.expect(list, http.StatusOK)
	var result struct {
		Invitations []struct{ Path, Name, Owner, Access string }
	}
	h.decode(list, &result)
	if len(result.Invitations) != 3 || result.Invitations[0].Name != "Team calendar" ||
		result.Invitations[0].Owner != "Kai" || result.Invitations[0].Access != "read" {
		t.Fatalf("expected calendar shares with access and owner: %s", list.body)
	}
	respond := func(path, action string) response {
		return h.do(http.MethodPost, "/calendar/share-invitations/"+pathParam(path)+"/respond", map[string]string{"action": action})
	}
	accepted := respond(shareNotificationHome+"accept.xml", "accept")
	h.expect(accepted, http.StatusOK)
	var saved struct{ CalendarPath string }
	h.decode(accepted, &saved)
	if saved.CalendarPath != shareAcceptedCalendar {
		t.Fatalf("accept did not return the new calendar location: %s", accepted.body)
	}
	h.expect(respond(shareNotificationHome+"decline.xml", "decline"), http.StatusOK)
	h.expect(respond(shareNotificationHome+"dismiss.xml", "dismiss"), http.StatusOK)
	h.expect(respond("/different/notification.xml", "accept"), http.StatusNotFound)
	list = h.do(http.MethodGet, "/calendar/share-invitations", nil)
	h.expect(list, http.StatusOK)
	h.decode(list, &result)
	if len(result.Invitations) != 0 {
		t.Fatalf("processed invitations are still present: %s", list.body)
	}
}

func TestCalendarShareInvitationsWithoutNotificationSupport(t *testing.T) {
	fixture := &shareInvitationFixture{}
	h := startHarness(t, harnessOptions{wrap: fixture.wrap(t)})
	list := h.do(http.MethodGet, "/calendar/share-invitations", nil)
	h.expect(list, http.StatusOK)
	if !strings.Contains(string(list.body), `"invitations":[]`) {
		t.Fatalf("optional notification support should yield an empty list: %s", list.body)
	}
}

func TestCalendarShareInvitationsAcceptACompatibleCyrusNotification(t *testing.T) {
	fixture := &shareInvitationFixture{advertised: true, legacy: true, pending: map[string]bool{"accept.xml": true}}
	h := startHarness(t, harnessOptions{wrap: fixture.wrap(t)})
	list := h.do(http.MethodGet, "/calendar/share-invitations", nil)
	h.expect(list, http.StatusOK)
	if !strings.Contains(string(list.body), `"name":"Shared"`) || !strings.Contains(string(list.body), `"access":"read-write"`) {
		t.Fatalf("Cyrus calendar offer was missing: %s", list.body)
	}
	accepted := h.do(http.MethodPost, "/calendar/share-invitations/"+pathParam(shareNotificationHome+"accept.xml")+"/respond", map[string]string{"action": "accept"})
	h.expect(accepted, http.StatusOK)
	list = h.do(http.MethodGet, "/calendar/share-invitations", nil)
	h.expect(list, http.StatusOK)
	if !strings.Contains(string(list.body), `"invitations":[]`) {
		t.Fatalf("Cyrus's retained notice was not cleared: %s", list.body)
	}
}

type shareInvitationFixture struct {
	advertised bool
	legacy     bool
	mu         sync.Mutex
	pending    map[string]bool
}

func (f *shareInvitationFixture) wrap(t *testing.T) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodOptions && r.URL.Path == "/ada/calendars/" {
				w.Header().Set("DAV", "calendar-access")
				if f.advertised {
					w.Header().Add("DAV", "resource-sharing")
				}
				if f.legacy {
					w.Header().Add("DAV", "calendarserver-sharing")
				}
				w.WriteHeader(http.StatusOK)
				return
			}
			if r.Method == "PROPFIND" && r.URL.Path == "/ada/" {
				body, _ := io.ReadAll(r.Body)
				r.Body = io.NopCloser(strings.NewReader(string(body)))
				if strings.Contains(string(body), "notification-URL") {
					if !f.advertised {
						t.Error("asked an unsupported server for the notification home")
					}
					writeShareMultiStatus(w, shareProperty(r.URL.Path, `<D:notification-URL><D:href>`+shareNotificationHome+`</D:href></D:notification-URL>`))
					return
				}
			}
			if !strings.HasPrefix(r.URL.Path, shareNotificationHome) {
				next.ServeHTTP(w, r)
				return
			}
			f.mu.Lock()
			defer f.mu.Unlock()
			file := strings.TrimPrefix(r.URL.Path, shareNotificationHome)
			if file == "" && r.Method == "PROPFIND" {
				resources := []string{shareProperty(shareNotificationHome, `<D:resourcetype><D:collection/><D:notifications/></D:resourcetype>`)}
				for _, name := range []string{"accept.xml", "decline.xml", "dismiss.xml"} {
					if f.pending[name] {
						resources = append(resources, shareProperty(shareNotificationHome+name, `<D:notificationtype><D:share-invite-notification/></D:notificationtype>`))
					}
				}
				resources = append(resources, shareProperty(shareNotificationHome+"system.xml", `<D:notificationtype><D:systemstatus/></D:notificationtype>`))
				writeShareMultiStatus(w, resources...)
				return
			}
			if !f.pending[file] {
				w.WriteHeader(http.StatusNotFound)
				return
			}
			switch r.Method {
			case http.MethodGet:
				if f.legacy {
					w.Header().Set("Content-Type", "application/xml")
					w.Header().Set("ETag", `"pending-notice"`)
					fmt.Fprint(w, `<CS:notification xmlns:CS="http://calendarserver.org/ns/" xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><CS:invite-notification>`+
						`<CS:invite-noresponse/><CS:access><CS:read-write/></CS:access><CS:hosturl><D:href>/calendars/kai/Shared/</D:href></CS:hosturl>`+
						`<CS:organizer><D:href>/principals/kai/</D:href><CS:common-name>Kai</CS:common-name></CS:organizer>`+
						`<C:supported-calendar-component-set><C:comp name="VEVENT"/></C:supported-calendar-component-set></CS:invite-notification></CS:notification>`)
					return
				}
				w.Header().Set("Content-Type", "application/davnotification+xml")
				fmt.Fprint(w, `<D:notification xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:dtstamp>2026-09-01T13:00:00Z</D:dtstamp><D:share-invite-notification>`+
					`<D:principal><D:href>/principals/kai/</D:href><D:prop><D:displayname>Kai</D:displayname></D:prop></D:principal>`+
					`<D:invite-noresponse/><D:share-access><D:read/></D:share-access><D:prop><D:displayname>Team calendar</D:displayname>`+
					`<D:resourcetype><D:collection/><C:calendar/></D:resourcetype></D:prop>`+
					`<D:reply-url><D:href>?invite-reply</D:href></D:reply-url></D:share-invite-notification></D:notification>`)
			case http.MethodPost:
				body, _ := io.ReadAll(r.Body)
				text := string(body)
				query := "invite-reply"
				if f.legacy {
					query = ""
				} else {
					delete(f.pending, file)
				}
				if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/davsharing+xml") || r.URL.RawQuery != query {
					t.Errorf("response did not use advertised URL and type: %s %s", r.URL, r.Header.Get("Content-Type"))
				}
				if file == "accept.xml" {
					if !strings.Contains(text, "invite-accepted") || !strings.Contains(text, "create-in") || !strings.Contains(text, "/ada/calendars/") {
						t.Errorf("accept did not specify the current calendar home: %s", text)
					}
					w.Header().Set("Location", shareAcceptedCalendar)
					w.WriteHeader(http.StatusCreated)
				} else {
					if file != "decline.xml" || !strings.Contains(text, "invite-declined") || strings.Contains(text, "create-in") {
						t.Errorf("unexpected decline: %s %s", file, text)
					}
					w.WriteHeader(http.StatusNoContent)
				}
			case http.MethodDelete:
				if f.legacy && r.Header.Get("If-Match") != `"pending-notice"` {
					t.Errorf("cleanup did not keep the new notification safe: %s", r.Header.Get("If-Match"))
				}
				if file != "dismiss.xml" && !f.legacy {
					t.Errorf("deleted %s rather than responding", file)
				}
				delete(f.pending, file)
				w.WriteHeader(http.StatusNoContent)
			default:
				w.WriteHeader(http.StatusMethodNotAllowed)
			}
		})
	}
}

func shareProperty(href, property string) string {
	return `<D:response><D:href>` + href + `</D:href><D:propstat><D:prop>` + property + `</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`
}

func writeShareMultiStatus(w http.ResponseWriter, resources ...string) {
	w.Header().Set("Content-Type", "application/xml")
	w.WriteHeader(http.StatusMultiStatus)
	fmt.Fprint(w, `<D:multistatus xmlns:D="DAV:">`, strings.Join(resources, ""), `</D:multistatus>`)
}
