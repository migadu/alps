package maildir

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"math"
	"os"
	"sort"
	"strings"

	"github.com/emersion/go-maildir"
	"github.com/emersion/go-message"
	"github.com/emersion/go-message/mail"
	"github.com/emersion/go-message/textproto"
	"github.com/migadu/alps/provider"
	imapprovider "github.com/migadu/alps/provider/imap"
	"github.com/migadu/go-imap"
)

func buildBodyStructure(e *message.Entity) (imap.BodyStructure, error) {
	mediaType, params, _ := e.Header.ContentType()
	if mediaType == "" {
		mediaType = "text/plain"
	}

	disp, dispParams, _ := e.Header.ContentDisposition()

	var disposition *imap.BodyStructureDisposition
	if disp != "" {
		disposition = &imap.BodyStructureDisposition{
			Value:  disp,
			Params: dispParams,
		}
	}

	if strings.HasPrefix(mediaType, "multipart/") {
		subtype := strings.TrimPrefix(mediaType, "multipart/")
		var children []imap.BodyStructure
		mr := e.MultipartReader()
		if mr != nil {
			for {
				p, err := mr.NextPart()
				if errors.Is(err, textproto.ErrHeaderTooBig) {
					return nil, provider.ErrPartTooLarge
				}
				// A part in a charset or a transfer encoding alps does not
				// know comes with its header and its bytes. Stopping there
				// left it out, and every part after it.
				if err != nil && !message.IsUnknownCharset(err) && !message.IsUnknownEncoding(err) {
					break
				}
				child, err := buildBodyStructure(p)
				if err != nil {
					return nil, err
				}
				children = append(children, child)
			}
		}

		return &imap.BodyStructureMultiPart{
			Children: children,
			Subtype:  subtype,
			Extended: &imap.BodyStructureMultiPartExt{
				Params:      params,
				Disposition: disposition,
			},
		}, nil
	}

	parts := strings.SplitN(mediaType, "/", 2)
	typ := "text"
	subtype := "plain"
	if len(parts) == 2 {
		typ = parts[0]
		subtype = parts[1]
	}

	single := &imap.BodyStructureSinglePart{
		Type:        typ,
		Subtype:     subtype,
		Params:      params,
		ID:          e.Header.Get("Content-ID"),
		Description: e.Header.Get("Content-Description"),
		Encoding:    e.Header.Get("Content-Transfer-Encoding"),
		Extended: &imap.BodyStructureSinglePartExt{
			Disposition: disposition,
		},
	}
	if isAttachedMessage(e) {
		inner, err := attachedMessage(e)
		if err != nil {
			return nil, err
		}
		single.MessageRFC822 = inner
	}
	return single, nil
}

// isAttachedMessage reports whether e holds a message of its own, as a
// forward as attachment does.
func isAttachedMessage(e *message.Entity) bool {
	mediaType, _, _ := e.Header.ContentType()
	return mediaType == "message/rfc822"
}

// attachedMessage describes the message a message/rfc822 part holds as IMAP's
// BODYSTRUCTURE does (RFC 3501, section 7.4.2): by its envelope, which names
// it, and its own parts.
func attachedMessage(e *message.Entity) (*imap.BodyStructureMessageRFC822, error) {
	// Only the attached message's header and structure are read, which a
	// charset or a transfer encoding alps does not know leaves readable.
	inner, err := readMessage(e.Body)
	if errors.Is(err, provider.ErrPartTooLarge) {
		return nil, err
	}
	if err != nil && !message.IsUnknownCharset(err) && !message.IsUnknownEncoding(err) {
		return nil, nil
	}
	body, err := buildBodyStructure(inner)
	if err != nil {
		return nil, err
	}
	return &imap.BodyStructureMessageRFC822{
		Envelope:      envelopeOf(mail.Header{Header: inner.Header}),
		BodyStructure: body,
	}, nil
}

