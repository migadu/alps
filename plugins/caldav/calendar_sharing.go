package alpscaldav

import (
	"bytes"
	"context"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/mail"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/caldav"
)

const resourceSharingType = "application/davsharing+xml"

const calendarServerNS = "http://calendarserver.org/ns/"

// sharingProtocol is the sharing protocol a calendar's server offers.
type sharingProtocol int

const (
	noSharing sharingProtocol = iota
	// resourceSharing is WebDAV Resource Sharing draft-04.
	resourceSharing
	// calendarServerSharing is the CalendarServer sharing that Apple
	// Calendar speaks, the only one some servers offer.
	calendarServerSharing
)

func (p sharingProtocol) query() string {
	if p == calendarServerSharing {
		return `<D:propfind xmlns:D="DAV:" xmlns:CS="` + calendarServerNS + `"><D:prop><D:current-user-privilege-set/><D:share-access/><CS:invite/></D:prop></D:propfind>`
	}
	return `<D:propfind xmlns:D="DAV:"><D:prop><D:current-user-privilege-set/><D:share-access/><D:invite/></D:prop></D:propfind>`
}

type davShareAccess struct {
	Choices []struct{ XMLName xml.Name } `xml:",any"`
}

func (a *davShareAccess) value() string {
	if a != nil && len(a.Choices) == 1 && a.Choices[0].XMLName.Space == "DAV:" {
		return a.Choices[0].XMLName.Local
	}
	return ""
}

type davSharee struct {
	Href    string         `xml:"DAV: href"`
	Access  davShareAccess `xml:"DAV: share-access"`
	Details struct {
		Name string `xml:"DAV: displayname"`
	} `xml:"DAV: prop"`
	Accepted *struct{} `xml:"DAV: invite-accepted"`
	Declined *struct{} `xml:"DAV: invite-declined"`
	Invalid  *struct{} `xml:"DAV: invite-invalid"`
	Pending  *struct{} `xml:"DAV: invite-noresponse"`
}

// calendarServerSharee is one CS:user of a CS:invite.
type calendarServerSharee struct {
	Href   string `xml:"DAV: href"`
	Name   string `xml:"http://calendarserver.org/ns/ common-name"`
	Access struct {
		Read      *struct{} `xml:"http://calendarserver.org/ns/ read"`
		ReadWrite *struct{} `xml:"http://calendarserver.org/ns/ read-write"`
	} `xml:"http://calendarserver.org/ns/ access"`
	Accepted *struct{} `xml:"http://calendarserver.org/ns/ invite-accepted"`
	Declined *struct{} `xml:"http://calendarserver.org/ns/ invite-declined"`
	Invalid  *struct{} `xml:"http://calendarserver.org/ns/ invite-invalid"`
	Pending  *struct{} `xml:"http://calendarserver.org/ns/ invite-noresponse"`
}

func (s calendarServerSharee) access() string {
	switch {
	case s.Access.ReadWrite != nil && s.Access.Read == nil:
		return "read-write"
	case s.Access.Read != nil && s.Access.ReadWrite == nil:
		return "read"
	default:
		return ""
	}
}

func (s calendarServerSharee) status() string {
	return inviteStatus(s.Accepted, s.Declined, s.Invalid, s.Pending)
}

type calendarSharee struct {
	Href   string `json:"href"`
	Name   string `json:"name,omitempty"`
	Access string `json:"access"`
	Status string `json:"status,omitempty"`
}

type calendarSharingState struct {
	Available bool             `json:"available"`
	Sharees   []calendarSharee `json:"sharees"`
}

type calendarShareChange struct {
	Email  string `json:"email"`
	Href   string `json:"href"`
	Access string `json:"access"`
}

