package alps

import (
	"crypto/tls"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// domainRouter serves a page at /, a bundle and an API call, with domain as
// Options.EnforceDomain and 192.0.2.1, where httptest's requests come from,
// as a trusted proxy when proxied is set.
func domainRouter(t *testing.T, domain string, proxied bool) *Router {
	t.Helper()
	options := &Options{EnforceDomain: domain}
	if proxied {
		_, network, err := net.ParseCIDR("192.0.2.1/32")
		require.NoError(t, err)
		options.TrustedProxies = []*net.IPNet{network}
	}
	router := NewRouter(&Server{logger: &NilLogger{}, Options: options})
	answer := func(ctx *Context) error { return ctx.String(http.StatusOK, "ok") }
	router.GET("/quota", answer)
	router.POST("/session", answer)
	router.Frontend(fstest.MapFS{
		"index.html":               &fstest.MapFile{Data: []byte("<!doctype html>")},
		"assets/index-abcdefgh.js": &fstest.MapFile{Data: []byte("console.log(1)")},
	})
	return router
}

func domainRequest(router *Router, method, host, target string, header ...string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, target, nil)
	req.Host = host
	req.TLS = &tls.ConnectionState{}
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	return w
}

// TestEnforceDomainRedirectsOtherNames: alps opened under any other name
// sends the browser to the one domain, at the same path and query, and
// answers under the domain itself.
func TestEnforceDomainRedirectsOtherNames(t *testing.T) {
	for _, tc := range []struct {
		name, domain, host, target string
		want                       string // "" when answered here
	}{
		{"another domain", "webmail.example.com", "mail.example.org", "/", "https://webmail.example.com/"},
		{"another domain with a port", "webmail.example.com", "mail.example.org:8443", "/", "https://webmail.example.com/"},
		{"the parent domain", "webmail.example.com", "example.com", "/", "https://webmail.example.com/"},
		{"a name that ends in the domain", "webmail.example.com", "old.webmail.example.com", "/", "https://webmail.example.com/"},
		{"path and query", "webmail.example.com", "mail.example.org", "/a%2Fb/c?q=x%20y&z", "https://webmail.example.com/a%2Fb/c?q=x%20y&z"},
		{"a path that looks like a host", "webmail.example.com", "mail.example.org", "//other.example/x", "https://webmail.example.com//other.example/x"},
		{"a domain on another port", "webmail.example.com:8443", "mail.example.org", "/", "https://webmail.example.com:8443/"},
		{"the domain", "webmail.example.com", "webmail.example.com", "/", ""},
		{"the domain in capitals", "webmail.example.com", "WebMail.Example.com", "/", ""},
		{"the domain with the final dot", "webmail.example.com", "webmail.example.com.", "/", ""},
		{"the domain with a port", "webmail.example.com", "webmail.example.com:1323", "/", ""},
		{"the domain with its port left out", "webmail.example.com:8443", "webmail.example.com", "/", ""},
		{"not set", "", "mail.example.org", "/", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			router := domainRouter(t, tc.domain, false)
			for _, method := range []string{http.MethodGet, http.MethodHead} {
				w := domainRequest(router, method, tc.host, tc.target)
				if tc.want == "" {
					assert.Equal(t, http.StatusOK, w.Code, method)
					assert.Empty(t, w.Header().Get("Location"), method)
					continue
				}
				assert.Equal(t, http.StatusTemporaryRedirect, w.Code, method)
				assert.Equal(t, tc.want, w.Header().Get("Location"), method)
				assert.NotEmpty(t, w.Header().Get("Content-Security-Policy"), method)
			}
		})
	}
}

// TestEnforceDomainAnswersByAddress: a health check, or a look at one node,
// names no domain, and gets that node's own answer.
func TestEnforceDomainAnswersByAddress(t *testing.T) {
	router := domainRouter(t, "webmail.example.com", false)
	for _, host := range []string{"", "192.0.2.20", "192.0.2.20:1323", "[2001:db8::1]", "[2001:db8::1]:1323", "localhost", "localhost:1323"} {
		assert.Equal(t, http.StatusOK, domainRequest(router, http.MethodGet, host, "/").Code, "host %q", host)
	}
}

// TestEnforceDomainKeepsOpenPages: a page that was open under another name
// goes on, with what is being written in it, until it is loaded again.
func TestEnforceDomainKeepsOpenPages(t *testing.T) {
	router := domainRouter(t, "webmail.example.com", false)
	const old = "mail.example.org"
	const bundle = "/assets/index-abcdefgh.js"

	for _, path := range []string{"/quota", bundle} {
		w := domainRequest(router, http.MethodGet, old, path, "Sec-Fetch-Site", "same-origin")
		assert.Equal(t, http.StatusOK, w.Code, "%s, asked for by the page", path)
	}
	assert.Equal(t, http.StatusOK, domainRequest(router, http.MethodPost, old, "/session", "Origin", "https://"+old).Code)

	assert.Equal(t, http.StatusTemporaryRedirect,
		domainRequest(router, http.MethodGet, old, "/", "Sec-Fetch-Site", "same-origin").Code, "the page loading itself again")
	for _, site := range []string{"none", "cross-site", "same-site"} {
		assert.Equal(t, http.StatusTemporaryRedirect,
			domainRequest(router, http.MethodGet, old, "/quota", "Sec-Fetch-Site", site).Code, "opened from %s", site)
	}
}

// TestEnforceDomainBehindProxy: the name the browser used is the one a trusted
// proxy forwards. From anyone else the header means nothing.
func TestEnforceDomainBehindProxy(t *testing.T) {
	const domain, old = "webmail.example.com", "mail.example.org"

	trusted := domainRouter(t, domain, true)
	assert.Equal(t, http.StatusOK, domainRequest(trusted, http.MethodGet, "alps.internal:1323", "/", "X-Forwarded-Host", domain).Code)
	w := domainRequest(trusted, http.MethodGet, "alps.internal:1323", "/", "X-Forwarded-Host", old)
	assert.Equal(t, http.StatusTemporaryRedirect, w.Code)
	assert.Equal(t, "https://webmail.example.com/", w.Header().Get("Location"))

	direct := domainRouter(t, domain, false)
	assert.Equal(t, http.StatusTemporaryRedirect, domainRequest(direct, http.MethodGet, old, "/", "X-Forwarded-Host", domain).Code)
	assert.Equal(t, http.StatusOK, domainRequest(direct, http.MethodGet, domain, "/", "X-Forwarded-Host", old).Code)
}

// TestPlainHTTPHandler: the port-80 listener sends a visitor to the domain
// over HTTPS, whichever name they used, and is a 404 without one.
func TestPlainHTTPHandler(t *testing.T) {
	ask := func(options *Options, method, host string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "/a?b=c", nil)
		req.Host = host
		w := httptest.NewRecorder()
		PlainHTTPHandler(options).ServeHTTP(w, req)
		return w
	}
	options := &Options{EnforceDomain: "webmail.example.com"}
	for _, host := range []string{"mail.example.org", "webmail.example.com"} {
		w := ask(options, http.MethodGet, host)
		assert.Equal(t, http.StatusTemporaryRedirect, w.Code, host)
		assert.Equal(t, "https://webmail.example.com/a?b=c", w.Header().Get("Location"), host)
	}
	assert.Equal(t, http.StatusNotFound, ask(options, http.MethodPost, "mail.example.org").Code)
	assert.Equal(t, http.StatusNotFound, ask(&Options{}, http.MethodGet, "mail.example.org").Code)
}
