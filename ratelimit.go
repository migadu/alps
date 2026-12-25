package alps

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/migadu/alps/internal/safego"
)

// MaxLoginNameBytes bounds the username accepted at sign-in and retained
// by the rate limiter, including names reported by other nodes.
const MaxLoginNameBytes = 512

// RateLimitConfig holds configuration for rate limiting
type RateLimitConfig struct {
	TrustedProxies []*net.IPNet // Trusted proxy IPs/CIDRs for X-Forwarded-For

	// Per-IP limits
	IPRequestsPerMinute int
	IPRequestsPerHour   int

	// Per-username limits (failed attempts only)
	UsernameFailsPerQuarter int // Per 15 minutes
	UsernameFailsPerHour    int

	// Global limits
	GlobalRequestsPerSecond int

	// Lockout settings
	LockoutDuration time.Duration // How long to lock out after max failures
}

// DefaultRateLimitConfig returns sensible defaults
func DefaultRateLimitConfig() RateLimitConfig {
	return RateLimitConfig{
		TrustedProxies:          nil,
		IPRequestsPerMinute:     5,
		IPRequestsPerHour:       20,
		UsernameFailsPerQuarter: 5,
		UsernameFailsPerHour:    10,
		GlobalRequestsPerSecond: 100,
		LockoutDuration:         15 * time.Minute,
	}
}

// rateLimitEntry tracks requests in a time window
type rateLimitEntry struct {
	// Every attempt, successful or not. Drives the short burst window.
	timestamps []time.Time
	// FAILED attempts only. Drives the hourly rule and the lockout it arms.
	//
	// Separate from timestamps because a lockout keyed on total attempts
	// punishes the wrong people: behind a NAT, a CGNAT or an office egress
	// address, twenty SUCCESSFUL logins in an hour are twenty colleagues
	// signing in, and locking that IP out for fifteen minutes takes the whole
	// office offline while doing nothing to a brute-forcer who has not yet hit
	// the limit. The asymmetry was already visible in RecordLoginAttempt: a
	// success cleared the USERNAME's counter and left the IP's untouched.
	failures    []time.Time
	lockedUntil time.Time
}

// ClusterBroadcaster defines the interface for broadcasting messages across the cluster
type ClusterBroadcaster interface {
	Broadcast(msg []byte)
}

// RateLimitEvent is the payload broadcasted over the gossip network
type RateLimitEvent struct {
	// ID names one attempt. A node receives each broadcast more than once
	// (see cluster.Cluster.Broadcast) and NotifyMsg cannot tell the copies
	// apart, so a receiver applies each ID once. Empty from older nodes.
	ID        string    `json:"id,omitempty"`
	IP        string    `json:"ip,omitempty"`
	Username  string    `json:"username,omitempty"`
	Success   bool      `json:"success"`
	Timestamp time.Time `json:"timestamp"`
	// SecondFactorAccount names the mailbox for a code attempt. The login
	// and code counters travel together under the same event ID.
	SecondFactorAccount string `json:"second_factor_account,omitempty"`
	// Errored marks an attempt that ended in an error, not in an answer to
	// its credentials: see RecordLoginError. Sent with Success false and no
	// Username, so a node from before it counts a failure for the address
	// alone.
	Errored bool `json:"errored,omitempty"`
}

// RateLimiter implements multi-tier rate limiting for login attempts
type RateLimiter struct {
	config      RateLimitConfig
	logger      Logger
	broadcaster ClusterBroadcaster

	mu       sync.RWMutex
	ipMap    map[string]*rateLimitEntry // IP address -> attempts
	userMap  map[string]*rateLimitEntry // username -> failed attempts
	globalTS []time.Time                // Global request timestamps
	seen     map[string]time.Time       // cluster event ID -> when first applied

	// Both counters and cluster event IDs have a fixed capacity.
	maxKeys   int
	maxEvents int

	// Cleanup ticker
	cleanupTicker *time.Ticker
	cleanupDone   chan struct{}
	closeOnce     sync.Once // guards close(cleanupDone)
}

