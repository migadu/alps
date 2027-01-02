package alpsbase

import (
	"github.com/migadu/go-imap"
	"net/http"
	"testing"
)

// A search of all folders on a server without MULTISEARCH searches the
// subscribed folders and answers with the match.
func TestHTTP_AllFolderSearchWithoutMultiSearchSearchesSubscribedFolders(t *testing.T) {
	s := newIMAPTestServerWith(t, imap.CapSet{imap.CapIMAP4rev1: {}}, nil,
		"From: Charles <charles@remote.test>\r\nSubject: Your invoice\r\n"+
			"Date: Tue, 03 Jan 2006 15:04:05 +0000\r\n\r\nPlease pay.\r\n")
	s.login()
	s.expect(s.do("PUT", "/mailboxes/INBOX/subscribe", nil), http.StatusOK)

	r := s.do("GET", "/mailboxes/*?query=invoice", nil)
	s.expect(r, http.StatusOK)
	var page struct {
		Messages []struct {
			Mailbox  string
			Envelope struct{ Subject string }
		}
		Total int
	}
	r.json(t, &page)
	if len(page.Messages) != 1 || page.Total != 1 {
		t.Fatalf("found %+v (Total %d), want the one invoice", page.Messages, page.Total)
	}
	if m := page.Messages[0]; m.Mailbox != "INBOX" || m.Envelope.Subject != "Your invoice" {
		t.Errorf("found %q in %q, want %q in INBOX", m.Envelope.Subject, m.Mailbox, "Your invoice")
	}
}
