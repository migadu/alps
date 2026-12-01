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
)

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
	c, err := managesieveclient.Dial(dialCtx, addr, opts)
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
	return c, nil
}

// closeClient ends the session with LOGOUT, as RFC 5804 §2.3 has a client do
// when it is done, and closes the connection. go-managesieve's Close only
// closes it; the client ALPS had before sent LOGOUT first. A session the
// library has already closed, after an error, is sent nothing.
func closeClient(c *managesieveclient.Client) {
	ctx, cancel := context.WithTimeout(context.Background(), sieveCommandTimeout)
	defer cancel()
	c.Logout(ctx)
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
