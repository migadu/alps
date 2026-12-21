package alpscarddav

import (
	"context"
	"errors"
	"fmt"
	"github.com/migadu/alps/internal/debuglog"
	"github.com/migadu/alps/internal/serviceurl"
	"github.com/migadu/alps/provider"
	"net/http"
	"net/url"
	"path"
	"strings"
	"sync"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/carddav"
)

// sanityCheckTimeout bounds sanityCheckURL's OPTIONS probe. http.DefaultClient
// has no timeout, so an unresponsive server blocked plugin startup forever.
// A var so tests can shorten it.
var sanityCheckTimeout = 10 * time.Second

// contactsReadTimeout covers discovery, the address-book query and writing the
// listing. The browser's contact-list timeout uses the same five-minute budget.
// A var lets deadline tests exercise expiry without waiting five minutes.
var contactsReadTimeout = 5 * time.Minute

func sanityCheckURL(u *url.URL) error {
	req, err := http.NewRequest(http.MethodOptions, u.String(), nil)
	if err != nil {
		return err
	}

	client := &http.Client{Timeout: sanityCheckTimeout}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	resp.Body.Close()

	// Servers might require authentication, or might not support OPTIONS on the root path
	if resp.StatusCode/100 != 2 && resp.StatusCode != http.StatusUnauthorized && resp.StatusCode != http.StatusNotFound && resp.StatusCode != http.StatusMethodNotAllowed {
		return fmt.Errorf("HTTP request failed: %v %v", resp.StatusCode, resp.Status)
	}
	return nil
}

type plugin struct {
	alps.GoPlugin
	url          *url.URL
	srv          *alps.Server
	urlCache     sync.Map                // raw endpoint -> *url.URL
	homeSetCache map[string]homeSetEntry // resolved connection identity -> home set and discovery time
	cacheMutex   sync.RWMutex
	debug        bool
}

// urlFor resolves the CardDAV endpoint for a session. A provider that routes
// per domain answers here, so contacts come from the same place as the mail;
// otherwise the globally configured server stands.
func (p *plugin) urlFor(username string) *url.URL {
	if username == "" || p.srv == nil {
		return p.url
	}
	raw := p.srv.ServiceURLFor(provider.ServiceCardDAV, username)
	if raw == "" {
		return p.url
	}
	if cached, ok := p.urlCache.Load(raw); ok {
		return cached.(*url.URL)
	}
	u, err := parseCardDAVURL(raw)
	if err != nil {
		cached, loaded := p.urlCache.LoadOrStore(raw, p.url)
		if !loaded {
			p.srv.Logger().Printf("carddav: provider named an unusable server %q for %s: %v (using the configured one)", raw, username, err)
		}
		return cached.(*url.URL)
	}
	p.urlCache.Store(raw, u)
	return u
}

// connectionKey keeps every operation in one HTTP request on the same DAV
// account, even if another request changes its saved connection concurrently.
type connectionKey struct{}

type requestConnection struct {
	url      *url.URL
	client   *http.Client
	cacheKey string
}

func (p *plugin) connection(ctx context.Context, session *alps.Session) (*requestConnection, error) {
	if conn, ok := ctx.Value(connectionKey{}).(*requestConnection); ok {
		return conn, nil
	}
	fallback := ""
	if u := p.urlFor(usernameOf(session)); u != nil {
		fallback = u.String()
	}
	resolved := alps.ResolvedDAVConnection{Server: fallback}
	if session != nil {
		var err error
		resolved, err = session.ResolveDAVConnection(provider.ServiceCardDAV, fallback)
		if err != nil {
			return nil, err
		}
	}
	if resolved.Server == "" {
		return nil, alps.NewHTTPError(http.StatusConflict, "carddav_not_configured")
	}
	u, err := parseCardDAVURL(resolved.Server)
	if err != nil {
		return nil, err
	}
	hc, err := alps.DAVHTTPClient(resolved)
	if err != nil {
		return nil, err
	}
	hc.Transport = &authRoundTripper{server: hc.Transport, debug: p.debug, debugWriter: debuglog.NewHTTPWriter(p.srv.Logger().Slog(), "carddav")}
	return &requestConnection{url: u, client: hc, cacheKey: resolved.CacheKey}, nil
}

