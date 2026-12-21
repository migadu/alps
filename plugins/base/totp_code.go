package alpsbase

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/subtle"
	"encoding/base32"
	"encoding/binary"
	"fmt"
	"net/url"
	"strings"
	"time"
)

// The codes of an authenticator app, as RFC 6238 makes them, with the
// parameters every such app knows: HMAC-SHA-1, six digits, a new code every
// thirty seconds. An app asked for anything else may quietly use these
// instead, and its codes would never match.
const (
	totpPeriod     = 30
	totpDigits     = 6
	totpSecretSize = 20
	// A code is taken from the step before and the step after as well, for a
	// clock that is a little off and a code typed as it runs out.
	totpDrift = 1
)

// The secret as the app takes it: base32, without padding.
var totpEncoding = base32.StdEncoding.WithPadding(base32.NoPadding)

// newTOTPSecret makes the secret an authenticator app and the account share.
func newTOTPSecret() (string, error) {
	raw := make([]byte, totpSecretSize)
	if _, err := rand.Read(raw); err != nil {
		return "", fmt.Errorf("failed to generate an authenticator secret: %v", err)
	}
	return totpEncoding.EncodeToString(raw), nil
}

// totpStep is the thirty-second step t falls in.
func totpStep(t time.Time) int64 {
	return t.Unix() / totpPeriod
}

// totpCode is the code of secret at step.
func totpCode(secret string, step int64) (string, error) {
	key, err := totpEncoding.DecodeString(secret)
	if err != nil {
		return "", fmt.Errorf("authenticator secret does not decode: %v", err)
	}
	var counter [8]byte
	binary.BigEndian.PutUint64(counter[:], uint64(step))
	mac := hmac.New(sha1.New, key)
	mac.Write(counter[:])
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0x0f
	value := binary.BigEndian.Uint32(sum[offset:offset+4]) & 0x7fffffff
	return fmt.Sprintf("%0*d", totpDigits, value%1000000), nil
}

// normalTOTPCode is a code as it may be typed: with the space some apps show
// in its middle, or around it.
func normalTOTPCode(written string) string {
	return strings.Join(strings.Fields(written), "")
}

// matchTOTP finds the step, of those around now, whose code is the one
// written. Every step is compared, whichever matches.
func matchTOTP(secret, written string, now time.Time) (step int64, ok bool) {
	code := normalTOTPCode(written)
	if len(code) != totpDigits {
		return 0, false
	}
	current := totpStep(now)
	for candidate := current - totpDrift; candidate <= current+totpDrift; candidate++ {
		want, err := totpCode(secret, candidate)
		if err != nil {
			return 0, false
		}
		if subtle.ConstantTimeCompare([]byte(want), []byte(code)) == 1 {
			step, ok = candidate, true
		}
	}
	return step, ok
}

// totpURI is what the app reads, from a QR code, to take the secret in: who
// issued it, for which account, and the parameters, said outright.
func totpURI(issuer, account, secret string) string {
	query := url.Values{
		"secret":    {secret},
		"issuer":    {issuer},
		"algorithm": {"SHA1"},
		"digits":    {fmt.Sprint(totpDigits)},
		"period":    {fmt.Sprint(totpPeriod)},
	}
	// Spaces as %20: some apps show a + as it is written.
	label := url.PathEscape(issuer + ":" + account)
	return "otpauth://totp/" + label + "?" + strings.ReplaceAll(query.Encode(), "+", "%20")
}
