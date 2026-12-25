//go:build !openbsd

package main

import "errors"

const pledgeSupported = false

func restrictProcess(mode, tempDir, logOutput string) error {
	return errors.New("pledge(2) and unveil(2) are only on OpenBSD")
}
