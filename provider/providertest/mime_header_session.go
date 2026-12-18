package providertest

import (
	"context"
	"strings"

	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
)

// MIMEHeaderSession is a session on a mailbox holding Message alone, whose
// server answers Header for the MIME header of every part. A message that is
// not a multipart has its one part's fields in its own header, and RFC 3501
// does not say that BODY[1.MIME] repeats them. The rest is answered as it is
// stored, the part's type and transfer encoding in the structure among it.
type MIMEHeaderSession struct {
	imapserver.Session
	Message, Header string
}

// Fetch answers a FETCH that asks for a MIME header, and passes on the rest.
func (s MIMEHeaderSession) Fetch(ctx context.Context, w *imapserver.FetchWriter, numSet imap.NumSet, options *imap.FetchOptions) error {
	asksMIME := false
	for _, section := range options.BodySection {
		asksMIME = asksMIME || section.Specifier == imap.PartSpecifierMIME
	}
	if !asksMIME {
		return s.Session.Fetch(ctx, w, numSet, options)
	}
	m := w.CreateMessage(1)
	m.WriteUID(1)
	if options.Flags {
		m.WriteFlags(nil)
	}
	if options.BodyStructure != nil {
		m.WriteBodyStructure(imapserver.ExtractBodyStructure(strings.NewReader(s.Message)))
	}
	for _, section := range options.BodySection {
		data := []byte(s.Header)
		if section.Specifier != imap.PartSpecifierMIME {
			data = imapserver.ExtractBodySection(strings.NewReader(s.Message), section)
		}
		body := m.WriteBodySection(section, int64(len(data)))
		if _, err := body.Write(data); err != nil {
			return err
		}
		if err := body.Close(); err != nil {
			return err
		}
	}
	return m.Close()
}