// envelopeOf is an attached message's header as IMAP's ENVELOPE gives it.
func envelopeOf(h mail.Header) *imap.Envelope {
	addresses := func(key string) []imap.Address {
		list, _ := h.AddressList(key)
		var out []imap.Address
		for _, a := range list {
			mailbox, host := a.Address, ""
			if i := strings.LastIndex(a.Address, "@"); i >= 0 {
				mailbox, host = a.Address[:i], a.Address[i+1:]
			}
			out = append(out, imap.Address{Name: a.Name, Mailbox: mailbox, Host: host})
		}
		return out
	}
	date, _ := h.Date()
	subject, _ := h.Subject()
	inReplyTo, _ := h.MsgIDList("In-Reply-To")
	messageID, _ := h.MessageID()
	return &imap.Envelope{
		Date:      date,
		Subject:   subject,
		From:      addresses("From"),
		Sender:    addresses("Sender"),
		ReplyTo:   addresses("Reply-To"),
		To:        addresses("To"),
		Cc:        addresses("Cc"),
		Bcc:       addresses("Bcc"),
		InReplyTo: inReplyTo,
		MessageID: messageID,
	}
}

// Helper to convert a stored message to provider.Message
func (p *Provider) parseMessage(mailbox string, key string, r io.Reader, mdFlags []maildir.Flag) (*provider.Message, error) {
	msg, err := readMessage(r)
	// Metadata and raw downloads do not require decoding the body. The
	// library still returns a usable entity for unsupported encodings.
	if err != nil && !message.IsUnknownCharset(err) && !message.IsUnknownEncoding(err) {
		return nil, err
	}

	mr := mail.NewReader(msg)
	header := mr.Header

	date, _ := header.Date()
	subject, _ := header.Subject()
	from, _ := header.AddressList("From")
	sender, _ := header.AddressList("Sender")
	replyTo, _ := header.AddressList("Reply-To")
	to, _ := header.AddressList("To")
	cc, _ := header.AddressList("Cc")
	bcc, _ := header.AddressList("Bcc")
	inReplyTo, _ := header.Text("In-Reply-To")
	messageId, _ := header.Text("Message-ID")
	referencesStr, _ := header.Text("References")

	convertAddrs := func(addrs []*mail.Address) []provider.Address {
		res := make([]provider.Address, len(addrs))
		for i, a := range addrs {
			parts := strings.Split(a.Address, "@")
			host := ""
			mbox := a.Address
			if len(parts) == 2 {
				mbox = parts[0]
				host = parts[1]
			}
			res[i] = provider.Address{
				Name:    a.Name,
				Mailbox: mbox,
				Host:    host,
			}
		}
		return res
	}

	envelope := &provider.Envelope{
		Date:      date,
		Subject:   subject,
		From:      convertAddrs(from),
		Sender:    convertAddrs(sender),
		ReplyTo:   convertAddrs(replyTo),
		To:        convertAddrs(to),
		Cc:        convertAddrs(cc),
		Bcc:       convertAddrs(bcc),
		InReplyTo: inReplyTo,
		MessageID: messageId,
	}

	bodyStruct, err := buildBodyStructure(msg)
	if err != nil {
		return nil, err
	}
	flags := maildirFlagsToProviderFlags(mdFlags)

	var references []string
	if referencesStr != "" {
		references = provider.ParseReferences(referencesStr)
	}

	return &provider.Message{
		ID:            MaildirMessageID(key),
		Mailbox:       mailbox,
		Flags:         flags,
		Envelope:      envelope,
		BodyStructure: &imapprovider.IMAPBodyStructure{BodyStructure: bodyStruct},
		References:    references,
	}, nil
}

func getAllMessages(b box) ([]*mailFile, error) {
	// Move unseen messages from new/ to cur/
	_ = b.unseen()

	msgs, err := b.messages()
	// A maildir nothing has been delivered to yet has no cur directory, often no
	// directory at all, because delivery is what creates them. That is an empty
	// mailbox, as ListMailboxes already counts it, not a failure to read one.
	if os.IsNotExist(err) {
		return nil, nil
	}
	return msgs, err
}

// countUnseen returns the number of messages that do not carry the \Seen flag.
// go-maildir's UnseenCount counts files in new/ (the "recently delivered" set),
// but getAllMessages empties new/ by moving those files to cur/, so after the
// first listing UnseenCount would always report 0. IMAP's NumUnseen means "no
// \Seen flag", so count that directly.
func countUnseen(msgs []*mailFile) int {
	n := 0
	for _, m := range msgs {
		seen := false
		for _, fl := range m.Flags() {
			if fl == maildir.FlagSeen {
				seen = true
				break
			}
		}
		if !seen {
			n++
		}
	}
	return n
}

