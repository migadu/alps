// A search of all folders covers every subscribed folder, whether or not the
// server can search them in one command. With MULTISEARCH one ESEARCH finds
// the matches; without it each folder is selected and searched in turn, and
// the two give the same answer.
package imap

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
	"github.com/migadu/go-imap/imapserver"
)

// logIn logs in to the account a second time, as another mail program would.
func logIn(t *testing.T, s *memServer) *imapclient.Client {
	t.Helper()
	client, err := imapclient.DialInsecure(s.addr, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { client.Close() })
	if err := client.Login("ada", "pass").Wait(); err != nil {
		t.Fatal(err)
	}
	return client
}

// subscribe subscribes the account to mailbox.
func subscribe(t *testing.T, s *memServer, mailbox string) {
	t.Helper()
	if err := logIn(t, s).Subscribe(mailbox).Wait(); err != nil {
		t.Fatal(err)
	}
}

// addFolder creates the folder name with messages in it, subscribed to or not.
func addFolder(t *testing.T, s *memServer, name string, subscribed bool, messages ...string) {
	t.Helper()
	client := logIn(t, s)
	if err := client.Create(name, nil).Wait(); err != nil {
		t.Fatal(err)
	}
	for _, m := range messages {
		cmd := client.Append(name, int64(len(m)), nil)
		if _, err := cmd.Write([]byte(m)); err != nil {
			t.Fatal(err)
		}
		if err := cmd.Close(); err != nil {
			t.Fatal(err)
		}
		if _, err := cmd.Wait(); err != nil {
			t.Fatal(err)
		}
	}
	if subscribed {
		if err := client.Subscribe(name).Wait(); err != nil {
			t.Fatal(err)
		}
	}
}

// invoiceAccount serves an account with an invoice in INBOX and in Archive,
// which also holds a message that is no invoice, and a newer invoice in the
// unsubscribed Hidden.
func invoiceAccount(t *testing.T, s *memServer) *IMAPProvider {
	t.Helper()
	p := memIMAP(t, s, datedMessage("inbox invoice", "Wed, 03 Sep 2026 08:00:00 +0000"))
	subscribe(t, s, "INBOX")
	addFolder(t, s, "Archive", true,
		datedMessage("archived invoice", "Fri, 05 Sep 2026 08:00:00 +0000"),
		datedMessage("other", "Thu, 04 Sep 2026 08:00:00 +0000"))
	addFolder(t, s, "Hidden", false,
		datedMessage("hidden invoice", "Sat, 06 Sep 2026 08:00:00 +0000"))
	return p
}

// foundIn is where each message found is: its folder and its UID.
func foundIn(msgs []provider.Message) []string {
	out := make([]string, 0, len(msgs))
	for _, m := range msgs {
		out = append(out, m.Mailbox+"/"+m.ID.String())
	}
	return out
}

func TestSearchAllWithoutMultiSearchSearchesEverySubscribedFolder(t *testing.T) {
	p := invoiceAccount(t, &memServer{})

	msgs, info, err := p.SearchMessages("*", "invoice", "desc", 0, 50)
	if err != nil {
		t.Fatal(err)
	}
	if len(msgs) != 2 {
		t.Fatalf("found %q, want the invoices in Archive and INBOX", subjects(msgs))
	}
	want := []struct{ mailbox, subject string }{
		{"Archive", "archived invoice"},
		{"INBOX", "inbox invoice"},
	}
	for i, w := range want {
		if msgs[i].Mailbox != w.mailbox || msgs[i].Envelope.Subject != w.subject {
			t.Errorf("row %d: %q in %q, want %q in %q", i, msgs[i].Envelope.Subject, msgs[i].Mailbox, w.subject, w.mailbox)
		}
	}
	if info.Total != 2 {
		t.Errorf("Total %d, want 2", info.Total)
	}
}

func TestSearchAllPagesWithoutMultiSearch(t *testing.T) {
	s := &memServer{}
	p := memIMAP(t, s, datedMessage("inbox invoice", "Wed, 03 Sep 2026 08:00:00 +0000"))
	subscribe(t, s, "INBOX")
	addFolder(t, s, "Archive", true,
		datedMessage("archived invoice", "Fri, 05 Sep 2026 08:00:00 +0000"),
		datedMessage("older archived invoice", "Mon, 01 Sep 2026 08:00:00 +0000"))

	seen := make(map[string]int)
	for page, want := range []int{2, 1} {
		msgs, info, err := p.SearchMessages("*", "invoice", "desc", page, 2)
		if err != nil {
			t.Fatalf("page %d: %v", page, err)
		}
		if len(msgs) != want {
			t.Errorf("page %d: %d rows, want %d", page, len(msgs), want)
		}
		if info.Total != 3 {
			t.Errorf("page %d: Total %d, want 3", page, info.Total)
		}
		for _, at := range foundIn(msgs) {
			if earlier, ok := seen[at]; ok {
				t.Errorf("%s is on page %d and on page %d", at, earlier, page)
			}
			seen[at] = page
		}
	}
}

