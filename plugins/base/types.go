package alpsbase

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"

	"github.com/dustin/go-humanize"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
)

// MailboxInfo represents UI-level mailbox information
type MailboxInfo struct {
	*imap.ListData

	Active     bool
	Total      int
	Unseen     int
	Subscribed bool
	// Namespace, NamespacePrefix, Rights and Shareable say whose folder it
	// is and what the user may do in it: see provider.Mailbox. Left out for
	// the user's own folders on a server that shares none.
	Namespace       string  `json:",omitempty"`
	NamespacePrefix string  `json:",omitempty"`
	Rights          *string `json:",omitempty"`
	Shareable       bool    `json:",omitempty"`

	// unlisted is set on every folder of a list short of folders the mail
	// server would not list (provider.PartialLister): the prefixes of the
	// namespaces it would not list, so that they go wherever the list does,
	// into the session's cache, and through every copy made of it with
	// counts laid over. See unlistedNamespaces.
	unlisted []string
}

// unlistedNamespaces is the prefixes of the namespaces mailboxes is short of,
// which the mail server would not list; none for a whole list. The browser is
// told them as MailboxesUnlisted, and keeps the places in the folder order of
// the folders under them it does not hold.
func unlistedNamespaces(mailboxes []MailboxInfo) []string {
	for _, mbox := range mailboxes {
		if len(mbox.unlisted) != 0 {
			return mbox.unlisted
		}
	}
	return nil
}

func (mbox *MailboxInfo) Name() string {
	return mbox.Mailbox
}

func (mbox *MailboxInfo) URL() *url.URL {
	return &url.URL{
		Path: fmt.Sprintf("/mailbox/%v", url.PathEscape(mbox.Name())),
	}
}

func (mbox *MailboxInfo) HasAttr(flag string) bool {
	for _, attr := range mbox.Attrs {
		if string(attr) == flag {
			return true
		}
	}
	return false
}

// MailboxStatus represents UI-level mailbox status
type MailboxStatus struct {
	*imap.StatusData
}

func (mbox *MailboxStatus) Name() string {
	return mbox.Mailbox
}

func (mbox *MailboxStatus) URL() *url.URL {
	return &url.URL{
		Path: fmt.Sprintf("/mailbox/%v", url.PathEscape(mbox.Name())),
	}
}

// IMAPMessage represents a UI-level message wrapper
// Note: Despite the name, this is now provider-agnostic and gets populated
// from provider.Message via the adapter layer
type IMAPMessage struct {
	*imapclient.FetchMessageBuffer

	AlpsUID          string `json:"UID"`
	Mailbox          string
	HasAttachments   bool
	HasBimiPotential bool
	HasBimiFailed    bool
	References       []string      `json:"References"`
	ThreadCount      int           `json:"ThreadCount,omitempty"`
	ThreadUIDs       []string      `json:"ThreadUIDs,omitempty"`
	SubMessages      []IMAPMessage `json:"SubMessages,omitempty"`
	// Preview is the start of the message's text, for the list. PreviewPending
	// says the frontend is to ask for it in the background (handlePreviews).
	// They shadow the embedded FetchMessageBuffer.Preview, which the adapter
	// never sets.
	Preview        string `json:"Preview,omitempty"`
	PreviewPending bool   `json:"PreviewPending,omitempty"`
	PreviewScope   string `json:"PreviewScope,omitempty"`
	// UIDValidity is the UIDVALIDITY of Mailbox the message was read under,
	// where the provider said; 0 where it is not known. It is set on the
	// messages of a conversation the session keeps (handleGetThread), which
	// are kept by UID, and a UID names another message once the folder's
	// UIDVALIDITY has moved.
	UIDValidity uint32 `json:"-"`
}

func (msg *IMAPMessage) URL() *url.URL {
	return &url.URL{
		Path: fmt.Sprintf("/message/%v/%v", url.PathEscape(msg.Mailbox), msg.AlpsUID),
	}
}

func (msg *IMAPMessage) TextPart() *IMAPPartNode {
	if msg.BodyStructure == nil {
		return nil
	}

	var best *IMAPPartNode
	isTextPlain := false
	msg.BodyStructure.Walk(func(path []int, part imap.BodyStructure) bool {
		singlePart, ok := part.(*imap.BodyStructureSinglePart)
		if !ok {
			return true
		}

		if !strings.EqualFold(singlePart.Type, "text") {
			return true
		}
		if disp := singlePart.Disposition(); disp != nil && !strings.EqualFold(disp.Value, "inline") {
			return true
		}

		switch strings.ToLower(singlePart.Subtype) {
		case "plain":
			isTextPlain = true
			best = newIMAPPartNode(msg, path, singlePart)
		case "html":
			if !isTextPlain {
				best = newIMAPPartNode(msg, path, singlePart)
			}
		}
		return true
	})

	return best
}