func (p *Provider) ListMessages(mailbox string, sortOrder string, page, pageSize int) ([]provider.Message, provider.PageInfo, error) {
	b, err := p.openBox(mailbox)
	if err != nil {
		return nil, provider.PageInfo{}, err
	}
	defer closeRoot(b.root)
	msgs, err := getAllMessages(b)
	if err != nil {
		return nil, provider.PageInfo{}, err
	}

	sort.Slice(msgs, func(i, j int) bool {
		if sortOrder == "asc" {
			return msgs[i].Key() < msgs[j].Key()
		}
		return msgs[i].Key() > msgs[j].Key()
	})

	total := len(msgs)

	start := page * pageSize
	if start >= total {
		return []provider.Message{}, provider.PageInfo{Total: total}, nil
	}
	end := start + pageSize
	if end > total {
		end = total
	}

	var messages []provider.Message
	for _, m := range msgs[start:end] {
		f, err := m.Open()
		if err != nil {
			continue
		}

		flags := m.Flags()
		msg, err := p.parseMessage(mailbox, m.Key(), f, flags)
		f.Close()

		if err == nil && msg != nil {
			messages = append(messages, *msg)
		}
	}

	return messages, provider.PageInfo{Total: total}, nil
}

// messageContains reports whether the stored message holds the query, matched
// as a case-insensitive substring of the whole file, headers and body alike.
// Read in chunks, keeping the tail of each so a match across a chunk boundary
// is still found, and stopped at the first one.
func messageContains(m *mailFile, query string) bool {
	wanted := []byte(strings.ToLower(query))
	if len(wanted) == 0 {
		return true
	}

	f, err := m.Open()
	if err != nil {
		return false
	}
	defer f.Close()

	buf := make([]byte, 32*1024)
	var overlap []byte
	for {
		n, err := f.Read(buf)
		if n > 0 {
			chunk := bytes.ToLower(append(overlap, buf[:n]...))
			if bytes.Contains(chunk, wanted) {
				return true
			}
			if len(chunk) > len(wanted) {
				overlap = chunk[len(chunk)-len(wanted):]
			} else {
				overlap = chunk
			}
		}
		if err != nil {
			return false
		}
	}
}

// SearchMessageIDs answers every message of the mailbox the query matches,
// newest first, and nothing about them: what an action on a whole folder is
// applied to. An empty query is the whole mailbox.
func (p *Provider) SearchMessageIDs(mailbox, query string) ([]provider.MessageID, error) {
	if err := imapprovider.ValidateSearch(query); err != nil {
		return nil, err
	}

	b, err := p.openBox(mailbox)
	if err != nil {
		return nil, err
	}
	defer closeRoot(b.root)
	msgs, err := getAllMessages(b)
	if err != nil {
		return nil, err
	}

	criteria := imapprovider.PrepareSearch(query)
	matched := msgs
	if query != "" {
		matched = nil
		for _, m := range msgs {
			if messageMatches(m, criteria) {
				matched = append(matched, m)
			}
		}
	}

	sort.Slice(matched, func(i, j int) bool { return matched[i].Key() > matched[j].Key() })

	ids := make([]provider.MessageID, 0, len(matched))
	for _, m := range matched {
		ids = append(ids, MaildirMessageID(m.Key()))
	}
	return ids, nil
}

func (p *Provider) SearchMessages(mailbox, query string, sortOrder string, page, pageSize int) ([]provider.Message, provider.PageInfo, error) {
	if err := imapprovider.ValidateSearch(query); err != nil {
		return nil, provider.PageInfo{}, err
	}

	b, err := p.openBox(mailbox)
	if err != nil {
		return nil, provider.PageInfo{}, err
	}
	defer closeRoot(b.root)
	msgs, err := getAllMessages(b)
	if err != nil {
		return nil, provider.PageInfo{}, err
	}

	criteria := imapprovider.PrepareSearch(query)
	var matchedMsgs []*mailFile
	for _, m := range msgs {
		if messageMatches(m, criteria) {
			matchedMsgs = append(matchedMsgs, m)
		}
	}

	p.sortSearchMessages(matchedMsgs, sortOrder)

	total := len(matchedMsgs)
	start := page * pageSize
	if start >= total {
		return []provider.Message{}, provider.PageInfo{Total: total}, nil
	}
	end := start + pageSize
	if end > total {
		end = total
	}

	var messages []provider.Message
	for _, m := range matchedMsgs[start:end] {
		f, err := m.Open()
		if err != nil {
			continue
		}

		flags := m.Flags()
		msg, err := p.parseMessage(mailbox, m.Key(), f, flags)
		f.Close()

		if err == nil && msg != nil {
			messages = append(messages, *msg)
		}
	}

	return messages, provider.PageInfo{Total: total}, nil
}

