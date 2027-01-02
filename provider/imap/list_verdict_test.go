package imap

import (
	"bytes"
	"context"
	"errors"
	"net"
	"regexp"
	"sync"
	"testing"

	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
	"github.com/migadu/go-imap/imapserver"
	"github.com/migadu/go-imap/imapserver/imapmemserver"
)

// memServer describes an in-memory IMAP account for one test and records the
// raw traffic to it.
type memServer struct {
	caps    imap.CapSet       // IMAP4rev1 alone when nil
	threads []imap.ThreadData // the answer to THREAD
	// threadErr, when set, is what THREAD is REFUSED with instead — a server
	// that advertises the extension and still says no to one command.
	threadErr error
	// sortErr and searchErr, when set, are what SORT and SEARCH are refused
	// with, as a server that rate-limits searching refuses them.
	sortErr   error
	searchErr error
	// refuseSubscribe makes SUBSCRIBE answer NO, as a server that keeps no
	// subscriptions of its own may.
	refuseSubscribe bool
	// previewsNotToHand makes the server answer PREVIEW (LAZY) with no
	// preview, as a server does for a message whose body it would have to
	// fetch; PREVIEW without LAZY is still answered.
	previewsNotToHand bool
	// wrap, when set, is given each session, to answer in its place.
	wrap    func(imapserver.Session) imapserver.Session
	traffic lockedBuffer
	// addr is where the account is served, for a test that logs in to it a
	// second time, as another mail program would.
	addr string
}

type lockedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *lockedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *lockedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

// threadedSession answers THREAD with the test's threads; the in-memory
// server's own answer is a fixed placeholder.
type threadedSession struct {
	imapserver.Session
	threads           []imap.ThreadData
	threadErr         error
	sortErr           error
	searchErr         error
	refuseSubscribe   bool
	previewsNotToHand bool
}

// Fetch passes FETCH through. With previewsNotToHand, a PREVIEW (LAZY) is
// answered without the item, which a client reads as it reads NIL.
func (s *threadedSession) Fetch(ctx context.Context, w *imapserver.FetchWriter, numSet imap.NumSet, options *imap.FetchOptions) error {
	if s.previewsNotToHand && options.Preview != nil && options.Preview.Lazy {
		withoutPreview := *options
		withoutPreview.Preview = nil
		options = &withoutPreview
	}
	return s.Session.Fetch(ctx, w, numSet, options)
}

// Subscribe passes SUBSCRIBE through, or refuses it when the test says so.
func (s *threadedSession) Subscribe(ctx context.Context, mailbox string) error {
	if s.refuseSubscribe {
		return &imap.Error{Type: imap.StatusResponseTypeNo, Text: "subscriptions are not kept here"}
	}
	return s.Session.Subscribe(ctx, mailbox)
}

func (s *threadedSession) Thread(ctx context.Context, numKind imapserver.NumKind, algorithm imap.ThreadAlgorithm, charset string, criteria *imap.SearchCriteria) ([]imap.ThreadData, error) {
	if s.threadErr != nil {
		return nil, s.threadErr
	}
	return s.threads, nil
}

// Search passes SEARCH through, or refuses it when the test says so.
func (s *threadedSession) Search(ctx context.Context, kind imapserver.NumKind, criteria *imap.SearchCriteria, options *imap.SearchOptions) (*imap.SearchData, error) {
	if s.searchErr != nil {
		return nil, s.searchErr
	}
	return s.Session.Search(ctx, kind, criteria, options)
}

// Sort passes SORT through to the in-memory server's session, which embedding
// the Session interface alone would hide, or refuses it when the test says so.
func (s *threadedSession) Sort(ctx context.Context, kind imapserver.NumKind, sortCriteria []imap.SortCriterion, charset string, searchCriteria *imap.SearchCriteria, options *imap.SortOptions) (*imap.SortData, error) {
	if s.sortErr != nil {
		return nil, s.sortErr
	}
	sorter, ok := s.Session.(interface {
		Sort(context.Context, imapserver.NumKind, []imap.SortCriterion, string, *imap.SearchCriteria, *imap.SortOptions) (*imap.SortData, error)
	})
	if !ok {
		return nil, errors.New("the in-memory session cannot sort")
	}
	return sorter.Sort(ctx, kind, sortCriteria, charset, searchCriteria, options)
}

// GetMetadata and SetMetadata pass METADATA through as well; a server offers
// it only when these tests list imap.CapMetadata.
func (s *threadedSession) GetMetadata(ctx context.Context, mailbox string, entries []string, options *imap.GetMetadataOptions) (*imap.GetMetadataData, error) {
	return s.Session.(imapserver.SessionMetadata).GetMetadata(ctx, mailbox, entries, options)
}

func (s *threadedSession) SetMetadata(ctx context.Context, mailbox string, entries map[string]*[]byte) error {
	return s.Session.(imapserver.SessionMetadata).SetMetadata(ctx, mailbox, entries)
}

