package main

import (
	"errors"
	"os/signal"
	"syscall"
	"testing"

	"github.com/migadu/alps"
)

// The server takes requests as soon as its listener runs. A SIGTERM must find
// it ready to shut down by then, however busy the machine is: before it is,
// the signal ends the process at once, and no session is closed.
func TestSignalsAreHandledBeforeTheListenerRuns(t *testing.T) {
	defer signal.Reset(syscall.SIGTERM)
	logger := alps.NewLogger()
	failed := errors.New("the listener failed")
	early := 0
	// The two run on goroutines of their own, so one round shows little.
	const rounds = 1000
	for range rounds {
		// Ignored holds until something subscribes to the signal.
		signal.Ignore(syscall.SIGTERM)
		stop, err := serveUntilSignal(logger, func() error {
			if signal.Ignored(syscall.SIGTERM) {
				early++
			}
			return failed
		})
		stop()
		if !errors.Is(err, failed) {
			t.Fatalf("the listener's error is %v", err)
		}
	}
	if early > 0 {
		t.Errorf("the listener ran before the signals were handled in %d of %d rounds", early, rounds)
	}
}