// NewRateLimiter creates a new rate limiter with the given configuration
func NewRateLimiter(config RateLimitConfig, logger Logger, broadcaster ClusterBroadcaster) *RateLimiter {
	rl := &RateLimiter{
		config: config,
		// Room for an hour of distinct names and two hours of event IDs
		// at the default global limit, including the cleanup interval.
		maxKeys:       1 << 19,
		maxEvents:     1 << 20,
		logger:        logger,
		broadcaster:   broadcaster,
		ipMap:         make(map[string]*rateLimitEntry),
		userMap:       make(map[string]*rateLimitEntry),
		globalTS:      make([]time.Time, 0),
		seen:          make(map[string]time.Time),
		cleanupTicker: time.NewTicker(5 * time.Minute),
		cleanupDone:   make(chan struct{}),
	}

	// Start cleanup goroutine
	go rl.cleanupLoop()

	return rl
}

// Close stops the rate limiter cleanup goroutine.
//
// Guarded, because close of an already-closed channel panics. Server.Close
// calls three teardowns — Sessions.Close, RateLimiter.Close, Scheduler.Stop —
// and the other two already use a sync.Once for exactly this. So Server.Close
// was non-idempotent solely because of this one, which is the opposite of what
// reading it suggests.
func (rl *RateLimiter) Close() {
	rl.closeOnce.Do(func() {
		close(rl.cleanupDone)
		rl.cleanupTicker.Stop()
	})
}

// cleanupLoop periodically removes old entries to prevent memory leaks. Each
// sweep recovers on its own (see cleanupSafely); the recover here is for the
// loop itself, which would otherwise take the process with it.
func (rl *RateLimiter) cleanupLoop() {
	defer func() {
		if v := recover(); v != nil {
			logPanic(rl.logger, safego.Recovered("the rate limiter cleanup loop", v))
		}
	}()
	for {
		select {
		case <-rl.cleanupTicker.C:
			rl.cleanupSafely()
		case <-rl.cleanupDone:
			return
		}
	}
}

// cleanupSafely runs one sweep with its own recover.
//
// This loop had no recover AT ALL, so a panic in cleanup took the goroutine
// with it and the maps it prunes then grew without bound — and they are keyed
// by client IP and by username, filled from unauthenticated login attempts.
// The rate limiter itself keeps working; only the eviction stops, which is the
// shape that hides longest.
//
// Sixth of the seven background loops in alps to get this wrong; see the review
// doc. Only scheduler.go placed it correctly.
func (rl *RateLimiter) cleanupSafely() {
	defer func() {
		if v := recover(); v != nil {
			logPanic(rl.logger, safego.Recovered("the rate limiter's cleanup", v))
		}
	}()
	rl.cleanup()
}

// cleanup removes expired entries from all maps
func (rl *RateLimiter) cleanup() {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()
	cutoff := now.Add(-2 * time.Hour) // Keep entries for 2 hours max

	// Keep counters only while they can affect a check. Peer attempts
	// can arrive out of order, so inspect the whole (bounded) history.
	for ip, entry := range rl.ipMap {
		entry.timestamps = filterTimestamps(entry.timestamps, now.Add(-time.Minute))
		entry.failures = filterTimestamps(entry.failures, now.Add(-time.Hour))
		if len(entry.timestamps) == 0 && len(entry.failures) == 0 && !now.Before(entry.lockedUntil) {
			delete(rl.ipMap, ip)
		}
	}
	for username, entry := range rl.userMap {
		entry.timestamps = filterTimestamps(entry.timestamps, now.Add(-time.Hour))
		if len(entry.timestamps) == 0 && !now.Before(entry.lockedUntil) {
			delete(rl.userMap, username)
		}
	}
	rl.globalTS = filterTimestamps(rl.globalTS, now.Add(-time.Second))

	// An ID older than the stale cutoff in HandleClusterMessage cannot be
	// applied again anyway, so it need not be remembered past it.
	for id, at := range rl.seen {
		if at.Before(cutoff) {
			delete(rl.seen, id)
		}
	}
}

// ReasonServerBusy covers global load and a full counter table.
const ReasonServerBusy = "Server is experiencing high load, please try again later"

