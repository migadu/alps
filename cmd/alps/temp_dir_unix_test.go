//go:build unix

package main

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"golang.org/x/sys/unix"
)

func TestStartupWithANonDirectoryTempPath(t *testing.T) {
	binary := pledgeTestBinary(t)
	dir := t.TempDir()
	fifo := filepath.Join(dir, "tmp")
	if err := unix.Mkfifo(fifo, 0600); err != nil {
		t.Fatal(err)
	}
	// The invalid port stops an unpledged server after plugin setup.
	config := fmt.Sprintf(`[server]
addr = "127.0.0.1:80000"
temp_dir = %q
[smtp]
server = "smtps://smtp.example.test"
[provider.imap]
server = "imaps://imap.example.test"
[plugin.base]
enabled = true
`, fifo)
	path := filepath.Join(dir, "config.toml")
	if err := os.WriteFile(path, []byte(config), 0600); err != nil {
		t.Fatal(err)
	}
	check := func(want string, flags ...string) {
		t.Helper()
		ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, binary, append([]string{"-config", path}, flags...)...)
		out, err := cmd.CombinedOutput()
		if ctx.Err() != nil {
			t.Fatalf("startup blocked with %v: %v\n%s", flags, ctx.Err(), out)
		}
		if exit, ok := err.(*exec.ExitError); !ok || exit.ExitCode() != 1 || !strings.Contains(string(out), want) {
			t.Fatalf("startup with %v: %v, want exit 1 and %q\n%s", flags, err, want, out)
		}
	}
	check("HTTP listener failed")
	if pledgeSupported {
		check("is not a directory", "-pledge", pledgeEnforce)
	}
}