// calendarSharing implements the advertised draft-04 resource-sharing
// profile, or CalendarServer sharing on a server that offers only that. Each
// POST changes one sharee, so there is no ACL list to rewrite or reconcile
// when another owner changes a different sharee.
func (p *plugin) calendarSharing(ctx *alps.Context) error {
	ctx.Response.Header().Set("Cache-Control", "no-store")
	changing := ctx.Request.Method == http.MethodPut
	var change calendarShareChange
	if changing {
		if err := ctx.BindJSON(&change); err != nil {
			return ctx.RespondBindError(err)
		}
	}
	href, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	request, cancel := context.WithTimeout(ctx.Request.Context(), 20*time.Second)
	defer cancel()
	_, calendars, err := p.clientWithCalendars(request, ctx.Session)
	if err != nil {
		return err
	}
	href, err = requireReadableCalendarPath(href, calendars)
	if err != nil {
		return err
	}
	index := slices.IndexFunc(calendars, func(c caldav.Calendar) bool { return normalizeDAVPath(c.Path) == href })
	calendar := calendars[index]
	conn := p.requestConnection(ctx)
	target := *conn.url
	target.Path = resolveDAVPath(conn.url, calendar.Path)
	target.RawPath = ""
	if !strings.HasSuffix(target.Path, "/") {
		target.Path += "/"
	}

	state := calendarSharingState{Sharees: []calendarSharee{}}
	protocol := noSharing
	if !calendar.ReadOnly {
		protocol, err = advertisedSharing(request, conn.client, &target)
		if err != nil {
			return err
		}
		if protocol != noSharing {
			state, err = readCalendarSharing(request, conn.client, &target, protocol)
			if err != nil {
				return err
			}
		}
	}
	if !changing {
		return ctx.JSON(http.StatusOK, state)
	}
	if !state.Available {
		return alps.NewHTTPError(http.StatusForbidden, "calendar_sharing_unavailable")
	}
	recipient, err := calendarShareRecipient(change, state.Sharees)
	if err != nil {
		return err
	}
	if err := postCalendarSharing(request, conn.client, &target, protocol, recipient, change.Access); err != nil {
		return err
	}
	state, err = readCalendarSharing(request, conn.client, &target, protocol)
	if err != nil || !state.Available {
		return alps.NewHTTPError(http.StatusBadGateway, "calendar_sharing_unconfirmed")
	}
	return ctx.JSON(http.StatusOK, state)
}

// advertisedSharing reads the sharing protocol the server lists in its DAV
// header. Draft-04 resource sharing is preferred where both are offered.
func advertisedSharing(ctx context.Context, client *http.Client, target *url.URL) (sharingProtocol, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodOptions, target.String(), nil)
	if err != nil {
		return noSharing, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return noSharing, err
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return noSharing, nil
	}
	protocol := noSharing
	for _, header := range resp.Header.Values("DAV") {
		for _, feature := range strings.Split(header, ",") {
			switch strings.ToLower(strings.TrimSpace(feature)) {
			case "resource-sharing":
				return resourceSharing, nil
			case "calendarserver-sharing":
				protocol = calendarServerSharing
			}
		}
	}
	return protocol, nil
}

func readCalendarSharing(ctx context.Context, client *http.Client, target *url.URL, protocol sharingProtocol) (calendarSharingState, error) {
	state := calendarSharingState{Sharees: []calendarSharee{}}
	req, err := http.NewRequestWithContext(ctx, "PROPFIND", target.String(), strings.NewReader(protocol.query()))
	if err != nil {
		return state, err
	}
	req.Header.Set("Depth", "0")
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := client.Do(req)
	if err != nil {
		return state, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMultiStatus {
		return state, nil
	}
	var result struct {
		XMLName   xml.Name `xml:"DAV: multistatus"`
		Responses []struct {
			Href     string `xml:"DAV: href"`
			Propstat []struct {
				Status string `xml:"DAV: status"`
				Prop   struct {
					Privileges struct {
						Values []struct {
							Share *struct{} `xml:"DAV: share"`
						} `xml:"DAV: privilege"`
					} `xml:"DAV: current-user-privilege-set"`
					Access *davShareAccess `xml:"DAV: share-access"`
					Invite *struct {
						Sharees []davSharee `xml:"DAV: sharee"`
					} `xml:"DAV: invite"`
					CalendarServerInvite *struct {
						Sharees []calendarServerSharee `xml:"http://calendarserver.org/ns/ user"`
					} `xml:"http://calendarserver.org/ns/ invite"`
				} `xml:"DAV: prop"`
			} `xml:"DAV: propstat"`
		} `xml:"DAV: response"`
	}
	if err := xml.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&result); err != nil {
		return state, err
	}
	var access *davShareAccess
	var canShare, readInvite, accessRefused bool
	for _, resource := range result.Responses {
		link, err := resp.Request.URL.Parse(resource.Href)
		if err != nil || resource.Href == "" || link.Scheme != resp.Request.URL.Scheme ||
			!strings.EqualFold(link.Host, resp.Request.URL.Host) || normalizeDAVPath(link.Path) != normalizeDAVPath(resp.Request.URL.Path) {
			continue
		}
		for _, propstat := range resource.Propstat {
			code := statusLineCode(propstat.Status)
			if code/100 != 2 {
				accessRefused = accessRefused || (code != http.StatusNotFound && propstat.Prop.Access != nil)
				continue
			}
			prop := propstat.Prop
			for _, privilege := range prop.Privileges.Values {
				canShare = canShare || privilege.Share != nil
			}
			if prop.Access != nil {
				access = prop.Access
			}
			if prop.Invite != nil {
				readInvite = true
				for _, sharee := range prop.Invite.Sharees {
					level := sharee.Access.value()
					if sharee.Href != "" && (level == "read" || level == "read-write") {
						state.Sharees = append(state.Sharees, calendarSharee{sharee.Href, sharee.Details.Name, level, sharee.status()})
					}
				}
			}
			if prop.CalendarServerInvite != nil && protocol == calendarServerSharing {
				readInvite = true
				for _, sharee := range prop.CalendarServerInvite.Sharees {
					if level := sharee.access(); sharee.Href != "" && level != "" {
						state.Sharees = append(state.Sharees, calendarSharee{sharee.Href, sharee.Name, level, sharee.status()})
					}
				}
			}
		}
	}
	// A received share is not managed from this instance. DAV:share-access
	// can be absent on an as-yet unshared calendar, and a server with only
	// CalendarServer sharing has none: there the DAV:share privilege, which
	// only the owner holds, tells the two apart.
	level := access.value()
	if canShare && !accessRefused && (level == "not-shared" || access == nil || (level == "shared-owner" && readInvite)) {
		state.Available = true
		return state, nil
	}
	return calendarSharingState{Sharees: []calendarSharee{}}, nil
}

