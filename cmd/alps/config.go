package main

import (
	"fmt"
	"net"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/BurntSushi/toml"
	"github.com/fernet/fernet-go"
	"github.com/go-webauthn/webauthn/protocol"
	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	_ "github.com/migadu/alps/provider/imap"
	_ "github.com/migadu/alps/provider/maildir"
	_ "github.com/migadu/alps/provider/multi"
	"golang.org/x/net/idna"
)

type ConfigError struct {
	Location string
	Err      error
}

func (e ConfigError) Error() string {

	return e.Location + ": " + e.Err.Error()
}

func newConfigError(loc string, msg string, argv ...interface{}) ConfigError {

	return ConfigError{
		Location: loc,
		Err:      fmt.Errorf(msg, argv...),
	}
}

// Config represents the TOML configuration file structure
type Config struct {
	Server      ServerConfig   `toml:"server"`
	Cache       CacheConfig    `toml:"cache"`
	Logging     LoggingConfig  `toml:"logging"`
	TLS         TLSConfig      `toml:"tls"`
	RawProvider toml.Primitive `toml:"provider"`
	provider    *ProviderConfig
	SMTP        SMTPConfig              `toml:"smtp"`
	WebAuthn    WebAuthnConfig          `toml:"webauthn"`
	Domain      alps.DomainOptions      `toml:"domain"`
	Branding    BrandingConfig          `toml:"branding"`
	Cluster     ClusterConfig           `toml:"cluster"`
	Plugin      map[string]PluginConfig `toml:"plugin"`
}

type ClusterConfig struct {
	Enabled       bool     `toml:"enabled"`
	NodeID        string   `toml:"node_id"`
	Bind          string   `toml:"bind"`           // e.g., "0.0.0.0" or "0.0.0.0:7946"
	Port          int      `toml:"port"`           // default: 7946
	SecretKey     string   `toml:"secret_key"`     // base64 encoded 32-byte key
	AllowInsecure bool     `toml:"allow_insecure"` // permit running without secret_key (unencrypted gossip)
	Peers         []string `toml:"peers"`          // List of peer addresses
}

// bindEndpoint accepts a bare IP or IP:port (bracketed for IPv6).
func (c *ClusterConfig) bindEndpoint() (string, int, error) {
	host, port := strings.TrimSpace(c.Bind), c.Port
	if port == 0 {
		port = 7946
	}
	if host == "" {
		host = "0.0.0.0"
	}
	if ip := net.ParseIP(host); ip != nil {
		host = ip.String()
	} else {
		parsedHost, parsedPort, err := net.SplitHostPort(host)
		if err != nil || net.ParseIP(parsedHost) == nil {
			return "", 0, newConfigError("cluster.bind", "must be an IP address with an optional port, got %q", c.Bind)
		}
		value, err := strconv.Atoi(parsedPort)
		if err != nil {
			return "", 0, newConfigError("cluster.bind", "invalid port in %q", c.Bind)
		}
		host, port = net.ParseIP(parsedHost).String(), value
	}
	if port < 1 || port > 65535 {
		return "", 0, newConfigError("cluster.bind", "port must be between 1 and 65535, got %d", port)
	}
	return host, port, nil
}

// GetBindAddr returns the validated IP part, or the raw invalid value so a
// direct Cluster caller still receives its bind-address validation error.
func (c *ClusterConfig) GetBindAddr() string {
	host, _, err := c.bindEndpoint()
	if err != nil {
		return c.Bind
	}
	return host
}

// GetBindPort prefers a port in Bind, then Port, then the default 7946.
func (c *ClusterConfig) GetBindPort() int {
	_, port, err := c.bindEndpoint()
	if err != nil {
		return 7946
	}
	return port
}

