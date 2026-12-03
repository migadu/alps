package cluster

import (
	"log/slog"
	"strings"
	"testing"
	"time"
)

// The memberlist event delegate (NotifyJoin/NotifyLeave) spawns leadership
// updates on fresh goroutines, where an unrecovered panic kills the whole
// process. Both must run through the same recover as the ticker loop.
func TestRunSafelyRecoversPanic(t *testing.T) {
	c := &Cluster{logger: testLogger()}

	done := make(chan struct{})
	go func() {
		defer close(done)
		c.runSafely(func() { panic("memberlist read during shutdown") })
	}()

	select {
	case <-done:
		// recovered; the goroutine survived
	case <-time.After(2 * time.Second):
		t.Fatal("runSafely did not return after a panic")
	}
}

// A message whose handler panics ends neither the node nor the handling of
// the messages after it. Every node is sent the same message, so one that
// ended the process would end the whole cluster at once. The panic is logged
// with where it happened.
func TestNotifyMsg_APanickingHandlerIsRecovered(t *testing.T) {
	var log lockedBuffer
	c := &Cluster{logger: slog.New(slog.NewJSONHandler(&log, nil))}
	handled := make(chan string, 1)
	c.SetMessageHandler(func(msg []byte) {
		if string(msg) == "bad" {
			panic("message fell over")
		}
		handled <- string(msg)
	})

	c.NotifyMsg([]byte("bad"))
	c.NotifyMsg([]byte("good"))

	select {
	case got := <-handled:
		if got != "good" {
			t.Fatalf("handled %q, want %q", got, "good")
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the message after the panic was not handled")
	}
	deadline := time.Now().Add(2 * time.Second)
	for !strings.Contains(log.String(), "message fell over") || !strings.Contains(log.String(), "notify_safety_test.go") {
		if time.Now().After(deadline) {
			t.Fatalf("the panic is not logged with where it happened:\n%s", log.String())
		}
		time.Sleep(5 * time.Millisecond)
	}
}

// A panic in a leadership update is logged with the stack where it began.
func TestRunSafelyLogsThePanicWithItsStack(t *testing.T) {
	var log lockedBuffer
	c := &Cluster{logger: slog.New(slog.NewJSONHandler(&log, nil))}
	c.runSafely(func() { panic("leadership fell over") })
	if got := log.String(); !strings.Contains(got, "leadership fell over") || !strings.Contains(got, "notify_safety_test.go") {
		t.Errorf("the panic is not logged with where it happened:\n%s", got)
	}
}
