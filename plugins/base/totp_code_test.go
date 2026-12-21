package alpsbase

import (
	"encoding/base32"
	"net/url"
	"testing"
	"time"
)

// The secret of RFC 6238's test vectors, as an app takes it.
var rfcSecret = base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString([]byte("12345678901234567890"))

// The codes are those of RFC 6238, appendix B, for SHA-1: its eight digits,
// read to six as an app shows them.
func TestTOTPCode_IsTheOneRFC6238Gives(t *testing.T) {
	for at, want := range map[int64]string{
		59:          "287082",
		1111111109:  "081804",
		1111111111:  "050471",
		1234567890:  "005924",
		2000000000:  "279037",
		20000000000: "353130",
	} {
		got, err := totpCode(rfcSecret, totpStep(time.Unix(at, 0)))
		if err != nil {
			t.Fatal(err)
		}
		if got != want {
			t.Errorf("code at %d is %s, want %s", at, got, want)
		}
	}
}

// A code is taken from the step it belongs to and from the one on either
// side, and from no other. It is read as typed, with the space an app shows.
func TestMatchTOTP_TakesACodeFromTheStepsAroundNow(t *testing.T) {
	now := time.Unix(1111111111, 0)
	here := totpStep(now)
	for offset, want := range map[int64]bool{-2: false, -1: true, 0: true, 1: true, 2: false} {
		code, err := totpCode(rfcSecret, here+offset)
		if err != nil {
			t.Fatal(err)
		}
		step, ok := matchTOTP(rfcSecret, code, now)
		if ok != want {
			t.Errorf("a code %d steps away: taken %v, want %v", offset, ok, want)
		}
		if ok && step != here+offset {
			t.Errorf("a code %d steps away is read as step %d, want %d", offset, step, here+offset)
		}
	}

	for _, written := range []string{"050 471", " 050471 ", "050471\n"} {
		if _, ok := matchTOTP(rfcSecret, written, now); !ok {
			t.Errorf("the code written %q is refused", written)
		}
	}
	for _, written := range []string{"", "50471", "0504710", "05047a", "050472"} {
		if _, ok := matchTOTP(rfcSecret, written, now); ok {
			t.Errorf("%q is taken for a code", written)
		}
	}
	if _, ok := matchTOTP("not base32!", "050471", now); ok {
		t.Error("a secret that does not decode took a code")
	}
}

// A new secret is 160 bits, in the base32 an app takes, and no two are alike.
func TestNewTOTPSecret(t *testing.T) {
	a, err := newTOTPSecret()
	if err != nil {
		t.Fatal(err)
	}
	b, _ := newTOTPSecret()
	if a == b {
		t.Fatal("two secrets are the same")
	}
	raw, err := totpEncoding.DecodeString(a)
	if err != nil || len(raw) != 20 {
		t.Fatalf("secret %q decodes to %d bytes (%v), want 20", a, len(raw), err)
	}
}

// The address an app reads says who issued the secret, for which account,
// and with which parameters.
func TestTOTPURI(t *testing.T) {
	uri := totpURI("Alps Webmail", "alice@example.org", "JBSWY3DPEHPK3PXP")
	u, err := url.Parse(uri)
	if err != nil {
		t.Fatal(err)
	}
	if u.Scheme != "otpauth" || u.Host != "totp" || u.Path != "/Alps Webmail:alice@example.org" {
		t.Errorf("address %q is for %s://%s%s", uri, u.Scheme, u.Host, u.Path)
	}
	for key, want := range map[string]string{
		"secret": "JBSWY3DPEHPK3PXP", "issuer": "Alps Webmail", "algorithm": "SHA1", "digits": "6", "period": "30",
	} {
		if got := u.Query().Get(key); got != want {
			t.Errorf("%s is %q, want %q", key, got, want)
		}
	}
	if want := "otpauth://totp/Alps%20Webmail:alice@example.org?algorithm=SHA1&digits=6&issuer=Alps%20Webmail&period=30&secret=JBSWY3DPEHPK3PXP"; uri != want {
		t.Errorf("address is\n%s, want\n%s", uri, want)
	}
}