// messageByKey finds a message for reading. A lookup that finds no file is a
// message that is gone, or a folder that was never delivered to, and says so
// with provider.ErrMessageNotFound rather than as a disk failure. Only the
// lookup can say it: a flag change renames the file, so one that vanishes
// before the open was not necessarily deleted.
func messageByKey(b box, key string) (*mailFile, error) {
	if !messageKey(key) {
		return nil, refused("not a Maildir message key: %q", key)
	}
	m, err := b.byKey(key)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, fmt.Errorf("key %q: %w", key, provider.ErrMessageNotFound)
	}
	return m, err
}

func (p *Provider) GetMessageMetadata(mailbox string, id provider.MessageID) (*provider.Message, error) {
	key := id.String()
	b, err := p.openBox(mailbox)
	if err != nil {
		return nil, err
	}
	defer closeRoot(b.root)
	m, err := messageByKey(b, key)
	if err != nil {
		return nil, err
	}
	f, err := m.Open()
	if err != nil {
		return nil, err
	}
	defer f.Close()

	return p.parseMessage(mailbox, key, f, m.Flags())
}

// storedPart is a part of a message as it is stored: its header, and its
// body with its transfer encoding and charset, as IMAP's BODY[n.MIME] and
// BODY[n] give them. A message read with message.Read has its parts' bodies
// decoded, and their bytes then no longer match their headers.
type storedPart struct {
	header textproto.Header
	body   io.Reader
}

func (part storedPart) contentType() (string, map[string]string) {
	h := message.Header{Header: part.header}
	mediaType, params, _ := h.ContentType()
	return mediaType, params
}

// The same header budget applies to metadata, raw reads and messages
// inside message/rfc822 parts. A byte past the limit distinguishes an
// oversized header from one ending at EOF. Count only bytes consumed
// by ReadHeader, as the buffer may already hold part of the body.
func readStoredMessage(r io.Reader) (storedPart, error) {
	lr := &io.LimitedReader{R: r, N: provider.MaxPartHeaderBytes + 1}
	br := bufio.NewReader(lr)
	h, err := textproto.ReadHeader(br)
	if lr.N == 0 && br.Buffered() == 0 {
		return storedPart{}, provider.ErrPartTooLarge
	}
	if err != nil {
		return storedPart{}, err
	}
	lr.N = math.MaxInt64
	return storedPart{header: h, body: br}, nil
}

func readMessage(r io.Reader) (*message.Entity, error) {
	part, err := readStoredMessage(r)
	if err != nil {
		return nil, err
	}
	return message.New(message.Header{Header: part.header}, part.body)
}

// messagePart finds the part of the message m at partPath, numbered as IMAP
// numbers a message's parts (RFC 3501, section 6.4.5): a message that is not
// multipart has one part, its body, which is part 1. The reader asks for it
// by that number. Below it are the parts of the message the body may hold.
func messagePart(m storedPart, partPath []int) (storedPart, error) {
	if mediaType, _ := m.contentType(); len(partPath) > 0 && partPath[0] == 1 && !strings.HasPrefix(mediaType, "multipart/") {
		return traversePart(m, partPath[1:])
	}
	return traversePart(m, partPath)
}

func traversePart(part storedPart, partPath []int) (storedPart, error) {
	if len(partPath) == 0 {
		return part, nil
	}
	mediaType, params := part.contentType()

	// The parts of an attached message are numbered within it, as a
	// message's own are: 2.1 is the first part of the message at 2. The
	// message is the part's body, once its transfer encoding is undone.
	if mediaType == "message/rfc822" {
		// Under a transfer encoding alps does not know, the body is left as
		// it is stored, which can only be the message.
		decoded, err := message.New(message.Header{Header: part.header}, part.body)
		if err != nil && !message.IsUnknownEncoding(err) && !message.IsUnknownCharset(err) {
			return storedPart{}, err
		}
		inner, err := readStoredMessage(decoded.Body)
		if err != nil {
			return storedPart{}, err
		}
		return messagePart(inner, partPath)
	}

	if !strings.HasPrefix(mediaType, "multipart/") {
		return storedPart{}, fmt.Errorf("entity is not multipart")
	}
	idx := partPath[0]
	mr := textproto.NewMultipartReader(part.body, params["boundary"])
	mr.MaxHeaderBytes = provider.MaxPartHeaderBytes
	for i := 1; i <= idx; i++ {
		p, err := mr.NextPart()
		if err == io.EOF {
			break
		}
		if errors.Is(err, textproto.ErrHeaderTooBig) {
			return storedPart{}, provider.ErrPartTooLarge
		}
		if err != nil {
			return storedPart{}, err
		}
		if i == idx {
			return traversePart(storedPart{header: p.Header, body: p}, partPath[1:])
		}
	}
	return storedPart{}, fmt.Errorf("part %d not found", idx)
}

