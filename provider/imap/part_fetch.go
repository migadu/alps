package imap

import (
	"fmt"
	"io"

	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
)

// fetchParts retains at most budget body bytes across one UID's FETCH, even
// when the server sends more than the partials requested. Reader sections
// that do not fit are left out and can be downloaded separately. A download
// or draft must be complete.
func (p *IMAPProvider) fetchParts(uid imap.UID, options *imap.FetchOptions, budget int64, reader bool) (*imapclient.FetchMessageBuffer, error) {
	fetch := func() (*imapclient.FetchMessageBuffer, error) {
		cmd := p.client.Fetch(imap.UIDSetNum(uid), options)
		msg, err := collectParts(cmd.Next(), budget, reader, len(options.BodySection)+len(options.BinarySection))
		// Drain any skipped literal and check the tagged completion before
		// returning a result or reusing this connection.
		if closeErr := cmd.Close(); closeErr != nil {
			return nil, closeErr
		}
		return msg, err
	}
	msg, err := fetch()
	if err == nil && msg == nil && p.arrivedSinceSelect(uid) {
		if p.client.Noop().Wait() == nil {
			msg, err = fetch()
		}
	}
	if err != nil {
		return nil, fmt.Errorf("failed to fetch message parts: %w", err)
	}
	if msg == nil {
		return nil, fmt.Errorf("UID %d: %w", uid, provider.ErrMessageNotFound)
	}
	return msg, nil
}

func collectParts(data *imapclient.FetchMessageData, budget int64, reader bool, sections int) (*imapclient.FetchMessageBuffer, error) {
	if data == nil {
		return nil, nil
	}
	remainingHeaders := int64(provider.MaxPartHeaderBytes)
	read := func(lit imap.LiteralReader, header bool) ([]byte, error) {
		if sections == 0 {
			return nil, fmt.Errorf("unexpected extra FETCH section")
		}
		sections--
		if lit == nil {
			return nil, nil
		}
		remaining := &budget
		if header {
			remaining = &remainingHeaders
		}
		size := lit.Size()
		if size < 0 || size > *remaining || size > provider.MaxPartBytes {
			if reader && !header {
				// Next discards the literal without buffering it.
				return nil, nil
			}
			return nil, provider.ErrPartTooLarge
		}
		*remaining -= size
		b := make([]byte, size)
		_, err := io.ReadFull(lit, b)
		return b, err
	}

	msg := &imapclient.FetchMessageBuffer{SeqNum: data.SeqNum}
	for item := data.Next(); item != nil; item = data.Next() {
		switch v := item.(type) {
		case imapclient.FetchItemDataUID:
			msg.UID = v.UID
		case imapclient.FetchItemDataFlags:
			msg.Flags = v.Flags
		case imapclient.FetchItemDataEnvelope:
			msg.Envelope = v.Envelope
		case imapclient.FetchItemDataBodyStructure:
			msg.BodyStructure = v.BodyStructure
		case imapclient.FetchItemDataRFC822Size:
			msg.RFC822Size = v.Size
		case imapclient.FetchItemDataBodySection:
			header := v.Section.Specifier == imap.PartSpecifierHeader || v.Section.Specifier == imap.PartSpecifierMIME
			b, err := read(v.Literal, header)
			if err != nil {
				return nil, err
			}
			msg.BodySection = append(msg.BodySection, imapclient.FetchBodySectionBuffer{Section: v.Section, Bytes: b})
		case imapclient.FetchItemDataBinarySection:
			b, err := read(v.Literal, false)
			if err != nil {
				return nil, err
			}
			msg.BinarySection = append(msg.BinarySection, imapclient.FetchBinarySectionBuffer{Section: v.Section, Bytes: b})
		}
	}
	return msg, nil
}
