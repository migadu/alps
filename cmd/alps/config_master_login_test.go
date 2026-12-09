package main

import (
	"strings"
	"testing"

	"github.com/migadu/alps/provider"
)

// Master logins are off unless a separator is set. A separator of white
// space is a mistake, not a login anyone types.
func TestConfigMasterLogin(t *testing.T) {
	for _, tc := range []struct {
		name   string
		server string
		want   provider.MasterLogin
		err    string
	}{
		{"not set", "", provider.MasterLogin{}, ""},
		{"a separator", "[server]\nmaster_user_separator = \"*\"\n", provider.MasterLogin{Separator: "*"}, ""},
		{"a separator of white space", "[server]\nmaster_user_separator = \" \"\n", provider.MasterLogin{}, "white space"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c, err := LoadConfigString("[smtp]\nserver = \"smtps://smtp.example.com:465\"\n[provider.imap]\nserver = \"imaps://imap.example.com:993\"\n" + tc.server)
			if err != nil {
				t.Fatal(err)
			}
			opts, err := c.ToOptions()
			if tc.err != "" {
				if err == nil || !strings.Contains(err.Error(), tc.err) {
					t.Errorf("got %v, want an error naming %q", err, tc.err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if opts.MasterLogin != tc.want {
				t.Errorf("MasterLogin %+v, want %+v", opts.MasterLogin, tc.want)
			}
		})
	}
}
