package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// How many sending addresses an account may keep beside its own comes from
// max_identities. Leaving it out, or setting 0 or less, keeps the default of
// thirty, and a value over the most it can be is refused at startup.
func TestConfigMaxIdentities(t *testing.T) {
	for _, tc := range []struct {
		name    string
		server  string
		want    int
		refused bool
	}{
		{"not set", "", 30, false},
		{"0 keeps the default", "[server]\nmax_identities = 0\n", 30, false},
		{"negative keeps the default", "[server]\nmax_identities = -1\n", 30, false},
		{"lowered", "[server]\nmax_identities = 5\n", 5, false},
		{"raised", "[server]\nmax_identities = 50\n", 50, false},
		{"the most it can be", "[server]\nmax_identities = 100\n", 100, false},
		{"over the most it can be", "[server]\nmax_identities = 101\n", 0, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "alps.toml")
			config := "[smtp]\nserver = \"smtps://smtp.example.com:465\"\n[provider.imap]\nserver = \"imaps://imap.example.com:993\"\n" + tc.server
			if err := os.WriteFile(path, []byte(config), 0o600); err != nil {
				t.Fatal(err)
			}
			c, err := LoadConfig(path)
			if err != nil {
				t.Fatal(err)
			}
			opts, err := c.ToOptions()
			if tc.refused {
				if err == nil || !strings.Contains(err.Error(), "max_identities") {
					t.Fatalf("ToOptions() = %v, want an error that names max_identities", err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if got := opts.IdentityLimit(); got != tc.want {
				t.Errorf("IdentityLimit() = %d, want %d", got, tc.want)
			}
		})
	}
}