func TestSearchAllIsTheSameWithAndWithoutMultiSearch(t *testing.T) {
	multi := invoiceAccount(t, &memServer{caps: imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapESearch: {}, imap.CapMultiSearch: {}}})
	single := invoiceAccount(t, &memServer{})
	if !multi.hasMultiSearch() || single.hasMultiSearch() {
		t.Fatal("the servers do not differ in MULTISEARCH")
	}

	for _, order := range []string{"desc", "asc"} {
		withMulti, _, err := multi.SearchMessages("*", "invoice", order, 0, 50)
		if err != nil {
			t.Fatalf("%s with MULTISEARCH: %v", order, err)
		}
		without, _, err := single.SearchMessages("*", "invoice", order, 0, 50)
		if err != nil {
			t.Fatalf("%s without MULTISEARCH: %v", order, err)
		}
		got, want := foundIn(without), foundIn(withMulti)
		if len(want) != 2 || len(got) != len(want) {
			t.Fatalf("%s: found %q without MULTISEARCH and %q with it", order, got, want)
		}
		for i := range want {
			if got[i] != want[i] {
				t.Errorf("%s: found %q without MULTISEARCH and %q with it", order, got, want)
				break
			}
		}
	}

	// The search leaves whichever folder it searched last selected, and the
	// folder read next is selected again for it.
	for name, p := range map[string]*IMAPProvider{"with MULTISEARCH": multi, "without": single} {
		msgs, _, err := p.ListMessages("INBOX", "", 0, 50)
		if err != nil {
			t.Fatalf("INBOX after a search %s: %v", name, err)
		}
		if len(msgs) != 1 {
			t.Errorf("INBOX after a search %s: %d rows, want 1", name, len(msgs))
		}
	}
}

func TestSearchAllWithoutMultiSearchFailsWhenASearchIsRefused(t *testing.T) {
	p := invoiceAccount(t, &memServer{searchErr: &imap.Error{
		Type: imap.StatusResponseTypeNo,
		Code: imap.ResponseCodeLimit,
		Text: "search rate limit exceeded: 10 searches in 1m0s, please wait 42s before trying again",
	}})

	msgs, _, err := p.SearchMessages("*", "invoice", "desc", 0, 50)
	var limited *provider.LimitError
	if !errors.As(err, &limited) {
		t.Fatalf("error %v, want a provider.LimitError", err)
	}
	if len(msgs) != 0 {
		t.Errorf("a refused search answered %q", subjects(msgs))
	}
}

// goneSession answers a SELECT of Gone with NO, as a server does for a folder
// another mail program deleted after the folder list was read.
type goneSession struct {
	imapserver.Session
}

func (s goneSession) Select(ctx context.Context, mailbox string, options *imap.SelectOptions) (*imap.SelectData, error) {
	if mailbox == "Gone" {
		return nil, &imap.Error{Type: imap.StatusResponseTypeNo, Text: "no such mailbox"}
	}
	return s.Session.Select(ctx, mailbox, options)
}

func TestSearchAllWithoutMultiSearchSkipsAFolderThatIsGone(t *testing.T) {
	s := &memServer{wrap: func(inner imapserver.Session) imapserver.Session { return goneSession{inner} }}
	p := memIMAP(t, s, datedMessage("inbox invoice", "Wed, 03 Sep 2026 08:00:00 +0000"))
	subscribe(t, s, "INBOX")
	addFolder(t, s, "Gone", true, datedMessage("gone invoice", "Thu, 04 Sep 2026 08:00:00 +0000"))
	addFolder(t, s, "Archive", true, datedMessage("archived invoice", "Fri, 05 Sep 2026 08:00:00 +0000"))

	msgs, info, err := p.SearchMessages("*", "invoice", "desc", 0, 50)
	if err != nil {
		t.Fatal(err)
	}
	got := foundIn(msgs)
	if len(got) != 2 || got[0] != "Archive/1" || got[1] != "INBOX/1" {
		t.Errorf("found %q, want Archive/1 and INBOX/1", got)
	}
	if info.Total != 2 {
		t.Errorf("Total %d, want 2", info.Total)
	}
}

// droppingSession ends the connection when Drop is selected, as a server
// going away does in the middle of a search.
type droppingSession struct {
	imapserver.Session
}

