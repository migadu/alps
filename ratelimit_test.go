package alps

import (
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// mockLogger implements Logger for testing
type mockLogger struct {
	logs []string
}

func (m *mockLogger) Print(v ...interface{})                 { m.logs = append(m.logs, "print") }
func (m *mockLogger) Printf(format string, v ...interface{}) { m.logs = append(m.logs, "printf") }
func (m *mockLogger) Debug(v ...interface{})                 { m.logs = append(m.logs, "debug") }
func (m *mockLogger) Debugf(format string, v ...interface{}) { m.logs = append(m.logs, "debugf") }
func (m *mockLogger) Info(v ...interface{})                  { m.logs = append(m.logs, "info") }
func (m *mockLogger) Infof(format string, v ...interface{})  { m.logs = append(m.logs, "infof") }
func (m *mockLogger) Warn(v ...interface{})                  { m.logs = append(m.logs, "warn") }
func (m *mockLogger) Warnf(format string, v ...interface{})  { m.logs = append(m.logs, "warnf") }
func (m *mockLogger) Error(v ...interface{})                 { m.logs = append(m.logs, "error") }
func (m *mockLogger) Errorf(format string, v ...interface{}) { m.logs = append(m.logs, "errorf") }
func (m *mockLogger) Fatal(v ...interface{})                 { m.logs = append(m.logs, "fatal") }
func (m *mockLogger) Fatalf(format string, v ...interface{}) { m.logs = append(m.logs, "fatalf") }
func (m *mockLogger) SetLevel(level slog.Level)              { m.logs = append(m.logs, "setlevel") }
func (m *mockLogger) Reopen() (bool, error)                  { m.logs = append(m.logs, "reopen"); return false, nil }
func (m *mockLogger) Slog() *slog.Logger                     { return slog.New(slog.DiscardHandler) }

// Ensure http is used
var _ = http.StatusOK

func TestRateLimiter_PerIPLimits(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     3,
		IPRequestsPerHour:       10,
		UsernameFailsPerQuarter: 5,
		UsernameFailsPerHour:    10,
		GlobalRequestsPerSecond: 100,
		LockoutDuration:         15 * time.Minute,
	}

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Create test request
	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "192.168.1.100:12345"

	// First 3 attempts should succeed (per-minute limit)
	for i := 0; i < 3; i++ {
		allowed, reason, _ := rl.CheckLoginAllowed(req, "user@example.com")
		if !allowed {
			t.Errorf("Attempt %d should be allowed, but got: %s", i+1, reason)
		}
		rl.RecordLoginAttempt(req, "user@example.com", false)
	}

	// 4th attempt should be rate limited (per-minute)
	allowed, reason, retryAfter := rl.CheckLoginAllowed(req, "user@example.com")
	if allowed {
		t.Error("4th attempt should be rate limited (per-minute)")
	}
	if reason != "Too many login attempts, please wait a minute" {
		t.Errorf("Expected per-minute rate limit message, got: %s", reason)
	}
	if retryAfter != 1*time.Minute {
		t.Errorf("Expected retry after 1 minute, got: %v", retryAfter)
	}
}

func TestRateLimiter_PerIPHourlyLockout(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     100, // Disable per-minute limit for this test
		IPRequestsPerHour:       5,
		UsernameFailsPerQuarter: 100,
		UsernameFailsPerHour:    100,
		GlobalRequestsPerSecond: 1000,
		LockoutDuration:         10 * time.Minute,
	}

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.1:54321"

	// Record 5 attempts (hourly limit)
	for i := 0; i < 5; i++ {
		allowed, _, _ := rl.CheckLoginAllowed(req, "user@example.com")
		if !allowed {
			t.Errorf("Attempt %d should be allowed", i+1)
		}
		rl.RecordLoginAttempt(req, "user@example.com", false)
	}

	// 6th attempt should trigger lockout
	allowed, reason, retryAfter := rl.CheckLoginAllowed(req, "user@example.com")
	if allowed {
		t.Error("6th attempt should trigger IP lockout")
	}
	if reason != "Too many login attempts, please try again later" {
		t.Errorf("Expected lockout message, got: %s", reason)
	}
	if retryAfter != 10*time.Minute {
		t.Errorf("Expected retry after 10 minutes, got: %v", retryAfter)
	}

	// Even after a second, should still be locked
	time.Sleep(100 * time.Millisecond)
	allowed, reason, _ = rl.CheckLoginAllowed(req, "user@example.com")
	if allowed {
		t.Error("IP should remain locked out")
	}
	if reason != "Too many login attempts from your IP address" {
		t.Errorf("Expected locked out message, got: %s", reason)
	}
}

