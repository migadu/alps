package alpsbase

import (
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// downOptions is a provider whose mail server can be taken down. While it is,
// every sign-in fails before the credentials are looked at, as while the IMAP
// server restarts.
type downOptions struct {
	provider.Options
	down *atomic.Bool
}

func (o downOptions) CreateFactory(timeout time.Duration, debug bool) provider.AuthenticatedProviderFactory {
	connect := o.Options.CreateFactory(timeout, debug)
	return func(username, password string) (provider.MailProvider, error) {
		if o.down.Load() {
			return nil, errors.New("failed to connect to IMAP server: dial tcp 192.0.2.1:993: connect: connection refused")
		}
		return connect(username, password)
	}
}

// cookieNames is the names of the cookies the browser holds for the server.
func (s *testServer) cookieNames() []string {
	s.t.Helper()
	u, err := url.Parse(s.url)
	if err != nil {
		s.t.Fatal(err)
	}
	var names []string
	for _, c := range s.client.Jar.Cookies(u) {
		names = append(names, c.Name)
	}
	return names
}

// A session the mail server could not restore, because it was down, is no
// refusal of the password the login token holds. The token was thrown away,
// and a user who came back once the server was up again found the login form.
func TestHTTP_ARestoreThroughAnOutageKeepsTheToken(t *testing.T) {
	down := &atomic.Bool{}
	s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.Provider = downOptions{o.Provider, down}
	})
	s.login()
	s.forgetSession()

	down.Store(true)
	r := s.do("GET", "/mailboxes/INBOX", nil)
	s.expect(r, http.StatusServiceUnavailable)
	var body struct{ Error string }
	r.json(t, &body)
	if body.Error != "mail_server_unavailable" {
		t.Errorf("refused with %q, want mail_server_unavailable", body.Error)
	}
	// The session cookie too: it is what has the next request restore the
	// session. The page reads the other two to tell whether it is signed in.
	for _, name := range []string{"alps_session", "alps_login_token", "alps_logged_in", "alps_has_login_token"} {
		if !contains(s.cookieNames(), name) {
			t.Errorf("the browser no longer holds %s", name)
		}
	}

	down.Store(false)
	s.mailbox("INBOX")
}

// A token whose password the mail server refuses is no good, and is cleared.
func TestHTTP_ARefusedTokenIsCleared(t *testing.T) {
	s := newTestServer(t)
	s.login()
	other := s.anotherBrowser()
	other.login()
	passwd := filepath.Join(filepath.Dir(s.dir), "passwd")
	if err := os.WriteFile(passwd, []byte(testUser+":{PLAIN}changed elsewhere\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	s.forgetSession()

	s.expect(s.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	other.forgetSession()
	other.expect(other.do("POST", "/session", map[string]string{}), http.StatusUnauthorized)
	for _, name := range []string{"alps_session", "alps_logged_in", "alps_login_token", "alps_has_login_token"} {
		if contains(s.cookieNames(), name) || contains(other.cookieNames(), name) {
			t.Errorf("the browser still holds %s", name)
		}
	}
}

// lostWhile is a connection that is lost while lost is set, as a session's
// connection is when its mail server goes down.
type lostWhile struct {
	provider.MailProvider
	lost *atomic.Bool
}

func (p lostWhile) ListMailboxes() ([]provider.Mailbox, error) {
	if p.lost.Load() {
		return nil, io.EOF
	}
	return p.MailProvider.ListMailboxes()
}

// A session whose connection is lost, and cannot be opened again because the
// mail server is down, ends. The sign-in does not: the password was never in
// question. The login token was thrown away with the session, and a user who
// came back once the server was up again had to sign in.
func TestHTTP_AnOutageKeepsTheSignIn(t *testing.T) {
	down := &atomic.Bool{}
	s := newTestServerWithOptionsWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.Provider = downOptions{o.Provider, down}
	}, func(p provider.MailProvider) provider.MailProvider { return lostWhile{p, down} })
	s.login()

	down.Store(true)
	r := s.do("GET", "/mailboxes", nil)
	s.expect(r, http.StatusServiceUnavailable)
	var body struct{ Error string }
	r.json(t, &body)
	if body.Error != "mail_server_unavailable" {
		t.Errorf("refused with %q, want mail_server_unavailable", body.Error)
	}
	for _, name := range []string{"alps_session", "alps_login_token", "alps_logged_in", "alps_has_login_token"} {
		if !contains(s.cookieNames(), name) {
			t.Errorf("the browser no longer holds %s", name)
		}
	}

	down.Store(false)
	s.expect(s.do("GET", "/mailboxes", nil), http.StatusOK)
}

// A connection opened again with a password the mail server now refuses still
// signs the user out, token and all.
func TestHTTP_APasswordChangedElsewhereStillSignsOut(t *testing.T) {
	lost := &atomic.Bool{}
	s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
		return lostWhile{p, lost}
	})
	s.login()
	passwd := filepath.Join(filepath.Dir(s.dir), "passwd")
	if err := os.WriteFile(passwd, []byte(testUser+":{PLAIN}changed elsewhere\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	lost.Store(true)
	s.expect(s.do("GET", "/mailboxes", nil), http.StatusUnauthorized)
	for _, name := range []string{"alps_session", "alps_login_token", "alps_has_login_token"} {
		if contains(s.cookieNames(), name) {
			t.Errorf("the browser still holds %s", name)
		}
	}
}

// A login token cannot restore a session once the server's absolute session
// duration ceiling has passed since the token was issued.
func TestHTTP_LoginTokenHonoursAbsoluteSessionDuration(t *testing.T) {
	s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.SessionDuration = 50 * time.Millisecond
		o.AbsoluteSessionDuration = 50 * time.Millisecond
	})
	s.login()
	time.Sleep(120 * time.Millisecond)
	s.forgetSession()

	s.expect(s.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
}

