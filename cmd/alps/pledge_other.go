//go:build !openbsd

package main

import (
	"errors"

	"github.com/migadu/alps"
)

const pledgeSupported = false

func restrictProcess(mode, tempDir string, logger alps.Logger, plugins ...string) error {
	return errors.New("pledge(2) and unveil(2) are only on OpenBSD")
}
