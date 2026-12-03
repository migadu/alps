package alps

import (
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/fernet/fernet-go"
	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/providertest"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

// newOwnSession is a session whose connections dial opens, with no background
// connection, not signed in yet.
func newOwnSession(t *testing.T, dial func(username, password string) (provider.MailProvider, error)) *Session {
	t.Helper()
	sm := newSessionManager(dial, nil, &NilLogger{}, 0, false, nil, 30*time.Minute, time.Hour, 0, 0, 0, 0, 0)
	s := &Session{manager: sm, closed: make(chan struct{}), username: "u", password: "p"}
	t.Cleanup(s.teardown)
	return s
}

// A panic under the session's own work fails that work alone. It is not run
// again, as what panicked once would panic again. The connection it ran on is
// closed, as the panic may have left a command of it half read, whose answers
// would reach the next work, and the next work runs on another.
func TestDoMail_APanicClosesTheConnectionItRanOn(t *testing.T) {
	c := &mailConnections{}
	s := newOwnSession(t, c.dial)

	runs := 0
	err := s.DoMail(func(provider.MailProvider) error {
		runs++
		panic("work fell over")
	})
	require.Error(t, err)
	assert.Contains(t, err.Error(), "work fell over")
	assert.Equal(t, 1, runs, "the work was run again after it panicked")
	_, _, open, _ := c.counts()
	assert.Equal(t, 0, open, "the connection the work panicked on is still open")

	require.NoError(t, s.DoMail(func(provider.MailProvider) error { return nil }))
	dials, _, _, _ := c.counts()
	assert.Equal(t, 2, dials, "the next work did not run on a connection of its own")
	select {
	case <-s.closed:
		t.Fatalf("the session ended (%s)", s.endReason)
	default:
	}
}

// As on the session's own connection, so on its background connection.
func TestDoBackgroundMail_APanicClosesTheConnectionItRanOn(t *testing.T) {
	c := &mailConnections{}
	s := newBackgroundSession(t, c)
	ctx := context.Background()

	runs := 0
	err := s.DoBackgroundMail(ctx, func(provider.MailProvider) error {
		runs++
		panic("background work fell over")
	})
	require.Error(t, err)
	assert.Contains(t, err.Error(), "background work fell over")
	assert.Equal(t, 1, runs, "the work was run again after it panicked")
	_, _, open, _ := c.counts()
	assert.Equal(t, 1, open, "the background connection the work panicked on is still open")

	require.NoError(t, s.DoBackgroundMail(ctx, func(provider.MailProvider) error { return nil }))
	dials, _, _, _ := c.counts()
	assert.Equal(t, 3, dials, "the next background work did not run on a connection of its own")
}

// unansweringConnection is a connection whose LOGOUT is never answered, as
// one whose earlier answers a panic left unread, that can be closed at once
// without one.
type unansweringConnection struct {
	providertest.MockProvider
	logout chan struct{}

	mu           sync.Mutex
	disconnected bool
}

func (c *unansweringConnection) Close() error {
	<-c.logout
	return nil
}

func (c *unansweringConnection) Disconnect() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.disconnected = true
	return nil
}

func (c *unansweringConnection) isDisconnected() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.disconnected
}

// A connection a panic left is closed at once where the provider can, without
// the LOGOUT that Close sends and waits to be answered.
func TestDoMail_APanickedConnectionIsDisconnected(t *testing.T) {
	conn := &unansweringConnection{logout: make(chan struct{})}
	s := newOwnSession(t, func(string, string) (provider.MailProvider, error) { return conn, nil })
	t.Cleanup(func() { close(conn.logout) }) // Runs before the teardown.

	done := make(chan error, 1)
	go func() {
		done <- s.DoMail(func(provider.MailProvider) error { panic("work fell over") })
	}()
	select {
	case err := <-done:
		require.Error(t, err)
	case <-time.After(2 * time.Second):
		t.Fatal("the work waited for a LOGOUT that is never answered")
	}
	assert.True(t, conn.isDisconnected(), "the connection the work panicked on was not disconnected")
}

// panickyClose is a connection whose Close panics.
type panickyClose struct{ providertest.MockProvider }

func (*panickyClose) Close() error { panic("close fell over") }

