package alpsbase

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/fernet/fernet-go"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/maildir"
)

// These tests run the real server, with the base plugin's routes, middleware
// and session manager, over a maildir in a temporary directory, and talk to it
// over HTTP the way the frontend does.

const (
	testUser     = "ada@example.com"
	testPassword = "correct horse"
)

// wrappedOptions is a provider's options whose connections are passed
// through wrap.
type wrappedOptions struct {
	provider.Options
	wrap func(provider.MailProvider) provider.MailProvider
}

func (o wrappedOptions) CreateFactory(timeout time.Duration, debug bool) provider.AuthenticatedProviderFactory {
	connect := o.Options.CreateFactory(timeout, debug)
	return func(username, password string) (provider.MailProvider, error) {
		p, err := connect(username, password)
		if err != nil {
			return nil, err
		}
		return o.wrap(p), nil
	}
}

type rawMessage []byte

func (m rawMessage) WriteTo(w io.Writer) (int64, error) {
	n, err := w.Write(m)
	return int64(n), err
}

type testServer struct {
	t      *testing.T
	url    string
	client *http.Client
	store  *maildir.Provider
	dir    string // the account's maildir
	server *alps.Server
}

func newTestServer(t *testing.T) *testServer {
	t.Helper()
	return newTestServerWithSMTP(t, "smtp://127.0.0.1:1")
}

func newTestServerWithSMTP(t *testing.T, smtpServer string) *testServer {
	t.Helper()
	return newTestServerWithLogger(t, smtpServer, alps.NewLogger())
}

// newTestServerWithLogger is newTestServerWithSMTP for a test that reads what
// the server logs.
func newTestServerWithLogger(t *testing.T, smtpServer string, logger alps.Logger) *testServer {
	t.Helper()
	return newTestServerWithOptionsWrapping(t, smtpServer, logger, nil, nil)
}

// newTestServerWithOptions adjusts server options, including attachment budgets.
func newTestServerWithOptions(t *testing.T, smtpServer string, logger alps.Logger, adjust func(*alps.Options)) *testServer {
	t.Helper()
	return newTestServerWithOptionsWrapping(t, smtpServer, logger, adjust, nil)
}

// newTestServerWrapping wraps each connection to the maildir provider.
func newTestServerWrapping(t *testing.T, smtpServer string, logger alps.Logger, wrap func(provider.MailProvider) provider.MailProvider) *testServer {
	t.Helper()
	return newTestServerWithOptionsWrapping(t, smtpServer, logger, nil, wrap)
}

