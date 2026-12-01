package alpscaldav

import (
	"bytes"
	"crypto/ecdh"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestCalendarPushDiscoversAndRegistersOnlySupportedCollections(t *testing.T) {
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
					"https://push.example.test/subscription", "aes128gcm", "p256dh", key, secret, "<D:depth>1</D:depth>"} {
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

	request := map[string]any{"vapidKey": key, "endpoint": "https://push.example.test/subscription", "p256dh": key, "auth": secret}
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

	request["endpoint"] = "http://push.example.test/subscription"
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
