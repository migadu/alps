package alpscaldav

import (
	"context"
	"encoding/xml"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const calendarPropertiesQuery = `<D:propfind xmlns:D="DAV:" xmlns:A="http://apple.com/ns/ical/" xmlns:C="urn:ietf:params:xml:ns:caldav">
	<D:prop><A:calendar-order/><C:schedule-calendar-transp/><D:quota-used-bytes/><D:quota-available-bytes/></D:prop>
</D:propfind>`

type calendarPropertyResponse struct {
	Href      string `xml:"DAV: href"`
	Propstats []struct {
		Status string `xml:"DAV: status"`
		Prop   struct {
			QuotaUsed      string  `xml:"DAV: quota-used-bytes"`
			QuotaAvailable string  `xml:"DAV: quota-available-bytes"`
			Order          *string `xml:"http://apple.com/ns/ical/ calendar-order"`
			Transparency   *struct {
				Modes []struct{ XMLName xml.Name } `xml:",any"`
			} `xml:"urn:ietf:params:xml:ns:caldav schedule-calendar-transp"`
		} `xml:"DAV: prop"`
	} `xml:"DAV: propstat"`
}

type calendarProperties struct {
	ranks    map[string]string
	freeBusy map[string]bool
	quotas   map[string]*CalendarQuota
}

// CalendarQuota is what the server reports for this resource. A missing
// count means the server did not report it, and a zero count is a value.
type CalendarQuota struct {
	UsedBytes      *uint64 `json:"usedBytes,omitempty"`
	AvailableBytes *uint64 `json:"availableBytes,omitempty"`
}

// go-webdav's calendar listing omits these optional properties. One
// depth-one query reads the calendar home and its collections.
func readCalendarProperties(ctx context.Context, conn *requestConnection, home string) (calendarProperties, error) {
	var properties calendarProperties
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	target := *conn.url
	target.Path = resolveDAVPath(conn.url, home)
	req, err := http.NewRequestWithContext(ctx, "PROPFIND", target.String(), strings.NewReader(calendarPropertiesQuery))
	if err != nil {
		return properties, err
	}
	req.Header.Set("Depth", "1")
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := conn.client.Do(req)
	if err != nil {
		return properties, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMultiStatus {
		return properties, errors.New("CalDAV server didn't list calendar properties: " + resp.Status)
	}
	var listing struct {
		XMLName   xml.Name                   `xml:"DAV: multistatus"`
		Responses []calendarPropertyResponse `xml:"DAV: response"`
	}
	if err := xml.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&listing); err != nil {
		return properties, err
	}
	properties.ranks = make(map[string]string)
	properties.freeBusy = make(map[string]bool)
	properties.quotas = make(map[string]*CalendarQuota)
	for _, resource := range listing.Responses {
		href, err := url.Parse(resource.Href)
		if err != nil || href.Path == "" {
			continue
		}
		path := normalizeDAVPath(resp.Request.URL.ResolveReference(href).Path)
		for _, propstat := range resource.Propstats {
			if statusLineCode(propstat.Status)/100 != 2 {
				continue
			}
			properties.addQuota(path, propstat.Prop.QuotaUsed, propstat.Prop.QuotaAvailable)
			if propstat.Prop.Order != nil {
				properties.ranks[path] = *propstat.Prop.Order
			}
			if transp := propstat.Prop.Transparency; transp != nil && len(transp.Modes) == 1 {
				switch transp.Modes[0].XMLName {
				case xml.Name{Space: caldavPropertyNamespace, Local: "opaque"}:
					properties.freeBusy[path] = true
				case xml.Name{Space: caldavPropertyNamespace, Local: "transparent"}:
					properties.freeBusy[path] = false
				}
			}
		}
	}
	return properties, nil
}

func (p calendarProperties) addQuota(path, used, available string) {
	usedBytes, usedErr := strconv.ParseUint(strings.TrimSpace(used), 10, 64)
	availableBytes, availableErr := strconv.ParseUint(strings.TrimSpace(available), 10, 64)
	if usedErr != nil && availableErr != nil {
		return
	}
	quota := p.quotas[path]
	if quota == nil {
		quota = &CalendarQuota{}
		p.quotas[path] = quota
	}
	if usedErr == nil {
		quota.UsedBytes = &usedBytes
	}
	if availableErr == nil {
		quota.AvailableBytes = &availableBytes
	}
}
