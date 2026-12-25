package alps

import (
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/stretchr/testify/assert"
)

// cspDirective is the directive of a policy that starts with name, as it is
// written, or "" when the policy has none.
func cspDirective(policy, name string) string {
	for _, directive := range strings.Split(policy, ";") {
		directive = strings.TrimSpace(directive)
		if directive == name || strings.HasPrefix(directive, name+" ") {
			return directive
		}
	}
	return ""
}

// TestSecurityHeadersAppliedToStaticAssets verifies that baseline security
// headers reach every response, including static files served via StaticFS.
// StaticFS registers its handler directly on the mux, bypassing the Use/Pre
// middleware chain, so headers set only there would never reach the SPA shell
// or JS/CSS bundles — the document where CSP actually matters.
func TestSecurityHeadersAppliedToStaticAssets(t *testing.T) {
	server := &Server{logger: &NilLogger{}}
	router := NewRouter(server)

	router.GET("/api/thing", func(ctx *Context) error {
		return ctx.String(http.StatusOK, "ok")
	})
	router.StaticFS("", http.FS(fstest.MapFS{
		"index.html": &fstest.MapFile{Data: []byte("<!doctype html>")},
		"app.js":     &fstest.MapFile{Data: []byte("console.log(1)")},
	}))

	for _, path := range []string{"/api/thing", "/", "/app.js"} {
		t.Run(path, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, path, nil)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)

			assert.Equal(t, http.StatusOK, w.Code)
			assert.NotEmpty(t, w.Header().Get("Content-Security-Policy"),
				"CSP must be set on %q, including static assets", path)
			assert.Contains(t, w.Header().Get("Content-Security-Policy"), "frame-src 'self' blob:",
				"the attachment preview frames PDFs from blob: URLs on %q", path)
			assert.Equal(t, "script-src 'self'", cspDirective(w.Header().Get("Content-Security-Policy"), "script-src"),
				"scripts come from alps alone on %q", path)
			assert.Equal(t, "frame-ancestors 'self'", cspDirective(w.Header().Get("Content-Security-Policy"), "frame-ancestors"),
				"only alps may frame its pages on %q", path)
			assert.Equal(t, "nosniff", w.Header().Get("X-Content-Type-Options"),
				"nosniff must be set on %q", path)
			assert.Equal(t, "off", w.Header().Get("X-DNS-Prefetch-Control"),
				"DNS-prefetch header must be set on %q", path)
		})
	}
}

func TestSecurityHeadersIncludeHSTSOnHTTPS(t *testing.T) {
	_, proxy, _ := net.ParseCIDR("10.0.0.0/8")
	server := &Server{logger: &NilLogger{}, Options: &Options{TrustedProxies: []*net.IPNet{proxy}}}
	router := NewRouter(server)
	router.GET("/api/thing", func(ctx *Context) error {
		return ctx.String(http.StatusOK, "ok")
	})
	router.StaticFS("", http.FS(fstest.MapFS{"app.js": &fstest.MapFile{Data: []byte("console.log(1)")}}))

	for _, tc := range []struct {
		name, scheme, peer, forwarded, want string
	}{
		{"direct TLS", "https", "192.0.2.1:123", "", "max-age=63072000"},
		{"trusted proxy", "http", "10.0.0.1:123", "https", "max-age=63072000"},
		{"direct HTTP", "http", "192.0.2.1:123", "", ""},
		{"untrusted peer", "http", "192.0.2.1:123", "https", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			for _, path := range []string{"/api/thing", "/app.js"} {
				req := httptest.NewRequest(http.MethodGet, tc.scheme+"://webmail.example.com"+path, nil)
				req.RemoteAddr = tc.peer
				req.Header.Set("X-Forwarded-Proto", tc.forwarded)
				w := httptest.NewRecorder()
				router.ServeHTTP(w, req)
				assert.Equal(t, http.StatusOK, w.Code)
				assert.Equal(t, tc.want, w.Header().Get("Strict-Transport-Security"), path)
			}
		})
	}

	server.Options.HSTSIncludeSubdomains = true
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "https://webmail.example.com/app.js", nil))
	assert.Equal(t, "max-age=63072000; includeSubDomains", w.Header().Get("Strict-Transport-Security"))
}

