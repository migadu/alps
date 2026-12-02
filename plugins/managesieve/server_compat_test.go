package managesieve

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps"
)

// readFilters reads the active script as the Filters page does.
func readFilters(t *testing.T, client *http.Client, url string) string {
	t.Helper()
	res, err := client.Get(url + "/managesieve/script")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if res.StatusCode != http.StatusOK {
		t.Fatalf("reading the filters: status %d: %s", res.StatusCode, raw)
	}
	var body struct{ Content string }
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatalf("decoding %q: %v", raw, err)
	}
	return body.Content
}

// signedOut waits until each session the server has had has ended with
// LOGOUT, and fails the test when one has not.
func (a *sieveAccount) signedOut(t *testing.T) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for {
		a.mu.Lock()
		sessions, logouts := a.sessions, a.logouts
		a.mu.Unlock()
		if sessions > 0 && logouts == sessions {
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("%d of %d sessions ended with LOGOUT, want every one", logouts, sessions)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

// refusedAndClosed reads the filters, which the server answers past what
// ALPS takes, and checks that the route says so and that ALPS closed every
// connection it opened.
func refusedAndClosed(t *testing.T, account *sieveAccount, client *http.Client, url string) {
	t.Helper()
	if status := filtersStatus(t, client, url); status != http.StatusInternalServerError {
		t.Errorf("reading the filters answered %d, want %d", status, http.StatusInternalServerError)
	}
	eventually(t, "every connection closed", func() bool {
		account.mu.Lock()
		defer account.mu.Unlock()
		return account.sessions > 0 && account.hungUp == account.sessions
	})
}

// A listing is read up to go-managesieve's count of scripts, 1024. An
// account past it is refused, and the connection closed.
func TestAListingPastTheScriptCountIsRefused(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName}
	for i := range 1500 {
		account.store(fmt.Sprintf("kept-%d", i), "keep;\n")
	}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	refusedAndClosed(t, account, client, url)
}

// A greeting is read up to go-managesieve's count of capability lines, 64
// with the OK. A server past it is refused, and the connection closed.
func TestAGreetingPastTheCapabilityCountIsRefused(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName}
	for i := range 100 {
		account.capabilities = append(account.capabilities, fmt.Sprintf("\"X-EXTENSION-%d\" \"on\"", i))
	}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	refusedAndClosed(t, account, client, url)
}

// ALPS ends each session with LOGOUT before it closes the connection (RFC
// 5804 §2.3), as it did before it moved to go-managesieve, so the server
// does not take the session for one that was cut off.
func TestEverySessionEndsWithLogout(t *testing.T) {
	account := &sieveAccount{}
	client, url := signedIn(t, account.listen(t))

	readFilters(t, client, url)
	saveFilters(t, client, url, invoiceRule)
	if status, message := scriptRequest(t, client, url, http.MethodPost, invoiceRule); status != http.StatusOK {
		t.Fatalf("validating: status %d: %s", status, message)
	}
	account.signedOut(t)
}