func TestRateLimiter_PerUsernameLimits(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     100, // High limits to not interfere
		IPRequestsPerHour:       100,
		UsernameFailsPerQuarter: 3,
		UsernameFailsPerHour:    5,
		GlobalRequestsPerSecond: 1000,
		LockoutDuration:         5 * time.Minute,
	}

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Use different IPs to isolate username limiting
	username := "target@example.com"

	// 3 failed attempts from different IPs
	for i := 0; i < 3; i++ {
		req := httptest.NewRequest("POST", "/session", nil)
		req.RemoteAddr = "203.0.113." + string(rune('1'+i)) + ":12345"

		allowed, _, _ := rl.CheckLoginAllowed(req, username)
		if !allowed {
			t.Errorf("Attempt %d for username should be allowed", i+1)
		}
		rl.RecordLoginAttempt(req, username, false) // Record as failed
	}

	// 4th attempt should be rate limited (per-username, 15min window)
	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "203.0.113.99:12345"

	allowed, reason, retryAfter := rl.CheckLoginAllowed(req, username)
	if allowed {
		t.Error("4th attempt should be rate limited (per-username)")
	}
	if reason != "Too many failed login attempts for this account" {
		t.Errorf("Expected username rate limit message, got: %s", reason)
	}
	if retryAfter != 15*time.Minute {
		t.Errorf("Expected retry after 15 minutes, got: %v", retryAfter)
	}
}

func TestRateLimiter_SuccessfulLoginClearsUserCounter(t *testing.T) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "198.51.100.1:33333"
	username := "gooduser@example.com"

	// Record 3 failed attempts
	for i := 0; i < 3; i++ {
		rl.RecordLoginAttempt(req, username, false)
	}

	// Verify user has accumulated failures
	rl.mu.RLock()
	userEntry := rl.userMap[username]
	failCount := len(userEntry.timestamps)
	rl.mu.RUnlock()

	if failCount != 3 {
		t.Errorf("Expected 3 failed attempts recorded, got %d", failCount)
	}

	// Successful login should clear the counter
	rl.RecordLoginAttempt(req, username, true)

	// Verify user counter was cleared
	rl.mu.RLock()
	userEntry = rl.userMap[username]
	cleared := userEntry == nil || len(userEntry.timestamps) == 0
	rl.mu.RUnlock()

	if !cleared {
		t.Error("Successful login should clear username failure counter")
	}
}

func TestRateLimiter_GlobalLimit(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     1000,
		IPRequestsPerHour:       10000,
		UsernameFailsPerQuarter: 1000,
		UsernameFailsPerHour:    1000,
		GlobalRequestsPerSecond: 5, // Very low global limit
		LockoutDuration:         1 * time.Minute,
	}

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Make 5 requests from different IPs
	for i := 0; i < 5; i++ {
		req := httptest.NewRequest("POST", "/session", nil)
		req.RemoteAddr = "172.16.0." + string(rune('1'+i)) + ":11111"

		allowed, _, _ := rl.CheckLoginAllowed(req, "user"+string(rune('1'+i))+"@example.com")
		if !allowed {
			t.Errorf("Global request %d should be allowed", i+1)
		}
		rl.RecordLoginAttempt(req, "user@example.com", false)
	}

	// 6th request should hit global limit
	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "172.16.0.99:11111"

	allowed, reason, _ := rl.CheckLoginAllowed(req, "newuser@example.com")
	if allowed {
		t.Error("6th request should hit global rate limit")
	}
	if reason != "Server is experiencing high load, please try again later" {
		t.Errorf("Expected global rate limit message, got: %s", reason)
	}
}

func TestRateLimiter_XForwardedForHandling(t *testing.T) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()
	config.IPRequestsPerMinute = 2
	_, cidr, _ := net.ParseCIDR("10.0.0.1/32")
	config.TrustedProxies = []*net.IPNet{cidr}

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Test X-Forwarded-For header
	req1 := httptest.NewRequest("POST", "/session", nil)
	req1.RemoteAddr = "10.0.0.1:12345" // Proxy IP
	req1.Header.Set("X-Forwarded-For", "203.0.113.50")

	req2 := httptest.NewRequest("POST", "/session", nil)
	req2.RemoteAddr = "10.0.0.1:12346" // Same proxy, different port
	req2.Header.Set("X-Forwarded-For", "203.0.113.50")

	// Both requests from same real IP (X-Forwarded-For)
	allowed, _, _ := rl.CheckLoginAllowed(req1, "user@example.com")
	if !allowed {
		t.Error("First request should be allowed")
	}
	rl.RecordLoginAttempt(req1, "user@example.com", false)

	allowed, _, _ = rl.CheckLoginAllowed(req2, "user@example.com")
	if !allowed {
		t.Error("Second request should be allowed")
	}
	rl.RecordLoginAttempt(req2, "user@example.com", false)

	// Third request should be rate limited
	req3 := httptest.NewRequest("POST", "/session", nil)
	req3.RemoteAddr = "10.0.0.1:12347"
	req3.Header.Set("X-Forwarded-For", "203.0.113.50")

	allowed, reason, _ := rl.CheckLoginAllowed(req3, "user@example.com")
	if allowed {
		t.Error("Third request should be rate limited (same X-Forwarded-For IP)")
	}
	if reason != "Too many login attempts, please wait a minute" {
		t.Errorf("Expected per-minute limit, got: %s", reason)
	}
}