// Writing a header can expand bare LF to CRLF. Check each field before
// appending it, including the final blank line.
type partHeaderBuffer struct{ bytes.Buffer }

func (b *partHeaderBuffer) Write(p []byte) (int, error) {
	if len(p) > provider.MaxPartHeaderBytes-b.Len() {
		return 0, provider.ErrPartTooLarge
	}
	return b.Buffer.Write(p)
}

// readPart reads the part at partPath of a message as it is stored: its
// header, parsed and in its bytes, and its body, of which at most limit bytes
// when limit is above 0.
func (p *Provider) readPart(mailbox string, key string, partPath []int, limit int64) (*provider.Message, textproto.Header, []byte, []byte, error) {
	b, err := p.openBox(mailbox)
	if err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}
	defer closeRoot(b.root)
	m, err := messageByKey(b, key)
	if err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}
	f, err := m.Open()
	if err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}
	defer f.Close()

	seeker, ok := f.(io.Seeker)
	if !ok {
		return nil, textproto.Header{}, nil, nil, fmt.Errorf("underlying file is not seekable")
	}

	msgMeta, err := p.parseMessage(mailbox, key, f, m.Flags())
	if err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}

	if _, err := seeker.Seek(0, io.SeekStart); err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}

	stored, err := readStoredMessage(f)
	if err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}
	part, err := messagePart(stored, partPath)
	if err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}

	var header partHeaderBuffer
	if err := textproto.WriteHeader(&header, part.header); err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}
	if limit <= 0 || limit > provider.MaxPartBytes {
		limit = provider.MaxPartBytes + 1
	}
	data, err := io.ReadAll(io.LimitReader(part.body, limit))
	if len(data) > provider.MaxPartBytes {
		return nil, textproto.Header{}, nil, nil, provider.ErrPartTooLarge
	}
	if err != nil {
		return nil, textproto.Header{}, nil, nil, err
	}
	return msgMeta, part.header, header.Bytes(), data, nil
}

// GetMessagePart answers the part as an entity, its body decoded.
func (p *Provider) GetMessagePart(mailbox string, id provider.MessageID, partPath []int) (*provider.Message, *message.Entity, error) {
	msgMeta, h, _, body, err := p.readPart(mailbox, id.String(), partPath, 0)
	if err != nil {
		return nil, nil, err
	}
	// In a charset alps does not know, the text is left as it is stored, as
	// a draft that carries the part forward must keep it.
	part, err := provider.DecodePart(message.Header{Header: h}, body)
	if err != nil && !message.IsUnknownCharset(err) {
		return nil, nil, err
	}
	return msgMeta, part, nil
}

// GetMessagePartRaw answers the part's header and body as they are stored.
func (p *Provider) GetMessagePartRaw(mailbox string, id provider.MessageID, partPath []int, limit int64) (*provider.Message, []byte, []byte, error) {
	msgMeta, _, header, body, err := p.readPart(mailbox, id.String(), partPath, limit)
	if err != nil {
		return nil, nil, nil, err
	}
	return msgMeta, header, body, nil
}

// GetMessagePartWithData answers both: the part as an entity, its body
// decoded, and its header and body as they are stored, as the IMAP provider
// does.
func (p *Provider) GetMessagePartWithData(mailbox string, id provider.MessageID, partPath []int) (*provider.Message, *message.Entity, []byte, []byte, error) {
	msgMeta, h, header, body, err := p.readPart(mailbox, id.String(), partPath, 0)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	// As GetMessagePart, for a charset alps does not know.
	part, err := provider.DecodePart(message.Header{Header: h}, body)
	if err != nil && !message.IsUnknownCharset(err) {
		return nil, nil, nil, nil, err
	}
	return msgMeta, part, header, body, nil
}

