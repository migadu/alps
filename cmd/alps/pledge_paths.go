//go:build unix

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/migadu/alps"
)

type unveilPath struct{ path, perm string }

// Check every path before the first unveil(2) changes the filesystem view.
func pledgePaths(tempDir, logPath string, plugins []string) ([]unveilPath, error) {
	paths := []unveilPath{
		{"/etc/resolv.conf", "r"},
		{"/etc/hosts", "r"},
	}

	// Warming time.Local covers the server's own zone. Calendars load other
	// zones by name while serving, falling back from ZONEINFO to system data.
	override := os.Getenv("ZONEINFO")
	for _, source := range slices.Compact([]string{"/usr/share/zoneinfo", override}) {
		if source == "" {
			continue
		}
		info, err := os.Stat(source)
		if os.IsNotExist(err) && source != override {
			continue // A chroot can rely on the zones built into ALPS.
		}
		if err != nil {
			return nil, fmt.Errorf("checking time zone data: %w", err)
		}
		if strings.HasSuffix(source, ".zip") {
			if !info.Mode().IsRegular() {
				return nil, fmt.Errorf("ZONEINFO archive %q must be a regular file", source)
			}
		} else {
			root, err := os.Stat("/")
			if err != nil {
				return nil, err
			}
			if !info.IsDir() || os.SameFile(info, root) {
				return nil, fmt.Errorf("time zone data %q must be a dedicated directory or .zip file", source)
			}
		}
		paths = append(paths, unveilPath{source, "r"})
	}

	// Plugins can serve optional files from disk beside the embedded frontend.
	for _, name := range plugins {
		if !filepath.IsLocal(name) || name == "." || filepath.Base(name) != name {
			return nil, fmt.Errorf("invalid plugin name %q", name)
		}
		dir := alps.PluginAssetDir(name)
		resolved, err := filepath.EvalSymlinks(dir)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("checking plugin assets: %w", err)
		}
		if resolved != dir {
			return nil, fmt.Errorf("plugin asset directory %q must not use symbolic links", dir)
		}
		if info, err := os.Stat(dir); err != nil {
			return nil, fmt.Errorf("checking plugin assets: %w", err)
		} else if !info.IsDir() {
			return nil, fmt.Errorf("plugin assets %q must be a directory", dir)
		}
		paths = append(paths, unveilPath{dir, "r"})
	}
	paths = append(paths, unveilPath{tempDir, "rwc"})
	if logPath != "" {
		// Only the file the logger opened. It may have been moved aside
		// for rotation since then. unveil(2) remembers it by name.
		if info, err := os.Stat(logPath); err != nil && !os.IsNotExist(err) {
			return nil, fmt.Errorf("checking the log file: %w", err)
		} else if info != nil && info.IsDir() {
			return nil, fmt.Errorf("the log file %s is now a directory", logPath)
		}
		// SIGHUP is already handled. The first unveil hides every other
		// path, so make the log available from that first call onward.
		paths = slices.Insert(paths, 0, unveilPath{logPath, "wc"})
	}
	return paths, nil
}
