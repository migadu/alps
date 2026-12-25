package alpsbase

import (
	"context"
	"net/http"
	"net/url"
	"reflect"
	"sync/atomic"
	"testing"

	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
)

// unreadDraft is an IMAP server that stores a draft and then does not say
// what it holds: the first read of a structure after an armed APPEND is
// refused, or is answered without the structure.
type unreadDraft struct {
	refuse   bool
	armed    atomic.Bool
	appended atomic.Bool
	unread   atomic.Int32
}

type unreadDraftSession struct {
	imapserver.Session
	server *unreadDraft
}

func (s unreadDraftSession) Append(ctx context.Context, mailbox string, r imap.LiteralReader, options *imap.AppendOptions) (*imap.AppendData, error) {
	data, err := s.Session.Append(ctx, mailbox, r, options)
	if err == nil && s.server.armed.Swap(false) {
		s.server.appended.Store(true)
	}
	return data, err
}

func (s unreadDraftSession) Fetch(ctx context.Context, w *imapserver.FetchWriter, numSet imap.NumSet, options *imap.FetchOptions) error {
	if options.BodyStructure != nil && s.server.appended.Swap(false) {
		s.server.unread.Add(1)
		if s.server.refuse {
			return &imap.Error{Type: imap.StatusResponseTypeNo, Code: imap.ResponseCodeInUse, Text: "try again later"}
		}
		without := *options
		without.BodyStructure = nil
		options = &without
	}
	return s.Session.Fetch(ctx, w, numSet, options)
}

func newUnreadDraftServer(t *testing.T, refuse bool, messages ...string) (*testServer, *unreadDraft) {
	t.Helper()
	server := &unreadDraft{refuse: refuse}
	s := newIMAPTestServerWith(t, imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapUIDPlus: {}},
		func(session imapserver.Session) imapserver.Session { return unreadDraftSession{session, server} }, messages...)
	s.login()
	s.expect(s.do("POST", "/mailboxes", url.Values{"name": {"Drafts"}}), http.StatusOK)
	return s, server
}

// saveUnread saves a draft the server stores and does not read back.
func (s *testServer) saveUnread(server *unreadDraft, form url.Values) savedDraft {
	s.t.Helper()
	before := server.unread.Load()
	server.armed.Store(true)
	saved := s.saveDraft(form)
	if server.unread.Load() != before+1 {
		s.t.Fatal("the save read its draft back")
	}
	return saved
}

// The parts of a new draft are numbered afresh, and the composer names its
// files by those numbers from then on. When the stored draft could not be read
// back, the answer named no parts, the draft it replaced was deleted all the
// same, and the composer went on naming the parts of that one: the next save
// or send took another file for the one it named, and lost that one.
func TestHTTP_ADraftNotReadBackStillSaysWhereEachPartIs(t *testing.T) {
	for name, refuse := range map[string]bool{"the read is refused": true, "the read has no structure": false} {
		t.Run(name, func(t *testing.T) {
			s, server := newUnreadDraftServer(t, refuse)
			notes := s.upload("notes.txt", "remember the milk")
			first := s.saveDraft(draftWith(notes))

			// A second file goes before the one the draft holds, which moves.
			ledger := s.upload("ledger.txt", "one two three")
			form := draftWith(ledger)
			form.Set("prev_attachments", byName(t, first.Attachments)["notes.txt"].PartPath)
			form.Set("draft_uid", first.UID)
			form.Set("draft_mailbox", first.Mailbox)
			second := s.saveUnread(server, form)

			parts := byName(t, second.Attachments)
			if src := parts["ledger.txt"].Source; src == nil || src.UUID != ledger {
				t.Errorf("ledger.txt comes from %+v, want upload %s", src, ledger)
			}
			if src := parts["notes.txt"].Source; src == nil || src.PartPath != "2" {
				t.Errorf("notes.txt comes from %+v, want part 2", src)
			}

			// The next save names both by their parts, as the composer does,
			// and the draft still holds each of them once.
			form = draftWith("")
			form.Set("prev_attachments", parts["notes.txt"].PartPath+","+parts["ledger.txt"].PartPath)
			form.Set("draft_uid", second.UID)
			form.Set("draft_mailbox", second.Mailbox)
			third := s.saveDraft(form)
			if len(third.Attachments) != 2 {
				t.Fatalf("the draft holds %+v, want both files", third.Attachments)
			}
			for file, want := range map[string]string{"notes.txt": "remember the milk", "ledger.txt": "one two three"} {
				if got := s.partBody(third.Mailbox, third.UID, byName(t, third.Attachments)[file].PartPath); got != want {
					t.Errorf("%s holds %q, want %q", file, got, want)
				}
			}
		})
	}
}

// The draft holds the uploads, and the answer says as which parts, so the
// session lets them go, as after any other save.
func TestHTTP_ADraftNotReadBackLetsItsUploadsGo(t *testing.T) {
	s, server := newUnreadDraftServer(t, true)
	notes := s.upload("notes.txt", "remember the milk")
	s.saveUnread(server, draftWith(notes))
	s.expect(s.do("POST", "/messages", draftWith(notes)), http.StatusConflict)
}

// The answer is the one a read of the draft gives: the files, the images its
// quote shows, and the structure the quote's images are shown by.
func TestHTTP_ADraftNotReadBackIsAnsweredAsOneThatIs(t *testing.T) {
	s, server := newUnreadDraftServer(t, true, figuresMessage)
	uid := s.mailbox("INBOX").Messages[0].UID

	type answer struct {
		Attachments []map[string]any `json:"attachments"`
		Structure   map[string]any   `json:"draft_structure"`
	}
	save := func() (a answer) {
		form := forwardForm(uid)
		form.Set("save_as_draft", "1")
		r := s.do("POST", "/messages", form)
		s.expect(r, http.StatusOK)
		r.json(t, &a)
		return a
	}
	read := save()
	if len(read.Attachments) != 2 || read.Structure == nil {
		t.Fatalf("a draft read back is answered with %+v", read)
	}
	server.armed.Store(true)
	unread := save()
	if server.unread.Load() != 1 {
		t.Fatal("the save read its draft back")
	}
	if !reflect.DeepEqual(unread.Attachments, read.Attachments) {
		t.Errorf("attachments = %+v, want %+v", unread.Attachments, read.Attachments)
	}
	if !reflect.DeepEqual(comparableStructure(unread.Structure), comparableStructure(read.Structure)) {
		t.Errorf("draft_structure = %+v, want %+v", unread.Structure, read.Structure)
	}
}

// comparableStructure is a structure without what differs between two that say the
// same: the multipart boundaries, drawn at random each time a message is
// written, and whether a disposition without parameters has none or an empty
// list of them.
func comparableStructure(node map[string]any) map[string]any {
	if extended, ok := node["Extended"].(map[string]any); ok {
		if params, ok := extended["Params"].(map[string]any); ok {
			delete(params, "boundary")
		}
		if disposition, ok := extended["Disposition"].(map[string]any); ok {
			if params, _ := disposition["Params"].(map[string]any); len(params) == 0 {
				delete(disposition, "Params")
			}
		}
	}
	children, _ := node["Children"].([]any)
	for _, child := range children {
		if child, ok := child.(map[string]any); ok {
			comparableStructure(child)
		}
	}
	return node
}