func (msg *IMAPMessage) HTMLPart() *IMAPPartNode {
	if msg.BodyStructure == nil {
		return nil
	}

	var best *IMAPPartNode
	msg.BodyStructure.Walk(func(path []int, part imap.BodyStructure) bool {
		singlePart, ok := part.(*imap.BodyStructureSinglePart)
		if !ok {
			return true
		}

		if !strings.EqualFold(singlePart.Type, "text") {
			return true
		}
		if disp := singlePart.Disposition(); disp != nil && !strings.EqualFold(disp.Value, "inline") {
			return true
		}

		if singlePart.Subtype == "html" {
			best = newIMAPPartNode(msg, path, singlePart)
		}
		return true
	})

	return best
}

func (msg *IMAPMessage) Attachments() []IMAPPartNode {
	if msg.BodyStructure == nil {
		return nil
	}

	// Get the text and HTML part paths so we can exclude them from attachments
	textPart := msg.TextPart()
	htmlPart := msg.HTMLPart()

	var attachments []IMAPPartNode
	msg.BodyStructure.Walk(func(path []int, part imap.BodyStructure) bool {
		singlePart, ok := part.(*imap.BodyStructureSinglePart)
		if !ok {
			return true
		}

		disp := singlePart.Disposition()

		// Explicit attachment disposition — always include
		if disp != nil && strings.EqualFold(disp.Value, "attachment") {
			attachments = append(attachments, *newIMAPPartNode(msg, path, singlePart))
			return true
		}

		// message/rfc822 (and other message/* parts) are embedded/forwarded
		// messages. They can never be rendered as an inline body — TextPart and
		// HTMLPart only match text/* parts, and the body-structure walk does not
		// descend into them — so always surface them as attachments, even when a
		// client marks them "inline" or omits both a filename and a Content-ID
		// (common when forwarding a message as an attachment).
		if strings.EqualFold(singlePart.Type, "message") {
			attachments = append(attachments, *newIMAPPartNode(msg, path, singlePart))
			return true
		}

		// Skip parts that are the primary text or HTML body
		if textPart != nil && pathsEqual(path, textPart.Path) {
			return true
		}
		if htmlPart != nil && pathsEqual(path, htmlPart.Path) {
			return true
		}

		// Skip inline parts that have a Content-ID, as they are embedded in the HTML body
		if disp != nil && strings.EqualFold(disp.Value, "inline") && singlePart.ID != "" {
			return true
		}

		// Include if it has a filename (from Content-Disposition or Content-Type params)
		if singlePart.Filename() != "" {
			attachments = append(attachments, *newIMAPPartNode(msg, path, singlePart))
			return true
		}

		// Include non-text types that aren't explicitly inline
		// (e.g. application/pdf, image/png without disposition)
		mimeType := strings.ToLower(singlePart.Type)
		if mimeType != "text" && (disp == nil || !strings.EqualFold(disp.Value, "inline")) {
			attachments = append(attachments, *newIMAPPartNode(msg, path, singlePart))
			return true
		}

		return true
	})
	return attachments
}

// EmbeddedParts returns the parts the body refers to by Content-ID and that
// Attachments leaves out: the body's own images. A composer carrying them
// needs their paths, but must not show them as files.
func (msg *IMAPMessage) EmbeddedParts() []IMAPPartNode {
	if msg.BodyStructure == nil {
		return nil
	}
	files := msg.Attachments()
	var parts []IMAPPartNode
	msg.BodyStructure.Walk(func(path []int, part imap.BodyStructure) bool {
		singlePart, ok := part.(*imap.BodyStructureSinglePart)
		if !ok || singlePart.ID == "" {
			return true
		}
		for _, f := range files {
			if pathsEqual(f.Path, path) {
				return true
			}
		}
		node := newIMAPPartNode(msg, path, singlePart)
		node.IsInline = true
		parts = append(parts, *node)
		return true
	})
	return parts
}

func pathsEqual(a, b []int) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func (msg *IMAPMessage) PartByPath(path []int) *IMAPPartNode {
	if msg.BodyStructure == nil {
		return nil
	}
	if len(path) == 0 {
		return newIMAPPartNode(msg, nil, msg.BodyStructure)
	}

	var result *IMAPPartNode
	msg.BodyStructure.Walk(func(p []int, part imap.BodyStructure) bool {
		if result == nil && pathsEqual(path, p) {
			result = newIMAPPartNode(msg, p, part)
		}
		return result == nil
	})
	return result
}

func (msg *IMAPMessage) PartByID(id string) *IMAPPartNode {
	if msg.BodyStructure == nil || id == "" {
		return nil
	}

	var result *IMAPPartNode
	msg.BodyStructure.Walk(func(path []int, part imap.BodyStructure) bool {
		singlePart, ok := part.(*imap.BodyStructureSinglePart)
		if !ok {
			return result == nil
		}
		if result == nil && singlePart.ID == "<"+id+">" {
			result = newIMAPPartNode(msg, path, singlePart)
		}
		return result == nil
	})
	return result
}