type ServerConfig struct {
	Addr                    string          `toml:"addr"`
	Debug                   bool            `toml:"debug"`
	LoginKey                string          `toml:"login_key"`
	DAVAllowPrivateServers  bool            `toml:"dav_allow_private_servers"` // Let personal CalDAV/CardDAV servers use plain HTTP and private addresses
	TempDir                 string          `toml:"temp_dir"`
	ProxyProtocolV2From     []string        `toml:"proxy_protocol_v2_from"`
	TrustedProxies          []string        `toml:"trusted_proxies"` // Trust X-Forwarded-For/Proto/Host headers from these proxy IPs/CIDRs
	TrustedOrigins          []string        `toml:"trusted_origins"` // Extra origins accepted by the CSRF check, e.g. "https://webmail.example.com" (for TLS-terminating reverse proxies)
	HSTSIncludeSubdomains   bool            `toml:"hsts_include_subdomains"`
	EnforceDomain           string          `toml:"enforce_domain"`             // The one domain to open alps under; the others are redirected to it (default: none, no redirect)
	SessionMinutes          int             `toml:"session_minutes"`            // Session timeout in minutes (default: 30)
	MaxSessionMinutes       int             `toml:"max_session_minutes"`        // Maximum session duration users can set (0 = no limit)
	AbsoluteSessionHours    int             `toml:"absolute_session_hours"`     // Hard ceiling on a session's total life regardless of activity (default: 168 = 7 days; -1 disables)
	MaxSessions             int             `toml:"max_sessions"`               // Maximum total concurrent sessions (default: 10000, also for 0; a negative value, such as -1, disables the cap)
	MaxSessionsPerUser      int             `toml:"max_sessions_per_user"`      // Maximum sessions per username (default: 10, also for 0; a negative value, such as -1, disables the cap)
	MaxAttachmentMiB        int             `toml:"max_attachment_mib"`         // Max attachment size per composer in MiB (default: 32)
	MaxSessionAttachmentMiB int             `toml:"max_session_attachment_mib"` // Max attachment size per session in MiB (default: 128)
	MaxGlobalAttachmentMiB  int             `toml:"max_global_attachment_mib"`  // Max global attachment size in MiB (default: 1024)
	MaxIdentities           int             `toml:"max_identities"`             // Most sending addresses an account may keep beside its own (default: 30, also for 0 or less; at most 100)
	RateLimit               RateLimitConfig `toml:"rate_limit"`                 // Rate limiting configuration
	ReadTimeoutSec          int             `toml:"read_timeout_sec"`           // HTTP read timeout in seconds (default: 10)
	WriteTimeoutSec         int             `toml:"write_timeout_sec"`          // HTTP write timeout in seconds (default: 60)
	IdleTimeoutSec          int             `toml:"idle_timeout_sec"`           // HTTP idle timeout in seconds (default: 120)
	IMAPTimeoutSec          int             `toml:"imap_timeout_sec"`           // Fallback for [provider] timeout_sec with the imap provider (default: 30 seconds)
	SMTPTimeoutSec          int             `toml:"smtp_timeout_sec"`           // SMTP operation timeout in seconds (default: 30)
	BackgroundConnection    *bool           `toml:"background_connection"`      // A second mail connection per session for background work (default: true)
	PushNewMail             bool            `toml:"push_new_mail"`              // Wait on that connection for news of the Inbox (IMAP IDLE) and push it to the pages (default: false)
	CondStore               bool            `toml:"condstore"`                  // Have the IMAP server number its changes (CONDSTORE) and patch listings with the flags that changed (default: false)
	PushSubscribedFolders   bool            `toml:"push_subscribed_folders"`    // With push_new_mail, news of the subscribed folders too, where the mail server has NOTIFY (default: false)
	MasterUserSeparator     string          `toml:"master_user_separator"`      // Between the mailbox and a master user's name in a login, e.g. "@" (sora) or "*" (Dovecot) (default: none, no master logins)
}

type RateLimitConfig struct {
	Enabled                 *bool `toml:"enabled"`                    // Enable rate limiting (default: true if nil)
	IPRequestsPerMinute     int   `toml:"ip_requests_per_minute"`     // Max login attempts per IP per minute (default: 5)
	IPRequestsPerHour       int   `toml:"ip_requests_per_hour"`       // Max login attempts per IP per hour (default: 20)
	UsernameFailsPerQuarter int   `toml:"username_fails_per_quarter"` // Max failed attempts per username per 15min (default: 5)
	UsernameFailsPerHour    int   `toml:"username_fails_per_hour"`    // Max failed attempts per username per hour (default: 10)
	GlobalRequestsPerSecond int   `toml:"global_requests_per_second"` // Max login attempts globally per second (default: 100)
	LockoutMinutes          int   `toml:"lockout_minutes"`            // Lockout duration in minutes (default: 15)
}

type CacheConfig struct {
	TTLMinutes int `toml:"ttl_minutes"`
	// The largest message part, in KiB, the session cache keeps (default
	// 1024). See alps.Options.CacheMaxPartBytes.
	MaxPartKiB int `toml:"max_part_kib"`
	// A pointer so that leaving it out is not the same as saying false: the
	// session cache is on unless a config turns it off.
	Enabled *bool `toml:"enabled"`
}

