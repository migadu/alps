package alps

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
	_ "time/tzdata" // Calendar display zones accept named IANA zones without system tzdata.
)

// DomainOptions names two independent services. Neither receives a mailbox address.
type DomainOptions struct {
	DefaultsEndpoint string `toml:"defaults_endpoint"`
	BrandingEndpoint string `toml:"branding_endpoint"`
	Timeout          string `toml:"timeout"`
}

func (o DomainOptions) Validate() error {
	for _, endpoint := range []string{o.DefaultsEndpoint, o.BrandingEndpoint} {
		if endpoint == "" {
			continue
		}
		u, err := url.Parse(endpoint)
		if err != nil || !secureURL(u) {
			return fmt.Errorf("expected an absolute HTTPS endpoint without credentials or fragment")
		}
	}
	if o.Timeout != "" {
		if d, err := time.ParseDuration(o.Timeout); err != nil || d <= 0 {
			return fmt.Errorf("timeout must be a positive duration")
		}
	}
	return nil
}

func secureURL(u *url.URL) bool {
	return u.Scheme == "https" && u.Hostname() != "" && u.User == nil && u.Fragment == ""
}

type DomainDefaults struct {
	Theme                 string `json:"theme"`
	Mode                  string `json:"mode"`
	Language              string `json:"language"`
	Signature             string `json:"signature"`
	AutoLogout            *int   `json:"auto_logout,omitempty"`
	HourFormat            string `json:"hour_format,omitempty"`
	DateFormat            string `json:"date_format,omitempty"`
	WeekStart             *int   `json:"week_start,omitempty"`
	CalendarDisplayZone   string `json:"calendar_display_zone,omitempty"`
	ShowRemoteContent     string `json:"show_remote_content,omitempty"`
	ComposeFormat         string `json:"compose_format,omitempty"`
	PreferredView         string `json:"preferred_view,omitempty"`
	Layout                string `json:"layout,omitempty"`
	Density               string `json:"density,omitempty"`
	EnableThreading       *bool  `json:"enable_threading,omitempty"`
	CalendarEventDuration *int   `json:"calendar_event_duration,omitempty"`
}

type DomainBranding struct {
	Logo        string `json:"logo,omitempty"`
	Favicon     string `json:"favicon,omitempty"`
	Name        string `json:"name,omitempty"`
	SupportURL  string `json:"support_url,omitempty"`
	AccentColor string `json:"accent_color,omitempty"`
}

type domainState struct {
	defaultsOnce sync.Once
	brandingOnce sync.Once
	defaults     DomainDefaults
	branding     DomainBranding
}

// The interface's dictionary names, checked against frontend/src/i18n in
// TestDomainLanguages. A syntactically valid language tag alone is not enough.
var domainLanguages = []string{
	"ar", "da", "de", "en", "es", "fr", "hi", "id", "it", "ja",
	"ko", "nl", "pt", "pt-BR", "rs", "ru", "sr", "sv", "tr", "zh-Hans", "zh-Hant",
}

var domainAccent = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func (s *Session) logger() Logger {
	if s != nil && s.manager != nil {
		return s.manager.logger
	}
	return nil
}

