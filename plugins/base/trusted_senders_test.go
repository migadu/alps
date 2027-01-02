package alpsbase

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

type trustedSenderEntry struct {
	Address string `json:"address"`
	Name    string `json:"name"`
}

type trustedSendersPage struct {
	Senders []trustedSenderEntry `json:"senders"`
	Limit   int                  `json:"limit"`
}

func (s *testServer) trustedSenders(r response) trustedSendersPage {
	s.t.Helper()
	s.expect(r, http.StatusOK)
	var page trustedSendersPage
	r.json(s.t, &page)
	return page
}

func (s *testServer) addTrustedSender(address, name string) response {
	s.t.Helper()
	return s.do("POST", "/settings/trusted-senders", map[string]string{"address": address, "name": name})
}

func TestHTTP_TrustedSendersStartsEmpty(t *testing.T) {
	s := newTestServer(t)
	s.login()
	page := s.trustedSenders(s.do("GET", "/settings/trusted-senders", nil))
	if len(page.Senders) != 0 || page.Limit != 200 {
		t.Fatalf("page = %+v", page)
	}
}

func TestHTTP_TrustedSendersAddAndRemove(t *testing.T) {
	s := newTestServer(t)
	s.login()
	want := trustedSenderEntry{Address: "news@example.com", Name: "Example News"}
	page := s.trustedSenders(s.addTrustedSender(want.Address, want.Name))
	if len(page.Senders) != 1 || page.Senders[0] != want {
		t.Fatalf("after add = %+v", page)
	}
	page = s.trustedSenders(s.do("GET", "/settings/trusted-senders", nil))
	if len(page.Senders) != 1 || page.Senders[0] != want {
		t.Fatalf("read back = %+v", page)
	}
	page = s.trustedSenders(s.do("DELETE", "/settings/trusted-senders/NEWS@example.com", nil))
	if len(page.Senders) != 0 {
		t.Fatalf("after remove = %+v", page)
	}
	// Removing what is not there changes nothing.
	page = s.trustedSenders(s.do("DELETE", "/settings/trusted-senders/news@example.com", nil))
	if len(page.Senders) != 0 {
		t.Fatalf("after second remove = %+v", page)
	}
}

func TestHTTP_TrustedSendersRemoveEncodedAddress(t *testing.T) {
	s := newTestServer(t)
	s.login()
	s.trustedSenders(s.addTrustedSender("a+news@example.com", ""))
	s.trustedSenders(s.addTrustedSender("a@example.com", ""))
	page := s.trustedSenders(s.do("DELETE", "/settings/trusted-senders/a%2Bnews%40example.com", nil))
	if len(page.Senders) != 1 || page.Senders[0].Address != "a@example.com" {
		t.Fatalf("after remove = %+v", page)
	}
}

func TestHTTP_TrustedSendersDuplicateIgnoresCase(t *testing.T) {
	s := newTestServer(t)
	s.login()
	s.trustedSenders(s.addTrustedSender("foo@example.com", ""))
	s.expectRefusal(s.addTrustedSender("Foo@Example.COM", ""), http.StatusConflict, "trusted_sender_exists")
	s.trustedSenders(s.addTrustedSender("xfoo@example.com", ""))
	page := s.trustedSenders(s.addTrustedSender("foo@example.com.evil", ""))
	if len(page.Senders) != 3 {
		t.Fatalf("senders = %+v", page.Senders)
	}
}

func TestHTTP_TrustedSendersRefusesInvalid(t *testing.T) {
	s := newTestServer(t)
	s.login()
	for _, address := range []string{
		"",
		"not an address",
		"Name <a@example.com>",
		"a@example.com, b@example.com",
		"<a@example.com>",
		strings.Repeat("a", 250) + "@example.com",
	} {
		s.expectRefusal(s.addTrustedSender(address, ""), http.StatusBadRequest, "trusted_sender_invalid")
	}
	s.expectRefusal(s.do("POST", "/settings/trusted-senders", "a@example.com"), http.StatusBadRequest, "trusted_sender_invalid")
	page := s.trustedSenders(s.do("GET", "/settings/trusted-senders", nil))
	if len(page.Senders) != 0 {
		t.Fatalf("senders = %+v", page.Senders)
	}
}

