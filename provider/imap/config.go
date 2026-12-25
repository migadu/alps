package imap

import (
	"crypto/tls"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/mail"
	"net/url"
	"strings"
	"time"

	"github.com/BurntSushi/toml"
	"github.com/migadu/alps/internal/clientcert"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
)

// Config represents the TOML configuration for the IMAP provider.
type Config struct {
	Server      string   `toml:"server"`       // Server URL (e.g., "imaps://imap.example.com:993")
	Insecure    bool     `toml:"insecure"`     // Allow insecure connections
	AuthservIDs []string `toml:"authserv_ids"` // Receiving servers whose Authentication-Results are trusted (e.g., ["mx.example.com"])
	Debug       bool     `toml:"debug"`        // Turn on debugging output for the provider

	// The domain of the address a bare login stands for: see AddressOf.
	DefaultDomain string `toml:"default_domain"`

	// A TLS client certificate and its key, in PEM files, presented to the
	// server when it asks for one. Both or neither; read once, at startup.
	// The user still signs in with their own password.
	ClientCertFile string `toml:"client_cert_file"`
	ClientKeyFile  string `toml:"client_key_file"`

	// TargetGuard validates the IP a connection actually resolved to, at dial
	// time. It has no TOML tag: callers that route to dynamically derived
	// servers set it in code. Nil means no restriction.
	TargetGuard TargetGuard
}

func (c *Config) Type() string {
	return "imap"
}

// parseServer derives the dial address and TLS mode from the configured server
// URL. The returned insecure flag is the configured one OR-ed with the scheme.
func parseServer(c *Config) (address string, tls bool, insecure bool, err error) {
	if c == nil {
		return "", false, false, fmt.Errorf("IMAP provider has no configuration")
	}

	if c.Server == "" {
		return "", false, false, fmt.Errorf("IMAP server requires a scheme (imaps://, imap://, imap+insecure://), got empty string")
	}

	if !strings.Contains(c.Server, "://") {
		return "", false, false, fmt.Errorf("IMAP server requires a scheme (imaps://, imap://, imap+insecure://), got: %v", c.Server)
	}

	u, err := url.Parse(c.Server)
	if err != nil {
		return "", false, false, fmt.Errorf("failed to parse IMAP server: %w", err)
	}

	insecure = c.Insecure
	switch u.Scheme {
	case "imaps":
		tls = true
	case "imap+insecure":
		insecure = true
	case "imap":
	default:
		return "", false, false, fmt.Errorf("unknown scheme for IMAP server: %v", u.Scheme)
	}

	hostname := u.Hostname()
	if hostname == "" {
		return "", false, false, fmt.Errorf("IMAP server host cannot be empty")
	}

	port := u.Port()
	if port == "" {
		if u.Scheme == "imaps" {
			port = "993"
		} else {
			port = "143"
		}
	}
	address = net.JoinHostPort(hostname, port)

	return address, tls, insecure, nil

}

func (c *Config) ToOptions() (provider.Options, error) {
	address, tls, insecure, err := parseServer(c)
	if err != nil {
		return nil, err
	}
	clientTLS, err := loadClientTLS(c, tls, insecure)
	if err != nil {
		return nil, err
	}

	defaultDomain, err := parseDefaultDomain(c.DefaultDomain)
	if err != nil {
		return nil, err
	}

	cfgCopy := *c
	cfgCopy.Insecure = insecure
	cfgCopy.DefaultDomain = defaultDomain

	return &Options{
		Config:    &cfgCopy,
		address:   address,
		tls:       tls,
		clientTLS: clientTLS,
	}, nil
}

// parseDefaultDomain returns raw as the domain part of an address. One that
// makes no address is a configuration error: every message a user with a bare
// login sends would fail on it.
func parseDefaultDomain(raw string) (string, error) {
	domain := strings.ToLower(strings.TrimSpace(raw))
	if domain == "" {
		return "", nil
	}
	if addr, err := mail.ParseAddress("user@" + domain); err != nil || addr.Address != "user@"+domain {
		return "", fmt.Errorf("IMAP default_domain %q is not a domain, such as example.com", raw)
	}
	return domain, nil
}

// loadClientTLS reads the configured client certificate. A connection without
// TLS could not present it, so a certificate for one is a configuration
// error rather than a setting that silently does nothing.
func loadClientTLS(c *Config, implicitTLS, insecure bool) (*tls.Config, error) {
	cert, err := clientcert.Load(c.ClientCertFile, c.ClientKeyFile)
	if err != nil {
		return nil, fmt.Errorf("IMAP server %v: %w", c.Server, err)
	}
	if cert != nil && !implicitTLS && insecure {
		return nil, fmt.Errorf("IMAP server %v: client_cert_file needs a TLS connection (imaps://, or imap:// without insecure)", c.Server)
	}
	return clientcert.Config(cert), nil
}