// TestRateLimiter_XForwardedForSpoofResistant verifies that a client cannot
// escape per-IP limits by prepending a forged X-Forwarded-For entry. The proxy
// appends the real client IP on the right; getClientIP must walk right-to-left
// past trusted-proxy hops and return that real IP, ignoring the spoofed left
// entries — so every attempt lands in the same bucket regardless of the forged
// value.
func TestRateLimiter_XForwardedForSpoofResistant(t *testing.T) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()
	config.IPRequestsPerMinute = 2
	// Two internal proxies in the chain, both trusted.
	_, edge, _ := net.ParseCIDR("10.0.0.1/32")
	_, inner, _ := net.ParseCIDR("10.0.0.2/32")
	config.TrustedProxies = []*net.IPNet{edge, inner}

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Each request forges a *different* leftmost XFF entry but is really the same
	// client (203.0.113.50), appended by the inner proxy 10.0.0.2, then by the
	// edge proxy 10.0.0.1 (the direct peer).
	makeReq := func(spoof string) *http.Request {
		req := httptest.NewRequest("POST", "/session", nil)
		req.RemoteAddr = "10.0.0.1:12345" // edge proxy (trusted)
		req.Header.Set("X-Forwarded-For", spoof+", 203.0.113.50, 10.0.0.2")
		return req
	}

	req1 := makeReq("1.2.3.4")
	req2 := makeReq("5.6.7.8")
	req3 := makeReq("9.10.11.12")

	if allowed, _, _ := rl.CheckLoginAllowed(req1, "user@example.com"); !allowed {
		t.Fatal("first request should be allowed")
	}
	rl.RecordLoginAttempt(req1, "user@example.com", false)

	if allowed, _, _ := rl.CheckLoginAllowed(req2, "user@example.com"); !allowed {
		t.Fatal("second request should be allowed")
	}
	rl.RecordLoginAttempt(req2, "user@example.com", false)

	// Despite different forged left entries, all three resolve to 203.0.113.50,
	// so the third exceeds the per-minute cap.
	if allowed, _, _ := rl.CheckLoginAllowed(req3, "user@example.com"); allowed {
		t.Error("third request should be rate limited: spoofed XFF must not create a fresh IP bucket")
	}

	// Sanity: getClientIP resolves the real appended client, not the spoof.
	if got := getClientIP(req1, config.TrustedProxies); got != "203.0.113.50" {
		t.Errorf("getClientIP = %q, want 203.0.113.50 (real client, not spoofed left entry)", got)
	}
}

// TestRateLimiter_XForwardedForUntrustedPeerIgnored verifies that when the
// direct peer is NOT a trusted proxy, forwarded headers are ignored entirely
// and the peer's real address is used.
func TestRateLimiter_XForwardedForUntrustedPeerIgnored(t *testing.T) {
	config := DefaultRateLimitConfig()
	_, trusted, _ := net.ParseCIDR("10.0.0.1/32")
	config.TrustedProxies = []*net.IPNet{trusted}

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "198.51.100.9:5555" // arbitrary client, not a trusted proxy
	req.Header.Set("X-Forwarded-For", "203.0.113.50")

	if got := getClientIP(req, config.TrustedProxies); got != "198.51.100.9" {
		t.Errorf("getClientIP = %q, want 198.51.100.9 (forged XFF from untrusted peer must be ignored)", got)
	}
}

func TestRateLimiter_XRealIPHandling(t *testing.T) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()
	config.IPRequestsPerMinute = 2
	_, cidr2, _ := net.ParseCIDR("10.0.0.2/32")
	_, cidr3, _ := net.ParseCIDR("10.0.0.3/32")
	_, cidr4, _ := net.ParseCIDR("10.0.0.4/32")
	config.TrustedProxies = []*net.IPNet{cidr2, cidr3, cidr4}

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Test X-Real-IP header
	req1 := httptest.NewRequest("POST", "/session", nil)
	req1.RemoteAddr = "10.0.0.2:54321"
	req1.Header.Set("X-Real-IP", "198.51.100.77")

	req2 := httptest.NewRequest("POST", "/session", nil)
	req2.RemoteAddr = "10.0.0.3:54322"
	req2.Header.Set("X-Real-IP", "198.51.100.77")

	allowed, _, _ := rl.CheckLoginAllowed(req1, "user@example.com")
	if !allowed {
		t.Error("First request should be allowed")
	}
	rl.RecordLoginAttempt(req1, "user@example.com", false)

	allowed, _, _ = rl.CheckLoginAllowed(req2, "user@example.com")
	if !allowed {
		t.Error("Second request should be allowed")
	}
	rl.RecordLoginAttempt(req2, "user@example.com", false)

	req3 := httptest.NewRequest("POST", "/session", nil)
	req3.RemoteAddr = "10.0.0.4:54323"
	req3.Header.Set("X-Real-IP", "198.51.100.77")

	allowed, _, _ = rl.CheckLoginAllowed(req3, "user@example.com")
	if allowed {
		t.Error("Third request should be rate limited (same X-Real-IP)")
	}
}

func TestRateLimiter_CleanupRemovesOldEntries(t *testing.T) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Add some entries
	for i := 0; i < 5; i++ {
		req := httptest.NewRequest("POST", "/session", nil)
		req.RemoteAddr = "192.168.100." + string(rune('1'+i)) + ":12345"
		rl.RecordLoginAttempt(req, "user"+string(rune('1'+i))+"@example.com", false)
	}

	// Verify entries exist
	rl.mu.RLock()
	ipCount := len(rl.ipMap)
	userCount := len(rl.userMap)
	rl.mu.RUnlock()

	if ipCount != 5 {
		t.Errorf("Expected 5 IP entries, got %d", ipCount)
	}
	if userCount != 5 {
		t.Errorf("Expected 5 user entries, got %d", userCount)
	}

	// Manually trigger cleanup with old cutoff (simulates 2+ hours passing)
	rl.cleanup()

	// Entries should still exist (not old enough)
	rl.mu.RLock()
	ipCountAfter := len(rl.ipMap)
	rl.mu.RUnlock()

	if ipCountAfter != 5 {
		t.Errorf("Recent entries should not be cleaned, got %d entries", ipCountAfter)
	}
}

