package alpsbase

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-message"
	"github.com/emersion/go-message/mail"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
	"github.com/migadu/go-smtp"
)

type Attachment interface {
	MIMEType() (string, map[string]string)
	Filename() string
	Open() (io.ReadCloser, error)
}

type formAttachment struct {
	*multipart.FileHeader
	CID string
}

func (att *formAttachment) ContentID() string { return att.CID }
func (att *formAttachment) IsInline() bool    { return att.CID != "" }

func (att *formAttachment) Open() (io.ReadCloser, error) {
	return att.FileHeader.Open()
}

func (att *formAttachment) MIMEType() (string, map[string]string) {
	t, params, _ := mime.ParseMediaType(att.FileHeader.Header.Get("Content-Type"))
	return t, params
}

func (att *formAttachment) Filename() string {
	return att.FileHeader.Filename
}

type imapAttachment struct {
	Mailbox string
	Uid     string
	Node    *IMAPPartNode

	Body []byte

	// The part's Content-ID in the message it is carried from, without angle
	// brackets, and whether it was part of that message's body there. An HTML
	// body names such a part by cid:, so it must arrive under the same ID.
	CID    string
	Inline bool
}

func (att *imapAttachment) ContentID() string {
	return att.CID
}

func (att *imapAttachment) IsInline() bool {
	return att.Inline
}

func (att *imapAttachment) Open() (io.ReadCloser, error) {
	if att.Body == nil {
		return nil, fmt.Errorf("IMAP attachment has not been pre-fetched")
	}
	return io.NopCloser(bytes.NewReader(att.Body)), nil
}

func (att *imapAttachment) MIMEType() (string, map[string]string) {
	return att.Node.MIMEType, att.Node.Params
}

func (att *imapAttachment) Filename() string {
	return att.Node.Filename
}

type OutgoingMessage struct {
	From        string // empty only in a draft: see asStored
	To          []string
	Cc          []string
	Bcc         []string
	Subject     string
	MessageID   string
	InReplyTo   string
	References  string // the conversation before the message InReplyTo names
	ReplyTo     string
	Text        string
	HTML        string
	Attachments []Attachment

	// PGPMIME says that Text is an armored OpenPGP message holding a whole
	// MIME entity, which the browser encrypted: the message is written as
	// PGP/MIME (RFC 3156). See checkPGPMIME for what it cannot carry beside it.
	PGPMIME bool
}

// partPaths is where WriteTo puts each of msg.Attachments, in the same order:
// the part path IMAP numbers it by in the message written. The body is the
// first part and the files follow it. With images the body is a
// multipart/related, the text and the HTML first and the images after them,
// and without files that is the whole message.
func (msg *OutgoingMessage) partPaths() []string {
	paths := make([]string, len(msg.Attachments))
	var images, files []int
	for i, att := range msg.Attachments {
		if msg.HTML != "" && embedded(att) {
			images = append(images, i)
		} else {
			files = append(files, i)
		}
	}
	related := "1."
	if len(files) == 0 {
		related = ""
	}
	for n, i := range images {
		paths[i] = related + strconv.Itoa(n+2)
	}
	for n, i := range files {
		paths[i] = strconv.Itoa(n + 2)
	}
	return paths
}

// writtenStructure is the structure of the message msg writes, as an IMAP
// server that stored it would give it: its parts are at the paths partPaths
// says.
func writtenStructure(msg provider.OutgoingMessageWriter) (imap.BodyStructure, error) {
	var written bytes.Buffer
	if _, err := msg.WriteTo(&written); err != nil {
		return nil, err
	}
	return imapserver.ExtractBodyStructure(&written), nil
}

// countingWriter wraps an io.Writer and counts bytes written
type countingWriter struct {
	w io.Writer
	n int64
}

func (cw *countingWriter) Write(p []byte) (n int, err error) {
	n, err = cw.w.Write(p)
	cw.n += int64(n)
	return
}

func (msg *OutgoingMessage) ToString() string {
	return strings.Join(msg.To, ", ")
}

// contentID is the Content-ID an attachment has to keep, if it has one. The
// ID is read from another message, so one that could not be written back as
// a msg-id — whitespace, brackets, anything outside printable ASCII — is
// dropped rather than let into a header.
func contentID(att Attachment) string {
	c, ok := att.(interface{ ContentID() string })
	if !ok {
		return ""
	}
	id := c.ContentID()
	if id == "" || len(id) > 998 {
		return ""
	}
	for _, r := range id {
		if r <= ' ' || r > '~' || r == '<' || r == '>' {
			return ""
		}
	}
	return id
}

