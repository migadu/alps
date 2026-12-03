// Package safego keeps a panic on one goroutine from ending the process.
//
// Go ends the whole process when a goroutine panics and nothing on that
// goroutine recovers. The recover of an HTTP handler covers the handler's own
// goroutine and no other, so each goroutine alps starts recovers by itself:
// with Go or Func here, or with a deferred recover of its own as its first
// statement. TestEveryGoroutineRecovers holds the code to that.
package safego

import (
	"fmt"
	"log/slog"
	"runtime/debug"
)

// PanicError is a panic, recovered.
type PanicError struct {
	// What names what was running.
	What string
	// Value is what was passed to panic.
	Value any
	// Stack is the stack of the goroutine that panicked, where it panicked.
	Stack []byte
}

func (e *PanicError) Error() string {
	return fmt.Sprintf("panic in %s: %v", e.What, e.Value)
}

// Unwrap answers the error that was passed to panic, if one was.
func (e *PanicError) Unwrap() error {
	err, _ := e.Value.(error)
	return err
}

// Recovered is the PanicError for v, the value recover returned. It is to be
// called in the deferred function that called recover, while the stack still
// shows where the panic began. A PanicError raised again (see Raise) is
// answered as it is, with the stack where it began.
func Recovered(what string, v any) *PanicError {
	if p, ok := v.(*PanicError); ok {
		return p
	}
	return &PanicError{What: what, Value: v, Stack: debug.Stack()}
}

// Raise panics again with err when err is a PanicError, on the goroutine that
// waits for the work another goroutine recovered it from. The waiting work
// then ends as if it had panicked itself, whatever it does with errors, and
// the recover that ends it keeps the stack where the panic began. Any other
// err is the caller's to handle.
func Raise(err error) {
	if p, ok := err.(*PanicError); ok {
		panic(p)
	}
}

// Call runs fn and returns what it returns, or the PanicError of a panic in
// it.
func Call(what string, fn func() error) (err error) {
	defer func() {
		if v := recover(); v != nil {
			err = Recovered(what, v)
		}
	}()
	return fn()
}

// Go runs fn on a goroutine of its own, and hands a panic in it to report.
func Go(what string, report func(*PanicError), fn func()) {
	go func() {
		defer func() {
			if v := recover(); v != nil {
				report(Recovered(what, v))
			}
		}()
		fn()
	}()
}

// Func is fn, made to hand a panic in it to report: for a function another
// goroutine runs, as time.AfterFunc's does.
func Func(what string, report func(*PanicError), fn func()) func() {
	return func() {
		defer func() {
			if v := recover(); v != nil {
				report(Recovered(what, v))
			}
		}()
		fn()
	}
}

// Log reports a panic to logger, as an error with the stack where it began.
// A nil logger is slog's default.
func Log(logger *slog.Logger) func(*PanicError) {
	return func(p *PanicError) {
		l := logger
		if l == nil {
			l = slog.Default()
		}
		l.Error("recovered from a panic", "in", p.What, "panic", fmt.Sprint(p.Value), "stack", string(p.Stack))
	}
}