type LoggingConfig struct {
	Output string `toml:"output"` // "stderr", "stdout", "syslog", or file path
	Format string `toml:"format"` // "json" or "console"
	Level  string `toml:"level"`  // "debug", "info", "warn", "error"
	// One line per request. A pointer so that leaving it out keeps it on.
	Access *bool `toml:"access"`
}

type ProviderConfig struct {
	Type       string `toml:"type"`        // "imap" (default)
	TimeoutSec int    `toml:"timeout_sec"` // Provider connection and response timeout in seconds (default: 30)
	meta       *toml.MetaData
	primitive  *toml.Primitive
}

type SMTPConfig struct {
	AllowCustomFrom *bool  `toml:"allow_custom_from"` // Offer one-off senders (default: true)
	Server          string `toml:"server"`            // Server URL (e.g., "smtps://smtp.example.com:465")
	Insecure        bool   `toml:"insecure"`          // Allow insecure connections
	ClientCertFile  string `toml:"client_cert_file"`  // TLS client certificate presented to the server (PEM)
	ClientKeyFile   string `toml:"client_key_file"`   // Its private key (PEM)
}

type TLSConfig struct {
	Enabled     bool              `toml:"enabled"`
	Provider    string            `toml:"provider"` // "file" or "letsencrypt"
	CertFile    string            `toml:"cert_file"`
	KeyFile     string            `toml:"key_file"`
	LetsEncrypt LetsEncryptConfig `toml:"letsencrypt"`
}

type LetsEncryptConfig struct {
	Email               string          `toml:"email"`
	Domains             []string        `toml:"domains"`
	DefaultDomain       string          `toml:"default_domain"`        // Fallback for SNI-less connections
	StorageProvider     string          `toml:"storage_provider"`      // "s3" or "file" (default: s3)
	CacheDir            string          `toml:"cache_dir"`             // Directory for local file cache
	SyncIntervalMinutes int             `toml:"sync_interval_minutes"` // Interval for syncing local cache to S3
	ACMEHTTPAddr        string          `toml:"acme_http_addr"`        // Address for HTTP-01 challenges (default: ":80")
	DirectoryURL        string          `toml:"directory_url"`         // ACME directory URL; empty = Let's Encrypt production. Non-production URLs get an isolated, namespaced cert store.
	WarmRSACerts        bool            `toml:"warm_rsa_certs"`        // Also pre-issue legacy RSA certificates (default: ECDSA only)
	S3                  S3StorageConfig `toml:"s3"`
}

type S3StorageConfig struct {
	Endpoint        string `toml:"endpoint"`
	Bucket          string `toml:"bucket"`
	AccessKeyID     string `toml:"access_key"`
	SecretAccessKey string `toml:"secret_key"`
	Region          string `toml:"region"`
	Prefix          string `toml:"prefix"`
}

type WebAuthnConfig struct {
	RPID          string   `toml:"rpid"`
	RPDisplayName string   `toml:"display_name"`
	RPOrigins     []string `toml:"origins"`
}

// BrandingConfig is what a deployment changes about how alps looks. Left out,
// alps looks as it ships.
type BrandingConfig struct {
	DefaultTheme string `toml:"default_theme"` // Colour theme for anyone who has not picked one (default: alps)
	Logo         string `toml:"logo"`          // A built-in logo by name, or a folder holding a favicon package (default: the default theme's own logo, else the edelweiss)
}

// maxIconBytes keeps a wrong folder, of photos or disk images, out of memory.
const maxIconBytes = 1 << 20