// CheckLoginAllowed checks if a login attempt is allowed based on all rate limits
// Returns (allowed bool, reason string, retryAfter duration)
func (rl *RateLimiter) CheckLoginAllowed(r *http.Request, username string) (bool, string, time.Duration) {
	if len(username) > MaxLoginNameBytes {
		return false, "Login name too long", 0
	}
	if rl == nil {
		return true, "", 0 // Rate limiting disabled
	}

	ip := getClientIP(r, rl.config.TrustedProxies)
	now := time.Now()

	rl.mu.Lock()
	defer rl.mu.Unlock()

	// Check 1: Global rate limit
	if rl.config.GlobalRequestsPerSecond > 0 {
		rl.globalTS = filterTimestamps(rl.globalTS, now.Add(-1*time.Second))
		if len(rl.globalTS) >= rl.config.GlobalRequestsPerSecond {
			return false, ReasonServerBusy, 1 * time.Second
		}
	}

	// Check 2: IP-based rate limiting
	ipEntry := rl.ipMap[ip]
	if ipEntry == nil {
		if len(rl.ipMap) >= rl.maxKeys {
			return false, ReasonServerBusy, time.Minute
		}
		if username != "" {
			return rl.checkUserAllowed(username, username, now)
		}
		return true, "", 0
	}

	// Debugf, not Printf: this ran on EVERY login check and put the attempted
	// username and client IP into the ordinary log at info level — two lines per
	// attempt, one of them already labelled "Debug logging".
	rl.logger.Debugf("Rate limit check: IP=%s, username=%s, total_attempts=%d", ip, username, len(ipEntry.timestamps))

	// Check if IP is locked out
	if now.Before(ipEntry.lockedUntil) {
		retryAfter := ipEntry.lockedUntil.Sub(now)
		return false, "Too many login attempts from your IP address", retryAfter
	}

	// Check per-minute limit
	if rl.config.IPRequestsPerMinute > 0 {
		recentMinute := filterTimestamps(ipEntry.timestamps, now.Add(-1*time.Minute))
		rl.logger.Debugf("Rate limit check: IP=%s, recent_minute=%d/%d", ip, len(recentMinute), rl.config.IPRequestsPerMinute)
		if len(recentMinute) >= rl.config.IPRequestsPerMinute {
			rl.logger.Printf("Rate limit: IP %s exceeded per-minute limit (%d/%d)", ip, len(recentMinute), rl.config.IPRequestsPerMinute)
			return false, "Too many login attempts, please wait a minute", 1 * time.Minute
		}
	}

	// Check per-hour limit — FAILURES only; see rateLimitEntry.failures.
	if rl.config.IPRequestsPerHour > 0 {
		recentHour := filterTimestamps(ipEntry.failures, now.Add(-1*time.Hour))
		if len(recentHour) >= rl.config.IPRequestsPerHour {
			// Lock out for configured duration
			ipEntry.lockedUntil = now.Add(rl.config.LockoutDuration)
			ipEntry.timestamps = nil
			ipEntry.failures = nil
			rl.logger.Printf("IP %s locked out for %v after %d failed attempts in 1 hour", ip, rl.config.LockoutDuration, len(recentHour))
			return false, "Too many login attempts, please try again later", rl.config.LockoutDuration
		}
	}

	// Check 3: Username-based rate limiting (if username provided)
	if username != "" {
		return rl.checkUserAllowed(username, username, now)
	}

	return true, "", 0
}

// checkUserAllowed is the account's part of the check: the failures counted
// under key, for the account named name in the log. The caller holds the lock.
func (rl *RateLimiter) checkUserAllowed(key, name string, now time.Time) (bool, string, time.Duration) {
	userEntry := rl.userMap[key]
	if userEntry == nil {
		if len(rl.userMap) >= rl.maxKeys {
			return false, ReasonServerBusy, time.Minute
		}
		return true, "", 0
	}

	// Check if username is locked out
	if now.Before(userEntry.lockedUntil) {
		retryAfter := userEntry.lockedUntil.Sub(now)
		return false, "Account temporarily locked due to too many failed login attempts", retryAfter
	}

	// Check per-15-minute limit
	if rl.config.UsernameFailsPerQuarter > 0 {
		recentQuarter := filterTimestamps(userEntry.timestamps, now.Add(-15*time.Minute))
		if len(recentQuarter) >= rl.config.UsernameFailsPerQuarter {
			return false, "Too many failed login attempts for this account", 15 * time.Minute
		}
	}

	// Check per-hour limit
	if rl.config.UsernameFailsPerHour > 0 {
		recentHour := filterTimestamps(userEntry.timestamps, now.Add(-1*time.Hour))
		if len(recentHour) >= rl.config.UsernameFailsPerHour {
			// Lock out account for configured duration
			userEntry.lockedUntil = now.Add(rl.config.LockoutDuration)
			userEntry.timestamps = nil
			rl.logger.Printf("Username %s locked out for %v after %d failed attempts in 1 hour", name, rl.config.LockoutDuration, len(recentHour))
			return false, "Account temporarily locked due to too many failed login attempts", rl.config.LockoutDuration
		}
	}

	return true, "", 0
}

