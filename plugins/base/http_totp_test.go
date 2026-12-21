package alpsbase

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/fernet/fernet-go"
	"github.com/go-webauthn/webauthn/webauthn"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/multi"
)

// These tests are about the authenticator app: a second factor beside the
// security keys, whose code of the moment answers a sign-in as a key does.

// totpClock is the clock the codes are read against, for a test to move.
type totpClock struct{ now time.Time }

// withTOTPClock puts the codes of this test on a clock of its own, which
// stands still until the test moves it.
func withTOTPClock(t *testing.T) *totpClock {
	t.Helper()
	clock := &totpClock{now: time.Now()}
	was := totpNow
	totpNow = func() time.Time { return clock.now }
	t.Cleanup(func() { totpNow = was })
	return clock
}

// nextCode moves the clock to the next code, as half a minute does.
func (c *totpClock) nextCode() {
	c.now = c.now.Add(totpPeriod * time.Second)
}

// appCode is the code an app holding secret shows, steps codes from now.
func (c *totpClock) appCode(t *testing.T, secret string, steps int64) string {
	t.Helper()
	code, err := totpCode(secret, totpStep(c.now)+steps)
	if err != nil {
		t.Fatal(err)
	}
	return code
}

// beginTOTP asks for the secret of a new authenticator app.
func (s *testServer) beginTOTP() (response, string) {
	s.t.Helper()
	r := s.do("POST", "/settings/2fa/totp/begin", nil)
	if r.status != http.StatusOK {
		return r, ""
	}
	var answer struct{ Secret string }
	r.json(s.t, &answer)
	if answer.Secret == "" {
		s.t.Fatalf("no secret in %s", r.body)
	}
	return r, answer.Secret
}

// finishTOTP gives the app's code, which adds the app.
func (s *testServer) finishTOTP(code string) response {
	s.t.Helper()
	return s.do("POST", "/settings/2fa/totp/finish", map[string]string{"code": code})
}

// enrolTOTP adds an authenticator app to the account, the whole way through,
// and returns its secret and the recovery codes the answer shows. The clock
// is left at the next code: the one that added the app is taken.
func (s *testServer) enrolTOTP(clock *totpClock) (secret string, codes []string) {
	s.t.Helper()
	r, secret := s.beginTOTP()
	s.expect(r, http.StatusOK)
	r = s.finishTOTP(clock.appCode(s.t, secret, 0))
	s.expect(r, http.StatusOK)
	var answer struct {
		RecoveryCodes []string `json:"recovery_codes"`
	}
	r.json(s.t, &answer)
	clock.nextCode()
	return secret, answer.RecoveryCodes
}

// giveTOTP answers the second factor this browser's sign-in waits for with an
// authenticator app's code.
func (s *testServer) giveTOTP(code string) response {
	s.t.Helper()
	return s.do("POST", "/webauthn/verify/totp", map[string]string{"code": code})
}

// removeTOTP asks for the authenticator app to be removed, giving password.
func (s *testServer) removeTOTP(password string) response {
	s.t.Helper()
	return s.do("POST", "/settings/2fa/totp/delete", map[string]string{"current_password": password})
}

// The answer that begins an app says what the app needs: the secret, and the
// address a QR code carries it in. Nothing is written until the app has given
// a code, and the sign-in asks for nothing until then.
func TestHTTP_AnAuthenticatorAppIsAddedOnceItGivesACode(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	if page := s.webAuthnSettings(); page.TOTPEnabled || !page.TOTPAvailable {
		t.Fatalf("before an app is added the settings say %+v", page)
	}

	r, secret := s.beginTOTP()
	s.expect(r, http.StatusOK)
	var begun struct {
		URI    string
		Digits int
		Period int
	}
	r.json(t, &begun)
	u, err := url.Parse(begun.URI)
	if err != nil || u.Scheme != "otpauth" || u.Query().Get("secret") != secret || u.Query().Get("issuer") != "alps" || !strings.HasSuffix(u.Path, ":"+testUser) {
		t.Errorf("the address is %q (%v), want one for %s with the secret", begun.URI, err, testUser)
	}
	if begun.Digits != 6 || begun.Period != 30 {
		t.Errorf("codes of %d digits every %d seconds, want 6 and 30", begun.Digits, begun.Period)
	}
	if _, kept := s.storedWebAuthn(); kept {
		t.Fatal("a record was written before the app gave a code")
	}

	expectError(t, s.finishTOTP(""), http.StatusBadRequest, "code_required")
	wrong := clock.appCode(t, secret, 5)
	expectError(t, s.finishTOTP(wrong), http.StatusBadRequest, "wrong_code")
	if _, kept := s.storedWebAuthn(); kept {
		t.Fatal("a wrong code added the app")
	}
	var got map[string]any
	r = s.anotherBrowser().signIn()
	r.json(t, &got)
	if got["requires_2fa"] == true {
		t.Fatal("an app that was never added is asked for")
	}

	s.expect(s.finishTOTP(clock.appCode(t, secret, 0)), http.StatusOK)
	page := s.webAuthnSettings()
	if !page.Enabled || !page.TOTPEnabled || page.TOTPAddedAt == "" || page.CredentialCount != 0 {
		t.Errorf("after the app is added the settings say %+v", page)
	}
	s.atTheKey()
	// Adding it proved the app, so the session goes on.
	s.mailbox("INBOX")
}