func TestRateLimiter_DisabledRateLimiter(t *testing.T) {
	// nil rate limiter should allow all requests
	var rl *RateLimiter = nil

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "1.2.3.4:12345"

	allowed, reason, retryAfter := rl.CheckLoginAllowed(req, "user@example.com")
	if !allowed {
		t.Error("Nil rate limiter should allow all requests")
	}
	if reason != "" {
		t.Errorf("Expected empty reason, got: %s", reason)
	}
	if retryAfter != 0 {
		t.Errorf("Expected zero retry after, got: %v", retryAfter)
	}

	// Recording should not panic
	rl.RecordLoginAttempt(req, "user@example.com", false)
}

func TestRateLimiter_ConcurrentAccess(t *testing.T) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()

	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	// Simulate concurrent requests from multiple goroutines
	done := make(chan bool)
	requests := 100

	for i := 0; i < requests; i++ {
		go func(id int) {
			req := httptest.NewRequest("POST", "/session", nil)
			req.RemoteAddr = "192.0.2." + string(rune('1'+(id%250))) + ":12345"

			allowed, _, _ := rl.CheckLoginAllowed(req, "concurrent@example.com")
			if allowed {
				rl.RecordLoginAttempt(req, "concurrent@example.com", id%2 == 0)
			}
			done <- true
		}(i)
	}

	// Wait for all goroutines
	for i := 0; i < requests; i++ {
		<-done
	}

	// If we got here without panic, concurrent access is safe
	rl.mu.RLock()
	_ = len(rl.ipMap) // Just verify we can read
	rl.mu.RUnlock()
}

func TestDefaultRateLimitConfig(t *testing.T) {
	config := DefaultRateLimitConfig()

	if config.IPRequestsPerMinute != 5 {
		t.Errorf("Expected default IPRequestsPerMinute=5, got %d", config.IPRequestsPerMinute)
	}
	if config.IPRequestsPerHour != 20 {
		t.Errorf("Expected default IPRequestsPerHour=20, got %d", config.IPRequestsPerHour)
	}
	if config.UsernameFailsPerQuarter != 5 {
		t.Errorf("Expected default UsernameFailsPerQuarter=5, got %d", config.UsernameFailsPerQuarter)
	}
	if config.UsernameFailsPerHour != 10 {
		t.Errorf("Expected default UsernameFailsPerHour=10, got %d", config.UsernameFailsPerHour)
	}
	if config.GlobalRequestsPerSecond != 100 {
		t.Errorf("Expected default GlobalRequestsPerSecond=100, got %d", config.GlobalRequestsPerSecond)
	}
	if config.LockoutDuration != 15*time.Minute {
		t.Errorf("Expected default LockoutDuration=15min, got %v", config.LockoutDuration)
	}
}

func BenchmarkRateLimiter_CheckLoginAllowed(b *testing.B) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()
	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "203.0.113.100:12345"

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		rl.CheckLoginAllowed(req, "bench@example.com")
	}
}

func BenchmarkRateLimiter_RecordLoginAttempt(b *testing.B) {
	logger := &mockLogger{}
	config := DefaultRateLimitConfig()
	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "203.0.113.101:12345"

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		rl.RecordLoginAttempt(req, "bench@example.com", false)
	}
}

// mockBroadcaster implements ClusterBroadcaster for testing
type mockBroadcaster struct {
	messages [][]byte
}

func (m *mockBroadcaster) Broadcast(msg []byte) {
	m.messages = append(m.messages, msg)
}

func TestDistributedRateLimiter(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     3,
		IPRequestsPerHour:       10,
		UsernameFailsPerQuarter: 5,
		UsernameFailsPerHour:    10,
		GlobalRequestsPerSecond: 100,
		LockoutDuration:         15 * time.Minute,
	}

	broadcaster := &mockBroadcaster{}

	// Create Node A
	rlA := NewRateLimiter(config, logger, broadcaster)
	defer rlA.Close()

	// Create Node B (will receive messages from A)
	rlB := NewRateLimiter(config, logger, nil)
	defer rlB.Close()

	// 1. Simulate 3 failed logins on Node A
	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.55:12345"
	username := "cluster@example.com"

	for i := 0; i < 3; i++ {
		rlA.RecordLoginAttempt(req, username, false)
	}

	// Verify Node A broadcasted 3 messages
	if len(broadcaster.messages) != 3 {
		t.Fatalf("Expected 3 broadcast messages, got %d", len(broadcaster.messages))
	}

	// 2. Feed those messages to Node B
	for _, msg := range broadcaster.messages {
		rlB.HandleClusterMessage(msg)
	}

	// 3. Node B should now block the 4th attempt from the same IP
	reqB := httptest.NewRequest("POST", "/session", nil)
	reqB.RemoteAddr = "10.0.0.55:54321" // Same IP, different port

	allowed, reason, _ := rlB.CheckLoginAllowed(reqB, username)
	if allowed {
		t.Error("Node B should block the request based on distributed rate limits from Node A")
	}
	if reason != "Too many login attempts, please wait a minute" {
		t.Errorf("Expected per-minute rate limit message on Node B, got: %s", reason)
	}

	// 4. Simulate successful login on Node A
	rlA.RecordLoginAttempt(req, username, true)

	// Send the success message to Node B
	rlB.HandleClusterMessage(broadcaster.messages[3])

	// Verify user failures were cleared on Node B
	rlB.mu.RLock()
	userEntry := rlB.userMap[username]
	cleared := userEntry == nil || len(userEntry.timestamps) == 0
	rlB.mu.RUnlock()

	if !cleared {
		t.Error("Successful login broadcast should clear user failures on Node B")
	}
}

