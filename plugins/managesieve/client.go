package managesieve

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"strings"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/connerr"
	"github.com/migadu/alps/internal/debuglog"
	"github.com/migadu/go-managesieve/managesieve"
	"github.com/migadu/go-managesieve/managesieveclient"
)

const (
	sieveCommandTimeout  = 15 * time.Second
	sieveDownloadTimeout = 30 * time.Second

	// Unless told otherwise, go-managesieve reads at most 63 capability lines
	// in a greeting and lists at most 1024 scripts, and fails the command on
	// more. ALPS read any number before, so a server or an account past those
	// had its filters read until then. These keep a bound, far above both.
	sieveMaxCapabilityLines = 1024
	sieveMaxScripts         = 1 << 16

	// What ALPS reads from the server in all: until it has signed in (the
	// greeting, the TLS handshake and the capabilities after it, the answer
	// to AUTHENTICATE), and then in the rest of the request. go-managesieve
	// bounds each line, each string, and the number of scripts and of
	// capability lines, but not an answer as a whole, and a line may take
	// 2 MiB here: a listing or a greeting within those bounds could run to
	// gigabytes. Go's TLS client takes a certificate message of up to 256 KiB;
	// a request after sign-in reads a script listing and a few scripts of up
	// to maxScriptBytes, each twice that when the server sends it quoted.
	sieveSignInBytes  = 512 << 10
	sieveRequestBytes = 16 << 20

	// The longest ALPS waits to hand LOGOUT to the connection.
	sieveLogoutTimeout = time.Second
)

// errSieveTooMuch ends a session whose server sent more than ALPS reads.
var errSieveTooMuch = errors.New("the ManageSieve server sent more than ALPS reads in one request")

// cappedConn lets the server send left more bytes, and fails any read past
// them. signIn sets left for each stage. It sits under TLS, so it counts the
// bytes on the wire, the handshake's included.
type cappedConn struct {
	net.Conn
	left int
}

func (c *cappedConn) Read(p []byte) (int, error) {
	if c.left <= 0 {
		return 0, errSieveTooMuch
	}
	if len(p) > c.left {
		p = p[:c.left]
	}
	n, err := c.Conn.Read(p)
	c.left -= n
	return n, err
}

// dialSieve connects as managesieveclient.Dial does, over a cappedConn that
// allows sieveSignInBytes.
func dialSieve(ctx context.Context, addr string, opts managesieveclient.Options) (*managesieveclient.Client, *cappedConn, error) {
	raw, err := (&net.Dialer{}).DialContext(ctx, "tcp", addr)
	if err != nil {
		return nil, nil, err
	}
	conn := &cappedConn{Conn: raw, left: sieveSignInBytes}
	c, err := managesieveclient.NewClient(ctx, conn, opts)
	if err != nil {
		return nil, nil, err // NewClient has closed the connection.
	}
	return c, conn, nil
}

// connectClient probes the session before any script command. Sora can close a
// session immediately after login when credentials change (#982). Retry a
// transport drop once, before a command could have changed server state.
func (p *plugin) connectClient(ctx *alps.Context) (*managesieveclient.Client, error) {
	c, err := p.signIn(ctx)
	if err != nil {
		return nil, err
	}
	if err := sieveCommand(ctx.Request.Context(), c.Noop); err != nil {
		if connerr.IsDropped(err) {
			closeClient(c)
			return p.signIn(ctx)
		}
		// Some servers predating RFC 5804 refuse NOOP but remain usable.
		if sieveRefusal(err) == nil {
			closeClient(c)
			return nil, err
		}
	}
	return c, nil
}

