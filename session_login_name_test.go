package alps

import (
	"errors"
	"testing"
	"time"

	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/providertest"
	"github.com/stretchr/testify/mock"
)

// loginNameProvider is a mail server that signs in whoever asks, and counts
// how often it is asked.
func loginNameProvider() (provider.AuthenticatedProviderFactory, *int) {
	mockProvider := &providertest.MockProvider{}
	mockStore := &providertest.MockStore{}
	mockProvider.On("Close").Return(nil)
	mockProvider.On("GetStore").Return(mockStore, nil)
	mockStore.On("Get", mock.Anything, mock.Anything).Return(provider.ErrNoStoreEntry)
	asked := 0
	return func(string, string) (provider.MailProvider, error) {
		asked++
		return mockProvider, nil
	}, &asked
}

// A name with whitespace or a control character in it is no name an account
// signs in with, and opens no session: it is refused as a wrong password is,
// before the mail server is asked. It used to go to the mail server as it
// was, and one that tidies a name up before it checks the password opened a
// session whose address still held the space. A message sent from it with a
// display name did not go: its From did not read as an address.
func TestSessionManager_ANameWithWhitespaceOpensNoSession(t *testing.T) {
	for _, c := range []struct{ name, login string }{
		{"a space after it", "ada@example.com "},
		{"a space before it", " ada@example.com"},
		{"a space inside it", "ada @example.com"},
		{"a tab", "ada@example.com\t"},
		{"a line break", "ada@example.com\n"},
		{"a carriage return and a line break", "ada@example.com\r\n"},
		{"a no-break space", "ada@example.com\u00a0"},
		{"an ideographic space", "ada@example.com\u3000"},
		{"a line separator", "ada@example.com\u2028"},
		{"a byte order mark", "\ufeffada@example.com"},
		{"a next line", "ada@example.com\u0085"},
		{"a NUL", "ada@example.com\x00"},
		{"a DEL", "ada@example.com\x7f"},
		{"a bare name and a space", "jdoe "},
		{"a master login with a space in it", "ada@example.com *admin"},
		{"angle brackets and a space", "<ada@example.com >"},
	} {
		t.Run(c.name, func(t *testing.T) {
			connect, asked := loginNameProvider()
			sm := newSessionManager(connect, nil, &NilLogger{}, 0, false, nil, 30*time.Minute, time.Hour, 0, 0, 0, 0, 0)
			defer sm.Close()

			s, err := sm.Put(c.login, "pass")
			if err == nil {
				s.Close()
				t.Fatalf("%q opened a session", c.login)
			}
			var refused provider.AuthError
			if !errors.As(err, &refused) {
				t.Errorf("%q failed with %v, want the refusal a wrong password gets", c.login, err)
			}
			if *asked != 0 {
				t.Errorf("the mail server was asked %d times about %q", *asked, c.login)
			}
		})
	}
}

// Only whitespace and control characters are refused: a name in any alphabet
// signs in, and so does one with the punctuation an address may hold.
func TestSessionManager_ANameWithoutWhitespaceSignsIn(t *testing.T) {
	for _, login := range []string{
		"jörg@example.com",
		"用户@例子.中国",
		"ada+lists@example.com",
		"o'brien_j-r.x@example.com",
	} {
		t.Run(login, func(t *testing.T) {
			connect, asked := loginNameProvider()
			sm := newSessionManager(connect, nil, &NilLogger{}, 0, false, nil, 30*time.Minute, time.Hour, 0, 0, 0, 0, 0)
			defer sm.Close()

			s, err := sm.Put(login, "pass")
			if err != nil {
				t.Fatalf("%q was refused: %v", login, err)
			}
			defer s.Close()
			if s.Username() != login {
				t.Errorf("signed in as %q, want %q", s.Username(), login)
			}
			if *asked != 1 {
				t.Errorf("the mail server was asked %d times, want once", *asked)
			}
		})
	}
}
