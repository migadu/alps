package alpsbase

import (
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"

	"github.com/fernet/fernet-go"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/maildir"
)

// A master user signs in to Ada's mailbox as ada@example.com@admin, which
// the mail servers take as Ada's mailbox. That login is no address, and was
// the From of every message: a send from the account's address failed, and
// one from ada@example.com was refused as not the account's. With the
// separator configured, the session's address is the mailbox's, and a
// message is sent from it, either way.
func TestHTTP_AMasterLoginSendsFromTheMailbox(t *testing.T) {
	const login = "ada@example.com@admin"
	smtpServer, rec := listenRecorder(t)
	base := t.TempDir()
	passwd := filepath.Join(base, "passwd")
	if err := os.WriteFile(passwd, []byte(login+":{PLAIN}"+testPassword+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	store := maildir.NewProvider(filepath.Join(base, "ada"), login)
	if err := store.CreateMailbox("INBOX"); err != nil {
		t.Fatal(err)
	}
	var key fernet.Key
	if err := key.Generate(); err != nil {
		t.Fatal(err)
	}
	popt, err := (&maildir.Config{Path: filepath.Join(base, "%u"), AuthPasswdFile: passwd}).ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	srv, err := alps.New(alps.NewLogger(), &alps.Options{
		Provider:    popt,
		SMTP:        alps.SMTPOptions{Server: smtpServer},
		LoginKey:    &key,
		MasterLogin: provider.MasterLogin{Separator: "@"},
	})
	if err != nil {
		t.Fatal(err)
	}
	ts := httptest.NewServer(srv)
	t.Cleanup(func() {
		ts.Close()
		srv.Close()
	})
	jar, _ := cookiejar.New(nil)
	s := &testServer{t: t, url: ts.URL, client: &http.Client{Jar: jar}, store: store, dir: filepath.Join(base, "ada"), server: srv}
	s.expect(s.do("POST", "/session", map[string]string{"username": login, "password": testPassword}), http.StatusOK)

	var who struct{ Username, Address string }
	r := s.do("GET", "/session", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &who)
	if who.Username != login || who.Address != "ada@example.com" {
		t.Errorf("GET /session: %+v", who)
	}

	for _, from := range []string{"", "ada@example.com"} {
		form := url.Values{"to": {"charles@remote.test"}, "subject": {"Notes"}, "text": {"See you."}, "from": {from}}
		s.expect(s.do("POST", "/messages", form, "X-Alps-Account", login), http.StatusOK)
		rec.mu.Lock()
		data, envelopeFrom := rec.data, rec.from
		rec.mu.Unlock()
		if envelopeFrom != "ada@example.com" {
			t.Errorf("from %q: MAIL FROM %q", from, envelopeFrom)
		}
		if addr, err := fromOf(data); err != nil || addr.Address != "ada@example.com" {
			t.Errorf("from %q: From %+v, %v", from, addr, err)
		}
	}
}
