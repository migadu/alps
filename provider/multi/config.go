package multi

import (
	"context"
	"errors"
	"fmt"
	"github.com/migadu/alps/internal/serviceurl"
	"log/slog"
	"net"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/BurntSushi/toml"
	"github.com/migadu/alps/internal/netguard"
	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/imap"
)

// Config represents the TOML configuration for the multi-provider router.
type Config struct {
	DefaultDomain       string                    `toml:"default_domain"`
	Template            string                    `toml:"template"`
	Autodiscover        bool                      `toml:"autodiscover"`
	AutodiscoverDomains []string                  `toml:"autodiscover_domains"`
	TemplateDomains     []string                  `toml:"template_domains"`
	Default             *toml.Primitive           `toml:"default"`
	Domains             map[string]toml.Primitive `toml:"domains"`
	Routes              []toml.Primitive          `toml:"routes"`

	meta *toml.MetaData
}

func (c *Config) Type() string {
	return "multi"
}

type routeEntry struct {
	domains  []string
	options  provider.Options
	services services
}

// services holds the non-store backends a route names. An absent entry means
// the route has no opinion and the global configuration stands.
type services struct {
	urls     map[string]string
	password map[string]interface{}
}

// serviceProbe is the shape decoded out of any backend table to pick up the
// endpoints it names alongside its mail store.
type serviceProbe struct {
	SMTP        string                 `toml:"smtp"`
	CardDAV     string                 `toml:"carddav"`
	CalDAV      string                 `toml:"caldav"`
	ManageSieve string                 `toml:"managesieve"`
	Password    map[string]interface{} `toml:"password"`
}

// Decode all routing metadata before choosing the mail provider. The TOML
// decoder accepts scalar values for a map field without reporting an error,
// so verify the optional password settings table explicitly as well.
func decodeBackend(meta *toml.MetaData, raw toml.Primitive, target any) error {
	if err := meta.PrimitiveDecode(raw, target); err != nil {
		return err
	}
	var keys struct {
		Password      any `toml:"password"`
		DefaultDomain any `toml:"default_domain"`
	}
	if err := meta.PrimitiveDecode(raw, &keys); err != nil {
		return err
	}
	if keys.Password != nil {
		if _, ok := keys.Password.(map[string]any); !ok {
			return fmt.Errorf("password must be a table")
		}
	}
	// A key of [provider.imap] that a backend cannot take: the domain of a
	// bare login chooses the backend, so it is settled before one is.
	if keys.DefaultDomain != nil {
		return fmt.Errorf("default_domain belongs in [provider.multi], not in a backend")
	}
	return nil
}

func (p serviceProbe) toServices() (services, error) {
	urls := make(map[string]string)
	for name, raw := range map[string]string{
		provider.ServiceSMTP:        p.SMTP,
		provider.ServiceCardDAV:     p.CardDAV,
		provider.ServiceCalDAV:      p.CalDAV,
		provider.ServiceManageSieve: p.ManageSieve,
	} {
		if v := strings.TrimSpace(raw); v != "" {
			if err := serviceurl.Validate(name, v); err != nil {
				return services{}, fmt.Errorf("%s: %w", name, err)
			}
			urls[name] = v
		}
	}
	return services{urls: urls, password: p.Password}, nil
}

// Options implements provider.Options for the multi-provider router.
type Options struct {
	logger              *slog.Logger
	masterLogin         provider.MasterLogin
	DefaultDomain       string
	Template            string
	Autodiscover        bool
	AutodiscoverDomains []string
	TemplateDomains     []string
	Autodiscoverer      Autodiscoverer
	// Resolver overrides dynamic host validation and DNS autodiscovery. Nil uses
	// the system resolver; tests can supply a resolver that never leaves the host.
	Resolver *net.Resolver
	Default  provider.Options
	Domains  map[string]provider.Options
	Routes   []routeEntry

	// Endpoints named alongside each backend. Any of them is optional: a
	// backend that omits one defers to the matching global configuration.
	DomainServices  map[string]services
	DefaultServices services
}

// SetLogger forwards the configured server logger to every routed backend.
func (o *Options) SetLogger(logger *slog.Logger) {
	if o != nil {
		o.logger = logger
	}
}

