package alpsbase

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/fernet/fernet-go"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// tidyingOptions is a provider whose mail server takes a name with whitespace
// around it for the name without, as Sora does, and counts the sign-ins it is
// asked for.
type tidyingOptions struct {
	provider.Options
	asked *atomic.Int32
}

func (o tidyingOptions) CreateFactory(timeout time.Duration, debug bool) provider.AuthenticatedProviderFactory {
	connect := o.Options.CreateFactory(timeout, debug)
	return func(username, password string) (provider.MailProvider, error) {
		o.asked.Add(1)
		return connect(strings.TrimSpace(username), password)
	}
}

// newTidyingServer is newTestServer on such a mail server. It returns how
// often the mail server was asked, and the key login tokens are sealed with.
func newTidyingServer(t *testing.T) (*testServer, *atomic.Int32, *fernet.Key) {
	t.Helper()
	asked := &atomic.Int32{}
	var key *fernet.Key
	s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.Provider = tidyingOptions{o.Provider, asked}
		key = o.LoginKey
	})
	return s, asked, key
}

// renameLoginToken has the login token this browser holds name login, and
// leaves the rest of it as the server sealed it.
func (s *testServer) renameLoginToken(key *fernet.Key, login string) {
	s.t.Helper()
	u, err := url.Parse(s.url)
	if err != nil {
		s.t.Fatal(err)
	}
	for _, c := range s.client.Jar.Cookies(u) {
		if c.Name != "alps_login_token" {
			continue
		}
		var token map[string]any
		if err := json.Unmarshal(fernet.VerifyAndDecrypt([]byte(c.Value), time.Hour, []*fernet.Key{key}), &token); err != nil {
			s.t.Fatalf("reading the login token: %v", err)
		}
		if _, ok := token["Username"]; !ok {
			s.t.Fatalf("the login token names no Username: %v", token)
		}
		token["Username"] = login
		payload, err := json.Marshal(token)
		if err != nil {
			s.t.Fatal(err)
		}
		sealed, err := fernet.EncryptAndSign(payload, key)
		if err != nil {
			s.t.Fatal(err)
		}
		s.client.Jar.SetCookies(u, []*http.Cookie{{Name: "alps_login_token", Value: string(sealed), Path: "/"}})
		return
	}
	s.t.Fatal("this browser holds no login token")
}

// A name with whitespace in it is no name an account signs in with. The
// sign-in is refused for the name, before the mail server is asked, and the
// browser is given no session. It used to go to the mail server as it was
// typed, and one that tidies the name up signed the user in to a session that
// could not send: see TestSessionManager_ANameWithWhitespaceOpensNoSession.
func TestHTTP_ALoginNameWithWhitespaceIsRefused(t *testing.T) {
	for _, c := range []struct{ name, login string }{
		{"a space after it", testUser + " "},
		{"a space before it", " " + testUser},
		{"a space inside it", "ada @example.com"},
		{"a tab", testUser + "\t"},
		{"a line break", testUser + "\n"},
		{"a no-break space", testUser + "\u00a0"},
		{"angle brackets and a space", "<" + testUser + " >"},
	} {
		t.Run(c.name, func(t *testing.T) {
			s, asked, _ := newTidyingServer(t)

			r := s.do("POST", "/session", map[string]string{"username": c.login, "password": testPassword})
			s.expect(r, http.StatusBadRequest)
			var body struct{ Code string }
			r.json(t, &body)
			if body.Code != "invalid_login_name" {
				t.Errorf("refused with the code %q, want invalid_login_name: %s", body.Code, r.body)
			}
			if n := asked.Load(); n != 0 {
				t.Errorf("the mail server was asked %d times", n)
			}
			if contains(s.cookieNames(), "alps_session") {
				t.Error("the browser was given a session")
			}
		})
	}
}

// A browser that signed in before names were checked may hold a login token
// for such a name. The token is no good, as one whose password is refused: it
// is cleared, and the user signs in again. Kept, every request of theirs would
// have been answered that the mail server is unavailable.
func TestHTTP_ATokenForANameWithWhitespaceIsCleared(t *testing.T) {
	s, asked, key := newTidyingServer(t)
	s.login()
	other := s.anotherBrowser()
	other.login()
	for _, browser := range []*testServer{s, other} {
		browser.renameLoginToken(key, testUser+" ")
		browser.forgetSession()
	}
	before := asked.Load()

	// Restored for a request, and on the sign-in page's own asking.
	s.expect(s.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	other.expect(other.do("POST", "/session", map[string]string{}), http.StatusUnauthorized)

	for _, name := range []string{"alps_session", "alps_logged_in", "alps_login_token", "alps_has_login_token"} {
		if contains(s.cookieNames(), name) || contains(other.cookieNames(), name) {
			t.Errorf("the browser still holds %s", name)
		}
	}
	if n := asked.Load() - before; n != 0 {
		t.Errorf("the mail server was asked %d times", n)
	}
}

// Linking another account signs in to it under the name given, so the name
// is held to the same rule, before the mail server is asked.
func TestHTTP_LinkingANameWithWhitespaceIsRefused(t *testing.T) {
	s, asked, _ := newTidyingServer(t)
	s.addBob()
	s.login()
	before := asked.Load()

	r := s.do("POST", "/accounts", url.Values{
		"username":         {bobUser + " "},
		"password":         {bobPassword},
		"current_password": {testPassword},
	})
	s.expect(r, http.StatusBadRequest)
	var body struct{ Error string }
	r.json(t, &body)
	if body.Error != "invalid_login_name" {
		t.Errorf("refused with %q, want invalid_login_name", body.Error)
	}
	if n := asked.Load() - before; n != 0 {
		t.Errorf("the mail server was asked %d times", n)
	}
}
