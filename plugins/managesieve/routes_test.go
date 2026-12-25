package managesieve

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/fernet/fernet-go"

	"github.com/migadu/alps"
	_ "github.com/migadu/alps/plugins/base" // sign-in
	"github.com/migadu/alps/provider/maildir"
)

const (
	testUser     = "ada@example.com"
	testPassword = "correct horse"
)

// fakeSieve is a scripted ManageSieve server. It greets with `sieve` as its
// SIEVE capability (no SIEVE line at all when it is empty), takes any PLAIN
// sign-in, and holds one script, active when `active` names it.
func fakeSieve(t *testing.T, sieve, active, content string) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				defer conn.Close()
				r, w := bufio.NewReader(conn), bufio.NewWriter(conn)
				fmt.Fprint(w, "\"IMPLEMENTATION\" \"fake\"\r\n\"SASL\" \"PLAIN\"\r\n")
				if sieve != "" {
					fmt.Fprintf(w, "\"SIEVE\" %q\r\n", sieve)
				}
				fmt.Fprint(w, "OK \"ready\"\r\n")
				w.Flush()
				for {
					line, err := r.ReadString('\n')
					if err != nil {
						return
					}
					switch strings.ToUpper(strings.Fields(line)[0]) {
					case "AUTHENTICATE":
						fmt.Fprint(w, "OK \"signed in\"\r\n")
					case "LISTSCRIPTS":
						if active != "" {
							fmt.Fprintf(w, "%q ACTIVE\r\n", active)
						}
						fmt.Fprint(w, "OK\r\n")
					case "GETSCRIPT":
						fmt.Fprintf(w, "{%d}\r\n%s\r\nOK\r\n", len(content), content)
					case "LOGOUT":
						fmt.Fprint(w, "OK\r\n")
						w.Flush()
						return
					default:
						fmt.Fprint(w, "NO \"not scripted\"\r\n")
					}
					w.Flush()
				}
			}()
		}
	}()
	return ln.Addr().String()
}