// SetMasterLogin routes a master user's login by its mailbox, and forwards
// the settings to every routed backend, which may route by them too.
func (o *Options) SetMasterLogin(m provider.MasterLogin) {
	if o != nil {
		o.masterLogin = m
	}
}

func (o *Options) Type() string {
	return "multi"
}

func (c *Config) ToOptions() (provider.Options, error) {
	if c == nil {
		return nil, fmt.Errorf("multi: configuration is nil")
	}

	domains := make(map[string]provider.Options)
	domainServices := make(map[string]services)
	if len(c.Domains) > 0 {
		if c.meta == nil {
			return nil, fmt.Errorf("multi: configuration metadata is missing (must load via provider.LoadConfig)")
		}
		for domain, prim := range c.Domains {
			domainClean := strings.ToLower(strings.TrimSpace(domain))
			if domainClean == "" {
				return nil, fmt.Errorf("multi: domain key cannot be empty")
			}

			var probe struct {
				Type string `toml:"type"`
				serviceProbe
			}
			if err := decodeBackend(c.meta, prim, &probe); err != nil {
				return nil, fmt.Errorf("multi: invalid domains entry %q: %w", domain, err)
			}
			subType := strings.ToLower(strings.TrimSpace(probe.Type))
			if subType == "" {
				subType = "imap"
			}
			svc, err := probe.toServices()
			if err != nil {
				return nil, fmt.Errorf("multi: invalid service for domain %q: %w", domain, err)
			}
			domainServices[domainClean] = svc

			subCfg, err := provider.LoadConfig(subType, c.meta, &prim)
			if err != nil {
				return nil, fmt.Errorf("multi: failed to load provider config for domain %q: %w", domain, err)
			}

			subOpt, err := subCfg.ToOptions()
			if err != nil {
				return nil, fmt.Errorf("multi: failed to initialize provider options for domain %q: %w", domain, err)
			}
			domains[domainClean] = subOpt
		}
	}

	var routes []routeEntry
	if len(c.Routes) > 0 {
		if c.meta == nil {
			return nil, fmt.Errorf("multi: configuration metadata is missing (must load via provider.LoadConfig)")
		}
		for i, prim := range c.Routes {
			var probe struct {
				Domains []string `toml:"domains"`
				Type    string   `toml:"type"`
				serviceProbe
			}
			if err := decodeBackend(c.meta, prim, &probe); err != nil {
				return nil, fmt.Errorf("multi: invalid route at index %d: %w", i, err)
			}
			if len(probe.Domains) == 0 {
				return nil, fmt.Errorf("multi: route at index %d has no domains", i)
			}

			subType := strings.ToLower(strings.TrimSpace(probe.Type))
			if subType == "" {
				subType = "imap"
			}

			subCfg, err := provider.LoadConfig(subType, c.meta, &prim)
			if err != nil {
				return nil, fmt.Errorf("multi: route [%d] failed to load provider: %w", i, err)
			}

			subOpt, err := subCfg.ToOptions()
			if err != nil {
				return nil, fmt.Errorf("multi: route [%d] failed to initialize provider options: %w", i, err)
			}

			var cleanedDomains []string
			for _, d := range probe.Domains {
				d = strings.ToLower(strings.TrimSpace(d))
				if d != "" {
					cleanedDomains = append(cleanedDomains, d)
				}
			}

			svc, err := probe.toServices()
			if err != nil {
				return nil, fmt.Errorf("multi: invalid service for route [%d]: %w", i, err)
			}
			routes = append(routes, routeEntry{
				domains:  cleanedDomains,
				options:  subOpt,
				services: svc,
			})
		}
	}

	var defaultOpt provider.Options
	var defaultServices services
	if c.Default != nil {
		if c.meta == nil {
			return nil, fmt.Errorf("multi: configuration metadata is missing (must load via provider.LoadConfig)")
		}
		var probe struct {
			Type string `toml:"type"`
			serviceProbe
		}
		if err := decodeBackend(c.meta, *c.Default, &probe); err != nil {
			return nil, fmt.Errorf("multi: invalid default provider entry: %w", err)
		}
		subType := strings.ToLower(strings.TrimSpace(probe.Type))
		if subType == "" {
			subType = "imap"
		}
		var err error
		defaultServices, err = probe.toServices()
		if err != nil {
			return nil, fmt.Errorf("multi: invalid service for default provider: %w", err)
		}

		subCfg, err := provider.LoadConfig(subType, c.meta, c.Default)
		if err != nil {
			return nil, fmt.Errorf("multi: failed to load default provider config: %w", err)
		}

		var errOpt error
		defaultOpt, errOpt = subCfg.ToOptions()
		if errOpt != nil {
			return nil, fmt.Errorf("multi: failed to initialize default provider options: %w", errOpt)
		}
	}

	autodiscDomains := cleanDomainList(c.AutodiscoverDomains)
	templateDomains := cleanDomainList(c.TemplateDomains)
	if c.Autodiscover && len(autodiscDomains) == 0 {
		return nil, fmt.Errorf("multi: autodiscover requires non-empty autodiscover_domains")
	}
	if c.Template != "" {
		if strings.Contains(c.Template, "%n") {
			return nil, fmt.Errorf("multi: template does not support %%n (full login); use %%u and %%d")
		}
		if len(templateDomains) == 0 {
			return nil, fmt.Errorf("multi: template requires non-empty template_domains")
		}
		sample := strings.NewReplacer("%d", "example.test", "%u", "sample").Replace(c.Template)
		if _, err := (&imap.Config{Server: sample}).ToOptions(); err != nil {
			return nil, fmt.Errorf("multi: invalid template: %w", err)
		}
	}

	if len(domains) == 0 && len(routes) == 0 && defaultOpt == nil && c.Template == "" && !c.Autodiscover {
		return nil, fmt.Errorf("multi: no domains, routes, template, autodiscover, or default provider configured")
	}

	return &Options{
		DefaultDomain:       strings.ToLower(strings.TrimSpace(c.DefaultDomain)),
		Template:            c.Template,
		Autodiscover:        c.Autodiscover,
		AutodiscoverDomains: autodiscDomains,
		TemplateDomains:     templateDomains,
		Default:             defaultOpt,
		Domains:             domains,
		Routes:              routes,
		DomainServices:      domainServices,
		DefaultServices:     defaultServices,
	}, nil
}

