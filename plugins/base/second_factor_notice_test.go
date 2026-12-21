package alpsbase

import (
	"encoding/base64"
	"io"
	"net/http"
	"net/mail"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/migadu/alps"
)

// noticeClock is the time the notice of refused codes goes by.
type noticeClock struct{ now time.Time }

func withNoticeClock(t *testing.T) *noticeClock {
	t.Helper()
	clock := &noticeClock{now: time.Date(2026, 12, 21, 9, 30, 0, 0, time.UTC)}
	was := secondFactorNoticeNow
	secondFactorNoticeNow = func() time.Time { return clock.now }
	t.Cleanup(func() { secondFactorNoticeNow = was })
	return clock
}

const refusedCodesSubject = "A sign-in to your mailbox was stopped at the second step"

// notices lists the notices of refused codes in the account's INBOX: the
// flags of each. Asked of the store, not of alps, which caches the page a
// browser is on.
func (s *testServer) notices(subject string) [][]string {
	s.t.Helper()
	messages, _, err := s.store.ListMessages("INBOX", "desc", 0, 100)
	if err != nil {
		s.t.Fatal(err)
	}
	found := [][]string{}
	for _, m := range messages {
		if m.Envelope == nil || m.Envelope.Subject != subject {
			continue
		}
		var flags []string
		for _, f := range m.Flags {
			flags = append(flags, string(f))
		}
		found = append(found, flags)
	}
	return found
}

func (s *testServer) expectNotices(want int, when string) {
	s.t.Helper()
	if got := s.notices(refusedCodesSubject); len(got) != want {
		s.t.Fatalf("%s: %d notices in the INBOX, want %d", when, len(got), want)
	}
}

