//go:build !unix

package alpsbase

import "os"

// On systems without Unix modes the service's temp directory supplies the ACL.
func privateBIMIDirectory(*os.Root, os.FileInfo, bimiCacheOp) bool { return true }