func newTestServerWithOptionsWrapping(t *testing.T, smtpServer string, logger alps.Logger, adjust func(*alps.Options), wrap func(provider.MailProvider) provider.MailProvider) *testServer {
	t.Helper()
	base := t.TempDir()
	passwd := filepath.Join(base, "passwd")
	if err := os.WriteFile(passwd, []byte(testUser+":{PLAIN}"+testPassword+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	// Seed the mailbox directly through the provider the server will use.
	store := maildir.NewProvider(filepath.Join(base, "ada"), testUser)
	for _, name := range []string{"INBOX", "Trash", "Archive"} {
		if err := store.CreateMailbox(name); err != nil {
			t.Fatal(err)
		}
	}
	for _, subject := range []string{"Engines", "Looms"} {
		msg := "From: Charles <charles@remote.test>\r\nTo: " + testUser + "\r\nSubject: " + subject + "\r\nDate: Mon, 02 Jan 2006 15:04:05 +0000\r\nMessage-ID: <" + strings.ToLower(subject) + "@remote.test>\r\n\r\nbody of " + subject + "\r\n"
		if _, _, _, err := store.AppendMessage("INBOX", rawMessage(msg), 0); err != nil {
			t.Fatal(err)
		}
	}

	var key fernet.Key
	if err := key.Generate(); err != nil {
		t.Fatal(err)
	}
	pcfg := &maildir.Config{
		Path:           filepath.Join(base, "%u"),
		AuthPasswdFile: passwd,
	}
	popt, err := pcfg.ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	if wrap != nil {
		popt = wrappedOptions{popt, wrap}
	}
	opts := &alps.Options{
		Provider:     popt,
		SMTP:         alps.SMTPOptions{Server: smtpServer},
		LoginKey:     &key,
		CacheEnabled: true,
	}
	if adjust != nil {
		adjust(opts)
	}

	srv, err := alps.New(logger, opts)
	if err != nil {
		t.Fatal(err)
	}
	ts := httptest.NewServer(srv)
	t.Cleanup(func() {
		ts.Close()
		srv.Close()
	})

	jar, _ := cookiejar.New(nil)
	return &testServer{t: t, url: ts.URL, client: &http.Client{Jar: jar}, store: store, dir: filepath.Join(base, "ada"), server: srv}
}

type response struct {
	status int
	header http.Header
	body   []byte
}

func (r response) json(t *testing.T, v any) {
	t.Helper()
	if err := json.Unmarshal(r.body, v); err != nil {
		t.Fatalf("decoding %q: %v", r.body, err)
	}
}

// do sends a request as the frontend would: JSON bodies, and the page's own
// Origin on anything that changes state.
func (s *testServer) do(method, path string, body any, headers ...string) response {
	s.t.Helper()
	var reader io.Reader
	contentType := ""
	switch b := body.(type) {
	case nil:
	case url.Values:
		reader = strings.NewReader(b.Encode())
		contentType = "application/x-www-form-urlencoded"
	default:
		data, err := json.Marshal(b)
		if err != nil {
			s.t.Fatal(err)
		}
		reader = bytes.NewReader(data)
		contentType = "application/json"
	}
	req, err := http.NewRequest(method, s.url+path, reader)
	if err != nil {
		s.t.Fatal(err)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	if method != http.MethodGet {
		if contentType != "application/json" {
			req.Header.Set("X-Requested-With", "XMLHttpRequest")
		}
		req.Header.Set("Origin", s.url)
	}
	if method == http.MethodPost && path == "/messages" {
		req.Header.Set("X-Alps-Account", testUser)
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	res, err := s.client.Do(req)
	if err != nil {
		s.t.Fatal(err)
	}
	defer res.Body.Close()
	data, _ := io.ReadAll(res.Body)
	return response{status: res.StatusCode, header: res.Header, body: data}
}

func (s *testServer) expect(r response, status int) {
	s.t.Helper()
	if r.status != status {
		s.t.Fatalf("status %d, want %d: %s", r.status, status, r.body)
	}
}

func (s *testServer) login() {
	s.t.Helper()
	s.expect(s.do("POST", "/session", map[string]string{"username": testUser, "password": testPassword}), http.StatusOK)
}

type mailboxPage struct {
	Mailboxes []struct {
		Mailbox string
	}
	Messages []struct {
		UID      string
		Flags    []string
		Envelope struct {
			Subject string
		}
	}
	Total int
}

func (s *testServer) mailbox(name string) mailboxPage {
	s.t.Helper()
	r := s.do("GET", "/mailboxes/"+url.PathEscape(url.PathEscape(name)), nil)
	s.expect(r, http.StatusOK)
	var page mailboxPage
	r.json(s.t, &page)
	return page
}

func (p mailboxPage) names() []string {
	var out []string
	for _, m := range p.Mailboxes {
		out = append(out, m.Mailbox)
	}
	return out
}

func contains(list []string, want string) bool {
	for _, v := range list {
		if v == want {
			return true
		}
	}
	return false
}

func TestHTTP_Login(t *testing.T) {
	s := newTestServer(t)

	r := s.do("POST", "/session", map[string]string{})
	s.expect(r, http.StatusBadRequest)

	r = s.do("POST", "/session", map[string]string{"username": testUser, "password": "wrong"})
	s.expect(r, http.StatusUnauthorized)
	if strings.Contains(r.header.Get("Set-Cookie"), "alps_session=") {
		t.Error("a failed login set a session cookie")
	}

	r = s.do("POST", "/session", map[string]string{"username": testUser, "password": testPassword})
	s.expect(r, http.StatusOK)
	var session, loggedIn *http.Cookie
	for _, c := range (&http.Response{Header: r.header}).Cookies() {
		switch c.Name {
		case "alps_session":
			session = c
		case "alps_logged_in":
			loggedIn = c
		}
	}
	if session == nil || !session.HttpOnly || session.SameSite != http.SameSiteStrictMode {
		t.Errorf("session cookie = %+v, want HttpOnly and SameSite=Strict", session)
	}
	if loggedIn == nil || loggedIn.HttpOnly {
		t.Errorf("logged-in marker = %+v, want one the page can read", loggedIn)
	}

	var info struct {
		Username       string
		EnabledPlugins []string
	}
	r = s.do("GET", "/session", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &info)
	if info.Username != testUser || !contains(info.EnabledPlugins, "base") {
		t.Errorf("session = %+v", info)
	}
}

func TestHTTP_EverythingElseNeedsASession(t *testing.T) {
	s := newTestServer(t)
	for _, path := range []string{"/mailboxes/INBOX", "/settings", "/proxy?url=https://example.com/a.png", "/bimi/avatar?domain=example.com"} {
		s.expect(s.do("GET", path, nil), http.StatusUnauthorized)
	}
	s.expect(s.do("POST", "/mailboxes", url.Values{"name": {"Receipts"}}), http.StatusUnauthorized)
}

func TestHTTP_SignInRequiresOriginAndAPIHeaders(t *testing.T) {
	s := newTestServer(t)
	credentials := url.Values{"username": {testUser}, "password": {testPassword}}
	s.expect(s.do("POST", "/session", credentials, "Origin", ""), http.StatusForbidden)
	s.expect(s.do("POST", "/session", credentials, "X-Requested-With", ""), http.StatusForbidden)
	s.expect(s.do("GET", "/session", nil), http.StatusUnauthorized)
	s.expect(s.do("POST", "/session", credentials), http.StatusOK)
}

func TestHTTP_RefusesAForeignOrigin(t *testing.T) {
	s := newTestServer(t)
	s.login()
	s.expect(s.do("POST", "/mailboxes", url.Values{"name": {"Receipts"}}, "Origin", "https://evil.example"), http.StatusForbidden)
	if contains(s.mailbox("INBOX").names(), "Receipts") {
		t.Fatal("the cross-site request created the folder")
	}
}

func TestHTTP_ListsMailboxesAndMessages(t *testing.T) {
	s := newTestServer(t)
	s.login()
	page := s.mailbox("INBOX")
	for _, name := range []string{"INBOX", "Trash", "Archive"} {
		if !contains(page.names(), name) {
			t.Errorf("mailboxes %v lack %s", page.names(), name)
		}
	}
	if page.Total != 2 || len(page.Messages) != 2 {
		t.Fatalf("total %d, %d messages", page.Total, len(page.Messages))
	}
	var subjects []string
	for _, m := range page.Messages {
		subjects = append(subjects, m.Envelope.Subject)
		if m.UID == "" {
			t.Error("a message has no UID")
		}
	}
	if !contains(subjects, "Engines") || !contains(subjects, "Looms") {
		t.Errorf("subjects %v", subjects)
	}
	s.expect(s.do("GET", "/mailboxes/INBOX?page=-1", nil), http.StatusBadRequest)
}

func TestHTTP_Flags(t *testing.T) {
	s := newTestServer(t)
	s.login()
	uid := s.mailbox("INBOX").Messages[0].UID
	flag := func(body map[string]any) response {
		return s.do("PUT", "/mailboxes/INBOX/messages/flag", body)
	}

	s.expect(flag(map[string]any{"uids": []string{uid}, "flags": []string{`\Seen`}, "action": "add"}), http.StatusOK)
	seen := false
	for _, m := range s.mailbox("INBOX").Messages {
		if m.UID == uid && contains(m.Flags, `\Seen`) {
			seen = true
		}
	}
	if !seen {
		t.Error("the listing does not show the flag just set")
	}

	var refusal struct {
		Error    string
		Rejected []string
	}
	r := flag(map[string]any{"uids": []string{uid}, "flags": []string{"receipts"}, "action": "add"})
	s.expect(r, http.StatusBadRequest)
	r.json(t, &refusal)
	if refusal.Error != "unsupported_flags" || len(refusal.Rejected) != 1 || refusal.Rejected[0] != "receipts" {
		t.Errorf("refusal = %+v", refusal)
	}

	s.expect(flag(map[string]any{"uids": []string{}, "flags": []string{`\Seen`}, "action": "add"}), http.StatusBadRequest)
	s.expect(flag(map[string]any{"uids": []string{uid}, "flags": []string{`\Seen`}, "action": "toggle"}), http.StatusBadRequest)

	many := make([]string, maxFlagUIDs+1)
	for i := range many {
		many[i] = uid
	}
	s.expect(flag(map[string]any{"uids": many, "flags": []string{`\Seen`}, "action": "add"}), http.StatusRequestEntityTooLarge)
}

func TestHTTP_MoveAndDeleteMessages(t *testing.T) {
	s := newTestServer(t)
	s.login()
	msgs := s.mailbox("INBOX").Messages

	s.expect(s.do("PUT", "/mailboxes/INBOX/messages/move", map[string]any{"uids": []string{msgs[0].UID}, "to": "Archive"}), http.StatusOK)
	if got := s.mailbox("Archive").Total; got != 1 {
		t.Errorf("Archive holds %d messages after the move", got)
	}
	if got := s.mailbox("INBOX").Total; got != 1 {
		t.Errorf("INBOX holds %d messages after the move", got)
	}

	s.expect(s.do("DELETE", "/mailboxes/INBOX/messages", map[string]any{"uids": []string{msgs[1].UID}}), http.StatusOK)
	if got := s.mailbox("INBOX").Total; got != 0 {
		t.Errorf("INBOX holds %d messages after the delete", got)
	}

	s.expect(s.do("PUT", "/mailboxes/INBOX/messages/move", map[string]any{"uids": []string{}, "to": "Archive"}), http.StatusBadRequest)
	s.expect(s.do("DELETE", "/mailboxes/INBOX/messages", map[string]any{"uids": []string{}}), http.StatusBadRequest)
}

// "Select all in this folder" names the folder and the listing's own query,
// not a page of UIDs: the client holds one page of a listing, and the user
// asked for the folder. The server searches it and acts on the answer.
func TestHTTP_ActOnEveryMessageMatching(t *testing.T) {
	s := newTestServer(t)
	s.login()
	// Seeded: "Engines" and "Looms", both in the INBOX.
	subjectOf := func(folder string) []string {
		var out []string
		for _, m := range s.mailbox(folder).Messages {
			out = append(out, m.Envelope.Subject)
		}
		return out
	}
	flagged := func(folder string) []string {
		var out []string
		for _, m := range s.mailbox(folder).Messages {
			if contains(m.Flags, `\Flagged`) {
				out = append(out, m.Envelope.Subject)
			}
		}
		return out
	}
	count := func(r response) int {
		var body struct{ Count int }
		r.json(t, &body)
		return body.Count
	}

	// A query: only what it matches, and the answer says how many.
	r := s.do("PUT", "/mailboxes/INBOX/messages/flag", map[string]any{
		"all": true, "query": "Engines", "flags": []string{`\Flagged`}, "action": "add",
	})
	s.expect(r, http.StatusOK)
	if got := count(r); got != 1 {
		t.Errorf("the flag write reports %d messages, want 1", got)
	}
	if got := flagged("INBOX"); len(got) != 1 || got[0] != "Engines" {
		t.Errorf("flagged in the INBOX: %v", got)
	}

	// No query is the whole folder, and `except` is the rows the user unchecked.
	uid := ""
	for _, m := range s.mailbox("INBOX").Messages {
		if m.Envelope.Subject == "Looms" {
			uid = m.UID
		}
	}
	if uid == "" {
		t.Fatal("the seeded Looms message is not listed")
	}
	r = s.do("PUT", "/mailboxes/INBOX/messages/flag", map[string]any{
		"all": true, "except": []string{uid}, "flags": []string{`\Seen`}, "action": "add",
	})
	s.expect(r, http.StatusOK)
	if got := count(r); got != 1 {
		t.Errorf("the flag write reports %d messages, want 1 (the other was excepted)", got)
	}
	for _, m := range s.mailbox("INBOX").Messages {
		if seen := contains(m.Flags, `\Seen`); seen == (m.Envelope.Subject == "Looms") {
			t.Errorf("%q: \\Seen = %v", m.Envelope.Subject, seen)
		}
	}

	// A move takes everything the query matches, out of the folder.
	r = s.do("PUT", "/mailboxes/INBOX/messages/move", map[string]any{"all": true, "query": "Looms", "to": "Archive"})
	s.expect(r, http.StatusOK)
	if got := count(r); got != 1 {
		t.Errorf("the move reports %d messages, want 1", got)
	}
	if got := subjectOf("INBOX"); len(got) != 1 || got[0] != "Engines" {
		t.Errorf("the INBOX holds %v", got)
	}
	if got := subjectOf("Archive"); len(got) != 1 || got[0] != "Looms" {
		t.Errorf("Archive holds %v", got)
	}

	// And a delete for good takes the rest.
	r = s.do("DELETE", "/mailboxes/INBOX/messages", map[string]any{"all": true})
	s.expect(r, http.StatusOK)
	if got := count(r); got != 1 {
		t.Errorf("the delete reports %d messages, want 1", got)
	}
	if got := s.mailbox("INBOX").Total; got != 0 {
		t.Errorf("the INBOX holds %d messages after deleting all of them", got)
	}
}

// Naming messages twice over is a request the endpoint cannot act on: one of
// the two is what the user meant, and the server cannot tell which.
func TestHTTP_UidsAndAllTogetherAreRefused(t *testing.T) {
	s := newTestServer(t)
	s.login()
	uid := s.mailbox("INBOX").Messages[0].UID

	for _, write := range []struct {
		method, path string
		body         map[string]any
	}{
		{"PUT", "/mailboxes/INBOX/messages/flag", map[string]any{"uids": []string{uid}, "all": true, "flags": []string{`\Seen`}, "action": "add"}},
		{"PUT", "/mailboxes/INBOX/messages/move", map[string]any{"uids": []string{uid}, "all": true, "to": "Archive"}},
		{"PUT", "/mailboxes/INBOX/messages/copy", map[string]any{"uids": []string{uid}, "all": true, "to": "Archive"}},
		{"DELETE", "/mailboxes/INBOX/messages", map[string]any{"uids": []string{uid}, "all": true}},
	} {
		r := s.do(write.method, write.path, write.body)
		s.expect(r, http.StatusBadRequest)
		if !strings.Contains(string(r.body), "uids_and_all") {
			t.Errorf("%s %s: body = %s", write.method, write.path, r.body)
		}
	}
	if got := s.mailbox("INBOX").Total; got != 2 {
		t.Errorf("the INBOX holds %d messages, want the 2 it was seeded with", got)
	}
}

// "*" is the view of a search across every folder, not a folder. A write sent
// to it names its messages by ID alone, and it used to be passed on as if "*"
// were a folder: here, one that really is called "*".
func TestHTTP_NoWriteReachesTheSearchAcrossFolders(t *testing.T) {
	s := newTestServer(t)
	// Seed a legacy literal '*' folder outside the API. It cannot be created
	// or read as a folder through the provider anymore, but writes to the
	// pseudo-view must still leave these existing bytes untouched.
	dir := filepath.Join(s.dir, ".*", "cur")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	uid := "1700000000.stars"
	filename := filepath.Join(dir, uid+":2,")
	msg := "From: Charles <charles@remote.test>\r\nSubject: Stars\r\n\r\nbody\r\n"
	if err := os.WriteFile(filename, []byte(msg), 0600); err != nil {
		t.Fatal(err)
	}

	s.login()

	for _, write := range []struct {
		method, path string
		body         map[string]any
	}{
		{"PUT", "/mailboxes/*/messages/flag", map[string]any{"uids": []string{uid}, "flags": []string{`\Flagged`}, "action": "add"}},
		{"PUT", "/mailboxes/*/messages/move", map[string]any{"uids": []string{uid}, "to": "Archive"}},
		{"PUT", "/mailboxes/*/messages/copy", map[string]any{"uids": []string{uid}, "to": "Archive"}},
		{"DELETE", "/mailboxes/*/messages", map[string]any{"uids": []string{uid}}},
	} {
		r := s.do(write.method, write.path, write.body)
		s.expect(r, http.StatusBadRequest)
		if !strings.Contains(string(r.body), "not_a_folder") {
			t.Errorf("%s %s: body = %s", write.method, write.path, r.body)
		}
	}

	if data, err := os.ReadFile(filename); err != nil || string(data) != msg {
		t.Fatalf("legacy '*' message changed: %q, %v", data, err)
	}
	entries, err := os.ReadDir(dir)
	if err != nil || len(entries) != 1 || entries[0].Name() != uid+":2," {
		t.Fatalf("legacy '*' flags or files changed: %v, %v", entries, err)
	}

	if got := s.mailbox("Archive").Total; got != 0 {
		t.Errorf("Archive holds %d messages", got)
	}
}

func TestHTTP_FolderVerbs(t *testing.T) {
	s := newTestServer(t)
	s.login()

	s.expect(s.do("POST", "/mailboxes", url.Values{"name": {""}}), http.StatusBadRequest)
	s.expect(s.do("POST", "/mailboxes", url.Values{"name": {"Receipts"}}), http.StatusOK)
	if !contains(s.mailbox("INBOX").names(), "Receipts") {
		t.Fatal("the new folder is not listed")
	}

	s.expect(s.do("PUT", "/mailboxes/Receipts/rename", map[string]string{"new_name": ""}), http.StatusBadRequest)
	s.expect(s.do("PUT", "/mailboxes/Receipts/rename", map[string]string{"new_name": "Invoices"}), http.StatusOK)
	names := s.mailbox("INBOX").names()
	if contains(names, "Receipts") || !contains(names, "Invoices") {
		t.Fatalf("after the rename the folders are %v", names)
	}

	s.expect(s.do("DELETE", "/mailboxes/Invoices", nil), http.StatusOK)
	if contains(s.mailbox("INBOX").names(), "Invoices") {
		t.Fatal("the deleted folder is still listed")
	}
}

func TestHTTP_AFailureDoesNotDescribeTheServer(t *testing.T) {
	s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
		return folderFailureProvider{MailProvider: p, err: errors.New("backend at secret.internal failed")}
	})
	s.login()
	r := s.do("DELETE", "/mailboxes/Archive", nil)
	s.expect(r, http.StatusInternalServerError)
	var body struct {
		Error string
		Code  int
	}
	r.json(t, &body)
	if body.Error != "An internal error occurred" || body.Code != http.StatusInternalServerError {
		t.Errorf("body = %s, want the shared sanitized server error", r.body)
	}
}

func TestHTTP_EmptyOnlyTrashOrJunk(t *testing.T) {
	s := newTestServer(t)
	s.login()
	msgs := s.mailbox("INBOX").Messages
	s.expect(s.do("PUT", "/mailboxes/INBOX/messages/move", map[string]any{"uids": []string{msgs[0].UID}, "to": "Archive"}), http.StatusOK)
	s.expect(s.do("PUT", "/mailboxes/INBOX/messages/move", map[string]any{"uids": []string{msgs[1].UID}, "to": "Trash"}), http.StatusOK)

	r := s.do("POST", "/mailboxes/Archive/empty", nil)
	s.expect(r, http.StatusForbidden)
	if !strings.Contains(string(r.body), "not_discardable") {
		t.Errorf("body = %s", r.body)
	}
	if got := s.mailbox("Archive").Total; got != 1 {
		t.Errorf("Archive holds %d messages after a refused empty", got)
	}

	s.expect(s.do("POST", "/mailboxes/Trash/empty", nil), http.StatusOK)
	if got := s.mailbox("Trash").Total; got != 0 {
		t.Errorf("Trash holds %d messages after emptying", got)
	}
}

// An empty that discarded nothing says so, because the alternative is a success
// message over a folder still full of mail — which is what a stale count
// produced, and what left the user pressing the button again.
func TestHTTP_EmptyReportsWhatItDiscarded(t *testing.T) {
	s := newTestServer(t)
	s.login()
	msgs := s.mailbox("INBOX").Messages
	s.expect(s.do("PUT", "/mailboxes/INBOX/messages/move", map[string]any{"uids": []string{msgs[0].UID, msgs[1].UID}, "to": "Trash"}), http.StatusOK)

	var body struct {
		OK        string `json:"ok"`
		Discarded int    `json:"discarded"`
	}
	r := s.do("POST", "/mailboxes/Trash/empty", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &body)
	if body.Discarded != 2 {
		t.Errorf("first empty discarded %d, want the 2 messages that were there: %s", body.Discarded, r.body)
	}

	// The same request again is not a second emptying. It is the same 200, and
	// only the count tells the two apart.
	r = s.do("POST", "/mailboxes/Trash/empty", nil)
	s.expect(r, http.StatusOK)
	body.Discarded = -1
	r.json(t, &body)
	if body.Discarded != 0 {
		t.Errorf("empty of an empty Trash discarded %d, want 0: %s", body.Discarded, r.body)
	}
}

func TestHTTP_Logout(t *testing.T) {
	s := newTestServer(t)
	s.login()
	s.expect(s.do("DELETE", "/session", nil), http.StatusOK)
	s.expect(s.do("GET", "/mailboxes/INBOX", nil), http.StatusUnauthorized)
}

func TestHTTP_ProxyRefusals(t *testing.T) {
	s := newTestServer(t)
	s.login()
	s.expect(s.do("GET", "/proxy", nil), http.StatusBadRequest)
	for _, target := range []string{"file:///etc/passwd", "javascript:alert(1)", "ftp://example.com/a.png", "not a url"} {
		s.expect(s.do("GET", "/proxy?url="+url.QueryEscape(target), nil), http.StatusBadRequest)
	}
	// This test server is on loopback, which the proxy must not reach.
	s.expect(s.do("GET", "/proxy?url="+url.QueryEscape(s.url+"/session"), nil), http.StatusBadGateway)
}

func TestHTTP_BIMIAvatarNeedsADomain(t *testing.T) {
	s := newTestServer(t)
	s.login()
	s.expect(s.do("GET", "/bimi/avatar", nil), http.StatusBadRequest)
}

func TestHTTP_LoginUsernameLimit(t *testing.T) {
	s := newTestServer(t)
	for _, size := range []int{512, 513} {
		r := s.do("POST", "/session", map[string]string{"username": strings.Repeat("x", size), "password": "test"})
		if size == 512 {
			s.expect(r, http.StatusUnauthorized)
		} else {
			s.expect(r, http.StatusBadRequest)
		}
	}
}
