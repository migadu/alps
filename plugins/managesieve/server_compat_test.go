package managesieve

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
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