// addRoute keeps each request on its resolved account and returns expected
// configuration states directly, without request-error logging.
func (p *plugin) addRoute(method, path string, handler alps.HandlerFunc) {
	listing := method == http.MethodGet && path == "/contacts"
	p.GoPlugin.AddRoute(method, path, func(ctx *alps.Context) error {
		if listing {
			requestCtx, cancel := context.WithTimeout(ctx.Request.Context(), contactsReadTimeout)
			defer cancel()
			ctx.Request = ctx.Request.WithContext(requestCtx)
			deadline, _ := requestCtx.Deadline()
			// Set this before resolving the connection: its discovery can itself
			// outlast the server's ordinary write deadline. Leave the deadline in
			// place for net/http to flush the response after the handler returns.
			if err := http.NewResponseController(ctx.Response).SetWriteDeadline(deadline); err != nil && !errors.Is(err, http.ErrNotSupported) {
				return fmt.Errorf("failed to set contact listing deadline: %w", err)
			}
		}
		conn, err := p.connection(ctx.Request.Context(), ctx.Session)
		if err == nil {
			if listing {
				// This client belongs to this request. Keep the same deadline for
				// personal DAV servers without changing other reads or writes.
				conn.client.Timeout = contactsReadTimeout
			}
			ctx.Request = ctx.Request.WithContext(context.WithValue(ctx.Request.Context(), connectionKey{}, conn))
			err = handler(ctx)
		}
		var state *alps.HTTPError
		if errors.As(err, &state) && state.Code == http.StatusConflict && (state.Message == "carddav_not_configured" || state.Message == "no_address_book") {
			return ctx.JSON(http.StatusConflict, map[string]interface{}{"error": state.Message})
		}
		return err
	})
}

func (p *plugin) requestConnection(ctx *alps.Context) *requestConnection {
	return ctx.Request.Context().Value(connectionKey{}).(*requestConnection)
}

// httpClient shares the request's resolved credentials with go-webdav's client.
func (p *plugin) httpClient(ctx *alps.Context) *http.Client {
	return p.requestConnection(ctx).client
}

// clientWithAddressBooks returns every address book in the account's home
// set, in the server's order, and never an empty list. New contacts go to the
// first; the rest are read, and their contacts changed where they are.
func (p *plugin) clientWithAddressBooks(ctx context.Context, session *alps.Session) (*carddav.Client, []carddav.AddressBook, error) {
	conn, err := p.connection(ctx, session)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to create CardDAV client: %w", err)
	}
	c, err := newClient(conn.url, conn.client)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to create CardDAV client: %w", err)
	}

	p.cacheMutex.RLock()
	cached, ok := p.homeSetCache[conn.cacheKey]
	p.cacheMutex.RUnlock()
	homeSet := cached.path

	if !ok || homeSetClock().Sub(cached.fetched) >= homeSetTTL {
		principal, err := c.FindCurrentUserPrincipal(ctx)
		if err != nil {
			return nil, nil, fmt.Errorf("failed to query CardDAV principal: %v", err)
		}

		homeSet, err = c.FindAddressBookHomeSet(ctx, principal)
		if err != nil {
			return nil, nil, fmt.Errorf("failed to query CardDAV address book home set: %v", err)
		}

		p.cacheMutex.Lock()
		if len(p.homeSetCache) > 1000 {
			// Clear cache to prevent unbounded growth
			p.homeSetCache = make(map[string]homeSetEntry)
		}
		p.homeSetCache[conn.cacheKey] = homeSetEntry{path: homeSet, fetched: homeSetClock()}
		p.cacheMutex.Unlock()
	}

	addressBooks, err := c.FindAddressBooks(ctx, homeSet)
	if err != nil {
		p.forgetHomeSet(conn.cacheKey, homeSet)
		return nil, nil, fmt.Errorf("failed to query CardDAV address books: %v", err)
	}
	if len(addressBooks) == 0 {
		return nil, nil, errNoAddressBook
	}
	return c, addressBooks, nil
}

