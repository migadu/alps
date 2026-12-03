package alps

import (
	"errors"

	"github.com/migadu/alps/internal/safego"
)

// logPanic logs a panic the server recovered from, as an error with the stack
// where it began: a recovered panic is a bug, and the stack is all there is
// to find it by afterwards.
func logPanic(l Logger, p *safego.PanicError) {
	if l == nil {
		safego.Log(nil)(p)
		return
	}
	safego.Log(l.Slog())(p)
}

// logPanic logs a panic on one of the sessions' goroutines.
func (sm *SessionManager) logPanic(p *safego.PanicError) {
	logPanic(sm.logger, p)
}

// panicked reports whether err is, or wraps, a recovered panic.
func panicked(err error) bool {
	var p *safego.PanicError
	return errors.As(err, &p)
}