// Twenty successful logins in an hour from one address are twenty colleagues
// behind a NAT, not a brute-force run. Locking that IP out takes the office
// offline and stops nothing.
func TestRateLimiter_SuccessfulLoginsDoNotLockOutTheIP(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     0, // not under test
		IPRequestsPerHour:       5,
		UsernameFailsPerQuarter: 100,
		UsernameFailsPerHour:    100,
		GlobalRequestsPerSecond: 1000,
		LockoutDuration:         10 * time.Minute,
	}
	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.9:54321"

	for i := 0; i < 20; i++ {
		if allowed, reason, _ := rl.CheckLoginAllowed(req, "colleague@example.com"); !allowed {
			t.Fatalf("successful login %d was refused: %s", i+1, reason)
		}
		rl.RecordLoginAttempt(req, "colleague@example.com", true)
	}
}

// A correct password ends a guessing run, so it clears the IP's failure streak
// — the same thing that has always happened for the username.
func TestRateLimiter_SuccessClearsTheIPFailureStreak(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerHour:       5,
		UsernameFailsPerQuarter: 100,
		UsernameFailsPerHour:    100,
		GlobalRequestsPerSecond: 1000,
		LockoutDuration:         10 * time.Minute,
	}
	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.10:54321"

	for i := 0; i < 4; i++ {
		rl.RecordLoginAttempt(req, "user@example.com", false)
	}
	rl.RecordLoginAttempt(req, "user@example.com", true)

	for i := 0; i < 4; i++ {
		if allowed, reason, _ := rl.CheckLoginAllowed(req, "user@example.com"); !allowed {
			t.Fatalf("attempt %d after a success was refused: %s", i+1, reason)
		}
		rl.RecordLoginAttempt(req, "user@example.com", false)
	}
}

// Every ageing-out test in this file is `after(cutoff)`, so a peer timestamp in
// the future never leaves any window — the IP or account it names would be
// locked out permanently, by a clock.
func TestRateLimiter_ClusterEventTimestampsAreClamped(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     3,
		IPRequestsPerHour:       100,
		UsernameFailsPerQuarter: 100,
		UsernameFailsPerHour:    100,
		GlobalRequestsPerSecond: 1000,
		LockoutDuration:         10 * time.Minute,
	}
	rl := NewRateLimiter(config, logger, nil)
	defer rl.Close()

	future := time.Now().Add(48 * time.Hour)
	for i := 0; i < 3; i++ {
		data, err := json.Marshal(RateLimitEvent{IP: "10.0.0.11", Username: "u@example.com", Timestamp: future})
		if err != nil {
			t.Fatal(err)
		}
		rl.HandleClusterMessage(data)
	}

	rl.mu.Lock()
	entry := rl.ipMap["10.0.0.11"]
	rl.mu.Unlock()
	if entry == nil {
		t.Fatal("expected the cluster event to be recorded")
	}
	for _, ts := range entry.timestamps {
		if ts.After(time.Now().Add(time.Minute)) {
			t.Fatalf("a peer timestamp survived unclamped: %v", ts)
		}
	}

	// A stale event changes no window it is already outside of, so it is dropped.
	stale, err := json.Marshal(RateLimitEvent{IP: "10.0.0.12", Timestamp: time.Now().Add(-72 * time.Hour)})
	if err != nil {
		t.Fatal(err)
	}
	rl.HandleClusterMessage(stale)
	rl.mu.Lock()
	_, exists := rl.ipMap["10.0.0.12"]
	rl.mu.Unlock()
	if exists {
		t.Error("a stale cluster event should not create an entry")
	}
}