func (b BrandingConfig) toOptions() (alps.BrandingOptions, error) {
	var opts alps.BrandingOptions
	if theme := strings.ToLower(strings.TrimSpace(b.DefaultTheme)); theme != "" {
		if !slices.Contains(alps.Themes, theme) {
			return opts, newConfigError("branding.default_theme", "unknown theme %q, expected one of %s",
				b.DefaultTheme, strings.Join(alps.Themes, ", "))
		}
		opts.DefaultTheme = theme
	}
	logo := strings.TrimSpace(b.Logo)
	if logo == "" && slices.Contains(alps.BuiltinLogos, opts.DefaultTheme) {
		// A deployment in the Migadu theme signs in under the Migadu logo,
		// unless logo names another.
		logo = opts.DefaultTheme
	}
	if name := strings.ToLower(logo); slices.Contains(alps.BuiltinLogos, name) {
		// The edelweiss is what alps shows without one.
		if name != "alps" {
			opts.LogoBuiltin = name
		}
		return opts, nil
	}
	if logo == "" {
		return opts, nil
	}
	if info, err := os.Stat(logo); err != nil || !info.IsDir() {
		return opts, newConfigError("branding.logo", "%q is neither a built-in logo (%s) nor a folder holding a favicon package",
			logo, strings.Join(alps.BuiltinLogos, ", "))
	}
	opts.LogoPackage = make(map[string][]byte, len(alps.IconFiles))
	for _, name := range alps.IconFiles {
		path := filepath.Join(logo, name)
		info, err := os.Stat(path)
		if err != nil {
			return opts, newConfigError("branding.logo", "the favicon package has no %s: %v", name, err)
		}
		if info.Size() > maxIconBytes {
			return opts, newConfigError("branding.logo", "%q is %d bytes, more than the %d an icon may be", path, info.Size(), maxIconBytes)
		}
		if opts.LogoPackage[name], err = os.ReadFile(path); err != nil {
			return opts, newConfigError("branding.logo", "%v", err)
		}
	}
	return opts, nil
}

type PluginConfig struct {
	Enabled *bool                  `toml:"enabled"`
	Server  string                 `toml:"server"`
	Options map[string]interface{} `toml:"options"`
}

// effectiveEnabled preserves loader defaults when the flag is omitted. The
// password-changing feature remains an explicit opt-in even with options set.
func (c PluginConfig) effectiveEnabled(name string) bool {
	if c.Enabled != nil {
		return *c.Enabled
	}
	return name != "password"
}

// GetEnabledPlugins returns a list of plugin names that are enabled
func (c *Config) GetEnabledPlugins() []string {
	var enabled []string
	for name, cfg := range c.Plugin {
		if cfg.Enabled != nil && *cfg.Enabled {
			enabled = append(enabled, name)
		}
	}
	return enabled
}

// GetPluginServers returns additional servers from plugin configs
func (c *Config) GetPluginServers() []string {
	var servers []string
	for name, cfg := range c.Plugin {
		if cfg.effectiveEnabled(name) && cfg.Server != "" {
			servers = append(servers, cfg.Server)
		}
	}
	return servers
}

func LoadConfig(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read config file: %w", err)
	}
	return LoadConfigString(string(data))
}

// LoadConfigString loads configuration from a TOML string
func LoadConfigString(data string) (*Config, error) {
	// decode the configuration with Decode to get the MetaData object
	var config Config
	meta, err := toml.Decode(data, &config)
	if err != nil {
		return nil, fmt.Errorf("failed to parse TOML config: %w", err)
	}

	// decode the Provider field as a generic ProviderConfig to get the type
	// set the default type if none is found
	var pconfig ProviderConfig
	err = meta.PrimitiveDecode(config.RawProvider, &pconfig)
	if err != nil {
		return nil, fmt.Errorf("failed to parse TOML provider config: %w", err)
	}
	pconfig.Type = strings.ToLower(strings.TrimSpace(pconfig.Type))
	if pconfig.Type == "" {
		pconfig.Type = "imap"
	}

	// check for a TOML section with the corresponding name and save the primitive for further decoding
	var pmap map[string]toml.Primitive
	err = meta.PrimitiveDecode(config.RawProvider, &pmap)
	if err != nil {
		return nil, fmt.Errorf("failed to parse TOML provider config as a map: %w", err)
	}
	// Prefer an exact match. Only then fall back to a case-insensitive one, and
	// reject an ambiguous fallback: map iteration order is randomised, so
	// picking the first fold match would bind a different section per start-up.
	p, found := pmap[pconfig.Type]
	if !found {
		var matches []string
		for k := range pmap {
			if strings.EqualFold(k, pconfig.Type) {
				matches = append(matches, k)
			}
		}
		sort.Strings(matches)
		if len(matches) > 1 {
			return nil, newConfigError("provider."+pconfig.Type,
				"ambiguous TOML sections for provider %q: %s", pconfig.Type, strings.Join(matches, ", "))
		}
		if len(matches) == 1 {
			p, found = pmap[matches[0]], true
		}
	}
	if !found {
		return nil, newConfigError("provider."+pconfig.Type, "missing TOML section [provider.%s]", pconfig.Type)
	}
	pconfig.meta = &meta
	pconfig.primitive = &p
	config.provider = &pconfig

	// do not break the old IMAP timeout configuration key
	if pconfig.Type == "imap" && pconfig.TimeoutSec == 0 && config.Server.IMAPTimeoutSec > 0 {
		pconfig.TimeoutSec = config.Server.IMAPTimeoutSec
	}

	// Set defaults
	if config.Server.Addr == "" {
		config.Server.Addr = ":1323"
	}

	return &config, nil
}

