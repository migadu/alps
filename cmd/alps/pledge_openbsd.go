//go:build openbsd

package main

import (
	"crypto/x509"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"golang.org/x/sys/unix"
)

// restrictProcess pledges and unveils the process for the serving phase.
// It runs after the config, the logger, the plugins and WebAuthn are set up,
// just before the HTTP listener starts. Paths are as the process sees them,
// so inside a chroot they are relative to the chroot.
//
// In mode "enforce" a forbidden system call kills the process (SIGABRT).
// Mode "test" adds the "error" promise, so a forbidden call fails with ENOSYS
// instead and the kernel still logs it: use it to find what is missing
// before enforcing.
//
// Not for setups with [tls] (Let's Encrypt cache), [cluster], the maildir
// provider, the password plugin's command mode or syslog output: those need
// paths or promises not granted here.
func restrictProcess(mode, tempDir, logOutput string) error {
	promises := "stdio rpath wpath cpath inet dns"
	switch mode {
	case "enforce", "selftest":
	case "test":
		promises += " error"
	default:
		return fmt.Errorf("unknown mode %q (want enforce, test or selftest)", mode)
	}

	// Files Go reads lazily: load them now, while they are still visible.
	if _, err := x509.SystemCertPool(); err != nil {
		return fmt.Errorf("loading system CA roots: %w", err)
	}
	_ = time.Now().Local().String()

	type entry struct{ path, perm string }
	unveils := []entry{
		{"/etc/resolv.conf", "r"},
		{"/etc/hosts", "r"},
		{tempDir, "rwc"},
	}
	switch logOutput {
	case "", "stdout", "stderr":
	case "syslog":
		return fmt.Errorf("syslog output is not supported with -pledge")
	default:
		unveils = append(unveils, entry{filepath.Dir(logOutput), "rwc"})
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

// pledgeSelfTest proves the sandbox works: it tries a file outside the
// unveiled paths, then a system call outside the pledged promises. With
// pledge in force the kernel kills the process at the second step.
func pledgeSelfTest(logf func(string, ...interface{})) {
	if f, err := os.Open("/etc/alps/config.toml"); err != nil {
		logf("pledge selftest: unveil blocked the config file as expected: %v", err)
	} else {
		f.Close()
		logf("pledge selftest: WARNING: config file still readable, unveil is not working")
	}
	logf("pledge selftest: opening a unix socket; the kernel should now kill this process")
	_, err := unix.Socket(unix.AF_UNIX, unix.SOCK_STREAM, 0)
	logf("pledge selftest: WARNING: still alive after socket(): %v", err)
}