// signedIn runs alps with the managesieve plugin pointed at sieveAddr and
// returns a client signed in to it.
func signedIn(t *testing.T, sieveAddr string) (*http.Client, string) {
	t.Helper()
	base := t.TempDir()
	passwd := filepath.Join(base, "passwd")
	if err := os.WriteFile(passwd, []byte(testUser+":{PLAIN}"+testPassword+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	store := maildir.NewProvider(filepath.Join(base, "ada"), testUser)
	if err := store.CreateMailbox("INBOX"); err != nil {
		t.Fatal(err)
	}
	popt, err := (&maildir.Config{Path: filepath.Join(base, "%u"), AuthPasswdFile: passwd}).ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	var key fernet.Key
	if err := key.Generate(); err != nil {
		t.Fatal(err)
	}
	srv, err := alps.New(alps.NewLogger(), &alps.Options{
		Provider: popt,
		SMTP:     alps.SMTPOptions{Server: "smtp://127.0.0.1:1"},
		LoginKey: &key,
		Plugins: map[string]alps.PluginConfig{
			"managesieve": {Enabled: true, Server: "managesieve+insecure://" + sieveAddr},
		},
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
	client := &http.Client{Jar: jar}
	body, _ := json.Marshal(map[string]string{"username": testUser, "password": testPassword})
	req, _ := http.NewRequest(http.MethodPost, ts.URL+"/session", strings.NewReader(string(body)))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", ts.URL)
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("sign-in: status %d", res.StatusCode)
	}
	return client, ts.URL
}

// The script read says which Sieve extensions the server runs, because the
// page decides from them what to offer: an auto-reply needs "vacation", and
// its dates need "date" and "relational". Asked of a server that advertises
// none, the answer is an empty list, not null.
func TestGetScriptNamesTheServersExtensions(t *testing.T) {
	const script = "require \"fileinto\";\nfileinto \"Archive\";\n"
	cases := []struct {
		name, sieve, active string
		content             string
		extensions          []string
	}{
		{"an active script", "fileinto vacation date relational", "catchall", script, []string{"fileinto", "vacation", "date", "relational"}},
		{"no active script", "fileinto vacation", "", "", []string{"fileinto", "vacation"}},
		{"no SIEVE capability", "", "catchall", script, []string{}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			client, url := signedIn(t, fakeSieve(t, tc.sieve, tc.active, tc.content))
			res, err := client.Get(url + "/managesieve/script")
			if err != nil {
				t.Fatal(err)
			}
			defer res.Body.Close()
			raw, _ := io.ReadAll(res.Body)
			if res.StatusCode != http.StatusOK {
				t.Fatalf("status %d: %s", res.StatusCode, raw)
			}
			var got struct {
				Content    string    `json:"content"`
				Extensions *[]string `json:"extensions"`
			}
			if err := json.Unmarshal(raw, &got); err != nil {
				t.Fatalf("decoding %q: %v", raw, err)
			}
			if got.Content != tc.content {
				t.Errorf("content = %q, want %q", got.Content, tc.content)
			}
			if got.Extensions == nil {
				t.Fatalf("no extensions in %s", raw)
			}
			if !reflect.DeepEqual(*got.Extensions, tc.extensions) {
				t.Errorf("extensions = %q, want %q", *got.Extensions, tc.extensions)
			}
		})
	}
}

func TestMissingScriptAfterListing(t *testing.T) {
	for _, tc := range []struct{ name, response string }{
		{"NONEXISTENT", "NO (NONEXISTENT) \"no such script\"\r\n"},
		{"legacy refusal", "NO \"script not found\"\r\n"},
		{"OK without content", "OK\r\n"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Run("get", func(t *testing.T) {
				account := &sieveAccount{
					names:           []string{defaultScriptName},
					active:          defaultScriptName,
					missingResponse: tc.response,
				}
				client, url := signedIn(t, account.listen(t))
				res, err := client.Get(url + "/managesieve/script")
				if err != nil {
					t.Fatal(err)
				}
				defer res.Body.Close()
				var body struct{ Content *string }
				if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
					t.Fatal(err)
				}
				if res.StatusCode != http.StatusOK || body.Content == nil || *body.Content != "" {
					t.Fatalf("status %d, content %v; want 200 with an empty script", res.StatusCode, body.Content)
				}
			})
			t.Run("save", func(t *testing.T) {
				account := &sieveAccount{
					names:           []string{defaultScriptName},
					missingResponse: tc.response,
				}
				client, url := signedIn(t, account.listen(t))
				saveFilters(t, client, url, "keep;")
				scripts, active := account.held()
				if active != defaultScriptName || scripts[active] != "keep;" {
					t.Fatalf("active %q, scripts %v; want missing script name reused", active, scripts)
				}
			})
		})
	}
}

// sieveAccount is a scripted ManageSieve server that holds several scripts, at
// most one of them active, as RFC 5804 has it. It knows LISTSCRIPTS,
// GETSCRIPT, PUTSCRIPT and SETACTIVE, and a test reads afterwards what it
// holds.
type sieveAccount struct {
	mu                sync.Mutex
	names             []string // in the order they were first stored
	scripts           map[string]string
	active            string
	validationErr     string
	checked           int
	checkedScript     string
	uploaded          int
	fetched           int
	legacy            bool
	capabilities      []string // more lines for the greeting, as they go on the wire
	sessions          int      // connections the server has had
	logouts           int      // LOGOUT commands it has had
	silentLogout      bool     // take LOGOUT without answering, and read on
	hungUp            int      // connections the client closed
	padListing        int      // names of 64 KiB that LISTSCRIPTS sends first
	listingCut        bool     // the client closed before a listing was sent
	quotedScripts     bool     // GETSCRIPT sends a quoted string, not a literal
	validationLiteral bool
	validationCode    string
	missingResponse   string
	greeting          string   // the greeting's status line, when not OK "ready"
	signInLines       []string // capability lines sent before AUTHENTICATE's OK
	bareLF            bool     // end every line with LF alone

	// stall names a command whose answer the server holds back, once: it
	// signals stalled when it has carried the command out, and answers when
	// resume is closed. listen makes both channels.
	stall   string
	stalled chan struct{}
	resume  chan struct{}
}