// SetMessagesFlags changes flags and reports each lookup or rename failure.
// Messages already gone are skipped; all other failures remain visible so
// the HTTP layer invalidates cached flags instead of reporting a false star.
func (p *Provider) SetMessagesFlags(mailbox string, ids []provider.MessageID, op provider.FlagOperation) error {
	for _, flag := range op.Flags {
		switch flag {
		case provider.FlagAnswered, provider.FlagSeen, provider.FlagDeleted, provider.FlagDraft, provider.FlagFlagged:
		default:
			return refused("Maildir cannot store flag %q", flag)
		}
	}

	b, err := p.openBox(mailbox)
	if err != nil {
		return err
	}
	defer closeRoot(b.root)

	var errs []error
	for _, id := range ids {
		key := id.String()
		m, err := messageByKey(b, key)
		if err != nil {
			if !errors.Is(err, provider.ErrMessageNotFound) {
				errs = append(errs, fmt.Errorf("finding %s for flags: %w", id, err))
			}
			continue
		}
		currentFlags := m.Flags()

		newFlagsMap := make(map[maildir.Flag]bool)
		for _, f := range currentFlags {
			newFlagsMap[f] = true
		}

		mdOpFlags := providerFlagsToMaildirFlags(op.Flags)

		switch op.Op {
		case provider.FlagOpSet:
			newFlagsMap = make(map[maildir.Flag]bool)
			for _, f := range mdOpFlags {
				newFlagsMap[f] = true
			}
		case provider.FlagOpAdd:
			for _, f := range mdOpFlags {
				newFlagsMap[f] = true
			}
		case provider.FlagOpRemove:
			for _, f := range mdOpFlags {
				delete(newFlagsMap, f)
			}
		}

		var newFlags []maildir.Flag
		for f := range newFlagsMap {
			newFlags = append(newFlags, f)
		}

		if err := m.SetFlags(newFlags); err != nil {
			errs = append(errs, fmt.Errorf("setting flags on %s: %w", id, err))
		}
	}
	return errors.Join(errs...)
}

func (p *Provider) MarkAnswered(mailbox string, id provider.MessageID) error {
	return p.SetMessagesFlags(mailbox, []provider.MessageID{id}, provider.FlagOperation{
		Op:    provider.FlagOpAdd,
		Flags: []provider.Flag{provider.FlagAnswered},
	})
}

func (p *Provider) AppendMessage(mailbox string, msg provider.OutgoingMessageWriter, mboxType provider.MailboxType) (*provider.Mailbox, provider.MessageID, uint32, error) {
	// The adapter passes an empty mailbox and selects the destination by type
	// (Sent/Drafts/...), matching the IMAP backend. Resolve it here — the old
	// code ignored mboxType entirely and delivered everything to INBOX.
	//
	// What is filed by type is the user's own: a message sent, or a draft. It
	// is stored seen, and a draft as a draft, as the IMAP provider appends it;
	// stored unread, every one was counted as new mail in its folder. A
	// message stored into a folder the caller names is stored as it is, as a
	// delivery would be.
	var flags []maildir.Flag
	if mailbox == "" {
		flags = []maildir.Flag{maildir.FlagSeen}
		if mboxType == provider.MailboxTypeDrafts {
			flags = append(flags, maildir.FlagDraft)
		}
		if mbox, err := p.FindMailboxByType(mboxType); err == nil && mbox != nil {
			mailbox = mbox.Name
		} else {
			name, nerr := mailboxNameForType(mboxType)
			if nerr != nil {
				return nil, nil, 0, nerr
			}
			mailbox = name
		}
	}

	dir, err := p.getDir(mailbox)
	if err != nil {
		return nil, nil, 0, err
	}
	root, err := p.makeRoot()
	if err != nil {
		return nil, nil, 0, fmt.Errorf("failed to initialize maildir %q: %w", mailbox, err)
	}
	defer root.Close()
	b := box{root: root, dir: dir}
	// Ensure the destination maildir exists (creates tmp/new/cur); a Sent or
	// Drafts folder may not have been created yet.
	if err := b.init(); err != nil {
		return nil, nil, 0, fmt.Errorf("failed to initialize maildir %q: %w", mailbox, err)
	}

	// Create, unlike a Delivery, says the key it stores the message under,
	// which is the message's ID: a draft save answers it, and the next save
	// replaces the draft by it. The message is written in tmp, under a key
	// no other writer can choose, and moved into cur once it is whole, under
	// a name that carries its flags: it is never listed without them.
	stored, w, err := b.create(flags)
	if err != nil {
		return nil, nil, 0, err
	}

	size, err := msg.WriteTo(w)
	if err != nil {
		abandon(stored, w)
		return nil, nil, 0, err
	}

	if err := w.Close(); err != nil {
		return nil, nil, 0, err
	}

	// The mailbox is non-nil: the adapter dereferences it, which previously
	// panicked.
	return &provider.Mailbox{Name: mailbox, Delimiter: '.', Subscribed: true}, MaildirMessageID(stored.Key()), uint32(size), nil
}