func (o *Options) CreateFactory(timeout time.Duration, debug bool) provider.AuthenticatedProviderFactory {
	if o == nil {
		return func(username, password string) (provider.MailProvider, error) {
			return nil, fmt.Errorf("multi provider has no configuration")
		}
	}

	createFactory := func(options provider.Options) provider.AuthenticatedProviderFactory {
		if o.logger != nil {
			if aware, ok := options.(provider.LoggerAware); ok {
				aware.SetLogger(o.logger)
			}
		}
		if aware, ok := options.(provider.MasterLoginAware); ok {
			aware.SetMasterLogin(o.masterLogin)
		}
		return options.CreateFactory(timeout, debug)
	}

	domainFactories := make(map[string]provider.AuthenticatedProviderFactory)
	for d, opt := range o.Domains {
		if opt != nil {
			domainFactories[d] = createFactory(opt)
		}
	}

	type routeFactory struct {
		domains []string
		factory provider.AuthenticatedProviderFactory
	}
	var routeFactories []routeFactory
	for _, r := range o.Routes {
		if r.options != nil {
			routeFactories = append(routeFactories, routeFactory{
				domains: r.domains,
				factory: createFactory(r.options),
			})
		}
	}

	var defaultFactory provider.AuthenticatedProviderFactory
	if o.Default != nil {
		defaultFactory = createFactory(o.Default)
	}

	// Bound the SRV and restricted-host lookups. The subsequent dial uses
	// the provider timeout (timeout_sec), as do statically configured backends.
	netTimeout := 5 * time.Second
	if timeout > 0 && timeout < netTimeout {
		netTimeout = timeout
	}

	restrictedIPGuard := func(ip net.IP) error {
		if isRestrictedIP(ip) {
			return fmt.Errorf("target address %s is restricted: %w", ip, netguard.ErrBlockedAddress)
		}
		return nil
	}

	type dynEntry struct {
		factory provider.AuthenticatedProviderFactory
		created time.Time
	}
	const maxDynamicFactories = 1024
	var dynMu sync.Mutex
	dynFactories := make(map[string]dynEntry)
	getDynamicFactory := func(ctx context.Context, serverURL string) (provider.AuthenticatedProviderFactory, error) {
		dynMu.Lock()
		entry, ok := dynFactories[serverURL]
		dynMu.Unlock()
		if ok {
			return entry.factory, nil
		}

		// Everything below resolves DNS, so it runs outside dynMu: holding the
		// lock across a lookup serialises every dynamic login behind the
		// slowest nameserver.
		u, err := url.Parse(serverURL)
		if err != nil {
			return nil, fmt.Errorf("failed to parse dynamic server URL: %w", err)
		}
		host := u.Hostname()
		if err := checkRestrictedHost(ctx, o.Resolver, host); err != nil {
			if errors.Is(err, netguard.ErrBlockedAddress) {
				return nil, fmt.Errorf("access to restricted server address %q is forbidden: %w", host, err)
			}
			return nil, fmt.Errorf("cannot resolve server address %q: %w", host, err)
		}

		// checkRestrictedHost validates the name we resolved just now; the dial
		// resolves again, so the guard re-checks the address actually reached.
		cfg := &imap.Config{Server: serverURL, TargetGuard: restrictedIPGuard}
		imapOpts, err := cfg.ToOptions()
		if err != nil {
			return nil, err
		}
		f := createFactory(imapOpts)

		dynMu.Lock()
		defer dynMu.Unlock()
		// Another login may have built the same one while we were resolving.
		if entry, ok := dynFactories[serverURL]; ok {
			return entry.factory, nil
		}
		if len(dynFactories) >= maxDynamicFactories {
			var oldestKey string
			var oldestTime time.Time
			first := true
			for k, v := range dynFactories {
				if first || v.created.Before(oldestTime) {
					oldestKey = k
					oldestTime = v.created
					first = false
				}
			}
			if !first {
				delete(dynFactories, oldestKey)
			}
		}
		dynFactories[serverURL] = dynEntry{factory: f, created: time.Now()}
		return f, nil
	}

	autodiscoverer := o.Autodiscoverer
	if autodiscoverer == nil && o.Autodiscover {
		discovery := NewDNSAutodiscoverer(15 * time.Minute)
		if o.Resolver != nil {
			discovery.Resolver = o.Resolver
		}
		autodiscoverer = discovery
	}

	return func(username, password string) (provider.MailProvider, error) {
		user, domain, err := o.splitUsername(username)
		if err != nil {
			return nil, provider.AuthError{Cause: err}
		}

		// 1. Explicit domain map
		if domain != "" {
			if f, ok := domainFactories[domain]; ok {
				return f(username, password)
			}
		}

		// 2. Grouped routes
		if domain != "" {
			for _, rf := range routeFactories {
				for _, d := range rf.domains {
					if d == domain {
						return rf.factory(username, password)
					}
				}
			}
		}

		// 3. URL template (%d -> domain, %u -> user)
		// The template reaches servers named by the login, so it applies only
		// to domains the administrator allowlisted. A domain outside the list
		// is not a failure: the rule simply does not match, and routing
		// continues to autodiscover and the default provider.
		if domain != "" && o.Template != "" && domainAllowed(o.TemplateDomains, domain) {
			if !isValidDomain(domain) {
				return nil, provider.AuthError{Cause: fmt.Errorf("invalid domain %q for template routing", domain)}
			}
			if strings.Contains(o.Template, "%u") {
				if !isValidLocalPart(user) {
					return nil, provider.AuthError{Cause: fmt.Errorf("invalid username local-part %q for template routing", user)}
				}
			}
			replacer := strings.NewReplacer("%d", domain, "%u", user)
			serverURL := replacer.Replace(o.Template)

			ctx, cancel := context.WithTimeout(context.Background(), netTimeout)
			f, err := getDynamicFactory(ctx, serverURL)
			cancel()
			if err != nil {
				return nil, err
			}
			return f(username, password)
		}

		// 4. RFC 6186 DNS autodiscover
		// Autodiscover requires an explicit allowlist to prevent SSRF.
		// A domain outside the list is not an error: the rule does not match,
		// and routing continues to the default provider.
		if domain != "" && autodiscoverer != nil && domainAllowed(o.AutodiscoverDomains, domain) {
			if !isValidDomain(domain) {
				return nil, provider.AuthError{Cause: fmt.Errorf("invalid domain %q for autodiscovery", domain)}
			}

			ctx, cancel := context.WithTimeout(context.Background(), netTimeout)
			discovered, err := autodiscoverer.Discover(ctx, domain)
			if err != nil {
				cancel()
				return nil, fmt.Errorf("autodiscovery failed for domain %q: %w", domain, err)
			}
			f, dynErr := getDynamicFactory(ctx, discovered.ServerURL())
			cancel()
			if dynErr != nil {
				return nil, fmt.Errorf("failed to initialize autodiscovered server: %w", dynErr)
			}
			return f(username, password)
		}

		// 5. Default provider fallback
		// Only reached when NO explicit map, grouped route, template, or autodiscover rule matched.
		if defaultFactory != nil {
			return defaultFactory(username, password)
		}

		if domain == "" {
			return nil, provider.AuthError{Cause: fmt.Errorf("no mail provider configured for username %q (missing domain and no default provider)", username)}
		}
		return nil, provider.AuthError{Cause: fmt.Errorf("no mail provider configured for domain %q", domain)}
	}
}

