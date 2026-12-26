//go:build openbsd

package main

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"golang.org/x/sys/unix"
)

// A restricted process stays restricted, so each of these tests runs its body
// in a child: this test binary, started again for that one test.
func pledgedChild() (dir string, child bool) {
	dir = os.Getenv("ALPS_PLEDGE_TEST_DIR")
	return dir, dir != ""
}

func runPledgedChild(t *testing.T, dir string) (string, error) {
	t.Helper()
	binary, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(binary, "-test.run=^"+t.Name()+"$")
	cmd.Env = append(os.Environ(), "ALPS_PLEDGE_TEST_DIR="+dir, "GOTRACEBACK=none")
	cmd.Dir = dir // where a core file would go
	out, err := cmd.CombinedOutput()
	return string(out), err
}

func pledgeTestDir(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "tmp"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "config.toml"), []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

func TestPledgeHidesFiles(t *testing.T) {
	if dir, child := pledgedChild(); child {
		tmp := filepath.Join(dir, "tmp")
		var config Config
		config.Logging.Output = filepath.Join(dir, "alps.log")
		logger := config.ToLogger()
		// Rotation can also happen during startup, before the lock.
		if err := os.Rename(config.Logging.Output, config.Logging.Output+".0"); err != nil {
			t.Fatal(err)
		}
		if err := restrictProcess(pledgeEnforce, tmp, logger); err != nil {
			t.Fatal(err)
		}
		if reopened, err := logger.Reopen(); err != nil || !reopened {
			t.Errorf("reopening the log: reopened=%v err=%v", reopened, err)
		}
		if _, err := os.ReadFile(filepath.Join(dir, "config.toml")); !errors.Is(err, fs.ErrNotExist) {
			t.Errorf("reading the config file: %v, want it hidden", err)
		}
		if err := os.WriteFile(filepath.Join(dir, "other.log"), nil, 0o600); err == nil {
			t.Error("a file beside the log can be written")
		}
		// What ALPS does in its temp directory: uploads, and the BIMI cache.
		upload := filepath.Join(tmp, "alps-avatars", "a.svg")
		if err := os.MkdirAll(filepath.Dir(upload), 0o755); err != nil {
			t.Error(err)
		}
		if err := os.WriteFile(upload, []byte("logo"), 0o644); err != nil {
			t.Error(err)
		}
		if data, err := os.ReadFile(upload); err != nil || string(data) != "logo" {
			t.Errorf("reading back from the temp directory: %q, %v", data, err)
		}
		if err := os.Remove(upload); err != nil {
			t.Error(err)
		}
		return
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

// Exercise the SIGHUP operation between calls without racing a real signal.
func TestPledgeReopensTheLogThroughoutSetup(t *testing.T) {
	if dir, child := pledgedChild(); child {
		var config Config
		path := filepath.Join(dir, "alps.log")
		config.Logging.Output = path
		logger := config.ToLogger()
		if err := os.Rename(path, path+".0"); err != nil {
			t.Fatal(err)
		}
		paths, err := pledgePaths(filepath.Join(dir, "tmp"), path, nil)
		if err != nil {
			t.Fatal(err)
		}
		for _, u := range paths {
			if err := unix.Unveil(u.path, u.perm); err != nil {
				t.Fatal(err)
			}
			if ok, err := logger.Reopen(); err != nil || !ok {
				t.Fatalf("reopen after unveiling %q: reopened=%v err=%v", u.path, ok, err)
			}
		}
		return
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

func TestPledgePluginAssetsAreReadOnly(t *testing.T) {
	const asset = "plugins/base/public/assets/icon.txt"
	const sibling = "plugins/base/public/other.txt"
	const disabled = "plugins/disabled/public/assets/icon.txt"
	if dir, child := pledgedChild(); child {
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), nil, "base"); err != nil {
			t.Fatal(err)
		}
		if data, err := os.ReadFile(asset); err != nil || string(data) != "icon" {
			t.Fatalf("read plugin asset: %q, %v", data, err)
		}
		if err := os.WriteFile(asset, nil, 0o600); err == nil {
			t.Error("plugin asset is writable")
		}
		for _, hidden := range []string{sibling, disabled} {
			if _, err := os.ReadFile(hidden); !os.IsNotExist(err) {
				t.Errorf("reading %q: %v, want it hidden", hidden, err)
			}
		}
		return
	}
	dir := pledgeTestDir(t)
	for _, path := range []string{asset, sibling, disabled} {
		writePluginFile(t, filepath.Join(dir, path))
	}
	if out, err := runPledgedChild(t, dir); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

func writePluginFile(t *testing.T, path string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("icon"), 0o600); err != nil {
		t.Fatal(err)
	}
}

// After a fallback to stderr there is no log file to reopen.
func TestPledgeKeepsFilesHiddenAfterLogFallback(t *testing.T) {
	if dir, child := pledgedChild(); child {
		var config Config
		config.Logging.Output = dir
		logger := config.ToLogger()
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), logger); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, "other.log"), nil, 0o600); err == nil {
			t.Error("a file outside the temp directory can be written")
		}
		return
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