// MultiSearch passes a multi-mailbox ESEARCH through as well; a server offers
// it only when these tests list imap.CapMultiSearch.
func (s *threadedSession) MultiSearch(ctx context.Context, source *imap.SearchSource, criteria *imap.SearchCriteria, options *imap.SearchOptions) ([]*imap.SearchData, error) {
	return s.Session.(imapserver.SessionMultiSearch).MultiSearch(ctx, source, criteria, options)
}

// Move passes MOVE through too; a server offers it only when these tests list
// imap.CapMove.
func (s *threadedSession) Move(ctx context.Context, w *imapserver.MoveWriter, numSet imap.NumSet, dest string) error {
	return s.Session.(imapserver.SessionMove).Move(ctx, w, numSet, dest)
}

// memIMAP serves the account with messages in INBOX and returns a provider
// logged in to it.
func memIMAP(t *testing.T, s *memServer, messages ...string) *IMAPProvider {
	t.Helper()
	user := imapmemserver.NewUser("ada", "pass")
	if err := user.Create(context.Background(), "INBOX", nil); err != nil {
		t.Fatal(err)
	}
	mem := imapmemserver.New()
	mem.AddUser(user)
	caps := s.caps
	if caps == nil {
		caps = imap.CapSet{imap.CapIMAP4rev1: {}}
	}
	srv := imapserver.New(&imapserver.Options{
		NewSession: func(*imapserver.Conn) (imapserver.Session, *imapserver.GreetingData, error) {
			inner := mem.NewSession()
			if s.wrap != nil {
				inner = s.wrap(inner)
			}
			return &threadedSession{Session: inner, threads: s.threads, threadErr: s.threadErr, sortErr: s.sortErr, searchErr: s.searchErr, refuseSubscribe: s.refuseSubscribe, previewsNotToHand: s.previewsNotToHand}, nil, nil
		},
		Caps:         caps,
		InsecureAuth: true,
		DebugWriter:  &s.traffic,
	})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go srv.Serve(ln)
	t.Cleanup(func() { srv.Close() })
	s.addr = ln.Addr().String()

	client, err := imapclient.DialInsecure(s.addr, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { client.Close() })
	if err := client.Login("ada", "pass").Wait(); err != nil {
		t.Fatal(err)
	}
	for _, m := range messages {
		cmd := client.Append("INBOX", int64(len(m)), nil)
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
	return NewIMAPProvider(client, false)
}

func brandMessage(subject, results string) string {
	return results + "From: Brand <news@brand.test>\r\nSubject: " + subject + "\r\n\r\nHello\r\n"
}

const (
	passedResults = "Authentication-Results: mx.test; dmarc=pass header.from=brand.test\r\n"
	forgedResults = "Authentication-Results: mx.test; dmarc=fail header.from=brand.test\r\nAuthentication-Results: brand.test; dmarc=pass header.from=brand.test\r\n"
)

// headerReads matches a server response carrying a message's
// Authentication-Results fields.
var headerReads = regexp.MustCompile(`(?i)\* \d+ FETCH \([^\r\n]*BODY\[HEADER\.FIELDS`)

// Listings read no Authentication-Results. A server reads that header from
// each stored message rather than its index, and for older mail it answered
// one message at a time, seconds per page, while holding the session's
// connection. The frontend asks for verdicts after the list shows.
func TestListingsReadNoAuthenticationResults(t *testing.T) {
	messages := []string{
		brandMessage("launch", passedResults),
		brandMessage("Re: launch", passedResults),
		brandMessage("Re: launch, again", passedResults),
		brandMessage("forged", forgedResults),
	}
	servers := []struct {
		name       string
		server     *memServer
		rows, subs int
	}{
		{"flat", &memServer{}, 4, 0},
		{"threaded", &memServer{
			caps:    imap.CapSet{imap.CapIMAP4rev1: {}, imap.Cap("THREAD=REFERENCES"): {}},
			threads: []imap.ThreadData{{Chain: []uint32{1, 2, 3}}, {Chain: []uint32{4}}},
		}, 2, 2},
	}
	for _, srv := range servers {
		t.Run(srv.name, func(t *testing.T) {
			p := memIMAP(t, srv.server, messages...)
			listings := []struct {
				how  string
				list func() ([]provider.Message, provider.PageInfo, error)
			}{
				{"listed", func() ([]provider.Message, provider.PageInfo, error) { return p.ListMessages("INBOX", "", 0, 50) }},
				{"searched", func() ([]provider.Message, provider.PageInfo, error) { return p.SearchMessages("INBOX", "", "", 0, 50) }},
			}
			for _, l := range listings {
				before := len(srv.server.traffic.String())
				rows, _, err := l.list()
				if err != nil {
					t.Fatalf("%s: %v", l.how, err)
				}
				subs := 0
				for _, r := range rows {
					subs += len(r.SubMessages)
				}
				if len(rows) != srv.rows || subs != srv.subs {
					t.Errorf("%s: %d rows and %d earlier thread messages, want %d and %d", l.how, len(rows), subs, srv.rows, srv.subs)
				}
				if reads := len(headerReads.FindAllString(srv.server.traffic.String()[before:], -1)); reads != 0 {
					t.Errorf("%s: %d Authentication-Results reads, want none", l.how, reads)
				}
			}
		})
	}
}
