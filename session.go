package alps

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"iter"
	"maps"
	"mime/multipart"
	"net"
	"net/http"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/emersion/go-sasl"
	"github.com/fernet/fernet-go"
	"github.com/google/uuid"
	"github.com/migadu/alps/internal/safego"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-smtp"
)

const defaultSessionDuration = 30 * time.Minute

// How long a session may live no matter how much it is used, when
// AbsoluteSessionDuration is not configured.
//
// The idle window alone bounds nothing: every request resets it, and this app's
// own front end pings /session every five minutes while a tab is open. So a
// token that has been captured and is being kept warm never expires, and the
// user is never asked to authenticate again. A mail tab is the extreme
// long-lived tab, which is why the idle window is generous — and exactly why it
// needs a ceiling that use cannot push back.
const defaultAbsoluteSessionDuration = 7 * 24 * time.Hour

// isNetworkError checks if an error is a network connection error
func isNetworkError(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
		return true
	}
	errStr := err.Error()
	return strings.Contains(errStr, "use of closed network connection") ||
		strings.Contains(errStr, "connection reset") ||
		strings.Contains(errStr, "broken pipe")
}

// connectionLost reports whether err, the error of an operation on p, means
// p's connection is gone and another is to be opened: err says so, or p does.
// p's own word is the one to go by when err carries the connection's end as
// text alone, wrapped with %v, as most IMAP commands' errors do.
func connectionLost(p provider.MailProvider, err error) bool {
	if err == nil {
		return false
	}
	if isNetworkError(err) {
		return true
	}
	r, ok := p.(provider.ConnectionReporter)
	return ok && r.ConnectionLost()
}

// generateToken creates a cryptographically secure random session token.
// Token space: 32 bytes = 256 bits = 2^256 possible values (~1.16 × 10^77)
// Collision probability: With 1 billion active sessions, probability < 10^-60
func generateToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.URLEncoding.EncodeToString(b), nil
}

// sessionLogID names a session in the log. The token is the bearer credential
// and never goes there; a hash of it ties one session's lines together without
// giving any of it away.
func sessionLogID(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:6])
}

var (
	ErrSessionExpired      = errors.New("session expired")
	ErrAttachmentCacheSize = errors.New("Attachments on session exceed maximum file size")
	// ErrMailProviderUnavailable marks errors where the session's mail provider
	// connection could not be (re-)established. handleError treats it as a signal
	// to report a temporary outage while keeping the sign-in, unless the cause
	// is an AuthError that refuses the stored credentials.
	ErrMailProviderUnavailable = errors.New("mail provider unavailable")
)

// Session is an active user session. It may also hold a mail provider connection.
//
// The session's password is not available to plugins. Plugins should use the
// session helpers to authenticate outgoing connections, for instance DoSMTP.
type Session struct {
	domain             domainState
	manager            *SessionManager
	messageSizeLocker  sync.Mutex
	smtpSizeChecked    time.Time
	smtpMessageLimit   int64
	username, password string
	address            string // see Address
	token              string
	id                 string    // names the session in the log, see sessionLogID
	created            time.Time // when this in-memory session was opened
	signedIn           time.Time // original password sign-in across restores and switches
	factorID           string    // enrolled factors at the time this session opened
	closed             chan struct{}
	done               chan struct{} // closed after the timeout goroutine tears down
	pings              chan struct{}
	durationUpdate     chan time.Duration
	notice             string
	duration           time.Duration // Effective idle window for this user

	// Whether this session has given the account's second factor, and whether
	// it must before it goes on. Atomic, because requires2FA can be set by a
	// request of another session: see RequireSecondFactor.
	authenticated2FA atomic.Bool
	requires2FA      atomic.Bool

	// When this session last read, from the server, whether the account has a
	// key, on the manager's clock; whether one of its requests is reading it
	// now; and whether another node has said since that the account enrolled
	// one. See needsSecondFactor.
	secondFactorReadAt  atomic.Pointer[time.Time]
	secondFactorReading atomic.Bool
	secondFactorNews    atomic.Bool

	// The wall-clock instant past which this session ends no matter how much it
	// is used. Fixed at login and never moved — see SessionManager's
	// absoluteSessionDuration for why an idle window alone is not enough.
	absoluteDeadline time.Time

	providerLocker sync.Mutex
	provider       provider.MailProvider // protected by locker, can be nil
	providerEnded  bool                  // teardown has run; protected by providerLocker

	// The session's second connection, for mail work the user is not waiting
	// for: see DoBackgroundMail.
	background backgroundConnection

	// The watches of the Inbox its pages hold, and the IDLE that serves them:
	// see WatchInbox.
	push inboxPush

	// How many connections the session has given up on that are not closed
	// yet: see giveUpConnection.
	givenUp atomic.Int32

	// The store entries the session's connection has read or written, as the
	// JSON the store holds them in, and nil for one it found missing, when the
	// connection's store keeps such copies itself: see sessionStore. Changed
	// only with providerLocker held as well, so that they change in the order
	// the connection read and wrote them.
	storeEntriesLocker sync.RWMutex
	storeEntries       map[string]json.RawMessage // protected by storeEntriesLocker

	// The account's saved DAV connections as last read: see davConnection.
	davRecordsLocker sync.Mutex
	davRecords       map[string]davCachedRecord // protected by davRecordsLocker

	attachmentsLocker sync.Mutex
	attachments       map[string]*Attachment // protected by attachmentsLocker
	attachmentsGone   bool                   // set by teardown; protected by attachmentsLocker

	// Cache for mail data (mailbox lists, statuses, etc.)
	cache *Cache

	// The authentication verdicts and message previews read on any of the
	// session's connections: see shareVerdicts.
	verdicts provider.VerdictCache
	previews provider.PreviewCache

	memoryDataLock sync.RWMutex
	memoryData     map[string]interface{}

	lastAccess atomic.Int64 // stores unix nano for LRU eviction

	closeOnce    sync.Once // guards close(s.closed)
	teardownOnce sync.Once // guards releasing attachments/provider/cache

	// Why the session was closed, for the line that records its end. Written
	// once, inside closeOnce, and read only after s.closed is.
	endReason string

	// Set once a browser holds the session. Only such a session's end is
	// logged: the ones alps opens for itself, to read a linked account, are not
	// anyone's sign-in.
	issued atomic.Bool
}

type Attachment struct {
	ComposerID string
	File       *multipart.FileHeader
	Form       *multipart.Form
	CreatedAt  time.Time

	// The upload request the file came in, whose files Go keeps in one file
	// on disk (ReadForm writes every file part of a form to one temporary
	// file). Removing it with the first attachment of the request to go took
	// the bytes of all the others, which the session went on holding: a
	// message then failed to send for want of a file the user had not
	// removed. It is removed when the last of them goes.
	upload  *upload
	removed atomic.Bool
}

// upload is one upload request's form, and how many hold its files: each of
// its attachments the session keeps, and the request while it stores them.
type upload struct {
	form *multipart.Form
	held atomic.Int64

	// The manager's set of held uploads, which it is in until the last hold
	// goes. See heldUploadFiles.
	heldIn *heldUploads
}

func (u *upload) release() {
	if u.held.Add(-1) == 0 {
		u.form.RemoveAll()
		if u.heldIn != nil {
			u.heldIn.remove(u)
		}
	}
}

// Remove removes the attachment's bytes from disk, once no other attachment
// from the same upload request holds them. A second call does nothing.
func (a *Attachment) Remove() {
	if !a.removed.CompareAndSwap(false, true) {
		return
	}
	if a.upload == nil {
		if a.Form != nil {
			a.Form.RemoveAll()
		}
		return
	}
	a.upload.release()
}

func (s *Session) ping() {
	s.lastAccess.Store(time.Now().UnixNano())
	select {
	case s.pings <- struct{}{}:
	default:
	}
}

// UpdateDuration dynamically updates the session's timeout duration. The send is
// non-blocking: if the session is already closed, or an update is still pending
// in the single-slot channel, the update is dropped rather than blocking (and
// permanently leaking) the calling request goroutine.
func (s *Session) UpdateDuration(d time.Duration) {
	select {
	case s.durationUpdate <- d:
	case <-s.closed:
	default:
	}
}

// Username returns the session's username.
func (s *Session) Username() string {
	return s.username
}

// Address returns the user's email address, worked out once, at sign-in,
// from the mailbox: a master user's login stands for the mailbox they sign
// in to (see Options.MasterLogin). A mailbox with an "@" is its own address.
// One without is a user name, which some IMAP servers sign users in with and
// which the imap and multi providers complete with their default_domain: the
// provider names the address it stands for when it can.
// Otherwise the mailbox is all there is.
func (s *Session) Address() string {
	if s.address == "" {
		return s.username
	}
	return s.address
}

// Password returns the session's password.
func (s *Session) Password() string {
	return s.password
}

// CheckPassword reports whether password is the one this session signed in
// with, for a change that must be confirmed by someone who knows it rather
// than by whoever holds the session.
//
// Both sides are hashed before the constant-time comparison, because
// subtle.ConstantTimeCompare returns at once when the lengths differ, and so
// would tell a guesser the password's length. The password is never sent
// anywhere to be checked, so a check cannot fail for want of a server.
func (s *Session) CheckPassword(password string) bool {
	given := sha256.Sum256([]byte(password))
	held := sha256.Sum256([]byte(s.password))
	return s.password != "" && subtle.ConstantTimeCompare(given[:], held[:]) == 1
}