// As the first key does, an app added to an account without a second factor
// comes with ten recovery codes. One added beside a key comes with none, and
// neither does a key added beside the app.
func TestHTTP_TheFirstFactorComesWithRecoveryCodes(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	_, codes := s.enrolTOTP(clock)
	if len(codes) != 10 {
		t.Fatalf("the app came with %d recovery codes, want 10", len(codes))
	}
	if more := s.enrolKeyForCodes(newSoftKey(t), "laptop"); len(more) != 0 {
		t.Errorf("a key added beside the app came with codes: %v", more)
	}
	if left := s.recoveryCodesLeft(); left != 10 {
		t.Errorf("%d codes left, want 10", left)
	}
	b := s.atTheKey()
	b.expect(b.giveRecoveryCode(codes[0]), http.StatusOK)
	b.mailbox("INBOX")

	other := newTestServer(t)
	other.withWebAuthn()
	other.login()
	other.firstKeyCodes(newSoftKey(t), "laptop")
	if _, more := other.enrolTOTP(clock); len(more) != 0 {
		t.Errorf("an app added beside a key came with codes: %v", more)
	}
}

// The app's code signs in to an account that has no key at all: the answer
// that begins the second factor has no challenge for a key, and says that a
// code is taken.
func TestHTTP_AnAuthenticatorCodeSignsIn(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)

	b := s.atTheKey()
	if r := b.do("GET", "/mailboxes/INBOX", nil); r.status == http.StatusOK {
		t.Fatal("the mail was open before the second factor was given")
	}
	begin := b.do("POST", "/webauthn/verify/begin", nil)
	b.expect(begin, http.StatusOK)
	var options map[string]any
	begin.json(t, &options)
	if options["totpAvailable"] != true || options["recoveryCodesAvailable"] != true {
		t.Errorf("the second factor begins with %s, want a code taken", begin.body)
	}
	if _, has := options["publicKey"]; has {
		t.Errorf("an account without a key is given a key's challenge: %s", begin.body)
	}

	r := b.giveTOTP(clock.appCode(t, secret, 0))
	b.expect(r, http.StatusOK)
	var answer struct {
		Success  bool
		Username string
	}
	r.json(t, &answer)
	if !answer.Success || answer.Username != testUser {
		t.Fatalf("answered %s, want success for %s", r.body, testUser)
	}
	b.mailbox("INBOX")
	if session := b.signedInSession(); !session.IsAuthenticated2FA() {
		t.Error("the session has not given the second factor")
	}
}

// An account with a key and an app is asked for the key, and told that a code
// is taken too. Either signs in.
func TestHTTP_AKeyOrTheAppSignsIn(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	key := newSoftKey(t)
	s.enrolKey(key, "laptop")
	secret, _ := s.enrolTOTP(clock)

	b := s.atTheKey()
	begin := b.do("POST", "/webauthn/verify/begin", nil)
	b.expect(begin, http.StatusOK)
	var options map[string]any
	begin.json(t, &options)
	if options["totpAvailable"] != true || options["publicKey"] == nil {
		t.Errorf("the second factor begins with %s, want a key's challenge and a code taken", begin.body)
	}
	b.expect(b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusOK)
	b.mailbox("INBOX")

	c, r := s.signInWithKey(key, 1)
	c.expect(r, http.StatusOK)
	c.mailbox("INBOX")

	// An account with keys alone is not told that a code is taken.
	other := newTestServer(t)
	other.withWebAuthn()
	other.login()
	other.enrolKey(newSoftKey(t), "laptop")
	p := other.atTheKey()
	begin = p.do("POST", "/webauthn/verify/begin", nil)
	p.expect(begin, http.StatusOK)
	begin.json(t, &options)
	if options["totpAvailable"] != false {
		t.Errorf("an account without an app begins with %s", begin.body)
	}
	expectError(t, p.giveTOTP("123456"), http.StatusBadRequest, "no_totp")
}

// The answer to the password says when the code is what comes next, so the
// page that took it shows the code's page and not the key's first: for an
// account with an app and no key, and for one whose keys cannot be asked for
// on this site. An account that will be asked for a key is told nothing more.
func TestHTTP_ThePasswordsAnswerSaysWhenTheCodeComesNext(t *testing.T) {
	clock := withTOTPClock(t)
	awaited := func(s *testServer) map[string]any {
		t.Helper()
		b := s.anotherBrowser()
		r := b.signIn()
		b.expect(r, http.StatusOK)
		var got map[string]any
		r.json(t, &got)
		if got["requires_2fa"] != true {
			t.Fatalf("signing in answered %v, want requires_2fa", got)
		}
		return got
	}

	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	s.enrolTOTP(clock)
	if got := awaited(s); got["second_factor"] != "totp" {
		t.Errorf("an account with an app alone is answered %v, want the code named", got)
	}

	s.enrolKey(newSoftKey(t), "laptop")
	if got := awaited(s); got["second_factor"] != nil {
		t.Errorf("an account with a key is answered %v, want no factor named", got)
	}

	elsewhere, err := webauthn.New(&webauthn.Config{RPDisplayName: "alps", RPOrigins: []string{"https://elsewhere.example"}})
	if err != nil {
		t.Fatal(err)
	}
	s.server.WebAuthn = elsewhere
	if got := awaited(s); got["second_factor"] != "totp" {
		t.Errorf("where the keys cannot be asked for, the answer is %v, want the code named", got)
	}

	keys := newTestServer(t)
	keys.withWebAuthn()
	keys.login()
	keys.enrolKey(newSoftKey(t), "laptop")
	if got := awaited(keys); got["second_factor"] != nil {
		t.Errorf("an account with keys alone is answered %v, want no factor named", got)
	}
}