func setContentID(h *message.Header, att Attachment) {
	if id := contentID(att); id != "" {
		h.Set("Content-Id", "<"+id+">")
	}
}

// embedded reports whether att is one of the HTML body's own images rather
// than a file: carried inline, under a Content-ID the body refers to.
func embedded(att Attachment) bool {
	i, ok := att.(interface{ IsInline() bool })
	return ok && i.IsInline() && contentID(att) != ""
}

func writeAttachment(mw *mail.Writer, att Attachment) error {
	var h mail.AttachmentHeader
	t, params := att.MIMEType()
	h.SetContentType(t, params)
	h.SetFilename(att.Filename())
	setContentID(&h.Header, att)

	aw, err := mw.CreateAttachment(h)
	if err != nil {
		return fmt.Errorf("failed to create attachment: %v", err)
	}
	defer aw.Close()

	f, err := att.Open()
	if err != nil {
		return fmt.Errorf("failed to open attachment: %v", err)
	}
	defer f.Close()

	if _, err := io.Copy(aw, f); err != nil {
		return fmt.Errorf("failed to write attachment: %v", err)
	}

	if err := f.Close(); err != nil {
		return fmt.Errorf("failed to close attachment: %v", err)
	}
	if err := aw.Close(); err != nil {
		return fmt.Errorf("failed to close attachment writer: %v", err)
	}

	return nil
}

func prepareAddressList(addresses []string) ([]*mail.Address, error) {
	l := make([]*mail.Address, len(addresses))
	for i, rcpt := range addresses {
		addr, err := mail.ParseAddress(rcpt)
		if err != nil {
			return nil, err
		}
		l[i] = addr
	}

	return l, nil
}

// mailboxAddress formats an addr-spec without a display name or surrounding
// angle brackets. ParseAddress's Address is unquoted, but a local part holding
// spaces or specials still needs a quoted string in the SMTP envelope.
func mailboxAddress(addr *mail.Address) string {
	formatted := (&mail.Address{Address: addr.Address}).String()
	return strings.TrimSuffix(strings.TrimPrefix(formatted, "<"), ">")
}

// maxReferences bounds the References a reply carries. RFC 5322 lets a long
// chain be shortened; the first ID, the conversation's root, is kept.
const maxReferences = 20

// replyHeaders returns the message a reply answers and its References: the
// conversation before that message, then the message itself. The composer
// sends IDs bare, as the envelope gives them, and they are written back with
// their angle brackets; without them a server cannot read In-Reply-To at all,
// and the reply is lost to threading, here and in the recipient's client.
func replyHeaders(inReplyTo, references string) (string, []string) {
	parents := provider.MessageIDs(inReplyTo)
	if len(parents) == 0 {
		return "", nil
	}
	parent := parents[0]
	var refs []string
	for _, id := range provider.MessageIDs(references) {
		if id != parent {
			refs = append(refs, id)
		}
	}
	refs = append(refs, parent)
	if len(refs) > maxReferences {
		refs = append(refs[:1], refs[len(refs)-maxReferences+1:]...)
	}
	return parent, refs
}

// WriteTo writes the message as it is sent: without its Bcc, which the
// recipients must not see. The Bcc recipients have it from the SMTP envelope
// (see sendMessage).
func (msg *OutgoingMessage) WriteTo(w io.Writer) (int64, error) {
	return msg.write(w, false)
}

// asStored is the message as the user's own Drafts and Sent store it: with
// its Bcc. Stored without it, a draft reopened from Drafts, on another device
// or after a reload, had none, and was sent without the Bcc recipients the
// user had added; and nothing in Sent said whom a message was blind-copied to.
// A draft may have no From, where the account has no address to name there.
func (msg *OutgoingMessage) asStored() provider.OutgoingMessageWriter {
	return storedMessage{msg}
}

type storedMessage struct{ msg *OutgoingMessage }

func (s storedMessage) WriteTo(w io.Writer) (int64, error) {
	return s.msg.write(w, true)
}

