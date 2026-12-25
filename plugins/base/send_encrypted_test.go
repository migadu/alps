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

// What cannot go out as an encrypted message is refused before anything is
// sent, and an upload it named is still there for the next try.
func TestHTTP_AMessageMarkedEncryptedIsRefusedWithAnythingReadable(t *testing.T) {
	smtpServer, rec := listenRecorder(t)
	s := newTestServerWithSMTP(t, smtpServer)
	s.login()
	notes := s.upload("notes.txt", "remember the milk")

	for name, change := range map[string]url.Values{
		"a readable text": {"text": {"See you."}},
		"an HTML body":    {"html": {"<p>See you.</p>"}},
		"an upload":       {"attachment-uuids": {notes}},
		"a draft":         {"save_as_draft": {"1"}},
	} {
		form := url.Values{
			"to":       {"charles@remote.test"},
			"subject":  {"Engines"},
			"text":     {armoredMessage},
			"pgp_mime": {"1"},
		}
		for field, value := range change {
			form[field] = value
		}
		if r := s.do("POST", "/messages", form); r.status != http.StatusBadRequest {
			t.Errorf("%s: status %d: %s", name, r.status, r.body)
		}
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
