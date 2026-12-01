package managesieve

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"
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

// An account can hold more scripts than go-managesieve lists unless told
// otherwise, 1024. Its filters are read and saved all the same.
func TestTheFiltersOfAnAccountWithManyScripts(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName}
	for i := range 1500 {
		account.store(fmt.Sprintf("kept-%d", i), "keep;\n")
	}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if got := readFilters(t, client, url); got != invoiceRule {
		t.Errorf("the filters read %q, want %q", got, invoiceRule)
	}
	saveFilters(t, client, url, receiptRule)
	if scripts, active := account.held(); active != defaultScriptName || scripts[active] != receiptRule {
		t.Errorf("%q is active, holding %q; want %s, holding the rules saved", active, scripts[active], defaultScriptName)
	}
}

// A server can greet with more capability lines than go-managesieve reads
// unless told otherwise, 63. Its filters are read all the same.
func TestTheFiltersOnAServerWithManyCapabilities(t *testing.T) {
	account := &sieveAccount{active: defaultScriptName}
	for i := range 100 {
		account.capabilities = append(account.capabilities, fmt.Sprintf("\"X-EXTENSION-%d\" \"on\"", i))
	}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if got := readFilters(t, client, url); got != invoiceRule {
		t.Errorf("the filters read %q, want %q", got, invoiceRule)
	}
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

// A script listing is read only up to a size that a request can hold, though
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
	value := strings.Repeat("x", 8<<10)
	for i := range 1000 { // 8 MiB
		account.capabilities = append(account.capabilities, fmt.Sprintf("\"X-EXTENSION-%d\" %q", i, value))
	}
	account.store(defaultScriptName, invoiceRule)
	client, url := signedIn(t, account.listen(t))

	if status := filtersStatus(t, client, url); status != http.StatusInternalServerError {
		t.Errorf("reading the filters after an 8 MiB greeting answered %d, want %d", status, http.StatusInternalServerError)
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
