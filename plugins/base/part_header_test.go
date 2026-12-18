package alpsbase

import (
	"net/http"
	"strings"
	"testing"

	"github.com/migadu/alps/provider/providertest"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
)

// The transfer encoding of a message that is one HTML part is undone, and its
// charset read, whatever the server answers for that part's MIME header. The
// body was shown with its `=09` and `=3D` where the answer held no fields.
func TestHTTP_AnHTMLOnlyMessageIsDecodedWithoutAMIMEHeader(t *testing.T) {
	const message = "From: Oracle <news@remote.test>\r\nTo: " + testUser + "\r\nSubject: Verification\r\n" +
		"MIME-version: 1.0\r\nContent-type: text/html;charset=ISO-8859-1\r\nContent-transfer-encoding: quoted-printable\r\n\r\n" +
		"<html><body style=3D\"margin:0\">\r\n=09<p>caf=E9, on one =\r\nline</p>\r\n</body></html>\r\n"
	const want = "<html><body style=\"margin:0\">\r\n\t<p>caf\u00e9, on one line</p>\r\n</body></html>\r\n"

	for name, header := range map[string]string{"a blank line": "\r\n", "nothing": ""} {
		t.Run(name, func(t *testing.T) {
			s := newIMAPTestServerWith(t, imap.CapSet{imap.CapIMAP4rev1: {}},
				func(session imapserver.Session) imapserver.Session {
					return providertest.MIMEHeaderSession{Session: session, Message: message, Header: header}
				}, message)
			s.login()

			r := s.do("GET", "/mailboxes/INBOX/messages/1?view=html", nil)
			s.expect(r, http.StatusOK)
			var opened struct{ Body *string }
			r.json(t, &opened)
			if opened.Body == nil || *opened.Body != want {
				got := "none"
				if opened.Body != nil {
					got = *opened.Body
				}
				t.Errorf("the reader is given the body %q, want %q", got, want)
			}

			r = s.do("GET", "/mailboxes/INBOX/messages/1/raw?part=1&text=1", nil)
			s.expect(r, http.StatusOK)
			if string(r.body) != want {
				t.Errorf("the part reads %q, want %q", r.body, want)
			}
			if got := r.header.Get("Content-Type"); !strings.HasPrefix(got, "text/html") {
				t.Errorf("the part is served as %q", got)
			}
		})
	}
}