func isValidDomain(domain string) bool {
	if len(domain) == 0 || len(domain) > 253 {
		return false
	}
	labels := strings.Split(domain, ".")
	for _, label := range labels {
		if len(label) == 0 || len(label) > 63 {
			return false
		}
		first, last := label[0], label[len(label)-1]
		if !isAlphanumeric(first) || !isAlphanumeric(last) {
			return false
		}
		for i := 1; i < len(label)-1; i++ {
			c := label[i]
			if !isAlphanumeric(c) && c != '-' {
				return false
			}
		}
	}
	return true
}

func isAlphanumeric(c byte) bool {
	return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')
}

func isValidLocalPart(local string) bool {
	if len(local) == 0 || len(local) > 128 {
		return false
	}
	// Reject only what can change how the resulting URL is parsed, plus control
	// characters and whitespace. RFC 5321 atext is wider than [A-Za-z0-9._+-],
	// so an allowlist that narrow turns a legitimate mailbox such as "o'brien"
	// into a login failure. A few atext characters ("/" and "?") still have to
	// go: they would re-point the URL even though the address is valid.
	for i := 0; i < len(local); i++ {
		c := local[i]
		if c <= ' ' || c >= 0x7f {
			return false
		}
		switch c {
		case ':', '/', '?', '#', '@', '[', ']', '\\', '%':
			return false
		}
	}
	return true
}

