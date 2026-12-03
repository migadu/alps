package alps

import (
	"context"
	"errors"
	"github.com/migadu/alps/provider/providertest"
	"io"
	"reflect"
	"runtime"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
)

// idlingServer opens the connections of a session under test, as a mail
// server that can wait for news of a mailbox (IDLE) would, or one that cannot.
type idlingServer struct {
	mu       sync.Mutex
	noIdle   bool
	dials    int
	conns    []*idlingConnection
	refuse   func(dial int) error
	password []string
	// unread fails the reading of a connection's capabilities, by its dial,
	// as CanIdle does when the server could not be asked.
	unread func(dial int) error
	// refusal is what IDLE is answered with instead, a tagged NO, while set.
	refusal error
	// hang, while set, keeps an IDLE from ending at DONE until it is closed:
	// a server that never answers DONE.
	hang chan struct{}
	// attempts are when each IDLE was asked for, refused or not.
	attempts []time.Time
	// notify has the server watch the subscribed folders when asked
	// (NOTIFY); notifyRefusal is what it answers instead, while set.
	notify        bool
	notifyRefusal error
	// panics is how many IDLEs, from the next, panic before they begin.
	panics int
}

func (srv *idlingServer) dial(username, password string) (provider.MailProvider, error) {
	srv.mu.Lock()
	defer srv.mu.Unlock()
	srv.dials++
	if srv.refuse != nil {
		if err := srv.refuse(srv.dials); err != nil {
			return nil, err
		}
	}
	srv.password = append(srv.password, password)
	c := &idlingConnection{server: srv, dial: srv.dials, drop: make(chan struct{})}
	srv.conns = append(srv.conns, c)
	return c, nil
}

func (srv *idlingServer) dialled() int {
	srv.mu.Lock()
	defer srv.mu.Unlock()
	return srv.dials
}

func (srv *idlingServer) open() int {
	srv.mu.Lock()
	defer srv.mu.Unlock()
	n := 0
	for _, c := range srv.conns {
		c.mu.Lock()
		if !c.closed {
			n++
		}
		c.mu.Unlock()
	}
	return n
}

// idling is the connection waiting in IDLE now, or nil.
func (srv *idlingServer) idling() *idlingConnection {
	srv.mu.Lock()
	defer srv.mu.Unlock()
	for _, c := range srv.conns {
		c.mu.Lock()
		on := c.inIdle
		c.mu.Unlock()
		if on {
			return c
		}
	}
	return nil
}

// idlingConnection is one connection of an idlingServer.
type idlingConnection struct {
	providertest.MockProvider
	server *idlingServer
	dial   int // which dial opened it, from 1

	mu     sync.Mutex
	news   func(mailbox string)
	idles  int  // IDLE commands begun on it
	inIdle bool // waiting in IDLE now
	worked bool // other work ran on it while it was in IDLE
	closed bool
	drop   chan struct{} // closed to drop the connection under an IDLE
	// notifies counts the watches of the folders begun on it; lost is
	// closed when the server stops watching them (see overflow).
	notifies int
	watching bool
	lost     chan struct{}
}

func (c *idlingConnection) WatchFolders() (bool, bool, error) {
	srv := c.server
	srv.mu.Lock()
	can, refusal := srv.notify, srv.notifyRefusal
	srv.mu.Unlock()
	if !can {
		return false, false, nil
	}
	if refusal != nil {
		return false, false, refusal
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.watching {
		return true, false, nil
	}
	c.watching = true
	c.notifies++
	c.lost = make(chan struct{})
	return true, true, nil
}

// overflow has the server stop watching the folders, as it does when there
// is more to tell than it will (NOTIFICATIONOVERFLOW): the IDLE ends.
func (c *idlingConnection) overflow() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.watching {
		c.watching = false
		close(c.lost)
	}
}

func (c *idlingConnection) watches() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.notifies
}

func (c *idlingConnection) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.closed = true
	return nil
}

func (c *idlingConnection) CanIdle() (bool, error) {
	srv := c.server
	srv.mu.Lock()
	defer srv.mu.Unlock()
	if srv.unread != nil {
		if err := srv.unread(c.dial); err != nil {
			return false, err
		}
	}
	return !srv.noIdle, nil
}

func (c *idlingConnection) OnMailboxNews(news func(mailbox string)) {
	c.mu.Lock()
	c.news = news
	c.mu.Unlock()
}

func (c *idlingConnection) Idle(mailbox string, stop <-chan struct{}, started func()) error {
	if mailbox != "INBOX" {
		return errors.New("IDLE on " + mailbox)
	}
	srv := c.server
	srv.mu.Lock()
	srv.attempts = append(srv.attempts, time.Now())
	refusal, hang := srv.refusal, srv.hang
	panics := srv.panics > 0
	if panics {
		srv.panics--
	}
	srv.mu.Unlock()
	if panics {
		panic("IDLE fell over")
	}
	if refusal != nil {
		return refusal
	}
	c.mu.Lock()
	c.idles++
	c.inIdle = true
	lost := c.lost
	c.mu.Unlock()
	started()
	var err error
	select {
	case <-lost:
	case <-stop:
		if hang != nil {
			select {
			case <-hang:
			case <-c.drop:
				err = io.EOF
			}
		}
	case <-c.drop:
		err = io.EOF
	}
	c.mu.Lock()
	c.inIdle = false
	c.mu.Unlock()
	return err
}

func (c *idlingConnection) isClosed() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.closed
}

// say has the mail server send news of mailbox on the connection, as it does
// in IDLE.
func (c *idlingConnection) say(mailbox string) {
	c.mu.Lock()
	news := c.news
	c.mu.Unlock()
	if news != nil {
		news(mailbox)
	}
}

func (c *idlingConnection) idleCount() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.idles
}

// work is background work that notes whether it ran while its connection was
// in IDLE.
func work(p provider.MailProvider) error {
	if c, ok := p.(*idlingConnection); ok {
		c.mu.Lock()
		if c.inIdle {
			c.worked = true
		}
		c.mu.Unlock()
	}
	return nil
}