func TestPledgeChecksTheLogIsStillAFile(t *testing.T) {
	if dir, child := pledgedChild(); child {
		var config Config
		path := filepath.Join(dir, "alps.log")
		config.Logging.Output = path
		logger := config.ToLogger()
		if err := os.Rename(path, path+".0"); err != nil {
			t.Fatal(err)
		}
		if err := os.Mkdir(path, 0o700); err != nil {
			t.Fatal(err)
		}
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), logger); err == nil || !strings.Contains(err.Error(), path) {
			t.Errorf("a directory in place of the log file: %v", err)
		}
		return
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

// The system's file types are read before they are hidden, so that a file has
// the same type with -pledge as without it.
func TestPledgeKeepsTheFileTypes(t *testing.T) {
	if dir, child := pledgedChild(); child {
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), nil); err != nil {
			t.Fatal(err)
		}
		// One that OpenBSD's list has and Go's own does not.
		if mime.TypeByExtension(".jar") == "" {
			t.Error("the system's file types are not known")
		}
		return
	}
	if _, err := os.Stat("/usr/share/misc/mime.types"); err != nil {
		t.Skip(err)
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

func TestPledgeKeepsNamedListenerPorts(t *testing.T) {
	if dir, child := pledgedChild(); child {
		// The Go resolver reads /etc/services itself, even on a system where
		// the dns promise lets libc keep reading it.
		net.DefaultResolver.PreferGo = true
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), nil); err != nil {
			t.Fatal(err)
		}
		addr, err := net.ResolveTCPAddr("tcp", ":www")
		if err != nil {
			t.Fatal(err)
		}
		if addr.Port != 80 {
			t.Errorf("www resolved to port %d, want 80", addr.Port)
		}
		return
	}
	// OpenBSD lists www in /etc/services. Go's built-in list has only http.
	resolver := &net.Resolver{PreferGo: true}
	if port, err := resolver.LookupPort(t.Context(), "tcp", "www"); err != nil || port != 80 {
		t.Skip("no www 80/tcp in /etc/services")
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

func TestPledgeKeepsTheNetwork(t *testing.T) {
	if dir, child := pledgedChild(); child {
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), nil); err != nil {
			t.Fatal(err)
		}
		listener, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			t.Fatal(err)
		}
		_, port, _ := net.SplitHostPort(listener.Addr().String())
		// By name, so that the resolver reads its files.
		conn, err := net.Dial("tcp4", net.JoinHostPort("localhost", port))
		if err != nil {
			t.Fatal(err)
		}
		conn.Close()
		return
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

func TestPledgeEnforceEndsTheProcess(t *testing.T) {
	if dir, child := pledgedChild(); child {
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), nil); err != nil {
			t.Fatal(err)
		}
		_, err := unix.Socket(unix.AF_UNIX, unix.SOCK_STREAM, 0)
		t.Fatalf("still running after opening a unix socket: %v", err)
	}
	dir := pledgeTestDir(t)
	out, err := runPledgedChild(t, dir)
	var exit *exec.ExitError
	if !errors.As(err, &exit) {
		t.Fatalf("the child ended with %v\n%s", err, out)
	}
	if status := exit.Sys().(syscall.WaitStatus); !status.Signaled() || status.Signal() != syscall.SIGABRT {
		t.Fatalf("the child ended with %v, want SIGABRT\n%s", err, out)
	}
	if cores, _ := filepath.Glob(filepath.Join(dir, "*.core")); len(cores) > 0 {
		t.Errorf("the child left %v, which would hold the passwords of the sessions", cores)
	}
}

