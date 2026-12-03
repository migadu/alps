package imap

import (
	"bufio"
	"fmt"
	"net"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Disconnect closes the connection at once, without LOGOUT: for a connection
// in a state nobody knows, whose answer to LOGOUT may never come.
func TestDisconnectSendsNoLogout(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	var sawLogout atomic.Bool
	ended := make(chan struct{})
	go func() {
		defer close(ended)
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		fmt.Fprint(conn, "* OK [CAPABILITY IMAP4rev1] ready\r\n")
		scanner := bufio.NewScanner(conn)
		for scanner.Scan() {
			fields := strings.Fields(scanner.Text())
			if len(fields) >= 2 && strings.EqualFold(fields[1], "LOGOUT") {
				sawLogout.Store(true)
			}
		}
	}()
	client, err := Connect(listener.Addr().String(), false, true, 5*time.Second, false, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := client.WaitGreeting(); err != nil {
		t.Fatal(err)
	}
	p := NewIMAPProvider(client, false)

	d, ok := any(p).(interface{ Disconnect() error })
	if !ok {
		t.Fatal("the provider cannot be closed without LOGOUT")
	}
	done := make(chan struct{})
	go func() {
		d.Disconnect()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("Disconnect waited for the server")
	}
	select {
	case <-ended:
	case <-time.After(2 * time.Second):
		t.Fatal("the connection was not closed")
	}
	if sawLogout.Load() {
		t.Error("Disconnect sent LOGOUT")
	}
}
