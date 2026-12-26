//go:build unix

package main

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func TestPledgeKeepsTheLogVisibleFromTheFirstUnveil(t *testing.T) {
	t.Setenv("ZONEINFO", "")
	log := filepath.Join(t.TempDir(), "rotated.log")
	paths, err := pledgePaths(t.TempDir(), log, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(paths) == 0 || paths[0] != (unveilPath{log, "wc"}) {
		t.Errorf("a SIGHUP must be able to reopen the log after every unveil, got %v", paths)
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