// TestBuildNamedOnEveryAnswer: the frontend a tab loaded is named on every
// answer, so a tab left open across an upgrade can tell that reloading would
// bring it different code.
func TestBuildNamedOnEveryAnswer(t *testing.T) {
	dist := fstest.MapFS{
		"index.html": &fstest.MapFile{Data: []byte(`<script src="/assets/index-a1.js"></script>`)},
		"app.js":     &fstest.MapFile{Data: []byte("console.log(1)")},
	}
	router := NewRouter(&Server{logger: &NilLogger{}})
	router.GET("/api/thing", func(ctx *Context) error {
		return ctx.String(http.StatusOK, "ok")
	})
	router.StaticFS("", http.FS(dist))
	router.build = frontendBuild(dist)

	for _, path := range []string{"/api/thing", "/", "/app.js", "/missing"} {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		assert.Equal(t, router.build, w.Header().Get(BuildHeader), path)
	}
	assert.Len(t, router.build, 16)

	// Another bundle is another build; the same page is the same build.
	rebuilt := fstest.MapFS{"index.html": &fstest.MapFile{Data: []byte(`<script src="/assets/index-b2.js"></script>`)}}
	assert.NotEqual(t, router.build, frontendBuild(rebuilt))
	assert.Equal(t, router.build, frontendBuild(fstest.MapFS{"index.html": dist["index.html"]}))

	// Without a frontend there is nothing to name, and silence says so.
	assert.Empty(t, frontendBuild(fstest.MapFS{}))
	bare := NewRouter(&Server{logger: &NilLogger{}})
	w := httptest.NewRecorder()
	bare.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/", nil))
	_, named := w.Header()[BuildHeader]
	assert.False(t, named)
}

// encodeURIComponentJS mimics JavaScript's encodeURIComponent: it percent-encodes
// every byte except the unreserved set A-Za-z0-9 and -_.!~*'(). Notably it uses
// %20 for spaces (unlike url.QueryEscape which uses "+"), matching what the
// browser sends and what the frontend encodeMailboxPath() helper produces.
func encodeURIComponentJS(s string) string {
	const upperhex = "0123456789ABCDEF"
	var b strings.Builder
	for i := 0; i < len(s); i++ {
		c := s[i]
		if (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ||
			strings.IndexByte("-_.!~*'()", c) >= 0 {
			b.WriteByte(c)
		} else {
			b.WriteByte('%')
			b.WriteByte(upperhex[c>>4])
			b.WriteByte(upperhex[c&0xF])
		}
	}
	return b.String()
}

// TestRouterMailboxWithSlash covers issue #4: mailbox names that contain the
// IMAP hierarchy delimiter (e.g. Gmail's "[Gmail]/All Mail"). The frontend
// double-encodes the mailbox path segment so that ServeMux does not split it on
// "/", and the handler recovers the original name with a single url.PathUnescape.
func TestRouterMailboxWithSlash(t *testing.T) {
	server := &Server{logger: &NilLogger{}}
	router := NewRouter(server)

	var gotMbox string
	handler := func(ctx *Context) error {
		name, err := url.PathUnescape(ctx.Param("mbox"))
		if err != nil {
			return NewHTTPError(http.StatusBadRequest, "bad mbox")
		}
		gotMbox = name
		return ctx.String(http.StatusOK, name)
	}
	router.GET("/mailboxes/{mbox}", handler)
	router.GET("/mailboxes/{mbox}/status", handler)

	// doubleEncode mirrors the frontend encodeMailboxPath() helper, which applies
	// encodeURIComponent twice.
	doubleEncode := func(s string) string {
		return encodeURIComponentJS(encodeURIComponentJS(s))
	}

	names := []string{
		"INBOX",
		"Sent",
		"All Mail",
		"[Gmail]/All Mail",
		"[Gmail]/Sent Mail",
		"parent/child/grandchild",
		"weird%name",
	}

	for _, name := range names {
		t.Run(name, func(t *testing.T) {
			for _, suffix := range []string{"", "/status"} {
				gotMbox = ""
				path := "/mailboxes/" + doubleEncode(name) + suffix
				req := httptest.NewRequest(http.MethodGet, path, nil)
				w := httptest.NewRecorder()
				router.ServeHTTP(w, req)
				assert.Equal(t, http.StatusOK, w.Code, "path %q should route to the handler", path)
				assert.Equal(t, name, gotMbox, "handler should recover the original mailbox name for %q", path)
			}
		})
	}
}