func (msg *OutgoingMessage) write(w io.Writer, stored bool) (int64, error) {
	var from []*mail.Address
	if msg.From != "" || !stored {
		fromAddr, err := mail.ParseAddress(msg.From)
		if err != nil {
			return 0, err
		}
		from = []*mail.Address{fromAddr}
	}

	to, err := prepareAddressList(msg.To)
	if err != nil {
		return 0, err
	}

	cc, err := prepareAddressList(msg.Cc)
	if err != nil {
		return 0, err
	}

	var h mail.Header
	h.SetDate(time.Now())
	h.SetAddressList("From", from)
	h.SetAddressList("To", to)
	h.SetAddressList("Cc", cc)
	if stored {
		bcc, err := prepareAddressList(msg.Bcc)
		if err != nil {
			return 0, err
		}
		h.SetAddressList("Bcc", bcc)
	}
	if msg.Subject != "" {
		h.SetText("Subject", msg.Subject)
	}
	if parent, refs := replyHeaders(msg.InReplyTo, msg.References); parent != "" {
		h.SetMsgIDList("In-Reply-To", []string{parent})
		h.SetMsgIDList("References", refs)
	}
	replyTo, err := replyToAddress(msg.ReplyTo)
	if err != nil {
		return 0, err
	}
	if replyTo != nil {
		h.SetAddressList("Reply-To", []*mail.Address{replyTo})
	}

	h.Set("Message-Id", msg.MessageID)
	if msg.MessageID == "" {
		panic(fmt.Errorf("attempting to send message without message ID"))
	}

	// Use a counting writer to track bytes written
	cw := &countingWriter{w: w}

	if msg.PGPMIME {
		if err := msg.writePGPMIME(cw, h); err != nil {
			return cw.n, err
		}
		return cw.n, nil
	}

	hasHTML := msg.HTML != ""

	if len(msg.Attachments) == 0 && !hasHTML {
		h.Set("Content-Type", "text/plain; charset=utf-8")
		// Sets quoted-printable: see writeTextPart.
		mw, err := mail.CreateSingleInlineWriter(cw, h)
		if err != nil {
			return cw.n, fmt.Errorf("failed to create mail writer: %v", err)
		}

		if _, err := io.WriteString(mw, msg.Text); err != nil {
			return cw.n, fmt.Errorf("failed to write text part: %v", err)
		}

		if err := mw.Close(); err != nil {
			return cw.n, fmt.Errorf("failed to close mail writer: %v", err)
		}

		return cw.n, nil
	}

	if len(msg.Attachments) == 0 && hasHTML {
		h.Set("Content-Type", "multipart/alternative")
		mw, err := message.CreateWriter(cw, h.Header)
		if err != nil {
			return cw.n, fmt.Errorf("failed to create mail writer: %v", err)
		}

		if err := writeTextPart(mw, "text/plain", msg.Text); err != nil {
			return cw.n, err
		}
		if err := writeTextPart(mw, "text/html", msg.HTML); err != nil {
			return cw.n, err
		}

		if err := mw.Close(); err != nil {
			return cw.n, fmt.Errorf("failed to close mail writer: %v", err)
		}

		return cw.n, nil
	}

	var images, files []Attachment
	for _, att := range msg.Attachments {
		if hasHTML && embedded(att) {
			images = append(images, att)
		} else {
			files = append(files, att)
		}
	}
	if len(images) > 0 {
		if err := msg.writeRelated(cw, h, images, files); err != nil {
			return cw.n, err
		}
		return cw.n, nil
	}

	mw, err := mail.CreateWriter(cw, h)
	if err != nil {
		return cw.n, fmt.Errorf("failed to create mail writer: %v", err)
	}

	if hasHTML {
		iw, err := mw.CreateInline()
		if err != nil {
			return cw.n, fmt.Errorf("failed to create inline writer: %v", err)
		}

		var textHeader mail.InlineHeader
		textHeader.Set("Content-Type", "text/plain; charset=utf-8")
		tw, err := iw.CreatePart(textHeader)
		if err != nil {
			return cw.n, fmt.Errorf("failed to create text part: %v", err)
		}
		if _, err := io.WriteString(tw, msg.Text); err != nil {
			return cw.n, fmt.Errorf("failed to write text part: %v", err)
		}
		if err := tw.Close(); err != nil {
			return cw.n, fmt.Errorf("failed to close text part: %v", err)
		}

		var htmlHeader mail.InlineHeader
		htmlHeader.Set("Content-Type", "text/html; charset=utf-8")
		hw, err := iw.CreatePart(htmlHeader)
		if err != nil {
			return cw.n, fmt.Errorf("failed to create html part: %v", err)
		}
		if _, err := io.WriteString(hw, msg.HTML); err != nil {
			return cw.n, fmt.Errorf("failed to write html part: %v", err)
		}
		if err := hw.Close(); err != nil {
			return cw.n, fmt.Errorf("failed to close html part: %v", err)
		}

		if err := iw.Close(); err != nil {
			return cw.n, fmt.Errorf("failed to close inline writer: %v", err)
		}
	} else {
		var th mail.InlineHeader
		th.Set("Content-Type", "text/plain; charset=utf-8")

		tw, err := mw.CreateSingleInline(th)
		if err != nil {
			return cw.n, fmt.Errorf("failed to create text part: %v", err)
		}

		if _, err := io.WriteString(tw, msg.Text); err != nil {
			return cw.n, fmt.Errorf("failed to write text part: %v", err)
		}

		if err := tw.Close(); err != nil {
			return cw.n, fmt.Errorf("failed to close text part: %v", err)
		}
	}

	for _, att := range files {
		if err := writeAttachment(mw, att); err != nil {
			return cw.n, err
		}
	}

	if err := mw.Close(); err != nil {
		return cw.n, fmt.Errorf("failed to close mail writer: %v", err)
	}

	return cw.n, nil
}

