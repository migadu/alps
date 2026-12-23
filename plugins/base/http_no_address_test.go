package alpsbase

import (
	"net/http"
	"net/url"
	"strings"
	"testing"
)

// A bare login that nothing completes is no address to send from. A send from
// the account is refused for its sender, which the composer puts to the user
// beside the From row, and not as a failure of the server's. No mail server is
// asked. From an address the user picks, the message goes.
func TestHTTP_AnAccountWithoutAnAddressIsAskedForASender(t *testing.T) {
	for _, name := range []string{"", "Ada Lovelace"} {
		t.Run("display name "+name, func(t *testing.T) {
			smtpServer, rec := listenRecorder(t)
			s := newBareLoginServer(t, smtpServer, "")
			s.expect(s.do("PUT", "/settings", map[string]any{
				"from":       name,
				"identities": []map[string]string{{"address": "ada@example.com"}},
			}), http.StatusOK)

			form := url.Values{"to": {"charles@remote.test"}, "subject": {"Notes"}, "text": {"See you."}}
			for _, from := range []string{"", "ada"} {
				form.Set("from", from)
				r := s.do("POST", "/messages", form, "X-Alps-Account", "ada")
				s.expect(r, http.StatusForbidden)
				var refusal struct{ Code, Error string }
				r.json(t, &refusal)
				if refusal.Code != "sender_not_allowed" || !strings.Contains(refusal.Error, "no email address") {
					t.Errorf("from %q: %+v", from, refusal)
				}
			}
			rec.mu.Lock()
			if rec.from != "" || rec.data != "" {
				t.Errorf("a refused message reached the submission server, from %q", rec.from)
			}
			rec.mu.Unlock()

			form.Set("from", "ada@example.com")
			s.expect(s.do("POST", "/messages", form, "X-Alps-Account", "ada"), http.StatusOK)
			rec.mu.Lock()
			defer rec.mu.Unlock()
			if rec.from != "ada@example.com" {
				t.Errorf("MAIL FROM %q", rec.from)
			}
		})
	}
}

// What the user wrote is kept all the same: the draft is stored without a
// From. Every save used to fail, and the composer tried again every few
// seconds for as long as it was open. A draft from an address the user picked
// names it.
func TestHTTP_ADraftNeedsNoSender(t *testing.T) {
	s := newBareLoginServer(t, "smtp://127.0.0.1:1", "")
	s.expect(s.do("PUT", "/settings", map[string]any{
		"from":       "Ada Lovelace",
		"identities": []map[string]string{{"address": "ada@example.com"}},
	}), http.StatusOK)

	form := url.Values{
		"to": {"charles@remote.test"}, "bcc": {"mary@remote.test"},
		"subject": {"Notes"}, "text": {"See you."}, "save_as_draft": {"1"},
	}
	save := func() string {
		t.Helper()
		r := s.do("POST", "/messages", form, "X-Alps-Account", "ada")
		s.expect(r, http.StatusOK)
		var saved struct {
			UID     string `json:"draft_uid"`
			Mailbox string `json:"draft_mailbox"`
		}
		r.json(t, &saved)
		if saved.UID == "" {
			t.Fatalf("no draft: %s", r.body)
		}
		s.expect(s.do("GET", "/mailboxes/"+url.PathEscape(saved.Mailbox), nil), http.StatusOK)
		return s.rawMessage(saved.Mailbox, saved.UID)
	}

	raw := save()
	header, _, _ := strings.Cut(raw, "\r\n\r\n")
	for _, want := range []string{"To: <charles@remote.test>", "Bcc: <mary@remote.test>", "Subject: Notes"} {
		if !strings.Contains(header, want) {
			t.Errorf("the draft has no %q:\n%s", want, header)
		}
	}
	if strings.Contains("\r\n"+header, "\r\nFrom:") {
		t.Errorf("the draft has a From:\n%s", header)
	}

	form.Set("from", "ada@example.com")
	if addr, err := fromOf(save()); err != nil || addr.Address != "ada@example.com" || addr.Name != "Ada Lovelace" {
		t.Errorf("From %+v, %v", addr, err)
	}
}