// newPushSession is a session over srv with background connections and push
// on, signed in on its own connection, whose IDLE waits between rounds only
// for a moment.
func newPushSession(t *testing.T, srv *idlingServer) *Session {
	t.Helper()
	sm := newSessionManager(srv.dial, nil, &NilLogger{}, 0, false, nil, 30*time.Minute, time.Hour, 0, 0, 0, 0, 0)
	sm.backgroundConnections = true
	sm.pushNewMail = true
	sm.pushResume = 10 * time.Millisecond
	sm.pushRetry = 25 * time.Millisecond
	// A request given up on is given up on at once, rather than after the
	// grace a foreground request has.
	sm.abandonedWait = time.Millisecond
	s := &Session{manager: sm, closed: make(chan struct{}), username: "u", password: "p"}
	if err := s.DoMail(func(provider.MailProvider) error { return nil }); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.teardown)
	return s
}

// next is the next event of w, failing the test when none comes in time.
func next(t *testing.T, w *InboxWatch) InboxEvent {
	t.Helper()
	select {
	case ev, ok := <-w.C:
		if !ok {
			t.Fatal("the watch ended")
		}
		return ev
	case <-time.After(2 * time.Second):
		t.Fatal("no news came")
	}
	return 0
}

// quiet fails the test when w has news within a moment.
func quiet(t *testing.T, w *InboxWatch, what string) {
	t.Helper()
	select {
	case ev, ok := <-w.C:
		t.Fatalf("%s: got %v (open %v), want nothing", what, ev, ok)
	case <-time.After(100 * time.Millisecond):
	}
}

func ended(t *testing.T, w *InboxWatch) {
	t.Helper()
	select {
	case ev, ok := <-w.C:
		if ok {
			t.Fatalf("got %v, want the watch ended", ev)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the watch did not end")
	}
}

// A watched Inbox is waited on with IDLE on the session's background
// connection, never its own, and what the mail server says of the Inbox
// there reaches the watch. News of another mailbox does not. Once the watch
// stops, so does the IDLE, and the background connection is closed once it
// has gone unused, as when nothing watches.
func TestWatchInbox_IdlesOnTheBackgroundConnection(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	s.manager.backgroundIdle = 100 * time.Millisecond
	own := ownConnection(t, s)

	w := s.WatchInbox()
	if ev := next(t, w); ev != InboxWatched {
		t.Fatalf("the first event is %v, want InboxWatched", ev)
	}
	idling := srv.idling()
	if idling == nil {
		t.Fatal("no connection is in IDLE")
	}
	if provider.MailProvider(idling) == own {
		t.Fatal("the IDLE runs on the session's own connection")
	}

	idling.say("Sent")
	quiet(t, w, "news of Sent")
	idling.say("INBOX")
	if ev := next(t, w); ev != InboxChanged {
		t.Fatalf("news of the Inbox came as %v, want InboxChanged", ev)
	}

	w.Stop()
	ended(t, w)
	eventually(t, "the IDLE to end", func() bool { return srv.idling() == nil })
	eventually(t, "the unused background connection to close", func() bool { return srv.open() == 1 })
	if ownConnection(t, s) != own {
		t.Error("the session's own connection was replaced")
	}
}

// One IDLE serves every watch of a session, and runs until the last stops.
func TestWatchInbox_OneIdleForTheSession(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)

	first := s.WatchInbox()
	next(t, first)
	second := s.WatchInbox()
	if ev := next(t, second); ev != InboxWatched {
		t.Fatalf("a watch that joined a running IDLE was first told %v, want InboxWatched", ev)
	}
	idling := srv.idling()
	idling.say("INBOX")
	if next(t, first) != InboxChanged || next(t, second) != InboxChanged {
		t.Fatal("not every watch heard the news")
	}
	if n := srv.dialled(); n != 2 {
		t.Errorf("%d connections dialled, want the session's own and one background connection", n)
	}

	first.Stop()
	time.Sleep(50 * time.Millisecond)
	if srv.idling() != idling {
		t.Fatal("the IDLE ended while a watch still ran")
	}
	if n := idling.idleCount(); n != 1 {
		t.Errorf("%d IDLE commands for two watches, want 1", n)
	}
	second.Stop()
	eventually(t, "the IDLE to end with the last watch", func() bool { return srv.idling() == nil })
}

// Background work does not wait for the IDLE: the IDLE ends, the work runs on
// the connection, and the IDLE resumes on it after the work.
func TestWatchInbox_IdleMakesWayForBackgroundWork(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	next(t, w)
	idling := srv.idling()

	for i := 0; i < 3; i++ {
		done := make(chan error, 1)
		var ranOn provider.MailProvider
		go func() {
			done <- s.DoBackgroundMail(context.Background(), func(p provider.MailProvider) error {
				ranOn = p
				return work(p)
			})
		}()
		select {
		case err := <-done:
			if err != nil {
				t.Fatal(err)
			}
		case <-time.After(2 * time.Second):
			t.Fatal("background work waited for the IDLE")
		}
		if ranOn != provider.MailProvider(idling) {
			t.Fatal("the work did not run on the background connection")
		}
		eventually(t, "the IDLE to resume", func() bool { return idling.idleCount() == i+2 && srv.idling() == idling })
	}
	idling.mu.Lock()
	worked := idling.worked
	idling.mu.Unlock()
	if worked {
		t.Error("background work ran while the connection was in IDLE")
	}
	quiet(t, w, "making way for background work")

	idling.say("INBOX")
	if ev := next(t, w); ev != InboxChanged {
		t.Errorf("news after the work came as %v", ev)
	}
}

// The IDLE is begun again before RFC 2177's 29 minutes are up, on the same
// connection, and the watch is not told anything of it.
func TestWatchInbox_IdleIsBegunAgainBeforeTheServerGivesUpOnIt(t *testing.T) {
	if pushRestartAfter >= 29*time.Minute {
		t.Errorf("IDLE is begun again after %v; RFC 2177 advises clients to begin it again at least every 29 minutes, since a server may log off an idle client (after 30, RFC 3501 §5.4)", pushRestartAfter)
	}
	var srv idlingServer
	s := newPushSession(t, &srv)
	s.manager.pushRestart = 50 * time.Millisecond
	w := s.WatchInbox()
	next(t, w)
	idling := srv.idling()
	eventually(t, "the IDLE to be begun again", func() bool { return idling.idleCount() >= 3 })
	if n := srv.dialled(); n != 2 {
		t.Errorf("%d connections dialled, want the IDLE begun again on the same one", n)
	}
	quiet(t, w, "beginning the IDLE again")
}