// writeRelated writes an HTML message whose body shows images of its own:
//
//	multipart/mixed              (only when there are files as well)
//	  multipart/related
//	    multipart/alternative    text, then HTML
//	    image …                  inline, under the Content-ID the HTML names
//	  file …
//
// The images sit beside the HTML that refers to them, where a client looks a
// cid: reference up, and are not offered as files the sender attached.
func (msg *OutgoingMessage) writeRelated(w io.Writer, h mail.Header, images, files []Attachment) error {
	var relatedHeader message.Header
	relatedHeader.SetContentType("multipart/related", map[string]string{"type": "multipart/alternative"})

	var root, related *message.Writer
	var err error
	if len(files) == 0 {
		h.SetContentType("multipart/related", map[string]string{"type": "multipart/alternative"})
		if root, err = message.CreateWriter(w, h.Header); err != nil {
			return fmt.Errorf("failed to create mail writer: %v", err)
		}
		related = root
	} else {
		h.SetContentType("multipart/mixed", nil)
		if root, err = message.CreateWriter(w, h.Header); err != nil {
			return fmt.Errorf("failed to create mail writer: %v", err)
		}
		if related, err = root.CreatePart(relatedHeader); err != nil {
			return fmt.Errorf("failed to create related part: %v", err)
		}
	}

	var altHeader message.Header
	altHeader.SetContentType("multipart/alternative", nil)
	alt, err := related.CreatePart(altHeader)
	if err != nil {
		return fmt.Errorf("failed to create alternative part: %v", err)
	}
	if err := writeTextPart(alt, "text/plain", msg.Text); err != nil {
		return err
	}
	if err := writeTextPart(alt, "text/html", msg.HTML); err != nil {
		return err
	}
	if err := alt.Close(); err != nil {
		return fmt.Errorf("failed to close alternative part: %v", err)
	}

	for _, att := range images {
		if err := writeBinaryPart(related, att, "inline"); err != nil {
			return err
		}
	}
	if related != root {
		if err := related.Close(); err != nil {
			return fmt.Errorf("failed to close related part: %v", err)
		}
	}

	for _, att := range files {
		if err := writeBinaryPart(root, att, "attachment"); err != nil {
			return err
		}
	}
	if err := root.Close(); err != nil {
		return fmt.Errorf("failed to close mail writer: %v", err)
	}
	return nil
}

const (
	pgpMessageStart = "-----BEGIN PGP MESSAGE-----"
	pgpMessageEnd   = "-----END PGP MESSAGE-----"
)

var errNotPGPMIME = errors.New("an encrypted message holds one armored OpenPGP message, and nothing beside it")

