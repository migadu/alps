//go:build unix

package alpsbase

import (
	"os"
	"syscall"
)

func openBIMITempDir() (*os.Root, error) {
	// OpenRoot checks the file type after opening it. Keep the final "/."
	// so the kernel requires a directory before open can wait on a FIFO.
	return os.OpenRoot(os.TempDir() + "/.")
}

func privateBIMIDirectory(root *os.Root, info os.FileInfo, op bimiCacheOp) bool {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok || stat.Uid != uint32(os.Geteuid()) || info.Mode().Perm()&0022 != 0 {
		return false
	}
	// Only startup may upgrade a service-owned directory from earlier versions.
	return info.Mode().Perm() == 0700 || (op == bimiUpgrade && root.Chmod(".", 0700) == nil)
}
