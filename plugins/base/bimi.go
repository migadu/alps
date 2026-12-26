package alpsbase

import (
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/migadu/alps"
	"golang.org/x/net/idna"
)

// A BIMI logo is a static SVG document. Validate all of it and keep its
// original bytes, so namespace declarations and references stay intact.
// Always serve the result as a separate, sandboxed image.
func sanitizeSVG(raw []byte) []byte {
	if len(raw) > maxBIMISize {
		return nil
	}
	d := xml.NewDecoder(bytes.NewReader(bytes.TrimPrefix(raw, []byte("\xef\xbb\xbf"))))
	depth := 0
	inStyle := 0
	seenRoot := false
	for {
		start := d.InputOffset()
		token, err := d.Token()
		if err == io.EOF && seenRoot && depth == 0 {
			return raw
		}
		if err != nil {
			return nil
		}
		switch t := token.(type) {
		case xml.StartElement:
			if depth == 0 {
				if seenRoot || t.Name.Local != "svg" {
					return nil
				}
				seenRoot = true
			}
			depth++
			if depth > 128 || (t.Name.Space != "" && t.Name.Space != "http://www.w3.org/2000/svg") {
				return nil
			}
			local := strings.ToLower(t.Name.Local)
			switch local {
			case "script", "foreignobject", "animate", "animatemotion", "animatetransform", "animatecolor", "set", "discard",
				"handler", "listener", "iframe", "embed", "object", "audio", "video", "animation", "prefetch":
				return nil
			case "style":
				inStyle++
			}
			attrs := make(map[xml.Name]bool, len(t.Attr))
			for _, attr := range t.Attr {
				name := strings.ToLower(attr.Name.Local)
				if attrs[attr.Name] || strings.HasPrefix(name, "on") || name == "base" {
					return nil
				}
				attrs[attr.Name] = true
				if (name == "href" || name == "src") && !strings.HasPrefix(attr.Value, "#") {
					return nil
				}
				if name == "style" {
					if !isSafeSVGStyle(attr.Value) {
						return nil
					}
				} else if !hasOnlyLocalFuncIRI(attr.Value) {
					return nil
				}
			}
		case xml.EndElement:
			if strings.ToLower(t.Name.Local) == "style" && inStyle > 0 {
				inStyle--
			}
			depth--
		case xml.CharData:
			if depth == 0 && len(bytes.TrimSpace(t)) != 0 {
				return nil
			}
			if inStyle > 0 && !isSafeSVGStyle(string(t)) {
				return nil
			}
		case xml.Directive:
			return nil
		case xml.ProcInst:
			if start != 0 || t.Target != "xml" {
				return nil
			}
		}
	}
}

func isSafeSVGStyle(css string) bool {
	if strings.ContainsRune(css, '\\') {
		return false
	}
	var stripped strings.Builder
	for i := 0; i < len(css); {
		if i+1 < len(css) && css[i] == '/' && css[i+1] == '*' {
			end := strings.Index(css[i+2:], "*/")
			if end < 0 {
				return false
			}
			i += end + 4
			continue
		}
		stripped.WriteByte(css[i])
		i++
	}
	clean := stripped.String()
	lower := strings.ToLower(clean)
	for _, banned := range []string{"@import", "expression(", "behavior:", "-moz-binding"} {
		if strings.Contains(lower, banned) {
			return false
		}
	}
	return hasOnlyLocalFuncIRI(clean)
}

func isCSSSpace(c byte) bool {
	return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\f'
}

func isCSSIdentChar(c byte) bool {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '-'
}