func configure(meta *toml.MetaData, raw *toml.Primitive) (provider.Config, error) {
	var cfg Config
	if err := meta.PrimitiveDecode(*raw, &cfg); err != nil {
		return nil, fmt.Errorf("error decoding configuration for [provider.multi]: %w", err)
	}
	cfg.meta = meta
	return &cfg, nil
}

func init() {
	provider.Register("multi", configure)
}

func cleanDomainList(in []string) []string {
	var out []string
	for _, d := range in {
		d = strings.ToLower(strings.TrimSpace(d))
		if d != "" {
			out = append(out, d)
		}
	}
	return out
}

// domainAllowed reports whether domain is covered by an allowlist. An empty
// list allows nothing: the dynamic routes reach servers the administrator did
// not name, so they stay off until a list opts in.
func domainAllowed(allowlist []string, domain string) bool {
	for _, d := range allowlist {
		if d == "*" || d == domain {
			return true
		}
	}
	return false
}

// splitUsername separates a login into its local part and domain, applying
// DefaultDomain when the login carries none. Routing and submission share it
// so the two cannot disagree about which domain a user belongs to. A master
// user's login is the mailbox's: it is routed to the mailbox's server.
func (o *Options) splitUsername(username string) (user, domain string, err error) {
	username, _, _ = o.masterLogin.Split(username)
	user = username
	switch strings.Count(username, "@") {
	case 0:
	case 1:
		parts := strings.SplitN(username, "@", 2)
		user, domain = parts[0], parts[1]
	default:
		if !strings.HasPrefix(username, "\"") {
			return "", "", fmt.Errorf("malformed username %q: multiple unquoted '@' symbols", username)
		}
		idx := strings.LastIndex(username, "@")
		user, domain = username[:idx], username[idx+1:]
	}

	domain = strings.ToLower(strings.TrimSpace(domain))
	if domain == "" && o.DefaultDomain != "" {
		domain = strings.ToLower(strings.TrimSpace(o.DefaultDomain))
	}
	return user, domain, nil
}

