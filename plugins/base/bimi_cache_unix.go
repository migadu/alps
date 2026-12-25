//go:build unix

package alpsbase

import (
	"os"
	"syscall"
)

func privateBIMIDirectory(root *os.Root, info os.FileInfo) bool {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok || stat.Uid != uint32(os.Geteuid()) || info.Mode().Perm()&0022 != 0 {
		return false
	}
	// Upgrade a service-owned 0755 directory from earlier versions.
	return info.Mode().Perm() == 0700 || root.Chmod(".", 0700) == nil
}
