package alpscaldav

import (
	"context"
	"encoding/xml"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const calendarPropertiesQuery = `<D:propfind xmlns:D="DAV:" xmlns:A="http://apple.com/ns/ical/" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:prop><A:calendar-order/><C:schedule-calendar-transp/></D:prop></D:propfind>`

type calendarPropertyResponse struct {
	Href      string `xml:"DAV: href"`
	Propstats []struct {
		Status string `xml:"DAV: status"`
		Prop   struct {
			Order        *string `xml:"http://apple.com/ns/ical/ calendar-order"`
			Transparency *struct {
				Modes []struct{ XMLName xml.Name } `xml:",any"`
			} `xml:"urn:ietf:params:xml:ns:caldav schedule-calendar-transp"`
		} `xml:"DAV: prop"`
	} `xml:"DAV: propstat"`
}

type calendarProperties struct {
	ranks    map[string]string
	freeBusy map[string]bool
}

// go-webdav's calendar listing does not request calendar-order or
// schedule-calendar-transp. One depth-one query reads both for the home.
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
