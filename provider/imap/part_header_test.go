package imap

import (
	"bufio"
	"bytes"
	"io"
	"strings"
	"testing"

	"github.com/emersion/go-message/textproto"
	"github.com/migadu/alps/provider/providertest"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
)

// scan is a message that is one attachment, with no multipart around it.
const scan = "From: Scanner <scanner@example.test>\r\nSubject: Scan\r\nMIME-Version: 1.0\r\n" +
	"Content-Type: application/pdf; name=\"scan.pdf\"\r\nContent-Disposition: attachment; filename=\"scan.pdf\"\r\n" +
	"Content-Transfer-Encoding: base64\r\n\r\nJVBERg==\r\n"

// Every read of a part gives its type, file name and transfer encoding with
// it, from the message's structure where the server omits some or all MIME fields
// for the part. Without them the attachment was served, and carried into a forward,
// as base64 text.
func TestAPartWithoutAMIMEHeaderIsDescribedByTheStructure(t *testing.T) {
	for name, answered := range map[string]string{
		"a blank line":             "\r\n",
		"nothing":                  "",
		"only disposition missing": "Content-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n",
	} {
		t.Run(name, func(t *testing.T) {
			p := memIMAP(t, &memServer{wrap: func(session imapserver.Session) imapserver.Session {
				return providertest.MIMEHeaderSession{Session: session, Message: scan, Header: answered}
			}}, scan)

			described := func(read string, header, body []byte) {
				t.Helper()
				for field, want := range map[string]string{
					"Content-Type": "application/pdf", "Content-Disposition": "scan.pdf", "Content-Transfer-Encoding": "base64",
				} {
					if !strings.Contains(headerField(t, header, field), want) {
						t.Errorf("%s: header %q has no %s of %s", read, header, field, want)
					}
				}
				if got := strings.TrimSpace(string(body)); got != "JVBERg==" {
					t.Errorf("%s: body %q", read, got)
				}
			}

			_, header, body, err := p.GetMessagePartRaw("INBOX", IMAPUID(1), []int{1}, 0)
			if err != nil {
				t.Fatal(err)
			}
			described("GetMessagePartRaw", header, body)

			headers, bodies, err := p.GetMessagePartsRaw("INBOX", IMAPUID(1), [][]int{{1}})
			if err != nil {
				t.Fatal(err)
			}
			described("GetMessagePartsRaw", headers[0], bodies[0])

			_, part, header, body, err := p.GetMessagePartWithData("INBOX", IMAPUID(1), []int{1})
			if err != nil {
				t.Fatal(err)
			}
			described("GetMessagePartWithData", header, body)
			if decoded, err := io.ReadAll(part.Body); err != nil || string(decoded) != "%PDF" {
				t.Errorf("the part decodes to %q, %v", decoded, err)
			}
		})
	}
}

// What a part's own MIME header says stands, and a field it leaves out is
// added beside it.
func TestAPartsOwnMIMEHeaderIsKept(t *testing.T) {
	structure := &imap.BodyStructureSinglePart{
		Type: "TEXT", Subtype: "HTML", Params: map[string]string{"charset": "utf-8"}, Encoding: "QUOTED-PRINTABLE",
	}
	const whole = "Content-Type: text/plain; charset=iso-8859-1\r\nContent-Transfer-Encoding: base64\r\n\r\n"
	if got := string(partHeader([]byte(whole), structure, []int{1})); got != whole {
		t.Errorf("a whole header became %q", got)
	}
	got := partHeader([]byte("Content-Type: text/plain\r\n\r\n"), structure, []int{1})
	if contentType := headerField(t, got, "Content-Type"); contentType != "text/plain" {
		t.Errorf("Content-Type became %q", contentType)
	}
	if encoding := headerField(t, got, "Content-Transfer-Encoding"); !strings.EqualFold(encoding, "quoted-printable") {
		t.Errorf("Content-Transfer-Encoding is %q", encoding)
	}
}

func headerField(t *testing.T, header []byte, field string) string {
	t.Helper()
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(header)))
	if err != nil {
		t.Fatalf("header %q: %v", header, err)
	}
	return h.Get(field)
}
