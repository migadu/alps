package alpsbase

import (
	"net/http"
	"strings"
	"testing"

	"github.com/migadu/alps"
)

func TestHTTP_WebAuthnMatchesConfiguredOrigins(t *testing.T) {
	const first = "https://mail.example.org"
	const second = "https://webmail.example.net:8443"
	const unlisted = "https://webmail.example.net"
	s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		// A proxy accepts more origins than WebAuthn does.
		o.TrustedOrigins = []string{first, second, unlisted}
		o.WebAuthn.RPOrigins = []string{first, second}
	})
	s.login()
	for _, tc := range []struct{ origin, id string }{
		{first, "mail.example.org"},
		{second, "webmail.example.net"},
		{first, "mail.example.org"},
	} {
		r := s.do("POST", "/settings/2fa/begin", nil, "Origin", tc.origin)
		s.expect(r, http.StatusOK)
		var registration struct {
			PublicKey struct{ RP struct{ ID string } }
		}
		r.json(t, &registration)
		if got := registration.PublicKey.RP.ID; got != tc.id {
			t.Fatalf("registration from %s uses %q, want %q", tc.origin, got, tc.id)
		}
	}
	s.expect(s.do("POST", "/settings/2fa/begin", nil, "Origin", unlisted), http.StatusForbidden)

	s.putWebAuthn(map[string]any{"enabled": true, "credentials": []any{keyRecord("key")}})
	b := s.anotherBrowser()
	b.login()
	b.expect(b.do("POST", "/webauthn/verify/begin", nil, "Origin", unlisted), http.StatusForbidden)
	r := b.do("POST", "/webauthn/verify/begin", nil, "Origin", second)
	b.expect(r, http.StatusOK)
	var assertion struct{ PublicKey struct{ RPID string } }
	r.json(t, &assertion)
	if got := assertion.PublicKey.RPID; got != "webmail.example.net" {
		t.Fatalf("verification from %s uses %q", second, got)
	}
}

func TestHTTP_WebAuthnBindsChallengeToOrigin(t *testing.T) {
	const other = "https://mail.example.org"
	s := newTestServer(t)
	s.url = strings.Replace(s.url, "127.0.0.1", "localhost", 1)
	s.server.Options.TrustedOrigins = []string{other}
	s.server.WebAuthn.Config.RPOrigins = []string{s.url, other}
	s.login()
	k := newSoftKey(t)
	r := s.do("POST", "/settings/2fa/begin", nil, "Origin", other)
	s.expect(r, http.StatusOK)
	var registration struct{ PublicKey struct{ Challenge string } }
	r.json(t, &registration)
	s.expect(s.finishEnrolment(k, registration.PublicKey.Challenge, "key"), http.StatusForbidden)
	s.enrolKey(k, "key")
	b := s.anotherBrowser()
	b.login()
	assertion := b.keyAssertion(k, 1)
	b.expect(b.do("POST", "/webauthn/verify/finish", assertion, "Origin", other), http.StatusForbidden)
	b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	b.expect(b.giveKey(k, 2), http.StatusOK)
}
