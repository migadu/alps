package alpsbase

import (
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

func TestAccountSettingsPresence(t *testing.T) {
	calls := 0
	defaults := func() alps.DomainDefaults {
		calls++
		return alps.DomainDefaults{Theme: "nord", Mode: "dark", Language: "it", Signature: "Regards"}
	}
	unavailable := errors.New("store unavailable")
	for _, result := range []error{nil, unavailable, provider.ErrNoStoreEntry} {
		get := func(string, interface{}) error { return result }
		s, inherited, err := accountSettings(nil, noSettings{}, get, defaults)
		if result != provider.ErrNoStoreEntry {
			if calls != 0 || inherited != nil || err != result {
				t.Fatalf("read %v: %d calls, inherited %v, error %v", result, calls, inherited, err)
			}
			continue
		}
		if err != nil || len(inherited) != 4 || calls != 1 || s.UI.ColorFamily != "nord" || s.UI.ThemeMode != "dark" ||
			s.Language != "it" || s.Signature != "Regards" || s.MessagesPerPage != 50 {
			t.Fatalf("missing record: %d calls, settings %+v, error %v", calls, s, err)
		}
	}
}

func TestLongDomainSignatureDoesNotPreventSaving(t *testing.T) {
	s, _, err := accountSettings(nil, noSettings{}, noSettings{}.Get, func() alps.DomainDefaults {
		return alps.DomainDefaults{Signature: strings.Repeat("a", maxSignatureRunes+1)}
	})
	if err != nil || s.Signature != "" || s.check() != nil {
		t.Fatalf("invalid fallback settings %+v, error %v", s, err)
	}
}

// A missing record and an explicit choice of the deployment theme look
// identical in Settings.ui. The browser must know which values it inherited.
func TestHTTP_DomainSettings(t *testing.T) {
	for _, tc := range []struct {
		name, response      string
		status              int
		fields              map[string]bool
		language, signature string
	}{
		{"explicit defaults", `{"theme":"default","mode":"system","language":"pt-BR"}`, 200,
			map[string]bool{"theme": true, "mode": true, "language": true}, "pt-BR", ""},
		{"signature alone", `{"signature":"Regards"}`, 200, map[string]bool{"signature": true}, "", "Regards"},
		{"invalid locale", `{"language":"en_US","signature":"Hello"}`, 200, map[string]bool{"signature": true}, "", "Hello"},
		{"unknown language", `{"language":"zz"}`, 200, map[string]bool{}, "", ""},
		{"invalid theme and mode", `{"theme":"missing","mode":"noon"}`, 200, map[string]bool{}, "", ""},
		{"unavailable", "", 503, map[string]bool{}, "", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var calls atomic.Int32
			endpoint := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls.Add(1)
				w.WriteHeader(tc.status)
				fmt.Fprint(w, tc.response)
			}))
			defer endpoint.Close()
			s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
				o.Domain.DefaultsEndpoint = endpoint.URL
			})
			s.login()
			read := func(want map[string]bool) {
				t.Helper()
				var data struct {
					Settings       Settings
					DomainDefaults map[string]bool
				}
				r := s.do("GET", "/settings", nil)
				s.expect(r, http.StatusOK)
				r.json(t, &data)
				if !reflect.DeepEqual(data.DomainDefaults, want) || data.Settings.Language != tc.language || data.Settings.Signature != tc.signature {
					t.Fatalf("got fields %#v, language %q, signature %q", data.DomainDefaults, data.Settings.Language, data.Settings.Signature)
				}
			}
			read(tc.fields)
			s.expect(s.do("PUT", "/settings", map[string]int{"messages_per_page": 25}), http.StatusOK)
			read(nil)
			if calls.Load() != 1 {
				t.Fatalf("got %d domain requests, want one", calls.Load())
			}
		})
	}
}

func TestHTTP_DomainSettingsConcurrent(t *testing.T) {
	bothArrived := make(chan struct{})
	var arrived atomic.Int32
	arrive := func() bool {
		if arrived.Add(1) == 2 {
			close(bothArrived)
		}
		select {
		case <-bothArrived:
			return true
		case <-time.After(1500 * time.Millisecond):
			return false
		}
	}

	endpoint := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !arrive() {
			w.WriteHeader(http.StatusGatewayTimeout)
			return
		}
		switch r.URL.Path {
		case "/defaults":
			fmt.Fprint(w, `{"theme":"nord"}`)
		case "/branding":
			fmt.Fprint(w, `{"name":"Concurrent"}`)
		}
	}))
	defer endpoint.Close()

	s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.Domain.DefaultsEndpoint = endpoint.URL + "/defaults"
		o.Domain.BrandingEndpoint = endpoint.URL + "/branding"
		o.Domain.Timeout = "2s"
	})
	s.login()

	var data struct {
		DomainDefaults map[string]bool
		Branding       alps.DomainBranding
	}
	r := s.do("GET", "/settings", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &data)
	if !data.DomainDefaults["theme"] || data.Branding.Name != "Concurrent" {
		t.Fatalf("expected concurrent defaults and branding, got defaults=%v branding=%+v", data.DomainDefaults, data.Branding)
	}
}
