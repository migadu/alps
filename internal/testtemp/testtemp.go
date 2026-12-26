// Package testtemp isolates tests that start ALPS servers.
package testtemp

import (
	"fmt"
	"os"
	"testing"
)

// Run gives a test binary and its children their own temporary directory.
// Loading the base plugin can change permissions on an existing BIMI cache,
// even in tests that never request an avatar. Set the environment once in
// TestMain, before any parallel tests start.
func Run(m *testing.M) {
	// Match testing.T.TempDir when Go has a separate scratch directory.
	dir, err := os.MkdirTemp(os.Getenv("GOTMPDIR"), "alps-test-")
	if err != nil {
		panic(err)
	}
	defer os.RemoveAll(dir)
	for _, name := range []string{"TMPDIR", "TMP", "TEMP"} {
		if err := os.Setenv(name, dir); err != nil {
			panic(err)
		}
	}
	if got := os.TempDir(); got != dir {
		panic(fmt.Sprintf("temp directory = %q, want %q", got, dir))
	}
	m.Run()
}