// Token returns the session's token.
func (s *Session) Token() string {
	return s.token
}

// ID names the session in the log without giving away its token.
func (s *Session) ID() string {
	return s.id
}

// Match the alps_2fa_pending cookie. Requests during verification cannot
// extend this window. A session issued before enrolment has no pending cookie.
const pendingSessionLimit = 5 * time.Minute

func (s *Session) pendingSecondFactor() bool {
	return s.Requires2FA() && !s.IsAuthenticated2FA()
}

// GetSessionDuration returns the effective session duration for this user.
func (s *Session) GetSessionDuration() time.Duration {
	if s.pendingSecondFactor() && (s.duration <= 0 || s.duration > pendingSessionLimit) {
		return pendingSessionLimit
	}
	return s.duration
}

// Cache returns the session's cache.
func (s *Session) Cache() *Cache {
	return s.cache
}

// SetAuthenticated2FA marks this session as having completed 2FA verification.
func (s *Session) SetAuthenticated2FA(authenticated bool) {
	if s.authenticated2FA.Swap(authenticated) != authenticated {
		// Rearm with the account's own idle window after verification.
		s.ping()
	}
}

// IsAuthenticated2FA returns whether this session has completed 2FA verification.
func (s *Session) IsAuthenticated2FA() bool {
	return s.authenticated2FA.Load()
}

// Requires2FA returns whether this session requires 2FA verification.
func (s *Session) Requires2FA() bool {
	return s.requires2FA.Load()
}

// secondFactorRecheckInterval is how often a session that has not given the
// second factor, of an account not known to have a key, reads the account's
// WebAuthn record again while it is being used.
//
// It bounds how long a session opened before the account's first key keeps
// its access on the nodes RequireSecondFactor does not reach. A minute is
// short beside the days such a session could otherwise last, and long enough
// that the read, one small METADATA fetch on the session's own connection,
// costs little beside the mail requests a session in use makes meanwhile. A
// tab left open and unused asks only every five minutes, and reads no oftener.
const secondFactorRecheckInterval = time.Minute

// needsSecondFactor reports whether this session must give the account's
// second factor before it goes on. The auth middleware asks it on every
// request.
//
// Whether the account has a key is read when the session is opened. A session
// that has not given the second factor, of an account that had no key then,
// reads it again from the server, not from its connection's copy, at most once
// every secondFactorRecheckInterval while it is used; once the account has a
// key, the session needs it from then on. A session that has given the second
// factor, or that already needs it, reads nothing. When another node says the
// account has enrolled a key (see readSecondFactorAgain), the next request
// reads at once rather than at the end of the interval.
//
// Only one request of a session reads; its other requests meanwhile go on as
// the session stood, rather than wait on the read. A read that fails says
// nothing either way: the session goes on as it stood, and the next interval
// reads again. A failure here must not sign anyone out.
func (s *Session) needsSecondFactor() bool {
	if s.IsAuthenticated2FA() {
		return false
	}
	if !s.Requires2FA() && s.manager != nil {
		s.recheckSecondFactor()
	}
	return s.Requires2FA() && !s.IsAuthenticated2FA()
}

// secondFactorReadDue reports whether the account's record is to be read
// again: it has not been for an interval, or it never was, or another node
// has said since that the account enrolled a key.
func (s *Session) secondFactorReadDue() bool {
	if s.secondFactorNews.Load() {
		return true
	}
	last := s.secondFactorReadAt.Load()
	return last == nil || s.manager.now().Sub(*last) >= secondFactorRecheckInterval
}

// noteSecondFactorRead records that the account's record was read, or that a
// read was tried, just now.
func (s *Session) noteSecondFactorRead() {
	now := s.manager.now()
	s.secondFactorReadAt.Store(&now)
}

// recheckSecondFactor reads the account's record again when it is due, and
// marks the session as needing the second factor when the account has a key.
func (s *Session) recheckSecondFactor() {
	if !s.secondFactorReadDue() {
		return
	}
	if !s.secondFactorReading.CompareAndSwap(false, true) {
		return // another request of this session is reading it
	}
	defer s.secondFactorReading.Store(false)
	// Read by a request that finished while this one got here.
	if !s.secondFactorReadDue() {
		return
	}
	// Cleared before the read, so that news arriving during it is read again.
	s.secondFactorNews.Store(false)

	enabled, err := s.webAuthnEnabled()
	s.noteSecondFactorRead()
	if err != nil {
		s.manager.logger.Debugf("Second factor: could not read whether %s has a security key, reading again in %v: %v",
			s.username, secondFactorRecheckInterval, err)
		return
	}
	if enabled {
		s.requires2FA.Store(true)
	}
}

// connect opens a connection to the mail server for the session, which keeps
// its verdicts in the session's cache: see shareVerdicts. A panic while it
// does closes the connection (see closeIfPanics).
func (s *Session) connect() (provider.MailProvider, error) {
	p, err := s.manager.connectProvider(s.username, s.password)
	if err == nil {
		closeIfPanics(p, func() { s.shareVerdicts(p) })
	}
	return p, err
}

// closeIfPanics runs step, a step after p was opened, and closes p when step
// panics. Nobody else could: the caller that would have closed it never gets
// it, and it would stay signed in on the mail server, another with each try
// again. The panic goes on, with its stack, to whoever recovers from it.
func closeIfPanics(p provider.MailProvider, step func()) {
	done := false
	defer func() {
		if !done {
			closeAfterPanic(p)
		}
	}()
	step()
	done = true
}

// shareVerdicts has p, a connection the session has just opened, keep the
// verdicts it reads in the session's cache. They were each connection's own,
// and a session does not keep one connection for good: it opens another when
// the mail server drops it, and when it gives up on one a request left busy.
// Each new one read every verdict again, from each stored message, while the
// user's requests waited behind it. Message previews are shared the same way,
// so one read on the background connection answers the next listing.
func (s *Session) shareVerdicts(p provider.MailProvider) {
	if vs, ok := p.(provider.VerdictSharer); ok {
		vs.ShareVerdicts(&s.verdicts)
	}
	if ps, ok := p.(provider.PreviewSharer); ok {
		ps.SharePreviews(&s.previews)
	}
}

// DoMail executes a mail operation using the provider. The provider can only
// be used from inside f.
func (s *Session) DoMail(f func(provider.MailProvider) error) error {
	return s.DoMailWithContext(context.Background(), f)
}

// DoMailWithContext executes a mail operation for a request whose context is
// ctx.
//
// A request given up on (the browser timed out, or the page went away) while
// it waited for the connection, or while the connection was opened for it,
// does no mail work: no one will read the answer, and the requests queued
// behind it would wait for it. One given up on while its operation runs lets
// the operation finish, and the connection stays open: see runMail. Mail work
// that ends something already done elsewhere, such as filing a message the
// SMTP server has taken, is not the request's to give up: it runs with
// FinishMail.
func (s *Session) DoMailWithContext(ctx context.Context, f func(provider.MailProvider) error) error {
	return s.doMail(ctx, f, true, true)
}

// DoMailOnceWithContext is DoMailWithContext without retrying f after a
// connection error. A mutation may have succeeded before its reply was lost;
// repeating a copy, for example, would file another copy. The failed connection
// is still closed, so the next operation can establish a fresh one.
func (s *Session) DoMailOnceWithContext(ctx context.Context, f func(provider.MailProvider) error) error {
	return s.doMail(ctx, f, true, false)
}

// FinishMail is DoMailWithContext for mail work that finishes something
// already done elsewhere, such as filing a message the SMTP server has taken.
// It runs even when its request was given up on before its turn, and after a
// network error it is tried again on a new connection as if the request still
// waited. Once its request is given up on, it holds the connection no longer
// than any other operation whose request was given up on (see runMail). Run
// with DoMail, which never gives up, an operation on a connection that no
// longer answers would hold every request of the session for good, where the
// browser giving up used to let that connection go.
func (s *Session) FinishMail(ctx context.Context, f func(provider.MailProvider) error) error {
	return s.doMail(ctx, f, false, true)
}