func hasOnlyLocalFuncIRI(s string) bool {
	lower := strings.ToLower(s)
	for pos := 0; pos < len(lower); {
		idx := strings.Index(lower[pos:], "url(")
		if idx < 0 {
			return true
		}
		at := pos + idx
		if at > 0 && isCSSIdentChar(lower[at-1]) {
			pos = at + 4
			continue
		}
		i := at + 4
		for i < len(s) && isCSSSpace(s[i]) {
			i++
		}
		var quote byte
		if i < len(s) && (s[i] == '\'' || s[i] == '"') {
			quote = s[i]
			i++
			for i < len(s) && isCSSSpace(s[i]) {
				i++
			}
		}
		if i >= len(s) || s[i] != '#' {
			return false
		}
		i++
		idStart := i
		for i < len(s) && s[i] != ')' && s[i] != '\'' && s[i] != '"' && !isCSSSpace(s[i]) {
			i++
		}
		if i == idStart {
			return false
		}
		for i < len(s) && isCSSSpace(s[i]) {
			i++
		}
		if quote != 0 {
			if i >= len(s) || s[i] != quote {
				return false
			}
			i++
			for i < len(s) && isCSSSpace(s[i]) {
				i++
			}
		}
		if i >= len(s) || s[i] != ')' {
			return false
		}
		pos = i + 1
	}
	return true
}

func serveBIMILogo(ctx *alps.Context, data []byte) error {
	ctx.Response.Header().Set("Content-Disposition", `inline; filename="avatar.svg"`)
	ctx.Response.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	ctx.Response.Header().Set("X-Content-Type-Options", "nosniff")
	return ctx.Stream(http.StatusOK, "image/svg+xml", bytes.NewReader(data))
}

func bimiNotFound(ctx *alps.Context, msg string) error {
	if ctx.Server.Options.Debug {
		ctx.Logger().Debugf("Request error: code=404, message=%s", msg)
	}
	return ctx.JSON(http.StatusNotFound, map[string]interface{}{
		"error":  msg,
		"code":   404,
		"status": http.StatusText(404),
	})
}

// bimiUnavailable answers a lookup or fetch that got no answer: the same 404 the
// avatar already falls back from, but not cacheable, so the browser asks again
// instead of keeping a day of "no logo" from one timeout.
func bimiUnavailable(ctx *alps.Context, msg string) error {
	ctx.Response.Header().Set("Cache-Control", "no-store")
	return bimiNotFound(ctx, msg)
}

// lookupTXT and fetchBIMILogo are the network, as variables so a test can
// stand in for DNS and the logo host.
var (
	lookupTXT = net.LookupTXT

	// The l= URL comes from the queried domain's DNS record, i.e. attacker
	// influenced: fetch through the egress-safe client so it cannot be pointed
	// at internal/metadata addresses (SSRF).
	fetchBIMILogo = func(url string) (*http.Response, error) {
		return newSafeHTTPClient(5 * time.Second).Get(url)
	}
)

// txtRecords looks up name's TXT records. No such name is an answer, and comes
// back as no records; any other failure is not, and comes back as an error.
func txtRecords(name string) ([]string, error) {
	txts, err := lookupTXT(name)
	var dnsErr *net.DNSError
	if err != nil && errors.As(err, &dnsErr) && dnsErr.IsNotFound {
		return nil, nil
	}
	return txts, err
}

// dmarcPolicy returns the p= tag of the first DMARC record among txts,
// lower-cased, or "" when there is none.
func dmarcPolicy(txts []string) string {
	for _, txt := range txts {
		record := strings.TrimSpace(txt)
		if !strings.HasPrefix(record, "v=DMARC1;") && !strings.HasPrefix(record, "v=DMARC1 ") {
			continue
		}
		for _, tag := range strings.Split(record, ";") {
			name, value, ok := strings.Cut(tag, "=")
			if ok && strings.TrimSpace(name) == "p" {
				return strings.ToLower(strings.TrimSpace(value))
			}
		}
	}
	return ""
}

// bimiRetryAfter is how long a lookup or fetch that got no answer is left
// before the next request tries again. Short, because the failure says nothing
// about the domain; not zero, so a resolver outage is not a lookup per avatar.
const bimiRetryAfter = 5 * time.Minute

var bimiLabel = regexp.MustCompile(`^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`)