// On a site where the account's keys cannot be asked for, the app's code
// still signs in: the second factor begins without a key's challenge. With
// keys alone it is refused there, as before.
func TestHTTP_TheAppSignsInWhereTheKeysCannotBeAskedFor(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	s.enrolKey(newSoftKey(t), "laptop")
	elsewhere, err := webauthn.New(&webauthn.Config{RPDisplayName: "alps", RPOrigins: []string{"https://elsewhere.example"}})
	if err != nil {
		t.Fatal(err)
	}
	enrolled := s.server.WebAuthn

	s.server.WebAuthn = elsewhere
	b := s.atTheKey()
	b.expect(b.do("POST", "/webauthn/verify/begin", nil), http.StatusForbidden)

	s.server.WebAuthn = enrolled
	secret, _ := s.enrolTOTP(clock)
	s.server.WebAuthn = elsewhere
	begin := b.do("POST", "/webauthn/verify/begin", nil)
	b.expect(begin, http.StatusOK)
	var options map[string]any
	begin.json(t, &options)
	if _, has := options["publicKey"]; has || options["totpAvailable"] != true {
		t.Errorf("the second factor begins with %s, want a code taken and no key", begin.body)
	}
	b.expect(b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusOK)
	b.mailbox("INBOX")
}

// A code is taken once. The one that added the app does not sign in, a code
// that signed in does not sign in again, and neither does an earlier one,
// though it is still within the steps a code is taken from.
func TestHTTP_AnAuthenticatorCodeWorksOnce(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)

	b := s.atTheKey()
	expectError(t, b.giveTOTP(clock.appCode(t, secret, -1)), http.StatusBadRequest, "wrong_code")
	if r := b.do("GET", "/mailboxes/INBOX", nil); r.status == http.StatusOK {
		t.Fatal("the code that added the app opened the mail")
	}
	code := clock.appCode(t, secret, 1)
	b.expect(b.giveTOTP(code), http.StatusOK)

	c := s.atTheKey()
	expectError(t, c.giveTOTP(code), http.StatusBadRequest, "wrong_code")
	expectError(t, c.giveTOTP(clock.appCode(t, secret, 0)), http.StatusBadRequest, "wrong_code")
	if r := c.do("GET", "/mailboxes/INBOX", nil); r.status == http.StatusOK {
		t.Fatal("a code already taken opened the mail")
	}
	clock.nextCode()
	clock.nextCode()
	c.expect(c.giveTOTP(clock.appCode(t, secret, 0)), http.StatusOK)
	c.mailbox("INBOX")
}

// A clock a little off still signs in: the code before and the code after
// are taken. One further away is not.
func TestHTTP_AnAuthenticatorCodeAllowsForAClockALittleOff(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)
	clock.nextCode()
	clock.nextCode()

	b := s.atTheKey()
	expectError(t, b.giveTOTP(clock.appCode(t, secret, 2)), http.StatusBadRequest, "wrong_code")
	expectError(t, b.giveTOTP(clock.appCode(t, secret, -2)), http.StatusBadRequest, "wrong_code")
	b.expect(b.giveTOTP(clock.appCode(t, secret, -1)), http.StatusOK)
	c := s.atTheKey()
	c.expect(c.giveTOTP(clock.appCode(t, secret, 1)), http.StatusOK)
}

// A wrong code counts against the login limits for the account and the
// address it comes from, as a wrong password does. Once they are spent, the
// right code waits too, and so does the login form.
func TestHTTP_WrongAuthenticatorCodesCountAgainstTheLoginLimits(t *testing.T) {
	clock := withTOTPClock(t)
	s, config := newLimitedServer(t, nil)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)

	b := s.atTheKey()
	wrong := clock.appCode(t, secret, 7)
	for i := 0; i < config.UsernameFailsPerQuarter; i++ {
		expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	}
	r := b.giveTOTP(clock.appCode(t, secret, 0))
	expectError(t, r, http.StatusTooManyRequests, "rate_limited")
	if r.header.Get("Retry-After") == "" {
		t.Error("no Retry-After")
	}
	if rr := b.do("GET", "/mailboxes/INBOX", nil); rr.status == http.StatusOK {
		t.Fatal("a code opened the mail past the limit")
	}
	s.expect(s.anotherBrowser().signIn(), http.StatusTooManyRequests)
}

// A code is taken only by a sign-in that waits for the second factor.
func TestHTTP_AnAuthenticatorCodeNeedsASignInWaitingForIt(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)
	code := clock.appCode(t, secret, 0)

	s.expect(s.anotherBrowser().giveTOTP(code), http.StatusUnauthorized)
	s.expect(s.giveTOTP(code), http.StatusUnauthorized)
	b := s.atTheKey()
	expectError(t, b.giveTOTP(" "), http.StatusBadRequest, "code_required")
	// Refused for that reason, the code was not taken.
	b.expect(b.giveTOTP(code), http.StatusOK)
}

// A code that cannot be recorded as taken does not sign in: it would be good
// for another sign-in.
func TestHTTP_AnAuthenticatorCodeThatCannotBeRecordedDoesNotSignIn(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)
	b := s.atTheKey()
	// The store can still be read, but not written: a write goes through a
	// temporary file, and a directory is in its place.
	blocked := filepath.Join(s.dir, "alps_store.json.tmp")
	if err := os.Mkdir(blocked, 0o700); err != nil {
		t.Fatal(err)
	}

	code := clock.appCode(t, secret, 0)
	expectError(t, b.giveTOTP(code), http.StatusServiceUnavailable, "keys_unavailable")
	b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)

	if err := os.Remove(blocked); err != nil {
		t.Fatal(err)
	}
	b.expect(b.giveTOTP(code), http.StatusOK)
	b.mailbox("INBOX")
}

