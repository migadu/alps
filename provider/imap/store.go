package imap

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"reflect"
	"strings"
	"sync"

	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
)

var warnTransientStore sync.Once

func newStore(client *imapclient.Client) (provider.Store, error) {
	s, err := newIMAPStore(client)
	if err == nil {
		return s, nil
	} else if !errors.Is(err, errIMAPMetadataUnsupported) {
		return nil, err
	}
	warnTransientStore.Do(func() {
		log.Print("alps/provider: IMAP server doesn't support the METADATA extension, using transient store instead")
	})
	return newMemoryStore(), nil
}

type memoryStore struct {
	locker  sync.RWMutex
	entries map[string]interface{}
}

func newMemoryStore() *memoryStore {
	return &memoryStore{entries: make(map[string]interface{})}
}

// Ephemeral marks the store as one that keeps nothing past its connection
// (see provider.EphemeralStore).
func (s *memoryStore) Ephemeral() {}

func (s *memoryStore) Get(key string, out interface{}) error {
	s.locker.RLock()
	defer s.locker.RUnlock()

	v, ok := s.entries[key]
	if !ok {
		return provider.ErrNoStoreEntry
	}

	// Try direct assignment first
	outVal := reflect.ValueOf(out).Elem()
	vVal := reflect.ValueOf(v)

	if outVal.Type() == vVal.Type() {
		outVal.Set(vVal)
		return nil
	}

	// If types differ, bridge via JSON (allows map[string]interface{} -> struct or vice versa)
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return json.Unmarshal(b, out)
}

func (s *memoryStore) Put(key string, v interface{}) error {
	s.locker.Lock()
	defer s.locker.Unlock()

	if v == nil {
		delete(s.entries, key)
		return nil
	}

	// Always store the dereferenced value so Get can assign it correctly
	val := reflect.ValueOf(v)
	if val.Kind() == reflect.Ptr {
		s.entries[key] = val.Elem().Interface()
	} else {
		s.entries[key] = v
	}
	return nil
}

// imapStore keeps each entry in the server's METADATA, and caches it as the
// JSON the server holds. Callers decode the same entry into different types:
// signing in reads only the auto-logout from the settings, a listing only the
// threading choice, the settings page all of it. Caching what the first of
// them decoded handed everyone after it that caller's part, and defaults for
// the rest, which the settings page then saved over the account's settings.
type imapStore struct {
	client *imapclient.Client
	cache  *memoryStore
}

var errIMAPMetadataUnsupported = fmt.Errorf("provider: IMAP server doesn't support METADATA extension")

func newIMAPStore(client *imapclient.Client) (*imapStore, error) {
	if caps := client.Caps(); !caps.Has(imap.CapMetadata) && !caps.Has(imap.CapMetadataServer) {
		return nil, errIMAPMetadataUnsupported
	}
	return &imapStore{client, newMemoryStore()}, nil
}

func (s *imapStore) key(key string) string {
	return "/private/vendor/alps/" + key
}

// Get reports an entry it cannot decode as an error, not as a missing entry.
// Callers take a missing entry for a new account and write their own record
// over it, so an entry that one version of alps could not read was replaced
// with defaults. A decode error keeps the json error for errors.As; for a
// value of the wrong type, encoding/json has still filled in the rest.
//
// An entry that is not there is cached too, as an empty one. An account that
// never saved its settings has none, and every page listed reads them: each
// read was a GETMETADATA.
func (s *imapStore) Get(key string, out interface{}) error {
	var cached json.RawMessage
	if err := s.cache.Get(key, &cached); err == nil {
		if len(cached) == 0 {
			return provider.ErrNoStoreEntry
		}
		return decodeStoreEntry(key, cached, out)
	} else if !errors.Is(err, provider.ErrNoStoreEntry) {
		return err
	}

	data, err := s.client.GetMetadata("", []string{s.key(key)}, nil).Wait()
	if err != nil {
		return fmt.Errorf("provider/imap: failed to fetch IMAP store entry %q: %v", key, err)
	}
	entries := data.Entries
	v, ok := entries[s.key(key)]
	if !ok || v == nil || len(*v) == 0 || string(*v) == "NIL" {
		if err := s.cache.Put(key, json.RawMessage{}); err != nil {
			return err
		}
		return provider.ErrNoStoreEntry
	}
	raw := bytes.Clone(*v)
	if json.Valid(raw) {
		if err := s.cache.Put(key, json.RawMessage(raw)); err != nil {
			return err
		}
	}
	return decodeStoreEntry(key, raw, out)
}

// GetFresh asks the server, whatever this connection has cached: the cache
// lasts as long as the connection, and another client, or another session of
// this one, may have written the entry since.
func (s *imapStore) GetFresh(key string, out interface{}) error {
	if err := s.cache.Put(key, nil); err != nil {
		return err
	}
	return s.Get(key, out)
}

// List never uses the per-connection cache. DEPTH infinity is standard RFC
// 5464; no vendor command, mailbox, or second database is involved.
func (s *imapStore) List(prefix string) (map[string]json.RawMessage, error) {
	root := s.key(prefix)
	data, err := s.client.GetMetadata("", []string{root}, &imap.GetMetadataOptions{Depth: imap.GetMetadataDepthInfinity}).Wait()
	if err != nil {
		return nil, fmt.Errorf("provider/imap: listing shared metadata: %w", err)
	}
	if data.LongEntries != 0 {
		return nil, fmt.Errorf("provider/imap: shared metadata listing was truncated")
	}
	entries := make(map[string]json.RawMessage)
	for key, value := range data.Entries {
		key = strings.ToLower(key)
		if key != root && !strings.HasPrefix(key, root+"/") {
			return nil, fmt.Errorf("provider/imap: unexpected shared metadata entry %q", key)
		}
		if value != nil {
			entries[strings.TrimPrefix(key, "/private/vendor/alps/")] = bytes.Clone(*value)
		}
	}
	return entries, nil
}

func decodeStoreEntry(key string, raw []byte, out interface{}) error {
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("provider/imap: failed to decode IMAP store entry %q: %w", key, err)
	}
	return nil
}

func (s *imapStore) Put(key string, v interface{}) error {
	return s.put(key, v, true)
}

func (s *imapStore) PutUncached(key string, v interface{}) error {
	return s.put(key, v, false)
}

func (s *imapStore) put(key string, v interface{}, keep bool) error {
	var bPtr *[]byte
	if v != nil {
		b, err := json.Marshal(v)
		if err != nil {
			return fmt.Errorf("provider/imap: failed to marshal IMAP store entry %q: %v", key, err)
		}
		bPtr = &b
	}
	entries := map[string]*[]byte{s.key(key): bPtr}
	if err := s.client.SetMetadata("", entries).Wait(); err != nil {
		// RFC 5464 §4.3: the METADATA code comes with MAXSIZE, TOOMANY or
		// NOPRIVATE, none of which another try changes.
		var refused *imap.Error
		if errors.As(err, &refused) && refused.Code == "METADATA" {
			return fmt.Errorf("%w %q: %v", provider.ErrStoreRefused, key, err)
		}
		return fmt.Errorf("provider/imap: failed to put IMAP store entry %q: %v", key, err)
	}
	if !keep {
		return s.cache.Put(key, nil)
	}

	if bPtr == nil {
		return s.cache.Put(key, json.RawMessage{})
	}
	return s.cache.Put(key, json.RawMessage(*bPtr))
}
