package main

import (
	"encoding/binary"
	"errors"
	"io"
	"net"
	"sync"
	"time"
)

// Only the immediate TCP peer can speak PROXY. This list grants no trust
// in HTTP forwarding headers, which a TLS passthrough proxy cannot set.
type proxyV2Listener struct {
	net.Listener
	peers   []*net.IPNet
	timeout time.Duration
	// rejected hears of a listed peer whose header was missing, malformed
	// or late. net/http reports that as a TLS handshake error, which is
	// dropped outside debug mode, and on a plain listener not at all.
	rejected func(peer net.Addr, err error)
}

func (l *proxyV2Listener) Accept() (net.Conn, error) {
	c, err := l.Listener.Accept()
	if err != nil {
		return nil, err
	}
	peer := c.RemoteAddr().(*net.TCPAddr)
	for _, network := range l.peers {
		if network.Contains(peer.IP) {
			return newProxyV2Conn(c, l.timeout, l.rejected), nil
		}
	}
	return c, nil
}

// net/http asks for RemoteAddr in the connection's goroutine before it
// reads a request or starts TLS. A slow header must never stall Accept.
// Keep a failed header read final even when net/http asks for the peer first.
type proxyV2Conn struct {
	net.Conn
	header func() (net.Addr, error)
}

func newProxyV2Conn(c net.Conn, timeout time.Duration, rejected func(net.Addr, error)) *proxyV2Conn {
	header := sync.OnceValues(func() (addr net.Addr, err error) {
		// A connection the server closed itself is not the proxy's doing.
		defer func() {
			if err != nil && rejected != nil && !errors.Is(err, net.ErrClosed) {
				rejected(c.RemoteAddr(), err)
			}
		}()
		if err := c.SetReadDeadline(time.Now().Add(timeout)); err != nil {
			return nil, err
		}
		addr, err = readProxyV2(c, c.RemoteAddr())
		if err != nil {
			return nil, err
		}
		return addr, c.SetReadDeadline(time.Time{})
	})
	return &proxyV2Conn{Conn: c, header: header}
}

func (c *proxyV2Conn) RemoteAddr() net.Addr {
	addr, err := c.header()
	if err != nil {
		return c.Conn.RemoteAddr()
	}
	return addr
}

func (c *proxyV2Conn) Read(p []byte) (int, error) {
	if _, err := c.header(); err != nil {
		return 0, err
	}
	return c.Conn.Read(p)
}

// PROXY protocol v2, section 2.2. Read exactly the advertised bytes so
// the next read starts at the TLS ClientHello or the HTTP request.
func readProxyV2(r io.Reader, peer net.Addr) (net.Addr, error) {
	var h [16]byte
	if _, err := io.ReadFull(r, h[:]); err != nil {
		return nil, err
	}
	if string(h[:12]) != "\r\n\r\n\x00\r\nQUIT\n" {
		return nil, errors.New("missing PROXY v2 signature")
	}
	n := int(binary.BigEndian.Uint16(h[14:]))
	switch h[12] {
	case 0x20: // LOCAL (health checks) keeps the socket endpoints.
		_, err := io.CopyN(io.Discard, r, int64(n))
		return peer, err
	case 0x21: // PROXY
	default:
		return nil, errors.New("invalid PROXY v2 version or command")
	}

	var size int
	switch h[13] {
	case 0x11: // TCP over IPv4
		size = net.IPv4len
	case 0x21: // TCP over IPv6
		size = net.IPv6len
	default:
		return nil, errors.New("expected TCP in PROXY v2 header")
	}
	// Source and destination IPs, then source and destination ports.
	length := 2*size + 4
	if n < length {
		return nil, errors.New("short PROXY v2 address block")
	}
	var block [2*net.IPv6len + 4]byte
	if _, err := io.ReadFull(r, block[:length]); err != nil {
		return nil, err
	}
	// Ignore optional TLVs without allocating a buffer for them.
	if _, err := io.CopyN(io.Discard, r, int64(n-length)); err != nil {
		return nil, err
	}
	return &net.TCPAddr{IP: block[:size], Port: int(binary.BigEndian.Uint16(block[2*size:]))}, nil
}