func (s *Session) DomainDefaults(ctx context.Context, opts DomainOptions) DomainDefaults {
	s.domain.defaultsOnce.Do(func() {
		var d DomainDefaults
		if !opts.fetch(ctx, opts.DefaultsEndpoint, s.Address(), "defaults", s.logger(), &d) {
			return
		}
		if !slices.Contains(Themes, d.Theme) && d.Theme != "default" {
			d.Theme = ""
		}
		if d.Language != "auto" && !slices.Contains(domainLanguages, d.Language) {
			d.Language = ""
		}
		switch d.Mode {
		case "system":
			d.Mode = "auto"
		case "light", "dark", "auto":
		default:
			d.Mode = ""
		}
		if d.AutoLogout != nil && (*d.AutoLogout < 0 || *d.AutoLogout > 525600) {
			d.AutoLogout = nil
		}
		switch d.HourFormat {
		case "12", "24", "auto":
		default:
			d.HourFormat = ""
		}
		switch d.DateFormat {
		case "auto", "YYYY-MM-DD", "MM/DD/YYYY", "DD.MM.YYYY":
		default:
			d.DateFormat = ""
		}
		if d.WeekStart != nil && *d.WeekStart != 0 && *d.WeekStart != 1 {
			d.WeekStart = nil
		}
		if d.CalendarDisplayZone != "" {
			if len(d.CalendarDisplayZone) > 64 || d.CalendarDisplayZone == "Local" {
				d.CalendarDisplayZone = ""
			} else if _, err := time.LoadLocation(d.CalendarDisplayZone); err != nil {
				d.CalendarDisplayZone = ""
			}
		}
		switch d.ShowRemoteContent {
		case "ask", "trusted", "always":
		default:
			d.ShowRemoteContent = ""
		}
		switch d.ComposeFormat {
		case "html", "text":
		default:
			d.ComposeFormat = ""
		}
		switch d.PreferredView {
		case "html", "text":
		default:
			d.PreferredView = ""
		}
		switch d.Layout {
		case "vertical", "horizontal", "full":
		default:
			d.Layout = ""
		}
		switch d.Density {
		case "loose", "normal", "compact", "ultra-compact":
		default:
			d.Density = ""
		}
		if d.CalendarEventDuration != nil && (*d.CalendarEventDuration < 1 || *d.CalendarEventDuration > 1440) {
			d.CalendarEventDuration = nil
		}
		s.domain.defaults = d
	})
	return s.domain.defaults
}

func (s *Session) DomainBranding(ctx context.Context, opts DomainOptions) DomainBranding {
	s.domain.brandingOnce.Do(func() {
		var b DomainBranding
		if !opts.fetch(ctx, opts.BrandingEndpoint, s.Address(), "branding", s.logger(), &b) {
			return
		}
		for _, field := range []*string{&b.Logo, &b.Favicon, &b.SupportURL} {
			if u, err := url.Parse(*field); err != nil || !secureURL(u) || strings.ContainsAny(*field, "\\\r\n\t") {
				*field = ""
			}
		}
		if !domainAccent.MatchString(b.AccentColor) {
			b.AccentColor = ""
		}
		s.domain.branding = b
	})
	return s.domain.branding
}

func (o DomainOptions) fetch(ctx context.Context, endpoint, address, kind string, log Logger, out any) bool {
	at := strings.LastIndexByte(address, '@')
	if endpoint == "" || at <= 0 || at == len(address)-1 {
		return false
	}
	domain := strings.ToLower(address[at+1:])
	fetchCtx := context.Background()
	if ctx != nil {
		fetchCtx = context.WithoutCancel(ctx)
	}
	req, err := http.NewRequestWithContext(fetchCtx, http.MethodGet, endpoint, nil)
	if err != nil {
		if log != nil {
			log.Warnf("domain %s lookup for %s: failed to build request: %v", kind, domain, err)
		}
		return false
	}
	query := req.URL.Query()
	query.Set("domain", domain)
	req.URL.RawQuery = query.Encode()
	req.Header.Set("Accept", "application/json")
	timeout, err := time.ParseDuration(o.Timeout)
	if err != nil || timeout <= 0 {
		timeout = 2 * time.Second
	}
	client := http.Client{
		Timeout: timeout,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	resp, err := client.Do(req)
	if err != nil {
		if log != nil {
			log.Warnf("domain %s lookup for %s: request failed: %v", kind, domain, err)
		}
		return false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		if log != nil {
			if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusNoContent {
				log.Debugf("domain %s lookup for %s: status %d", kind, domain, resp.StatusCode)
			} else {
				log.Warnf("domain %s lookup for %s: unexpected status %d", kind, domain, resp.StatusCode)
			}
		}
		return false
	}
	const limit = 16 << 10
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		if log != nil {
			log.Warnf("domain %s lookup for %s: failed to read response: %v", kind, domain, err)
		}
		return false
	}
	if len(body) > limit {
		if log != nil {
			log.Warnf("domain %s lookup for %s: response exceeded %d bytes", kind, domain, limit)
		}
		return false
	}
	if err := json.Unmarshal(body, out); err != nil {
		if log != nil {
			log.Warnf("domain %s lookup for %s: invalid JSON: %v", kind, domain, err)
		}
		return false
	}
	return true
}
