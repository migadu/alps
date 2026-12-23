package alpsbase

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/migadu/alps/provider"
)

// signatureKey is the entry of a formatted signature too large for the
// settings record.
const signatureKey = "base.signature"

const (
	// maxSignatureHTML is the most HTML the settings record itself holds. The
	// record shares one METADATA entry with every other setting, and a version
	// of alps that knows no other place refuses to read a record with more.
	maxSignatureHTML = 16 << 10
	// maxSignatureEntry is the most a signature's own entry takes, as it is
	// stored. sora accepts values of up to 64 KiB.
	maxSignatureEntry = 60 << 10
)

// storedSignature is what signatureKey holds. The text is the one in the
// settings record, which tells whether the two belong together: another
// client may have changed one between the writes of both.
type storedSignature struct {
	Text string `json:"text"`
	HTML string `json:"html"`
}

// splitSignature takes a signature too large for the record out of it, and
// returns it for its own entry. A smaller one stays, and it returns nil.
func (s *Settings) splitSignature() (*storedSignature, error) {
	if len(s.SignatureHTML) <= maxSignatureHTML {
		return nil, nil
	}
	signature := &storedSignature{Text: s.Signature, HTML: s.SignatureHTML}
	raw, err := json.Marshal(signature)
	if err != nil {
		return nil, err
	}
	if len(raw) > maxSignatureEntry {
		return nil, errors.New("signature HTML exceeds 60 KiB")
	}
	s.SignatureHTML, s.SignatureStored = "", true
	return signature, nil
}

// readStoredSignature puts the signature kept in its own entry back where a
// client reads it. One that is missing, unreadable or another text's leaves
// the text alone. A failed read is an error, since a client would take a
// signature without its HTML for one changed elsewhere.
func (s *Settings) readStoredSignature(store provider.Store) error {
	s.SignatureStored = false
	var signature storedSignature
	err := provider.GetFresh(store, signatureKey, &signature)
	var typeErr *json.UnmarshalTypeError
	var syntaxErr *json.SyntaxError
	switch {
	case errors.Is(err, provider.ErrNoStoreEntry), errors.As(err, &typeErr), errors.As(err, &syntaxErr):
		return nil
	case err != nil:
		return fmt.Errorf("failed to load signature: %w", err)
	}
	if signature.Text == s.Signature {
		s.SignatureHTML = signature.HTML
	}
	return nil
}