// memberlist sends each broadcast RetransmitMult*ceil(log10(N+1)) times and
// does not deduplicate user messages, so on a two-node cluster every event
// reaches the peer three times. A peer that counted each copy refused a user
// after two typos, before it looked at the password.
func TestRateLimiter_ClusterEventCopiesCountOnce(t *testing.T) {
	logger := &mockLogger{}
	config := RateLimitConfig{
		IPRequestsPerMinute:     5,
		IPRequestsPerHour:       20,
		UsernameFailsPerQuarter: 5,
		UsernameFailsPerHour:    10,
		GlobalRequestsPerSecond: 100,
		LockoutDuration:         15 * time.Minute,
	}
	broadcaster := &mockBroadcaster{}
	rlA := NewRateLimiter(config, logger, broadcaster)
	defer rlA.Close()
	rlB := NewRateLimiter(config, logger, nil)
	defer rlB.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.60:12345"
	username := "typo@example.com"
	rlA.RecordLoginAttempt(req, username, false)
	rlA.RecordLoginAttempt(req, username, false)

	for _, msg := range broadcaster.messages {
		for i := 0; i < 3; i++ {
			rlB.HandleClusterMessage(msg)
		}
	}

	rlB.mu.RLock()
	ipEntry, userEntry := rlB.ipMap["10.0.0.60"], rlB.userMap[username]
	rlB.mu.RUnlock()
	if ipEntry == nil || userEntry == nil {
		t.Fatal("expected the cluster events to be recorded")
	}
	if len(ipEntry.timestamps) != 2 || len(userEntry.timestamps) != 2 {
		t.Fatalf("two attempts delivered three times each counted as %d IP attempts and %d username failures, want 2 and 2",
			len(ipEntry.timestamps), len(userEntry.timestamps))
	}

	reqB := httptest.NewRequest("POST", "/session", nil)
	reqB.RemoteAddr = "10.0.0.61:54321"
	if allowed, reason, _ := rlB.CheckLoginAllowed(reqB, username); !allowed {
		t.Fatalf("two typos on another node locked the account: %s", reason)
	}
}

// What a receiver deduplicates on: every broadcast attempt names itself.
func TestRateLimiter_BroadcastAttemptsCarryDistinctIDs(t *testing.T) {
	broadcaster := &mockBroadcaster{}
	rl := NewRateLimiter(RateLimitConfig{}, &mockLogger{}, broadcaster)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.63:12345"
	for i := 0; i < 3; i++ {
		rl.RecordLoginAttempt(req, "ids@example.com", i == 2)
	}

	seen := map[string]bool{}
	for _, msg := range broadcaster.messages {
		var fields map[string]interface{}
		if err := json.Unmarshal(msg, &fields); err != nil {
			t.Fatal(err)
		}
		id, _ := fields["id"].(string)
		if id == "" || seen[id] {
			t.Fatalf("each broadcast attempt needs its own id, got %q in %s", id, msg)
		}
		seen[id] = true
	}
}

// A node from before event IDs sends none, and its events are still applied
// one each during a rolling upgrade: an empty ID names no event, so two of
// them are not one event seen twice.
func TestRateLimiter_ClusterEventsWithoutIDStillCount(t *testing.T) {
	config := RateLimitConfig{
		IPRequestsPerMinute:     100,
		IPRequestsPerHour:       100,
		UsernameFailsPerQuarter: 100,
		UsernameFailsPerHour:    100,
		GlobalRequestsPerSecond: 1000,
		LockoutDuration:         10 * time.Minute,
	}
	rl := NewRateLimiter(config, &mockLogger{}, nil)
	defer rl.Close()

	for i := 0; i < 2; i++ {
		data, err := json.Marshal(RateLimitEvent{IP: "10.0.0.62", Username: "old@example.com", Timestamp: time.Now()})
		if err != nil {
			t.Fatal(err)
		}
		rl.HandleClusterMessage(data)
	}

	rl.mu.RLock()
	entry := rl.ipMap["10.0.0.62"]
	rl.mu.RUnlock()
	if entry == nil || len(entry.timestamps) != 2 {
		t.Fatalf("two events without an ID should count twice, got %v", entry)
	}
}

// The IDs a node remembers are pruned with the rest of its state: one past
// HandleClusterMessage's stale cutoff can never be applied again.
func TestRateLimiter_SeenEventIDsAgeOut(t *testing.T) {
	rl := NewRateLimiter(RateLimitConfig{}, &mockLogger{}, nil)
	defer rl.Close()

	rl.mu.Lock()
	rl.seen["old"] = time.Now().Add(-3 * time.Hour)
	rl.seen["recent"] = time.Now()
	rl.mu.Unlock()

	rl.cleanup()

	rl.mu.RLock()
	_, old := rl.seen["old"]
	_, recent := rl.seen["recent"]
	rl.mu.RUnlock()
	if old || !recent {
		t.Fatalf("after cleanup: old kept=%v, recent kept=%v; want false, true", old, recent)
	}
}

// An attempt another node's mail server could not check counts towards the
// address's burst window like any attempt, and towards no run of failures,
// for the address or the account.
func TestRateLimiter_ClusterLoginErrorsAreNotFailures(t *testing.T) {
	config := RateLimitConfig{
		IPRequestsPerMinute:     100,
		IPRequestsPerHour:       100,
		UsernameFailsPerQuarter: 100,
		UsernameFailsPerHour:    100,
		GlobalRequestsPerSecond: 1000,
		LockoutDuration:         10 * time.Minute,
	}
	rl := NewRateLimiter(config, &mockLogger{}, nil)
	defer rl.Close()

	for _, event := range []map[string]any{
		{"id": "failure", "ip": "10.0.0.70", "username": "outage@example.com", "success": false},
		{"id": "error-named", "ip": "10.0.0.70", "username": "outage@example.com", "success": false, "errored": true},
		{"id": "error", "ip": "10.0.0.70", "success": false, "errored": true},
	} {
		event["timestamp"] = time.Now()
		data, err := json.Marshal(event)
		if err != nil {
			t.Fatal(err)
		}
		rl.HandleClusterMessage(data)
	}

	rl.mu.RLock()
	defer rl.mu.RUnlock()
	ipEntry, userEntry := rl.ipMap["10.0.0.70"], rl.userMap["outage@example.com"]
	if ipEntry == nil || userEntry == nil {
		t.Fatal("expected the cluster events to be recorded")
	}
	if len(ipEntry.timestamps) != 3 || len(ipEntry.failures) != 1 || len(userEntry.timestamps) != 1 {
		t.Errorf("one failure and two errors counted as %d attempts, %d failures for the address and %d for the account; want 3, 1 and 1",
			len(ipEntry.timestamps), len(ipEntry.failures), len(userEntry.timestamps))
	}
}