// doMail runs f on the session's connection for DoMailWithContext, and for
// FinishMail when mayGiveUp is false. mayRetry permits replay after a network error.
func (s *Session) doMail(ctx context.Context, f func(provider.MailProvider) error, mayGiveUp, mayRetry bool) error {
	s.providerLocker.Lock()
	defer s.doneWithProvider()

	if err := ctx.Err(); err != nil && mayGiveUp {
		return fmt.Errorf("context cancelled: %w", err)
	}

	if s.provider == nil {
		var (
			p   provider.MailProvider
			err error
		)
		// The session's background connection, when it holds one that is
		// idle, rather than another: see takeIdleBackground.
		if p = s.takeIdleBackground(); p == nil {
			p, err = s.connect()
		}
		if err != nil && atConnectionLimit(err) {
			// At the account's connection limit, the background connection
			// instead, once the operation running on it has returned: see
			// reclaimBackground.
			var waitErr error
			if p, waitErr = s.reclaimBackground(ctx, !mayGiveUp); waitErr != nil {
				s.forgetStoreEntries()
				return fmt.Errorf("context cancelled: %w", waitErr)
			}
			if p != nil {
				err = nil
			}
		}
		s.forgetStoreEntries()
		if err != nil {
			s.closeForMailConnectError(err)
			// Wrap with %w so errors.As can still recover an AuthError (bad
			// credentials), and join the sentinel so handleError tells the
			// page the mail server is unavailable rather than answering 500.
			return fmt.Errorf("failed to connect to mail provider: %w", errors.Join(ErrMailProviderUnavailable, err))
		}
		closeIfPanics(p, func() { s.noteProviderCapabilities(p) })
		s.provider = p
	}

	// Given up on while the connection was opened for it, a request does no
	// mail work either. The connection stays open for the next one.
	if err := ctx.Err(); err != nil && mayGiveUp {
		return fmt.Errorf("context cancelled: %w", err)
	}

	err := s.runMail(ctx, f, "IMAP operation")
	if s.dropAfterPanic(err) {
		return err
	}

	// A failed connection is closed. Replay is allowed only for operations
	// whose caller permits it.
	if connectionLost(s.provider, err) {
		s.provider.Close()
		s.provider = nil
		// A mutation is not replayed, nor work whose request is gone.
		// The next request can connect.
		if !mayRetry || (ctx.Err() != nil && mayGiveUp) {
			return err
		}

		var (
			p     provider.MailProvider
			reErr error
		)
		p, reErr = s.connect()
		if reErr != nil && atConnectionLimit(reErr) {
			// A server that will not let the account open another connection
			// still answers on the background one the session holds, once the
			// operation running on it has returned. Not a server that refused
			// the password, nor one that could not be reached: the session
			// ends then, as it did before it had one.
			var waitErr error
			if p, waitErr = s.reclaimBackground(ctx, !mayGiveUp); waitErr != nil {
				s.forgetStoreEntries()
				return fmt.Errorf("context cancelled: %w", waitErr)
			}
			if p != nil {
				reErr = nil
			}
		}
		s.forgetStoreEntries()
		if reErr != nil {
			s.closeForMailConnectError(reErr)
			return fmt.Errorf("failed to re-connect to mail provider: %w", errors.Join(ErrMailProviderUnavailable, reErr))
		}
		closeIfPanics(p, func() { s.noteProviderCapabilities(p) })
		s.provider = p

		err = s.runMail(ctx, f, "IMAP operation (retry)")
		s.dropAfterPanic(err)
	}

	return err
}

// dropAfterPanic closes the session's connection when err is a panic under
// work on it, and reports whether it did. The panic may have left a command
// of the work half read, whose answers would reach the next work: the next
// opens another connection. The work is not run again, as what panicked once
// would panic again. The panic is logged with its stack here, whether it
// happened in the work or on a goroutine of the provider's, which raises it
// again in the work that waits for it (see safego.Raise). The caller holds
// providerLocker.
func (s *Session) dropAfterPanic(err error) bool {
	p := panicOf(err)
	if p == nil {
		return false
	}
	s.manager.logPanic(p)
	if s.provider == nil {
		return false
	}
	closeAfterPanic(s.provider)
	s.provider = nil
	return true
}

// closeAfterPanic closes p, a connection a panic left in a state nobody
// knows: at once where the provider can, as an answer to its LOGOUT may never
// come (see provider.Disconnecter).
func closeAfterPanic(p provider.MailProvider) {
	if d, ok := p.(provider.Disconnecter); ok {
		d.Disconnect()
		return
	}
	p.Close()
}

// closeForMailConnectError records the reason when credentials are refused.
func (s *Session) closeForMailConnectError(err error) {
	var authErr provider.AuthError
	if errors.As(err, &authErr) {
		s.CloseWithReason("auth-error")
	} else {
		s.CloseWithReason("mail-server-unavailable")
	}
}

// doneWithProvider releases the connection lock after an operation. A request
// may already hold this session when it ends, and use it after teardown. Its
// work, including FinishMail for mail already sent or an accepted password
// change, still finishes, but teardownOnce will not close a new connection.
func (s *Session) doneWithProvider() {
	defer s.providerLocker.Unlock()
	ended := s.providerEnded
	select {
	case <-s.closed:
		ended = true
	default:
	}
	if ended && s.provider != nil {
		s.provider.Close()
		s.provider = nil
	}
}

// noteProviderCapabilities records advertised message limits and threading. Without a saved
// threading preference that decides whether a listing is threaded, and the
// listing's cached pages are named by it.
func (s *Session) noteProviderCapabilities(p provider.MailProvider) {
	if limits, ok := p.(interface{ MessageSizeLimit() (int64, bool) }); ok {
		size, known := limits.MessageSizeLimit()
		s.SetData("appendMessageLimit", advertisedMessageLimit{size, known})
	} else {
		s.SetData("appendMessageLimit", advertisedMessageLimit{})
	}

	type threadCapable interface {
		HasThreadCapability() bool
	}
	if tc, ok := p.(threadCapable); ok {
		s.SetData("hasThreadCapability", tc.HasThreadCapability())
	}
}

// abandonedOperationWait is how long a mail operation whose request was given
// up on may go on holding the session's connection.
//
// A request is given up on when the browser stops waiting for it (after 25
// seconds), or when the page goes away. Neither says anything about the
// connection, and closing it cost the next request a new connection and
// sign-in, and everything the old one had learned: its cache of the store,
// the verdicts and dates it had read. So the operation is let finish, and the
// connection kept. But one that does not finish, on a connection that no
// longer answers, would hold the session's every request; past this wait the
// connection is let go as it used to be.
const abandonedOperationWait = 10 * time.Second

// runMail runs f on the session's connection, waits for it and returns what
// it returned. The caller holds providerLocker.
//
// When ctx is done first, it waits on for up to abandonedOperationWait. If f
// has not returned by then, the connection is let go: it is closed once f
// returns, never while a command of f's is still in flight on it, and the next
// request opens another.
func (s *Session) runMail(ctx context.Context, f func(provider.MailProvider) error, what string) error {
	// done is buffered, so f's send never blocks once runMail has returned.
	done := make(chan error, 1)
	go func(p provider.MailProvider) {
		defer func() {
			if r := recover(); r != nil {
				done <- safego.Recovered(what, r)
			}
		}()
		done <- f(p)
	}(s.provider)

	select {
	case err := <-done:
		return err
	case <-ctx.Done():
	}

	wait := time.NewTimer(s.manager.abandonedWait)
	defer wait.Stop()
	select {
	case err := <-done:
		return err
	case <-wait.C:
		s.giveUpConnection(s.provider, done)
		s.provider = nil
		return fmt.Errorf("context cancelled: %w", ctx.Err())
	}
}

// smtpMaxAttempts is the number of times DoSMTP tries an operation before
// giving up. The SMTP relay is trusted, so transient failures (connection
// drops, temporary 4xx responses) are worth retrying.
const smtpMaxAttempts = 3

// DoSMTP executes an SMTP operation on this session. The SMTP client can only
// be used from inside f.
//
// A failed attempt is made again, on a fresh connection, only when its
// failure may pass: a failed connection, or a temporary (4xx) reply. Any
// other failure is returned at once, as another attempt would meet it again:
// bad credentials, a permanent (5xx) reply, or an error of f's own, such as an
// address it cannot parse. DoSMTP sees only what f wraps (with %w) of a
// failure, so f must not wrap a failed connection once the server may have
// what f sent: sent again, it would arrive twice. f must be safe to call more
// than once.
func (s *Session) DoSMTP(f func(*smtp.Client) error) error {
	var err error
	for attempt := 1; attempt <= smtpMaxAttempts; attempt++ {
		err = s.doSMTP(f)
		if err == nil || !smtpMayPass(err) {
			return err
		}

		if attempt < smtpMaxAttempts {
			time.Sleep(time.Duration(attempt) * time.Second)
		}
	}
	return fmt.Errorf("SMTP operation failed after %d attempts: %w", smtpMaxAttempts, err)
}

// smtpMayPass reports whether a failed SMTP attempt may pass when it is made
// again. Re-dialing will not fix bad credentials, whatever the reply to them.
func smtpMayPass(err error) bool {
	var authErr provider.AuthError
	if errors.As(err, &authErr) {
		return false
	}
	var smtpErr *smtp.SMTPError
	if errors.As(err, &smtpErr) {
		return smtpErr.Temporary()
	}
	var netErr net.Error
	return errors.As(err, &netErr) || errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF)
}

// doSMTP performs a single SMTP attempt: dial, authenticate, run f, quit.
func (s *Session) doSMTP(f func(*smtp.Client) error) error {
	c, err := s.manager.dialSMTP(s.username)
	if err != nil {
		return err
	}
	defer func() {
		defer c.Close()
		// A refusal can leave a usable SMTP connection. End it politely on
		// every exit path, but keep cleanup short and preserve the attempt's
		// result even if QUIT fails or the connection is already gone.
		if c.CommandTimeout <= 0 || c.CommandTimeout > time.Second {
			c.CommandTimeout = time.Second
		}
		if err := c.Quit(); err != nil {
			s.manager.logger.Debugf("SMTP QUIT failed while closing the connection: %v", err)
		}
	}()

	// Auth would read the server's greeting and say EHLO first, and its
	// error would not tell their failures from a refusal of the
	// credentials: a busy server's 421, or a connection lost before AUTH,
	// was taken for a bad password, and not tried again. Hello says EHLO
	// as the client would, under the name it gives by default.
	if err := c.Hello("localhost"); err != nil {
		return err
	}

	// Only the server's reply to AUTH refuses the credentials. A connection
	// lost during the exchange is a failed connection like any other.
	auth := sasl.NewPlainClient("", s.username, s.password)
	if err := c.Auth(auth); err != nil {
		var smtpErr *smtp.SMTPError
		if errors.As(err, &smtpErr) {
			// The browser is told only that the send was forbidden, so the
			// server's reason is kept here, for whoever runs the servers.
			s.manager.logger.Warnf("SMTP refused the sign-in of %s: %v", s.username, err)
			return provider.AuthError{Cause: err}
		}
		return err
	}

	if err := f(c); err != nil {
		return err
	}

	return nil
}

