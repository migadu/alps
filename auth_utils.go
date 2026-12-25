package alps

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"

	"github.com/migadu/alps/provider"
)

// webAuthnKey is the store entry holding the account's WebAuthn credentials.
const webAuthnKey = "webauthn"

// ReadWebAuthn reads the account's WebAuthn record into out, and returns
// provider.ErrNoStoreEntry when there is none.
//
// The record is read from the server every time, not from what this session's
// connection last saw. Another session, on this node or another, may have
// added or removed a key since, and what a session may change depends on
// whether the account has one.
//
// A record that does not decode at all is removed, and reads as none. No
// version of alps can check a credential in it, and kept, it would stop every
// sign-in to the account. A value of the wrong type inside the record keeps
// what out held, and the rest is read.
func (s *Session) ReadWebAuthn(out interface{}) error {
	err := s.readWebAuthn(out)
	var typeErr *json.UnmarshalTypeError
	var syntaxErr *json.SyntaxError
	if errors.As(err, &typeErr) && typeErr.Field != "" {
		return nil
	}
	if !((errors.As(err, &typeErr) && typeErr.Field == "") || errors.As(err, &syntaxErr)) {
		return err
	}
	return s.WithWebAuthnRecord(func(record *WebAuthnRecord) error {
		return record.Read(out)
	})
}

// webAuthnEnabled reports whether signing in to the account takes a second
// factor: it is on, with at least one security key or an authenticator app.
func (s *Session) webAuthnEnabled() (bool, error) {
	id, err := s.signInFactors()
	return id != "", err
}

// Only the enrolled factors identify this generation. Signature counters,
// the last TOTP step, recovery code use and display names change independently.
type factorRecord struct {
	Enabled     bool `json:"enabled"`
	Credentials []struct {
		Credential struct {
			ID        string `json:"id"`
			PublicKey string `json:"publicKey"`
		} `json:"credential"`
		AddedAt string `json:"added_at"`
	} `json:"credentials"`
	TOTP struct {
		Secret string `json:"secret_enc"`
	} `json:"totp"`
}

func (f factorRecord) fingerprint() string {
	if !f.Enabled || len(f.Credentials) == 0 && f.TOTP.Secret == "" {
		return ""
	}
	raw, _ := json.Marshal(f)
	digest := sha256.Sum256(raw)
	return hex.EncodeToString(digest[:])
}

func (s *Session) signInFactors() (string, error) {
	var factors factorRecord
	if err := s.ReadWebAuthn(&factors); errors.Is(err, provider.ErrNoStoreEntry) {
		return "", nil
	} else if err != nil {
		return "", err
	}
	return factors.fingerprint(), nil
}

// TrustLinkedAccountsVersion is stored beside trust in linked accounts, as
// trust_linked_accounts_version, when it is turned on. It names the rules
// trust was turned on under: on an account with a second factor, by a session
// that gave it, with the account's password.
//
// Trust stored without it was turned on before those rules, when any session
// of the account could turn it on, one that never gave the second factor
// included, and with no key on the account at all. Such trust is read as off
// (see TrustCounts), and the record's next save drops it: the account's owner
// turns it on again, under the rules, if they want it.
const TrustLinkedAccountsVersion = 1

// TrustCounts reports whether trust in linked accounts, as stored in an
// account's WebAuthn record with factors second factors (its security keys,
// and its authenticator app), lets a linked account that gave its own second
// factor switch to the account without giving the account's. It must be on,
// beside a factor, and turned on under the rules that hold now. This is the
// one place that decides it.
func TrustCounts(trust bool, version, factors int) bool {
	return trust && factors > 0 && version >= TrustLinkedAccountsVersion
}

// TrustsLinkedAccounts reports whether the account lets a linked account that
// signed in with its second factor switch to it without asking for one. See
// TrustCounts.
func (s *Session) TrustsLinkedAccounts() (bool, error) {
	var data struct {
		Credentials []json.RawMessage `json:"credentials"`
		Trust       bool              `json:"trust_linked_accounts"`
		Version     int               `json:"trust_linked_accounts_version"`
		TOTP        struct {
			Secret string `json:"secret_enc"`
		} `json:"totp"`
	}
	if err := s.ReadWebAuthn(&data); errors.Is(err, provider.ErrNoStoreEntry) {
		return false, nil
	} else if err != nil {
		return false, err
	}
	factors := len(data.Credentials)
	if data.TOTP.Secret != "" {
		factors++
	}
	return TrustCounts(data.Trust, data.Version, factors), nil
}