// Once the account has a second factor, an app is added only by a session
// that has given it, as a key is. An account has one app at most.
func TestHTTP_AnAuthenticatorAppIsAddedOnlyWithTheSecondFactorOnceThereIsOne(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.signInBeforeKeys(false, "laptop")
	r, _ := s.beginTOTP()
	expectError(t, r, http.StatusForbidden, "two_factor_required")
	expectError(t, s.finishTOTP("123456"), http.StatusForbidden, "two_factor_required")

	s.giveSecondFactor()
	s.enrolTOTP(clock)
	if got := s.storedKeyNames(); len(got) != 1 || got[0] != "laptop" {
		t.Errorf("the account's keys are %v, want [laptop]", got)
	}
	r, _ = s.beginTOTP()
	expectError(t, r, http.StatusConflict, "totp_exists")
}

// A secret begun before the account had a second factor does not add an app
// after it has one, from a session that has not given it.
func TestHTTP_AnAppBegunBeforeTheFirstFactorIsNotFinishedAfterIt(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	r, secret := s.beginTOTP()
	s.expect(r, http.StatusOK)
	s.putWebAuthn(webAuthnRecord(false, "someone else's"))

	expectError(t, s.finishTOTP(clock.appCode(t, secret, 0)), http.StatusForbidden, "two_factor_required")
	if record, _ := s.storedWebAuthn(); record["totp"] != nil {
		t.Fatalf("the app was added: %v", record)
	}
}

// A code adds the app only while its secret is waiting: not before one was
// asked for, and not long after.
func TestHTTP_AnAuthenticatorSecretDoesNotWaitForever(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	expectError(t, s.finishTOTP("123456"), http.StatusBadRequest, "no_setup")

	r, secret := s.beginTOTP()
	s.expect(r, http.StatusOK)
	clock.now = clock.now.Add(totpSetupLifetime + time.Second)
	expectError(t, s.finishTOTP(clock.appCode(t, secret, 0)), http.StatusBadRequest, "no_setup")

	// A new secret replaces the one that waited.
	r, fresh := s.beginTOTP()
	s.expect(r, http.StatusOK)
	if fresh == secret {
		t.Fatal("the same secret was given twice")
	}
	expectError(t, s.finishTOTP(clock.appCode(t, secret, 0)), http.StatusBadRequest, "wrong_code")
	s.expect(s.finishTOTP(clock.appCode(t, fresh, 0)), http.StatusOK)
}