// A panic while a session's teardown closes its connection leaves nothing of
// the session behind. The session is removed, the rest of the teardown runs,
// and no lock of it is left held for work that holds the session still to
// wait on for ever. The panic is logged with where it happened.
func TestSessionEnd_APanicInTheTeardownLeavesNothingBehind(t *testing.T) {
	var mu sync.Mutex
	dials := 0
	dial := func(string, string) (provider.MailProvider, error) {
		mu.Lock()
		defer mu.Unlock()
		dials++
		store := &providertest.MockStore{}
		store.On("Get", mock.Anything, mock.Anything).Return(provider.ErrNoStoreEntry)
		if dials == 1 {
			p := &panickyClose{}
			p.On("GetStore").Return(store, nil)
			return p, nil
		}
		p := &providertest.MockProvider{}
		p.On("GetStore").Return(store, nil)
		p.On("Close").Return(nil)
		return p, nil
	}
	var buf logBuffer
	var loginKey fernet.Key
	loginKey.Generate()
	sm := newSessionManager(dial, nil, newBufferLogger(&buf), 10*time.Minute, false, &loginKey, 30*time.Minute, 24*time.Hour, 100, 10, 32, 128, 1024)
	t.Cleanup(sm.Close)
	s, err := sm.Put("ada@example.com", "pass")
	require.NoError(t, err)
	cache := s.cache

	s.Close()
	select {
	case <-s.done:
	case <-time.After(2 * time.Second):
		t.Fatal("the session's end did not finish")
	}

	_, err = sm.Get(s.token)
	assert.ErrorIs(t, err, ErrSessionExpired, "the session was left behind")
	globalCleanupManager.mu.RLock()
	kept := slices.Contains(globalCleanupManager.caches, cache)
	globalCleanupManager.mu.RUnlock()
	assert.False(t, kept, "the rest of the teardown did not run: the session's cache is kept")
	if log := buf.String(); !strings.Contains(log, "close fell over") || !strings.Contains(log, "session_panic_test.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", log)
	}

	done := make(chan error, 1)
	go func() { done <- s.DoMail(func(provider.MailProvider) error { return nil }) }()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("work that holds the ended session waits for a lock its teardown left held")
	}
}

// A panic under mail work is logged with the stack where it began, on the
// session's own connection and on its background connection alike.
func TestMailWork_APanicIsLoggedWithItsStack(t *testing.T) {
	for _, background := range []bool{false, true} {
		name := "own connection"
		if background {
			name = "background connection"
		}
		t.Run(name, func(t *testing.T) {
			c := &mailConnections{}
			s := newBackgroundSession(t, c)
			var buf logBuffer
			s.manager.logger = newBufferLogger(&buf)
			work := func(provider.MailProvider) error { panic("work fell over") }
			var err error
			if background {
				err = s.DoBackgroundMail(context.Background(), work)
			} else {
				err = s.DoMail(work)
			}
			require.Error(t, err)
			if log := buf.String(); !strings.Contains(log, "work fell over") || !strings.Contains(log, "session_panic_test.go") {
				t.Errorf("the panic is not logged with where it happened:\n%s", log)
			}
		})
	}
}

// A handler's panic is logged with the stack where it began.
func TestHandlerPanicIsLoggedWithItsStack(t *testing.T) {
	var buf logBuffer
	router := NewRouter(&Server{logger: newBufferLogger(&buf)})
	router.GET("/panic", func(ctx *Context) error { panic("handler fell over") })
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/panic", nil))
	assert.Equal(t, http.StatusInternalServerError, w.Code)
	if log := buf.String(); !strings.Contains(log, "handler fell over") || !strings.Contains(log, "session_panic_test.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", log)
	}
}

// A scheduled job's panic is logged with the stack where it began, and the
// job runs again on the next tick.
func TestSchedulerJobPanicIsLoggedWithItsStack(t *testing.T) {
	var buf logBuffer
	sched := NewScheduler(5 * time.Millisecond)
	var mu sync.Mutex
	runs := 0
	sched.Register("faulty", func() error {
		mu.Lock()
		runs++
		mu.Unlock()
		panic("job fell over")
	})
	sched.Start(newBufferLogger(&buf))
	defer sched.Stop()
	eventually(t, "the job to run again after its panic", func() bool {
		mu.Lock()
		defer mu.Unlock()
		return runs >= 2
	})
	if log := buf.String(); !strings.Contains(log, "job fell over") || !strings.Contains(log, "session_panic_test.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", log)
	}
}

