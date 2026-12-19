package main

import (
	"bufio"
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"syscall"
	"testing"
	"testing/iotest"
	"time"

	"github.com/migadu/alps"
	"github.com/stretchr/testify/require"
)

const (
	v2Signature = "\r\n\r\n\x00\r\nQUIT\n"
	// 192.0.2.7:12345 -> 198.51.100.1:443, with a four-byte NOOP TLV.
	v2IPv4 = v2Signature + "\x21\x11\x00\x10\xc0\x00\x02\x07\xc6\x33\x64\x01\x30\x39\x01\xbb\x04\x00\x01x"
	v2IPv6 = v2Signature + "\x21\x21\x00\x24" +
		"\x20\x01\x0d\xb8\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x07" +
		"\x20\x01\x0d\xb8\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x01\x30\x39\x01\xbb"
)

func TestProxyV2Config(t *testing.T) {
	const base = `[smtp]
server = "smtps://smtp.example.com:465"
[provider.imap]
server = "imaps://imap.example.com:993"
[server]
`
	cfg, err := LoadConfigString(base)
	require.NoError(t, err)
	opts, err := cfg.ToOptions()
	require.NoError(t, err)
	require.Empty(t, opts.ProxyProtocolV2From)

	cfg, err = LoadConfigString(base + `proxy_protocol_v2_from = ["127.0.0.1", " 2001:db8::/64 ", "::1"]`)
	require.NoError(t, err)
	opts, err = cfg.ToOptions()
	require.NoError(t, err)
	require.Empty(t, cfg.UnknownKeys())
	require.Len(t, opts.ProxyProtocolV2From, 3)
	require.Equal(t, "127.0.0.1/32", opts.ProxyProtocolV2From[0].String())
	require.Equal(t, "2001:db8::/64", opts.ProxyProtocolV2From[1].String())
	require.Equal(t, "::1/128", opts.ProxyProtocolV2From[2].String())
	require.Empty(t, opts.TrustedProxies)
	require.Empty(t, opts.RateLimitConfig.TrustedProxies)

	cfg.Server.ProxyProtocolV2From = []string{"bad address"}
	_, err = cfg.ToOptions()
	require.ErrorContains(t, err, "proxy_protocol_v2_from")
}

func TestProxyV2Header(t *testing.T) {
	peer := &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: 5000}
	for _, tc := range []struct{ header, want string }{
		{v2IPv4, "192.0.2.7:12345"},
		{v2IPv6, "[2001:db8::7]:12345"},
		{v2Signature + "\x20\x00\x00\x00", peer.String()},
		{v2Signature + "\x20\x11\x00\x03abc", peer.String()},
	} {
		r := iotest.OneByteReader(strings.NewReader(tc.header + "GET"))
		got, err := readProxyV2(r, peer)
		require.NoError(t, err)
		require.Equal(t, tc.want, got.String())
		next, err := io.ReadAll(r)
		require.NoError(t, err)
		require.Equal(t, "GET", string(next))
	}
	for _, bad := range []string{
		"PROXY TCP4 192.0.2.7 198.51.100.1 12345 443\r\n",
		v2Signature + "\x11\x11\x00\x00", v2Signature + "\x22\x00\x00\x00",
		v2Signature + "\x21\x00\x00\x00",
		v2Signature + "\x21\x12\x00\x0c" + strings.Repeat("x", 12),
		v2Signature + "\x21\x11\x00\x0b" + strings.Repeat("x", 12),
		v2IPv4[:15], v2IPv4[:len(v2IPv4)-1], v2IPv6[:len(v2IPv6)-1],
	} {
		addr, err := readProxyV2(strings.NewReader(bad), peer)
		require.Error(t, err, "header %x", bad)
		require.Nil(t, addr, "header %x", bad)
	}
	for _, tc := range []struct {
		name, header string
	}{
		{"truncated LOCAL payload", v2Signature + "\x20\x00\x00\x04ab"},
		{"truncated at 16-byte prefix", v2IPv4[:16]},
		{"truncated inside TLVs", v2IPv4[:len(v2IPv4)-1]},
	} {
		t.Run(tc.name, func(t *testing.T) {
			addr, err := readProxyV2(strings.NewReader(tc.header), peer)
			require.Nil(t, addr)
			require.ErrorIs(t, err, io.ErrUnexpectedEOF)
		})
	}
}

