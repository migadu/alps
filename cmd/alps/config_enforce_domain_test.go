package main

import (
	"strings"
	"testing"
)

const enforceDomainBase = `
[smtp]
server = "smtps://smtp.example.test"
[provider.imap]
server = "imaps://imap.example.test"
`

// enforce_domain is a domain with an optional port, kept the way a browser
// sends it. Anything else is refused at startup.
func TestConfigEnforceDomain(t *testing.T) {
	for _, tc := range []struct {
		value, want, wantErr string
		refused              bool
	}{
		{value: "", want: ""},
		{value: "webmail.example.com", want: "webmail.example.com"},
		{value: " WebMail.Example.com. ", want: "webmail.example.com"},
		{value: "bücher.example", want: "xn--bcher-kva.example"},
		{value: "webmail.example.com:8443", want: "webmail.example.com:8443"},
		{value: "webmail.example.com:443", want: "webmail.example.com"},
		{value: "https://webmail.example.com", refused: true, wantErr: "without https://"},
		{value: "webmail.example.com/mail", refused: true},
		{value: "webmail.example.com:0", refused: true, wantErr: "invalid port"},
		{value: "webmail.example.com:99999", refused: true, wantErr: "invalid port"},
		{value: "webmail.example.com:https", refused: true, wantErr: "invalid port"},
		{value: "user@webmail.example.com", refused: true},
		{value: "*.example.com", refused: true},
		{value: "webmail..example.com", refused: true},
		{value: "webmail", refused: true},
		{value: "localhost", refused: true},
		{value: "192.0.2.20", refused: true},
		{value: "[2001:db8::1]:443", refused: true},
	} {
		t.Run(tc.value, func(t *testing.T) {
			c, err := LoadConfigString("[server]\nenforce_domain = \"" + tc.value + "\"\n" + enforceDomainBase)
			if err != nil {
				t.Fatal(err)
			}
			opts, err := c.ToOptions()
			if tc.refused {
				if err == nil || !strings.Contains(err.Error(), "enforce_domain") {
					t.Fatalf("ToOptions() = %v, want an error that names enforce_domain", err)
				}
				if tc.wantErr != "" && !strings.Contains(err.Error(), tc.wantErr) {
					t.Fatalf("ToOptions() = %v, want an error mentioning %q", err, tc.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if opts.EnforceDomain != tc.want {
				t.Errorf("EnforceDomain = %q, want %q", opts.EnforceDomain, tc.want)
			}
		})
	}
}

// A domain everyone is sent to, and that has no certificate or takes no
// security keys, is worth a warning before the users find out.
func TestEnforceDomainWarnings(t *testing.T) {
	const letsencrypt = "[tls]\nenabled = true\nprovider = \"letsencrypt\"\n[tls.letsencrypt]\ndomains = [\"mail.example.org\", \"Webmail.example.com\"]\n"
	for _, tc := range []struct {
		name, domain, rest string
		want               []string
	}{
		{"not set", "", letsencrypt, nil},
		{"a listed domain", "webmail.example.com", letsencrypt, nil},
		{"an unlisted domain", "webmial.example.com", letsencrypt, []string{"no certificate", "security keys"}},
		{"keys on another port", "webmail.example.com:8443", letsencrypt, []string{"security keys"}},
		{"origins without the domain", "webmail.example.com", "[webauthn]\norigins = [\"https://mail.example.org\"]\n", []string{"security keys"}},
		{"origins with the domain", "webmail.example.com", "[webauthn]\norigins = [\"https://webmail.example.com\"]\n", nil},
		{"neither certificates nor origins", "webmail.example.com", "", nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c, err := LoadConfigString("[server]\nenforce_domain = \"" + tc.domain + "\"\n" + enforceDomainBase + tc.rest)
			if err != nil {
				t.Fatal(err)
			}
			opts, err := c.ToOptions()
			if err != nil {
				t.Fatal(err)
			}
			got := c.enforceDomainWarnings(opts)
			if len(got) != len(tc.want) {
				t.Fatalf("warnings = %q, want %d", got, len(tc.want))
			}
			for i, part := range tc.want {
				if !strings.Contains(got[i], part) {
					t.Errorf("warning %q does not mention %q", got[i], part)
				}
			}
		})
	}
}
