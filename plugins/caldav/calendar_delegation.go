package alpscaldav

import (
	"context"
	"encoding/xml"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav"
	"github.com/migadu/go-webdav/caldav"
)

var (
	proxyReadFor       = xml.Name{Space: "http://calendarserver.org/ns/", Local: "calendar-proxy-read-for"}
	proxyWriteFor      = xml.Name{Space: "http://calendarserver.org/ns/", Local: "calendar-proxy-write-for"}
	proxyCalendarHomes = xml.Name{Space: "urn:ietf:params:xml:ns:caldav", Local: "calendar-home-set"}
)

// clientWithAccessibleCalendars includes delegated calendars for event and
// task views and their object writes. Collection administration uses the
// owned home listing.
func (p *plugin) clientWithAccessibleCalendars(ctx context.Context, session *alps.Session) (*caldav.Client, []caldav.Calendar, map[string]bool, error) {
	client, home, calendars, err := p.clientWithHomeEntry(ctx, session)
	if err != nil {
		return nil, nil, nil, err
	}
	conn, err := p.connection(ctx, session)
	if err != nil {
		return client, calendars, nil, nil
	}
	calendars, delegated := p.appendDelegatedCalendars(ctx, conn, client, home, calendars)
	return client, calendars, delegated, nil
}

func (p *plugin) appendDelegatedCalendars(ctx context.Context, conn *requestConnection, client *caldav.Client,
	home homeSetEntry, calendars []caldav.Calendar) ([]caldav.Calendar, map[string]bool) {
	lookup, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if !p.serverOffersCalendarProxy(lookup, conn, home) {
		return calendars, nil
	}
	dav, err := webdav.NewClient(conn.client, conn.url.String())
	if err != nil {
		return calendars, nil
	}
	return findDelegatedCalendars(lookup, conn.url, dav, client, home.principal, calendars)
}

func (p *plugin) serverOffersCalendarProxy(ctx context.Context, conn *requestConnection, home homeSetEntry) bool {
	if home.proxyKnown {
		return home.proxySupported
	}
	if home.principal == "" {
		return false
	}
	target := *conn.url
	target.Path = resolveDAVPath(conn.url, home.principal)
	target.RawPath = ""
	req, err := http.NewRequestWithContext(ctx, http.MethodOptions, target.String(), nil)
	if err != nil {
		return false
	}
	resp, err := conn.client.Do(req)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	discovered := resp.StatusCode/100 == 2
	if !discovered && resp.StatusCode != http.StatusMethodNotAllowed && resp.StatusCode != http.StatusNotImplemented {
		return false
	}
	supported := false
	if discovered {
		for _, header := range resp.Header.Values("DAV") {
			for _, item := range strings.Split(header, ",") {
				supported = supported || strings.EqualFold(strings.TrimSpace(item), "calendar-proxy")
			}
		}
	}
	p.cacheMutex.Lock()
	if cached, ok := p.homeSetCache[conn.cacheKey]; ok && cached.fetched.Equal(home.fetched) && cached.path == home.path {
		cached.proxyKnown, cached.proxySupported = true, supported
		p.homeSetCache[conn.cacheKey] = cached
	}
	p.cacheMutex.Unlock()
	return supported
}

func findDelegatedCalendars(ctx context.Context, endpoint *url.URL, dav *webdav.Client, client *caldav.Client,
	principal string, owned []caldav.Calendar) ([]caldav.Calendar, map[string]bool) {
	// An unavailable optional property does not affect the other proxy role.
	props, _ := dav.DeadProperties(ctx, principal, proxyReadFor, proxyWriteFor)
	grants := make(map[string]bool)
	var principals []string
	for _, prop := range props {
		if prop.XMLName != proxyReadFor && prop.XMLName != proxyWriteFor {
			continue
		}
		for _, href := range hrefsInProxyProperty(prop) {
			path := proxyResourcePath(endpoint, principal, href)
			key := normalizeDAVPath(path)
			if path == "" || key == normalizeDAVPath(principal) {
				continue
			}
			if _, seen := grants[key]; !seen {
				principals = append(principals, path)
			}
			grants[key] = grants[key] || prop.XMLName == proxyWriteFor
		}
	}
	if len(principals) == 0 {
		return owned, nil
	}

	positions := make(map[string]int, len(owned))
	for i, calendar := range owned {
		positions[normalizeDAVPath(calendar.Path)] = i
	}
	delegated := make(map[string]bool)
	for _, owner := range principals {
		if ctx.Err() != nil {
			break
		}
		writable := grants[normalizeDAVPath(owner)]
		homes, _ := dav.DeadProperties(ctx, owner, proxyCalendarHomes)
		for _, home := range homes {
			if home.XMLName != proxyCalendarHomes {
				continue
			}
			for _, href := range hrefsInProxyProperty(home) {
				path := proxyResourcePath(endpoint, owner, href)
				if path == "" {
					continue
				}
				found, err := client.FindCalendars(ctx, path)
				if err != nil {
					continue
				}
				for _, calendar := range found {
					calendar.ReadOnly = calendar.ReadOnly || !writable
					key := normalizeDAVPath(calendar.Path)
					if index, seen := positions[key]; seen {
						if delegated[key] && owned[index].ReadOnly && !calendar.ReadOnly {
							owned[index] = calendar
						}
						continue
					}
					positions[key] = len(owned)
					owned = append(owned, calendar)
					delegated[key] = true
				}
			}
		}
	}
	return owned, delegated
}

func hrefsInProxyProperty(prop webdav.DeadProperty) []string {
	var list struct {
		Hrefs []string `xml:"DAV: href"`
	}
	// DeadProperties keeps child elements' namespaces on the fragment.
	xmlBytes := append([]byte("<hrefs>"), prop.InnerXML...)
	xmlBytes = append(xmlBytes, "</hrefs>"...)
	if err := xml.Unmarshal(xmlBytes, &list); err != nil {
		return nil
	}
	return list.Hrefs
}

func proxyResourcePath(endpoint *url.URL, parent, href string) string {
	if strings.TrimSpace(href) == "" {
		return ""
	}
	base := *endpoint
	base.Path = resolveDAVPath(endpoint, parent)
	base.RawPath = ""
	target, err := base.Parse(strings.TrimSpace(href))
	if err != nil || target.User != nil || target.Scheme != endpoint.Scheme ||
		!strings.EqualFold(target.Host, endpoint.Host) || target.RawQuery != "" || target.Fragment != "" {
		return ""
	}
	return target.Path
}
