package alps

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/providertest"
	"github.com/stretchr/testify/assert"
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
