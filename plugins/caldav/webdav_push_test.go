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

// A push endpoint is where the CalDAV server, not alps, sends notifications.
// Only one a browser's push service hands out is passed on: an https URL on
// the default port, without credentials, on a DNS name outside those kept for
// local networks, which resolves only to public addresses.
func TestCalendarPushRegistersOnlyPublicPushServiceEndpoints(t *testing.T) {
	addresses := map[string][]string{
		"fcm.googleapis.com":             {"142.250.74.10", "2a00:1450:4001:82b::200a"},
		"wns2-par02p.notify.windows.com": {"20.199.120.85"},
		"web.push.apple.com":             {"17.188.143.24"},
		"push.example.com":               {"10.0.0.5"},
		"loopback.example.com":           {"127.0.0.1"},
		"mixed.example.com":              {"142.250.74.10", "169.254.169.254"},
		"carrier.example.com":            {"100.64.0.1"},
	}
	saved := lookupPushHost
	lookupPushHost = func(_ context.Context, host string) ([]net.IPAddr, error) {
		var found []net.IPAddr
		for _, address := range addresses[host] {
			found = append(found, net.IPAddr{IP: net.ParseIP(address)})
		}
		if len(found) == 0 {
			return nil, &net.DNSError{Err: "no such host", Name: host, IsNotFound: true}
		}
		return found, nil
	}
	t.Cleanup(func() { lookupPushHost = saved })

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

	for _, test := range []struct {
		endpoint string
		accepted bool
	}{
		{"https://fcm.googleapis.com/fcm/send/dGVzdA:APA91b", true},
		{"https://wns2-par02p.notify.windows.com/w/?token=BQYAAAB", true},
		{"https://web.push.apple.com:443/QGuQ", true},
		{"https://127.0.0.1/push", false},
		{"https://[::1]/push", false},
		{"https://142.250.74.10/push", false},
		{"https://2130706433/push", false},
		{"https://0x7f.1/push", false},
		{"https://localhost/push", false},
		{"https://push.localhost/push", false},
		{"https://printer.local/push", false},
		{"https://push.corp.internal/push", false},
		{"https://push.home.arpa/push", false},
		{"https://intranet/push", false},
		{"https://fcm.googleapis.com:8443/push", false},
		{"https://user:secret@fcm.googleapis.com/push", false},
		{"https://push.example.com/push", false},
		{"https://loopback.example.com/push", false},
		{"https://mixed.example.com/push", false},
		{"https://carrier.example.com/push", false},
		{"https://unknown.example.com/push", false},
	} {
		mu.Lock()
		registered = nil
		mu.Unlock()
		request := map[string]any{"scope": support.Scope, "vapidKey": key, "endpoint": test.endpoint, "p256dh": key, "auth": secret}
		response := h.do(http.MethodPost, "/calendar/push", request)
		mu.Lock()
		sent := slices.Clone(registered)
		mu.Unlock()
		switch {
		case test.accepted && (response.status != http.StatusOK || len(sent) != 1):
			t.Errorf("%s: status %d, %d registrations, want it registered", test.endpoint, response.status, len(sent))
		case !test.accepted && (response.status != http.StatusBadRequest || len(sent) != 0):
			t.Errorf("%s: status %d, passed to the CalDAV server as %q, want it refused", test.endpoint, response.status, sent)
		}
	}

	// The CalDAV server is given the endpoint as it was checked.
	mu.Lock()
	registered = nil
	mu.Unlock()
	request := map[string]any{"scope": support.Scope, "vapidKey": key, "endpoint": "https://Web.Push.Apple.com:443/QGuQ?v=1", "p256dh": key, "auth": secret}
	h.expect(h.do(http.MethodPost, "/calendar/push", request), http.StatusOK)
	mu.Lock()
	defer mu.Unlock()
	if !slices.Equal(registered, []string{"https://web.push.apple.com/QGuQ?v=1"}) {
		t.Fatalf("registered %q", registered)
	}
}
