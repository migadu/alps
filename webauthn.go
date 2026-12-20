package alps

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
)

func newWebAuthn(logger Logger, opts WebAuthnOptions) (*webauthn.WebAuthn, error) {
	if opts.RPDisplayName == "" {
		opts.RPDisplayName = "Alps Webmail"
	}
	if len(opts.RPOrigins) == 0 {
		opts.RPOrigins = []string{"http://localhost:1323", "http://localhost:5173"}
	}

	rpID := strings.ToLower(strings.TrimSuffix(opts.RPID, "."))
	for _, origin := range opts.RPOrigins {
		u, err := url.Parse(origin)
		if err != nil || u.Hostname() == "" {
			logger.Warnf("WebAuthn: origin %q has no usable hostname; check [webauthn] origins", origin)
			continue
		}
		host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
		if rpID != "" && host != rpID && !strings.HasSuffix(host, "."+rpID) {
			logger.Warnf("WebAuthn: origin %q is outside rpid %q; security-key enrolment will fail; set [webauthn] origins to the browser-facing origin", origin, rpID)
		}
	}

	return webauthn.New(&webauthn.Config{
		RPDisplayName: opts.RPDisplayName,
		RPID:          opts.RPID,
		RPOrigins:     opts.RPOrigins,
	})
}

func (ctx *Context) webAuthnOrigin() string {
	if origin := ctx.Request.Header.Get("Origin"); origin != "" {
		return origin
	}
	return ctx.expectedOrigin()
}

// WebAuthnParty selects the RP ID and origin that go-webauthn saves with
// the challenge. An explicit RP ID keeps the configured origins shared.
func (ctx *Context) WebAuthnParty() (rpID, origin string, err error) {
	config := ctx.Server.WebAuthn.Config
	if config.RPID != "" {
		return config.RPID, "", nil
	}

	requestOrigin := ctx.webAuthnOrigin()
	for _, allowed := range config.RPOrigins {
		if !strings.EqualFold(requestOrigin, allowed) {
			continue
		}
		u, err := url.Parse(allowed)
		if err != nil || protocol.IsOpaqueOrigin(allowed) {
			break
		}
		host := strings.ToLower(u.Hostname())
		if protocol.ValidateRPID(host) != nil || (u.Scheme != "https" && host != "localhost") {
			break
		}
		return host, allowed, nil
	}
	return "", "", NewHTTPError(http.StatusForbidden, "WebAuthn origin not allowed")
}

// MatchesWebAuthnOrigin also checks the HTTP request completing a bound
// challenge. The library checks the origin in the signed client data.
func (ctx *Context) MatchesWebAuthnOrigin(origin string) bool {
	return origin == "" || strings.EqualFold(origin, ctx.webAuthnOrigin())
}