// A session opened before the account added its app does not keep its
// access: it is asked for the code.
func TestHTTP_AddingAnAppAsksTheAccountsOtherSessionsForIt(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	other := s.anotherBrowser()
	other.login()
	other.mailbox("INBOX")

	secret, _ := s.enrolTOTP(clock)

	s.mailbox("INBOX")
	other.expect(other.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	r := other.signIn()
	other.expect(r, http.StatusOK)
	var got map[string]any
	r.json(t, &got)
	if got["requires_2fa"] != true {
		t.Fatalf("signing in again answered %v, want requires_2fa", got)
	}
	other.expect(other.giveTOTP(clock.appCode(t, secret, 0)), http.StatusOK)
	other.mailbox("INBOX")
}

// Removing the app takes the second factor and the password, as removing a
// key does. With no key beside it, the second factor is then off, and the
// record and its recovery codes are gone.
func TestHTTP_RemovingTheAuthenticatorApp(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	expectError(t, s.removeTOTP(testPassword), http.StatusNotFound, "no_totp")
	secret, codes := s.enrolTOTP(clock)

	expectError(t, s.removeTOTP(""), http.StatusBadRequest, "password_required")
	expectError(t, s.do("POST", "/settings/2fa/totp/delete", nil), http.StatusBadRequest, "password_required")
	expectError(t, s.removeTOTP("wrong"), http.StatusForbidden, "wrong_password")
	if !s.webAuthnSettings().TOTPEnabled {
		t.Fatal("the app was removed without the password")
	}

	s.expect(s.removeTOTP(testPassword), http.StatusOK)
	if _, kept := s.storedWebAuthn(); kept {
		t.Fatal("the record outlived the last factor")
	}
	if page := s.webAuthnSettings(); page.Enabled || page.TOTPEnabled || page.RecoveryCodesLeft != 0 {
		t.Errorf("after the app is removed the settings say %+v", page)
	}
	b := s.anotherBrowser()
	b.login()
	b.mailbox("INBOX")

	// An app added again has a secret of its own, and new recovery codes.
	again, fresh := s.enrolTOTP(clock)
	if again == secret || len(fresh) != 10 {
		t.Fatalf("the app added again has secret %q (was %q) and %d codes", again, secret, len(fresh))
	}
	expectError(t, s.atTheKey().giveRecoveryCode(codes[0]), http.StatusBadRequest, "wrong_code")
}

// A session opened before the account added its app, and not yet asked for
// it, does not remove it: it is refused before its password is looked at.
func TestHTTP_RemovingTheAppTakesTheSecondFactor(t *testing.T) {
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, err := newTOTPSecret()
	if err != nil {
		t.Fatal(err)
	}
	sealed, err := sealTOTPSecret(s.signedInSession(), secret)
	if err != nil {
		t.Fatal(err)
	}
	s.putWebAuthn(map[string]any{"enabled": true, "credentials": []any{}, "totp": map[string]any{"secret_enc": sealed, "added_at": "2026-01-02T03:04:05Z"}})

	expectError(t, s.removeTOTP("wrong"), http.StatusForbidden, "two_factor_required")
	expectError(t, s.removeTOTP(testPassword), http.StatusForbidden, "two_factor_required")
	r, _ := s.beginTOTP()
	expectError(t, r, http.StatusForbidden, "two_factor_required")
	expectError(t, s.newRecoveryCodes(testPassword), http.StatusForbidden, "two_factor_required")
	expectError(t, s.setTrust(true, testPassword), http.StatusForbidden, "two_factor_required")
	if record, _ := s.storedWebAuthn(); record["totp"] == nil {
		t.Fatal("the app was removed")
	}

	// And a sign-in to such an account asks for the code.
	s.atTheKey()
}

// A key and an app stand for each other: removing one leaves the second
// factor on, with the recovery codes and the trust in linked accounts, and
// the other still signs in.
func TestHTTP_RemovingOneFactorLeavesTheOther(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	key := newSoftKey(t)
	s.firstKeyCodes(key, "laptop")
	secret, _ := s.enrolTOTP(clock)
	s.expect(s.setTrust(true, testPassword), http.StatusOK)

	s.expect(s.do("POST", "/settings/2fa/credential/"+base64.URLEncoding.EncodeToString(key.id)+"/delete", map[string]string{"current_password": testPassword}), http.StatusOK)
	page := s.webAuthnSettings()
	if !page.Enabled || !page.TOTPEnabled || page.CredentialCount != 0 || page.RecoveryCodesLeft != 10 || !page.TrustLinkedAccounts {
		t.Fatalf("after the last key is removed the settings say %+v", page)
	}
	if trusts, err := s.signedInSession().TrustsLinkedAccounts(); err != nil || !trusts {
		t.Errorf("trust in linked accounts: %v (%v), want it kept beside the app", trusts, err)
	}
	b := s.atTheKey()
	b.expect(b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusOK)

	fresh := newSoftKey(t)
	b.enrolKey(fresh, "phone")
	b.expect(b.removeTOTP(testPassword), http.StatusOK)
	page = b.webAuthnSettings()
	if !page.Enabled || page.TOTPEnabled || page.CredentialCount != 1 || page.RecoveryCodesLeft != 10 || !page.TrustLinkedAccounts {
		t.Fatalf("after the app is removed the settings say %+v", page)
	}
	c, r := s.signInWithKey(fresh, 1)
	c.expect(r, http.StatusOK)
	expectError(t, s.atTheKey().giveTOTP(clock.appCode(t, secret, 1)), http.StatusBadRequest, "no_totp")
}

// An app is a second factor as a key is: with it alone the account can turn
// trust in linked accounts on and make new recovery codes, and removing it
// ends the trust.
func TestHTTP_AnAppAloneIsASecondFactor(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	s.enrolTOTP(clock)

	s.expect(s.setTrust(true, testPassword), http.StatusOK)
	if record, _ := s.storedWebAuthn(); record["trust_linked_accounts"] != true || record["trust_linked_accounts_version"] != float64(alps.TrustLinkedAccountsVersion) {
		t.Errorf("trust is stored as %v", record)
	}
	s.expect(s.newRecoveryCodes(testPassword), http.StatusOK)

	s.expect(s.removeTOTP(testPassword), http.StatusOK)
	s.enrolTOTP(clock)
	if s.webAuthnSettings().TrustLinkedAccounts {
		t.Error("trust came back with the next app")
	}
}

// The record keeps the secret encrypted, and the step of the last code taken.
// Neither the secret nor a code can be read from it.
func TestHTTP_TheRecordKeepsTheAppsSecretEncrypted(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	added := totpStep(clock.now)
	secret, _ := s.enrolTOTP(clock)

	record, _ := s.storedWebAuthn()
	app, _ := record["totp"].(map[string]any)
	sealed, _ := app["secret_enc"].(string)
	if sealed == "" || app["last_step"] != float64(added) || app["added_at"] == "" {
		t.Fatalf("the app is stored as %v, want the encrypted secret and step %d", app, added)
	}
	stored, _ := json.Marshal(record)
	if strings.Contains(string(stored), secret) {
		t.Fatalf("the record keeps the secret as it is: %s", stored)
	}
	if opened, err := openTOTPSecret(s.signedInSession(), sealed); err != nil || opened != secret {
		t.Errorf("the stored secret opens as %q (%v), want the app's", opened, err)
	}
	if record["enabled"] != true {
		t.Errorf("the second factor is not on: %v", record)
	}

	b := s.atTheKey()
	b.expect(b.giveTOTP(clock.appCode(t, secret, 1)), http.StatusOK)
	record, _ = s.storedWebAuthn()
	app, _ = record["totp"].(map[string]any)
	if app["last_step"] != float64(totpStep(clock.now)+1) {
		t.Errorf("after a sign-in the last step is %v, want %d", app["last_step"], totpStep(clock.now)+1)
	}
}

// In a cluster whose store cannot say on every node at once that a code was
// taken, no app is added and no code is taken, as no recovery code is. A key
// still signs in.
func TestHTTP_ClusterWithoutASharedRecordTakesNoAuthenticatorApp(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	key := newSoftKey(t)
	s.enrolKey(key, "laptop")
	secret, _ := s.enrolTOTP(clock)

	node := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.Provider = s.server.Options.Provider
		o.ClusterBroadcaster = recoveryClusterBroadcaster{}
	})
	node.withWebAuthn()
	b := node.atTheKey()
	begin := b.do("POST", "/webauthn/verify/begin", nil)
	b.expect(begin, http.StatusOK)
	var options map[string]any
	begin.json(t, &options)
	if options["totpAvailable"] != false {
		t.Errorf("the second factor begins with %s, want no code taken", begin.body)
	}
	expectError(t, b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusServiceUnavailable, "totp_unavailable")
	b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	b.expect(b.giveKey(key, 1), http.StatusOK)
	b.mailbox("INBOX")
	if b.webAuthnSettings().TOTPAvailable {
		t.Error("the settings offer an app")
	}

	fresh := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.ClusterBroadcaster = recoveryClusterBroadcaster{}
	})
	fresh.withWebAuthn()
	fresh.login()
	r, _ := fresh.beginTOTP()
	expectError(t, r, http.StatusServiceUnavailable, "totp_unavailable")
}