// SetHTTPBasicAuth adds an Authorization header field to the request with
// this session's credentials.
func (s *Session) SetHTTPBasicAuth(req *http.Request) {
	// TODO: find a way to make it harder for plugins to steal credentials
	req.SetBasicAuth(s.username, s.password)
}

// teardown releases every resource the session owns: composer attachments (and
// their global-budget accounting), the mail provider connection, and the cache.
// It is idempotent and safe to call from multiple goroutines — only the first
// call does the work — so every exit path (logout, eviction, natural expiry)
// can call it without risking a double free or a leaked resource. Previously
// each exit path cleaned up a different subset, which is how expiring sessions
// leaked their attachments and permanently inflated the global budget.
//
// Each step recovers on its own, and lets go of its lock by a defer: a panic
// in one leaves neither the steps after it undone nor a lock held, which
// every later request of the session would wait on for ever.
func (s *Session) teardown() {
	s.teardownOnce.Do(func() {
		// First, so that the pages' event streams end with the session, not
		// once the work in flight on its connection has returned.
		s.teardownStep("ending the session's event streams", s.push.end)
		s.teardownStep("removing the session's attachments", s.removeAttachments)
		s.teardownStep("closing the session's connection", s.endProvider)
		s.teardownStep("closing the session's background connection", func() { s.letGoOfBackground(true) })
		s.teardownStep("closing the session's cache", func() {
			if s.cache != nil {
				s.cache.Close()
			}
		})
	})
}

// teardownStep runs a step of teardown, and logs a panic in it.
func (s *Session) teardownStep(what string, step func()) {
	defer func() {
		if r := recover(); r != nil {
			s.manager.logPanic(safego.Recovered(what, r))
		}
	}()
	step()
}

// removeAttachments removes the session's attachments, and takes no more.
func (s *Session) removeAttachments() {
	s.attachmentsLocker.Lock()
	defer s.attachmentsLocker.Unlock()
	s.attachmentsGone = true
	attachments := s.attachments
	s.attachments = make(map[string]*Attachment)
	for _, f := range attachments {
		s.manager.globalAttachmentSize.Add(-f.File.Size)
		s.teardownStep("removing an attachment of the session", f.Remove)
	}
}

// endProvider closes the session's connection, and has a request still
// holding the session close any it opens after (see doneWithProvider).
func (s *Session) endProvider() {
	s.providerLocker.Lock()
	defer s.providerLocker.Unlock()
	s.providerEnded = true
	p := s.provider
	s.provider = nil
	if p != nil {
		p.Close()
	}
}

// Close destroys the session. This can be used to log the user out. It signals
// the timeout goroutine to exit, which then runs teardown() to release the
// session's resources. Teardown is deliberately left to the goroutine (which
// runs it before taking sm.locker) so that closing the provider — potentially
// blocking on an in-flight mail operation — never happens while a caller holds
// sm.locker (e.g. eviction), which would stall every other session. Close is
// safe to call more than once and from multiple goroutines concurrently.
func (s *Session) Close() {
	s.CloseWithReason("closed")
}

// CloseWithReason is Close, saying why for the line that records the session's
// end. Only the first close's reason counts.
func (s *Session) CloseWithReason(reason string) {
	s.closeOnce.Do(func() {
		s.endReason = reason
		close(s.closed)
	})
}

// MaxAttachmentSize is the per-composer attachment budget in bytes, after
// defaults have been applied. Exposed so the HTTP layer can bound the REQUEST
// as well as what it keeps: PutAttachment can only refuse an upload that has
// already been read to disk.
func (sm *SessionManager) MaxAttachmentSize() int64 {
	return sm.maxAttachmentSize
}

// Puts an attachment and returns a generated UUID
//
// form holds the one file in; a request of several files is stored with
// PutAttachments, so that its files are removed only when the last goes.
func (s *Session) PutAttachment(composerID string, in *multipart.FileHeader,
	form *multipart.Form) (string, error) {
	ids, err := s.putAttachments(composerID, []*multipart.FileHeader{in}, form)
	if err != nil {
		return "", err
	}
	return ids[0], nil
}

// PutAttachments keeps the files of one upload request, form's
// "attachments", and answers their ids in the same order.
//
// The request is stored whole or not at all. The ids of the files stored
// before one was refused are never answered, so nothing would remove them,
// and they went on counting against the budget, their bytes removed with
// the refused request's.
func (s *Session) PutAttachments(composerID string, form *multipart.Form) ([]string, error) {
	return s.putAttachments(composerID, form.File["attachments"], form)
}