func proxyNetworks(key string, entries []string) ([]*net.IPNet, error) {
	var trustedProxies []*net.IPNet
	for _, ipStr := range entries {
		ipStr = strings.TrimSpace(ipStr)
		if ipStr == "" {
			continue
		}
		if !strings.Contains(ipStr, "/") {
			// Check if it's IPv6
			if strings.Contains(ipStr, ":") {
				ipStr += "/128"
			} else {
				ipStr += "/32"
			}
		}
		_, cidr, err := net.ParseCIDR(ipStr)
		if err != nil {
			return nil, fmt.Errorf("invalid %s IP/CIDR %q: %w", key, ipStr, err)
		}
		trustedProxies = append(trustedProxies, cidr)
	}
	return trustedProxies, nil
}

// Only the per-host mode can inherit TLS domains. Adding a certificate must
// never expand an explicit origin list or the scope of a shared RP ID.
func (c *Config) webAuthnOrigins() []string {
	if c.WebAuthn.RPOrigins != nil || c.WebAuthn.RPID != "" || !c.TLS.Enabled || c.TLS.Provider != "letsencrypt" {
		return c.WebAuthn.RPOrigins
	}

	var origins []string
	for _, domain := range c.TLS.LetsEncrypt.Domains {
		// Match autocert.HostWhitelist's normalization. The public HTTPS
		// port is 443 even when a proxy forwards it to a different listener.
		host, err := idna.Lookup.ToASCII(domain)
		if err != nil || protocol.ValidateRPID(host) != nil {
			continue
		}
		origins = append(origins, "https://"+host)
	}
	return origins
}

// enforcedDomain reads [server] enforce_domain: a domain with an optional port,
// written the way a browser sends it (lower case, IDNA in its ASCII form, and
// no port when it is 443).
func enforcedDomain(value string) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", nil
	}
	host, port := value, ""
	if !strings.Contains(value, "://") {
		if h, p, err := net.SplitHostPort(value); err == nil {
			n, err := strconv.ParseUint(p, 10, 16)
			if err != nil || n == 0 {
				return "", newConfigError("server.enforce_domain", "invalid port in %q", value)
			}
			host, port = h, strconv.FormatUint(n, 10)
		}
	}
	// What can be an RP ID is a domain of two labels or more, or localhost.
	ascii, err := idna.Lookup.ToASCII(strings.TrimSuffix(host, "."))
	if err != nil || ascii == "localhost" || protocol.ValidateRPID(ascii) != nil {
		return "", newConfigError("server.enforce_domain",
			"must be a domain with an optional port, such as \"webmail.example.com\", without https:// or a path, got %q", value)
	}
	if port == "" || port == "443" {
		return ascii, nil
	}
	return net.JoinHostPort(ascii, port), nil
}

// enforceDomainWarnings names what the rest of the configuration lacks for the
// domain everyone is sent to. None of it stops startup: another server may be
// the one that answers there.
func (c *Config) enforceDomainWarnings(options alps.Options) []string {
	domain := options.EnforceDomain
	if domain == "" {
		return nil
	}
	var warnings []string
	if c.TLS.Enabled && c.TLS.Provider == "letsencrypt" {
		host, _, err := net.SplitHostPort(domain)
		if err != nil {
			host = domain
		}
		if !slices.ContainsFunc(c.TLS.LetsEncrypt.Domains, func(d string) bool {
			ascii, err := idna.Lookup.ToASCII(d)
			return err == nil && ascii == host
		}) {
			warnings = append(warnings, fmt.Sprintf("enforce_domain %q is not in [tls.letsencrypt] domains: ALPS has no certificate for the domain it redirects to", domain))
		}
	}
	origins := options.WebAuthn.RPOrigins
	if len(origins) > 0 && !slices.ContainsFunc(origins, func(o string) bool {
		return strings.EqualFold(o, "https://"+domain)
	}) {
		warnings = append(warnings, fmt.Sprintf("enforce_domain %q is not in [webauthn] origins as \"https://%s\": security keys will not work there", domain, domain))
	}
	return warnings
}