// In a cluster that shares the record, an app is added on one node and its
// code signs in on another, once.
func TestHTTP_ClusterAuthenticatorCodesAreSingleUseAcrossNodes(t *testing.T) {
	clock := withTOTPClock(t)
	a, b, _ := clusterRecoveryPair(t)
	secret, codes := a.enrolTOTP(clock)
	if len(codes) != 10 || !a.webAuthnSettings().TOTPAvailable {
		t.Fatalf("the cluster added the app with %d codes", len(codes))
	}

	code := clock.appCode(t, secret, 0)
	x, y := a.atTheKey(), b.atTheKey()
	y.expect(y.giveTOTP(code), http.StatusOK)
	y.mailbox("INBOX")
	expectError(t, x.giveTOTP(code), http.StatusBadRequest, "wrong_code")
	x.expect(x.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	clock.nextCode()
	x.expect(x.giveTOTP(clock.appCode(t, secret, 0)), http.StatusOK)
}

// A sign-in with the app's code is logged as one, and a refused code as a
// refused sign-in. The app added and removed are logged as a key is. Neither
// the secret nor a code reaches the log.
func TestHTTP_TheAuthenticatorAppIsLogged(t *testing.T) {
	clock := withTOTPClock(t)
	logPath := filepath.Join(t.TempDir(), "alps.log")
	s := newTestServerWithLogger(t, "smtp://127.0.0.1:1", alps.NewLoggerWithOptions(alps.LoggerOptions{Output: logPath, Format: "json", Level: "info"}))
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)

	b := s.atTheKey()
	wrong := clock.appCode(t, secret, 9)
	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	right := clock.appCode(t, secret, 0)
	b.expect(b.giveTOTP(right), http.StatusOK)
	b.expect(b.removeTOTP(testPassword), http.StatusOK)

	var refused, byCode []map[string]any
	for _, line := range logLines(t, logPath, "sign-in failed") {
		if line["reason"] == "authenticator code refused" {
			refused = append(refused, line)
		}
	}
	if len(refused) != 1 || refused[0]["user"] != testUser || refused[0]["ip"] != "127.0.0.1" || refused[0]["session"] == "" {
		t.Errorf("refused codes logged as %v, want one line", refused)
	}
	for _, line := range logLines(t, logPath, "sign-in") {
		if line["factor"] == "authenticator app" {
			byCode = append(byCode, line)
		}
	}
	if len(byCode) != 1 || byCode[0]["user"] != testUser || byCode[0]["2fa"] != true {
		t.Errorf("sign-ins with a code logged as %v, want one line", byCode)
	}
	for _, msg := range []string{"authenticator app added", "authenticator app removed"} {
		lines := logLines(t, logPath, msg)
		if len(lines) != 1 || lines[0]["user"] != testUser || lines[0]["ip"] != "127.0.0.1" || lines[0]["session"] == "" || lines[0]["keys"] != float64(0) {
			t.Errorf("%q logged as %v, want one line", msg, lines)
		}
	}
	if created := logLines(t, logPath, "recovery codes created"); len(created) != 1 {
		t.Errorf("recovery codes created = %v, want the app's", created)
	}

	log, err := os.ReadFile(logPath)
	if err != nil {
		t.Fatal(err)
	}
	for _, kept := range []string{secret, wrong, right} {
		raw, _ := json.Marshal(kept)
		if strings.Contains(string(log), strings.Trim(string(raw), `"`)) {
			t.Errorf("%q reached the log", kept)
		}
	}
}

// The secret is encrypted with the server's login_key, so without one there
// is no authenticator app: none is added, and the settings say so. Keys are
// as they were.
func TestHTTP_AnAuthenticatorAppTakesALoginKey(t *testing.T) {
	s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) { o.LoginKey = nil })
	s.withWebAuthn()
	s.login()
	if s.webAuthnSettings().TOTPAvailable {
		t.Error("the settings offer an app")
	}
	r, _ := s.beginTOTP()
	expectError(t, r, http.StatusServiceUnavailable, "totp_unavailable")
	expectError(t, s.finishTOTP("123456"), http.StatusServiceUnavailable, "totp_unavailable")
	s.firstKeyCodes(newSoftKey(t), "laptop")
}

// withAnotherLoginKey is a server for the same accounts whose login_key is
// not the one s has, as after the key was changed.
func (s *testServer) withAnotherLoginKey() *testServer {
	s.t.Helper()
	var key fernet.Key
	if err := key.Generate(); err != nil {
		s.t.Fatal(err)
	}
	other := newTestServerWithOptions(s.t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.Provider = s.server.Options.Provider
		o.LoginKey = &key
	})
	other.withWebAuthn()
	return other
}

