package imap

import (
	"fmt"
	"strings"
	"testing"

	"github.com/BurntSushi/toml"
	"github.com/migadu/alps/provider"
)

// loadOptions reads table as the body of [provider.imap].
func loadOptions(t *testing.T, table string) (provider.Options, error) {
	t.Helper()
	var raw toml.Primitive
	meta, err := toml.Decode("server = \"imaps://mail.example.com\"\n"+table, &raw)
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := provider.LoadConfig("imap", &meta, &raw)
	if err != nil {
		t.Fatal(err)
	}
	return cfg.ToOptions()
}

// A bare login is the user name of an address in default_domain. A login that
// is an address already is not the provider's to complete, and without
// default_domain there is no address to make.
func TestDefaultDomainCompletesABareLogin(t *testing.T) {
	for _, c := range []struct{ table, login, want string }{
		{`default_domain = "example.com"`, "jdoe", "jdoe@example.com"},
		{`default_domain = " Example.COM "`, "jdoe", "jdoe@example.com"},
		{`default_domain = "example.com"`, "jdoe@elsewhere.example", ""},
		{`default_domain = "example.com"`, "", ""},
		{`default_domain = ""`, "jdoe", ""},
		{``, "jdoe", ""},
	} {
		t.Run(fmt.Sprintf("%s/%s", c.table, c.login), func(t *testing.T) {
			options, err := loadOptions(t, c.table)
			if err != nil {
				t.Fatal(err)
			}
			resolver, ok := options.(provider.AddressResolver)
			if !ok {
				t.Fatal("the IMAP provider does not complete a bare login")
			}
			if got := resolver.AddressOf(c.login); got != c.want {
				t.Errorf("AddressOf(%q) = %q, want %q", c.login, got, c.want)
			}
		})
	}
}

// A default_domain that makes no address stops startup, rather than every
// message each user then sends.
func TestDefaultDomainMustMakeAnAddress(t *testing.T) {
	for _, domain := range []string{"@example.com", "jdoe@example.com", "example.com, example.org", "example.com (main)", "exa mple.com", "example..com"} {
		if _, err := loadOptions(t, fmt.Sprintf("default_domain = %q", domain)); err == nil || !strings.Contains(err.Error(), "default_domain") {
			t.Errorf("default_domain = %q: %v", domain, err)
		}
	}
}