func (msg *IMAPMessage) PartTree() *IMAPPartNode {
	if msg.BodyStructure == nil {
		return nil
	}

	return imapPartTree(msg, msg.BodyStructure, nil)
}

func (msg *IMAPMessage) HasFlag(flag imap.Flag) bool {
	for _, f := range msg.Flags {
		if f == flag {
			return true
		}
	}
	return false
}

// IMAPPartNode represents a MIME part of a message
type IMAPPartNode struct {
	Path     []int
	MIMEType string
	Params   map[string]string
	Filename string
	Children []IMAPPartNode
	Message  *IMAPMessage
	Size     uint32
	IsInline bool
}

func newIMAPPartNode(msg *IMAPMessage, path []int, part imap.BodyStructure) *IMAPPartNode {
	node := &IMAPPartNode{
		Path:     path,
		MIMEType: part.MediaType(),
		Message:  msg,
	}
	if singlePart, ok := part.(*imap.BodyStructureSinglePart); ok {
		node.Filename = singlePart.Filename()
		// Forwarded messages (message/rfc822) frequently carry no filename. Fall
		// back to the embedded message's subject so the attachment shows a
		// meaningful name instead of an "unknown attachment" placeholder.
		if node.Filename == "" && singlePart.MessageRFC822 != nil && singlePart.MessageRFC822.Envelope != nil {
			if subject := strings.TrimSpace(singlePart.MessageRFC822.Envelope.Subject); subject != "" {
				clean := strings.Map(func(r rune) rune {
					if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '_' || r == '-' || r == '.' || r == ' ' {
						return r
					}
					return '_'
				}, subject)
				clean = strings.TrimSpace(clean)
				if len(clean) > 100 {
					clean = clean[:100]
				}
				if clean != "" {
					node.Filename = clean + ".eml"
				}
			}
		}
		node.Params = singlePart.Params
		node.Size = singlePart.Size
		if strings.EqualFold(singlePart.Encoding, "base64") {
			node.Size = base64DecodedSize(node.Size)
		}
		disp := singlePart.Disposition()
		if disp != nil && strings.EqualFold(disp.Value, "inline") {
			node.IsInline = true
		}
	}
	return node
}

// base64DecodedSize estimates the size of the data in a base64 body of
// encoded octets. BODYSTRUCTURE gives the body's size as stored, with the CRLF
// that ends each line of 76 characters (RFC 2045 §6.8): counted as data, the
// line breaks read a file 2.6% larger than it is, so they are taken out before
// every four characters become three bytes. Each full line of 78 octets holds
// one. The last line may end in one or not: alps writes none, as the CRLF
// before the next boundary belongs to the boundary (RFC 2046 §5.1.1). Base64
// comes in groups of four characters, so the count that leaves a multiple of
// four is the one that fits. For 76-character lines the result is the file's
// size, or up to two bytes more for padding, which the size alone does not
// tell. It is worked out in 64 bits: Size*3 overflowed above about 1.4 GB.
func base64DecodedSize(encoded uint32) uint32 {
	n := uint64(encoded)
	chars := n - 2*(n/78)
	if withLast := 2 * ((n + 77) / 78); chars%4 != 0 && withLast <= n {
		chars = n - withLast
	}
	return uint32(chars * 3 / 4)
}

func (node IMAPPartNode) PathString() string {
	l := make([]string, len(node.Path))
	for i, partNum := range node.Path {
		l[i] = strconv.Itoa(partNum)
	}
	return strings.Join(l, ".")
}

func (node IMAPPartNode) SizeString() string {
	return humanize.IBytes(uint64(node.Size))
}

func (node IMAPPartNode) URL(raw bool) *url.URL {
	u := node.Message.URL()
	if raw {
		u.Path += "/raw"
	}
	q := u.Query()
	q.Set("part", node.PathString())
	u.RawQuery = q.Encode()
	return u
}

func (node IMAPPartNode) IsText() bool {
	return strings.HasPrefix(strings.ToLower(node.MIMEType), "text/")
}

func (node IMAPPartNode) String() string {
	if node.Filename != "" {
		return fmt.Sprintf("%s (%s)", node.Filename, node.MIMEType)
	} else {
		return node.MIMEType
	}
}

func imapPartTree(msg *IMAPMessage, bs imap.BodyStructure, path []int) *IMAPPartNode {
	node := &IMAPPartNode{
		Path:     path,
		MIMEType: bs.MediaType(),
		Message:  msg,
	}

	switch bs := bs.(type) {
	case *imap.BodyStructureMultiPart:
		for i, part := range bs.Children {
			num := i + 1

			partPath := append([]int(nil), path...)
			partPath = append(partPath, num)

			node.Children = append(node.Children, *imapPartTree(msg, part, partPath))
		}
	case *imap.BodyStructureSinglePart:
		if len(path) == 0 {
			node.Path = []int{1}
		}
		node.Filename = bs.Filename()
		node.Params = bs.Params
		node.Size = bs.Size
	}

	return node
}