// Login limits use the name given at sign-in. The separate count of refused
// codes follows the mailbox, just like the lock on its WebAuthn record.
// A successful password check clears only the login count.
func secondFactorUser(address string) string {
	return "\x00second factor\x00" + strings.ToLower(address)
}

// CheckSecondFactorAllowed applies both the login limits and the mailbox's
// limit on refused authenticator and recovery codes.
func (rl *RateLimiter) CheckSecondFactorAllowed(r *http.Request, session *Session) (bool, string, time.Duration) {
	if rl == nil {
		return true, "", 0
	}
	if allowed, reason, retryAfter := rl.CheckLoginAllowed(r, session.Username()); !allowed {
		return allowed, reason, retryAfter
	}
	rl.mu.Lock()
	defer rl.mu.Unlock()
	return rl.checkUserAllowed(secondFactorUser(session.Address()), session.Username(), time.Now())
}

// SecondFactorCodesLimited tells whether the mailbox's own refused codes have
// reached their limit, on this node or a peer. CheckSecondFactorAllowed also
// refuses a code for what other sign-ins did: from the same address, with
// passwords refused for the same login, or to the whole server. It only
// looks: no lockout begins here.
func (rl *RateLimiter) SecondFactorCodesLimited(session *Session) bool {
	if rl == nil {
		return false
	}
	now := time.Now()
	rl.mu.Lock()
	defer rl.mu.Unlock()
	entry := rl.userMap[secondFactorUser(session.Address())]
	if entry == nil {
		return false
	}
	reached := func(limit int, window time.Duration) bool {
		return limit > 0 && len(filterTimestamps(entry.timestamps, now.Add(-window))) >= limit
	}
	return now.Before(entry.lockedUntil) ||
		reached(rl.config.UsernameFailsPerQuarter, 15*time.Minute) ||
		reached(rl.config.UsernameFailsPerHour, time.Hour)
}

// RecordSecondFactorAttempt records one attempt against both sets of limits.
func (rl *RateLimiter) RecordSecondFactorAttempt(r *http.Request, session *Session, success bool) {
	rl.recordLoginAttempt(r, session.Username(), session.Address(), success)
}

// RecordLoginAttempt records a login attempt (successful or failed).
func (rl *RateLimiter) RecordLoginAttempt(r *http.Request, username string, success bool) {
	rl.recordLoginAttempt(r, username, "", success)
}

func (rl *RateLimiter) recordLoginAttempt(r *http.Request, username, secondFactorAccount string, success bool) {
	if rl == nil {
		return
	}

	ip := getClientIP(r, rl.config.TrustedProxies)
	now := time.Now()
	event := RateLimitEvent{
		IP:                  ip,
		Username:            username,
		SecondFactorAccount: secondFactorAccount,
		Success:             success,
		Timestamp:           now,
	}

	if len(username) > MaxLoginNameBytes {
		event.Username = ""
	}
	rl.recordLocal(event)
}

func (rl *RateLimiter) recordLocal(event RateLimitEvent) {
	rl.mu.Lock()
	rl.recordAttempt(event, event.Timestamp)
	rl.mu.Unlock()
	rl.broadcast(event)
}