func (p *plugin) signIn(ctx *alps.Context) (*managesieveclient.Client, error) {
	username := ctx.Session.Username()
	ep := p.endpointFor(username)
	if ep.url == nil {
		return nil, errors.New("ManageSieve server is not configured")
	}

	addr := ep.url.Host
	if ep.url.Port() == "" {
		addr = net.JoinHostPort(ep.url.Hostname(), "4190")
	}
	requestCtx := ctx.Request.Context()
	opts := managesieveclient.Options{
		MaxStringSize:      maxScriptBytes,
		MaxLineLength:      2*maxScriptBytes + 2, // Two wire bytes per escaped script byte, plus quotes.
		MaxCapabilityLines: sieveMaxCapabilityLines,
		MaxScripts:         sieveMaxScripts,
	}
	if ctx.Server.Options.Debug {
		opts.Debug = debuglog.NewWriter(ctx.Server.Logger().Slog(), "managesieve")
	}
	dialCtx, cancel := context.WithTimeout(requestCtx, sieveCommandTimeout)
	c, conn, err := dialSieve(dialCtx, addr, opts)
	cancel()
	if err != nil {
		return nil, fmt.Errorf("failed to connect to ManageSieve server: %w", err)
	}

	// Every scheme verifies the certificate when the server offers STARTTLS.
	// The explicit insecure schemes permit plaintext only without STARTTLS.
	if _, ok := c.Capabilities()["STARTTLS"]; ok {
		if err := sieveCommand(requestCtx, func(opCtx context.Context) error {
			return c.StartTLS(opCtx, &tls.Config{ServerName: ep.url.Hostname()})
		}); err != nil {
			closeClient(c)
			return nil, fmt.Errorf("STARTTLS failed: %w", err)
		}
	} else if !ep.insecure {
		closeClient(c)
		return nil, errors.New("ManageSieve server does not offer STARTTLS; refusing to send credentials over an unencrypted connection (use the managesieve+insecure:// scheme to override)")
	} else {
		ctx.Server.Logger().Printf("WARNING: ManageSieve connecting without TLS (insecure scheme); credentials are sent in cleartext")
	}

	if err := sieveCommand(requestCtx, func(opCtx context.Context) error {
		return c.AuthenticatePlain(opCtx, "", username, ctx.Session.Password())
	}); err != nil {
		closeClient(c)
		return nil, fmt.Errorf("authentication failed: %w", err)
	}
	conn.left = sieveRequestBytes
	return c, nil
}

// closeClient ends the session with LOGOUT, as RFC 5804 §2.3 has a client do
// when it is done, and closes the connection without waiting for the
// server's OK, as the client ALPS had before go-managesieve did: the
// request's work is done, and a server slow to answer would hold up the
// answer to it. go-managesieve's Close sends nothing, and its Logout waits
// for the OK, so the line goes on the connection itself. A connection the
// library has closed already, after an error, refuses it.
func closeClient(c *managesieveclient.Client) {
	conn := c.Conn()
	conn.SetWriteDeadline(time.Now().Add(sieveLogoutTimeout))
	conn.Write([]byte("LOGOUT\r\n"))
	c.Close()
}

func sieveCommand(ctx context.Context, run func(context.Context) error) error {
	opCtx, cancel := context.WithTimeout(ctx, sieveCommandTimeout)
	defer cancel()
	return run(opCtx)
}

func listScripts(ctx context.Context, c *managesieveclient.Client) ([]managesieve.ScriptInfo, error) {
	opCtx, cancel := context.WithTimeout(ctx, sieveCommandTimeout)
	defer cancel()
	return c.ListScripts(opCtx)
}

func getScript(ctx context.Context, c *managesieveclient.Client, name string) (string, error) {
	opCtx, cancel := context.WithTimeout(ctx, sieveDownloadTimeout)
	defer cancel()
	content, err := c.GetScript(opCtx, name)
	if errors.Is(err, managesieveclient.ErrNoScript) {
		return "", nil
	}
	if refused := sieveRefusal(err); refused != nil && (refused.Code == "NONEXISTENT" ||
		(refused.Code == "" && strings.Contains(refused.Message, "script not found"))) {
		return "", nil
	}
	return content, err
}

func sieveRefusal(err error) *managesieveclient.ProtocolError {
	var refused *managesieveclient.ProtocolError
	if errors.As(err, &refused) && refused.Status == "NO" {
		return refused
	}
	return nil
}
