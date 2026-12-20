package alpsbase

import (
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/migadu/alps"
)

func TestHTTP_CustomFrom(t *testing.T) {
	smtp, rec := listenRecorder(t)
	s := newTestServerWithOptions(t, smtp, alps.NewLogger(), func(o *alps.Options) {
		o.SMTP.AllowCustomFrom = true
	})
	s.login()
	s.expect(s.do("PUT", "/settings", map[string]any{"from": "Lovelace, Ada"}), http.StatusOK)

	const address = "ada.Company1@example.com"
	form := url.Values{"from": {address}, "to": {"charles@remote.test"}, "subject": {"Custom From"}, "text": {"Notes"}}
	s.expect(s.do("POST", "/messages", form), http.StatusOK)
	rec.mu.Lock()
	data, envelope := rec.data, rec.from
	rec.mu.Unlock()
	if envelope != address {
		t.Errorf("MAIL FROM %q, want %q", envelope, address)
	}
	form.Set("save_as_draft", "1")
	draft := s.savedDraft("Custom From", s.do("POST", "/messages", form))
	for _, raw := range []string{data, draft} {
		if got := fromHeader(t, raw); got.Address != address || got.Name != "Lovelace, Ada" {
			t.Errorf("From = %+v", got)
		}
	}

	var response struct {
		AllowCustomFrom bool
		Settings        Settings
	}
	r := s.do("GET", "/settings", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &response)
	if !response.AllowCustomFrom || len(response.Settings.Identities) != 0 {
		t.Errorf("custom From enabled = %v, identities = %v", response.AllowCustomFrom, response.Settings.Identities)
	}
}

func TestHTTP_CustomFromRequiresOneBareAddress(t *testing.T) {
	smtp, _ := listenRecorder(t)
	s := newTestServerWithOptions(t, smtp, alps.NewLogger(), func(o *alps.Options) {
		o.SMTP.AllowCustomFrom = true
	})
	s.login()
	for _, from := range []string{"not-an-address", "Ada <ada@work.test>", "a@work.test,b@work.test", "a@work.test\r\nBcc: b@work.test", strings.Repeat("a", 255) + "@work.test"} {
		form := sendForm()
		form.Set("from", from)
		s.expect(s.do("POST", "/messages", form), http.StatusForbidden)
		form.Set("save_as_draft", "1")
		s.expect(s.do("POST", "/messages", form), http.StatusForbidden)
	}
}
