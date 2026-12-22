package alpsbase

import (
	"errors"
	"strings"
	"testing"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

func TestAccountSettingsPresence(t *testing.T) {
	calls := 0
	defaults := func() alps.DomainDefaults {
		calls++
		return alps.DomainDefaults{Theme: "nord", Mode: "dark", Language: "it", Signature: "Regards"}
	}
	unavailable := errors.New("store unavailable")
	for _, result := range []error{nil, unavailable, provider.ErrNoStoreEntry} {
		get := func(string, interface{}) error { return result }
		s, inherited, err := accountSettings(nil, noSettings{}, get, defaults)
		if result != provider.ErrNoStoreEntry {
			if calls != 0 || inherited || err != result {
				t.Fatalf("read %v: %d calls, inherited %v, error %v", result, calls, inherited, err)
			}
			continue
		}
		if err != nil || !inherited || calls != 1 || s.UI.ColorFamily != "nord" || s.UI.ThemeMode != "dark" ||
			s.Language != "it" || s.Signature != "Regards" || s.MessagesPerPage != 50 {
			t.Fatalf("missing record: %d calls, settings %+v, error %v", calls, s, err)
		}
	}
}

func TestLongDomainSignatureDoesNotPreventSaving(t *testing.T) {
	s, _, err := accountSettings(nil, noSettings{}, noSettings{}.Get, func() alps.DomainDefaults {
		return alps.DomainDefaults{Signature: strings.Repeat("a", maxSignatureRunes+1)}
	})
	if err != nil || s.Signature != "" || s.check() != nil {
		t.Fatalf("invalid fallback settings %+v, error %v", s, err)
	}
}
