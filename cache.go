package alps

import (
	"strings"
	"sync"
	"time"

	"github.com/migadu/alps/internal/safego"
)

// CacheEntry holds a cached value with expiration time.
type CacheEntry struct {
	Value      interface{}
	Expiration time.Time
}

// Cache is a simple in-memory cache with expiration.
type Cache struct {
	mu      sync.RWMutex
	entries map[string]*CacheEntry
	ttl     time.Duration
}

// cacheCleanupManager manages cleanup for all cache instances
type cacheCleanupManager struct {
	mu     sync.RWMutex
	caches []*Cache
	once   sync.Once
	stop   chan struct{}
}

var globalCleanupManager = &cacheCleanupManager{
	stop: make(chan struct{}),
}

// startGlobalCleanup starts the global cleanup goroutine (called once)
func (m *cacheCleanupManager) startGlobalCleanup() {
	m.once.Do(func() {
		go m.cleanupLoop()
	})
}

// cleanupLoop is the single global cleanup goroutine. Each cache's sweep
// recovers on its own (see cleanupExpiredSafely); the recover here is for the
// loop itself, which would otherwise take the process with it.
func (m *cacheCleanupManager) cleanupLoop() {
	defer func() {
		if v := recover(); v != nil {
			safego.Log(nil)(safego.Recovered("the cache cleanup loop", v))
		}
	}()
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			m.mu.RLock()
			caches := make([]*Cache, len(m.caches))
			copy(caches, m.caches)
			m.mu.RUnlock()

			// Clean each cache
			for _, c := range caches {
				c.cleanupExpiredSafely()
			}
		case <-m.stop:
			return
		}
	}
}

// cleanupExpiredSafely runs one cache's sweep with its own recover.
//
// The recover used to be a single `defer` on cleanupLoop itself, OUTSIDE the
// for. A panic in any one cache's sweep therefore unwound the whole loop and
// the goroutine returned — permanently, because startGlobalCleanup is guarded
// by a sync.Once and can never start a replacement.
//
// The old comment called that "a fatal cache error", which understates it: the
// loop is process-wide and shared by every session's cache, so one bad entry in
// one user's cache stopped expiry for EVERY user. Nothing would then ever be
// evicted — Get returns (nil, false) for an expired entry but does not remove
// it — so the leak is unbounded and silent, on a cache holding message bodies.
//
// Per-cache recovery keeps one bad sweep from ending the loop, and the next
// tick simply tries again.
func (c *Cache) cleanupExpiredSafely() {
	defer func() {
		// A panicking sweep must not take the shared loop with it.
		if v := recover(); v != nil {
			safego.Log(nil)(safego.Recovered("a cache's sweep", v))
		}
	}()
	c.cleanupExpired()
}

// register adds a cache to the cleanup manager
func (m *cacheCleanupManager) register(c *Cache) {
	m.mu.Lock()
	m.caches = append(m.caches, c)
	m.mu.Unlock()
	m.startGlobalCleanup()
}

// unregister removes a cache from the cleanup manager
func (m *cacheCleanupManager) unregister(c *Cache) {
	m.mu.Lock()
	defer m.mu.Unlock()

	for i, cache := range m.caches {
		if cache == c {
			// Swap with the last element and nil it out to prevent memory leaks
			lastIdx := len(m.caches) - 1
			m.caches[i] = m.caches[lastIdx]
			m.caches[lastIdx] = nil
			m.caches = m.caches[:lastIdx]
			return
		}
	}
}

// NewCache creates a new cache with the given TTL.
func NewCache(ttl time.Duration) *Cache {
	c := &Cache{
		entries: make(map[string]*CacheEntry),
		ttl:     ttl,
	}
	// Register with global cleanup manager
	globalCleanupManager.register(c)
	return c
}

// Get retrieves a value from the cache.
func (c *Cache) Get(key string) (interface{}, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()

	entry, exists := c.entries[key]
	if !exists {
		return nil, false
	}

	if time.Now().After(entry.Expiration) {
		return nil, false
	}

	return entry.Value, true
}