// Three codes refused at the second step put one message in the account's
// INBOX, unread. Further refused codes that day add none; the next day's do.
func TestHTTP_RefusedCodesTellTheOwner(t *testing.T) {
	totp := withTOTPClock(t)
	clock := withNoticeClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(totp)
	wrong := totp.appCode(t, secret, 7)

	b := s.atTheKey()
	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	s.expectNotices(0, "after two refused codes")

	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	notices := s.notices(refusedCodesSubject)
	if len(notices) != 1 {
		t.Fatalf("after three refused codes: %d notices, want 1", len(notices))
	}
	if slices.Contains(notices[0], "\\Seen") {
		t.Errorf("the notice is stored as read: %v", notices[0])
	}

	for i := 0; i < 4; i++ {
		expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	}
	s.expectNotices(1, "after more refused codes the same day")

	clock.now = clock.now.Add(25 * time.Hour)
	c := s.atTheKey()
	for i := 0; i < 3; i++ {
		expectError(t, c.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	}
	s.expectNotices(2, "after three refused codes the next day")
}

// The count is the mailbox's, not one sign-in's: giving the password again
// does not start it over, and a refused recovery code counts as a refused
// authenticator code does.
func TestHTTP_RefusedCodesAreCountedAcrossSignInsAndKinds(t *testing.T) {
	totp := withTOTPClock(t)
	withNoticeClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(totp)

	b := s.atTheKey()
	expectError(t, b.giveRecoveryCode("not-a-code"), http.StatusBadRequest, "wrong_code")
	expectError(t, b.giveRecoveryCode("nor-this"), http.StatusBadRequest, "wrong_code")
	s.expectNotices(0, "after two refused recovery codes")

	c := s.atTheKey()
	expectError(t, c.giveTOTP(totp.appCode(t, secret, 7)), http.StatusBadRequest, "wrong_code")
	s.expectNotices(1, "after a third refused code in another sign-in")
}

// An owner who mistypes and then signs in is not told: the count starts over
// once a code is taken, and when the refused codes are an hour apart.
func TestHTTP_ACodeTakenEndsTheCountOfRefusedCodes(t *testing.T) {
	totp := withTOTPClock(t)
	clock := withNoticeClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(totp)
	wrong := totp.appCode(t, secret, 7)

	b := s.atTheKey()
	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	totp.nextCode()
	b.expect(b.giveTOTP(totp.appCode(t, secret, 0)), http.StatusOK)

	c := s.atTheKey()
	expectError(t, c.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	expectError(t, c.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	s.expectNotices(0, "after two refused codes, a code taken, and two more")

	clock.now = clock.now.Add(2 * time.Hour)
	expectError(t, c.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	s.expectNotices(0, "after a refused code two hours later")
}

// A code turned away by the rate limit tells the owner, whatever the count:
// someone has the password and is being held at the second step.
func TestHTTP_ACodeHeldByTheRateLimitTellsTheOwner(t *testing.T) {
	totp := withTOTPClock(t)
	withNoticeClock(t)
	s, _ := newLimitedServer(t, func(o *alps.Options) { o.RateLimitConfig.UsernameFailsPerQuarter = 2 })
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(totp)
	wrong := totp.appCode(t, secret, 7)

	b := s.atTheKey()
	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	s.expectNotices(0, "after two refused codes")
	expectError(t, b.giveTOTP(wrong), http.StatusTooManyRequests, "rate_limited")
	s.expectNotices(1, "after a code held by the rate limit")
	expectError(t, b.giveRecoveryCode("not-a-code"), http.StatusTooManyRequests, "rate_limited")
	s.expectNotices(1, "after another")
}

// A limit that other sign-ins reached says nothing of this mailbox's codes: an
// owner whose first code, the right one, is held by it is not told that codes
// were refused.
func TestHTTP_ALimitOfOtherSignInsDoesNotTellTheOwner(t *testing.T) {
	for _, tt := range []struct {
		name  string
		limit func(*alps.RateLimitConfig)
		reach func(*testServer)
	}{
		{"the address's", func(c *alps.RateLimitConfig) { c.IPRequestsPerMinute = 2 }, func(*testServer) {}},
		{"the login's, by refused passwords", func(c *alps.RateLimitConfig) { c.UsernameFailsPerQuarter = 2 }, func(s *testServer) {
			for i := 0; i < 2; i++ {
				s.expect(s.do("POST", "/session", map[string]string{"username": testUser, "password": "wrong"}), http.StatusUnauthorized)
			}
		}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			totp := withTOTPClock(t)
			withNoticeClock(t)
			s, _ := newLimitedServer(t, func(o *alps.Options) { tt.limit(o.RateLimitConfig) })
			s.withWebAuthn()
			s.login()
			secret, _ := s.enrolTOTP(totp)

			b := s.atTheKey()
			tt.reach(s)
			totp.nextCode()
			expectError(t, b.giveTOTP(totp.appCode(t, secret, 0)), http.StatusTooManyRequests, "rate_limited")
			s.expectNotices(0, "after a right code held by a limit")
		})
	}
}

// One message a day is the account's, not a node's: a node that has told no
// one finds in the account's store that the owner was told, and adds nothing.
func TestHTTP_AnotherNodeDoesNotTellTheOwnerAgainThatDay(t *testing.T) {
	totp := withTOTPClock(t)
	clock := withNoticeClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(totp)
	wrong := totp.appCode(t, secret, 7)
	asAnotherNode := func() {
		refusedCodes.Lock()
		clear(refusedCodes.counts)
		clear(refusedCodes.told)
		refusedCodes.Unlock()
	}

	b := s.atTheKey()
	for i := 0; i < 3; i++ {
		expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	}
	s.expectNotices(1, "after three refused codes")

	asAnotherNode()
	clock.now = clock.now.Add(2 * time.Hour)
	for i := 0; i < 3; i++ {
		expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	}
	s.expectNotices(1, "after three more on a node that told no one")

	asAnotherNode()
	clock.now = clock.now.Add(23 * time.Hour)
	for i := 0; i < 3; i++ {
		expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	}
	s.expectNotices(2, "the next day")
}

// A node that finds in the store that the owner was told goes by that time,
// not by when it looked: the owner is told again a day after the last message.
func TestHTTP_ANodeCountsTheDayFromTheLastNotice(t *testing.T) {
	totp := withTOTPClock(t)
	clock := withNoticeClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	secret, _ := s.enrolTOTP(totp)
	wrong := totp.appCode(t, secret, 7)
	refuseThree := func() {
		b := s.atTheKey()
		for i := 0; i < 3; i++ {
			expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
		}
	}

	refuseThree()
	s.expectNotices(1, "after three refused codes")

	refusedCodes.Lock()
	clear(refusedCodes.counts)
	clear(refusedCodes.told)
	refusedCodes.Unlock()
	clock.now = clock.now.Add(23 * time.Hour)
	refuseThree()
	s.expectNotices(1, "on another node, 23 hours after the notice")

	clock.now = clock.now.Add(2 * time.Hour)
	refuseThree()
	s.expectNotices(2, "on that node, 25 hours after the notice")
}

// The message is in the language the account chose in settings.
func TestHTTP_TheNoticeOfRefusedCodesIsInTheAccountsLanguage(t *testing.T) {
	totp := withTOTPClock(t)
	withNoticeClock(t)
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	s.expect(s.do("PUT", "/settings", map[string]any{"language": "de"}), http.StatusOK)
	secret, _ := s.enrolTOTP(totp)
	wrong := totp.appCode(t, secret, 7)

	b := s.atTheKey()
	for i := 0; i < 3; i++ {
		expectError(t, b.giveTOTP(wrong), http.StatusBadRequest, "wrong_code")
	}
	if got := s.notices(noticeDictionaries["de"].subject); len(got) != 1 {
		t.Fatalf("%d notices in German, want 1; in English: %d", len(got), len(s.notices(refusedCodesSubject)))
	}
}

// The message is one a mail program reads: its headers parse, it is from and
// to the account, and its text says when, from where and with what. What the
// browser said of itself cannot add lines or headers to it.
func TestTheNoticeOfRefusedCodesIsAReadableMessage(t *testing.T) {
	at := time.Date(2026, 12, 21, 9, 30, 0, 0, time.FixedZone("CET", 3600))
	raw := refusedCodesMessage(noticeWordsFor("en"), refusedCodesFacts{
		address: "ada@example.test",
		site:    "Example Mail",
		at:      at,
		ip:      "203.0.113.7",
		agent:   "Mozilla/5.0\r\nBcc: someone@example.org\r\n\r\n" + strings.Repeat("x", 500),
	})
	msg, err := mail.ReadMessage(strings.NewReader(string(raw)))
	if err != nil {
		t.Fatal(err)
	}
	if got := msg.Header.Get("Bcc"); got != "" {
		t.Errorf("the browser's name added a header: Bcc: %s", got)
	}
	from, err := mail.ParseAddress(msg.Header.Get("From"))
	if err != nil || from.Address != "ada@example.test" || from.Name != "Example Mail" {
		t.Errorf("From is %q (%v), want the account under the installation's name", msg.Header.Get("From"), err)
	}
	if to, err := mail.ParseAddress(msg.Header.Get("To")); err != nil || to.Address != "ada@example.test" {
		t.Errorf("To is %q (%v)", msg.Header.Get("To"), err)
	}
	if date, err := msg.Header.Date(); err != nil || !date.Equal(at) {
		t.Errorf("Date is %q (%v), want %v", msg.Header.Get("Date"), err, at)
	}
	if id := msg.Header.Get("Message-ID"); !strings.HasSuffix(id, "@example.test>") {
		t.Errorf("Message-ID is %q", id)
	}
	if got := msg.Header.Get("Auto-Submitted"); got != "auto-generated" {
		t.Errorf("Auto-Submitted is %q", got)
	}
	body, err := io.ReadAll(base64.NewDecoder(base64.StdEncoding, msg.Body))
	if err != nil {
		t.Fatal(err)
	}
	text := string(body)
	for _, want := range []string{"ada@example.test", "Time: 2026-12-21 08:30 UTC", "IP address: 203.0.113.7", "Browser: Mozilla/5.0 Bcc: someone@example.org x", "Example Mail placed this message"} {
		if !strings.Contains(text, want) {
			t.Errorf("the text lacks %q:\n%s", want, text)
		}
	}
	for _, line := range strings.Split(text, "\r\n") {
		if len(line) > 320 {
			t.Errorf("a line of %d characters: the browser's name was not cut", len(line))
		}
	}
	for _, line := range strings.Split(string(raw), "\r\n") {
		if len(line) > 200 {
			t.Errorf("a line of %d bytes in the message as stored", len(line))
		}
	}
}

// What the browser said of itself is cut between characters, and bytes that
// are no character are left out: the message says it is UTF-8.
func TestTheNoticeOfRefusedCodesIsValidUTF8(t *testing.T) {
	for _, agent := range []string{strings.Repeat("x", 199) + "é", "Mozilla\xff/5.0"} {
		raw := string(refusedCodesMessage(noticeWordsFor("en"), refusedCodesFacts{address: "ada@example.test", agent: agent}))
		_, body, _ := strings.Cut(raw, "\r\n\r\n")
		text, err := base64.StdEncoding.DecodeString(strings.ReplaceAll(body, "\r\n", ""))
		if err != nil {
			t.Fatal(err)
		}
		if !utf8.Valid(text) {
			t.Errorf("the text is not UTF-8 for the browser %q", agent)
		}
	}
}

// The message has words in every language the interface ships, each with
// every sentence and the places its two names go.
func TestTheNoticeOfRefusedCodesHasEveryLanguage(t *testing.T) {
	entries, err := os.ReadDir("../../frontend/src/i18n")
	if err != nil {
		t.Fatal(err)
	}
	var shipped []string
	for _, e := range entries {
		if name, ok := strings.CutSuffix(e.Name(), ".ts"); ok && isDictionaryName(name) {
			shipped = append(shipped, name)
		}
	}
	if len(shipped) < 20 {
		t.Fatalf("found only %v among the interface's dictionaries", shipped)
	}
	for _, lang := range shipped {
		if _, ok := noticeDictionaries[lang]; !ok {
			t.Errorf("no words for %q", lang)
		}
	}
	for lang, words := range noticeDictionaries {
		if !slices.Contains(shipped, lang) {
			t.Errorf("words for %q, which the interface does not ship", lang)
		}
		v := reflect.ValueOf(words)
		for i := 0; i < v.NumField(); i++ {
			if strings.TrimSpace(v.Field(i).String()) == "" {
				t.Errorf("%s: %s is empty", lang, v.Type().Field(i).Name)
			}
		}
		for name, sentence := range map[string]string{"lead": words.lead, "footer": words.footer} {
			if strings.Count(sentence, "%s") != 1 || strings.Count(sentence, "%") != 1 {
				t.Errorf("%s: %s takes one name: %q", lang, name, sentence)
			}
		}
		for name, sentence := range map[string]string{"subject": words.subject, "when": words.when, "from": words.from, "browser": words.browser, "wasYou": words.wasYou, "wasNotYou": words.wasNotYou} {
			if strings.Contains(sentence, "%") {
				t.Errorf("%s: %s takes no name: %q", lang, name, sentence)
			}
		}
	}
	if noticeWordsFor("") != noticeDictionaries["en"] || noticeWordsFor("xx") != noticeDictionaries["en"] {
		t.Error("an account with no language, or an unknown one, is not written to in English")
	}
	if noticeWordsFor("de-AT") != noticeDictionaries["de"] || noticeWordsFor("pt-BR") != noticeDictionaries["pt-BR"] ||
		noticeWordsFor("pt-br") != noticeDictionaries["pt-BR"] || noticeWordsFor("zh-hans") != noticeDictionaries["zh-Hans"] {
		t.Error("a language with a region does not find its words")
	}
}

// isDictionaryName tells a language's dictionary (en, pt-BR, zh-Hans) from
// the other files beside them.
func isDictionaryName(name string) bool {
	base, _, _ := strings.Cut(name, "-")
	return len(base) == 2 && base == strings.ToLower(base)
}
