package alpsbase

import (
	"context"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/BurntSushi/toml"
	"github.com/fernet/fernet-go"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
	"github.com/migadu/go-imap/imapserver/imapmemserver"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// newBareIMAPLoginServer signs "ada" in to an IMAP server that takes a plain
// user name, with table added to [provider.imap].
func newBareIMAPLoginServer(t *testing.T, smtpServer, table string) *testServer {
	t.Helper()
	user := imapmemserver.NewUser("ada", testPassword)
	for _, name := range []string{"INBOX", "Drafts", "Sent"} {
		if err := user.Create(context.Background(), name, nil); err != nil {
			t.Fatal(err)
		}
	}
	mem := imapmemserver.New()
	mem.AddUser(user)
	imapSrv := imapserver.New(&imapserver.Options{
		NewSession: func(*imapserver.Conn) (imapserver.Session, *imapserver.GreetingData, error) {
			return mem.NewSession(), nil, nil
		},
		Caps:         imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapUIDPlus: {}, "APPENDLIMIT=26214400": {}},
		InsecureAuth: true,
	})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go imapSrv.Serve(ln)
	t.Cleanup(func() { imapSrv.Close() })

	var raw toml.Primitive
	meta, err := toml.Decode("server = \"imap+insecure://"+ln.Addr().String()+"\"\n"+table, &raw)
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := provider.LoadConfig("imap", &meta, &raw)
	if err != nil {
		t.Fatal(err)
	}
	popt, err := cfg.ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	var key fernet.Key
	if err := key.Generate(); err != nil {
		t.Fatal(err)
	}
	srv, err := alps.New(alps.NewLogger(), &alps.Options{
		Provider: popt,
		SMTP:     alps.SMTPOptions{Server: smtpServer},
		LoginKey: &key,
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
	s := &testServer{t: t, url: ts.URL, client: &http.Client{Jar: jar}, server: srv}
	s.expect(s.do("POST", "/session", map[string]string{"username": "ada", "password": testPassword}), http.StatusOK)
	return s
}

// One IMAP server that signs users in with a plain user name needs no multi
// provider for them to have an address: default_domain in [provider.imap]
// completes the login. The mail server is still given the login as typed.
func TestHTTP_ABareIMAPLoginSendsFromItsAddress(t *testing.T) {
	smtpServer, rec := listenRecorder(t)
	s := newBareIMAPLoginServer(t, smtpServer, `default_domain = "example.com"`)
	s.expect(s.do("PUT", "/settings", map[string]any{"from": "Ada Lovelace"}), http.StatusOK)

	var who struct{ Username, Address string }
	r := s.do("GET", "/session", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &who)
	if who.Username != "ada" || who.Address != "ada@example.com" {
		t.Errorf("GET /session: %+v", who)
	}

	form := url.Values{"to": {"charles@remote.test"}, "subject": {"Notes"}, "text": {"See you."}}
	s.expect(s.do("POST", "/messages", form, "X-Alps-Account", "ada"), http.StatusOK)
	rec.mu.Lock()
	data, envelopeFrom := rec.data, rec.from
	rec.mu.Unlock()
	if envelopeFrom != "ada@example.com" {
		t.Errorf("MAIL FROM %q", envelopeFrom)
	}
	if addr, err := fromOf(data); err != nil || addr.Name != "Ada Lovelace" || addr.Address != "ada@example.com" {
		t.Errorf("From %+v, %v", addr, err)
	}

	form.Set("save_as_draft", "1")
	s.expect(s.do("POST", "/messages", form, "X-Alps-Account", "ada"), http.StatusOK)
}