// Replacing an account's second factor invalidates Verified2FA in a login
// token issued before the replacement, so restoring a session asks for the new
// second factor.
func TestHTTP_ReplacedSecondFactorRequiresVerificationOnRestore(t *testing.T) {
	s := newTestServer(t)
	s.withWebAuthn()
	s.login()
	firstKey := newSoftKey(t)
	s.enrolKey(firstKey, "old-key")

	// A second browser signs in with the old key and receives a login token
	// with Verified2FA = true.
	b, r := s.signInWithKey(firstKey, 1)
	s.expect(r, http.StatusOK)
	b.forgetSession()
	b.mailbox("INBOX")
	if !b.signedInSession().IsAuthenticated2FA() {
		t.Fatal("unchanged key should restore verification")
	}

	// The owner removes the old key and enrols a replacement key.
	s.expect(s.removeKey(string(firstKey.id), map[string]string{"current_password": testPassword}), http.StatusOK)
	s.enrolKey(newSoftKey(t), "new-key")

	// Both ways of restoring a session require the new key.
	b.forgetSession()
	b.expect(b.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	b.forgetSession()
	r = b.do("POST", "/session", map[string]string{})
	b.expect(r, http.StatusOK)
	var got map[string]any
	r.json(t, &got)
	if got["requires_2fa"] != true {
		t.Fatal("token sign-in should ask for the new key")
	}
	if names := b.cookieNames(); contains(names, "alps_session") || !contains(names, "alps_2fa_pending") {
		t.Fatal("the pending challenge should replace the expired session cookie")
	}
}

func TestHTTP_LoginTokenSignInKeepsAbsoluteDeadline(t *testing.T) {
	forEachChoice(t, func(t *testing.T, kept bool) {
		s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
			o.SessionDuration = 500 * time.Millisecond
			o.AbsoluteSessionDuration = 500 * time.Millisecond
		})
		s.expect(s.signInKeeping(kept), http.StatusOK)
		time.Sleep(300 * time.Millisecond)
		s.forgetSession()
		s.expect(s.do("POST", "/session", map[string]string{}), http.StatusOK)
		time.Sleep(300 * time.Millisecond)
		s.expect(s.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
	})
}

func TestHTTP_BrowserSessionTokenHasServerLifetime(t *testing.T) {
	forEachChoice(t, func(t *testing.T, kept bool) {
		s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
			o.SessionDuration = 50 * time.Millisecond
			o.AbsoluteSessionDuration = -1
		})
		s.expect(s.signInKeeping(kept), http.StatusOK)
		time.Sleep(120 * time.Millisecond)
		s.forgetSession()
		if kept {
			s.mailbox("INBOX")
		} else {
			s.expect(s.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
		}
	})
}

// A browser with a current proof of its second factor can reclaim a slot
// at capacity. An older proof still needs a challenge and must wait.
func TestHTTP_RestoreAtSessionLimit(t *testing.T) {
	for _, limit := range []string{"account", "global"} {
		for _, path := range []string{"middleware", "sign-in"} {
			t.Run(limit+"/"+path, func(t *testing.T) {
				s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
					if limit == "account" {
						o.MaxSessionsPerUser = 1
					} else {
						o.MaxSessions = 1
					}
				})
				s.withWebAuthn()
				s.login()
				s.enrolKey(newSoftKey(t), "first")
				issued := s.sessionToken()

				restore := func() response {
					s.forgetSession()
					if path == "middleware" {
						return s.do("GET", "/mailboxes/INBOX", nil)
					}
					return s.do("POST", "/session", map[string]string{})
				}

				s.expect(restore(), http.StatusOK)
				if _, err := s.server.Sessions.Get(issued); err == nil {
					t.Fatal("the previous session still occupies a slot")
				}
				current := s.signedInSession()
				if !current.IsAuthenticated2FA() || current.GetSessionDuration() <= 5*time.Minute {
					t.Fatal("a verified restore should have the signed-in idle window")
				}

				s.putWebAuthn(webAuthnRecord(false, "replacement"))
				s.expect(restore(), http.StatusServiceUnavailable)
				if _, err := s.server.Sessions.Get(current.Token()); err != nil {
					t.Fatalf("the signed-in browser lost its session: %v", err)
				}
			})
		}
	}
}

// An explicit sign-in needs one slot. Signing out needs none. The expired
// cookie accompanying either request should not cost another browser a slot.
func TestHTTP_ExplicitSessionRequestsAtCapacity(t *testing.T) {
	for _, method := range []string{"POST", "DELETE"} {
		t.Run(method, func(t *testing.T) {
			s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
				o.MaxSessionsPerUser = 2
			})
			s.login()
			first := s.sessionToken()
			other := s.anotherBrowser()
			other.login()
			s.forgetSession()
			s.expect(s.do(method, "/session", map[string]string{}), http.StatusOK)
			if _, err := s.server.Sessions.Get(other.sessionToken()); err != nil {
				t.Fatal("the more recent browser lost its session")
			}
			_, err := s.server.Sessions.Get(first)
			if method == "DELETE" && err != nil {
				t.Fatal("signing out with an expired cookie evicted a session")
			}
			if method == "POST" && err == nil {
				t.Fatal("signing in should replace the oldest session")
			}
		})
	}
}