func handleBIMIAvatar(ctx *alps.Context) error {
	ctx.Response.Header().Set("Cache-Control", "public, max-age=86400")

	domain := ctx.QueryParam("domain")
	if domain == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "domain is required")
	}

	selector := ctx.QueryParam("selector")
	if selector == "" {
		selector = "default"
	}

	domain, err := idna.Lookup.ToASCII(domain)
	domain = strings.TrimSuffix(domain, ".")
	selector = strings.ToLower(selector)
	if err != nil || !strings.Contains(domain, ".") || net.ParseIP(domain) != nil ||
		!bimiLabel.MatchString(selector) || len(selector)+len("._bimi.")+len(domain) > 253 {
		return alps.NewHTTPError(http.StatusBadRequest, "invalid BIMI domain or selector")
	}
	for label := range strings.SplitSeq(domain, ".") {
		if !bimiLabel.MatchString(label) {
			return alps.NewHTTPError(http.StatusBadRequest, "invalid BIMI domain")
		}
	}

	root, err := openBIMICache(bimiLookup)
	if err == nil {
		defer root.Close()
	}
	cache := newBIMICache(root, selector, domain)
	switch answer, data := cache.read(); answer {
	case bimiNoLogo:
		return bimiNotFound(ctx, "BIMI avatar not found (negative cache)")
	case bimiLogoFound:
		if logo := sanitizeSVG(data); logo != nil {
			return serveBIMILogo(ctx, logo)
		}
	case bimiRetry:
		return bimiUnavailable(ctx, "BIMI avatar unavailable (retry later)")
	}

	// Only an answer goes in the negative cache, which cleanup keeps for a
	// week: no enforcing DMARC policy, no such name, no record, a record
	// without an https logo, a refused address, a 4xx from the logo host. A timeout, a resolver or network
	// failure, or a 5xx is not an answer, and was cached as one, so a single
	// blip hid a sender's logo for up to seven days.
	notFound := func() error {
		cache.write(bimiNoLogo, nil)
		return bimiNotFound(ctx, "BIMI avatar not found")
	}
	retryLater := func(msg string) error {
		cache.write(bimiRetry, nil)
		return bimiUnavailable(ctx, msg)
	}

	// BIMI requires the sender domain to enforce DMARC. Under p=none, mail
	// that fails DMARC in the domain's name is still delivered, and a domain
	// that allows that gets no logo. There is no organizational-domain
	// fallback: mail from news.brand.example gets a logo only if that exact
	// name publishes a policy, which fails toward no logo.
	dmarcTXT, err := txtRecords("_dmarc." + domain)
	if err != nil {
		return retryLater("DMARC lookup failed")
	}
	if policy := dmarcPolicy(dmarcTXT); policy != "quarantine" && policy != "reject" {
		return notFound()
	}

	txts, err := txtRecords(fmt.Sprintf("%s._bimi.%s", selector, domain))
	if err != nil {
		return retryLater("BIMI lookup failed")
	}
	var bimiURL string
	for _, txt := range txts {
		if strings.HasPrefix(txt, "v=BIMI1;") {
			parts := strings.Split(txt, ";")
			for _, p := range parts {
				p = strings.TrimSpace(p)
				if strings.HasPrefix(p, "l=") {
					bimiURL = strings.TrimPrefix(p, "l=")
					break
				}
			}
			break
		}
	}

	if bimiURL == "" || !strings.HasPrefix(bimiURL, "https://") {
		return notFound()
	}

	resp, err := fetchBIMILogo(bimiURL)
	if err != nil {
		if errors.Is(err, errBlockedAddress) {
			return notFound()
		}
		return retryLater("BIMI logo fetch failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		switch {
		case resp.StatusCode >= 500, resp.StatusCode == http.StatusTooManyRequests, resp.StatusCode == http.StatusRequestTimeout:
			return retryLater("BIMI logo host unavailable")
		}
		return notFound()
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBIMISize+1))
	if err != nil {
		return retryLater("BIMI logo fetch failed")
	}
	logo := sanitizeSVG(body)
	if logo == nil {
		return notFound()
	}
	cache.write(bimiLogoFound, logo)
	return serveBIMILogo(ctx, logo)
}