// A dropped IDLE connection does not end the session, nor does a mail server
// that will not open another: the watch waits, and once a connection is
// open again it is told so, since what happened meanwhile went unheard.
func TestWatchInbox_ALostIdleIsNoReasonToSignOut(t *testing.T) {
	srv := idlingServer{}
	s := newPushSession(t, &srv)
	var later atomic.Int64
	s.manager.now = func() time.Time { return time.Now().Add(time.Duration(later.Load())) }
	w := s.WatchInbox()
	next(t, w)
	lost := srv.idling()

	srv.mu.Lock()
	srv.refuse = func(dial int) error {
		if dial == 3 {
			return loginRefused(imap.ResponseCodeLimit, "Maximum connections reached")
		}
		return nil
	}
	srv.mu.Unlock()
	close(lost.drop)

	eventually(t, "another connection to be asked for", func() bool { return srv.dialled() == 3 })
	lost.mu.Lock()
	closed := lost.closed
	lost.mu.Unlock()
	if !closed {
		t.Error("the dropped connection was not closed")
	}
	time.Sleep(100 * time.Millisecond)
	select {
	case <-s.closed:
		t.Fatalf("a lost IDLE ended the session (%s)", s.endReason)
	default:
	}
	if n := srv.dialled(); n != 3 {
		t.Errorf("%d connections dialled; the server that refused one was asked again at once", n)
	}

	// Past the wait after a refusal, as for any background work.
	later.Store(int64(backgroundRetryAfter))
	eventually(t, "the IDLE to resume on another connection", func() bool {
		c := srv.idling()
		return c != nil && c != lost
	})
	if ev := next(t, w); ev != InboxWatched {
		t.Errorf("the watch was told %v once the IDLE resumed, want InboxWatched", ev)
	}
	select {
	case <-s.closed:
		t.Fatalf("the session ended (%s)", s.endReason)
	default:
	}
	if err := s.DoMail(func(provider.MailProvider) error { return nil }); err != nil {
		t.Errorf("the session's own work answered %v", err)
	}
}

// A mail server that cannot IDLE gets no push: the watch is told so and ends,
// and a later one is told at once. Nothing else changes.
func TestWatchInbox_AServerWithoutIdle(t *testing.T) {
	srv := idlingServer{noIdle: true}
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	if ev := next(t, w); ev != InboxUnwatchable {
		t.Fatalf("the watch was told %v, want InboxUnwatchable", ev)
	}
	ended(t, w)

	later := s.WatchInbox()
	if ev := next(t, later); ev != InboxUnwatchable {
		t.Fatalf("a later watch was told %v, want InboxUnwatchable", ev)
	}
	ended(t, later)
	for _, c := range srv.conns {
		if c.idleCount() > 0 {
			t.Fatal("IDLE was sent to a server without it")
		}
	}
	if err := s.DoBackgroundMail(context.Background(), work); err != nil {
		t.Errorf("background work answered %v", err)
	}
	if n := srv.dialled(); n != 2 {
		t.Errorf("%d connections dialled, want the session's own and one background connection", n)
	}
}

// With push off, a watch hears nothing and no IDLE is sent.
func TestWatchInbox_OffMeansNoIdle(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	s.manager.pushNewMail = false
	w := s.WatchInbox()
	ended(t, w)
	if err := s.DoBackgroundMail(context.Background(), work); err != nil {
		t.Fatal(err)
	}
	time.Sleep(50 * time.Millisecond)
	for _, c := range srv.conns {
		if c.idleCount() > 0 {
			t.Fatal("IDLE was sent with push off")
		}
	}
}

// The session's end ends its watches and the IDLE.
func TestWatchInbox_EndsWithTheSession(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	next(t, w)
	s.CloseWithReason("sign-out")
	s.teardown()
	ended(t, w)
	eventually(t, "every connection to close", func() bool { return srv.open() == 0 })
	ended(t, s.WatchInbox())
}

// A session whose own connection is dropped, and whose reconnect the mail
// server refuses for the account's connection limit, carries on with its
// background connection when that one is in IDLE, as when it is busy with
// other work: the IDLE ends and hands it over.
func TestWatchInbox_ARefusedReconnectTakesTheIdlingConnection(t *testing.T) {
	srv := idlingServer{}
	s := newPushSession(t, &srv)
	own := ownConnection(t, s)
	w := s.WatchInbox()
	next(t, w)
	idling := srv.idling()
	srv.mu.Lock()
	srv.refuse = func(int) error {
		return loginRefused(imap.ResponseCodeLimit, "Maximum connections reached")
	}
	srv.mu.Unlock()

	done := make(chan error, 1)
	var ranOn []provider.MailProvider
	go func() {
		done <- s.DoMail(func(p provider.MailProvider) error {
			ranOn = append(ranOn, p)
			if p == own {
				return errors.New("read tcp: connection reset by peer")
			}
			return nil
		})
	}()
	select {
	case err := <-done:
		if err != nil || len(ranOn) != 2 || ranOn[1] != provider.MailProvider(idling) {
			t.Fatalf("answered %v after running on %d connections; want it run again on the connection that was in IDLE", err, len(ranOn))
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the session's own work waited for the IDLE")
	}
	select {
	case <-s.closed:
		t.Fatalf("the session ended (%s)", s.endReason)
	default:
	}
	// The session's own from now on: what the server says there, of its
	// own moves out of the Inbox too, is no news for the pages.
	for len(w.C) > 0 {
		<-w.C
	}
	idling.say("INBOX")
	quiet(t, w, "news on the connection handed over")
}

// A password change does not wait for the IDLE, and the IDLE resumes on a
// connection signed in with the new password.
func TestWatchInbox_APasswordChangeEndsTheIdle(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	next(t, w)
	old := srv.idling()

	done := make(chan error, 1)
	go func() { done <- s.manager.UpdatePassword(s, "new") }()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the password change waited for the IDLE")
	}
	eventually(t, "the IDLE to resume on another connection", func() bool {
		c := srv.idling()
		return c != nil && c != old
	})
	srv.mu.Lock()
	defer srv.mu.Unlock()
	if last := srv.password[len(srv.password)-1]; last != "new" {
		t.Errorf("the IDLE resumed on a connection signed in with %q", last)
	}
}