// lockProbe is a broadcaster that notes whether the rate limiter's lock is
// held while it is called.
type lockProbe struct {
	rl   *RateLimiter
	held []bool
}

func (p *lockProbe) Broadcast(msg []byte) {
	free := p.rl.mu.TryLock()
	if free {
		p.rl.mu.Unlock()
	}
	p.held = append(p.held, !free)
}

// The cluster sends a broadcast to every other node as it is made, a datagram
// apiece, and every login check waits on the rate limiter's lock.
func TestRateLimiter_BroadcastsOutsideTheLock(t *testing.T) {
	probe := &lockProbe{}
	rl := NewRateLimiter(DefaultRateLimitConfig(), &mockLogger{}, probe)
	defer rl.Close()
	probe.rl = rl

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.71:12345"
	rl.RecordLoginAttempt(req, "probe@example.com", false)
	rl.RecordLoginAttempt(req, "probe@example.com", true)

	if len(probe.held) != 2 || probe.held[0] || probe.held[1] {
		t.Errorf("lock held during each broadcast: %v, want [false false]", probe.held)
	}
}

// An attempt that ended in an error is an attempt for the address's burst
// window, and no failure: it neither adds to a run of them nor ends one. The
// other nodes are told of it without the username.
func TestRateLimiter_LoginErrorsAreAttemptsNotFailures(t *testing.T) {
	broadcaster := &mockBroadcaster{}
	rl := NewRateLimiter(DefaultRateLimitConfig(), &mockLogger{}, broadcaster)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.72:12345"
	username := "errors@example.com"
	rl.RecordLoginAttempt(req, username, false)
	rl.RecordLoginError(req)
	rl.RecordLoginError(req)

	rl.mu.RLock()
	ipEntry, userEntry := rl.ipMap["10.0.0.72"], rl.userMap[username]
	global := len(rl.globalTS)
	rl.mu.RUnlock()
	if len(ipEntry.timestamps) != 3 || len(ipEntry.failures) != 1 || len(userEntry.timestamps) != 1 || global != 3 {
		t.Errorf("a failure and two errors counted as %d attempts and %d failures for the address, %d failures for the account and %d attempts in all; want 3, 1, 1 and 3",
			len(ipEntry.timestamps), len(ipEntry.failures), len(userEntry.timestamps), global)
	}

	if len(broadcaster.messages) != 3 {
		t.Fatalf("%d attempts broadcast, want 3", len(broadcaster.messages))
	}
	for _, msg := range broadcaster.messages[1:] {
		var event RateLimitEvent
		if err := json.Unmarshal(msg, &event); err != nil {
			t.Fatal(err)
		}
		if !event.Errored || event.Success || event.Username != "" || event.IP != "10.0.0.72" || event.ID == "" {
			t.Errorf("an error was broadcast as %s", msg)
		}
	}
}

func TestRateLimiter_LoginErrorsBroadcastOutsideTheLock(t *testing.T) {
	probe := &lockProbe{}
	rl := NewRateLimiter(DefaultRateLimitConfig(), &mockLogger{}, probe)
	defer rl.Close()
	probe.rl = rl

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "10.0.0.73:12345"
	rl.RecordLoginError(req)

	if len(probe.held) != 1 || probe.held[0] {
		t.Errorf("lock held during the broadcast: %v, want [false]", probe.held)
	}
}

// Server.Close calls three teardowns and the other two are already guarded, so
// this one has to tolerate a second call too.
func TestRateLimiter_CloseIsIdempotent(t *testing.T) {
	rl := NewRateLimiter(RateLimitConfig{}, NewLogger(), nil)
	rl.Close()
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("second Close panicked: %v", r)
		}
	}()
	rl.Close()
}

// Each code counts once globally and once for its IP on every node.
// Both account counters follow the result, even on repeated delivery.
func TestRateLimiter_OneClusterAttemptPerCode(t *testing.T) {
	bus := &mockBroadcaster{}
	source := NewRateLimiter(DefaultRateLimitConfig(), &mockLogger{}, bus)
	defer source.Close()
	peer := NewRateLimiter(DefaultRateLimitConfig(), &mockLogger{}, nil)
	defer peer.Close()
	req := httptest.NewRequest("POST", "/", nil)
	session := &Session{username: "ada", address: "Ada@EXAMPLE.COM"}

	check := func(name string, rl *RateLimiter, attempts, failures int) {
		t.Helper()
		rl.mu.RLock()
		defer rl.mu.RUnlock()
		if got := len(rl.globalTS); got != attempts {
			t.Errorf("%s counted %d global attempts, want %d", name, got, attempts)
		}
		if ip := rl.ipMap[getClientIP(req, nil)]; ip == nil || len(ip.timestamps) != attempts {
			t.Errorf("%s IP entry = %+v, want %d attempts", name, ip, attempts)
		}
		for _, key := range []string{session.Username(), secondFactorUser("ada@example.com")} {
			if entry := rl.userMap[key]; entry == nil || len(entry.timestamps) != failures {
				t.Errorf("%s entry for %q = %+v, want %d failures", name, key, entry, failures)
			}
		}
	}
	for _, step := range []struct {
		success            bool
		attempts, failures int
	}{{false, 1, 1}, {true, 2, 0}} {
		source.RecordSecondFactorAttempt(req, session, step.success)
		if len(bus.messages) != 1 {
			t.Fatalf("one code produced %d cluster events, want one", len(bus.messages))
		}
		peer.HandleClusterMessage(bus.messages[0])
		peer.HandleClusterMessage(bus.messages[0])
		bus.messages = nil
		check("source", source, step.attempts, step.failures)
		check("peer", peer, step.attempts, step.failures)
	}
}