// AddressOf implements provider.AddressResolver. A bare login is completed
// with DefaultDomain, as splitUsername completes it to choose the backend, so
// a user signing in as "jdoe" sends from jdoe@ that domain rather than from a
// name that is no address. With no DefaultDomain there is nothing to add.
func (o *Options) AddressOf(username string) string {
	if o == nil || strings.Contains(username, "@") {
		return ""
	}
	user, domain, err := o.splitUsername(username)
	if err != nil || user == "" || domain == "" {
		return ""
	}
	return user + "@" + domain
}

// resolveServices finds the backend a login belongs to and returns what it
// names. found is false when no explicit rule matched, in which case the
// default backend answers.
func (o *Options) resolveServices(username string) (services, bool) {
	_, domain, err := o.splitUsername(username)
	if err != nil || domain == "" {
		return o.DefaultServices, false
	}

	if svc, ok := o.DomainServices[domain]; ok {
		return svc, true
	}
	if _, mapped := o.Domains[domain]; mapped {
		// Mapped by an entry that names nothing: it has no opinion, and must
		// not inherit one from an unrelated backend.
		return services{}, true
	}
	for _, r := range o.Routes {
		for _, d := range r.domains {
			if d == domain {
				return r.services, true
			}
		}
	}
	return o.DefaultServices, false
}

// ServiceURL implements provider.ServiceRouter. Every backend a login touches
// follows the domain that chose its mail store, so a user does not read from
// one host and send, sync or change a password somewhere unrelated.
//
// An empty result defers to the global configuration for that service.
func (o *Options) ServiceURL(service, username string) string {
	if o == nil {
		return ""
	}
	svc, _ := o.resolveServices(username)
	return svc.urls[service]
}

// ServiceOptions implements provider.ServiceRouter for services configured by
// a block rather than an address.
func (o *Options) ServiceOptions(service, username string) map[string]interface{} {
	if o == nil || service != provider.ServicePassword {
		return nil
	}
	svc, _ := o.resolveServices(username)
	return svc.password
}

// RoutesService reports whether any configured backend names this service.
func (o *Options) RoutesService(service string) bool {
	if o == nil {
		return false
	}
	names := func(s services) bool {
		if service == provider.ServicePassword {
			endpoint, _ := s.password["endpoint"].(string)
			if strings.TrimSpace(endpoint) != "" {
				return true
			}
			// A declared command is checked by the password plugin when used.
			// HTTP metadata alone does not name a backend that can run.
			_, hasCommand := s.password["command"]
			return hasCommand
		}
		return strings.TrimSpace(s.urls[service]) != ""
	}
	if names(o.DefaultServices) {
		return true
	}
	for _, svc := range o.DomainServices {
		if names(svc) {
			return true
		}
	}
	for _, route := range o.Routes {
		if names(route.services) {
			return true
		}
	}
	return false
}

// EachBackend calls f with the mail store of every configured backend and its
// password options, nil when it has none. The backends that template and
// autodiscover find are not configured one by one; they are always imap.
func (o *Options) EachBackend(f func(store provider.Options, password map[string]interface{})) {
	if o == nil {
		return
	}
	if o.Default != nil {
		f(o.Default, o.DefaultServices.password)
	}
	for domain, store := range o.Domains {
		f(store, o.DomainServices[domain].password)
	}
	for _, route := range o.Routes {
		f(route.options, route.services.password)
	}
}
