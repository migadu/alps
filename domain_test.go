package alps

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
)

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