// A cache's sweep that panics is logged with the stack where it began, and
// leaves the cache in use: no lock of it is left held.
func TestCacheSweepPanicIsLoggedWithItsStack(t *testing.T) {
	var buf logBuffer
	was := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&buf, nil)))
	t.Cleanup(func() { slog.SetDefault(was) })
	c := NewCache(time.Minute)
	t.Cleanup(c.Close)
	c.mu.Lock()
	c.entries["broken"] = nil // The sweep reads its expiry, and panics.
	c.mu.Unlock()

	c.cleanupExpiredSafely()

	if log := buf.String(); !strings.Contains(log, "nil pointer") || !strings.Contains(log, `"stack":`) || !strings.Contains(log, "cache.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", log)
	}
	set := make(chan struct{})
	go func() {
		c.Set("after", "value")
		close(set)
	}()
	select {
	case <-set:
	case <-time.After(2 * time.Second):
		t.Fatal("the cache waits for a lock its sweep left held")
	}
}

// A rate limiter's sweep that panics is logged with the stack where it began.
func TestRateLimiterSweepPanicIsLoggedWithItsStack(t *testing.T) {
	var buf logBuffer
	rl := NewRateLimiter(RateLimitConfig{}, newBufferLogger(&buf), nil)
	t.Cleanup(rl.Close)
	rl.mu.Lock()
	rl.ipMap["192.0.2.1"] = nil // The sweep reads its timestamps, and panics.
	rl.mu.Unlock()

	rl.cleanupSafely()

	if log := buf.String(); !strings.Contains(log, "nil pointer") || !strings.Contains(log, `"stack":`) || !strings.Contains(log, "ratelimit.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", log)
	}
}

// A panic in a step after the mail server has opened the connection a user
// signs in with closes the connection, rather than leaving it signed in on the
// server: no session holds it yet to close it, and leaves no cache registered
// behind.
func TestSignIn_APanicAfterTheConnectionOpensClosesIt(t *testing.T) {
	var srv idlingServer
	sm := newSessionManager(func(username, password string) (provider.MailProvider, error) {
		p, err := srv.dial(username, password)
		if err != nil {
			return nil, err
		}
		return panicsSharing{p.(*idlingConnection)}, nil
	}, nil, &NilLogger{}, 0, false, nil, 30*time.Minute, time.Hour, 0, 0, 0, 0, 0)

	globalCleanupManager.mu.RLock()
	cachesBefore := len(globalCleanupManager.caches)
	globalCleanupManager.mu.RUnlock()

	assert.PanicsWithValue(t, "sharing fell over", func() { _, _ = sm.Put("u", "p") })
	srv.mu.Lock()
	opened := srv.conns[0]
	srv.mu.Unlock()
	assert.True(t, opened.isClosed(), "the connection opened to sign in was left open")

	globalCleanupManager.mu.RLock()
	cachesAfter := len(globalCleanupManager.caches)
	globalCleanupManager.mu.RUnlock()
	assert.Equal(t, cachesBefore, cachesAfter, "the session's cache was left registered after sign-in panicked")
}

// panicsCapabilities is an idlingConnection that panics while its capabilities
// are read after the connection opens.
type panicsCapabilities struct{ *idlingConnection }

func (panicsCapabilities) MessageSizeLimit() (int64, bool) { panic("capabilities fell over") }

// A panic while reading a freshly connected or reconnected provider's
// capabilities closes that connection and does not leave the session holding
// it.
func TestDoMail_APanicReadingCapabilitiesClosesTheConnection(t *testing.T) {
	t.Run("initial connect", func(t *testing.T) {
		var srv idlingServer
		var panics atomic.Bool
		panics.Store(true)
		s := newOwnSession(t, func(username, password string) (provider.MailProvider, error) {
			p, err := srv.dial(username, password)
			if err != nil || !panics.Load() {
				return p, err
			}
			return panicsCapabilities{p.(*idlingConnection)}, nil
		})

		assert.PanicsWithValue(t, "capabilities fell over", func() {
			_ = s.DoMail(func(provider.MailProvider) error { return nil })
		})
		srv.mu.Lock()
		first := srv.conns[0]
		srv.mu.Unlock()
		assert.True(t, first.isClosed(), "the connection whose capability read panicked was left open")

		panics.Store(false)
		var ranOn provider.MailProvider
		require.NoError(t, s.DoMail(func(p provider.MailProvider) error {
			ranOn = p
			return nil
		}))
		srv.mu.Lock()
		require.Len(t, srv.conns, 2, "the next work did not open a fresh connection")
		second := srv.conns[1]
		srv.mu.Unlock()
		assert.Equal(t, provider.MailProvider(second), ranOn, "the next work did not open a fresh connection")
	})

	t.Run("reconnect", func(t *testing.T) {
		var srv idlingServer
		s := newOwnSession(t, func(username, password string) (provider.MailProvider, error) {
			p, err := srv.dial(username, password)
			if err != nil {
				return nil, err
			}
			if srv.dialled() == 2 {
				return panicsCapabilities{p.(*idlingConnection)}, nil
			}
			return p, nil
		})
		require.NoError(t, s.DoMail(func(provider.MailProvider) error { return nil }))

		assert.PanicsWithValue(t, "capabilities fell over", func() {
			_ = s.DoMail(func(provider.MailProvider) error { return &disconnectedErr{} })
		})
		srv.mu.Lock()
		reconnected := srv.conns[1]
		srv.mu.Unlock()
		assert.True(t, reconnected.isClosed(), "the reconnected connection whose capability read panicked was left open")

		var ranOn provider.MailProvider
		require.NoError(t, s.DoMail(func(p provider.MailProvider) error {
			ranOn = p
			return nil
		}))
		srv.mu.Lock()
		require.Len(t, srv.conns, 3, "the next work did not open a fresh connection")
		third := srv.conns[2]
		srv.mu.Unlock()
		assert.Equal(t, provider.MailProvider(third), ranOn, "the next work did not open a fresh connection")
	})
}