// After the login_key changes, the app's secret cannot be read. The account
// still asks for its second factor, and is not let in on the password alone:
// no code is taken, and none counts as a wrong one. A recovery code signs in,
// and the app is removed and added again.
func TestHTTP_AnAppFromBeforeTheLoginKeyChangedTakesNoCode(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, codes := s.enrolTOTP(clock)

	changed := s.withAnotherLoginKey()
	b := changed.atTheKey()
	begin := b.do("POST", "/webauthn/verify/begin", nil)
	b.expect(begin, http.StatusOK)
	var options map[string]any
	begin.json(t, &options)
	if options["totpAvailable"] != false || options["recoveryCodesAvailable"] != true {
		t.Errorf("the second factor begins with %s, want a recovery code alone", begin.body)
	}
	for range 3 {
		expectError(t, b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusConflict, "totp_unreadable")
	}
	b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)

	b.expect(b.giveRecoveryCode(codes[0]), http.StatusOK)
	b.mailbox("INBOX")
	if page := b.webAuthnSettings(); !page.Enabled || !page.TOTPEnabled || !page.TOTPUnreadable {
		t.Errorf("the settings say %+v, want an app that cannot be read", page)
	}
	r, _ := b.beginTOTP()
	expectError(t, r, http.StatusConflict, "totp_exists")
	b.expect(b.removeTOTP(testPassword), http.StatusOK)
	again, _ := b.enrolTOTP(clock)
	if page := b.webAuthnSettings(); !page.TOTPEnabled || page.TOTPUnreadable {
		t.Errorf("after the app is added again the settings say %+v", page)
	}
	c := changed.atTheKey()
	c.expect(c.giveTOTP(clock.appCode(t, again, 0)), http.StatusOK)
}

// A secret says whose it is. One copied into another account's record, where
// that account's password is enough to write it, is not taken there.
func TestHTTP_AnAppsSecretIsNotTakenFromAnotherAccountsRecord(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	bob := s.addBob()
	s.login()
	secret, _ := s.enrolTOTP(clock)
	record, _ := s.storedWebAuthn()
	if err := bob.Put("webauthn", map[string]any{"enabled": true, "credentials": []any{}, "totp": record["totp"]}); err != nil {
		t.Fatal(err)
	}

	b := s.anotherBrowser()
	r := b.do("POST", "/session", map[string]string{"username": bobUser, "password": bobPassword})
	b.expect(r, http.StatusOK)
	var got map[string]any
	r.json(t, &got)
	if got["requires_2fa"] != true {
		t.Fatalf("signing in answered %v, want requires_2fa", got)
	}
	expectError(t, b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusConflict, "totp_unreadable")
	b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
}

// forgetfulProvider is a mail server without METADATA: what is saved in its
// store is gone with the connection.
type forgetfulProvider struct {
	provider.MailProvider
}

type forgetfulStore struct{ provider.Store }

func (forgetfulStore) Ephemeral() {}

func (p forgetfulProvider) GetStore() (provider.Store, error) {
	store, err := p.MailProvider.GetStore()
	return forgetfulStore{store}, err
}

// Where the account's store keeps nothing past the session, no app is added:
// it would be gone at the next sign-in, with its owner none the wiser.
func TestHTTP_NoAppIsAddedWhereItWouldNotBeKept(t *testing.T) {
	s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider { return forgetfulProvider{p} })
	s.withWebAuthn()
	s.login()
	if s.webAuthnSettings().TOTPAvailable {
		t.Error("the settings offer an app")
	}
	r, _ := s.beginTOTP()
	expectError(t, r, http.StatusServiceUnavailable, "totp_unavailable")
	expectError(t, s.finishTOTP("123456"), http.StatusServiceUnavailable, "totp_unavailable")
	if _, kept := s.storedWebAuthn(); kept {
		t.Fatal("a record was written")
	}
}

// The password does not buy more tries at the second factor. Refused codes
// are counted for the account until a second factor is given: signing in
// again with the password, as whoever is guessing can, does not end them.
func TestHTTP_ThePasswordDoesNotEndTheRefusedCodes(t *testing.T) {
	for name, wrong := range map[string]func(b *testServer) response{
		"authenticator code": func(b *testServer) response { return b.giveTOTP("000000") },
		"recovery code":      func(b *testServer) response { return b.giveRecoveryCode("zzzzz-zzzzz") },
	} {
		t.Run(name, func(t *testing.T) {
			clock := withTOTPClock(t)
			s, config := newLimitedServer(t, nil)
			s.t = t
			s.withWebAuthn()
			s.login()
			secret, codes := s.enrolTOTP(clock)
			if clock.appCode(t, secret, 0) == "000000" {
				clock.nextCode()
			}

			for i := 0; i < config.UsernameFailsPerQuarter; i++ {
				// A correct password each time, which ends the account's run of
				// wrong passwords, and used to end its run of refused codes.
				b := s.atTheKey()
				expectError(t, wrong(b), http.StatusBadRequest, "wrong_code")
			}
			b := s.atTheKey()
			expectError(t, b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusTooManyRequests, "rate_limited")
			expectError(t, b.giveRecoveryCode(codes[0]), http.StatusTooManyRequests, "rate_limited")
			b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
		})
	}
}

// A second factor that is given ends the account's refused codes, as a
// correct password ends its wrong ones: the owner who mistyped is not held
// to them afterwards.
func TestHTTP_ASecondFactorGivenEndsTheRefusedCodes(t *testing.T) {
	clock := withTOTPClock(t)
	s, config := newLimitedServer(t, nil)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(clock)
	if clock.appCode(t, secret, 0) == "000000" {
		clock.nextCode()
	}

	for round := 0; round < 2; round++ {
		b := s.atTheKey()
		for i := 0; i < config.UsernameFailsPerQuarter-1; i++ {
			expectError(t, b.giveTOTP("000000"), http.StatusBadRequest, "wrong_code")
		}
		b.expect(b.giveTOTP(clock.appCode(t, secret, 0)), http.StatusOK)
		clock.nextCode()
	}
}