// store keeps a script as another client would upload it, switched off.
func (a *sieveAccount) store(name, content string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.put(name, content)
}

// put is PUTSCRIPT, with a.mu held.
func (a *sieveAccount) put(name, content string) {
	if a.scripts == nil {
		a.scripts = make(map[string]string)
	}
	if _, ok := a.scripts[name]; !ok {
		a.names = append(a.names, name)
	}
	a.scripts[name] = content
}

// held answers what the account holds: each script's content, and the name
// of the active one.
func (a *sieveAccount) held() (map[string]string, string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	scripts := make(map[string]string, len(a.scripts))
	for name, content := range a.scripts {
		scripts[name] = content
	}
	return scripts, a.active
}

// listen starts the server and returns its address.
func (a *sieveAccount) listen(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	if a.stall != "" {
		a.stalled = make(chan struct{})
		a.resume = make(chan struct{})
	}
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			go a.serve(conn)
		}
	}()
	return ln.Addr().String()
}

func (a *sieveAccount) serve(conn net.Conn) {
	defer conn.Close()
	a.mu.Lock()
	a.sessions++
	a.mu.Unlock()
	r := bufio.NewReader(conn)
	var out io.Writer = conn
	if a.bareLF {
		out = &lfWriter{w: conn}
	}
	w := bufio.NewWriter(out)
	fmt.Fprint(w, "\"IMPLEMENTATION\" \"fake\"\r\n\"SASL\" \"PLAIN\"\r\n\"SIEVE\" \"fileinto include\"\r\n")
	if !a.legacy {
		fmt.Fprint(w, "\"VERSION\" \"1.0\"\r\n")
	}
	for _, capability := range a.capabilities {
		fmt.Fprint(w, capability+"\r\n")
	}
	if a.greeting != "" {
		fmt.Fprint(w, a.greeting+"\r\n")
	} else {
		fmt.Fprint(w, "OK \"ready\"\r\n")
	}
	w.Flush()
	for {
		line, err := r.ReadString('\n')
		if err != nil {
			a.mu.Lock()
			a.hungUp++
			a.mu.Unlock()
			return
		}
		command, args, _ := strings.Cut(strings.TrimRight(line, "\r\n"), " ")
		name := ""
		if quoted, err := strconv.QuotedPrefix(args); err == nil {
			name, _ = strconv.Unquote(quoted)
		}
		a.mu.Lock()
		stall := a.stall != "" && strings.EqualFold(command, a.stall)
		if stall {
			a.stall = ""
		}
		switch strings.ToUpper(command) {
		case "AUTHENTICATE":
			for _, capability := range a.signInLines {
				fmt.Fprint(w, capability+"\r\n")
			}
			fmt.Fprint(w, "OK \"signed in\"\r\n")
		case "LISTSCRIPTS":
			padding := strings.Repeat("x", 64<<10)
			for i := range a.padListing {
				if _, err := fmt.Fprintf(w, "\"%s-%d\"\r\n", padding, i); err != nil {
					a.listingCut = true
					break
				}
			}
			for _, n := range a.names {
				if n == a.active {
					fmt.Fprintf(w, "%q ACTIVE\r\n", n)
				} else {
					fmt.Fprintf(w, "%q\r\n", n)
				}
			}
			fmt.Fprint(w, "OK\r\n")
		case "GETSCRIPT":
			a.fetched++
			if content, ok := a.scripts[name]; ok && a.quotedScripts {
				fmt.Fprintf(w, "\"%s\"\r\nOK\r\n", strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(content))
			} else if ok {
				fmt.Fprintf(w, "{%d}\r\n%s\r\nOK\r\n", len(content), content)
			} else if a.missingResponse != "" {
				fmt.Fprint(w, a.missingResponse)
			} else {
				fmt.Fprint(w, "NO (NONEXISTENT) \"no such script\"\r\n")
			}
		case "PUTSCRIPT", "CHECKSCRIPT":
			var size int
			fmt.Sscanf(args[strings.LastIndex(args, "{"):], "{%d+}", &size)
			content := make([]byte, size)
			io.ReadFull(r, content)
			r.ReadString('\n') // the line break that ends the command
			if command == "CHECKSCRIPT" {
				a.checked++
				a.checkedScript = string(content)
			} else {
				a.uploaded++
			}
			if command == "CHECKSCRIPT" && a.legacy {
				fmt.Fprint(w, "NO \"Unknown command.\"\r\n")
			} else if a.validationErr != "" {
				code := ""
				if a.validationCode != "" {
					code = "(" + a.validationCode + ") "
				}
				if a.validationLiteral {
					fmt.Fprintf(w, "NO %s{%d}\r\n%s\r\n", code, len(a.validationErr), a.validationErr)
				} else {
					fmt.Fprintf(w, "NO %s%q\r\n", code, a.validationErr)
				}
			} else {
				if command == "PUTSCRIPT" {
					a.put(name, string(content))
				}
				fmt.Fprint(w, "OK\r\n")
			}
		case "SETACTIVE":
			if _, ok := a.scripts[name]; ok || name == "" {
				a.active = name
				fmt.Fprint(w, "OK\r\n")
			} else {
				fmt.Fprint(w, "NO (NONEXISTENT) \"no such script\"\r\n")
			}
		case "LOGOUT":
			a.logouts++
			if a.silentLogout {
				break
			}
			fmt.Fprint(w, "OK\r\n")
			w.Flush()
			a.mu.Unlock()
			return
		default:
			fmt.Fprint(w, "NO \"not scripted\"\r\n")
		}
		a.mu.Unlock()
		if stall {
			close(a.stalled)
			<-a.resume
		}
		w.Flush()
	}
}