// abandon drops a message Create was writing, which closing w would move
// into cur as it is. The file is removed from tmp first, so that the move
// finds nothing to move; and should it move the file all the same, the file
// is removed from cur.
func abandon(stored *mailFile, w io.WriteCloser) {
	if f, ok := w.(*tmpFile); ok {
		f.root.Remove(f.tmp)
	}
	w.Close()
	stored.Remove()
}

// DeleteMessages removes the messages, and reports each it could not. A
// message that is already gone counts as deleted: what was asked for is so.
// The messages are removed one by one, so those before and after one that
// fails are removed all the same.
func (p *Provider) DeleteMessages(mailbox string, ids []provider.MessageID) error {
	b, err := p.openBox(mailbox)
	if err != nil {
		return err
	}
	defer closeRoot(b.root)
	var errs []error
	for _, id := range ids {
		m, err := messageByKey(b, id.String())
		if errors.Is(err, provider.ErrMessageNotFound) {
			continue
		}
		if err == nil {
			err = m.Remove()
		}
		if err != nil {
			errs = append(errs, fmt.Errorf("deleting %s: %w", id, err))
		}
	}
	return errors.Join(errs...)
}

// MoveMessages moves the messages, and answers the new ID of each it moved.
// One it could not move, a message that is gone among them, is reported, and
// stays where it was: reported as moved, it would be looked for in a folder
// that does not have it.
func (p *Provider) MoveMessages(sourceMailbox, destMailbox string, ids []provider.MessageID) (map[provider.MessageID]provider.MessageID, error) {
	src, dst, err := p.openBoxes(sourceMailbox, destMailbox)
	if err != nil {
		return nil, err
	}
	defer closeRoot(src.root)
	res := make(map[provider.MessageID]provider.MessageID)

	var errs []error
	for _, id := range ids {
		m, err := messageByKey(src, id.String())
		if err == nil {
			err = m.MoveTo(dst)
		}
		if err != nil {
			errs = append(errs, fmt.Errorf("moving %s: %w", id, err))
			continue
		}
		res[id] = MaildirMessageID(m.Key())
	}
	return res, errors.Join(errs...)
}

// copyMessageTo publishes a copy only after both reading and writing finish.
func copyMessageTo(message *mailFile, target box) (*mailFile, error) {
	src, err := message.Open()
	if err != nil {
		return nil, err
	}
	defer src.Close()
	stored, w, err := target.create(message.Flags())
	if err != nil {
		return nil, err
	}
	if _, err := io.Copy(w, src); err != nil {
		abandon(stored, w)
		return nil, err
	}
	if err := w.Close(); err != nil {
		abandon(stored, w)
		return nil, err
	}
	return stored, nil
}

// CopyMessages copies the messages, and answers the ID of each copy, as
// MoveMessages does.
func (p *Provider) CopyMessages(sourceMailbox, destMailbox string, ids []provider.MessageID) (map[provider.MessageID]provider.MessageID, error) {
	src, dst, err := p.openBoxes(sourceMailbox, destMailbox)
	if err != nil {
		return nil, err
	}
	defer closeRoot(src.root)
	res := make(map[provider.MessageID]provider.MessageID)

	var errs []error
	for _, id := range ids {
		m, err := messageByKey(src, id.String())
		var copied *mailFile
		if err == nil {
			// CopyTo closes its writer even after a read error, publishing
			// an empty or partial copy. Only a completed copy may reach cur.
			copied, err = copyMessageTo(m, dst)
		}
		if err != nil {
			errs = append(errs, fmt.Errorf("copying %s: %w", id, err))
			continue
		}
		res[id] = MaildirMessageID(copied.Key())
	}
	return res, errors.Join(errs...)
}