// loginToken is the login token this browser holds.
func (s *testServer) loginToken() *http.Cookie {
	s.t.Helper()
	u, err := url.Parse(s.url)
	if err != nil {
		s.t.Fatal(err)
	}
	for _, c := range s.client.Jar.Cookies(u) {
		if c.Name == "alps_login_token" {
			return &http.Cookie{Name: c.Name, Value: c.Value, Path: "/"}
		}
	}
	s.t.Fatal("this browser has no login token")
	return nil
}

// Adding a second factor has the browser's login token say that it was given,
// so that the session restored from it is not asked again.
func TestHTTP_AddingAFactorVouchesInTheSessionsOwnLoginToken(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	s.enrolTOTP(clock)

	s.forgetSession()
	s.mailbox("INBOX")
	if !s.signedInSession().IsAuthenticated2FA() {
		t.Error("the restored session has not given the second factor")
	}
}

// It says so only in a token that is the session's own. A token for another
// account, held beside this session, says nothing more about that account's
// second factor after this account adds one of its own.
func TestHTTP_AddingAFactorVouchesForNoOtherAccountsLoginToken(t *testing.T) {
	for name, add := range map[string]func(s *testServer, clock *totpClock){
		"authenticator app": func(s *testServer, clock *totpClock) { s.enrolTOTP(clock) },
		"security key":      func(s *testServer, clock *totpClock) { s.enrolKey(newSoftKey(s.t), "laptop") },
	} {
		t.Run(name, func(t *testing.T) {
			clock := withTOTPClock(t)
			s := newTestServer(t)
			s.t = t
			s.withWebAuthn()
			bob := s.addBob()

			// Bob's token, from a sign-in that gave no second factor.
			b := s.anotherBrowser()
			b.expect(b.do("POST", "/session", map[string]string{"username": bobUser, "password": bobPassword}), http.StatusOK)
			token := b.loginToken()
			if err := bob.Put("webauthn", webAuthnRecord(false, "bob's key")); err != nil {
				t.Fatal(err)
			}

			s.login()
			u, _ := url.Parse(s.url)
			s.client.Jar.SetCookies(u, []*http.Cookie{token})
			add(s, clock)

			// The token is still Bob's, and still does not open his mail.
			if held := s.loginToken(); held.Value != token.Value {
				t.Error("the other account's token was rewritten")
			}
			s.forgetSession()
			s.expect(s.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
		})
	}
}

// All logins for the same mailbox share one allowance for authenticator
// and recovery codes. The maildir uses %u and accepts each name below.
func TestHTTP_CodeLimitsFollowTheMailbox(t *testing.T) {
	for _, login := range []string{"ada@EXAMPLE.COM", "ada"} {
		t.Run(login, func(t *testing.T) {
			clock := withTOTPClock(t)
			s, _ := newLimitedServer(t, func(o *alps.Options) {
				o.Provider = &multi.Options{DefaultDomain: "example.com", Default: o.Provider}
				o.RateLimitConfig.UsernameFailsPerQuarter = 2
			})
			passwd := filepath.Join(filepath.Dir(s.dir), "passwd")
			entry := ":{PLAIN}" + testPassword + "\n"
			if err := os.WriteFile(passwd, []byte(testUser+entry+login+entry), 0o600); err != nil {
				t.Fatal(err)
			}
			s.withWebAuthn()
			s.login()
			secret, codes := s.enrolTOTP(clock)

			b := s.anotherBrowser()
			b.expect(b.do("POST", "/session", map[string]string{"username": login, "password": testPassword}), http.StatusOK)
			expectError(t, b.giveTOTP("invalid"), http.StatusBadRequest, "wrong_code")
			c := s.atTheKey()
			expectError(t, c.giveRecoveryCode("invalid"), http.StatusBadRequest, "wrong_code")

			expectError(t, c.giveTOTP(clock.appCode(t, secret, 0)), http.StatusTooManyRequests, "rate_limited")
			expectError(t, b.giveRecoveryCode(codes[0]), http.StatusTooManyRequests, "rate_limited")
		})
	}
}

// Removing login_key leaves the existing app enrolled. A recovery code
// still signs in, and the settings explain why the app needs replacing.
func TestHTTP_AnEnrolledAppIsUnreadableWithoutTheLoginKey(t *testing.T) {
	clock := withTOTPClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, codes := s.enrolTOTP(clock)
	changed := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.Provider = s.server.Options.Provider
		o.LoginKey = nil
	})
	changed.withWebAuthn()
	b := changed.atTheKey()
	r := b.giveTOTP(clock.appCode(t, secret, 0))
	b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	b.expect(b.giveRecoveryCode(codes[0]), http.StatusOK)
	if page := b.webAuthnSettings(); !page.TOTPEnabled || page.TOTPAvailable || !page.TOTPUnreadable {
		t.Errorf("settings = %+v, want an enrolled, unreadable app and enrollment unavailable", page)
	}
	expectError(t, r, http.StatusConflict, "totp_unreadable")
	b.expect(b.removeTOTP(testPassword), http.StatusOK)
	r, _ = b.beginTOTP()
	expectError(t, r, http.StatusServiceUnavailable, "totp_unavailable")
}
