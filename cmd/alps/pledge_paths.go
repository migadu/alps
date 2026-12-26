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

// A directory made after unveil(2) stays hidden, and with it every upload.
// Compare the directory itself so aliases of the process's root count too.
func checkPledgeTempDir(path string) error {
	info, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("the temp directory must exist: %w", err)
	}
	if !info.IsDir() {
		return fmt.Errorf("the temp directory %s is not a directory", path)
	}
	root, err := os.Stat("/")
	if err != nil {
		return err
	}
	if os.SameFile(info, root) {
		return fmt.Errorf("the temp directory %q must be below the filesystem root", path)
	}
	return nil
}

// pledgeLstat stops at the first symbolic link, including a dangling one.
// Inspect the original components in order, even before a "..".
func pledgeLstat(path string) (os.FileInfo, error) {
	for i := 1; i < len(path); i++ {
		if !os.IsPathSeparator(path[i]) {
			continue
		}
		info, err := os.Lstat(path[:i])
		if err != nil || info.Mode()&os.ModeSymlink != 0 {
			return info, err
		}
	}
	return os.Lstat(path)
}

func checkPledgeLog(path string, opened bool) error {
	info, err := pledgeLstat(path)
	if err != nil {
		// Before open the logger can fall back to stderr. After open a
		// rotation can leave the file absent until the next SIGHUP.
		if !opened || os.IsNotExist(err) {
			return nil
		}
		return fmt.Errorf("checking the log file: %w", err)
	}
	// unveil follows a link to its current target. Rotation must keep
	// using the same name in the same directory.
	if info.Mode()&os.ModeSymlink != 0 {
		return fmt.Errorf("the log path %q must not use a symbolic link", path)
	}
	if opened && info.IsDir() {
		return fmt.Errorf("the log file %s is now a directory", path)
	}
	return nil
}

// unveil(2) needs the parent directory to exist, even when the files
// themselves can appear later. A minimal chroot may have no /etc.
func pledgeResolverPaths(etc string) ([]unveilPath, error) {
	info, err := os.Stat(etc)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("checking the resolver directory: %w", err)
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("the resolver path %q must be a directory", etc)
	}
	var paths []unveilPath
	for _, name := range []string{"resolv.conf", "hosts"} {
		path := filepath.Join(etc, name)
		// Follow links as unveil does. Resolver access is for individual files.
		info, err := os.Stat(path)
		if err != nil && !os.IsNotExist(err) {
			return nil, fmt.Errorf("checking the resolver file: %w", err)
		}
		if err == nil && info.IsDir() {
			return nil, fmt.Errorf("the resolver file %q is a directory", path)
		}
		paths = append(paths, unveilPath{path, "r"})
	}
	return paths, nil
}

// Check every path before the first unveil(2) changes the filesystem view.
func pledgePaths(tempDir, logPath string, plugins []string) ([]unveilPath, error) {
	if err := checkPledgeTempDir(tempDir); err != nil {
		return nil, err
	}
	paths, err := pledgeResolverPaths("/etc")
	if err != nil {
		return nil, err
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
		info, err := pledgeLstat(dir)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("checking plugin assets: %w", err)
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return nil, fmt.Errorf("plugin asset directory %q must not use symbolic links", dir)
		}
		if !info.IsDir() {
			return nil, fmt.Errorf("plugin assets %q must be a directory", dir)
		}
		paths = append(paths, unveilPath{dir, "r"})
	}
	paths = append(paths, unveilPath{tempDir, "rwc"})
	if logPath != "" {
		if err := checkPledgeLog(logPath, true); err != nil {
			return nil, err
		}
		// SIGHUP is already handled. The first unveil hides every other
		// path, so make the log available from that first call onward.
		paths = slices.Insert(paths, 0, unveilPath{logPath, "wc"})
	}
	return paths, nil
}
