//go:build openbsd

package main

import (
	"crypto/x509"
	"fmt"
	"mime"
	"net"
	"os"
	"time"

	"github.com/migadu/alps"
	"golang.org/x/sys/unix"
)

const pledgeSupported = true

// restrictProcess pledges and unveils the process for as long as it serves.
// It runs once everything read at startup has been read, and just before the
// HTTP listener starts. Paths are as the process sees them, so in a chroot
// they are relative to it. checkPledge has refused what does not work here.
//
// With pledgeEnforce, a forbidden system call ends the process with SIGABRT.
// With pledgeTest it fails with ENOSYS, and the kernel logs nothing: only
// ktrace(1) shows it. A path that is not unveiled does not exist, in either
// mode.
func restrictProcess(mode, tempDir string, logger alps.Logger) error {
	promises := "stdio rpath wpath cpath inet dns"
	if mode == pledgeTest {
		promises += " error"
	}

	// A directory made after unveil(2) stays hidden, and with it every upload.
	if info, err := os.Stat(tempDir); err != nil {
		return fmt.Errorf("the temp directory must exist: %w", err)
	} else if !info.IsDir() {
		return fmt.Errorf("the temp directory %s is not a directory", tempDir)
	}

	// SIGABRT would write a core file, with the passwords of the sessions.
	if err := unix.Setrlimit(unix.RLIMIT_CORE, &unix.Rlimit{}); err != nil {
		return fmt.Errorf("turning core files off: %w", err)
	}

	// Files Go reads when they are first needed: read them now, while they are
	// still visible.
	if _, err := x509.SystemCertPool(); err != nil {
		return fmt.Errorf("loading system CA roots: %w", err)
	}
	_ = time.Now().Local().String()
	_ = mime.TypeByExtension(".html")
	_, _ = net.LookupPort("tcp", "http") // /etc/services for a named port in [server] addr

	type entry struct{ path, perm string }
	unveils := []entry{
		{"/etc/resolv.conf", "r"},
		{"/etc/hosts", "r"},
		{tempDir, "rwc"},
	}
	if path := alps.LogFilePath(logger); path != "" {
		// Only the file the logger opened. It may have been moved aside
		// for rotation since then. unveil(2) remembers it by name.
		if info, err := os.Stat(path); err != nil && !os.IsNotExist(err) {
			return fmt.Errorf("checking the log file: %w", err)
		} else if info != nil && info.IsDir() {
			return fmt.Errorf("the log file %s is now a directory", path)
		}
		unveils = append(unveils, entry{path, "wc"})
	}
	for _, u := range unveils {
		if err := unix.Unveil(u.path, u.perm); err != nil {
			return fmt.Errorf("unveil %s %q: %w", u.path, u.perm, err)
		}
	}
	if err := unix.UnveilBlock(); err != nil {
		return fmt.Errorf("unveil lock: %w", err)
	}
	if err := unix.PledgePromises(promises); err != nil {
		return fmt.Errorf("pledge %q: %w", promises, err)
	}
	return nil
}
