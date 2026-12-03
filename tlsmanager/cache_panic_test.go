package tlsmanager

import (
	"context"
	"log/slog"
	"strings"
	"testing"

	"golang.org/x/crypto/acme/autocert"
)

// autocert renews a certificate on a timer goroutine of its own, and reads and
// writes the certificate store from there, where a panic in the store would
// end the process. The store autocert is given answers a panic with an error,
// and logs it with where it happened.
func TestCertificateStoreAnswersAPanicWithAnError(t *testing.T) {
	var log certificateLogBuffer
	m, err := NewManager(&Config{Enabled: true, Provider: ProviderLetsEncrypt, LetsEncrypt: &LetsEncryptConfig{
		Email: "admin@example.com", Domains: []string{"example.com"}, StorageProvider: "file", CacheDir: t.TempDir(),
	}}, slog.New(slog.NewJSONHandler(&log, nil)), func() bool { panic("leadership fell over") })
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { m.Close() })

	ctx := context.Background()
	cache := m.autocertManager.Cache
	for _, op := range []struct {
		name string
		run  func() error
	}{
		{"Get", func() error { _, err := cache.Get(ctx, "example.com"); return err }},
		{"Put", func() error { return cache.Put(ctx, "example.com", []byte("bundle")) }},
		{"Delete", func() error { return cache.Delete(ctx, "example.com") }},
	} {
		var err error
		panicked := func() (v any) {
			defer func() { v = recover() }()
			err = op.run()
			return nil
		}()
		if panicked != nil {
			t.Errorf("%s panicked: %v", op.name, panicked)
			continue
		}
		if err == nil {
			t.Errorf("%s answered no error", op.name)
		}
	}
	log.mu.Lock()
	logged := log.String()
	log.mu.Unlock()
	if !strings.Contains(logged, "leadership fell over") || !strings.Contains(logged, "cache_panic_test.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", logged)
	}
}

// panickingCache is a certificate store whose every read panics.
type panickingCache struct{ autocert.Cache }

func (panickingCache) Get(context.Context, string) ([]byte, error) { panic("store fell over") }

// The certificate warmer's panics, in a leadership check and in a pass, are
// logged with the stack where they began.
func TestWarmerPanicsAreLoggedWithTheirStack(t *testing.T) {
	var log certificateLogBuffer
	m := newWarmerTestManager(t, panickingCache{})
	m.logger = slog.New(slog.NewJSONHandler(&log, nil))
	w := newCertWarmer(m, []string{"example.com"}, false)

	m.isLeader = func() bool { panic("leadership fell over") }
	if w.isLeader() {
		t.Error("a leadership check that panicked answered leader")
	}
	m.isLeader = nil
	w.maybeWarmSafely()

	log.mu.Lock()
	logged := log.String()
	log.mu.Unlock()
	for _, panicked := range []string{"leadership fell over", "store fell over"} {
		if !strings.Contains(logged, panicked) {
			t.Errorf("%q is not logged:\n%s", panicked, logged)
		}
	}
	if strings.Count(logged, `"stack":`) < 2 || !strings.Contains(logged, "cache_panic_test.go") {
		t.Errorf("the panics are not logged with where they happened:\n%s", logged)
	}
}
