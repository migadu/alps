package imap

import (
	"crypto/tls"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/emersion/go-message/charset"
	"github.com/migadu/alps/internal/debuglog"
	"github.com/migadu/go-imap/imapclient"
)

// go-imap sends both sides of the exchange to the same writer. A LOGIN
// can span arbitrary writes and server continuations, so trace only phases
// the caller knows are outside authentication. The reader runs concurrently.
type sanitizingWriter struct {
	w       io.Writer
	enabled atomic.Bool
}

func newSanitizingWriter(w io.Writer) *sanitizingWriter {
	return &sanitizingWriter{w: w}
}

func (sw *sanitizingWriter) Write(p []byte) (int, error) {
	if !sw.enabled.Load() {
		return len(p), nil
	}
	return sw.w.Write(p)
}

func newTrace(logger *slog.Logger) *sanitizingWriter {
	trace := newSanitizingWriter(debuglog.NewWriter(logger, "imap"))
	trace.enabled.Store(true)
	return trace
}

// TargetGuard inspects the address a dial actually resolved to. Returning an
// error aborts the connection.
//
// It runs from net.Dialer.Control, after resolution and before connect, so it
// sees the IP the kernel is about to reach. Validating a hostname beforehand
// cannot do that: the dial resolves again and a low-TTL record can answer
// differently the second time (DNS rebinding).
type TargetGuard func(net.IP) error

func controlFor(guard TargetGuard) func(network, address string, c syscall.RawConn) error {
	if guard == nil {
		return nil
	}
	return func(network, address string, c syscall.RawConn) error {
		host, _, err := net.SplitHostPort(address)
		if err != nil {
			return fmt.Errorf("cannot parse dial address %q: %w", address, err)
		}
		ip := net.ParseIP(host)
		if ip == nil {
			return fmt.Errorf("dial address %q is not an IP", host)
		}
		return guard(ip)
	}
}

func Connect(host string, tls bool, insecure bool, timeout time.Duration, debug bool, guard TargetGuard) (*imapclient.Client, error) {
	// This low-level API leaves authentication to its caller, so only
	// connection setup is known to be safe to trace.
	var trace *sanitizingWriter
	if debug {
		trace = newTrace(nil)
		defer trace.enabled.Store(false)
	}
	return connect(host, tls, insecure, timeout, trace, guard, nil, nil)
}

// connect is Connect, with the TLS configuration that presents a client
// certificate (see clientcert.Config; nil for none) and the handler the
// client is to give what the server says unasked (see mailboxNews; nil for
// none).
func connect(host string, tls bool, insecure bool, timeout time.Duration, trace *sanitizingWriter, guard TargetGuard, clientTLS *tls.Config, unilateral *imapclient.UnilateralDataHandler) (*imapclient.Client, error) {
	var debugWriter io.Writer
	if trace != nil {
		debugWriter = trace
	}

	// Configure timeout for IMAP operations
	if timeout == 0 {
		timeout = 30 * time.Second // Default to 30s
	}

	dialer := &net.Dialer{
		Timeout: timeout,
		Control: controlFor(guard),
	}

	options := &imapclient.Options{
		DebugWriter: debugWriter,
		WordDecoder: &mime.WordDecoder{
			CharsetReader: charset.Reader,
		},
		ResponseTimeout:       timeout,
		Dialer:                dialer,
		UnilateralDataHandler: unilateral,
		// The library sets ServerName from host, and verifies the server's
		// certificate against the system roots, with or without a client
		// certificate.
		TLSConfig: clientTLS,
	}

	var c *imapclient.Client
	var err error
	if tls {
		c, err = imapclient.DialTLS(host, options)
		if err != nil {
			return nil, fmt.Errorf("failed to connect to IMAPS server: %v", err)
		}
	} else if !insecure {
		c, err = imapclient.DialStartTLS(host, options)
		if err != nil {
			return nil, fmt.Errorf("failed to connect to IMAP server: %v", err)
		}
	} else {
		// Dial through the same dialer so the guard still applies.
		conn, err := dialer.Dial("tcp", host)
		if err != nil {
			return nil, fmt.Errorf("failed to connect to IMAP server: %v", err)
		}
		c = imapclient.New(conn, options)
	}

	return c, err
}
