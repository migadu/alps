//go:build unix

package alpsbase

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

func TestHTTP_BIMICacheStartsPrivate(t *testing.T) {
	n := &bimiNetwork{}
	healthy(n)
	stubBIMINetwork(t, n)
	s := newTestServer(t)
	s.login()
	s.expect(s.do("GET", "/bimi/avatar?domain=brand.test", nil), http.StatusOK)
	dir := filepath.Join(os.TempDir(), bimiCacheDir)
	if info, err := os.Stat(dir); err != nil || info.Mode().Perm() != 0700 {
		t.Fatalf("want a private cache directory, got %v, %v", info, err)
	}
	files, err := os.ReadDir(dir)
	if err != nil || len(files) != 1 {
		t.Fatalf("cached files = %v, %v", files, err)
	}
	if file, err := files[0].Info(); err != nil || file.Mode().Perm() != 0600 {
		t.Fatalf("want a private cache file, got %v, %v", file, err)
	}
}

func TestHTTP_BIMICachePermissionsChangeOnlyAtStartup(t *testing.T) {
	n := &bimiNetwork{}
	healthy(n)
	stubBIMINetwork(t, n)
	dir := filepath.Join(os.TempDir(), bimiCacheDir)
	if err := os.Mkdir(dir, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(dir, 0755); err != nil { // even with a private umask
		t.Fatal(err)
	}
	s := newTestServer(t)
	if info, err := os.Stat(dir); err != nil || info.Mode().Perm() != 0700 {
		t.Errorf("want a private directory at startup, got %v, %v", info, err)
	}

	// Once serving, neither a lookup nor the hourly job may change modes.
	s.login()
	if err := os.Chmod(dir, 0755); err != nil {
		t.Fatal(err)
	}
	s.expect(s.do("GET", "/bimi/avatar?domain=brand.test", nil), http.StatusOK)
	if err := cleanupBIMIAvatars(); err == nil {
		t.Error("cleanup accepted a non-private directory")
	}
	if info, err := os.Stat(dir); err != nil || info.Mode().Perm() != 0755 {
		t.Errorf("want unchanged directory permissions, got %v, %v", info, err)
	}
	if files, err := os.ReadDir(dir); err != nil || len(files) != 0 {
		t.Errorf("expected an uncached lookup, got %v, %v", files, err)
	}
}