// eventually waits until done holds, and fails the test, saying what it
// wanted, when that does not come.
func eventually(t *testing.T, want string, done func() bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for !done() {
		if time.Now().After(deadline) {
			t.Fatalf("still not %s", want)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

// filtersStatus reads the filters as the page does, and answers the status.
func filtersStatus(t *testing.T, client *http.Client, url string) int {
	t.Helper()
	res, err := client.Get(url + "/managesieve/script")
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	return res.StatusCode
}

// LOGOUT holds up no answer: ALPS closes the connection without waiting for
// the server's OK, as its client before go-managesieve did, so a server that
// is slow to answer, or never does, costs the request nothing.
func TestAnUnansweredLogoutHoldsUpNoAnswer(t *testing.T) {
	account := &sieveAccount{silentLogout: true}
	client, url := signedIn(t, account.listen(t))
	client.Timeout = 3 * time.Second

	readFilters(t, client, url)
	eventually(t, "every session closed after its LOGOUT", func() bool {
		account.mu.Lock()
		defer account.mu.Unlock()
		return account.sessions > 0 && account.logouts == account.sessions && account.hungUp == account.sessions
	})
}

// A script listing is read only up to a size that one answer can hold, though
// each line, and the number of them, are within bounds: past it, ALPS stops
// reading and closes the connection, rather than take in the rest.
func TestAnOversizedScriptListingIsNotReadToTheEnd(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName, padListing: 512} // 32 MiB
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if status := filtersStatus(t, client, url); status != http.StatusInternalServerError {
		t.Errorf("reading the filters after a 32 MiB listing answered %d, want %d", status, http.StatusInternalServerError)
	}
	eventually(t, "closed before the listing was all sent", func() bool {
		account.mu.Lock()
		defer account.mu.Unlock()
		return account.listingCut
	})
}

// So is a greeting, though each capability line, and the number of them,
// are within bounds.
func TestAnOversizedGreetingIsRefused(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName}
	value := strings.Repeat("x", 64<<10)
	for i := range 50 { // 3.2 MiB in 55 lines
		account.capabilities = append(account.capabilities, fmt.Sprintf("\"X-EXTENSION-%d\" %q", i, value))
	}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	refusedAndClosed(t, account, client, url)
}

// Signing in reads at most 512 KiB from the server: the greeting, the TLS
// handshake and the capabilities sent before AUTHENTICATE's OK, together.
// That is less than one answer may take, 2 MiB and 64 KiB, so a greeting of
// 600 KiB is refused though its lines, their count and the answer are all
// within bounds, and so is one that fits until AUTHENTICATE's capabilities
// take the sign-in past the budget.
func TestSigningInReadsAtMost512KiB(t *testing.T) {
	// lines are 50 capabilities whose values take kib KiB together.
	lines := func(kib int) []string {
		value := strings.Repeat("x", kib<<10/50)
		out := make([]string, 50)
		for i := range out {
			out[i] = fmt.Sprintf("\"X-EXTENSION-%d\" %q", i, value)
		}
		return out
	}
	for _, tc := range []struct {
		name             string
		greeting, signIn int // KiB
		refused          bool
	}{
		{"a greeting of 400 KiB is read", 400, 0, false},
		{"a greeting of 600 KiB is refused", 600, 0, true},
		{"a greeting of 300 KiB and 300 KiB of capabilities before AUTHENTICATE's OK are refused", 300, 300, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			account := &sieveAccount{active: defaultScriptName, capabilities: lines(tc.greeting)}
			if tc.signIn > 0 {
				account.signInLines = append([]string{`"IMPLEMENTATION" "fake"`, `"SIEVE" "fileinto include"`, `"VERSION" "1.0"`}, lines(tc.signIn)...)
			}
			account.store(defaultScriptName, invoiceRule)
			client, url := signedIn(t, account.listen(t))

			if tc.refused {
				refusedAndClosed(t, account, client, url)
			} else if got := readFilters(t, client, url); got != invoiceRule {
				t.Errorf("the filters read %q, want %q", got, invoiceRule)
			}
		})
	}
}

// The bound leaves room for the largest script ALPS reads, sent as a quoted
// string with every character escaped: twice its size on the wire.
func TestAScriptAtTheSizeLimitIsReadWhenSentQuoted(t *testing.T) {
	script := strings.Repeat(`"`, maxScriptBytes)
	account := &sieveAccount{active: defaultScriptName, quotedScripts: true}
	account.store(defaultScriptName, script)
	client, url := signedIn(t, account.listen(t))

	if got := readFilters(t, client, url); got != script {
		t.Errorf("the filters read %d bytes, want the %d of the script", len(got), len(script))
	}
}

