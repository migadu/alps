package alpsbase

import (
	"encoding/json"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"testing"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// Every listing carried the whole folder list, and nearly always it was the
// list the browser already held. A listing carries a version of the list now,
// and leaves the list out when the browser sends back the version it holds and
// the list is still that one.
func TestHTTP_ListingLeavesOutTheFolderListTheBrowserHolds(t *testing.T) {
	s := newTestServer(t)
	s.login()
	type answer struct {
		Mailboxes        []struct{ Mailbox string }
		MailboxesVersion string
		Messages         []json.RawMessage
	}
	get := func(path string) (answer, map[string]json.RawMessage) {
		t.Helper()
		r := s.do("GET", path, nil)
		s.expect(r, http.StatusOK)
		var a answer
		r.json(t, &a)
		var fields map[string]json.RawMessage
		r.json(t, &fields)
		return a, fields
	}

	first, _ := get("/mailboxes/INBOX?page=0")
	if first.MailboxesVersion == "" || len(first.Mailboxes) == 0 {
		t.Fatalf("the first listing carries %d folders at version %q", len(first.Mailboxes), first.MailboxesVersion)
	}
	held := "&mailboxes=" + url.QueryEscape(first.MailboxesVersion)

	again, fields := get("/mailboxes/INBOX?page=0" + held)
	if _, ok := fields["Mailboxes"]; ok {
		t.Error("a listing sent the folder list the browser holds")
	}
	if again.MailboxesVersion != first.MailboxesVersion {
		t.Errorf("the version went from %q to %q with the list unchanged", first.MailboxesVersion, again.MailboxesVersion)
	}
	if len(again.Messages) != len(first.Messages) {
		t.Errorf("%d messages, then %d", len(first.Messages), len(again.Messages))
	}

	// The folder list alone carries the same version for the same list.
	list, _ := get("/mailboxes")
	if list.MailboxesVersion != first.MailboxesVersion {
		t.Errorf("the folder list alone is at %q, the listing at %q", list.MailboxesVersion, first.MailboxesVersion)
	}

	// A list that changed since is sent, at its new version.
	s.expect(s.do("POST", "/mailboxes", url.Values{"name": {"Receipts"}}), http.StatusOK)
	changed, _ := get("/mailboxes/INBOX?page=0" + held)
	var names []string
	for _, m := range changed.Mailboxes {
		names = append(names, m.Mailbox)
	}
	if !contains(names, "Receipts") {
		t.Fatalf("after a new folder the listing sent the folders %v", names)
	}
	if changed.MailboxesVersion == first.MailboxesVersion || changed.MailboxesVersion == "" {
		t.Errorf("a changed list kept the version %q", changed.MailboxesVersion)
	}

	// And so is the list for a version the server never sent.
	other, _ := get("/mailboxes/INBOX?page=0&mailboxes=no-such-version")
	if len(other.Mailboxes) == 0 {
		t.Error("a listing left out the folder list for a version it does not know")
	}
}

// The active marker belongs to the request, not to the held folder data.
// Going to another folder must reuse the same unchanged folder list.
func TestHTTP_FolderListVersionIgnoresTheFolderBeingOpened(t *testing.T) {
	s := newTestServer(t)
	s.login()
	get := func(path string) map[string]json.RawMessage {
		t.Helper()
		r := s.do("GET", path, nil)
		s.expect(r, http.StatusOK)
		var fields map[string]json.RawMessage
		r.json(t, &fields)
		return fields
	}
	first := get("/mailboxes/INBOX?page=0")
	var version string
	if err := json.Unmarshal(first["MailboxesVersion"], &version); err != nil || version == "" {
		t.Fatalf("initial folder version: %q (%v)", version, err)
	}
	for _, path := range []string{"/mailboxes", "/mailboxes/Archive?page=0&mailboxes=" + url.QueryEscape(version)} {
		fields := get(path)
		var got string
		if err := json.Unmarshal(fields["MailboxesVersion"], &got); err != nil || got != version {
			t.Errorf("%s version %q (%v), want unchanged %q", path, got, err, version)
		}
		if strings.Contains(path, "Archive") {
			if _, sent := fields["Mailboxes"]; sent {
				t.Error("navigation resent an unchanged folder list")
			}
		}
	}
}

// partialFolderList is a mail store whose list of every folder is short of
// the folders under the prefixes unlisted, as an IMAP server's is when it
// refuses to list a namespace of other people's folders.
type partialFolderList struct {
	provider.MailProvider
	unlisted []string
}

func (p partialFolderList) ListMailboxesPartial() ([]provider.Mailbox, []string, error) {
	mailboxes, err := p.ListMailboxes()
	return mailboxes, p.unlisted, err
}

// A folder list short of folders the mail server would not list names the
// prefixes of the namespaces it is short of, alone and with a listing alike,
// so that the page keeps what it keeps of those namespaces' folders (their
// places in the folder order) rather than take them for deleted, and drops it
// for the user's own folders that are gone. The version names the list apart
// from the same list whole, and from one short of other namespaces, so that
// the list the browser holds names what the server's does.
func TestHTTP_FolderListNamesTheNamespacesItIsShortOf(t *testing.T) {
	type answer struct {
		Mailboxes         []struct{ Mailbox string }
		MailboxesVersion  string
		MailboxesUnlisted []string
	}
	get := func(s *testServer, path string) (answer, map[string]json.RawMessage) {
		t.Helper()
		r := s.do("GET", path, nil)
		s.expect(r, http.StatusOK)
		var a answer
		r.json(t, &a)
		var fields map[string]json.RawMessage
		r.json(t, &fields)
		return a, fields
	}
	shortOf := func(unlisted ...string) *testServer {
		s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
			return partialFolderList{p, unlisted}
		})
		s.login()
		return s
	}

	whole := newTestServer(t)
	whole.login()
	for _, path := range []string{"/mailboxes", "/mailboxes/INBOX?page=0"} {
		if _, fields := get(whole, path); fields["MailboxesUnlisted"] != nil {
			t.Errorf("%s of a whole folder list says MailboxesUnlisted %s", path, fields["MailboxesUnlisted"])
		}
	}
	wholeList, _ := get(whole, "/mailboxes")
	otherList, _ := get(shortOf("Other Users/"), "/mailboxes")

	s := shortOf("Shared/", "Public/")
	for _, path := range []string{"/mailboxes", "/mailboxes/INBOX?page=0"} {
		got, _ := get(s, path)
		if len(got.Mailboxes) == 0 {
			t.Fatalf("%s sent no folders", path)
		}
		if want := []string{"Shared/", "Public/"}; !slices.Equal(got.MailboxesUnlisted, want) {
			t.Errorf("%s of a folder list short of %q says MailboxesUnlisted %q", path, want, got.MailboxesUnlisted)
		}
		if got.MailboxesVersion == wholeList.MailboxesVersion {
			t.Errorf("%s of a partial folder list has the version %q of the same list whole", path, got.MailboxesVersion)
		}
		if got.MailboxesVersion == otherList.MailboxesVersion {
			t.Errorf("%s of a folder list short of Shared/ has the version %q of the same list short of Other Users/", path, got.MailboxesVersion)
		}
	}

	// A listing that leaves out the list the browser holds leaves out the
	// prefixes on it too: the browser holds those as well.
	held, _ := get(s, "/mailboxes")
	_, fields := get(s, "/mailboxes/INBOX?page=0&mailboxes="+url.QueryEscape(held.MailboxesVersion))
	if fields["Mailboxes"] != nil || fields["MailboxesUnlisted"] != nil {
		t.Errorf("a listing for the list held sent Mailboxes %v, MailboxesUnlisted %s", fields["Mailboxes"] != nil, fields["MailboxesUnlisted"])
	}
}
