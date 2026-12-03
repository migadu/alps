package safego

import (
	"bytes"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"
)

func TestCallAnswersAPanicWithItsStack(t *testing.T) {
	err := Call("work", func() error { panic("fell over") })
	var p *PanicError
	if !errors.As(err, &p) {
		t.Fatalf("got %v, want a PanicError", err)
	}
	if p.What != "work" || p.Value != "fell over" {
		t.Errorf("got %q and %v", p.What, p.Value)
	}
	if !strings.Contains(string(p.Stack), "safego_test.go") {
		t.Errorf("the stack does not show where the panic began:\n%s", p.Stack)
	}
	if got := err.Error(); got != "panic in work: fell over" {
		t.Errorf("Error() = %q", got)
	}
}

func TestCallPassesAnErrorOn(t *testing.T) {
	want := errors.New("refused")
	if err := Call("work", func() error { return want }); err != want {
		t.Errorf("got %v, want %v", err, want)
	}
}

func TestAPanickedErrorIsUnwrapped(t *testing.T) {
	want := errors.New("refused")
	err := Call("work", func() error { panic(want) })
	if !errors.Is(err, want) {
		t.Errorf("%v does not unwrap to %v", err, want)
	}
}

func TestGoReportsAPanic(t *testing.T) {
	reported := make(chan *PanicError, 1)
	Go("work", func(p *PanicError) { reported <- p }, func() { panic("fell over") })
	select {
	case p := <-reported:
		if p.Value != "fell over" {
			t.Errorf("reported %v", p.Value)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the panic was not reported")
	}
}

func TestFuncReportsAPanic(t *testing.T) {
	var reported *PanicError
	Func("work", func(p *PanicError) { reported = p }, func() { panic("fell over") })()
	if reported == nil || reported.Value != "fell over" {
		t.Fatalf("reported %v", reported)
	}
}

func TestLogWritesTheStack(t *testing.T) {
	var buf bytes.Buffer
	Log(slog.New(slog.NewJSONHandler(&buf, nil)))(Recovered("work", "fell over"))
	if out := buf.String(); !strings.Contains(out, "fell over") || !strings.Contains(out, `"stack":`) || !strings.Contains(out, "safego_test.go") {
		t.Errorf("logged %s", out)
	}
}

// A panic recovered on one goroutine and raised again on the one that waited
// for it keeps the stack where it began, whichever recover takes it last.
func TestAPanicRaisedAgainKeepsItsStack(t *testing.T) {
	first := Call("FETCH", func() error { panic("fell over") })
	again := Call("the work", func() error { panic(first) })
	if p, ok := again.(*PanicError); !ok || p != first {
		t.Errorf("raised again, the panic reads as %v, not as %v", again, first)
	}
}