// ToOptions converts the configuration file structure to alps.Options
func (c *Config) ToOptions() (alps.Options, error) {
	if c.Cluster.Enabled {
		if _, _, err := c.Cluster.bindEndpoint(); err != nil {
			return alps.Options{}, err
		}
	}
	options := alps.Options{}

	options.Debug = c.Server.Debug

	// Set WebAuthn options
	options.WebAuthn = alps.WebAuthnOptions{
		RPID:          c.WebAuthn.RPID,
		RPDisplayName: c.WebAuthn.RPDisplayName,
		RPOrigins:     c.webAuthnOrigins(),
	}

	branding, err := c.Branding.toOptions()
	if err != nil {
		return options, err
	}
	if err := c.Domain.Validate(); err != nil {
		return options, newConfigError("domain", "%v", err)
	}
	options.Domain = c.Domain
	branding.WaitForDomain = c.Domain.DefaultsEndpoint != "" || c.Domain.BrandingEndpoint != ""
	options.Branding = branding

	if c.provider == nil {
		return options, fmt.Errorf("provider configuration is missing")
	}

	// delegate loading the provider configuration to the provider package
	// assume a default provider of imap if none is configured explicitly
	pcfg, err := provider.LoadConfig(c.provider.Type, c.provider.meta, c.provider.primitive)
	if err != nil {
		return options, err
	}
	po, err := pcfg.ToOptions()
	if err != nil {
		return options, err
	}
	options.Provider = po

	// Set session limit defaults
	options.MaxSessions = 10000     // Global limit: 10,000 sessions
	options.MaxSessionsPerUser = 10 // Per-user limit: 10 sessions

	// Enable rate limiting by default
	options.RateLimitEnabled = true
	rlConfig := alps.DefaultRateLimitConfig()

	trustedProxies, err := proxyNetworks("trusted_proxies", c.Server.TrustedProxies)
	if err != nil {
		return options, err
	}
	options.ProxyProtocolV2From, err = proxyNetworks("proxy_protocol_v2_from", c.Server.ProxyProtocolV2From)
	if err != nil {
		return options, err
	}
	rlConfig.TrustedProxies = trustedProxies

	options.RateLimitConfig = &rlConfig

	// Trusted proxies are also used by the CSRF middleware to decide whether to
	// honor X-Forwarded-Proto / X-Forwarded-Host when computing the expected origin.
	options.TrustedProxies = trustedProxies

	// Normalize the explicit CSRF trusted origins allowlist (lowercase, no trailing slash).
	for _, origin := range c.Server.TrustedOrigins {
		origin = strings.TrimSpace(origin)
		if origin == "" {
			continue
		}
		origin = strings.TrimRight(strings.ToLower(origin), "/")
		options.TrustedOrigins = append(options.TrustedOrigins, origin)
	}

	options.HSTSIncludeSubdomains = c.Server.HSTSIncludeSubdomains
	options.EnforceDomain, err = enforcedDomain(c.Server.EnforceDomain)
	if err != nil {
		return options, err
	}

	// The session cache is on, with a 10 minute TTL, unless the config says
	// otherwise. It read `enabled` as a plain bool, so a config with no [cache]
	// section — or one that set only the TTL — turned caching OFF, against the
	// comment here and the example config alike, and every page of every
	// mailbox was then re-threaded from IMAP on every read.
	options.CacheEnabled = c.Cache.Enabled == nil || *c.Cache.Enabled
	options.AccessLog = c.Logging.Access == nil || *c.Logging.Access
	if c.Cache.TTLMinutes > 0 {
		options.CacheTTL = time.Duration(c.Cache.TTLMinutes) * time.Minute
	}
	options.CacheMaxPartKiB = c.Cache.MaxPartKiB

	// Set session duration config
	if c.Server.SessionMinutes > 0 {
		options.SessionDuration = time.Duration(c.Server.SessionMinutes) * time.Minute
	}
	if c.Server.MaxSessionMinutes > 0 {
		options.MaxSessionDuration = time.Duration(c.Server.MaxSessionMinutes) * time.Minute
	}
	// Negative means "no cap", and has to survive the >0 guard the others use.
	if c.Server.AbsoluteSessionHours != 0 {
		options.AbsoluteSessionDuration = time.Duration(c.Server.AbsoluteSessionHours) * time.Hour
	}

	// Set session limit config. 0 keeps the default, as it does for the
	// settings around it. A negative value turns that cap off, as it does for
	// absolute_session_hours, and reaches the session manager as 0, its "no
	// cap".
	if c.Server.MaxSessions < 0 {
		options.MaxSessions = 0
	} else if c.Server.MaxSessions > 0 {
		options.MaxSessions = c.Server.MaxSessions
	}
	if c.Server.MaxSessionsPerUser < 0 {
		options.MaxSessionsPerUser = 0
	} else if c.Server.MaxSessionsPerUser > 0 {
		options.MaxSessionsPerUser = c.Server.MaxSessionsPerUser
	}

	if c.Server.MaxAttachmentMiB > 0 {
		options.MaxAttachmentMiB = c.Server.MaxAttachmentMiB
	}
	if c.Server.MaxSessionAttachmentMiB > 0 {
		options.MaxSessionAttachmentMiB = c.Server.MaxSessionAttachmentMiB
	}
	if c.Server.MaxGlobalAttachmentMiB > 0 {
		options.MaxGlobalAttachmentMiB = c.Server.MaxGlobalAttachmentMiB
	}

	// 0 or less keeps the default, as for the attachment limits. The
	// identities are in the settings record, one METADATA entry, so the
	// limit has a ceiling.
	if c.Server.MaxIdentities > alps.MaxIdentitiesCeiling {
		return options, fmt.Errorf("[server] max_identities is %d: it can be at most %d", c.Server.MaxIdentities, alps.MaxIdentitiesCeiling)
	}
	if c.Server.MaxIdentities > 0 {
		options.MaxIdentities = c.Server.MaxIdentities
	}

	// Set timeout config
	if c.Server.ReadTimeoutSec > 0 {
		options.ReadTimeout = time.Duration(c.Server.ReadTimeoutSec) * time.Second
	}
	if c.Server.WriteTimeoutSec > 0 {
		options.WriteTimeout = time.Duration(c.Server.WriteTimeoutSec) * time.Second
	}
	if c.Server.IdleTimeoutSec > 0 {
		options.IdleTimeout = time.Duration(c.Server.IdleTimeoutSec) * time.Second
	}
	if c.provider.TimeoutSec > 0 {
		options.ProviderTimeout = time.Duration(c.provider.TimeoutSec) * time.Second
	}
	if c.Server.SMTPTimeoutSec > 0 {
		options.SMTPTimeout = time.Duration(c.Server.SMTPTimeoutSec) * time.Second
	}
	// On unless the config turns it off, so a pointer: leaving it out is not
	// saying false.
	options.DisableBackgroundConnection = c.Server.BackgroundConnection != nil && !*c.Server.BackgroundConnection
	options.PushNewMail = c.Server.PushNewMail
	options.CondStore = c.Server.CondStore
	options.PushSubscribedFolders = c.Server.PushSubscribedFolders
	if strings.ContainsFunc(c.Server.MasterUserSeparator, unicode.IsSpace) {
		return alps.Options{}, newConfigError("server.master_user_separator", "the separator %q holds white space", c.Server.MasterUserSeparator)
	}
	options.MasterLogin = provider.MasterLogin{Separator: c.Server.MasterUserSeparator}

	// Override rate limiting config from config file
	if c.Server.RateLimit.Enabled != nil && !*c.Server.RateLimit.Enabled {
		options.RateLimitEnabled = false
		options.RateLimitConfig = nil
	} else {
		// Apply custom rate limit values if specified
		if c.Server.RateLimit.IPRequestsPerMinute > 0 {
			options.RateLimitConfig.IPRequestsPerMinute = c.Server.RateLimit.IPRequestsPerMinute
		}
		if c.Server.RateLimit.IPRequestsPerHour > 0 {
			options.RateLimitConfig.IPRequestsPerHour = c.Server.RateLimit.IPRequestsPerHour
		}
		if c.Server.RateLimit.UsernameFailsPerQuarter > 0 {
			options.RateLimitConfig.UsernameFailsPerQuarter = c.Server.RateLimit.UsernameFailsPerQuarter
		}
		if c.Server.RateLimit.UsernameFailsPerHour > 0 {
			options.RateLimitConfig.UsernameFailsPerHour = c.Server.RateLimit.UsernameFailsPerHour
		}
		if c.Server.RateLimit.GlobalRequestsPerSecond > 0 {
			options.RateLimitConfig.GlobalRequestsPerSecond = c.Server.RateLimit.GlobalRequestsPerSecond
		}
		if c.Server.RateLimit.LockoutMinutes > 0 {
			options.RateLimitConfig.LockoutDuration = time.Duration(c.Server.RateLimit.LockoutMinutes) * time.Minute
		}
	}

	// Set enabled plugins from config
	if len(c.Plugin) > 0 {
		options.EnabledPlugins = c.GetEnabledPlugins()

		// Map plugin configurations
		options.Plugins = make(map[string]alps.PluginConfig)
		for name, cfg := range c.Plugin {
			options.Plugins[name] = alps.PluginConfig{
				Enabled: cfg.effectiveEnabled(name),
				Server:  cfg.Server,
				Options: cfg.Options,
			}
		}
	}

	// Set SMTP and IMAP options
	options.SMTP = alps.SMTPOptions{
		AllowCustomFrom: c.SMTP.AllowCustomFrom == nil || *c.SMTP.AllowCustomFrom,
		Server:          c.SMTP.Server,
		Insecure:        c.SMTP.Insecure,
		ClientCertFile:  c.SMTP.ClientCertFile,
		ClientKeyFile:   c.SMTP.ClientKeyFile,
	}

	// Validation
	if options.SMTP.Server == "" {
		return options, fmt.Errorf("no SMTP server specified in config file ([smtp] server)")
	}

	options.DAVAllowPrivateServers = c.Server.DAVAllowPrivateServers

	if c.Server.LoginKey != "" {
		fernetKey, err := fernet.DecodeKey(c.Server.LoginKey)
		if err != nil {
			return options, fmt.Errorf("invalid login key")
		}
		options.LoginKey = fernetKey
	}

	return options, nil
}

