package main

import (
	"slices"
	"testing"
)

func TestPledgeMode(t *testing.T) {
	for value, ok := range map[string]bool{"enforce": true, "test": true, "": false, "Enforce": false, "selftest": false} {
		if mode, err := parsePledgeMode(value); (err == nil) != ok || ok && mode != value {
			t.Errorf("-pledge %q: mode %q, error %v", value, mode, err)
		}
	}
}

func TestPledgeNamesWhatItDoesNotWorkWith(t *testing.T) {
	const (
		smtp    = "[smtp]\nserver = \"smtps://smtp.example.test\"\n"
		imap    = "[provider.imap]\nserver = \"imaps://imap.example.test\"\n"
		multi   = "[provider]\ntype = \"multi\"\n"
		nested  = multi + "[provider.multi.default]\ntype = \"multi\"\n[provider.multi.default.default]\n"
		command = "command = [\"/usr/local/bin/passwd-tool\", \"{email}\"]\n"
		enabled = "[plugin.password]\nenabled = true\n"
	)
	maildirBackend := "type = \"maildir\"\nauth_passwd_file = \"/etc/dovecot/users\"\n"
	imapBackend := "type = \"imap\"\nserver = \"imaps://imap.example.test\"\n"

	for name, tc := range map[string]struct {
		config string
		want   []string
	}{
		"imap":           {smtp + imap, nil},
		"log file":       {smtp + imap + "[logging]\noutput = \"/var/log/alps.log\"\n", nil},
		"tls files":      {smtp + imap + "[tls]\nenabled = true\nprovider = \"file\"\n", nil},
		"tls off":        {smtp + imap + "[tls]\nprovider = \"letsencrypt\"\n", nil},
		"cluster off":    {smtp + imap + "[cluster]\nnode_id = \"a\"\n", nil},
		"endpoint":       {smtp + imap + enabled + "[plugin.password.options]\nendpoint = \"https://api.example.test\"\n", nil},
		"command unused": {smtp + imap + "[plugin.password.options]\n" + command, nil},
		"multi of imap":  {smtp + multi + "[provider.multi.default]\n" + imapBackend + "[provider.multi.domains.\"a.test\"]\n" + imapBackend, nil},

		"syslog":       {smtp + imap + "[logging]\noutput = \"syslog\"\n", []string{`[logging] output = "syslog"`}},
		"lets encrypt": {smtp + imap + "[tls]\nenabled = true\nprovider = \"letsencrypt\"\n", []string{`[tls] provider = "letsencrypt"`}},
		"cluster":      {smtp + imap + "[cluster]\nenabled = true\n", []string{"[cluster]"}},
		"command":      {smtp + imap + enabled + "[plugin.password.options]\n" + command, []string{"a password command"}},
		"maildir":      {smtp + "[provider]\ntype = \"maildir\"\n[provider.maildir]\nauth_passwd_file = \"/etc/dovecot/users\"\n", []string{"the maildir provider"}},

		"maildir by default": {smtp + multi + "[provider.multi.default]\n" + maildirBackend, []string{"the maildir provider"}},
		"maildir domain":     {smtp + multi + "[provider.multi.domains.\"a.test\"]\n" + maildirBackend, []string{"the maildir provider"}},
		"maildir route":      {smtp + multi + "[[provider.multi.routes]]\ndomains = [\"a.test\"]\n" + maildirBackend, []string{"the maildir provider"}},
		"nested maildir":     {smtp + nested + maildirBackend, []string{"the maildir provider"}},

		"nested imap": {smtp + nested + imapBackend, nil},
		"nested imap with outer command": {
			smtp + enabled + nested + imapBackend + "[provider.multi.default.password]\n" + command,
			[]string{"a password command"},
		},
		"nested imap with outer endpoint": {
			smtp + enabled + nested + imapBackend + "[provider.multi.default.password]\nendpoint = \"https://api.example.test\"\n" +
				"[provider.multi.default.default.password]\n" + command,
			nil,
		},

		"command by default":    {smtp + enabled + multi + "[provider.multi.default]\n" + imapBackend + "[provider.multi.default.password]\n" + command, []string{"a password command"}},
		"command of a domain":   {smtp + enabled + multi + "[provider.multi.domains.\"a.test\"]\n" + imapBackend + "[provider.multi.domains.\"a.test\".password]\n" + command, []string{"a password command"}},
		"command of a route":    {smtp + enabled + multi + "[[provider.multi.routes]]\ndomains = [\"a.test\"]\n" + imapBackend + "[provider.multi.routes.password]\n" + command, []string{"a password command"}},
		"routed command unused": {smtp + multi + "[provider.multi.default]\n" + imapBackend + "[provider.multi.default.password]\n" + command, nil},

		"several": {smtp + imap + "[logging]\noutput = \"syslog\"\n[cluster]\nenabled = true\n", []string{`[logging] output = "syslog"`, "[cluster]"}},
	} {
		t.Run(name, func(t *testing.T) {
			config, err := LoadConfigString(tc.config)
			if err != nil {
				t.Fatal(err)
			}
			options, err := config.ToOptions()
			if err != nil {
				t.Fatal(err)
			}
			if got := pledgeUnsupported(config, &options); !slices.Equal(got, tc.want) {
				t.Errorf("does not work with %q, want %q", got, tc.want)
			}
		})
	}
}