func TestProxyV2LoginAddresses(t *testing.T) {
	config := alps.DefaultRateLimitConfig()
	config.IPRequestsPerMinute = 1
	limiter := alps.NewRateLimiter(config, alps.NewLogger(), nil)
	defer limiter.Close()
	s := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := &alps.Context{Request: r}
		w.Header().Set("Client-IP", ctx.ClientIP())
		if ok, _, _ := limiter.CheckLoginAllowed(r, "alice"); !ok {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		limiter.RecordLoginAttempt(r, "alice", true)
	}))
	peers, err := proxyNetworks("proxy_protocol_v2_from", []string{"127.0.0.0/8", "::1"})
	require.NoError(t, err)
	s.Listener = &proxyV2Listener{Listener: s.Listener, peers: peers, timeout: time.Second}
	s.EnableHTTP2 = true
	s.StartTLS()
	defer s.Close()
	// Dial the same backend from the same proxy for every new connection.
	for _, tc := range []struct {
		header, ip string
		status     int
	}{
		{v2IPv4, "192.0.2.7", 200},
		{v2IPv4, "192.0.2.7", 429},
		{v2IPv6, "2001:db8::7", 200},
	} {
		tr := s.Client().Transport.(*http.Transport).Clone()
		tr.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
			conn, err := (&net.Dialer{}).DialContext(ctx, network, addr)
			if err != nil {
				return nil, err
			}
			if _, err := io.WriteString(conn, tc.header); err != nil {
				conn.Close()
				return nil, err
			}
			return conn, nil
		}
		client := &http.Client{Transport: tr, Timeout: 3 * time.Second}
		defer client.CloseIdleConnections()
		req, err := http.NewRequest("POST", s.URL+"/session", nil)
		require.NoError(t, err)
		req.Header.Set("X-Forwarded-For", "192.0.2.99")
		resp, err := client.Do(req)
		require.NoError(t, err)
		resp.Body.Close()
		require.Equal(t, 2, resp.ProtoMajor)
		require.Equal(t, tc.status, resp.StatusCode)
		require.Equal(t, tc.ip, resp.Header.Get("Client-IP"))
	}
}

func TestProxyV2RequiresHeaderOnlyFromListedPeers(t *testing.T) {
	for _, tc := range []struct {
		peer, header string
		wantOK       bool
	}{
		{"127.0.0.1", "", false},
		{"127.0.0.1", v2IPv4, true},
		{"192.0.2.1", "", true},
		{"192.0.2.1", v2IPv4, false},
	} {
		ln, err := net.Listen("tcp4", "127.0.0.1:0")
		require.NoError(t, err)
		peers, err := proxyNetworks("proxy_protocol_v2_from", []string{tc.peer})
		require.NoError(t, err)
		s := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusOK) })}
		defer s.Close()
		rejected := make(chan error, 4)
		go s.Serve(&proxyV2Listener{Listener: ln, peers: peers, timeout: time.Second,
			rejected: func(_ net.Addr, err error) { rejected <- err }})
		conn, err := net.DialTimeout("tcp", ln.Addr().String(), time.Second)
		require.NoError(t, err)
		defer conn.Close()
		require.NoError(t, conn.SetDeadline(time.Now().Add(3*time.Second)))
		_, err = io.WriteString(conn, tc.header+"GET / HTTP/1.1\r\nHost: example.org\r\nConnection: close\r\n\r\n")
		require.NoError(t, err)
		resp, err := http.ReadResponse(bufio.NewReader(conn), nil)
		if err == nil {
			resp.Body.Close()
		}
		require.Equal(t, tc.wantOK, err == nil && resp.StatusCode == 200, "peer %s, header %x, err %v", tc.peer, tc.header, err)
		// Only a listed peer without a header is reported: the answer above
		// is written after the header was refused.
		if tc.peer == "127.0.0.1" && tc.header == "" {
			require.Len(t, rejected, 1)
			require.ErrorContains(t, <-rejected, "missing PROXY v2 signature")
		} else {
			require.Empty(t, rejected)
		}
	}
}

func TestProxyV2BoundsHeaderWait(t *testing.T) {
	a, b := net.Pipe()
	defer a.Close()
	defer b.Close()
	var rejected []error
	c := newProxyV2Conn(a, 50*time.Millisecond, func(_ net.Addr, err error) { rejected = append(rejected, err) })
	require.Equal(t, a.RemoteAddr(), c.RemoteAddr())
	_, err := c.Read(make([]byte, 1))
	require.ErrorIs(t, err, os.ErrDeadlineExceeded)
	// Reported once, however often the connection is asked again.
	require.Len(t, rejected, 1)
	require.ErrorIs(t, rejected[0], os.ErrDeadlineExceeded)
}

type stubReadConn struct {
	net.Conn
	reads []func([]byte) (int, error)
}

func (s *stubReadConn) Read(p []byte) (int, error) {
	if len(s.reads) == 0 {
		return 0, io.EOF
	}
	fn := s.reads[0]
	s.reads = s.reads[1:]
	return fn(p)
}

func (s *stubReadConn) SetReadDeadline(time.Time) error { return nil }
func (s *stubReadConn) RemoteAddr() net.Addr {
	return &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: 5000}
}

type singleConnListener struct {
	conn net.Conn
	done bool
}

