package alpsbase

import (
	"encoding/json"
	"strings"
	"testing"
)

// The browser refuses a signature too large to store before it is sent, and
// measures it the way it is stored here. The same signature is measured in
// frontend/test/html-signature.test.ts.
func TestStoredSignatureSize(t *testing.T) {
	size := func(text, html string) int {
		t.Helper()
		raw, err := json.Marshal(storedSignature{Text: text, HTML: html})
		if err != nil {
			t.Fatal(err)
		}
		return len(raw)
	}
	if got := size("Ada \"A\"\n\U0001f642", "<b>R&amp;D\u2028\t\u00e9</b>"); got != 85 {
		t.Errorf("stored in %d bytes, and the browser counts 85", got)
	}
	if got := size("Ada \"A\"\n\b\U0001f642", "<b>R&amp;D\f\u2028\t\u00e9</b>"); got != 89 {
		t.Errorf("stored in %d bytes, and the browser counts 89", got)
	}

	room := maxSignatureEntry - size("Ada", "")
	fits := &Settings{Signature: "Ada", SignatureHTML: strings.Repeat("x", room)}
	if signature, err := fits.splitSignature(); err != nil || signature == nil || !fits.SignatureStored || fits.SignatureHTML != "" {
		t.Errorf("the largest signature: %v, stored %v, %d bytes left in the record", err, fits.SignatureStored, len(fits.SignatureHTML))
	}
	over := &Settings{Signature: "Ada", SignatureHTML: strings.Repeat("x", room+1)}
	if _, err := over.splitSignature(); err == nil {
		t.Error("a signature over the limit is taken")
	}
}
