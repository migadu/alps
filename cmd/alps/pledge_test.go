package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func pledgeTestBinary(t *testing.T) string {
	t.Helper()
	if binary := os.Getenv("ALPS_TEST_BINARY"); binary != "" {
		// TestPledgedServer starts the child in its own directory. Resolve
		// relative paths here, leaving bare names for exec.Command to find.
		if filepath.IsAbs(binary) || filepath.Base(binary) == binary {
			return binary
		}
		path, err := filepath.Abs(binary)
		if err != nil {
			t.Fatal(err)
		}
		return path
	}
	binary := filepath.Join(t.TempDir(), "alps.exe")
	if out, err := exec.Command("go", "build", "-o", binary, ".").CombinedOutput(); err != nil {
		t.Fatalf("build: %v\n%s", err, out)
	}
	return binary
}

func TestPledgeBinaryOverride(t *testing.T) {
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	absolute := filepath.Join(dir, "alps")
	for override, want := range map[string]string{
		"./alps":      absolute,
		"../bin/alps": filepath.Join(dir, "..", "bin", "alps"),
		absolute:      absolute,
		"alps":        "alps",
	} {
		t.Setenv("ALPS_TEST_BINARY", override)
		if got := pledgeTestBinary(t); got != want {
			t.Errorf("ALPS_TEST_BINARY=%q: got %q, want %q", override, got, want)
		}
	}
}

func TestPledgeStartup(t *testing.T) {
	binary := pledgeTestBinary(t)
	// The invalid port keeps even an unrestricted server from listening.
	const config = `[server]
addr = "127.0.0.1:80000"
temp_dir = "private\u0000"
[smtp]
server = "smtps://smtp.example.test"
[provider.imap]
server = "imaps://imap.example.test"
[plugin.base]
enabled = true
`
	path := filepath.Join(t.TempDir(), "config.toml")
	if err := os.WriteFile(path, []byte(config), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name   string
		args   []string
		status int
		want   string
	}{
		{"empty argument", []string{"", "-pledge", "enforce"}, 2, "unexpected argument"},
		{"positional argument", []string{"extra"}, 2, "unexpected argument"},
		{"enforce", []string{"-pledge", "enforce"}, 1, "Error: failed to set TMPDIR"},
		{"test", []string{"-pledge", "test"}, 1, "Error: failed to set TMPDIR"},
		{"off", nil, 1, "Warning: failed to set TMPDIR"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			args := append([]string{"-config", path}, tc.args...)
			cmd := exec.Command(binary, args...)
			cmd.Env = append(os.Environ(), "TMPDIR="+t.TempDir())
			out, err := cmd.CombinedOutput()
			if exit, ok := err.(*exec.ExitError); !ok || exit.ExitCode() != tc.status || !strings.Contains(string(out), tc.want) {
				t.Fatalf("startup: %v, want exit %d and %q\n%s", err, tc.status, tc.want, out)
			}
			if strings.Contains(string(out), "Starting server on") != (tc.args == nil) {
				t.Fatalf("only the unpledged server should reach the listener:\n%s", out)
			}
		})
	}
}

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
		"explicitly disabled TLS and cluster": {
			smtp + imap + "[tls]\nenabled = false\nprovider = \"letsencrypt\"\n[cluster]\nenabled = false\n",
			nil,
		},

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
