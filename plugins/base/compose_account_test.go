package alpsbase

import (
	"net/http"
	"net/url"
	"testing"
)

func TestComposeRequiresTheAccountThatOpenedTheMessage(t *testing.T) {
	smtpServer, rec := listenRecorder(t)
	s := newTestServerWithSMTP(t, smtpServer)
	s.login()
	for _, account := range []string{"", "other@example.com"} {
		for _, draft := range []string{"", "1"} {
			form := url.Values{"to": {"recipient@example.test"}, "text": {"Notes"}, "save_as_draft": {draft}}
			r := s.do("POST", "/messages", form, "X-Alps-Account", account)
			s.expect(r, http.StatusConflict)
			var answer struct{ Code string }
			r.json(t, &answer)
			if answer.Code != "account_changed" {
				t.Fatalf("account %q, draft %q: %s", account, draft, r.body)
			}
		}
	}
	rec.mu.Lock()
	defer rec.mu.Unlock()
	if rec.from != "" || rec.data != "" {
		t.Fatal("a refused send reached SMTP")
	}
}