// checkPGPMIME refuses a message marked as encrypted that would carry
// anything readable: a body beside the encrypted one, a file, or text around
// the armored block. Armor is short lines of ASCII, so it needs no encoding of
// its own; a line that is neither is not armor.
func (msg *OutgoingMessage) checkPGPMIME() error {
	text := strings.TrimSpace(msg.Text)
	if msg.HTML != "" || len(msg.Attachments) > 0 ||
		strings.Count(text, "-----BEGIN ") != 1 || strings.Count(text, "-----END ") != 1 {
		return errNotPGPMIME
	}
	var first, last string
	lines := 0
	for line := range strings.Lines(text) {
		line = strings.TrimSuffix(strings.TrimSuffix(line, "\n"), "\r")
		if len(line) > 998 {
			return errNotPGPMIME
		}
		for _, c := range []byte(line) {
			if c != '\t' && (c < ' ' || c > '~') {
				return errNotPGPMIME
			}
		}
		if lines == 0 {
			first = line
		}
		last = line
		lines++
	}
	if lines < 2 || first != pgpMessageStart || last != pgpMessageEnd {
		return errNotPGPMIME
	}
	return nil
}

// writePGPMIME writes an encrypted message as RFC 3156 lays it out:
//
//	multipart/encrypted
//	  application/pgp-encrypted   the version of the format, always 1
//	  application/octet-stream    the armored message
//
// The recipient's client decrypts the second part to a MIME entity, which says
// what its content is. The names and descriptions are for a client that knows
// nothing of PGP/MIME, and lists the two parts as files.
func (msg *OutgoingMessage) writePGPMIME(w io.Writer, h mail.Header) error {
	if err := msg.checkPGPMIME(); err != nil {
		return err
	}
	h.SetContentType("multipart/encrypted", map[string]string{"protocol": "application/pgp-encrypted"})
	mw, err := message.CreateWriter(w, h.Header)
	if err != nil {
		return fmt.Errorf("failed to create mail writer: %v", err)
	}

	var version message.Header
	version.SetContentType("application/pgp-encrypted", nil)
	version.Set("Content-Description", "PGP/MIME version identification")
	if err := writeASCIIPart(mw, version, "Version: 1\r\n"); err != nil {
		return err
	}

	// The browser's form gives CRLF line breaks and other callers may not.
	armored := strings.ReplaceAll(strings.TrimSpace(msg.Text), "\r\n", "\n")
	armored = strings.ReplaceAll(armored, "\n", "\r\n") + "\r\n"
	var encrypted message.Header
	encrypted.SetContentType("application/octet-stream", map[string]string{"name": "encrypted.asc"})
	encrypted.SetContentDisposition("inline", map[string]string{"filename": "encrypted.asc"})
	encrypted.Set("Content-Description", "OpenPGP encrypted message")
	if err := writeASCIIPart(mw, encrypted, armored); err != nil {
		return err
	}

	if err := mw.Close(); err != nil {
		return fmt.Errorf("failed to close mail writer: %v", err)
	}
	return nil
}

// writeASCIIPart writes a part whose body is short lines of ASCII, as it is.
func writeASCIIPart(parent *message.Writer, h message.Header, body string) error {
	pw, err := parent.CreatePart(h)
	if err != nil {
		return fmt.Errorf("failed to create part: %v", err)
	}
	if _, err := io.WriteString(pw, body); err != nil {
		return fmt.Errorf("failed to write part: %v", err)
	}
	if err := pw.Close(); err != nil {
		return fmt.Errorf("failed to close part: %v", err)
	}
	return nil
}

// writeTextPart writes a body as quoted-printable, which keeps every line under
// RFC 5322's 998 octets. Without an encoding go-message writes the body as it
// is, and a composer's HTML is often one long line: a relay that enforces the
// limit (Exim's message_linelength_limit) bounces the message.
func writeTextPart(parent *message.Writer, mediaType, body string) error {
	var h message.Header
	h.SetContentType(mediaType, map[string]string{"charset": "utf-8"})
	h.Set("Content-Disposition", "inline")
	h.Set("Content-Transfer-Encoding", "quoted-printable")
	pw, err := parent.CreatePart(h)
	if err != nil {
		return fmt.Errorf("failed to create %s part: %v", mediaType, err)
	}
	if _, err := io.WriteString(pw, body); err != nil {
		return fmt.Errorf("failed to write %s part: %v", mediaType, err)
	}
	if err := pw.Close(); err != nil {
		return fmt.Errorf("failed to close %s part: %v", mediaType, err)
	}
	return nil
}