func TestPledgeNeedsTheTempDirectory(t *testing.T) {
	// Refused before anything is restricted, so no child is needed.
	dir := t.TempDir()
	if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "missing"), nil); !errors.Is(err, fs.ErrNotExist) {
		t.Errorf("a missing temp directory: %v", err)
	}
	file := filepath.Join(dir, "file")
	if err := os.WriteFile(file, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := restrictProcess(pledgeEnforce, file, nil); err == nil {
		t.Error("a file is taken for the temp directory")
	}
}

func TestPledgeTestFailsTheCall(t *testing.T) {
	if dir, child := pledgedChild(); child {
		tmp := filepath.Join(dir, "tmp")
		if err := restrictProcess(pledgeTest, tmp, nil); err != nil {
			t.Fatal(err)
		}
		if err := os.Chmod(tmp, 0o700); !errors.Is(err, unix.ENOSYS) {
			t.Errorf("changing permissions after startup: %v, want ENOSYS", err)
		}
		if _, err := unix.Socket(unix.AF_UNIX, unix.SOCK_STREAM, 0); err != unix.ENOSYS {
			t.Fatalf("opening a unix socket: %v, want ENOSYS", err)
		}
		return
	}
	if out, err := runPledgedChild(t, pledgeTestDir(t)); err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
}

// The server itself, under -pledge enforce: it serves, reopens its log after a
// rotation and shuts down with status 0.
func TestPledgedServer(t *testing.T) {
	binary := pledgeTestBinary(t)
	dir := pledgeTestDir(t)
	writePluginFile(t, filepath.Join(dir, "plugins/base/public/assets/icon.txt"))
	// Older releases left this directory to be made private at startup.
	cache := filepath.Join(dir, "tmp", "alps-avatars")
	if err := os.Mkdir(cache, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(cache, 0o755); err != nil {
		t.Fatal(err)
	}
	free, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := free.Addr().String()
	free.Close()
	log, path := filepath.Join(dir, "alps.log"), filepath.Join(dir, "config.toml")
	config := fmt.Sprintf(`[server]
addr = %q
temp_dir = %q
[logging]
output = %q
[smtp]
server = "smtps://smtp.example.test"
[provider.imap]
server = "imaps://imap.example.test"
[plugin.base]
enabled = true
`, addr, filepath.Join(dir, "tmp"), log)
	if err := os.WriteFile(path, []byte(config), 0o600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(binary, "-config", path, "-pledge", pledgeEnforce)
	cmd.Dir = dir
	stderr, err := os.Create(filepath.Join(dir, "stderr"))
	if err != nil {
		t.Fatal(err)
	}
	defer stderr.Close()
	cmd.Stderr = stderr
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	defer cmd.Process.Kill()
	waitFor := func(what string, done func() bool) {
		t.Helper()
		for deadline := time.Now().Add(20 * time.Second); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
			if done() {
				return
			}
		}
		data, _ := os.ReadFile(log)
		errors, _ := os.ReadFile(stderr.Name())
		t.Fatalf("no %s; the log:\n%s\nstandard error:\n%s", what, data, errors)
	}
	logged := func(needle string) func() bool {
		return func() bool {
			data, _ := os.ReadFile(log)
			return strings.Contains(string(data), needle)
		}
	}
	serves := func() bool {
		resp, err := http.Get("http://" + addr + "/")
		if err != nil {
			return false
		}
		resp.Body.Close()
		return resp.StatusCode == http.StatusOK
	}
	waitFor("answer", serves)
	if !logged("pledge: enforce mode")() {
		t.Error("the log does not say that pledge is in effect")
	}
	if info, err := os.Stat(cache); err != nil || info.Mode().Perm() != 0o700 {
		t.Errorf("want a private BIMI cache before serving, got %v, %v", info, err)
	}
	resp, err := http.Get("http://" + addr + "/plugins/base/assets/icon.txt")
	if err != nil {
		t.Fatal(err)
	}
	data, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	if err != nil || resp.StatusCode != http.StatusOK || string(data) != "icon" {
		t.Errorf("plugin asset: %s %q, %v", resp.Status, data, err)
	}

	if err := os.Rename(log, log+".0"); err != nil {
		t.Fatal(err)
	}
	if err := cmd.Process.Signal(syscall.SIGHUP); err != nil {
		t.Fatal(err)
	}
	waitFor("new log file after SIGHUP", logged("SIGHUP: log file reopened"))
	waitFor("answer after SIGHUP", serves)

	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	if err := cmd.Wait(); err != nil {
		t.Fatalf("the shutdown: %v", err)
	}
}