func (l *singleConnListener) Accept() (net.Conn, error) {
	if l.done {
		return nil, net.ErrClosed
	}
	l.done = true
	return l.conn, nil
}
func (l *singleConnListener) Close() error   { return nil }
func (l *singleConnListener) Addr() net.Addr { return l.conn.LocalAddr() }

func TestProxyV2EmptyCloseDoesNotWarn(t *testing.T) {
	t.Run("clean 0-byte TCP close from listed peer", func(t *testing.T) {
		ln, err := net.Listen("tcp4", "127.0.0.1:0")
		require.NoError(t, err)
		peers, err := proxyNetworks("proxy_protocol_v2_from", []string{"127.0.0.1"})
		require.NoError(t, err)
		closed := make(chan struct{}, 1)
		rejected := make(chan error, 4)
		s := &http.Server{
			Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				t.Error("handler should not be reached for empty close")
				w.WriteHeader(http.StatusOK)
			}),
			ConnState: func(_ net.Conn, st http.ConnState) {
				if st == http.StateClosed {
					closed <- struct{}{}
				}
			},
		}
		defer s.Close()
		go s.Serve(&proxyV2Listener{
			Listener: ln,
			peers:    peers,
			timeout:  time.Second,
			rejected: func(_ net.Addr, err error) { rejected <- err },
		})

		conn, err := net.DialTimeout("tcp", ln.Addr().String(), time.Second)
		require.NoError(t, err)
		require.NoError(t, conn.Close())

		select {
		case <-closed:
		case <-time.After(2 * time.Second):
			t.Fatal("timed out waiting for server to close probe connection")
		}
		require.Empty(t, rejected)
	})

	t.Run("0-byte ECONNRESET from listed peer", func(t *testing.T) {
		var rejected []error
		sc := &stubReadConn{
			reads: []func([]byte) (int, error){
				func([]byte) (int, error) { return 0, syscall.ECONNRESET },
			},
		}
		c := newProxyV2Conn(sc, time.Second, func(_ net.Addr, err error) { rejected = append(rejected, err) })
		require.Equal(t, sc.RemoteAddr(), c.RemoteAddr())
		_, err := c.Read(make([]byte, 1))
		require.ErrorIs(t, err, syscall.ECONNRESET)
		require.Empty(t, rejected)
	})

	t.Run("partial header followed by ECONNRESET still warns", func(t *testing.T) {
		var rejected []error
		sc := &stubReadConn{
			reads: []func([]byte) (int, error){
				func(p []byte) (int, error) { return copy(p, v2Signature[:3]), nil },
				func([]byte) (int, error) { return 0, syscall.ECONNRESET },
			},
		}
		c := newProxyV2Conn(sc, time.Second, func(_ net.Addr, err error) { rejected = append(rejected, err) })
		_, err := c.Read(make([]byte, 1))
		require.ErrorIs(t, err, syscall.ECONNRESET)
		require.Len(t, rejected, 1)
		require.True(t, errors.Is(rejected[0], syscall.ECONNRESET))
	})

	t.Run("post-prefix EOF returns ErrUnexpectedEOF and warns", func(t *testing.T) {
		a, b := net.Pipe()
		defer a.Close()
		var rejected []error
		c := newProxyV2Conn(a, time.Second, func(_ net.Addr, err error) { rejected = append(rejected, err) })
		go func() {
			_, _ = io.WriteString(b, v2IPv4[:16])
			_ = b.Close()
		}()
		_, err := c.Read(make([]byte, 1))
		require.ErrorIs(t, err, io.ErrUnexpectedEOF)
		require.Len(t, rejected, 1)
		require.ErrorIs(t, rejected[0], io.ErrUnexpectedEOF)
	})
}

func TestProxyV2ZeroTimeoutAndNonTCPPeer(t *testing.T) {
	t.Run("zero timeout does not expire read deadline immediately", func(t *testing.T) {
		a, b := net.Pipe()
		defer a.Close()
		var rejected []error
		c := newProxyV2Conn(a, 0, func(_ net.Addr, err error) { rejected = append(rejected, err) })
		go func() {
			_, _ = io.WriteString(b, v2IPv4+"ok")
			_ = b.Close()
		}()
		require.Equal(t, "192.0.2.7:12345", c.RemoteAddr().String())
		body, err := io.ReadAll(c)
		require.NoError(t, err)
		require.Equal(t, "ok", string(body))
		require.Empty(t, rejected)
	})

	t.Run("non-TCP peer does not panic", func(t *testing.T) {
		a, b := net.Pipe()
		defer a.Close()
		defer b.Close()
		peers, err := proxyNetworks("proxy_protocol_v2_from", []string{"127.0.0.1"})
		require.NoError(t, err)
		ln := &proxyV2Listener{
			Listener: &singleConnListener{conn: a},
			peers:    peers,
			timeout:  time.Second,
		}
		got, err := ln.Accept()
		require.NoError(t, err)
		require.Same(t, a, got)
	})
}