type disconnectedErr struct{}

func (*disconnectedErr) Error() string   { return "connection reset by peer" }
func (*disconnectedErr) Timeout() bool   { return false }
func (*disconnectedErr) Temporary() bool { return false }

// panicsOnClose wraps an idlingConnection whose Close panics.
type panicsOnClose struct{ *idlingConnection }

func (panicsOnClose) Close() error { panic("close fell over") }

// A panic closing the old connection during a password change keeps the
// already-verified new connection on the session rather than leaking it open.
func TestUpdatePassword_APanicClosingOldConnectionKeepsTheNewOne(t *testing.T) {
	var srv idlingServer
	s := newOwnSession(t, func(username, password string) (provider.MailProvider, error) {
		p, err := srv.dial(username, password)
		if err != nil {
			return nil, err
		}
		if srv.dialled() == 1 {
			return panicsOnClose{p.(*idlingConnection)}, nil
		}
		return p, nil
	})
	require.NoError(t, s.DoMail(func(provider.MailProvider) error { return nil }))

	assert.PanicsWithValue(t, "close fell over", func() { _ = s.manager.UpdatePassword(s, "new") })
	srv.mu.Lock()
	checked := srv.conns[1]
	srv.mu.Unlock()
	assert.Equal(t, "new", s.password, "the session did not adopt the new password")

	var ranOn provider.MailProvider
	require.NoError(t, s.DoMail(func(p provider.MailProvider) error {
		ranOn = p
		return nil
	}))
	assert.Equal(t, provider.MailProvider(checked), ranOn, "the verified new connection was leaked instead of kept on the session")
}

// A panic in a step after the mail server has opened the connection a new
// password was checked on closes that connection, and leaves the session as
// it was: on its own connection, which stays open, with the password it had.
func TestUpdatePassword_APanicAfterTheConnectionOpensLeavesTheSessionAsItWas(t *testing.T) {
	var srv idlingServer
	var panics atomic.Bool
	s := newOwnSession(t, func(username, password string) (provider.MailProvider, error) {
		p, err := srv.dial(username, password)
		if err != nil || !panics.Load() {
			return p, err
		}
		return panicsSharing{p.(*idlingConnection)}, nil
	})
	require.NoError(t, s.DoMail(func(provider.MailProvider) error { return nil }))

	panics.Store(true)
	assert.PanicsWithValue(t, "sharing fell over", func() { _ = s.manager.UpdatePassword(s, "new") })
	srv.mu.Lock()
	own, checked := srv.conns[0], srv.conns[1]
	srv.mu.Unlock()
	assert.True(t, checked.isClosed(), "the connection the new password was checked on was left open")
	assert.False(t, own.isClosed(), "the session's own connection was closed")
	assert.Equal(t, "p", s.password, "the session took the new password")

	var ranOn provider.MailProvider
	require.NoError(t, s.DoMail(func(p provider.MailProvider) error {
		ranOn = p
		return nil
	}))
	assert.Equal(t, provider.MailProvider(own), ranOn, "the session's work did not run on its own connection")
	assert.Equal(t, 2, srv.dialled(), "the session opened another connection")
}