// Set stores a value in the cache.
func (c *Cache) Set(key string, value interface{}) {
	c.mu.Lock()
	defer c.mu.Unlock()

	c.entries[key] = &CacheEntry{
		Value:      value,
		Expiration: time.Now().Add(c.ttl),
	}
}

// Replace stores value under key in place of the entry held there, keeping
// that entry's expiry, and reports whether it did: a key with no live entry
// is left without one. It is for a value patched from the one the cache held,
// which is no fresher than what it was read from, and which Set would give a
// new lifetime.
func (c *Cache) Replace(key string, value interface{}) bool {
	c.mu.Lock()
	defer c.mu.Unlock()

	entry, exists := c.entries[key]
	if !exists || time.Now().After(entry.Expiration) {
		return false
	}
	c.entries[key] = &CacheEntry{
		Value:      value,
		Expiration: entry.Expiration,
	}
	return true
}

// Update atomically transforms a live entry, keeping its original expiry.
// Missing or expired entries stay absent and do not call update. Returning nil
// deletes the entry. The callback runs under the cache lock: it must not call
// cache methods or mutate its input, which readers may still be using. Update
// reports whether a live entry was found.
func (c *Cache) Update(key string, update func(interface{}) interface{}) bool {
	c.mu.Lock()
	defer c.mu.Unlock()

	entry, exists := c.entries[key]
	if !exists || time.Now().After(entry.Expiration) {
		return false
	}
	value := update(entry.Value)
	if value == nil {
		delete(c.entries, key)
	} else {
		c.entries[key] = &CacheEntry{Value: value, Expiration: entry.Expiration}
	}
	return true
}

// Delete removes a value from the cache.
func (c *Cache) Delete(key string) {
	c.mu.Lock()
	defer c.mu.Unlock()

	delete(c.entries, key)
}

// Clear removes all entries from the cache.
func (c *Cache) Clear() {
	c.mu.Lock()
	defer c.mu.Unlock()

	c.entries = make(map[string]*CacheEntry)
}

// Close unregisters the cache from the global cleanup manager.
// Should be called when the cache is no longer needed (e.g., session cleanup).
func (c *Cache) Close() {
	globalCleanupManager.unregister(c)
}

// DeletePrefix removes all entries with keys starting with the given prefix.
func (c *Cache) DeletePrefix(prefix string) {
	c.mu.Lock()
	defer c.mu.Unlock()

	for key := range c.entries {
		if strings.HasPrefix(key, prefix) {
			delete(c.entries, key)
		}
	}
}

// GetKeysWithPrefix returns all keys that start with the given prefix.
func (c *Cache) GetKeysWithPrefix(prefix string) []string {
	c.mu.RLock()
	defer c.mu.RUnlock()

	var keys []string
	for key := range c.entries {
		if strings.HasPrefix(key, prefix) {
			keys = append(keys, key)
		}
	}
	return keys
}

// cleanupExpired removes expired entries from this cache.
// Called by the global cleanup manager.
func (c *Cache) cleanupExpired() {
	// First, find expired keys under the read lock alone, then delete them
	// under the write lock. Each lock is let go of in a defer, so a sweep
	// that panics leaves the cache in use.
	now := time.Now()
	if expiredKeys := c.expiredKeys(now); len(expiredKeys) > 0 {
		c.deleteExpired(expiredKeys, now)
	}
}

// expiredKeys lists the keys of the entries expired at now.
func (c *Cache) expiredKeys(now time.Time) []string {
	c.mu.RLock()
	defer c.mu.RUnlock()
	var expiredKeys []string
	for key, entry := range c.entries {
		if now.After(entry.Expiration) {
			expiredKeys = append(expiredKeys, key)
		}
	}
	return expiredKeys
}

// deleteExpired deletes the entries of keys that are still expired at now.
func (c *Cache) deleteExpired(keys []string, now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	for _, key := range keys {
		// Re-check expiration in case entry was updated while we didn't have the lock
		if entry, exists := c.entries[key]; exists && now.After(entry.Expiration) {
			delete(c.entries, key)
		}
	}
}