// recordAccountResult applies the same account limits on the originating
// node and its peers. The caller holds the lock and supplies the local time
// of the attempt, clamped for events received from another node.
func (rl *RateLimiter) recordAccountResult(event RateLimitEvent, at time.Time) {
	if event.Errored {
		return
	}
	if event.Username != "" && len(event.Username) <= MaxLoginNameBytes {
		rl.recordUserResult(event.Username, event.Success, at)
	}
	if event.SecondFactorAccount != "" && len(event.SecondFactorAccount) <= MaxLoginNameBytes+256 {
		rl.recordUserResult(secondFactorUser(event.SecondFactorAccount), event.Success, at)
	}
}

func (rl *RateLimiter) recordUserResult(key string, success bool, at time.Time) {
	if success {
		if entry := rl.userMap[key]; entry != nil {
			entry.timestamps = nil
			entry.lockedUntil = time.Time{}
		}
		return
	}
	if entry := rl.getOrCreateEntry(rl.userMap, key); entry != nil {
		limit := max(rl.config.UsernameFailsPerHour, rl.config.UsernameFailsPerQuarter)
		entry.timestamps = rememberAttempt(entry.timestamps, at, limit)
	}
}

// RecordLoginError records a login attempt that ended in an error rather than
// in an answer to its credentials: the mail server could not be reached, said
// it could not check them, or failed once it had. It is no wrong password, so
// it counts towards no run of failures, for the address or the account, and
// ends none either. A user who signs in again through an outage of the mail
// server no longer locks their own account.
//
// It is an attempt all the same, and counts towards the address's per-minute
// window: an error a client can provoke is not a free try.
func (rl *RateLimiter) RecordLoginError(r *http.Request) {
	if rl == nil {
		return
	}

	rl.recordLocal(RateLimitEvent{
		IP:        getClientIP(r, rl.config.TrustedProxies),
		Errored:   true,
		Timestamp: time.Now(),
	})
}

// broadcast sends an attempt to the other nodes of the cluster, under an ID
// of its own. Called without rl.mu held: the cluster sends it to each other
// node as a datagram, and every login check waits on that lock.
func (rl *RateLimiter) broadcast(event RateLimitEvent) {
	if rl.broadcaster == nil {
		return
	}
	event.ID = newEventID()
	if data, err := json.Marshal(event); err == nil {
		// Sent as bare JSON, as it always has been; other kinds of
		// message start with a tag byte: see cluster_messages.go.
		rl.broadcaster.Broadcast(data)
	} else {
		rl.logger.Printf("Failed to marshal rate limit event for broadcast: %v", err)
	}
}

// HandleClusterMessage processes a rate limit event received from another cluster node
func (rl *RateLimiter) HandleClusterMessage(data []byte) {
	if rl == nil {
		return
	}

	var event RateLimitEvent
	if err := json.Unmarshal(data, &event); err != nil {
		rl.logger.Printf("Failed to unmarshal rate limit cluster event: %v", err)
		return
	}

	rl.mu.Lock()
	defer rl.mu.Unlock()

	// The peer's clock is not ours to trust.
	//
	// event.Timestamp was appended verbatim, and every ageing-out test in this
	// file is `after(cutoff)`. A node whose clock runs fast — or a peer sending
	// whatever it likes — therefore writes timestamps that NEVER age out: not
	// out of the per-minute window, not out of the hourly one, and not out of
	// cleanup(), whose own test is `timestamps[last].Before(cutoff)`. The
	// result is an IP or an account locked out permanently, by a clock.
	//
	// Clamped to now, which is what a live event means anyway. A stale one is
	// dropped: it cannot change any window it is already outside of.
	now := time.Now()
	ts := event.Timestamp
	if ts.After(now) {
		ts = now
	}
	if ts.Before(now.Add(-2 * time.Hour)) {
		return
	}

	if event.ID != "" {
		if _, dup := rl.seen[event.ID]; dup || len(event.ID) > 64 || len(rl.seen) >= rl.maxEvents {
			return
		}
		rl.seen[event.ID] = now
	}

	rl.recordAttempt(event, ts)
}