func (s droppingSession) Select(ctx context.Context, mailbox string, options *imap.SelectOptions) (*imap.SelectData, error) {
	if mailbox == "Drop" {
		return nil, &imap.Error{Type: imap.StatusResponseTypeBye, Text: "shutting down"}
	}
	return s.Session.Select(ctx, mailbox, options)
}

// A search cut short by the connection's end is not answered with the
// folders searched before it: the rest were never searched.
func TestSearchAllWithoutMultiSearchFailsWhenTheConnectionDrops(t *testing.T) {
	s := &memServer{wrap: func(inner imapserver.Session) imapserver.Session { return droppingSession{inner} }}
	p := memIMAP(t, s, datedMessage("inbox invoice", "Wed, 03 Sep 2026 08:00:00 +0000"))
	subscribe(t, s, "INBOX")
	addFolder(t, s, "Archive", true, datedMessage("archived invoice", "Fri, 05 Sep 2026 08:00:00 +0000"))
	addFolder(t, s, "Drop", true, datedMessage("dropped invoice", "Thu, 04 Sep 2026 08:00:00 +0000"))
	addFolder(t, s, "Later", true, datedMessage("later invoice", "Sat, 06 Sep 2026 08:00:00 +0000"))

	msgs, _, err := p.SearchMessages("*", "invoice", "desc", 0, 50)
	if err == nil {
		t.Fatalf("a search cut short by the connection's end answered %q", foundIn(msgs))
	}
	if len(msgs) != 0 {
		t.Errorf("a failed search answered %q", foundIn(msgs))
	}
}

// Each folder searched costs the server a SELECT and a SEARCH. A folder the
// list shows as empty has nothing to find and is not selected; one whose count
// the list does not give is searched like any other.
func TestSearchAllWithoutMultiSearchSkipsAFolderListedAsEmpty(t *testing.T) {
	servers := []struct {
		name     string
		caps     imap.CapSet
		selected bool
	}{
		{"counted by the list", imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapListExtended: {}, imap.CapListStatus: {}}, false},
		{"not counted by the list", imap.CapSet{imap.CapIMAP4rev1: {}}, true},
	}
	for _, srv := range servers {
		t.Run(srv.name, func(t *testing.T) {
			s := &memServer{caps: srv.caps}
			p := memIMAP(t, s)
			addFolder(t, s, "Empty", true)
			addFolder(t, s, "Archive", true, datedMessage("archived invoice", "Fri, 05 Sep 2026 08:00:00 +0000"))

			before := len(s.traffic.String())
			msgs, _, err := p.SearchMessages("*", "invoice", "desc", 0, 50)
			if err != nil {
				t.Fatal(err)
			}
			if got := foundIn(msgs); len(got) != 1 || got[0] != "Archive/1" {
				t.Errorf("found %q, want Archive/1", got)
			}
			if selected := strings.Contains(s.traffic.String()[before:], `SELECT "Empty"`); selected != srv.selected {
				t.Errorf("Empty selected: %v, want %v", selected, srv.selected)
			}
		})
	}
}

func TestSearchAllWithoutAQueryListsEverySubscribedFolder(t *testing.T) {
	p := invoiceAccount(t, &memServer{})

	msgs, info, err := p.SearchMessages("*", "", "desc", 0, 50)
	if err != nil {
		t.Fatal(err)
	}
	got := foundIn(msgs)
	want := []string{"Archive/1", "Archive/2", "INBOX/1"}
	if len(got) != len(want) {
		t.Fatalf("listed %q, want %q", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("listed %q, want %q", got, want)
			break
		}
	}
	if info.Total != 3 {
		t.Errorf("Total %d, want 3", info.Total)
	}
}

func TestEveryIMAPAccountCanSearchAllFolders(t *testing.T) {
	p := memIMAP(t, &memServer{})

	if !p.CanSearchAllFolders() {
		t.Error("an account on a server without MULTISEARCH cannot search all its folders")
	}
}

// shortFetchSession refuses a FETCH that names more than 1000 messages, as a
// server refuses a command line longer than it accepts.
type shortFetchSession struct {
	imapserver.Session
}

func (s shortFetchSession) Fetch(ctx context.Context, w *imapserver.FetchWriter, numSet imap.NumSet, options *imap.FetchOptions) error {
	if uids, ok := numSet.(imap.UIDSet); ok {
		n := 0
		for _, r := range uids {
			n += int(r.Stop) - int(r.Start) + 1
		}
		if n > 1000 {
			return &imap.Error{Type: imap.StatusResponseTypeBad, Text: "Error in IMAP command UID FETCH: Too long argument"}
		}
	}
	return s.Session.Fetch(ctx, w, numSet, options)
}