type Options struct {
	*Config
	address   string
	tls       bool
	clientTLS *tls.Config // presents the client certificate; nil for none
	logger    *slog.Logger
}

// SetLogger receives the server logger before connection factories are built.
func (o *Options) SetLogger(logger *slog.Logger) {
	if o != nil {
		o.logger = logger
	}
}

// AddressOf implements provider.AddressResolver. A bare login is the user
// name of an address in DefaultDomain. The server is still signed in to with
// the login as the user gave it.
func (o *Options) AddressOf(username string) string {
	if o == nil || o.Config == nil || o.DefaultDomain == "" || username == "" || strings.Contains(username, "@") {
		return ""
	}
	return username + "@" + o.DefaultDomain
}

// resolve returns the dial parameters, deriving them from Config when the
// Options value was built directly instead of through Config.ToOptions.
func (o *Options) resolve() (address string, tls bool, insecure bool, err error) {
	if o == nil {
		return "", false, false, fmt.Errorf("IMAP provider has no configuration")
	}
	if o.address != "" {
		insecure := false
		if o.Config != nil {
			insecure = o.Config.Insecure
		}
		return o.address, o.tls, insecure, nil
	}
	return parseServer(o.Config)
}

func (o *Options) CreateFactory(timeout time.Duration, debug bool) provider.AuthenticatedProviderFactory {
	if o == nil {
		return func(username, password string) (provider.MailProvider, error) {
			return nil, fmt.Errorf("IMAP provider has no configuration")
		}
	}

	address, tls, insecure, resolveErr := o.resolve()
	clientTLS := o.clientTLS
	if resolveErr == nil && clientTLS == nil && o.address == "" && o.Config != nil {
		// Built directly rather than through Config.ToOptions.
		clientTLS, resolveErr = loadClientTLS(o.Config, tls, insecure)
	}

	debugMode := debug
	var authservIDs []string
	var guard TargetGuard
	if o.Config != nil {
		debugMode = o.Debug || debug
		authservIDs = o.AuthservIDs
		guard = o.TargetGuard
	}

	return func(username, password string) (provider.MailProvider, error) {
		if resolveErr != nil {
			return nil, resolveErr
		}

		news := &mailboxNews{}
		var trace *sanitizingWriter
		if debugMode {
			trace = newTrace(o.logger)
		}
		client, err := connect(address, tls, insecure, timeout, trace, guard, clientTLS, news.handler())
		if err != nil {
			return nil, err
		}
		news.client.Store(client)
		if client.Caps().Has(imap.CapLoginDisabled) {
			client.Logout()
			client.Close()
			return nil, fmt.Errorf("IMAP server disables password LOGIN (LOGINDISABLED); check the connection security settings")
		}

		if trace != nil {
			trace.enabled.Store(false)
			fmt.Fprintf(trace.w, "LOGIN %q [REDACTED]\r\n", username)
		}
		if err := client.Login(username, password).Wait(); err != nil {
			client.Logout()
			return nil, loginError(err)
		}

		if trace != nil {
			trace.enabled.Store(true)
		}
		p := NewIMAPProvider(client, debugMode).WithAuthservIDs(authservIDs)
		p.news = news
		p.responseTimeout = timeout
		return p, nil
	}
}

// loginError is the error a LOGIN that failed ends in. Only a tagged NO
// refuses the credentials. BAD is a protocol failure, and UNAVAILABLE or
// SERVERBUG says the server could not check them. Dovecot answers
// NO [UNAVAILABLE] while its authentication backend is down.
// Sora checks the password and then answers NO [LIMIT] when the account holds
// as many connections as it may; that remains a provider.LimitError.
// A connection lost during the exchange is a failed connection like any other.
func loginError(err error) error {
	var imapErr *imap.Error
	if errors.As(err, &imapErr) && imapErr.Type == imap.StatusResponseTypeNo {
		code := imap.ResponseCode(strings.ToUpper(string(imapErr.Code)))
		switch code {
		case imap.ResponseCodeUnavailable, imap.ResponseCodeServerBug, imap.ResponseCodePrivacyRequired:
		case imap.ResponseCodeLimit:
			return &provider.LimitError{RetryAfter: waitNamedIn(imapErr.Text), Cause: fmt.Errorf("LOGIN refused: %w", err)}
		default:
			return provider.AuthError{Cause: err}
		}
	}
	return fmt.Errorf("failed to sign in to IMAP server: %w", err)
}

func configure(meta *toml.MetaData, raw *toml.Primitive) (provider.Config, error) {
	var cfg Config
	if err := meta.PrimitiveDecode(*raw, &cfg); err != nil {
		return nil, fmt.Errorf("error decoding configuration for [provider.imap]: %w", err)
	}

	if cfg.Server == "" {
		return nil, fmt.Errorf("IMAP server requires a scheme (imaps://, imap://, imap+insecure://), got empty string")
	}

	return &cfg, nil
}

func init() {
	provider.Register("imap", configure)
}
