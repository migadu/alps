package multi

import (
	"errors"
	"testing"
	"time"

	"github.com/migadu/alps/provider"
)

// masterBackend notes the logins it is handed, and the master login settings
// it was given.
type masterBackend struct {
	master provider.MasterLogin
	logins *[]string
	name   string
}

func (b *masterBackend) Type() string                          { return "master-test" }
func (b *masterBackend) SetMasterLogin(m provider.MasterLogin) { b.master = m }
func (b *masterBackend) CreateFactory(time.Duration, bool) provider.AuthenticatedProviderFactory {
	return func(username, _ string) (provider.MailProvider, error) {
		*b.logins = append(*b.logins, b.name+" "+username)
		return nil, errors.New("probe only")
	}
}

// A master user's login goes to the server of the mailbox's domain, whole,
// and the backends are given the master login settings, to route by them in
// turn.
func TestMasterLoginRoutesByTheMailbox(t *testing.T) {
	var logins []string
	domain := &masterBackend{name: "domain", logins: &logins}
	fallback := &masterBackend{name: "default", logins: &logins}
	options := &Options{Domains: map[string]provider.Options{"example.org": domain}, Default: fallback, DefaultDomain: "example.org"}
	m := provider.MasterLogin{Separator: "@"}
	options.SetMasterLogin(m)
	factory := options.CreateFactory(time.Second, false)

	for _, login := range []string{"ada@example.org@admin", "ada@example.org@admin@example.net", "ada@other.test@admin"} {
		factory(login, "unused")
	}
	want := []string{"domain ada@example.org@admin", "domain ada@example.org@admin@example.net", "default ada@other.test@admin"}
	if len(logins) != len(want) {
		t.Fatalf("the backends were handed %q, want %q", logins, want)
	}
	for i := range want {
		if logins[i] != want[i] {
			t.Errorf("the backends were handed %q, want %q", logins, want)
			break
		}
	}
	if domain.master != m || fallback.master != m {
		t.Errorf("the backends were given %+v and %+v, want %+v", domain.master, fallback.master, m)
	}
}

// A master user's login to a bare mailbox is routed under default_domain,
// as the mailbox alone would be.
func TestMasterLoginToABareMailbox(t *testing.T) {
	options := &Options{DefaultDomain: "example.org"}
	options.SetMasterLogin(provider.MasterLogin{Separator: "*"})
	user, domain, err := options.splitUsername("jdoe*admin")
	if err != nil || user != "jdoe" || domain != "example.org" {
		t.Errorf("splitUsername = %q, %q, %v; want jdoe, example.org", user, domain, err)
	}
}