func (s *Session) putAttachments(composerID string, files []*multipart.FileHeader, form *multipart.Form) ([]string, error) {
	up := &upload{form: form}
	// The request's own hold, while it stores the files: an attachment of it
	// evicted meanwhile does not take the bytes the next one is stored with.
	up.held.Store(1)
	s.manager.uploads.add(up)
	defer up.release()

	// Refuse a request whose session has already ended before making room
	// for it in the shared cache. putAttachment checks again under the
	// lock in case teardown runs while the upload is being stored.
	s.attachmentsLocker.Lock()
	gone := s.attachmentsGone
	s.attachmentsLocker.Unlock()
	if gone {
		return nil, ErrSessionExpired
	}

	// All files must fit together. Otherwise storing a later file can
	// evict an earlier one from this request and answer an unusable UUID.
	// Subtraction also avoids overflowing the total for an oversized batch.
	perComposerLimit := s.KnownAttachmentSizeLimit()
	var total int64
	for _, fh := range files {
		for _, limit := range []int64{perComposerLimit, s.manager.maxSessionAttachmentSize, s.manager.maxGlobalAttachmentSize} {
			if fh.Size > limit-total {
				return nil, ErrAttachmentCacheSize
			}
		}
		total += fh.Size
	}

	ids := make([]string, 0, len(files))
	for _, fh := range files {
		id, err := s.putAttachment(composerID, fh, form, up)
		if err != nil {
			for _, stored := range ids {
				if a := s.PopAttachment(stored); a != nil {
					a.Remove()
				}
			}
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func (s *Session) putAttachment(composerID string, in *multipart.FileHeader,
	form *multipart.Form, up *upload) (string, error) {

	perComposerLimit := s.KnownAttachmentSizeLimit()

	// Try to reserve global budget
	for {
		currentGlobal := s.manager.globalAttachmentSize.Load()
		if currentGlobal+in.Size > s.manager.maxGlobalAttachmentSize {
			if !s.manager.evictOldestAttachment() {
				return "", ErrAttachmentCacheSize
			}
			continue
		}
		if s.manager.globalAttachmentSize.CompareAndSwap(currentGlobal, currentGlobal+in.Size) {
			break
		}
	}

	id := uuid.New()
	s.attachmentsLocker.Lock()
	defer s.attachmentsLocker.Unlock()

	// The upload streamed to disk before it got here, outside this lock, and
	// the session may have ended meanwhile. Kept, it would be held by a
	// session nobody can use, its file on disk and its size counted against
	// every session's budget for good: teardown has already run. Its file is
	// removed with the request's hold.
	if s.attachmentsGone {
		s.manager.globalAttachmentSize.Add(-in.Size) // rollback global reservation
		return "", ErrSessionExpired
	}

	var composerSize int64
	var sessionSize int64
	for {
		composerSize = 0
		sessionSize = 0
		var oldestID string
		var oldestTime time.Time

		for id, a := range s.attachments {
			sessionSize += a.File.Size
			if a.ComposerID == composerID {
				composerSize += a.File.Size
			}
			if oldestTime.IsZero() || a.CreatedAt.Before(oldestTime) {
				oldestTime = a.CreatedAt
				oldestID = id
			}
		}

		if composerSize+in.Size > perComposerLimit {
			s.manager.globalAttachmentSize.Add(-in.Size) // rollback global reservation
			return "", ErrAttachmentCacheSize
		}

		if sessionSize+in.Size > s.manager.maxSessionAttachmentSize {
			if oldestID != "" {
				a := s.attachments[oldestID]
				delete(s.attachments, oldestID)
				a.Remove()
				s.manager.globalAttachmentSize.Add(-a.File.Size)
				continue
			} else {
				s.manager.globalAttachmentSize.Add(-in.Size) // rollback global reservation
				return "", ErrAttachmentCacheSize
			}
		}

		break
	}

	up.held.Add(1)
	s.attachments[id.String()] = &Attachment{
		ComposerID: composerID,
		File:       in,
		Form:       form,
		CreatedAt:  time.Now(),
		upload:     up,
	}
	return id.String(), nil
}

// Removes an attachment from the session. Returns nil if there was no such
// attachment.
func (s *Session) PopAttachment(uuid string) *Attachment {
	s.attachmentsLocker.Lock()
	defer s.attachmentsLocker.Unlock()

	a, ok := s.attachments[uuid]
	if !ok {
		return nil
	}
	delete(s.attachments, uuid)
	s.manager.globalAttachmentSize.Add(-a.File.Size)

	return a
}

// ReturnAttachment gives back, under its id, an attachment a request took
// with PopAttachment and did not use up, as when the message it was for could
// not be stored or sent: it is there for the next try. If the session has
// ended meanwhile, its file is removed instead, as the session's own were.
func (s *Session) ReturnAttachment(uuid string, a *Attachment) {
	s.attachmentsLocker.Lock()
	defer s.attachmentsLocker.Unlock()
	if s.attachmentsGone {
		a.Remove()
		return
	}
	s.attachments[uuid] = a
	s.manager.globalAttachmentSize.Add(a.File.Size)
}

// GetAttachment returns an attachment from the session without removing it.
// Returns nil if there was no such attachment.
func (s *Session) GetAttachment(uuid string) *Attachment {
	s.attachmentsLocker.Lock()
	defer s.attachmentsLocker.Unlock()

	a, ok := s.attachments[uuid]
	if !ok {
		return nil
	}
	return a
}

func (s *Session) PutNotice(n string) {
	s.notice = n
}

func (s *Session) PopNotice() string {
	n := s.notice
	s.notice = ""
	return n
}

// sessionStore is the store of the session's account, read and written on the
// session's connection. When the connection's store keeps a copy of each entry
// it has read or written, as the IMAP store does, the session keeps the same
// copy, and Get answers from it without the connection.
//
// Every listing and every message opened reads the settings. Each read waited
// for the connection, behind whatever it was doing, such as building a
// conversation, searching across folders or saving a draft, and opened a new
// one if it had been closed, only for the connection to answer from its own
// copy.
//
// What the session keeps changes with the connection's own copy of the entry,
// and lasts until the session connects again, when the new connection starts
// without one: GetFresh reads past both, a read that fails leaves neither, and
// both change with every write the connection makes. An entry found missing is
// kept as missing for as long, so a read that must see what another session
// wrote since reads fresh. A store that keeps no copy, such as the maildir
// store, which reads its file every time, is read on the connection every
// time, as before.
type sessionStore struct {
	session *Session
}

func (ss *sessionStore) Get(key string, out interface{}) error {
	if raw, ok := ss.session.storeEntry(key); ok {
		return decodeStoreEntry(key, raw, out)
	}
	return ss.read(key, out, provider.Store.Get)
}

func (ss *sessionStore) GetFresh(key string, out interface{}) error {
	return ss.read(key, out, provider.GetFresh)
}

// read reads key from the connection's store with get into out. From a store
// that keeps copies, the entry is read whole, as the JSON the store holds,
// whatever part of it out has room for, and kept: the next reader may want
// another part of it.
func (ss *sessionStore) read(key string, out interface{}, get func(provider.Store, string, interface{}) error) error {
	var raw json.RawMessage
	kept := false
	err := ss.session.DoMailWithContext(context.Background(), func(p provider.MailProvider) error {
		store, err := p.GetStore()
		if err != nil {
			return err
		}
		if !keepsCopies(store) {
			return get(store, key, out)
		}
		kept = true
		err = get(store, key, &raw)
		switch {
		case err == nil:
			ss.session.keepStoreEntry(key, raw)
		case errors.Is(err, provider.ErrNoStoreEntry):
			ss.session.keepStoreEntry(key, nil)
		default:
			// The connection's store may have dropped its own copy, as a fresh
			// read does before it asks, and will ask again; so does the session.
			ss.session.forgetStoreEntry(key)
		}
		return err
	})
	if err != nil || !kept {
		return err
	}
	return decodeStoreEntry(key, raw, out)
}

func (ss *sessionStore) Put(key string, v interface{}) error {
	return ss.put(key, v, ss.session.DoMailWithContext, true)
}

// putOnce must not reconnect and replay a credential or coordination write.
// A lost reply leaves its outcome unknown. The caller must validate a fresh
// version before accepting a recovery code, not infer success from a replay.
func (ss *sessionStore) putOnce(key string, v interface{}) error {
	return ss.put(key, v, ss.session.DoMailOnceWithContext, false)
}

func (ss *sessionStore) put(key string, v interface{}, run func(context.Context, func(provider.MailProvider) error) error, keep bool) error {
	return run(context.Background(), func(p provider.MailProvider) error {
		store, err := p.GetStore()
		if err != nil {
			return err
		}
		put := store.Put
		if !keep {
			if fresh, ok := store.(provider.UncachedStore); ok {
				put = fresh.PutUncached
			}
		}
		if err := put(key, v); err != nil {
			// Whether the server took it is not known; the next read asks.
			ss.session.forgetStoreEntry(key)
			return err
		}
		if !keep {
			ss.session.forgetStoreEntry(key)
			return nil
		}
		if !keepsCopies(store) {
			return nil
		}
		if v == nil {
			ss.session.keepStoreEntry(key, nil)
		} else if raw, err := json.Marshal(v); err == nil {
			ss.session.keepStoreEntry(key, raw)
		} else {
			ss.session.forgetStoreEntry(key)
		}
		return nil
	})
}

// StoreKeepsRecords reports whether what is saved in the account's store is
// still there for the account's next session. It is not on an IMAP server
// without METADATA (see provider.EphemeralStore).
func (s *Session) StoreKeepsRecords() (bool, error) {
	keeps := false
	err := s.DoMailWithContext(context.Background(), func(p provider.MailProvider) error {
		store, err := p.GetStore()
		if err == nil {
			_, ephemeral := store.(provider.EphemeralStore)
			keeps = !ephemeral
		}
		return err
	})
	return keeps, err
}

func (s *Session) SharedWebAuthnAvailable() (bool, error) {
	available := false
	err := s.DoMailWithContext(context.Background(), func(p provider.MailProvider) error {
		store, err := p.GetStore()
		if err == nil {
			_, available = store.(provider.SharedStore)
		}
		return err
	})
	return available, err
}

func (ss *sessionStore) List(prefix string) (map[string]json.RawMessage, error) {
	var entries map[string]json.RawMessage
	err := ss.session.DoMailWithContext(context.Background(), func(p provider.MailProvider) error {
		store, err := p.GetStore()
		if err != nil {
			return err
		}
		shared, ok := store.(provider.SharedStore)
		if !ok {
			return fmt.Errorf("provider has no shared metadata listing")
		}
		entries, err = shared.List(prefix)
		return err
	})
	return entries, err
}

// keepsCopies reports whether store keeps a copy of each entry it has read or
// written, for as long as its connection lasts: a store that can read past its
// copy has one. Only such a store's entries are kept by the session. Any other
// is read where the entries are kept, every time, and a copy of what it read
// would be older than what it reads next.
func keepsCopies(store provider.Store) bool {
	_, ok := store.(provider.FreshStore)
	return ok
}

// decodeStoreEntry decodes an entry the store holds as raw into out. A nil raw
// is an entry that is not there.
func decodeStoreEntry(key string, raw json.RawMessage, out interface{}) error {
	if raw == nil {
		return provider.ErrNoStoreEntry
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("failed to decode store entry %q: %w", key, err)
	}
	return nil
}

// storeEntry returns the session's copy of the store entry key, and whether it
// has one; a nil copy is an entry that is not there.
func (s *Session) storeEntry(key string) (json.RawMessage, bool) {
	s.storeEntriesLocker.RLock()
	defer s.storeEntriesLocker.RUnlock()
	raw, ok := s.storeEntries[key]
	return raw, ok
}

// keepStoreEntry keeps raw as the session's copy of the store entry key, nil
// for one that is not there. The caller holds providerLocker.
func (s *Session) keepStoreEntry(key string, raw json.RawMessage) {
	s.storeEntriesLocker.Lock()
	defer s.storeEntriesLocker.Unlock()
	if s.storeEntries == nil {
		s.storeEntries = make(map[string]json.RawMessage)
	}
	s.storeEntries[key] = raw
}

// forgetStoreEntry drops the session's copy of the store entry key. The
// caller holds providerLocker.
func (s *Session) forgetStoreEntry(key string) {
	s.storeEntriesLocker.Lock()
	defer s.storeEntriesLocker.Unlock()
	delete(s.storeEntries, key)
}

// forgetStoreEntries drops every copy the session keeps, when it connects
// again: the new connection's store has read nothing yet. The caller holds
// providerLocker.
func (s *Session) forgetStoreEntries() {
	s.storeEntriesLocker.Lock()
	defer s.storeEntriesLocker.Unlock()
	s.storeEntries = nil
}

// Store returns a store suitable for storing persistent user data.
func (s *Session) Store() provider.Store {
	return &sessionStore{session: s}
}

type (
	// DialSMTPFunc connects to the upstream SMTP server for a given login.
	// The username decides the submission server when the provider routes it
	// per domain; providers that do not route ignore it.
	DialSMTPFunc func(username string) (*smtp.Client, error)
)

// SessionManager keeps track of active sessions. It connects and re-connects
// to the mail provider as necessary. It prunes expired sessions.
type SessionManager struct {
	connectProviderFunc provider.AuthenticatedProviderFactory
	dialSMTP            DialSMTPFunc
	smtpSizeLimit       func(string) (int64, error)
	logger              Logger
	cacheTTL            time.Duration
	cacheEnabled        bool
	loginKey            *fernet.Key // for encrypting linked account passwords
	// davAllowPrivate lets personal DAV servers use plain HTTP and loopback
	// or private addresses: see Options.DAVAllowPrivateServers.
	davAllowPrivate bool
	// davFreshFor is how long a session answers from the saved DAV
	// connection it last read: see Options.DAVConnectionFreshFor.
	davFreshFor              time.Duration
	sessionDuration          time.Duration
	maxSessionDuration       time.Duration
	absoluteSessionDuration  time.Duration
	maxSessions              int   // Maximum total sessions (0 = unlimited, which a negative max_sessions in the config gives)
	maxSessionsPerUser       int   // Maximum sessions per username (0 = unlimited, which a negative max_sessions_per_user in the config gives)
	maxAttachmentSize        int64 // Max attachment size per composer in bytes
	maxSessionAttachmentSize int64 // Max attachment size per session in bytes
	maxGlobalAttachmentSize  int64 // Max global attachment size in bytes

	globalAttachmentSize atomic.Int64 // Tracks current total attachment size across all sessions

	// The uploads whose files are held, which the temp-file sweep keeps. See
	// heldUploadFiles.
	uploads heldUploads

	// now is the clock that decides when a session reads its account's
	// WebAuthn record again (see needsSecondFactor), so that a test can move
	// it on rather than wait.
	now func() time.Time

	// abandonedWait is abandonedOperationWait, held here so that a test can
	// shorten it rather than wait.
	abandonedWait time.Duration

	// broadcaster reaches the other nodes of a cluster, or is nil when this
	// node is alone. See RequireSecondFactor.
	broadcaster ClusterBroadcaster

	// addresses completes a login that is not an address, or is nil when the
	// provider cannot. See Session.Address.
	addresses provider.AddressResolver

	// masterLogin tells the mailbox of a master user's login from the master
	// user's name. See Session.Address.
	masterLogin provider.MasterLogin

	// Whether sessions do the mail work the user is not waiting for on a
	// background connection, and how long one may go unused before it is
	// closed. See DoBackgroundMail.
	backgroundConnections bool
	backgroundIdle        time.Duration

	// Whether sessions wait on that connection for the mail server's news of
	// the Inbox while a page watches it, and the pauses of that wait. See
	// Session.WatchInbox.
	pushNewMail bool
	// pushFolders has the wait take in the subscribed folders as well, where
	// the mail server can tell of them (NOTIFY).
	pushFolders bool
	pushRestart time.Duration
	pushResume  time.Duration
	pushRetry   time.Duration

	// Whether each mail connection has the server number its changes. See
	// connectProvider.
	trackChanges bool

	webAuthnRecords accountRecordLocks

	locker          sync.RWMutex
	sessions        map[string]*Session   // token -> Session, protected by locker
	userSessions    map[string][]string   // username -> []token, protected by locker
	runningSessions map[*Session]struct{} // includes evicted sessions until their goroutine finishes
}

func newSessionManager(connectProviderFunc provider.AuthenticatedProviderFactory, dialSMTP DialSMTPFunc, logger Logger, cacheTTL time.Duration, cacheEnabled bool, loginKey *fernet.Key, sessionDuration time.Duration, maxSessionDuration time.Duration, maxSessions int, maxSessionsPerUser int, maxAttachmentMiB int, maxSessionAttachmentMiB int, maxGlobalAttachmentMiB int) *SessionManager {
	// Default to 10 minutes if not specified
	if cacheTTL == 0 {
		cacheTTL = 10 * time.Minute
	}
	// Default to 30 minutes if not specified
	if sessionDuration == 0 {
		sessionDuration = defaultSessionDuration
	}

	if maxAttachmentMiB == 0 {
		maxAttachmentMiB = 32
	}
	if maxSessionAttachmentMiB == 0 {
		maxSessionAttachmentMiB = 128
	}
	if maxGlobalAttachmentMiB == 0 {
		maxGlobalAttachmentMiB = 1024
	}

	return &SessionManager{
		sessions:                 make(map[string]*Session),
		userSessions:             make(map[string][]string),
		connectProviderFunc:      connectProviderFunc,
		dialSMTP:                 dialSMTP,
		logger:                   logger,
		cacheTTL:                 cacheTTL,
		cacheEnabled:             cacheEnabled,
		loginKey:                 loginKey,
		davFreshFor:              defaultDAVConnectionFreshFor,
		sessionDuration:          sessionDuration,
		maxSessionDuration:       maxSessionDuration,
		absoluteSessionDuration:  defaultAbsoluteSessionDuration,
		maxSessions:              maxSessions,
		maxSessionsPerUser:       maxSessionsPerUser,
		maxAttachmentSize:        int64(maxAttachmentMiB) << 20,
		maxSessionAttachmentSize: int64(maxSessionAttachmentMiB) << 20,
		maxGlobalAttachmentSize:  int64(maxGlobalAttachmentMiB) << 20,
		now:                      time.Now,
		backgroundIdle:           backgroundIdleTimeout,
		abandonedWait:            abandonedOperationWait,
		pushRestart:              pushRestartAfter,
		pushResume:               pushResumeAfter,
		pushRetry:                pushRetryAfter,
	}
}

func (sm *SessionManager) Close() {
	// Snapshot the sessions under the lock, then close them without holding it.
	// Each Close() wakes the session's timeout goroutine, which removes itself
	// from sm.sessions under the same lock; iterating the live map here would be
	// a concurrent map iteration/write and crash the process during shutdown.
	sm.locker.Lock()
	sessions := make([]*Session, 0, len(sm.runningSessions))
	for s := range sm.runningSessions {
		sessions = append(sessions, s)
	}
	// Include sessions constructed without a timeout goroutine as well.
	for _, s := range sm.sessions {
		if _, tracked := sm.runningSessions[s]; !tracked {
			sessions = append(sessions, s)
		}
	}
	sm.locker.Unlock()

	for _, s := range sessions {
		s.CloseWithReason("shutdown")
	}
	// Use one deadline for the entire batch, so a stalled mail connection
	// cannot keep the process alive indefinitely or multiply the shutdown wait.
	timer := time.NewTimer(5 * time.Second)
	defer timer.Stop()
	for _, s := range sessions {
		if s.done == nil {
			continue
		}
		select {
		case <-s.done:
		case <-timer.C:
			sm.logger.Printf("Session shutdown timed out waiting for cleanup")
			return
		}
	}
}

// calculateSessionDuration determines the effective session duration for a user.
func (sm *SessionManager) calculateSessionDuration(store provider.Store) time.Duration {
	type UserSettings struct {
		AutoLogout *int `json:"auto_logout,omitempty"`
	}

	var settings UserSettings
	err := store.Get("base.settings", &settings)
	if err != nil {
		sm.logger.Debugf("Using server default session duration (no user settings): %v", sm.sessionDuration)
		return sm.sessionDuration
	}

	return sm.CalculateSessionDurationForVal(settings.AutoLogout)
}

// CalculateSessionDurationForVal calculates the session duration given the AutoLogout setting pointer.
func (sm *SessionManager) CalculateSessionDurationForVal(autoLogout *int) time.Duration {
	if autoLogout == nil {
		sm.logger.Debugf("User AutoLogout not set, using server default: %v", sm.sessionDuration)
		return sm.sessionDuration
	}

	if *autoLogout <= 0 {
		if sm.maxSessionDuration > 0 {
			sm.logger.Printf("User requested 'Never' session timeout, capping at max %v", sm.maxSessionDuration)
			return sm.maxSessionDuration
		}
		sm.logger.Debugf("User requested 'Never' session timeout, using infinite duration")
		return 8760 * time.Hour // 1 year
	}

	userDuration := time.Duration(*autoLogout) * time.Minute

	if sm.maxSessionDuration > 0 && userDuration > sm.maxSessionDuration {
		sm.logger.Printf("User requested %v session, capping at max %v", userDuration, sm.maxSessionDuration)
		return sm.maxSessionDuration
	}

	sm.logger.Debugf("Using user's AutoLogout setting: %v", userDuration)
	return userDuration
}

// absoluteDeadlineFrom returns the instant a session created at `start` must
// end, or the zero time when no cap is configured.
//
// Floored at the idle window, because a cap BELOW it would silently redefine
// the idle window as the shorter of the two — a misconfiguration that reads as
// "sessions last 30 minutes of inactivity" everywhere while behaving as
// something else entirely.
func (sm *SessionManager) absoluteDeadlineFrom(start time.Time) time.Time {
	if sm.absoluteSessionDuration <= 0 {
		return time.Time{}
	}
	d := sm.absoluteSessionDuration
	if sm.sessionDuration > d {
		d = sm.sessionDuration
	}
	return start.Add(d)
}

// nextTimeout is how long the timeout goroutine should wait before ending the
// session: the idle window, or whatever is left of the absolute cap, whichever
// comes first. A non-positive result means the cap has already passed.
// When idle timeout is disabled (s.duration <= 0), it waits until the absolute
// deadline, or for 1 year if no absolute deadline is configured.
func (s *Session) nextTimeout() time.Duration {
	d := s.GetSessionDuration()
	if !s.absoluteDeadline.IsZero() {
		remaining := time.Until(s.absoluteDeadline)
		if d <= 0 || remaining < d {
			d = remaining
		}
	} else if d <= 0 {
		d = 8760 * time.Hour
	}
	if !s.issued.Load() && s.pendingSecondFactor() {
		d = min(d, time.Until(s.created.Add(pendingSessionLimit)))
	}
	return d
}

// ending says why the session's timeout goroutine stopped: the reason it was
// closed with, or, when its timer ran out, which of its two limits was reached.
func (s *Session) ending() string {
	select {
	case <-s.closed:
		return s.endReason
	default:
	}
	if !s.absoluteDeadline.IsZero() && !time.Now().Before(s.absoluteDeadline) {
		return "max-age"
	}
	return "idle"
}

// connectProvider signs in to the mail server, on a connection of its own.
//
// With trackChanges, the connection then has the server number its changes,
// where the provider and the server can (provider.ChangeTracker), before
// anything else is asked of it: IMAP takes ENABLE only before a mailbox is
// selected. A server that cannot is used as it always was. A connection that
// fails while asked is closed, and the sign-in fails as for any connection
// lost. One that panics while asked is closed too (see closeIfPanics).
func (sm *SessionManager) connectProvider(username, password string) (provider.MailProvider, error) {
	p, err := sm.connectProviderFunc(username, password)
	if err != nil || !sm.trackChanges {
		return p, err
	}
	if tracker, ok := p.(provider.ChangeTracker); ok {
		var tracked bool
		closeIfPanics(p, func() { tracked, err = tracker.TrackChanges() })
		if err != nil {
			p.Close()
			return nil, fmt.Errorf("asking the mail server to number its changes: %w", err)
		}
		if !tracked {
			sm.logger.Debugf("The mail server of %s does not number its changes (CONDSTORE): listings are read again in full", username)
		}
	}
	return p, nil
}

// addressOf is the email address of the user who signs in as username: see
// Session.Address.
func (sm *SessionManager) addressOf(username string) string {
	mailbox, _, _ := sm.masterLogin.Split(username)
	if strings.Contains(mailbox, "@") || sm.addresses == nil {
		return mailbox
	}
	if addr := sm.addresses.AddressOf(mailbox); addr != "" {
		return addr
	}
	return mailbox
}

func (sm *SessionManager) get(token string) (*Session, error) {
	sm.locker.RLock()
	defer sm.locker.RUnlock()

	session, ok := sm.sessions[token]
	if !ok {
		return nil, ErrSessionExpired
	}
	return session, nil
}

// Get retrieves a session by token (public wrapper for get)
func (sm *SessionManager) Get(token string) (*Session, error) {
	return sm.get(token)
}

// Prefer sessions awaiting verification, then temporary sessions, then
// issued sessions. Within each group, make room in least-recently-used order.
// The caller holds sm.locker.
func (sm *SessionManager) evictOldest(tokens iter.Seq[string], pending bool) error {
	var oldest *Session
	var best int
	var oldestTime int64
	for token := range tokens {
		s := sm.sessions[token]
		if s == nil {
			continue
		}
		priority := 2
		if s.pendingSecondFactor() {
			priority = 0
		} else if !s.issued.Load() {
			priority = 1
		} else if pending {
			// A new sign-in awaiting verification must leave a full set
			// of signed-in browsers in place.
			continue
		}
		last := s.lastAccess.Load()
		if oldest == nil || priority < best || priority == best && last < oldestTime {
			oldest, best, oldestTime = s, priority, last
		}
	}
	if oldest == nil {
		return &provider.LimitError{Cause: errors.New("session limit reached")}
	}
	sm.logger.Printf("Evicting session at capacity: session=%s, username=%s, last_access=%v",
		oldest.id, oldest.username, time.Unix(0, oldestTime))
	oldest.CloseWithReason("evicted")
	sm.removeSession(oldest.token)
	return nil
}

// removeSession removes a session from all tracking maps
// Must be called with sm.locker held (write lock)
func (sm *SessionManager) removeSession(token string) {
	session, ok := sm.sessions[token]
	if !ok {
		return
	}

	username := strings.ToLower(session.Address())
	delete(sm.sessions, token)

	// Remove from user sessions list
	if tokens, exists := sm.userSessions[username]; exists {
		newTokens := make([]string, 0, len(tokens)-1)
		for _, t := range tokens {
			if t != token {
				newTokens = append(newTokens, t)
			}
		}
		if len(newTokens) > 0 {
			sm.userSessions[username] = newTokens
		} else {
			delete(sm.userSessions, username)
		}
	}
}

// evictOldestAttachment evicts the oldest attachment across all sessions to free up global budget.
// Returns true when the scan found a candidate, even if another request
// removed it first. The caller must recheck the shared budget.
func (sm *SessionManager) evictOldestAttachment() bool {
	sm.locker.RLock()
	var oldestSession *Session
	var oldestID string
	var oldestTime time.Time

	for _, s := range sm.sessions {
		s.attachmentsLocker.Lock()
		for id, a := range s.attachments {
			if oldestTime.IsZero() || a.CreatedAt.Before(oldestTime) {
				oldestTime = a.CreatedAt
				oldestID = id
				oldestSession = s
			}
		}
		s.attachmentsLocker.Unlock()
	}
	sm.locker.RUnlock()

	if oldestSession != nil {
		if a := oldestSession.PopAttachment(oldestID); a != nil {
			a.Remove()
		}
		return true
	}
	return false
}

// Put connects to the mail provider and creates a new session. If authentication
// fails, the error will be of type AuthError.
func (sm *SessionManager) Put(username, password string) (*Session, error) {
	return sm.put(username, password, time.Time{}, "")
}

func (sm *SessionManager) put(username, password string, signedIn time.Time, verifiedFactorID string) (*Session, error) {
	// A name that is refused opens no session, whoever asks for one: the
	// sign-in form, a login token, a linked account. It is refused as a wrong
	// password is, so that a token or a link that holds such a name is let go
	// of, and not tried again as one the mail server could not check.
	if err := CheckLoginName(username); err != nil {
		return nil, provider.AuthError{Cause: err}
	}

	// Connect to provider for authentication check
	p, err := sm.connectProvider(username, password)
	if err != nil {
		return nil, err
	}
	// Note: Do NOT defer p.Close() here - the provider is stored in the session
	// and will be closed when the session is closed. Closing it here would leave
	// the session with a dead connection.

	var cache *Cache
	if sm.cacheEnabled {
		cache = NewCache(sm.cacheTTL)
	} else {
		// Create a dummy cache with 1 second TTL to effectively disable caching
		cache = NewCache(1 * time.Second)
	}

	s := &Session{
		manager:        sm,
		closed:         make(chan struct{}),
		done:           make(chan struct{}),
		pings:          make(chan struct{}, 5),
		durationUpdate: make(chan time.Duration, 1),
		username:       username,
		password:       password,
		address:        sm.addressOf(username),
		attachments:    make(map[string]*Attachment),
		cache:          cache,
		duration:       sm.sessionDuration, // updated from user settings below
	}
	registered := false
	defer func() {
		if !registered {
			s.teardown()
		}
	}()
	// Recorded here as well as on a reconnect, since the session keeps the
	// connection it signed in with. Until it was, a new session without a
	// saved preference filed its threaded pages as unthreaded, and served one
	// of them when threading was turned off in another browser. Nothing
	// closes the connection yet but this (see closeIfPanics); s.provider is
	// assigned only once these succeed so a panicked connection is disconnected
	// here while the deferred teardown still closes the cache.
	closeIfPanics(p, func() {
		s.noteProviderCapabilities(p)
		s.shareVerdicts(p)
	})
	s.provider = p
	s.created = time.Now()
	if signedIn.IsZero() {
		signedIn = s.created
	}
	s.signedIn = signedIn
	s.absoluteDeadline = sm.absoluteDeadlineFrom(signedIn)
	s.lastAccess.Store(s.created.UnixNano())

	// Read the user's settings (auto-logout duration, 2FA) BEFORE taking the
	// manager lock: these go through the session's provider as IMAP round trips,
	// and holding sm.locker across them would serialize every login and block
	// all other sessions' requests on one user's network latency.
	s.duration = sm.calculateSessionDuration(s.Store())
	// A sign-in whose second factor cannot be looked up does not go ahead
	// without one. It used to, whenever the record could not be read.
	s.factorID, err = s.signInFactors()
	if err != nil {
		return nil, fmt.Errorf("failed to check whether %s signs in with 2FA: %w", username, err)
	}
	if !s.absoluteDeadline.IsZero() && !time.Now().Before(s.absoluteDeadline) {
		return nil, ErrSessionExpired
	}
	// Only a restore can bring proof of the current factors. Check it
	// before deciding whether this session needs a pending slot.
	s.requires2FA.Store(s.factorID != "")
	s.authenticated2FA.Store(verifiedFactorID != "" && verifiedFactorID == s.factorID)
	s.noteSecondFactorRead()

	sm.locker.Lock()
	defer sm.locker.Unlock()

	// Make room within the account first. That can satisfy both limits.
	account := strings.ToLower(s.Address())
	pending := s.pendingSecondFactor()
	for sm.maxSessionsPerUser > 0 && len(sm.userSessions[account]) >= sm.maxSessionsPerUser {
		if err := sm.evictOldest(slices.Values(sm.userSessions[account]), pending); err != nil {
			return nil, err
		}
	}
	for sm.maxSessions > 0 && len(sm.sessions) >= sm.maxSessions {
		if err := sm.evictOldest(maps.Keys(sm.sessions), pending); err != nil {
			return nil, err
		}
	}

	// Generate unique session token with collision protection
	const maxTokenRetries = 100
	var token string
	for attempt := 0; attempt < maxTokenRetries; attempt++ {
		token, err = generateToken()
		if err != nil {
			return nil, fmt.Errorf("failed to generate session token: %w", err)
		}

		if _, ok := sm.sessions[token]; !ok {
			break
		}

		// Log collision for monitoring (should be extremely rare)
		if attempt > 0 {
			sm.logger.Printf("Session token collision on attempt %d (token: %s...)", attempt+1, token[:8])
		}
	}

	// If we exhausted all retries, something is seriously wrong
	if _, exists := sm.sessions[token]; exists {
		return nil, fmt.Errorf("failed to generate unique session token after %d attempts (possible RNG failure or token space exhaustion)", maxTokenRetries)
	}

	s.token = token
	s.id = sessionLogID(token)

	// Track the session
	sm.sessions[token] = s
	sm.userSessions[account] = append(sm.userSessions[account], token)

	if sm.runningSessions == nil {
		sm.runningSessions = make(map[*Session]struct{})
	}
	sm.runningSessions[s] = struct{}{}
	registered = true
	go func() {
		// The session is removed however its end goes: one left behind
		// would never expire, and its every request would find it.
		defer func() {
			sm.locker.Lock()
			sm.removeSession(token)
			delete(sm.runningSessions, s)
			sm.locker.Unlock()
			close(s.done)
		}()
		defer func() {
			if r := recover(); r != nil {
				sm.logPanic(safego.Recovered("the session timeout goroutine", r))
				// Its resources are let go of, should the panic have
				// come before the teardown. A teardown begun already is
				// not begun again.
				s.teardown()
			}
		}()
		timer := time.NewTimer(s.nextTimeout())
		defer timer.Stop()

		// Every reset goes through nextTimeout, so a ping can push the idle
		// window forward but never past the absolute deadline. Without this the
		// timer was reset to the full idle window on each ping and the session
		// slid indefinitely.
		rearm := func() bool {
			d := s.nextTimeout()
			timer.Stop()
			if d <= 0 {
				return false
			}
			timer.Reset(d)
			return true
		}

		alive := true
		for alive {
			select {
			case <-s.pings:
				// Go 1.23+ timer channels are unbuffered and Stop guarantees no
				// stale value is delivered afterwards, so the old drain pattern
				// (`if !timer.Stop() { <-timer.C }`) is unnecessary and can now
				// deadlock if the timer fires as a ping arrives.
				alive = rearm()
			case newDuration := <-s.durationUpdate:
				s.duration = newDuration
				alive = rearm()
			case <-timer.C:
				alive = false
			case <-s.closed:
				alive = false
			}
		}

		// Release all resources (attachments — including natural expiry, which
		// previously leaked them — the provider connection, and the cache).
		s.teardown()

		// A session is not ended by a restart: the browser's login token signs
		// it back in, and that is logged as a restore.
		if reason := s.ending(); s.issued.Load() && reason != "shutdown" {
			sm.logger.Slog().Info("session ended",
				"user", s.username,
				"session", s.id,
				"reason", reason,
				"duration", time.Since(s.created).Round(time.Second).String())
		}
	}()

	return s, nil
}

// RequireSecondFactor asks every session of username for the account's second
// factor before it goes on, unless it has given it already. It is called once
// the account has enrolled a key: whether a session needs the second factor
// was decided when it was opened, so a session opened before the key kept full
// access until it ended, and was never asked for the key at all. The session
// that enrolled the key proved it in doing so, and is to be marked as having
// given it first.
//
// Usernames are matched without regard to case, as mail servers sign them in.
//
// Sessions are kept in this node's memory, so this reaches the sessions on
// this node only. A session another node holds finds the key when it next
// reads the account's record, within secondFactorRecheckInterval of being
// used: see needsSecondFactor. In a cluster, the other nodes are told as
// well, and their sessions of the account read the record on their next
// request (see readSecondFactorAgain); the message may be lost, or reach a
// node that does not know it, and the interval still holds.
func (sm *SessionManager) RequireSecondFactor(username string) {
	sm.locker.RLock()
	for _, s := range sm.sessions {
		if strings.EqualFold(s.username, username) {
			s.requires2FA.Store(true)
		}
	}
	sm.locker.RUnlock()

	if sm.broadcaster == nil {
		return
	}
	msg, err := encodeSecondFactorMessage(username)
	if err != nil {
		sm.logger.Printf("Second factor: could not tell the cluster that %s enrolled a key: %v", username, err)
		return
	}
	sm.broadcaster.Broadcast(msg)
}

// readSecondFactorAgain has every session of username on this node that may
// read the account's WebAuthn record read it on its next request, rather than
// at the end of its interval. Another node calls it, through the cluster,
// once the account has enrolled a key there.
//
// It does not mark the sessions as needing the key itself: the record on the
// server says whether the account has one, and a message, delayed or sent
// again, is not let decide that. A session that has given the second factor,
// or already needs it, still reads nothing.
func (sm *SessionManager) readSecondFactorAgain(username string) {
	sm.locker.RLock()
	defer sm.locker.RUnlock()
	for _, s := range sm.sessions {
		if strings.EqualFold(s.username, username) {
			s.secondFactorNews.Store(true)
		}
	}
}

// SwitchAccount creates a new session for a linked account.
// It retrieves the linked account credentials from the current session's METADATA,
// decrypts them, and creates a new authenticated session.
func (sm *SessionManager) SwitchAccount(currentSession *Session, targetUsername string) (*Session, error) {
	// Get linked account credentials
	password, err := currentSession.GetLinkedAccountCredentials(targetUsername)
	if err != nil {
		return nil, fmt.Errorf("failed to get credentials for %s: %w", targetUsername, err)
	}

	// Create new session with the linked account
	newSession, err := sm.put(targetUsername, password, currentSession.signedIn, "")
	if err != nil {
		var authErr provider.AuthError
		if errors.As(err, &authErr) {
			err = errors.Join(ErrLinkedCredentialsRefused, err)
		} else {
			err = errors.Join(ErrLinkedAccountUnavailable, err)
		}
		return nil, fmt.Errorf("failed to create session for %s: %w", targetUsername, err)
	}

	return newSession, nil
}

// UpdatePassword reconnects the session with a new password and updates the session state if successful.
func (sm *SessionManager) UpdatePassword(s *Session, newPassword string) error {
	return sm.UpdatePasswordContext(context.Background(), s, newPassword)
}

// UpdatePasswordContext is UpdatePassword for a request: it gives up, and
// changes nothing, when ctx is done before the background connection is
// free.
func (sm *SessionManager) UpdatePasswordContext(ctx context.Context, s *Session, newPassword string) error {
	// The background connection is closed first, once the operation running
	// on it has returned: while the new password is checked the session holds
	// its own connection and the new one, and no background connection beside
	// them. The next background operation opens one with the password the
	// session has then. An IDLE on it ends for this, as for any background
	// operation.
	s.push.want()
	defer s.push.done()
	if err := s.background.jobs.LockContext(ctx); err != nil {
		return fmt.Errorf("context cancelled: %w", err)
	}
	defer s.background.jobs.Unlock()
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("context cancelled: %w", err)
	}
	s.letGoOfBackground(false)

	s.providerLocker.Lock()
	defer s.doneWithProvider()

	// Try to connect with new password to verify it works
	provider, err := sm.connectProvider(s.username, newPassword)
	if err != nil {
		return fmt.Errorf("failed to verify new password with provider: %w", err)
	}
	// Readied before the session's own connection goes: a panic closes the
	// new one (see closeIfPanics), and leaves the session as it was.
	closeIfPanics(provider, func() { s.shareVerdicts(provider) })

	// Adopt the verified connection before closing the old one so a panic in
	// closing the old connection does not leak the new one.
	old := s.provider
	s.provider = provider
	s.forgetStoreEntries()
	s.password = newPassword
	if old != nil {
		old.Close()
	}

	return nil
}

// SetData stores transient session data
func (s *Session) SetData(key string, value interface{}) {
	s.memoryDataLock.Lock()
	defer s.memoryDataLock.Unlock()
	if s.memoryData == nil {
		s.memoryData = make(map[string]interface{})
	}
	s.memoryData[key] = value
}

// GetData retrieves transient session data
func (s *Session) GetData(key string) (interface{}, bool) {
	s.memoryDataLock.RLock()
	defer s.memoryDataLock.RUnlock()
	if s.memoryData == nil {
		return nil, false
	}
	val, ok := s.memoryData[key]
	return val, ok
}

// ClearData removes transient session data
func (s *Session) ClearData(key string) {
	s.memoryDataLock.Lock()
	defer s.memoryDataLock.Unlock()
	if s.memoryData != nil {
		delete(s.memoryData, key)
	}
}