func (s davSharee) status() string {
	return inviteStatus(s.Accepted, s.Declined, s.Invalid, s.Pending)
}

func inviteStatus(accepted, declined, invalid, pending *struct{}) string {
	switch {
	case accepted != nil:
		return "accepted"
	case declined != nil:
		return "declined"
	case invalid != nil:
		return "invalid"
	case pending != nil:
		return "pending"
	default:
		return ""
	}
}

func calendarShareRecipient(change calendarShareChange, sharees []calendarSharee) (string, error) {
	switch change.Access {
	case "read", "read-write", "no-access":
	default:
		return "", alps.NewHTTPError(http.StatusBadRequest, "calendar_sharing_invalid_access")
	}
	if change.Href != "" && change.Email == "" {
		for _, sharee := range sharees {
			if sharee.Href == change.Href {
				return sharee.Href, nil
			}
		}
		return "", alps.NewHTTPError(http.StatusNotFound, "calendar_sharing_unknown_sharee")
	}
	email := strings.TrimSpace(change.Email)
	parsed, err := mail.ParseAddress(email)
	if change.Href != "" || change.Access == "no-access" || err != nil || parsed.Address != email || parsed.Name != "" {
		return "", alps.NewHTTPError(http.StatusBadRequest, "calendar_sharing_invalid_address")
	}
	return "mailto:" + url.PathEscape(email), nil
}

func postCalendarSharing(ctx context.Context, client *http.Client, target *url.URL, protocol sharingProtocol, href, access string) error {
	data, contentType, err := sharingChange(protocol, href, access)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, target.String(), bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", contentType)
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
	switch {
	case resp.StatusCode == http.StatusOK || resp.StatusCode == http.StatusNoContent:
		return nil
	case resp.StatusCode/100 == 4:
		return alps.NewHTTPError(refusalStatus(resp.StatusCode), "calendar_sharing_refused")
	default:
		return fmt.Errorf("CalDAV sharing did not confirm the change: %s", resp.Status)
	}
}

// sharingChange is the body that gives href the access named, or removes
// it for no-access, and its media type.
func sharingChange(protocol sharingProtocol, href, access string) ([]byte, string, error) {
	if protocol == calendarServerSharing {
		type entry struct {
			Href      string    `xml:"DAV: href"`
			Read      *struct{} `xml:"http://calendarserver.org/ns/ read,omitempty"`
			ReadWrite *struct{} `xml:"http://calendarserver.org/ns/ read-write,omitempty"`
		}
		var body struct {
			XMLName xml.Name `xml:"http://calendarserver.org/ns/ share"`
			Set     *entry   `xml:"http://calendarserver.org/ns/ set,omitempty"`
			Remove  *entry   `xml:"http://calendarserver.org/ns/ remove,omitempty"`
		}
		switch access {
		case "no-access":
			body.Remove = &entry{Href: href}
		case "read-write":
			body.Set = &entry{Href: href, ReadWrite: &struct{}{}}
		default:
			body.Set = &entry{Href: href, Read: &struct{}{}}
		}
		data, err := xml.Marshal(body)
		return data, "application/xml; charset=utf-8", err
	}
	var body struct {
		XMLName xml.Name `xml:"DAV: share-resource"`
		Sharee  struct {
			Href   string `xml:"DAV: href"`
			Access struct {
				Level struct{ XMLName xml.Name } `xml:",any"`
			} `xml:"DAV: share-access"`
		} `xml:"DAV: sharee"`
	}
	body.Sharee.Href = href
	body.Sharee.Access.Level.XMLName = xml.Name{Space: "DAV:", Local: access}
	data, err := xml.Marshal(body)
	return data, resourceSharingType, err
}
