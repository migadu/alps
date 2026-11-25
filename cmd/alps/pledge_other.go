//go:build !openbsd

package main

import "fmt"

func restrictProcess(mode, tempDir, logOutput string) error {
	return fmt.Errorf("-pledge is only supported on OpenBSD")
}

func pledgeSelfTest(logf func(string, ...interface{})) {}
