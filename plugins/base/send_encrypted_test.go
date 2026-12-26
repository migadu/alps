package alpsbase

import (
	"net/http"
	"net/url"
	"strings"
	"testing"
)

// The browser encrypts a message and the server puts the envelope of PGP/MIME
// around it, for the recipient and for the copy in Sent alike.
func TestHTTP_AnEncryptedMessageIsSentAndFiledAsPGPMIME(t *testing.T) {
	smtpServer, rec := listenRecorder(t)
	s := newTestServerWithSMTP(t, smtpServer)
	s.login()

	s.expect(s.do("POST", "/messages", url.Values{
		"to":       {"charles@remote.test"},
		"subject":  {"Engines"},
		"text":     {armoredMessage},
		"html":     {""},
		"pgp_mime": {"1"},
	}), http.StatusOK)

	rec.mu.Lock()
	sent := rec.data
	rec.mu.Unlock()
	filed := s.mailbox("Sent").Messages
	if len(filed) != 1 {
		t.Fatalf("Sent holds %d messages", len(filed))
	}
	r := s.do("GET", "/mailboxes/Sent/messages/"+filed[0].UID+"/raw", nil)
	s.expect(r, http.StatusOK)

	for what, raw := range map[string]string{"sent": sent, "filed": string(r.body)} {
		if got := structure(t, raw); got != "multipart/encrypted[application/pgp-encrypted application/octet-stream;inline]" {
			t.Errorf("%s: structure = %s", what, got)
		}
		if !strings.Contains(raw, "wcBMA0ZZ") {
			t.Errorf("%s: the encrypted message is not in it:\n%s", what, raw)
		}
	}
}

// A draft written with the lock on is stored as the message will be sent, with
// the headers a draft keeps, and replaces the one before it.
func TestHTTP_AnEncryptedDraftIsStoredAsPGPMIME(t *testing.T) {
	s := newTestServer(t)
	s.login()
	form := url.Values{
		"to":            {"charles@remote.test"},
		"bcc":           {"ada@remote.test"},
		"subject":       {"Engines"},
		"text":          {"See you at noon."},
		"in_reply_to":   {"<question@remote.test>"},
		"save_as_draft": {"1"},
	}
	readable := s.saveDraft(form)

	form.Set("text", armoredMessage)
	form.Set("html", "")
	form.Set("pgp_mime", "1")
	form.Set("draft_uid", readable.UID)
	form.Set("draft_mailbox", readable.Mailbox)
	encrypted := s.saveDraft(form)

	stored := s.mailbox("Drafts").Messages
	if len(stored) != 1 || stored[0].UID != encrypted.UID {
		t.Fatalf("Drafts holds %+v, want only %s", stored, encrypted.UID)
	}
	raw := s.rawMessage("Drafts", encrypted.UID)
	if got := structure(t, raw); got != "multipart/encrypted[application/pgp-encrypted application/octet-stream;inline]" {
		t.Errorf("structure = %s", got)
	}
	for _, want := range []string{"wcBMA0ZZ", "Bcc: <ada@remote.test>", "In-Reply-To: <question@remote.test>", "Subject: Engines"} {
		if !strings.Contains(raw, want) {
			t.Errorf("the draft has no %q:\n%s", want, raw)
		}
	}
	if strings.Contains(raw, "noon") {
		t.Errorf("the draft is readable:\n%s", raw)
	}
}

// What cannot go out as an encrypted message is refused before anything is
// sent or stored, and an upload it named is still there for the next try.
func TestHTTP_AMessageMarkedEncryptedIsRefusedWithAnythingReadable(t *testing.T) {
	smtpServer, rec := listenRecorder(t)
	s := newTestServerWithSMTP(t, smtpServer)
	s.login()
	notes := s.upload("notes.txt", "remember the milk")

	for name, change := range map[string]url.Values{
		"a readable text": {"text": {"See you."}},
		"an HTML body":    {"html": {"<p>See you.</p>"}},
		"an upload":       {"attachment-uuids": {notes}},
	} {
		for _, draft := range []string{"", "1"} {
			form := url.Values{
				"to":            {"charles@remote.test"},
				"subject":       {"Engines"},
				"text":          {armoredMessage},
				"pgp_mime":      {"1"},
				"save_as_draft": {draft},
			}
			for field, value := range change {
				form[field] = value
			}
			if r := s.do("POST", "/messages", form); r.status != http.StatusBadRequest {
				t.Errorf("%s, save_as_draft %q: status %d: %s", name, draft, r.status, r.body)
			}
		}
	}
	s.saveDraft(url.Values{"subject": {"Notes"}, "text": {"See you."}})
	if drafts := s.mailbox("Drafts").Messages; len(drafts) != 1 {
		t.Errorf("Drafts holds %d messages, so a refused one was stored", len(drafts))
	}
	rec.mu.Lock()
	data := rec.data
	rec.mu.Unlock()
	if data != "" {
		t.Errorf("a refused message was sent:\n%s", data)
	}

	s.expect(s.do("POST", "/messages", url.Values{
		"to":               {"charles@remote.test"},
		"subject":          {"Notes"},
		"text":             {"See you."},
		"attachment-uuids": {notes},
	}), http.StatusOK)
}
