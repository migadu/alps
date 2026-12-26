//go:build unix

package main

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func pledgeTestDir(t *testing.T) string {
	t.Helper()
	// The log path must have no symbolic links, even when the test
	// runner reaches its temp directory through one.
	dir, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(dir, "tmp"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "config.toml"), []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

func TestPledgeKeepsTheLogVisibleFromTheFirstUnveil(t *testing.T) {
	t.Setenv("ZONEINFO", "")
	check := func(t *testing.T) {
		dir := pledgeTestDir(t)
		log := filepath.Join(dir, "rotated.log")
		paths, err := pledgePaths(filepath.Join(dir, "tmp"), log, nil)
		if err != nil {
			t.Fatal(err)
		}
		if len(paths) == 0 || paths[0] != (unveilPath{log, "wc"}) {
			t.Errorf("a SIGHUP must be able to reopen the log after every unveil, got %v", paths)
		}
	}
	t.Run("default temp directory", check)
	link := filepath.Join(t.TempDir(), "linked")
	if err := os.Symlink(t.TempDir(), link); err != nil {
		t.Fatal(err)
	}
	t.Setenv("TMPDIR", link)
	t.Setenv("GOTMPDIR", link)
	t.Run("symlinked temp directory", check)
}

func TestPledgeLogPathUsesRealNames(t *testing.T) {
	t.Setenv("ZONEINFO", "")
	t.Chdir(t.TempDir())
	if err := os.Mkdir("logs", 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile("logs/today.log", nil, 0600); err != nil {
		t.Fatal(err)
	}
	for link, target := range map[string]string{
		"current.log": "logs/today.log",
		"next.log":    "logs/tomorrow.log",
		"current":     "logs",
	} {
		if err := os.Symlink(target, link); err != nil {
			t.Fatal(err)
		}
	}
	for _, path := range []string{"current.log", "next.log", "current/today.log", "current/tomorrow.log", "current/../app.log"} {
		if err := checkPledgeLog(path, false); err == nil || !strings.Contains(err.Error(), "symbolic link") {
			t.Errorf("before opening %q: want a symbolic link error, got %v", path, err)
		}
		if _, err := pledgePaths(t.TempDir(), path, nil); err == nil || !strings.Contains(err.Error(), "symbolic link") {
			t.Errorf("log path %q: want a symbolic link error, got %v", path, err)
		}
	}
	if err := checkPledgeLog("logs", false); err != nil {
		t.Errorf("a directory should still fall back to stderr: %v", err)
	}
	// A regular log may be between rotation and reopening.
	for _, path := range []string{"logs/today.log", "logs/tomorrow.log", "./logs/../app.log"} {
		paths, err := pledgePaths(t.TempDir(), path, nil)
		if err != nil || len(paths) == 0 || paths[0] != (unveilPath{path, "wc"}) {
			t.Errorf("log path %q: %v, %v", path, paths, err)
		}
	}
}

func TestPledgeNeedsATempDirectoryBelowRoot(t *testing.T) {
	t.Setenv("ZONEINFO", "")
	dir := t.TempDir()
	link := filepath.Join(dir, "root")
	if err := os.Symlink("/", link); err != nil {
		t.Fatal(err)
	}
	t.Chdir("/")
	for _, path := range []string{"/", ".", link} {
		if _, err := pledgePaths(path, "", nil); err == nil || !strings.Contains(err.Error(), "temp directory") {
			t.Errorf("temp directory %q: want a temp directory error, got %v", path, err)
		}
	}
	if _, err := pledgePaths(dir, "", nil); err != nil {
		t.Fatal(err)
	}
}

func TestPledgeResolverFilesInAChroot(t *testing.T) {
	root := t.TempDir()
	etc := filepath.Join(root, "etc")
	if paths, err := pledgeResolverPaths(etc); err != nil || len(paths) != 0 {
		t.Errorf("without /etc: want no resolver paths, got %v, %v", paths, err)
	}
	if err := os.Mkdir(etc, 0o700); err != nil {
		t.Fatal(err)
	}
	// Either file may be installed or replaced after startup.
	want := []unveilPath{
		{filepath.Join(etc, "resolv.conf"), "r"},
		{filepath.Join(etc, "hosts"), "r"},
	}
	if paths, err := pledgeResolverPaths(etc); err != nil || !slices.Equal(paths, want) {
		t.Errorf("empty /etc: want %v, got %v, %v", want, paths, err)
	}
	for _, p := range want {
		if err := os.WriteFile(p.path, nil, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	if paths, err := pledgeResolverPaths(etc); err != nil || !slices.Equal(paths, want) {
		t.Errorf("installed resolver files: want %v, got %v, %v", want, paths, err)
	}
	file := filepath.Join(root, "file")
	if err := os.WriteFile(file, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := pledgeResolverPaths(file); err == nil {
		t.Error("accepted a regular file in place of /etc")
	}
}

func TestPledgeResolverAccessStaysLimitedToFiles(t *testing.T) {
	for _, name := range []string{"resolv.conf", "hosts"} {
		t.Run(name, func(t *testing.T) {
			etc := t.TempDir()
			path := filepath.Join(etc, name)
			check := func() {
				t.Helper()
				paths, err := pledgeResolverPaths(etc)
				if err == nil || !strings.Contains(err.Error(), path) || len(paths) != 0 {
					t.Errorf("want an error naming %q and no resolver paths, got %v, %v", path, paths, err)
				}
			}
			if err := os.Mkdir(path, 0o700); err != nil {
				t.Fatal(err)
			}
			check()
			if err := os.Rename(path, path+".d"); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(name+".d", path); err != nil {
				t.Fatal(err)
			}
			check()
		})
	}
}

func TestPledgeZoneSourcesAreReadOnly(t *testing.T) {
	dir := t.TempDir()
	archive := filepath.Join(dir, "zones.zip")
	if err := os.WriteFile(archive, nil, 0600); err != nil {
		t.Fatal(err)
	}
	for _, source := range []string{dir, archive} {
		t.Setenv("ZONEINFO", source)
		paths, err := pledgePaths(t.TempDir(), "", nil)
		if err != nil {
			t.Fatal(err)
		}
		if !slices.Contains(paths, unveilPath{source, "r"}) {
			t.Errorf("want read access to %q, got %v", source, paths)
		}
		if info, err := os.Stat("/usr/share/zoneinfo"); err == nil && info.IsDir() &&
			!slices.Contains(paths, unveilPath{"/usr/share/zoneinfo", "r"}) {
			t.Error("system zones must remain available alongside ZONEINFO")
		}
	}
}

func TestPledgeChecksTheZoneSource(t *testing.T) {
	dir := t.TempDir()
	root := filepath.Join(dir, "root")
	if err := os.Symlink("/", root); err != nil {
		t.Fatal(err)
	}
	archive := filepath.Join(dir, "zones.zip")
	if err := os.Mkdir(archive, 0700); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{root, archive, filepath.Join(dir, "missing")} {
		t.Setenv("ZONEINFO", path)
		if _, err := pledgePaths(t.TempDir(), "", nil); err == nil {
			t.Errorf("accepted ZONEINFO=%s", path)
		}
	}
}

func TestPledgeOnlyReadsAssetsOfLoadedPlugins(t *testing.T) {
	t.Setenv("ZONEINFO", "")
	t.Chdir(t.TempDir())
	const assets = "plugins/base/public/assets"
	for _, dir := range []string{assets, "plugins/disabled/public/assets"} {
		if err := os.MkdirAll(dir, 0700); err != nil {
			t.Fatal(err)
		}
	}
	paths, err := pledgePaths(t.TempDir(), "", []string{"base", "missing"})
	if err != nil {
		t.Fatal(err)
	}
	var got []unveilPath
	for _, p := range paths {
		if !filepath.IsAbs(p.path) {
			got = append(got, p)
		}
	}
	if !slices.Equal(got, []unveilPath{{assets, "r"}}) {
		t.Errorf("want only %s read-only, got %v", assets, got)
	}
}

func TestPledgeKeepsAssetPathsInsideThePlugin(t *testing.T) {
	t.Setenv("ZONEINFO", "")
	t.Chdir(t.TempDir())
	if err := os.MkdirAll("plugins/base/public", 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(t.TempDir(), "plugins/base/public/assets"); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"base", "../outside"} {
		if _, err := pledgePaths(t.TempDir(), "", []string{name}); err == nil {
			t.Errorf("accepted asset directory for %q", name)
		}
	}
}

func TestPledgeChecksLinksEvenWhenAssetsAreMissing(t *testing.T) {
	t.Setenv("ZONEINFO", "")
	t.Chdir(t.TempDir())
	for _, tc := range []struct{ name, link, target string }{
		{"leaf", "public/assets", "missing"},
		{"parent", "public", "missing"},
		{"empty", "public", t.TempDir()},
	} {
		path := filepath.Join("plugins", tc.name, tc.link)
		if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.Symlink(tc.target, path); err != nil {
			t.Fatal(err)
		}
		if _, err := pledgePaths(t.TempDir(), "", []string{tc.name}); err == nil || !strings.Contains(err.Error(), "symbolic link") {
			t.Errorf("asset path %q: want a symbolic link error, got %v", path, err)
		}
	}
	if _, err := pledgePaths(t.TempDir(), "", []string{"absent"}); err != nil {
		t.Errorf("optional assets: %v", err)
	}
}
