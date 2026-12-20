package alps

import (
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestWebAuthnParty(t *testing.T) {
	const mail = "https://mail.example.org"
	for _, tc := range []struct {
		name, fixedID, origin, peer, wantID string
	}{
		{"shared parent", "example.org", mail, "", "example.org"},
		{"exact host", "", mail, "", "mail.example.org"},
		{"trusted proxy", "", "", "10.0.0.2:1234", "mail.example.org"},
		{"untrusted proxy", "", "", "192.0.2.1:1234", ""},
		{"unknown origin", "", "https://other.example.org", "10.0.0.2:1234", ""},
		{"opaque origin", "", "null", "10.0.0.2:1234", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			wa, err := newWebAuthn(&NilLogger{}, WebAuthnOptions{RPID: tc.fixedID, RPOrigins: []string{mail}})
			if err != nil {
				t.Fatal(err)
			}
			s := &Server{WebAuthn: wa, Options: &Options{TrustedProxies: []*net.IPNet{mustCIDR("10.0.0.0/8")}}}
			req := httptest.NewRequest(http.MethodPost, "http://internal:1323/", nil)
			req.RemoteAddr = tc.peer
			req.Header.Set("X-Forwarded-Host", "mail.example.org")
			req.Header.Set("X-Forwarded-Proto", "https")
			if tc.origin != "" {
				req.Header.Set("Origin", tc.origin)
			}
			ctx := NewContext(httptest.NewRecorder(), req, s)
			id, origin, err := ctx.WebAuthnParty()
			if id != tc.wantID || (err != nil) != (tc.wantID == "") {
				t.Fatalf("RP ID = %q, error = %v, want %q", id, err, tc.wantID)
			}
			if err == nil && tc.fixedID == "" && origin != mail {
				t.Fatalf("bound origin = %q, want %q", origin, mail)
			}
		})
	}
}