// queryAddressBooks runs one query in each address book and returns the
// objects of all that answered, book by book, with the names of the books
// that did not. One book that cannot be read, a shared one whose owner's
// storage is away, does not hide the contacts of the others; the caller says
// which are missing, so that their contacts do not read as gone. With no book
// readable, or the request itself over, there is nothing to show and the
// failure is returned.
func (p *plugin) queryAddressBooks(ctx context.Context, c *carddav.Client, books []carddav.AddressBook, query *carddav.AddressBookQuery) (objects []carddav.AddressObject, unreadable []string, err error) {
	var first error
	for _, book := range books {
		aos, err := c.QueryAddressBook(ctx, book.Path, query)
		if err != nil {
			if ctx.Err() != nil {
				return nil, nil, err
			}
			if first == nil {
				first = err
			}
			if p.srv != nil {
				p.srv.Logger().Printf("carddav: address book %q could not be read: %v", book.Path, err)
			}
			unreadable = append(unreadable, addressBookName(book))
			continue
		}
		objects = append(objects, aos...)
	}
	if len(unreadable) == len(books) {
		return nil, nil, first
	}
	return objects, unreadable, nil
}

// addressBookName is what a user would know an address book by: the name the
// server gives it, or the last part of its path when it gives none.
func addressBookName(book carddav.AddressBook) string {
	if name := strings.TrimSpace(book.Name); name != "" {
		return name
	}
	return path.Base(book.Path)
}

// forgetHomeSet drops a connection's cached home set after listing from it failed,
// so the next request looks it up again. The server may have moved it, when
// the account was provisioned again or another server took over the URL;
// kept, it would fail every request until the cache expires. It is dropped only if
// it is still the one that failed: another request may have looked up the new
// one meanwhile.
func (p *plugin) forgetHomeSet(cacheKey, homeSet string) {
	p.cacheMutex.Lock()
	if cached, ok := p.homeSetCache[cacheKey]; ok && cached.path == homeSet {
		delete(p.homeSetCache, cacheKey)
	}
	p.cacheMutex.Unlock()
}

// parseCardDAVURL normalises a configured CardDAV endpoint into an http(s) URL.
func parseCardDAVURL(raw string) (*url.URL, error) { return serviceurl.ParseCardDAV(raw) }

func newPlugin(srv *alps.Server) (alps.Plugin, error) {
	if !srv.PluginEnabled("carddav") {
		return nil, nil
	}
	cfg := srv.Options.Plugins["carddav"]
	if cfg.Server == "" && !cfg.Enabled && !srv.HasServiceRouting(provider.ServiceCardDAV) {
		// No server configured and service not routed/enabled, disable plugin
		return nil, nil
	}
	var u *url.URL
	if cfg.Server != "" {
		var err error
		u, err = parseCardDAVURL(cfg.Server)
		if err != nil {
			return nil, err
		}

		if err := sanityCheckURL(u); err != nil {
			srv.Logger().Printf("carddav: failed to connect to CardDAV server %q: %v (continuing anyway)", u, err)
		}

		srv.Logger().Printf("Configured CardDAV server: %v", u)
	}

	p := &plugin{
		GoPlugin:     alps.GoPlugin{Name: "carddav"},
		url:          u,
		srv:          srv,
		homeSetCache: make(map[string]homeSetEntry),
		debug:        srv.Options.Debug,
	}

	registerRoutes(p)

	return &davPlugin{Plugin: p.Plugin(), plugin: p}, nil
}

// davPlugin exposes the same normalized administrator endpoint the request
// handlers use, so settings do not mistake failed discovery for a connection.
type davPlugin struct {
	alps.Plugin
	plugin *plugin
}

func (p *davPlugin) DAVDefaultServer(username string) string {
	if u := p.plugin.urlFor(username); u != nil {
		return u.String()
	}
	return ""
}

func init() {
	alps.RegisterPluginLoader(func(s *alps.Server) ([]alps.Plugin, error) {
		p, err := newPlugin(s)
		if err != nil {
			return nil, err
		}
		if p == nil {
			return nil, nil
		}
		return []alps.Plugin{p}, err
	})
}

// usernameOf reads a session's login, tolerating the nil session that a
// caller outside a request may hand over.
func usernameOf(session *alps.Session) string {
	if session == nil {
		return ""
	}
	return session.Username()
}
