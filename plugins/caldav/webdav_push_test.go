package alpscaldav

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"encoding/base64"
	"encoding/xml"
	"fmt"
	"io"
	"net"
	"net/http"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestCalendarPushDiscoversAndRegistersOnlySupportedCollections(t *testing.T) {
	saved := lookupPushHost
	lookupPushHost = func(context.Context, string) ([]net.IPAddr, error) {
		return []net.IPAddr{{IP: net.ParseIP("142.250.74.10")}}, nil
	}
	t.Cleanup(func() { lookupPushHost = saved })
	private, err := ecdh.P256().NewPrivateKey(bytes.Repeat([]byte{1}, 32))
	if err != nil {
		t.Fatal(err)
	}
	key := base64.RawURLEncoding.EncodeToString(private.PublicKey().Bytes())
	secret := base64.RawURLEncoding.EncodeToString(bytes.Repeat([]byte{2}, 16))
	expires := time.Now().Add(12 * time.Minute).UTC().Truncate(time.Second)
	var registered atomic.Int32
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "PROPFIND" && r.URL.Path == testHome {
				data, _ := io.ReadAll(r.Body)
				if strings.Contains(string(data), "supported-triggers") {
					if r.Header.Get("Depth") != "1" {
						t.Errorf("discovery depth = %q", r.Header.Get("Depth"))
					}
					w.WriteHeader(http.StatusMultiStatus)
					fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:" xmlns:P="https://bitfire.at/webdav-push">
<D:response><D:href>%s</D:href><D:propstat><D:prop>
<P:transports><P:web-push><P:vapid-public-key type="p256ecdsa">%s</P:vapid-public-key></P:web-push></P:transports>
 </D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat><D:propstat><D:prop>
<P:topic>work-topic</P:topic><P:supported-triggers><P:content-update><D:depth>1</D:depth></P:content-update></P:supported-triggers>
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
<D:response><D:href>/ada/calendars/unlisted/</D:href><D:propstat><D:prop>
<P:transports><P:web-push><P:vapid-public-key type="p256ecdsa">%s</P:vapid-public-key></P:web-push></P:transports>
<P:topic>unlisted-topic</P:topic><P:supported-triggers><P:content-update><D:depth>1</D:depth></P:content-update></P:supported-triggers>
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, testCalendar, key, key)
					return
				}
				r.Body = io.NopCloser(bytes.NewReader(data))
			}
			if r.Method == http.MethodPost {
				if r.URL.Path != testCalendar {
					t.Errorf("registration sent to %q", r.URL.Path)
				}
				data, _ := io.ReadAll(r.Body)
				for _, fragment := range []string{"push-register", "https://bitfire.at/webdav-push",
					"https://push.example.net/subscription", "aes128gcm", "p256dh", key, secret, "<D:depth>1</D:depth>"} {
					if !strings.Contains(string(data), fragment) {
						t.Errorf("registration omitted %q", fragment)
					}
				}
				registered.Add(1)
				w.Header().Set("Location", "/ada/push/registration")
				w.Header().Set("Expires", expires.Format(http.TimeFormat))
				w.WriteHeader(http.StatusCreated)
				return
			}
			next.ServeHTTP(w, r)
		})
	}})

	response := h.do(http.MethodGet, "/calendar/push", nil)
	h.expect(response, http.StatusOK)
	var support struct {
		Scope       string
		Collections []struct{ Topic, Path, VAPIDKey string }
	}
	h.decode(response, &support)
	if support.Scope == "" || len(support.Collections) != 1 || support.Collections[0].Topic != "work-topic" ||
		support.Collections[0].Path != testCalendar || support.Collections[0].VAPIDKey != key {
		t.Fatalf("discovery %+v", support.Collections)
	}

	request := map[string]any{"vapidKey": key, "endpoint": "https://push.example.net/subscription", "p256dh": key, "auth": secret}
	request["scope"] = "previous-calendar-account"
	h.expect(h.do(http.MethodPost, "/calendar/push", request), http.StatusConflict)
	if registered.Load() != 0 {
		t.Fatal("a subscription from another account reached the upstream server")
	}
	request["scope"] = support.Scope
	response = h.do(http.MethodPost, "/calendar/push", request)
	h.expect(response, http.StatusOK)
	var result struct {
		Topics  []string
		Expires time.Time
	}
	h.decode(response, &result)
	if len(result.Topics) != 1 || result.Topics[0] != "work-topic" || registered.Load() != 1 {
		t.Fatalf("registration = %+v, upstream POSTs = %d", result, registered.Load())
	}
	if !result.Expires.Equal(expires) {
		t.Fatalf("registration expires at %s, want %s", result.Expires, expires)
	}

	request["endpoint"] = "http://push.example.net/subscription"
	h.expect(h.do(http.MethodPost, "/calendar/push", request), http.StatusBadRequest)
	if registered.Load() != 1 {
		t.Fatal("an invalid subscription reached the upstream server")
	}
}

