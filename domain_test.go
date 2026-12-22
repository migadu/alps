package alps

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

type captureLogger struct {
	NilLogger
	mu     sync.Mutex
	warns  []string
	debugs []string
}

func (l *captureLogger) Warnf(format string, args ...interface{}) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.warns = append(l.warns, fmt.Sprintf(format, args...))
}

func (l *captureLogger) Debugf(format string, args ...interface{}) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.debugs = append(l.debugs, fmt.Sprintf(format, args...))
}

func TestDomainLookups(t *testing.T) {
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.RawQuery != "domain=example.org" {
			t.Errorf("unexpected query %q", r.URL.RawQuery)
		}
		switch r.URL.Path {
		case "/defaults":
			fmt.Fprint(w, `{"theme":"nord","mode":"system","signature":"Regards","language":"it"}`)
		case "/branding":
			fmt.Fprint(w, `{"name":"Example","logo":"https://example.org/logo.png","support_url":"javascript:alert(1)","accent_color":"red"}`)
		default:
			fmt.Fprint(w, `{"signature":"partial","theme":42}`)
		}
	}))
	defer server.Close()

	ctx := context.Background()
	opts := DomainOptions{DefaultsEndpoint: server.URL + "/defaults", BrandingEndpoint: server.URL + "/branding"}
	s := &Session{username: "login", address: "user@Example.ORG"}
	for range 2 {
		if got := s.DomainDefaults(ctx, opts); got != (DomainDefaults{Theme: "nord", Mode: "auto", Signature: "Regards", Language: "it"}) {
			t.Fatalf("defaults = %+v", got)
		}
		if got := s.DomainBranding(ctx, opts); got != (DomainBranding{Name: "Example", Logo: "https://example.org/logo.png"}) {
			t.Fatalf("branding = %+v", got)
		}
	}
	if calls.Load() != 2 {
		t.Fatalf("got %d requests, want 2", calls.Load())
	}
	opts.DefaultsEndpoint = server.URL
	if got := (&Session{username: "other@example.org"}).DomainDefaults(ctx, opts); got != (DomainDefaults{}) {
		t.Fatalf("accepted malformed defaults: %+v", got)
	}
}

func TestDomainLanguages(t *testing.T) {
	entries, err := os.ReadDir("frontend/src/i18n")
	if err != nil {
		t.Fatal(err)
	}
	var codes []string
	for _, e := range entries {
		if code, ok := strings.CutSuffix(e.Name(), ".ts"); ok {
			codes = append(codes, code)
		}
	}
	slices.Sort(codes)
	if !slices.Equal(codes, domainLanguages) {
		t.Fatalf("domain languages %v, want %v", domainLanguages, codes)
	}
}

func TestDomainLookupIgnoresCallerCancellation(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/defaults":
			fmt.Fprint(w, `{"theme":"nord","mode":"dark"}`)
		case "/branding":
			fmt.Fprint(w, `{"name":"Example"}`)
		}
	}))
	defer server.Close()

	cancelled, cancel := context.WithCancel(context.Background())
	cancel()

	opts := DomainOptions{
		DefaultsEndpoint: server.URL + "/defaults",
		BrandingEndpoint: server.URL + "/branding",
		Timeout:          "2s",
	}
	s := &Session{username: "login", address: "secret-mailbox@example.org"}
	if got := s.DomainDefaults(cancelled, opts); got != (DomainDefaults{Theme: "nord", Mode: "dark"}) {
		t.Fatalf("defaults with cancelled caller = %+v", got)
	}
	if got := s.DomainBranding(cancelled, opts); got != (DomainBranding{Name: "Example"}) {
		t.Fatalf("branding with cancelled caller = %+v", got)
	}
}

func TestDomainLookupLogging(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/not-found":
			w.WriteHeader(http.StatusNotFound)
		case "/error":
			w.WriteHeader(http.StatusInternalServerError)
		case "/redirect":
			http.Redirect(w, r, "/other", http.StatusFound)
		case "/bad-json":
			fmt.Fprint(w, `{invalid`)
		case "/too-large":
			fmt.Fprint(w, `{"signature":"`+strings.Repeat("x", 16<<10)+`"}`)
		}
	}))
	defer server.Close()

	for _, tc := range []struct {
		path      string
		wantWarn  string
		wantDebug string
	}{
		{"/not-found", "", "status 404"},
		{"/error", "unexpected status 500", ""},
		{"/redirect", "unexpected status 302", ""},
		{"/bad-json", "invalid JSON", ""},
		{"/too-large", "exceeded 16384 bytes", ""},
	} {
		t.Run(tc.path, func(t *testing.T) {
			log := &captureLogger{}
			s := &Session{
				manager: &SessionManager{logger: log},
				address: "alice-secret@Example.ORG",
			}
			opts := DomainOptions{DefaultsEndpoint: server.URL + tc.path}
			s.DomainDefaults(context.Background(), opts)

			if tc.wantWarn != "" {
				if len(log.warns) != 1 || !strings.Contains(log.warns[0], tc.wantWarn) || !strings.Contains(log.warns[0], "example.org") {
					t.Fatalf("warns = %v, want substring %q and domain", log.warns, tc.wantWarn)
				}
				if strings.Contains(log.warns[0], "alice-secret") {
					t.Fatalf("warn leaked mailbox local-part: %q", log.warns[0])
				}
			} else if len(log.warns) != 0 {
				t.Fatalf("unexpected warns: %v", log.warns)
			}

			if tc.wantDebug != "" {
				if len(log.debugs) != 1 || !strings.Contains(log.debugs[0], tc.wantDebug) || !strings.Contains(log.debugs[0], "example.org") {
					t.Fatalf("debugs = %v, want substring %q and domain", log.debugs, tc.wantDebug)
				}
			}
		})
	}
}
