package imap

import (
	"strings"
	"testing"

	"github.com/migadu/alps/internal/safego"
)

// A panic on a goroutine of the provider's, such as the one that waits for a
// command's answer, is raised again in the work that waits for it, with the
// stack where it began. The work ends as if it had panicked itself, whatever
// it does with errors, and the session closes the connection and logs it.
func TestAPanicWaitingForAnAnswerEndsTheWorkThatWaits(t *testing.T) {
	p := &IMAPProvider{}
	var raised any
	func() {
		defer func() { raised = recover() }()
		err := p.answeredWithin("STATUS", func() error { panic("fell over") })
		t.Errorf("the panic was answered as %v", err)
	}()
	pe, ok := raised.(*safego.PanicError)
	if !ok {
		t.Fatalf("the work ended with %v, want the panic", raised)
	}
	if pe.What != "STATUS" || pe.Value != "fell over" || !strings.Contains(string(pe.Stack), "panic_test.go") {
		t.Errorf("raised as %v, with the stack\n%s", pe, pe.Stack)
	}
}