// waitFor waits until the account holds what done accepts, and fails the
// test, saying what it wanted, when that does not come.
func (a *sieveAccount) waitFor(t *testing.T, want string, done func(scripts map[string]string, active string) bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for {
		scripts, active := a.held()
		if done(scripts, active) {
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("the account holds %q with %q active; want %s", scripts, active, want)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

// saveFilters saves content as the Filters page does.
func saveFilters(t *testing.T, client *http.Client, url, content string) {
	t.Helper()
	body, _ := json.Marshal(ScriptPayload{Content: content})
	req, _ := http.NewRequest(http.MethodPut, url+"/managesieve/script", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", url)
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(res.Body)
		t.Fatalf("saving %q: status %d: %s", content, res.StatusCode, raw)
	}
}

const (
	invoiceRule = "require \"fileinto\";\nif header :contains \"Subject\" \"invoice\" {\n\tfileinto \"Archive\";\n}\n"
	receiptRule = "require \"fileinto\";\nif header :contains \"Subject\" \"receipt\" {\n\tfileinto \"Archive\";\n}\n"
)

// Filters switched off from another client, or by an administrator, leave
// alps-filters stored with nothing active. The page shows no rules then, as it
// reads only the active script, and a rule added there was saved over
// alps-filters: the switched-off rules were replaced by it, unseen. They are
// kept now, still switched off, and the rules saved go into a script of their
// own, which is the one switched on.
func TestSaveKeepsSwitchedOffFiltersItDidNotShow(t *testing.T) {
	account := &sieveAccount{}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	saveFilters(t, client, url, receiptRule)

	scripts, active := account.held()
	if got := scripts[defaultScriptName]; got != invoiceRule {
		t.Errorf("%s holds %q after the save, want the switched-off rules it held: %q", defaultScriptName, got, invoiceRule)
	}
	if active == "" || active == defaultScriptName || scripts[active] != receiptRule {
		t.Errorf("the active script is %q, holding %q; want another script, holding the rules saved", active, scripts[active])
	}
}

// Removing every rule switches the script off and empties it, so that what
// is left is not taken for rules switched off elsewhere: rules saved after
// that go back into the same script, not into a new one each time.
func TestSaveAfterRemovingEveryRuleReusesTheScript(t *testing.T) {
	account := &sieveAccount{}
	client, url := signedIn(t, account.listen(t))

	saveFilters(t, client, url, invoiceRule)
	saveFilters(t, client, url, "")
	scripts, active := account.held()
	if active != "" || scripts[defaultScriptName] != "" {
		t.Errorf("with every rule removed, %q is active and %s holds %q; want nothing active, and nothing in it", active, defaultScriptName, scripts[defaultScriptName])
	}

	saveFilters(t, client, url, receiptRule)
	scripts, active = account.held()
	if len(scripts) != 1 || active != defaultScriptName || scripts[active] != receiptRule {
		t.Errorf("after rules were saved again, the account holds %q with %q active; want only %s, active, holding them", scripts, active, defaultScriptName)
	}
}

// abandonSave starts saving content as the Filters page does, and stops
// waiting for the answer once the server has carried out the command it
// stalls on, as a browser does when its tab is closed or its time limit
// passes. The server answers that command once alps has seen the request end.
func abandonSave(t *testing.T, client *http.Client, url string, account *sieveAccount, content string) {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	body, _ := json.Marshal(ScriptPayload{Content: content})
	req, _ := http.NewRequestWithContext(ctx, http.MethodPut, url+"/managesieve/script", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", url)
	answered := make(chan error, 1)
	go func() {
		res, err := client.Do(req)
		if err == nil {
			res.Body.Close()
		}
		answered <- err
	}()
	select {
	case <-account.stalled:
	case err := <-answered:
		t.Fatalf("the save was answered (%v) before the server had the command it stalls on", err)
	case <-time.After(10 * time.Second):
		t.Fatal("the server never had the command it stalls on")
	}
	cancel()
	if err := <-answered; !errors.Is(err, context.Canceled) {
		t.Fatalf("the abandoned save ended with %v, want it cancelled", err)
	}
	// The request ends at alps once it sees the connection close.
	time.Sleep(200 * time.Millisecond)
	close(account.resume)
}

// A save that has reached the server runs to the end when the browser stops
// waiting for its answer. Stopped between two commands, the rules were stored
// but not switched on, so the page showed none and the next save went to a
// script of its own; or, with every rule removed, they were switched off but
// left in the script, where the next save took them for rules paused
// elsewhere.
func TestAnAbandonedSaveRunsToTheEnd(t *testing.T) {
	t.Run("rules saved", func(t *testing.T) {
		account := &sieveAccount{stall: "PUTSCRIPT"}
		client, url := signedIn(t, account.listen(t))

		abandonSave(t, client, url, account, invoiceRule)

		account.waitFor(t, "the rules saved in "+defaultScriptName+", switched on", func(scripts map[string]string, active string) bool {
			return active == defaultScriptName && scripts[active] == invoiceRule
		})
	})
	t.Run("every rule removed", func(t *testing.T) {
		account := &sieveAccount{stall: "SETACTIVE", active: defaultScriptName}
		account.store(defaultScriptName, invoiceRule)
		client, url := signedIn(t, account.listen(t))

		abandonSave(t, client, url, account, "")

		account.waitFor(t, "nothing active, and nothing left in "+defaultScriptName, func(scripts map[string]string, active string) bool {
			return active == "" && scripts[defaultScriptName] == ""
		})
	})
}

// When an account has many inactive alps-filters-N scripts, saving a new
// script bounds how many existing scripts it probes with GETSCRIPT.
func TestSaveBoundsInactiveScriptProbes(t *testing.T) {
	account := &sieveAccount{}
	account.store(defaultScriptName, invoiceRule)
	for i := 2; i <= 100; i++ {
		account.store(fmt.Sprintf("%s-%d", defaultScriptName, i), invoiceRule)
	}
	client, url := signedIn(t, account.listen(t))

	body, _ := json.Marshal(ScriptPayload{Content: receiptRule})
	req, _ := http.NewRequest(http.MethodPut, url+"/managesieve/script", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", url)
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()

	account.mu.Lock()
	defer account.mu.Unlock()
	if res.StatusCode != http.StatusInternalServerError || account.fetched != 32 || account.uploaded != 0 || account.active != "" {
		t.Fatalf("save answered %d after %d probes, %d uploads, active %q", res.StatusCode, account.fetched, account.uploaded, account.active)
	}
}
