//go:build !unix

package alpsbase

import "os"

func openBIMITempDir() (*os.Root, error) { return os.OpenRoot(os.TempDir()) }

// On systems without Unix modes the service's temp directory supplies the ACL.
func privateBIMIDirectory(*os.Root, os.FileInfo, bimiCacheOp) bool { return true }