func writeBinaryPart(parent *message.Writer, att Attachment, disposition string) error {
	var h message.Header
	t, params := att.MIMEType()
	h.SetContentType(t, params)
	h.SetContentDisposition(disposition, map[string]string{"filename": att.Filename()})
	h.Set("Content-Transfer-Encoding", "base64")
	setContentID(&h, att)

	pw, err := parent.CreatePart(h)
	if err != nil {
		return fmt.Errorf("failed to create attachment: %v", err)
	}
	f, err := att.Open()
	if err != nil {
		return fmt.Errorf("failed to open attachment: %v", err)
	}
	defer f.Close()
	if _, err := io.Copy(pw, f); err != nil {
		return fmt.Errorf("failed to write attachment: %v", err)
	}
	if err := pw.Close(); err != nil {
		return fmt.Errorf("failed to close attachment: %v", err)
	}
	return nil
}

// mailFromError is the server's answer to MAIL FROM, which names the sender
// and nothing else.
type mailFromError struct{ err error }

func (e *mailFromError) Error() string { return "MAIL FROM failed: " + e.err.Error() }
func (e *mailFromError) Unwrap() error { return e.err }

// senderRefused reports whether err is the submission server refusing a
// message for good because of its sender: a permanent answer to MAIL FROM, or
// one to a later command that says it is about the sender, by its enhanced
// status (RFC 3463's X.1.7 and X.1.8) or in Postfix's words. Postfix, which
// many submission servers are, checks the sender against the login only once
// it has a recipient, and refuses the recipient: "553 5.7.1 <alias@…>:
// Sender address rejected: not owned by user".
func senderRefused(err error) bool {
	var smtpErr *smtp.SMTPError
	if !errors.As(err, &smtpErr) || smtpErr.Temporary() {
		return false
	}
	var mailFrom *mailFromError
	if errors.As(err, &mailFrom) {
		return true
	}
	if code := smtpErr.EnhancedCode; code[1] == 1 && (code[2] == 7 || code[2] == 8) {
		return true
	}
	return strings.Contains(strings.ToLower(smtpErr.Message), "sender address rejected")
}

// sendMessage submits msg over c. A message that cannot be written is not
// sent, and c is closed.
func sendMessage(c *smtp.Client, msg *OutgoingMessage) error {
	addr, err := mail.ParseAddress(msg.From)
	if err != nil {
		return fmt.Errorf("parsing 'From' address failed: %v", err)
	}

	var mailOptions *smtp.MailOptions
	if maximum, advertised := c.MaxMessageSize(); advertised {
		size, err := msg.WriteTo(io.Discard)
		if err != nil {
			return fmt.Errorf("failed to measure outgoing message: %v", err)
		}
		if maximum > 0 && size > int64(maximum) {
			return errMessageTooLarge
		}
		mailOptions = &smtp.MailOptions{Size: size}
	}

	// Until the message is written, the server's replies and a failed
	// connection are wrapped: DoSMTP tries a send again when one may pass.
	if err := c.Mail(mailboxAddress(addr), mailOptions); err != nil {
		return &mailFromError{err}
	}

	for _, to := range append(msg.To, append(msg.Bcc, msg.Cc...)...) {
		addr, err := mail.ParseAddress(to)
		if err != nil {
			return fmt.Errorf("parsing address %q failed: %v", to, err)
		}

		if err := c.Rcpt(mailboxAddress(addr), nil); err != nil {
			return fmt.Errorf("RCPT TO failed: %w (%s)", err, addr.Address)
		}
	}

	w, err := c.Data()
	if err != nil {
		return fmt.Errorf("DATA failed: %w", err)
	}

	if _, err := msg.WriteTo(w); err != nil {
		// Closing w would end DATA with its final ".", and the server would
		// deliver what has been written so far as the whole message. SMTP
		// can only call DATA off by dropping the connection, which leaves
		// the server nothing to deliver. The failure is not wrapped, and so
		// not tried again.
		c.Close()
		return fmt.Errorf("failed to write outgoing message: %v", err)
	}

	if err := w.Close(); err != nil {
		// The server's answer to the message is wrapped: a refusal for now
		// is tried again. A connection that failed instead may have failed
		// after the server took the message, and is not, so that the
		// message is not sent twice.
		var smtpErr *smtp.SMTPError
		if errors.As(err, &smtpErr) {
			return fmt.Errorf("failed to close SMTP data writer: %w", err)
		}
		return fmt.Errorf("failed to close SMTP data writer: %v", err)
	}

	return nil
}
