package maildir

import (
	"errors"
	"io"
	"strings"
	"testing"

	"github.com/emersion/go-message/textproto"
	"github.com/migadu/alps/provider"
)

func TestStoredHeaderStopsAtItsBudget(t *testing.T) {
	const limit = provider.MaxPartHeaderBytes
	r := strings.NewReader("X-Note: " + strings.Repeat("a", 2*limit) + "\r\n\r\nbody")
	_, err := readStoredMessage(r)
	if !errors.Is(err, provider.ErrPartTooLarge) {
		t.Errorf("oversized header: %v", err)
	}
	if n := r.Size() - int64(r.Len()); n > limit+1 {
		t.Errorf("read %d bytes for a %d-byte header budget", n, limit)
	}

	// A buffered body byte may already have been read at the boundary.
	// The body also has to continue past the header reader's limit.
	for _, n := range []int{limit, limit - 1, 16} {
		header := "X: " + strings.Repeat("x", n-7) + "\r\n\r\n"
		body := strings.Repeat("b", limit+1)
		part, err := readStoredMessage(strings.NewReader(header + body))
		if err != nil {
			t.Fatalf("%d-byte header: %v", n, err)
		}
		got, err := io.ReadAll(part.body)
		if err != nil || string(got) != body {
			t.Fatalf("%d-byte header left %d body bytes: %v", n, len(got), err)
		}
	}
}

func TestPartHeaderChecksSpaceBeforeWriting(t *testing.T) {
	const limit = provider.MaxPartHeaderBytes
	stored := "X: " + strings.Repeat("x", limit-6) + "\n\n"
	part, err := readStoredMessage(strings.NewReader(stored))
	if err != nil {
		t.Fatal(err)
	}
	var buf partHeaderBuffer
	// With CRLF line endings the last blank line no longer fits.
	if err := textproto.WriteHeader(&buf, part.header); !errors.Is(err, provider.ErrPartTooLarge) || buf.Len() != limit-1 {
		t.Fatalf("wrote %d header bytes: %v", buf.Len(), err)
	}
}

func TestMaildirPartHeaderBudget(t *testing.T) {
	const limit = provider.MaxPartHeaderBytes
	header := "X: " + strings.Repeat("a", limit-7) + "\r\n\r\n"
	large := "X: " + strings.Repeat("a", limit-6) + "\r\n\r\n"
	const outer = "Content-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\n"
	const attached = outer + "Content-Type: message/rfc822\r\n\r\n"
	const end = "\r\n--b--\r\n"
	for _, tc := range []struct {
		name, raw              string
		path                   []int
		wantMetadata, wantPart error
	}{
		{"at limit", header + "body", nil, nil, nil},
		{"attached at limit", attached + header + "body" + end, []int{1, 1}, nil, nil},
		{"message", large + "body", nil, provider.ErrPartTooLarge, provider.ErrPartTooLarge},
		{"multipart", outer + large + "body" + end, []int{1}, provider.ErrPartTooLarge, provider.ErrPartTooLarge},
		{"attached", attached + large + "body" + end, []int{1, 1}, provider.ErrPartTooLarge, provider.ErrPartTooLarge},
		// Bare LF is expanded to CRLF on output. The stored header fits.
		{"serialized", strings.ReplaceAll(large, "\r\n", "\n") + "body", nil, nil, provider.ErrPartTooLarge},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// Check stored traversal independently of the metadata pass
			// that a raw download performs first.
			part, err := readStoredMessage(strings.NewReader(tc.raw))
			if err == nil {
				_, err = messagePart(part, tc.path)
			}
			if !errors.Is(err, tc.wantMetadata) {
				t.Errorf("stored part: %v, want %v", err, tc.wantMetadata)
			}
			p := NewProvider(t.TempDir(), "ada@example.com")
			_, id, _, err := p.AppendMessage("INBOX", &mockMessage{content: []byte(tc.raw)}, 0)
			if err != nil {
				t.Fatal(err)
			}
			if _, err := p.GetMessageMetadata("INBOX", id); !errors.Is(err, tc.wantMetadata) {
				t.Errorf("metadata: %v, want %v", err, tc.wantMetadata)
			}
			_, h, b, err := p.GetMessagePartRaw("INBOX", id, tc.path, 0)
			if !errors.Is(err, tc.wantPart) {
				t.Fatalf("raw part: %v, want %v", err, tc.wantPart)
			}
			if err == nil && (string(h) != header || string(b) != "body") {
				t.Errorf("got %d header bytes and %d body bytes", len(h), len(b))
			}
		})
	}
}