// A session that gives up on its own connection mid-command holds no more
// connections than without push: the IDLE ends and its connection is closed
// until the one given up on has closed, as busy background work's is.
func TestWatchInbox_AConnectionGivenUpOnEndsTheIdle(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	next(t, w)
	idling := srv.idling()

	ctx, cancel := context.WithCancel(context.Background())
	busy, finish := make(chan struct{}), make(chan struct{})
	given := make(chan error, 1)
	go func() {
		given <- s.DoMailWithContext(ctx, func(provider.MailProvider) error {
			close(busy)
			<-finish
			return nil
		})
	}()
	<-busy
	cancel()
	<-given

	eventually(t, "the IDLE's connection to close", func() bool {
		idling.mu.Lock()
		defer idling.mu.Unlock()
		return idling.closed
	})
	close(finish)
	eventually(t, "the IDLE to resume once the connection given up on has closed", func() bool {
		c := srv.idling()
		return c != nil && c != idling
	})
}

// A server shutting down ends the watches, and the event streams they serve,
// rather than wait for the pages to go; the sessions go on.
func TestEndInboxWatches_EndsTheWatchesForAShutdown(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	s.manager.sessions["token"] = s
	w := s.WatchInbox()
	next(t, w)
	s.manager.endInboxWatches()
	ended(t, w)
	eventually(t, "the IDLE to end", func() bool { return srv.idling() == nil })
	select {
	case <-s.closed:
		t.Fatal("the shutdown's first step ended the session")
	default:
	}
	if err := s.DoMail(func(provider.MailProvider) error { return nil }); err != nil {
		t.Errorf("the session's own work answered %v", err)
	}
}