func TestHTTP_TrustedSendersCutsLongName(t *testing.T) {
	s := newTestServer(t)
	s.login()
	page := s.trustedSenders(s.addTrustedSender("long@example.com", strings.Repeat("é", 300)))
	if got := page.Senders[0].Name; got != strings.Repeat("é", 256) {
		t.Errorf("300-rune name stored as %d runes", utf8.RuneCountInString(got))
	}
	page = s.trustedSenders(s.addTrustedSender("whole@example.com", strings.Repeat("é", 256)))
	if got := page.Senders[1].Name; got != strings.Repeat("é", 256) {
		t.Errorf("256-rune name stored as %d runes", utf8.RuneCountInString(got))
	}
}

func TestHTTP_TrustedSendersRefusesWhenFull(t *testing.T) {
	s := newTestServer(t)
	s.login()
	for i := range 200 {
		s.trustedSenders(s.addTrustedSender(fmt.Sprintf("sender%d@example.com", i), ""))
	}
	s.expectRefusal(s.addTrustedSender("one-more@example.com", ""), http.StatusBadRequest, "trusted_senders_full")
	page := s.trustedSenders(s.do("GET", "/settings/trusted-senders", nil))
	if len(page.Senders) != 200 {
		t.Fatalf("%d senders, want 200", len(page.Senders))
	}
}

func TestHTTP_TrustedSendersRefusesOverByteCap(t *testing.T) {
	s := newTestServer(t)
	s.login()
	// 400 bytes a name: 200 of them take more than the byte cap.
	name := strings.Repeat("😀", 100)
	full := false
	for i := range 200 {
		r := s.addTrustedSender(fmt.Sprintf("sender%d@example.com", i), name)
		if r.status != http.StatusOK {
			s.expectRefusal(r, http.StatusBadRequest, "trusted_senders_full")
			full = true
			break
		}
	}
	if !full {
		t.Fatal("the byte cap never refused an entry")
	}
}

func TestHTTP_TrustedSendersKeepsSettingsSeparate(t *testing.T) {
	s := newTestServer(t)
	s.login()
	s.trustedSenders(s.addTrustedSender("news@example.com", "Example News"))
	r := s.do("GET", "/settings", nil)
	s.expect(r, http.StatusOK)
	if strings.Contains(string(r.body), "news@example.com") {
		t.Fatalf("settings hold the trusted sender: %s", r.body)
	}
}

// A refused entry is a full list; any other failure is the store's.
func TestHTTP_TrustedSendersStoreFailures(t *testing.T) {
	for cause, want := range map[error]string{
		fmt.Errorf("%w: too large", provider.ErrStoreRefused): "trusted_senders_full",
		errors.New("connection reset"):                        "trusted_senders_unavailable",
	} {
		s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
			return signatureErrorProvider{p, trustedSendersKey, cause}
		})
		s.login()
		status := http.StatusBadRequest
		if want == "trusted_senders_unavailable" {
			status = http.StatusBadGateway
		}
		s.expectRefusal(s.addTrustedSender("news@example.com", ""), status, want)
	}

	s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
		return trustedSendersReadErrorProvider{p}
	})
	s.login()
	s.expectRefusal(s.do("GET", "/settings/trusted-senders", nil), http.StatusBadGateway, "trusted_senders_unavailable")
	s.expectRefusal(s.addTrustedSender("news@example.com", ""), http.StatusBadGateway, "trusted_senders_unavailable")
}

type trustedSendersReadErrorProvider struct {
	provider.MailProvider
}

func (p trustedSendersReadErrorProvider) GetStore() (provider.Store, error) {
	store, err := p.MailProvider.GetStore()
	return trustedSendersReadErrorStore{store}, err
}

type trustedSendersReadErrorStore struct {
	provider.Store
}

func (s trustedSendersReadErrorStore) Get(key string, out interface{}) error {
	if key == trustedSendersKey {
		return errors.New("connection reset")
	}
	return s.Store.Get(key, out)
}