// Both local attempts and cluster messages use the same bounds. A check
// can race another attempt for the last slot, so enforce capacity here too.
// The caller holds rl.mu.
func (rl *RateLimiter) recordAttempt(event RateLimitEvent, ts time.Time) {
	rl.globalTS = rememberAttempt(rl.globalTS, ts, rl.config.GlobalRequestsPerSecond)
	if event.IP != "" && len(event.IP) <= 64 {
		if entry := rl.getOrCreateEntry(rl.ipMap, event.IP); entry != nil {
			entry.timestamps = rememberAttempt(entry.timestamps, ts, rl.config.IPRequestsPerMinute)
			switch {
			case event.Errored:
			case event.Success:
				entry.failures = nil
			default:
				entry.failures = rememberAttempt(entry.failures, ts, rl.config.IPRequestsPerHour)
			}
		}
	}
	rl.recordAccountResult(event, ts)
}

func (rl *RateLimiter) getOrCreateEntry(m map[string]*rateLimitEntry, key string) *rateLimitEntry {
	if entry := m[key]; entry != nil {
		return entry
	}
	if len(m) >= rl.maxKeys {
		return nil
	}
	entry := &rateLimitEntry{}
	// A name or forwarded address may be a small slice of a large request.
	m[strings.Clone(key)] = entry
	return entry
}

// The newest limit timestamps suffice for every sliding-window check.
// Only a full history needs to find the oldest, even for unordered gossip.
func rememberAttempt(history []time.Time, at time.Time, limit int) []time.Time {
	if limit <= 0 {
		return nil
	}
	if len(history) < limit {
		return append(history, at)
	}
	oldest := 0
	for i := range history {
		if history[i].Before(history[oldest]) {
			oldest = i
		}
	}
	if at.After(history[oldest]) {
		history[oldest] = at
	}
	return history
}

// filterTimestamps returns timestamps that are after the cutoff time
func filterTimestamps(timestamps []time.Time, cutoff time.Time) []time.Time {
	filtered := make([]time.Time, 0, len(timestamps))
	for _, ts := range timestamps {
		if ts.After(cutoff) {
			filtered = append(filtered, ts)
		}
	}
	return filtered
}

// isTrustedProxyIP reports whether ip falls within one of the configured
// trusted-proxy CIDRs.
func isTrustedProxyIP(ip net.IP, trustedProxies []*net.IPNet) bool {
	if ip == nil {
		return false
	}
	for _, cidr := range trustedProxies {
		if cidr.Contains(ip) {
			return true
		}
	}
	return false
}

// getClientIP extracts the real client IP from the request.
//
// X-Forwarded-For is a list appended to by each proxy in the chain, so the
// LEFT entries are client-supplied and spoofable while the RIGHT entries were
// added by our own infrastructure. We therefore only consult forwarded headers
// when the immediate peer is a trusted proxy, and we walk X-Forwarded-For from
// right to left, skipping our own trusted-proxy hops, and return the first
// address that is not a trusted proxy — the closest client we can vouch for.
// Taking the leftmost entry (as before) let a client set an arbitrary IP to
// dodge per-IP limits or lock out a victim's IP.
func getClientIP(r *http.Request, trustedProxies []*net.IPNet) string {
	remoteIPStr, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		remoteIPStr = r.RemoteAddr
	}

	isTrustedProxy := false
	if len(trustedProxies) > 0 {
		isTrustedProxy = isTrustedProxyIP(net.ParseIP(remoteIPStr), trustedProxies)
	}

	if isTrustedProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			for i := len(parts) - 1; i >= 0; i-- {
				candidate := strings.TrimSpace(parts[i])
				if candidate == "" {
					continue
				}
				if host, _, err := net.SplitHostPort(candidate); err == nil {
					candidate = host
				}
				ip := net.ParseIP(candidate)
				if ip == nil {
					// An unparseable rightmost hop cannot be verified; stop rather
					// than trusting anything further left (which is client-supplied).
					break
				}
				if isTrustedProxyIP(ip, trustedProxies) {
					continue // our own proxy hop; keep walking left
				}
				return ip.String() // first non-proxy from the right = real client
			}
		}

		// X-Real-IP is set by the trusted proxy to a single client address.
		if xri := strings.TrimSpace(r.Header.Get("X-Real-IP")); xri != "" {
			if host, _, err := net.SplitHostPort(xri); err == nil {
				xri = host
			}
			if ip := net.ParseIP(xri); ip != nil {
				return ip.String()
			}
		}
	}

	return remoteIPStr
}

// newEventID returns a random ID for one cluster rate-limit event.
func newEventID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}
