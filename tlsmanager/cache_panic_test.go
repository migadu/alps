package tlsmanager

import (
	"context"
	"log/slog"
	"strings"
	"testing"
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
