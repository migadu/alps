package alps

import (
	"net"
	"net/http"
	"net/url"
	"strings"
)

// enforcedDomainRedirect is the address of what req asks for on the domain
// Options.EnforceDomain names, or "" when req is to be answered here.
//
// Only what opens a page is sent there. A page that was already open under
// another name when the setting came goes on until it is loaded again: the
// browser would not let it follow its own requests to another origin, and
// what was being written in it would be lost.
func (s *Server) enforcedDomainRedirect(w http.ResponseWriter, req *http.Request) string {
	if s == nil || s.Options == nil || s.Options.EnforceDomain == "" {
		return ""
	}
	if req.Method != http.MethodGet && req.Method != http.MethodHead {
		return ""
	}
	// The app is the one page at /, so any other path that a page of this
	// same origin asks for is a part of it: a script, a call, a download.
	if req.URL.Path != "/" && req.Header.Get("Sec-Fetch-Site") == "same-origin" {
		return ""
	}
	host := hostName(NewContext(w, req, s).requestHost())
	if !redirectableHost(host) || strings.EqualFold(host, hostName(s.Options.EnforceDomain)) {
		return ""
	}
	return onDomain(s.Options.EnforceDomain, req.URL)
}

// redirectableHost reports whether host is a domain somebody could have
// opened alps under. A health check, or an administrator looking at one node,
// comes by address, as localhost or with no name at all, and wants the answer
// of the node it reached.
func redirectableHost(host string) bool {
	return host != "" && !strings.EqualFold(host, "localhost") && net.ParseIP(host) == nil
}

// hostName is the name in a Host header, without the port, the brackets of an
// IPv6 address or the final dot of a fully qualified name. The port is not
// compared, as a proxy may leave it out.
func hostName(host string) string {
	if name, _, err := net.SplitHostPort(host); err == nil {
		host = name
	}
	host = strings.TrimSuffix(strings.TrimPrefix(host, "["), "]")
	return strings.TrimSuffix(host, ".")
}

// onDomain is u's path and query at https://domain.
func onDomain(domain string, u *url.URL) string {
	target := url.URL{Scheme: "https", Host: domain, Path: u.Path, RawPath: u.RawPath, RawQuery: u.RawQuery}
	return target.String()
}

// redirectToDomain answers with a temporary redirect: a browser keeps a
// permanent one, and would go on following it after the setting is changed.
func redirectToDomain(target string) http.Handler {
	return http.RedirectHandler(target, http.StatusTemporaryRedirect)
}

// PlainHTTPHandler answers what reaches the port-80 listener of the ACME
// challenges and is not a challenge: with EnforceDomain set, a redirect to
// that domain over HTTPS, and without it a 404.
func PlainHTTPHandler(options *Options) http.Handler {
	if options == nil || options.EnforceDomain == "" {
		return http.NotFoundHandler()
	}
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.Method != http.MethodGet && req.Method != http.MethodHead {
			http.NotFound(w, req)
			return
		}
		redirectToDomain(onDomain(options.EnforceDomain, req.URL)).ServeHTTP(w, req)
	})
}
