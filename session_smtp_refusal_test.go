package alps

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"net"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps/provider"
	"github.com/migadu/go-smtp"
)

type warningLogger struct {
	NilLogger
	lines []string
}

func (l *warningLogger) Warnf(format string, args ...interface{}) {
	l.lines = append(l.lines, fmt.Sprintf(format, args...))
}

// listenRefusingSMTP serves an SMTP server that refuses every AUTH.
func listenRefusingSMTP(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				defer c.Close()
				io.WriteString(c, "220 localhost ESMTP\r\n")
				r := bufio.NewReader(c)
				for {
					line, err := r.ReadString('\n')
					if err != nil {
						return
					}
					switch verb, _, _ := strings.Cut(strings.TrimSpace(line), " "); strings.ToUpper(verb) {
					case "AUTH":
						io.WriteString(c, "535 5.7.8 Authentication credentials invalid\r\n")
					case "QUIT":
						io.WriteString(c, "221 2.0.0 Bye\r\n")
						return
					default:
						io.WriteString(c, "250 OK\r\n")
					}
				}
			}()
		}
	}()
	return ln.Addr().String()
}

// The browser is told only that a send was forbidden when the submission
// server refuses the sign-in. Its reason goes to the log, with the login it
// refused, for whoever runs the servers.
func TestDoSMTP_ARefusedSignInLogsTheServersReply(t *testing.T) {
	addr := listenRefusingSMTP(t)
	dial := func(string) (*smtp.Client, error) { return smtp.Dial(addr) }
	log := &warningLogger{}
	sm := newSessionManager(nil, dial, log, 0, false, nil, 30*time.Minute, time.Hour, 0, 0, 0, 0, 0)
	s := &Session{manager: sm, closed: make(chan struct{}), username: "ada@example.com", password: "secret"}

	err := s.DoSMTP(func(*smtp.Client) error { return nil })
	var authErr provider.AuthError
	if !errors.As(err, &authErr) {
		t.Fatalf("got %v, want a provider.AuthError", err)
	}
	if len(log.lines) != 1 || !strings.Contains(log.lines[0], "ada@example.com") || !strings.Contains(log.lines[0], "Authentication credentials invalid") {
		t.Errorf("logged %q, want one line naming the login and the server's reply", log.lines)
	}
	for _, line := range log.lines {
		if strings.Contains(line, "secret") {
			t.Errorf("logged the password: %q", line)
		}
	}
}