// Background work does not wait past its context for an IDLE whose DONE the
// server leaves unanswered, nor does a password change: each gives up when
// its request does. Before push, whoever held the background connection was
// bound by its own context.
func TestWatchInbox_WorkDoesNotWaitPastItsContextForAnUnansweredDone(t *testing.T) {
	srv := idlingServer{hang: make(chan struct{})}
	s := newPushSession(t, &srv)
	t.Cleanup(func() { close(srv.hang) })
	w := s.WatchInbox()
	next(t, w)

	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- s.DoBackgroundMail(ctx, work) }()
	select {
	case err := <-done:
		if !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("the work answered %v, want its context's end", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("background work waits on behind an unanswered DONE, past its context")
	}

	ctx, cancel = context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	go func() { done <- s.manager.UpdatePasswordContext(ctx, s, "new") }()
	select {
	case err := <-done:
		if !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("the password change answered %v, want its context's end", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("a password change waits on behind an unanswered DONE, past its context")
	}
	if s.password != "p" {
		t.Errorf("a password change given up on left the session's password %q", s.password)
	}
}

// gatedConnection is an idlingConnection whose CanIdle waits at a gate, as
// a CAPABILITY round trip would: the moment between the IDLE taking the
// background connection and beginning.
type gatedConnection struct {
	*idlingConnection
	entered chan struct{}
	gate    chan struct{}
	once    sync.Once
}

func (c *gatedConnection) CanIdle() (bool, error) {
	c.once.Do(func() {
		close(c.entered)
		<-c.gate
	})
	return c.idlingConnection.CanIdle()
}

// newGatedPushSession is newPushSession whose background connection holds
// its IDLE at the gate.
func newGatedPushSession(t *testing.T, srv *idlingServer) (*Session, provider.MailProvider, func() *gatedConnection) {
	t.Helper()
	var mu sync.Mutex
	var gated []*gatedConnection
	dial := func(u, p string) (provider.MailProvider, error) {
		mp, err := srv.dial(u, p)
		if err != nil {
			return nil, err
		}
		g := &gatedConnection{idlingConnection: mp.(*idlingConnection), entered: make(chan struct{}), gate: make(chan struct{})}
		mu.Lock()
		gated = append(gated, g)
		mu.Unlock()
		return g, nil
	}
	s := newPushSession(t, srv)
	s.manager.connectProviderFunc = dial
	s.provider.Close()
	s.provider = nil
	own := ownConnection(t, s)
	background := func() *gatedConnection {
		eventually(t, "a background connection", func() bool {
			mu.Lock()
			defer mu.Unlock()
			return len(gated) == 2
		})
		mu.Lock()
		defer mu.Unlock()
		return gated[1]
	}
	return s, own, background
}

// The session's own work that takes the background connection over, at the
// account's connection limit, ends an IDLE that has taken the connection and
// not yet begun: the IDLE does not begin, and hands the connection over.
func TestWatchInbox_AnInterruptBeforeTheIdleBeginsIsKept(t *testing.T) {
	var srv idlingServer
	s, own, background := newGatedPushSession(t, &srv)
	w := s.WatchInbox()
	defer w.Stop()
	bg := background()
	<-bg.entered

	srv.mu.Lock()
	srv.refuse = func(int) error { return loginRefused(imap.ResponseCodeLimit, "Maximum connections reached") }
	srv.mu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	done := make(chan error, 1)
	var ranOn []provider.MailProvider
	go func() {
		done <- s.DoMailWithContext(ctx, func(p provider.MailProvider) error {
			ranOn = append(ranOn, p)
			if p == own {
				return errors.New("read tcp: connection reset by peer")
			}
			return nil
		})
	}()
	time.Sleep(100 * time.Millisecond) // the claim is made, and the interrupt sent
	close(bg.gate)

	select {
	case err := <-done:
		if err != nil || len(ranOn) != 2 || ranOn[1] != provider.MailProvider(bg) {
			t.Fatalf("answered %v after running on %d connections; want the IDLE's connection handed over", err, len(ranOn))
		}
	case <-time.After(3 * time.Second):
		t.Fatal("the session's own work waits for a connection the IDLE kept")
	}
	if bg.idleCount() != 0 {
		t.Error("the IDLE began after it was asked to end")
	}
}

// A connection given up on mid-command, while the IDLE is about to begin,
// has the background connection closed all the same: the session holds no
// more connections than without push.
func TestWatchInbox_AGiveUpBeforeTheIdleBeginsIsKept(t *testing.T) {
	var srv idlingServer
	s, _, background := newGatedPushSession(t, &srv)
	w := s.WatchInbox()
	defer w.Stop()
	bg := background()
	<-bg.entered

	ctx, cancel := context.WithCancel(context.Background())
	busy, finish := make(chan struct{}), make(chan struct{})
	given := make(chan error, 1)
	go func() {
		given <- s.DoMailWithContext(ctx, func(provider.MailProvider) error {
			close(busy)
			<-finish
			return nil
		})
	}()
	<-busy
	cancel()
	<-given
	close(bg.gate)
	eventually(t, "the background connection to close", bg.isClosed)
	if bg.idleCount() != 0 {
		t.Error("the IDLE began beside a connection given up on")
	}
	close(finish)
}

// A mail server that refuses IDLE with a NO has said nothing against the
// connection: it is kept, nobody is signed out, and IDLE is asked for again
// less and less often, not with a sign-in every few seconds.
func TestWatchInbox_ARefusedIdleKeepsTheConnectionAndTheSession(t *testing.T) {
	srv := idlingServer{refusal: &imap.Error{Type: imap.StatusResponseTypeNo, Text: "not now"}}
	s := newPushSession(t, &srv)
	own := ownConnection(t, s)
	w := s.WatchInbox()
	defer w.Stop()

	eventually(t, "three refusals", func() bool {
		srv.mu.Lock()
		defer srv.mu.Unlock()
		return len(srv.attempts) >= 3
	})
	srv.mu.Lock()
	a := append([]time.Time(nil), srv.attempts...)
	srv.mu.Unlock()
	// Lower bounds only: the push loop never asks again before its pause has
	// passed, but a busy machine can wake it any time after. The pauses
	// themselves are TestWatchInbox_RefusedIdlesWaitLongerEachTime's.
	if gap := a[1].Sub(a[0]); gap < 2*s.manager.pushRetry {
		t.Errorf("IDLE asked for again %v after a refusal, want at least %v", gap, 2*s.manager.pushRetry)
	}
	if gap := a[2].Sub(a[1]); gap < 4*s.manager.pushRetry {
		t.Errorf("IDLE asked for again %v after a second refusal, want at least %v", gap, 4*s.manager.pushRetry)
	}
	if n := srv.dialled(); n != 2 {
		t.Errorf("%d connections dialled; a refused IDLE closed a connection the server had not dropped", n)
	}

	// The session's own connection dropped, and its reconnect refused at the
	// limit: the background connection is taken over, whether an IDLE was
	// being refused on it or not.
	srv.mu.Lock()
	srv.refuse = func(int) error { return loginRefused(imap.ResponseCodeLimit, "Maximum connections reached") }
	srv.mu.Unlock()
	err := s.DoMail(func(p provider.MailProvider) error {
		if p == own {
			return errors.New("read tcp: connection reset by peer")
		}
		return nil
	})
	if err != nil {
		t.Errorf("the session's own work answered %v", err)
	}
	select {
	case <-s.closed:
		t.Fatalf("the session ended (%s)", s.endReason)
	default:
	}
	quiet(t, w, "a refused IDLE")
}

// Each IDLE refused in a row is asked for again after twice the pause of the
// one before, from twice pushRetry up to 64 times it. The pauses are read as
// idleInbox hands them to the push loop rather than timed between attempts,
// which a busy machine stretches: a late wake after the first pause once made
// it look longer than the second.
func TestWatchInbox_RefusedIdlesWaitLongerEachTime(t *testing.T) {
	srv := idlingServer{refusal: &imap.Error{Type: imap.StatusResponseTypeNo, Text: "not now"}}
	s := newPushSession(t, &srv)
	s.push.mu.Lock()
	s.push.running = true // This test runs each IDLE itself, without the push loop.
	s.push.mu.Unlock()
	w := s.WatchInbox()
	defer w.Stop()

	retry := s.manager.pushRetry
	for i, want := range []time.Duration{2 * retry, 4 * retry, 8 * retry, 16 * retry, 32 * retry, 64 * retry, 64 * retry} {
		if got := s.idleInbox(); got != want {
			t.Errorf("after refusal %d the next IDLE waits %v, want %v", i+1, got, want)
		}
	}
	srv.mu.Lock()
	asked := len(srv.attempts)
	srv.mu.Unlock()
	if asked != 7 {
		t.Errorf("IDLE asked for %d times, want 7", asked)
	}
	if n := srv.dialled(); n != 2 {
		t.Errorf("%d connections dialled; a refused IDLE closed a connection the server had not dropped", n)
	}
}

// Capabilities that could not be read say nothing of IDLE: the IDLE is
// tried again, and nobody is told that the server cannot.
func TestWatchInbox_UnreadCapabilitiesAreTriedAgain(t *testing.T) {
	srv := idlingServer{unread: func(dial int) error {
		return errors.New("imap: the server's capabilities could not be read")
	}}
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	defer w.Stop()
	time.Sleep(100 * time.Millisecond)
	select {
	case ev, ok := <-w.C:
		t.Fatalf("the watch was told %v (open %v) while the capabilities could not be read", ev, ok)
	default:
	}
	srv.mu.Lock()
	srv.unread = nil
	srv.mu.Unlock()
	if ev := next(t, w); ev != InboxWatched {
		t.Errorf("once they could be read, the watch was told %v, want InboxWatched", ev)
	}
}

// A watch is told that the server cannot push even when it has news it has
// not read: the last word of a watch is not let go for want of room.
func TestWatchInbox_TheLastEventIsNeverDropped(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	eventually(t, "the IDLE", func() bool { return srv.idling() != nil })
	first := srv.idling()
	first.say("INBOX")
	first.say("INBOX")

	// The server loses IDLE (another node of it, after a failover).
	srv.mu.Lock()
	srv.noIdle = true
	srv.mu.Unlock()
	close(first.drop)
	// Read nothing until the server has been asked again, and said no.
	eventually(t, "another connection", func() bool { return srv.dialled() == 3 })
	time.Sleep(50 * time.Millisecond)

	var got []InboxEvent
	timeout := time.After(3 * time.Second)
	for done := false; !done; {
		select {
		case ev, ok := <-w.C:
			if !ok {
				done = true
				break
			}
			got = append(got, ev)
		case <-timeout:
			t.Fatalf("the watch did not end; it heard %v", got)
		}
	}
	if len(got) == 0 || got[len(got)-1] != InboxUnwatchable {
		t.Errorf("the watch heard %v, want InboxUnwatchable last", got)
	}
}

// What the mail server says of the Inbox on the background connection is
// passed on during background work on it too, and after: the news is
// switched off only for a connection handed over to the session's own use.
func TestWatchInbox_NewsDuringBackgroundWorkIsPassedOn(t *testing.T) {
	var srv idlingServer
	s := newPushSession(t, &srv)
	w := s.WatchInbox()
	defer w.Stop()
	next(t, w)
	idling := srv.idling()

	heard := make(chan InboxEvent, 1)
	err := s.DoBackgroundMail(context.Background(), func(p provider.MailProvider) error {
		p.(*idlingConnection).say("INBOX")
		select {
		case ev := <-w.C:
			heard <- ev
		case <-time.After(time.Second):
			heard <- 0
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if ev := <-heard; ev != InboxChanged {
		t.Errorf("news during background work came as %v, want InboxChanged", ev)
	}
	eventually(t, "the IDLE to resume", func() bool { return idling.idleCount() == 2 && srv.idling() == idling })
	idling.say("INBOX")
	if ev := next(t, w); ev != InboxChanged {
		t.Errorf("news after background work came as %v, want InboxChanged", ev)
	}
}

func TestUpdatePasswordContext_AlreadyCancelledDoesNotChangeTheSession(t *testing.T) {
	for i := 0; i < 50; i++ {
		server := &idlingServer{}
		session := newPushSession(t, server)
		before := server.dialled()
		ctx, cancel := context.WithCancel(context.Background())
		cancel()
		err := session.manager.UpdatePasswordContext(ctx, session, "new-password")
		if !errors.Is(err, context.Canceled) || server.dialled() != before || session.password != "p" {
			t.Fatalf("cancelled update iter%d: err=%v dials=%d->%d password=%q", i, err, before, server.dialled(), session.password)
		}
	}
}

// A watch begun while the IDLE's connection is gone is not told that the
// IDLE is up: it is told once one has begun again. Each case has the IDLE
// wait to resume (pushResume), the window in which a page opening its
// stream was told of an IDLE that no connection held.
func TestWatchInbox_NotToldOfAnIdleWhoseConnectionIsGone(t *testing.T) {
	for _, tc := range []struct {
		name string
		gone func(t *testing.T, s *Session, srv *idlingServer, idling *idlingConnection)
	}{
		{"dropped under background work", func(t *testing.T, s *Session, srv *idlingServer, idling *idlingConnection) {
			err := s.DoBackgroundMail(context.Background(), func(p provider.MailProvider) error {
				if p == provider.MailProvider(idling) {
					return errors.New("read tcp: connection reset by peer")
				}
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
		}},
		{"closed for a password change", func(t *testing.T, s *Session, srv *idlingServer, idling *idlingConnection) {
			if err := s.manager.UpdatePassword(s, "new"); err != nil {
				t.Fatal(err)
			}
		}},
		{"taken over by the session's own work", func(t *testing.T, s *Session, srv *idlingServer, idling *idlingConnection) {
			// Background work first, so that the IDLE waits to resume.
			if err := s.DoBackgroundMail(context.Background(), work); err != nil {
				t.Fatal(err)
			}
			// The session's own connection gone, as one given up on is.
			s.providerLocker.Lock()
			s.provider.Close()
			s.provider = nil
			s.providerLocker.Unlock()
			var ranOn provider.MailProvider
			if err := s.DoMail(func(p provider.MailProvider) error { ranOn = p; return nil }); err != nil {
				t.Fatal(err)
			}
			if ranOn != provider.MailProvider(idling) {
				t.Fatal("the session's own work did not take the background connection over")
			}
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var srv idlingServer
			s := newPushSession(t, &srv)
			s.manager.pushResume = 2 * time.Second
			first := s.WatchInbox()
			defer first.Stop()
			next(t, first)
			idling := srv.idling()

			tc.gone(t, s, &srv, idling)
			eventually(t, "the IDLE to end", func() bool { return srv.idling() == nil })
			later := s.WatchInbox()
			defer later.Stop()
			quiet(t, later, "a watch begun while the IDLE's connection is gone")
		})
	}
}

// Removing a connection and clearing its last IDLE announcement use separate
// locks. A new watch can get the watch lock between those two steps.
func TestWatchInbox_ConnectionDroppedWhileANewWatchBegins(t *testing.T) {
	previous := runtime.GOMAXPROCS(1)
	defer runtime.GOMAXPROCS(previous)
	p := new(providertest.MockProvider)
	s := &Session{manager: &SessionManager{pushNewMail: true}}
	s.background.p = p
	s.push.running = true // This test controls the transition without an IDLE worker.
	s.push.watching = p

	s.push.mu.Lock()
	dropped := make(chan struct{})
	go func() {
		s.background.jobs.Lock()
		defer s.background.jobs.Unlock()
		s.dropBackground()
		close(dropped)
	}()
	deadline := time.Now().Add(time.Second)
	for {
		s.background.mu.Lock()
		gone := s.background.p == nil
		s.background.mu.Unlock()
		if gone {
			break
		}
		if time.Now().After(deadline) {
			s.push.mu.Unlock()
			<-dropped
			t.Fatal("the background connection was not dropped")
		}
		runtime.Gosched()
	}
	// With one runnable thread, this watch can take the mutex before the
	// dropper wakes to clear watching. Ownership must be checked as well.
	s.push.mu.Unlock()
	watch := s.WatchInbox()
	defer watch.Stop()
	select {
	case ev := <-watch.C:
		t.Errorf("a watch begun after the connection was dropped heard %v", ev)
	default:
	}
	<-dropped
}

func TestWatchInbox_InitialAnnouncementRequiresTheSameBackgroundConnection(t *testing.T) {
	p, replacement := new(providertest.MockProvider), new(providertest.MockProvider)
	for _, tc := range []struct {
		name        string
		background  provider.MailProvider
		wantWatched bool
	}{
		{"still owned", p, true},
		{"already dropped", nil, false},
		{"already replaced", replacement, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := &Session{manager: &SessionManager{pushNewMail: true}}
			s.background.p = tc.background
			s.push.running = true
			s.push.watching = p
			watch := s.WatchInbox()
			defer watch.Stop()
			select {
			case ev := <-watch.C:
				if !tc.wantWatched || ev != InboxWatched {
					t.Errorf("the watch heard %v, want watched=%v", ev, tc.wantWatched)
				}
			default:
				if tc.wantWatched {
					t.Error("the watch was not told of the owned connection's IDLE")
				}
			}
			if !tc.wantWatched && s.push.watching != nil {
				t.Error("the stale IDLE announcement was kept")
			}
		})
	}
}

// newFolderPushSession is a newPushSession that waits for the news of the
// subscribed folders as well, where srv can tell of them.
func newFolderPushSession(t *testing.T, srv *idlingServer) *Session {
	t.Helper()
	s := newPushSession(t, srv)
	s.manager.pushFolders = true
	return s
}

// takeFolders waits for news of the folders other than the Inbox, and
// answers those the watch was told of, in order of name.
func takeFolders(t *testing.T, w *InboxWatch) []string {
	t.Helper()
	if ev := next(t, w); ev != FolderChanged {
		t.Fatalf("got %v, want FolderChanged", ev)
	}
	folders := w.Folders()
	sort.Strings(folders)
	return folders
}

// Where the mail server can tell of the subscribed folders (NOTIFY), the
// session waits for their news too, on the IDLE's connection, and the watch
// is told so. News of a folder names it; news of the Inbox is as before.
func TestWatchInbox_WatchesTheSubscribedFoldersWhereTheServerCan(t *testing.T) {
	srv := idlingServer{notify: true}
	s := newFolderPushSession(t, &srv)

	w := s.WatchInbox()
	if ev := next(t, w); ev != FoldersWatched {
		t.Fatalf("the first event is %v, want FoldersWatched", ev)
	}
	idling := srv.idling()
	if idling == nil || idling.watches() != 1 {
		t.Fatal("the folders are not watched on the IDLE's connection")
	}

	idling.say("Archive")
	if got := takeFolders(t, w); !reflect.DeepEqual(got, []string{"Archive"}) {
		t.Fatalf("the news names %q, want Archive", got)
	}
	if got := w.Folders(); len(got) > 0 {
		t.Errorf("taken again, the news names %q", got)
	}
	idling.say("INBOX")
	if ev := next(t, w); ev != InboxChanged {
		t.Fatalf("news of the Inbox came as %v, want InboxChanged", ev)
	}
}

// News of the folders that comes faster than the watch reads it is kept, all
// of it, once for each folder, and does not crowd out news of the Inbox.
func TestWatchInbox_NewsOfTheFoldersIsKeptUntilItIsTaken(t *testing.T) {
	srv := idlingServer{notify: true}
	s := newFolderPushSession(t, &srv)
	w := s.WatchInbox()
	if ev := next(t, w); ev != FoldersWatched {
		t.Fatalf("the first event is %v, want FoldersWatched", ev)
	}
	idling := srv.idling()

	for _, name := range []string{"Archive", "Sent", "Archive", "Lists", "Sent"} {
		idling.say(name)
	}
	idling.say("INBOX")
	if got, want := takeFolders(t, w), []string{"Archive", "Lists", "Sent"}; !reflect.DeepEqual(got, want) {
		t.Errorf("the news names %q, want %q", got, want)
	}
	if ev := next(t, w); ev != InboxChanged {
		t.Fatalf("got %v, want InboxChanged", ev)
	}
	quiet(t, w, "news taken")
}

// With the folders left out ([server] push_subscribed_folders off), or a
// mail server that cannot tell of them, the session waits for the news of
// the Inbox alone, as before: the watch is told so, and news of another
// folder is no news.
func TestWatchInbox_TheInboxAloneWhenTheFoldersAreOffOrCannotBeWatched(t *testing.T) {
	for _, tc := range []struct {
		name            string
		folders, notify bool
	}{
		{"folders off", false, true},
		{"no NOTIFY", true, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			srv := idlingServer{notify: tc.notify}
			s := newPushSession(t, &srv)
			s.manager.pushFolders = tc.folders

			w := s.WatchInbox()
			if ev := next(t, w); ev != InboxWatched {
				t.Fatalf("the first event is %v, want InboxWatched", ev)
			}
			idling := srv.idling()
			if idling.watches() != 0 {
				t.Error("the folders were watched")
			}
			idling.say("Archive")
			quiet(t, w, "news of Archive")
			idling.say("INBOX")
			if ev := next(t, w); ev != InboxChanged {
				t.Fatalf("news of the Inbox came as %v, want InboxChanged", ev)
			}
		})
	}
}

// A mail server that refuses to watch the folders still has the Inbox
// waited on: the connection is kept, and nobody is signed out.
func TestWatchInbox_ARefusedWatchOfTheFoldersLeavesTheInbox(t *testing.T) {
	srv := idlingServer{notify: true, notifyRefusal: &imap.Error{Type: imap.StatusResponseTypeNo, Text: "not now"}}
	s := newFolderPushSession(t, &srv)
	w := s.WatchInbox()
	if ev := next(t, w); ev != InboxWatched {
		t.Fatalf("the first event is %v, want InboxWatched", ev)
	}
	idling := srv.idling()
	if idling == nil || idling.isClosed() {
		t.Fatal("the IDLE does not run on the connection kept")
	}
	idling.say("INBOX")
	if ev := next(t, w); ev != InboxChanged {
		t.Fatalf("news of the Inbox came as %v, want InboxChanged", ev)
	}
	if srv.dialled() != 2 {
		t.Errorf("%d connections opened, want the session's own and the background one", srv.dialled())
	}
}

// A watch begun while the folders are watched is told so at once.
func TestWatchInbox_AWatchBegunLaterIsToldTheFoldersAreWatched(t *testing.T) {
	srv := idlingServer{notify: true}
	s := newFolderPushSession(t, &srv)
	first := s.WatchInbox()
	if ev := next(t, first); ev != FoldersWatched {
		t.Fatalf("the first event is %v, want FoldersWatched", ev)
	}
	second := s.WatchInbox()
	if ev := next(t, second); ev != FoldersWatched {
		t.Fatalf("the later watch was first told %v, want FoldersWatched", ev)
	}
}

// A mail server that stops watching the folders (NOTIFICATIONOVERFLOW) is
// asked again on the same connection, and the watches are told the folders
// are watched again: what changed meanwhile went unheard, and pages check.
func TestWatchInbox_TheFoldersAreWatchedAgainAfterTheServerStopped(t *testing.T) {
	srv := idlingServer{notify: true}
	s := newFolderPushSession(t, &srv)
	w := s.WatchInbox()
	if ev := next(t, w); ev != FoldersWatched {
		t.Fatalf("the first event is %v, want FoldersWatched", ev)
	}
	idling := srv.idling()

	idling.overflow()
	if ev := next(t, w); ev != FoldersWatched {
		t.Fatalf("after the server stopped, got %v, want FoldersWatched", ev)
	}
	if idling.watches() != 2 || srv.dialled() != 2 {
		t.Errorf("%d watches on %d connections, want the folders watched again on the same one", idling.watches(), srv.dialled())
	}
	idling.say("Archive")
	if got := takeFolders(t, w); !reflect.DeepEqual(got, []string{"Archive"}) {
		t.Fatalf("the news names %q, want Archive", got)
	}
}

// A panic under the IDLE ends neither the server nor the push. The connection
// it ran on is in a state nobody knows, and is closed; the IDLE begins again
// on another, after the pause a failed one waits. The panic is logged with
// where it happened.
func TestWatchInbox_APanicUnderTheIdleIsRecovered(t *testing.T) {
	srv := idlingServer{panics: 1}
	s := newPushSession(t, &srv)
	var buf logBuffer
	s.manager.logger = newBufferLogger(&buf)
	w := s.WatchInbox()
	defer w.Stop()

	if ev := next(t, w); ev != InboxWatched {
		t.Fatalf("got %v, want %v", ev, InboxWatched)
	}
	if c := srv.idling(); c == nil || c.dial != 3 {
		t.Fatalf("the IDLE after the panic is not on a connection of its own: %+v", c)
	}
	srv.mu.Lock()
	panicked := srv.conns[1]
	srv.mu.Unlock()
	if !panicked.isClosed() {
		t.Error("the connection the IDLE panicked on was kept")
	}
	if log := buf.String(); !strings.Contains(log, "IDLE fell over") || !strings.Contains(log, "session_push_test.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", log)
	}
}

// A panic while the background connection is opened for the IDLE ends neither
// the server nor the push, as one under the IDLE does not: it is logged with
// where it happened, and the IDLE is tried again, after the pause a failed
// one waits, on a connection opened anew. The session's own connection is
// kept.
func TestWatchInbox_APanicOpeningTheConnectionIsRecovered(t *testing.T) {
	srv := idlingServer{refuse: func(dial int) error {
		if dial == 2 {
			panic("the dial fell over")
		}
		return nil
	}}
	s := newPushSession(t, &srv)
	var buf logBuffer
	s.manager.logger = newBufferLogger(&buf)
	w := s.WatchInbox()
	defer w.Stop()

	if ev := next(t, w); ev != InboxWatched {
		t.Fatalf("got %v, want %v", ev, InboxWatched)
	}
	if c := srv.idling(); c == nil || c.dial != 3 {
		t.Fatalf("the IDLE after the panic is not on a connection opened anew: %+v", c)
	}
	srv.mu.Lock()
	own := srv.conns[0]
	srv.mu.Unlock()
	if own.isClosed() {
		t.Error("the session's own connection was closed")
	}
	if log := buf.String(); !strings.Contains(log, "the dial fell over") || !strings.Contains(log, "session_push_test.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", log)
	}
}

// panicsSharing is a connection of an idlingServer that panics as the session
// has it share its verdicts, after the server has opened it.
type panicsSharing struct{ *idlingConnection }

func (panicsSharing) ShareVerdicts(*provider.VerdictCache) { panic("sharing fell over") }

// panicsTracking is one that panics as it is asked to number its changes.
type panicsTracking struct{ *idlingConnection }

func (panicsTracking) TrackChanges() (bool, error) { panic("tracking fell over") }

func (panicsTracking) ChangedFlags(string, []provider.MessageID, uint64) ([]provider.Message, error) {
	return nil, nil
}

// A panic in a step after the mail server has opened the connection for the
// IDLE leaves the connection with nobody to close it but the step's caller:
// it is closed, rather than left signed in on the server, where every try
// again of the IDLE would leave another. The IDLE is tried again on a
// connection opened anew.
func TestWatchInbox_APanicAfterTheConnectionOpensClosesIt(t *testing.T) {
	for name, wrap := range map[string]func(*idlingConnection) provider.MailProvider{
		"sharing its verdicts":  func(c *idlingConnection) provider.MailProvider { return panicsSharing{c} },
		"numbering its changes": func(c *idlingConnection) provider.MailProvider { return panicsTracking{c} },
	} {
		t.Run(name, func(t *testing.T) {
			var srv idlingServer
			s := newPushSession(t, &srv)
			s.manager.trackChanges = true
			s.manager.logger = newBufferLogger(&logBuffer{})
			s.manager.connectProviderFunc = func(username, password string) (provider.MailProvider, error) {
				p, err := srv.dial(username, password)
				if err == nil && srv.dialled() == 2 {
					return wrap(p.(*idlingConnection)), nil
				}
				return p, err
			}
			w := s.WatchInbox()
			defer w.Stop()

			if ev := next(t, w); ev != InboxWatched {
				t.Fatalf("got %v, want %v", ev, InboxWatched)
			}
			if c := srv.idling(); c == nil || c.dial != 3 {
				dial := 0
				if c != nil {
					dial = c.dial
				}
				t.Fatalf("the IDLE after the panic is on the connection of dial %d, want one opened anew, the third", dial)
			}
			srv.mu.Lock()
			own, panicked := srv.conns[0], srv.conns[1]
			srv.mu.Unlock()
			if !panicked.isClosed() {
				t.Error("the connection opened before the panic was left open")
			}
			if own.isClosed() {
				t.Error("the session's own connection was closed")
			}
		})
	}
}