// Checking whether a sign-in is allowed does not allocate map entries before an
// attempt is recorded, and refuses oversized usernames without keeping them.
func TestRateLimiter_CheckDoesNotAllocateEntriesAndCapsUsernameLength(t *testing.T) {
	rl := NewRateLimiter(DefaultRateLimitConfig(), &mockLogger{}, nil)
	defer rl.Close()

	req := httptest.NewRequest("POST", "/session", nil)
	req.RemoteAddr = "203.0.113.200:12345"

	allowed, _, _ := rl.CheckLoginAllowed(req, "check-only@example.com")
	if !allowed {
		t.Fatal("initial check should be allowed")
	}

	rl.mu.RLock()
	ipEntries := len(rl.ipMap)
	userEntries := len(rl.userMap)
	rl.mu.RUnlock()
	if ipEntries != 0 || userEntries != 0 {
		t.Fatalf("CheckLoginAllowed allocated %d IP entries and %d user entries before any attempt was recorded", ipEntries, userEntries)
	}

	oversized := string(make([]byte, 4096))
	if allowed, _, _ := rl.CheckLoginAllowed(req, oversized); allowed {
		t.Error("oversized username was allowed by CheckLoginAllowed")
	}
	rl.RecordLoginAttempt(req, oversized, false)
	rl.mu.RLock()
	_, keptOversized := rl.userMap[oversized]
	rl.mu.RUnlock()
	if keptOversized {
		t.Error("oversized username was stored in userMap")
	}
}

func TestRateLimiter_TrackingCapacity(t *testing.T) {
	rl := NewRateLimiter(DefaultRateLimitConfig(), &NilLogger{}, nil)
	defer rl.Close()
	rl.maxKeys, rl.maxEvents = 1, 1
	req := httptest.NewRequest(http.MethodPost, "/session", nil)
	rl.RecordLoginAttempt(req, "ada", false)
	if ok, _, _ := rl.CheckLoginAllowed(req, "ada"); !ok {
		t.Error("an existing counter must remain usable at capacity")
	}
	if ok, reason, _ := rl.CheckLoginAllowed(req, "bob"); ok || reason != ReasonServerBusy {
		t.Error("a new login needs room for its counter")
	}
	req.RemoteAddr = "192.0.2.7:8888"
	if ok, reason, _ := rl.CheckLoginAllowed(req, "ada"); ok || reason != ReasonServerBusy {
		t.Error("a new address needs room for its counter")
	}
	rl.RecordLoginError(req)
	rl.RecordLoginAttempt(req, "bob", false)
	for _, id := range []string{"a", "a", "b"} {
		raw, err := json.Marshal(RateLimitEvent{ID: id, IP: "192.0.2.8", Username: "bea", Timestamp: time.Now()})
		if err != nil {
			t.Fatal(err)
		}
		rl.HandleClusterMessage(raw)
	}
	if len(rl.ipMap) != 1 || len(rl.userMap) != 1 || rl.userMap["ada"] == nil || len(rl.seen) != 1 || len(rl.globalTS) != 4 {
		t.Fatalf("got %d addresses, %d accounts, %d events and %d attempts", len(rl.ipMap), len(rl.userMap), len(rl.seen), len(rl.globalTS))
	}
}

func TestRateLimiter_HistoryKeepsNewestAttempts(t *testing.T) {
	rl := NewRateLimiter(DefaultRateLimitConfig(), &NilLogger{}, nil)
	defer rl.Close()
	req := httptest.NewRequest(http.MethodPost, "/session", nil)
	for range 120 {
		rl.RecordLoginAttempt(req, "ada", false)
	}
	raw, _ := json.Marshal(RateLimitEvent{IP: getClientIP(req, nil), Username: "ada", Timestamp: time.Now().Add(-90 * time.Minute)})
	rl.HandleClusterMessage(raw)
	ip := rl.ipMap[getClientIP(req, nil)]
	if len(ip.timestamps) != 5 || len(ip.failures) != 20 || len(rl.userMap["ada"].timestamps) != 10 || len(rl.globalTS) != 100 {
		t.Fatal("history should hold only the newest attempts needed for each threshold")
	}
	rl.cleanup()
	if allowed, reason, _ := rl.CheckLoginAllowed(req, "ada"); allowed || reason != ReasonServerBusy {
		t.Fatal("an old report displaced a recent attempt")
	}
}