func (s shortFetchSession) MultiSearch(ctx context.Context, source *imap.SearchSource, criteria *imap.SearchCriteria, options *imap.SearchOptions) ([]*imap.SearchData, error) {
	return s.Session.(imapserver.SessionMultiSearch).MultiSearch(ctx, source, criteria, options)
}

// A folder with more matches than one FETCH may name is read in parts, with
// MULTISEARCH and without it.
func TestSearchAllReadsAFolderWithManyMatchesInParts(t *testing.T) {
	messages := make([]string, 1001)
	for i := range messages {
		messages[i] = datedMessage(fmt.Sprintf("invoice %d", i), "Wed, 03 Sep 2026 08:00:00 +0000")
	}
	for name, caps := range map[string]imap.CapSet{
		"with MULTISEARCH": {imap.CapIMAP4rev1: {}, imap.CapESearch: {}, imap.CapMultiSearch: {}},
		"without":          {imap.CapIMAP4rev1: {}},
	} {
		s := &memServer{
			caps: caps,
			wrap: func(inner imapserver.Session) imapserver.Session { return shortFetchSession{inner} },
		}
		p := memIMAP(t, s, messages...)
		subscribe(t, s, "INBOX")
		msgs, info, err := p.SearchMessages("*", "invoice", "desc", 0, 50)
		if err != nil {
			t.Errorf("%s: %v", name, err)
			continue
		}
		if info.Total != 1001 || len(msgs) != 50 {
			t.Errorf("%s: %d rows of %d matches, want 50 of 1001", name, len(msgs), info.Total)
		}
	}
}

// selectCommand is a SELECT as the client sends it.
var selectCommand = regexp.MustCompile(`(?m)^\S+ SELECT `)

// A search of every folder is done a step at a time, and no step selects more
// than one folder but the last, which reads the rows of the page. Between two
// steps the connection can be used for something else, in another folder, and
// a step that failed can be done again.
func TestSearchAllReadsOneFolderAtAStep(t *testing.T) {
	for name, caps := range map[string]imap.CapSet{
		"with MULTISEARCH": {imap.CapIMAP4rev1: {}, imap.CapESearch: {}, imap.CapMultiSearch: {}},
		"with SORT":        {imap.CapIMAP4rev1: {}, imap.CapSort: {}},
		"with neither":     {imap.CapIMAP4rev1: {}},
	} {
		t.Run(name, func(t *testing.T) {
			s := &memServer{caps: caps}
			p := invoiceAccount(t, s)
			whole, info, err := p.SearchMessages("*", "invoice", "desc", 0, 50)
			if err != nil {
				t.Fatal(err)
			}

			search := &provider.AllFolderSearch{Query: "invoice", SortOrder: "desc", PageSize: 50}
			steps := 0
			for !search.Done {
				before := len(s.traffic.String())
				if err := p.SearchAllFoldersStep(search); err != nil {
					t.Fatal(err)
				}
				if selected := len(selectCommand.FindAllString(s.traffic.String()[before:], -1)); selected > 1 && !search.Done {
					t.Errorf("step %d selected %d folders", steps, selected)
				}
				steps++
				if err := p.ensureMailboxSelected("Hidden"); err != nil {
					t.Fatal(err)
				}
			}
			if steps != 4 {
				t.Errorf("%d steps, want one to find the folders, one for each of the two, and one for the rows", steps)
			}
			if got, want := foundIn(search.Messages), foundIn(whole); !slices.Equal(got, want) || search.Info != info {
				t.Errorf("a step at a time found %q of %d, all at once %q of %d", got, search.Info.Total, want, info.Total)
			}
		})
	}
}

// A connection that ends under a step leaves the search as it was: the step is
// done again on another, and nothing is counted twice or left out.
func TestSearchAllGoesOnWhereAConnectionEnded(t *testing.T) {
	s := &memServer{}
	p := invoiceAccount(t, s)
	search := &provider.AllFolderSearch{Query: "invoice", SortOrder: "desc", PageSize: 50}
	for step := range 4 {
		lost := memIMAP(t, s)
		lost.client.Close()
		if err := lost.SearchAllFoldersStep(search); err == nil {
			t.Fatalf("step %d succeeded without a connection", step)
		}
		if err := p.SearchAllFoldersStep(search); err != nil {
			t.Fatal(err)
		}
	}
	if got := foundIn(search.Messages); !search.Done || search.Info.Total != 2 || !slices.Equal(got, []string{"Archive/1", "INBOX/1"}) {
		t.Errorf("found %q of %d, want the invoices in Archive and INBOX", got, search.Info.Total)
	}
}
