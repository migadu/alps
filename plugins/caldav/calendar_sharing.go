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

const calendarSharingQuery = `<D:propfind xmlns:D="DAV:"><D:prop><D:current-user-privilege-set/><D:share-access/><D:invite/></D:prop></D:propfind>`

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
// profile. Its targeted POST changes one sharee, so there is no ACL list
// to rewrite or reconcile when another owner changes a different sharee.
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
	if !calendar.ReadOnly {
		supported, err := advertisesResourceSharing(request, conn.client, &target)
		if err != nil {
			return err
		}
		if supported {
			state, err = readCalendarSharing(request, conn.client, &target)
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
	if err := postCalendarSharing(request, conn.client, &target, recipient, change.Access); err != nil {
		return err
	}
	state, err = readCalendarSharing(request, conn.client, &target)
	if err != nil || !state.Available {
		return alps.NewHTTPError(http.StatusBadGateway, "calendar_sharing_unconfirmed")
	}
	return ctx.JSON(http.StatusOK, state)
}

func advertisesResourceSharing(ctx context.Context, client *http.Client, target *url.URL) (bool, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodOptions, target.String(), nil)
	if err != nil {
		return false, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return false, nil
	}
	for _, header := range resp.Header.Values("DAV") {
		for _, feature := range strings.Split(header, ",") {
			if strings.EqualFold(strings.TrimSpace(feature), "resource-sharing") {
				return true, nil
			}
		}
	}
	return false, nil
}

func readCalendarSharing(ctx context.Context, client *http.Client, target *url.URL) (calendarSharingState, error) {
	state := calendarSharingState{Sharees: []calendarSharee{}}
	req, err := http.NewRequestWithContext(ctx, "PROPFIND", target.String(), strings.NewReader(calendarSharingQuery))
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
		}
	}
	// A received share is not managed from this instance. DAV:share-access
	// can be absent on an as-yet unshared calendar.
	level := access.value()
	if canShare && !accessRefused && (level == "not-shared" || access == nil || (level == "shared-owner" && readInvite)) {
		state.Available = true
		return state, nil
	}
	return calendarSharingState{Sharees: []calendarSharee{}}, nil
}

func (s davSharee) status() string {
	switch {
	case s.Accepted != nil:
		return "accepted"
	case s.Declined != nil:
		return "declined"
	case s.Invalid != nil:
		return "invalid"
	case s.Pending != nil:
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

func postCalendarSharing(ctx context.Context, client *http.Client, target *url.URL, href, access string) error {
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
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, target.String(), bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", resourceSharingType)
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
