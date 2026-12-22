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
	Theme     string `json:"theme"`
	Mode      string `json:"mode"`
	Language  string `json:"language"`
	Signature string `json:"signature"`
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
	"ko", "nl", "pt", "pt-BR", "rs", "ru", "sr", "tr", "zh-Hans", "zh-Hant",
}

var domainAccent = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func (s *Session) DomainDefaults(ctx context.Context, opts DomainOptions) DomainDefaults {
	s.domain.defaultsOnce.Do(func() {
		var d DomainDefaults
		if !opts.fetch(ctx, opts.DefaultsEndpoint, s.Address(), &d) {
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
		s.domain.defaults = d
	})
	return s.domain.defaults
}

func (s *Session) DomainBranding(ctx context.Context, opts DomainOptions) DomainBranding {
	s.domain.brandingOnce.Do(func() {
		var b DomainBranding
		if !opts.fetch(ctx, opts.BrandingEndpoint, s.Address(), &b) {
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

func (o DomainOptions) fetch(ctx context.Context, endpoint, address string, out any) bool {
	at := strings.LastIndexByte(address, '@')
	if endpoint == "" || at <= 0 || at == len(address)-1 {
		return false
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return false
	}
	query := req.URL.Query()
	query.Set("domain", strings.ToLower(address[at+1:]))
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
		return false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return false
	}
	const limit = 16 << 10
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	return err == nil && len(body) <= limit && json.Unmarshal(body, out) == nil
}
