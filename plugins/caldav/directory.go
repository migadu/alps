package alpscaldav

import (
	"context"
	"encoding/xml"
	"io"
	"net/http"
	"net/mail"
	"net/url"
	"sort"
	"strings"

	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/itip"
)

const directoryCollectionsQuery = `<D:propfind xmlns:D="DAV:"><D:prop><D:principal-collection-set/></D:prop></D:propfind>`

type directoryPerson struct {
	Name     string `json:"name"`
	Address  string `json:"address"`
	UserType string `json:"userType,omitempty"`
}

type directoryHrefs struct {
	Hrefs []string `xml:"DAV: href"`
}

type directoryProperties struct {
	Collections directoryHrefs `xml:"DAV: principal-collection-set"`
	Name        string         `xml:"DAV: displayname"`
	UserType    string         `xml:"urn:ietf:params:xml:ns:caldav calendar-user-type"`
	Addresses   directoryHrefs `xml:"urn:ietf:params:xml:ns:caldav calendar-user-address-set"`
}

type directoryResponse struct {
	PropStats []struct {
		Status string              `xml:"DAV: status"`
		Prop   directoryProperties `xml:"DAV: prop"`
	} `xml:"DAV: propstat"`
}

func (r directoryResponse) properties() directoryProperties {
	var props directoryProperties
	for _, stat := range r.PropStats {
		status := strings.Fields(stat.Status)
		if len(status) < 2 || status[1] != "200" {
			continue
		}
		if stat.Prop.Name != "" {
			props.Name = strings.TrimSpace(stat.Prop.Name)
		}
		if stat.Prop.UserType != "" {
			props.UserType = strings.TrimSpace(stat.Prop.UserType)
		}
		props.Collections.Hrefs = append(props.Collections.Hrefs, stat.Prop.Collections.Hrefs...)
		props.Addresses.Hrefs = append(props.Addresses.Hrefs, stat.Prop.Addresses.Hrefs...)
	}
	return props
}

func directoryDAV(ctx context.Context, client *http.Client, method string, endpoint *url.URL, body string) []directoryResponse {
	request, err := http.NewRequestWithContext(ctx, method, endpoint.String(), strings.NewReader(body))
	if err != nil {
		return nil
	}
	request.Header.Set("Content-Type", "application/xml; charset=utf-8")
	request.Header.Set("Depth", "0")
	reply, err := client.Do(request)
	if err != nil {
		return nil
	}
	defer reply.Body.Close()
	if reply.StatusCode != http.StatusMultiStatus {
		return nil
	}
	var result struct {
		XMLName   xml.Name            `xml:"DAV: multistatus"`
		Responses []directoryResponse `xml:"DAV: response"`
	}
	if xml.NewDecoder(io.LimitReader(reply.Body, 1<<20)).Decode(&result) != nil {
		return nil
	}
	return result.Responses
}

func sameDirectoryOrigin(left, right *url.URL) bool {
	return strings.EqualFold(left.Scheme, right.Scheme) && strings.EqualFold(left.Host, right.Host)
}

func peopleSearch(property, query string) string {
	var escaped strings.Builder
	_ = xml.EscapeText(&escaped, []byte(query))
	return `<D:principal-property-search xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
<D:property-search><D:prop><` + property + `/></D:prop><D:match>` + escaped.String() + `</D:match></D:property-search>
<D:prop><D:displayname/><C:calendar-user-type/><C:calendar-user-address-set/></D:prop>
</D:principal-property-search>`
}

func principalCollections(endpoint *url.URL, discovery []directoryResponse) []*url.URL {
	var collections []*url.URL
	seen := make(map[string]bool)
	for _, response := range discovery {
		for _, href := range response.properties().Collections.Hrefs {
			href = strings.TrimSpace(href)
			if href == "" {
				continue
			}
			collection, err := endpoint.Parse(href)
			if err != nil || collection.User != nil || !sameDirectoryOrigin(collection, endpoint) ||
				seen[collection.String()] {
				continue
			}
			seen[collection.String()] = true
			collections = append(collections, collection)
		}
	}
	return collections
}

func directoryPeople(matches []directoryResponse, seen map[string]bool, includeResources bool) []directoryPerson {
	var people []directoryPerson
	for _, match := range matches {
		props := match.properties()
		resource := itip.ResourceUserType(props.UserType)
		if props.UserType != "" && !strings.EqualFold(props.UserType, "INDIVIDUAL") &&
			(!includeResources || resource == "") {
			continue
		}
		for _, value := range props.Addresses.Hrefs {
			address := itip.Address(value)
			parsed, err := mail.ParseAddress(address)
			if err != nil || parsed.Address != address || seen[address] {
				continue
			}
			seen[address] = true
			name := props.Name
			if name == "" {
				name = address
			}
			people = append(people, directoryPerson{Name: name, Address: address, UserType: resource})
		}
	}
	return people
}

func (p *plugin) searchGuestDirectory(ctx *alps.Context) error {
	people := []directoryPerson{}
	query := strings.TrimSpace(ctx.QueryParam("query"))
	includeResources := ctx.QueryParam("resources") == "1"
	if query == "" {
		return ctx.JSON(http.StatusOK, map[string]any{"people": people})
	}

	conn := p.requestConnection(ctx)
	client := *conn.client
	allowRedirect := client.CheckRedirect
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if !sameDirectoryOrigin(req.URL, conn.url) || len(via) >= 10 {
			return http.ErrUseLastResponse
		}
		if allowRedirect != nil {
			return allowRedirect(req, via)
		}
		return nil
	}

	requestCtx := ctx.Request.Context()
	discovery := directoryDAV(requestCtx, &client, "PROPFIND", conn.url, directoryCollectionsQuery)
	seenAddresses := make(map[string]bool)
	for _, collection := range principalCollections(conn.url, discovery) {
		// Two reports give search by name OR address. Multiple criteria
		// within a principal-property-search report require all to match.
		for _, property := range []string{"D:displayname", "C:calendar-user-address-set"} {
			report := directoryDAV(requestCtx, &client, "REPORT", collection, peopleSearch(property, query))
			people = append(people, directoryPeople(report, seenAddresses, includeResources)...)
		}
	}
	sort.SliceStable(people, func(i, j int) bool { return people[i].Name < people[j].Name })
	return ctx.JSON(http.StatusOK, map[string]any{"people": people})
}