// ToLogger creates an alps.Logger based on the configuration
func (c *Config) ToLogger() alps.Logger {
	if c.Logging.Output != "" || c.Logging.Format != "" || c.Logging.Level != "" {
		logOpts := alps.LoggerOptions{
			Output: c.Logging.Output,
			Format: c.Logging.Format,
			Level:  c.Logging.Level,
		}
		// An empty Output is stdout, as with no [logging] keys at all.
		if logOpts.Format == "" {
			if c.Server.Debug {
				logOpts.Format = "console"
			} else {
				logOpts.Format = "json"
			}
		}
		if logOpts.Level == "" {
			if c.Server.Debug {
				logOpts.Level = "debug"
			} else {
				logOpts.Level = "info"
			}
		}
		return alps.NewLoggerWithOptions(logOpts)
	} else if c.Server.Debug {
		return alps.NewDevelopmentLogger()
	} else {
		return alps.NewLogger()
	}
}

// freeFormConfigKey recognizes option maps whose descendants are interpreted
// by a plugin rather than by the fixed TOML configuration structs. The decoder
// leaves nested interface{} values undecoded even though those keys are used.
func freeFormConfigKey(key toml.Key) bool {
	if len(key) >= 3 && strings.EqualFold(key[0], "plugin") && strings.EqualFold(key[2], "options") {
		return true
	}
	if len(key) < 4 || !strings.EqualFold(key[0], "provider") || !strings.EqualFold(key[1], "multi") {
		return false
	}
	switch strings.ToLower(key[2]) {
	case "default", "routes":
		return strings.EqualFold(key[3], "password")
	case "domains":
		return len(key) >= 5 && strings.EqualFold(key[4], "password")
	default:
		return false
	}
}

// UnknownKeys reports unused configuration after ToOptions has decoded the
// selected provider. Generic primitive maps consume their direct keys, so those
// keys must also be checked against the provider envelope explicitly.
func (c *Config) UnknownKeys() []toml.Key {
	if c.provider == nil || c.provider.meta == nil {
		return nil
	}
	var keys []toml.Key
	for _, key := range c.provider.meta.Undecoded() {
		if freeFormConfigKey(key) && (!strings.EqualFold(key[0], "provider") || c.provider.Type == "multi") {
			continue
		}
		keys = append(keys, key)
	}
	for _, key := range c.provider.meta.Keys() {
		if len(key) != 2 || !strings.EqualFold(key[0], "provider") || strings.EqualFold(key[1], "type") || strings.EqualFold(key[1], "timeout_sec") || strings.EqualFold(key[1], c.provider.Type) {
			continue
		}
		covered := false
		for _, existing := range keys {
			if len(existing) >= 2 && existing[0] == key[0] && existing[1] == key[1] {
				covered = true
				break
			}
		}
		if !covered {
			keys = append(keys, key)
		}
	}
	sort.Slice(keys, func(i, j int) bool { return keys[i].String() < keys[j].String() })
	return keys
}