func TestCalendarPushUnavailableDoesNotChangePolling(t *testing.T) {
	h := newHarness(t)
	response := h.do(http.MethodGet, "/calendar/push", nil)
	h.expect(response, http.StatusOK)
	var result struct{ Collections []struct{ Topic string } }
	h.decode(response, &result)
	if result.Collections == nil || len(result.Collections) != 0 {
		t.Errorf("unavailable WebDAV-Push collection list = %+v", result.Collections)
	}
	h.expect(h.do(http.MethodGet, "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil), http.StatusOK)
}

// pushRegistration starts a CalDAV server that offers WebDAV-Push on the
// work calendar. Its function registers an endpoint as the browser does, and
// gives the status of the answer and the endpoints the CalDAV server was
// given.
func pushRegistration(t *testing.T) func(endpoint string) (int, []string) {
	t.Helper()
	private, err := ecdh.P256().NewPrivateKey(bytes.Repeat([]byte{1}, 32))
	if err != nil {
		t.Fatal(err)
	}
	key := base64.RawURLEncoding.EncodeToString(private.PublicKey().Bytes())
	secret := base64.RawURLEncoding.EncodeToString(bytes.Repeat([]byte{2}, 16))
	var mu sync.Mutex
	var registered []string
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "PROPFIND" && r.URL.Path == testHome {
				data, _ := io.ReadAll(r.Body)
				if strings.Contains(string(data), "supported-triggers") {
					w.WriteHeader(http.StatusMultiStatus)
					fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:" xmlns:P="https://bitfire.at/webdav-push">
<D:response><D:href>%s</D:href><D:propstat><D:prop>
<P:transports><P:web-push><P:vapid-public-key type="p256ecdsa">%s</P:vapid-public-key></P:web-push></P:transports>
<P:topic>work-topic</P:topic><P:supported-triggers><P:content-update><D:depth>1</D:depth></P:content-update></P:supported-triggers>
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, testCalendar, key)
					return
				}
				r.Body = io.NopCloser(bytes.NewReader(data))
			}
			if r.Method == http.MethodPost {
				var register struct {
					Endpoint string `xml:"subscription>web-push-subscription>push-resource"`
				}
				_ = xml.NewDecoder(r.Body).Decode(&register)
				mu.Lock()
				registered = append(registered, register.Endpoint)
				mu.Unlock()
				w.WriteHeader(http.StatusCreated)
				return
			}
			next.ServeHTTP(w, r)
		})
	}})
	response := h.do(http.MethodGet, "/calendar/push", nil)
	h.expect(response, http.StatusOK)
	var support struct{ Scope string }
	h.decode(response, &support)
	return func(endpoint string) (int, []string) {
		mu.Lock()
		registered = nil
		mu.Unlock()
		request := map[string]any{"scope": support.Scope, "vapidKey": key, "endpoint": endpoint, "p256dh": key, "auth": secret}
		response := h.do(http.MethodPost, "/calendar/push", request)
		mu.Lock()
		defer mu.Unlock()
		return response.status, slices.Clone(registered)
	}
}

// A push endpoint is where the CalDAV server, not alps, sends notifications,
// to whatever address its name has by then. Only an endpoint on a push
// service that browsers subscribe with is passed on: https on the default
// port, without credentials. Every name here resolves to a public address,
// and that alone admits none.
func TestCalendarPushRegistersOnlyPushServiceEndpoints(t *testing.T) {
	saved := lookupPushHost
	lookupPushHost = func(context.Context, string) ([]net.IPAddr, error) {
		return []net.IPAddr{{IP: net.ParseIP("142.250.74.10")}}, nil
	}
	t.Cleanup(func() { lookupPushHost = saved })
	register := pushRegistration(t)
	for _, test := range []struct {
		endpoint string
		accepted bool
	}{
		{"https://fcm.googleapis.com/fcm/send/dGVzdA:APA91b", true},
		{"https://updates.push.services.mozilla.com/wpush/v2/gAAAAABk", true},
		{"https://web.push.apple.com/QGuQ", true},
		{"https://api.push.apple.com/QGuQ", true},
		{"https://wns2-par02p.notify.windows.com/w/?token=BQYAAAB", true},
		{"https://db5.notify.windows.com/w/?token=BQYAAAB", true},
		{"https://web.push.apple.com:443/QGuQ", true},
		{"http://fcm.googleapis.com/fcm/send/dGVzdA", false},
		{"https://fcm.googleapis.com:8443/fcm/send/dGVzdA", false},
		{"https://user:secret@fcm.googleapis.com/fcm/send/dGVzdA", false},
		{"https://142.250.74.10/fcm/send/dGVzdA", false},
		{"https://[2a00:1450:4001:82b::200a]/fcm/send/dGVzdA", false},
		{"https://localhost/push", false},
		{"https://push.example.net/push", false},
		{"https://fcm.googleapis.com.example.net/fcm/send/dGVzdA", false},
		{"https://xfcm.googleapis.com/fcm/send/dGVzdA", false},
		{"https://googleapis.com/fcm/send/dGVzdA", false},
		{"https://push.services.mozilla.com/wpush/v2/gAAAAABk", false},
		{"https://push.apple.com/QGuQ", false},
		{"https://webpush.apple.com/QGuQ", false},
		{"https://web.push.apple.com.example.net/QGuQ", false},
		{"https://notify.windows.com/w/?token=BQYAAAB", false},
		{"https://wns2-par02p.notify.windows.com.example.net/w/?token=BQYAAAB", false},
	} {
		status, sent := register(test.endpoint)
		switch {
		case test.accepted && (status != http.StatusOK || len(sent) != 1):
			t.Errorf("%s: status %d, %d registrations, want it registered", test.endpoint, status, len(sent))
		case !test.accepted && (status != http.StatusBadRequest || len(sent) != 0):
			t.Errorf("%s: status %d, passed to the CalDAV server as %q, want it refused", test.endpoint, status, sent)
		}
	}

	// The CalDAV server is given the endpoint as it was checked.
	if status, sent := register("https://Web.Push.Apple.com:443/QGuQ?v=1"); status != http.StatusOK || !slices.Equal(sent, []string{"https://web.push.apple.com/QGuQ?v=1"}) {
		t.Fatalf("status %d, registered %q", status, sent)
	}
}