func TestManageSieveSharesReadBudgetAcrossCommands(t *testing.T) {
	const secondName = defaultScriptName + "-2"
	scriptReplyBytes := func(content string) int {
		return len(fmt.Sprintf("{%d}\r\n%s\r\nOK\r\n", len(content), content))
	}
	listingBytes := len(fmt.Sprintf("%q\r\n%q\r\nOK\r\n", defaultScriptName, secondName))
	total := listingBytes + scriptReplyBytes(invoiceRule) + scriptReplyBytes(receiptRule)
	for _, tc := range []struct {
		name      string
		allowance int
		wantError bool
	}{
		{"exact total", total, false},
		{"one byte short", total - 1, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			account := &sieveAccount{}
			account.store(defaultScriptName, invoiceRule)
			account.store(secondName, receiptRule)
			endpoint, err := parseSieveURL("managesieve+insecure://" + account.listen(t))
			if err != nil {
				t.Fatal(err)
			}
			p := &plugin{url: endpoint.url, insecure: endpoint.insecure}
			req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/managesieve/script", nil)
			ctx := &alps.Context{Server: &alps.Server{Options: &alps.Options{}}, Session: &alps.Session{}, Request: req}
			client, err := p.signIn(ctx, tc.allowance)
			if err != nil {
				t.Fatal(err)
			}
			defer closeClient(client)

			scripts, err := listScripts(t.Context(), client)
			if err != nil || len(scripts) != 2 {
				t.Fatalf("listing scripts = %v, %v; want two scripts", scripts, err)
			}
			if got, err := getScript(t.Context(), client, defaultScriptName); err != nil || got != invoiceRule {
				t.Fatalf("reading first script = %q, %v; want %q", got, err, invoiceRule)
			}
			got, err := getScript(t.Context(), client, secondName)
			if tc.wantError {
				if err == nil {
					t.Fatalf("reading second script succeeded after the shared allowance was spent")
				}
				eventually(t, "disconnected after exhausting the shared budget", func() bool {
					account.mu.Lock()
					defer account.mu.Unlock()
					return account.hungUp == 1
				})
			} else if err != nil || got != receiptRule {
				t.Errorf("reading second script = %q, %v; want %q", got, err, receiptRule)
			}
		})
	}
}

// lfWriter ends every line it passes on with LF alone, as servers written on
// line-oriented libraries do: it drops each CR that comes just before an LF,
// holding back a CR that ends one write until the next shows what follows.
type lfWriter struct {
	w  io.Writer
	cr bool
}

func (l *lfWriter) Write(p []byte) (int, error) {
	out := make([]byte, 0, len(p)+1)
	for _, b := range p {
		if l.cr && b != '\n' {
			out = append(out, '\r')
		}
		l.cr = b == '\r'
		if !l.cr {
			out = append(out, b)
		}
	}
	if _, err := l.w.Write(out); err != nil {
		return 0, err
	}
	return len(p), nil
}

// The servers below each answer in a way the client ALPS had before
// go-managesieve read, and go-managesieve v1.0.0 refused, so their filters
// could not be opened.

// Lines that end with LF alone.
func TestAServerEndingLinesWithABareLFIsRead(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName, bareLF: true}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if got := readFilters(t, client, url); got != invoiceRule {
		t.Errorf("the filters read %q, want %q", got, invoiceRule)
	}
}

// A capability whose list comes as a string for each item.
func TestACapabilityListedAsSeveralStringsIsRead(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName, capabilities: []string{`"NOTIFY" "mailto" "xmpp"`}}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if got := readFilters(t, client, url); got != invoiceRule {
		t.Errorf("the filters read %q, want %q", got, invoiceRule)
	}
}

// A greeting that quotes words in the text after its string.
func TestAGreetingQuotingWordsAfterItsTextIsRead(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName, greeting: `OK "Example" ready, say "hi".`}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if got := readFilters(t, client, url); got != invoiceRule {
		t.Errorf("the filters read %q, want %q", got, invoiceRule)
	}
}

// Capabilities sent again before the OK that ends signing in.
func TestCapabilitiesSentBeforeTheSignInOKAreRead(t *testing.T) {
	account := &sieveAccount{
		active:      defaultScriptName,
		signInLines: []string{`"IMPLEMENTATION" "fake"`, `"SIEVE" "fileinto include"`, `"VERSION" "1.0"`},
	}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if got := readFilters(t, client, url); got != invoiceRule {
		t.Errorf("the filters read %q, want %q", got, invoiceRule)
	}
}
