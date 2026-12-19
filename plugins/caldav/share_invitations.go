package alpscaldav

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/go-webdav"
)

const notificationMediaType = "application/davnotification+xml"
const shareReplyMediaType = "application/davsharing+xml; charset=utf-8"
const calendarServerNamespace = "http://calendarserver.org/ns/"

type incomingCalendarShare struct {
	Path   string `json:"path"`
	Name   string `json:"name"`
	Owner  string `json:"owner"`
	Access string `json:"access"`
	reply  *url.URL
	etag   string
	// host and uid are set for a notice answered with a CalendarServer
	// invite-reply at the calendar home: the shared calendar's path and the
	// notice's id.
	host string
	uid  string
	// untyped: a CalendarServer notice that does not say it is of a calendar.
	untyped bool
}

type shareNotifications struct {
	client *http.Client
	home   *url.URL
	folder *url.URL
	legacy bool
	// calendarServer: the server offers the CalendarServer sharing profile
	// alone, as SabreDAV does. A notice then has no notificationtype, and is
	// answered at the calendar home.
	calendarServer bool
}

func (p *plugin) registerShareInvitationRoutes() {
	p.addRoute(http.MethodGet, "/calendar/share-invitations", func(ctx *alps.Context) error {
		lookup, cancel := context.WithTimeout(ctx.Request.Context(), 8*time.Second)
		defer cancel()
		invitations := []incomingCalendarShare{}
		mailbox, err := p.shareNotifications(lookup, p.requestConnection(ctx))
		if err != nil {
			return err
		}
		if mailbox != nil {
			invitations, err = mailbox.invitations(lookup)
			if err != nil {
				return err
			}
		}
		return ctx.JSON(http.StatusOK, map[string]interface{}{"invitations": invitations})
	})
	p.addRoute(http.MethodPost, "/calendar/share-invitations/{path}/respond", func(ctx *alps.Context) error {
		var request struct {
			Action string `json:"action"`
		}
		if err := ctx.BindJSON(&request); err != nil {
			return ctx.RespondBindError(err)
		}
		if request.Action != "accept" && request.Action != "decline" && request.Action != "dismiss" {
			return alps.NewHTTPError(http.StatusBadRequest, "invalid calendar share response")
		}
		requested, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}
		lookup, cancel := context.WithTimeout(ctx.Request.Context(), 8*time.Second)
		defer cancel()
		mailbox, err := p.shareNotifications(lookup, p.requestConnection(ctx))
		if err != nil {
			return err
		}
		if mailbox == nil {
			return errGone
		}
		resources, err := mailbox.resources(lookup)
		if err != nil {
			return err
		}
		for _, target := range resources {
			if target.Path != requested {
				continue
			}
			invite, err := mailbox.get(lookup, target)
			if err != nil {
				return err
			}
			if invite == nil {
				return errGone
			}
			location, err := mailbox.respond(lookup, target, invite, request.Action)
			if err != nil {
				return err
			}
			return ctx.JSON(http.StatusOK, map[string]string{"calendarPath": location})
		}
		return errGone
	})
}

func (p *plugin) shareNotifications(ctx context.Context, conn *requestConnection) (*shareNotifications, error) {
	client, err := newClient(conn.url, conn.client)
	if err != nil {
		return nil, err
	}
	principal, err := client.FindCurrentUserPrincipal(ctx)
	if err != nil {
		return nil, err
	}
	homeSet, err := client.FindCalendarHomeSet(ctx, principal)
	if err != nil {
		return nil, err
	}
	home := shareNotificationURL(conn.url, resolveDAVPath(conn.url, homeSet))
	if home == nil {
		return nil, nil
	}
	options, err := http.NewRequestWithContext(ctx, http.MethodOptions, home.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := conn.client.Do(options)
	if err != nil {
		return nil, err
	}
	resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return nil, nil
	}
	sharing, legacy := false, false
	for _, header := range resp.Header.Values("DAV") {
		for _, option := range strings.Split(header, ",") {
			switch strings.ToLower(strings.TrimSpace(option)) {
			case "resource-sharing":
				sharing = true
			case "calendarserver-sharing":
				legacy = true
			}
		}
	}
	if !sharing && !legacy {
		return nil, nil
	}
	dav, err := webdav.NewClient(conn.client, conn.url.String())
	if err != nil {
		return nil, err
	}
	name := xml.Name{Space: "DAV:", Local: "notification-URL"}
	if !sharing {
		name.Space = calendarServerNamespace
	}
	props, err := dav.DeadProperties(ctx, principal, name)
	if err != nil {
		return nil, err
	}
	for _, prop := range props {
		if prop.XMLName != name {
			continue
		}
		var href string
		if err := xml.Unmarshal(prop.InnerXML, &href); err != nil {
			continue
		}
		base := shareNotificationURL(conn.url, resolveDAVPath(conn.url, principal))
		if folder := shareNotificationURL(base, href); folder != nil && folder.RawQuery == "" {
			return &shareNotifications{client: conn.client, home: home, folder: folder, legacy: legacy, calendarServer: !sharing}, nil
		}
	}
	return nil, nil
}

func (m *shareNotifications) resources(ctx context.Context) ([]*url.URL, error) {
	const query = `<D:propfind xmlns:D="DAV:"><D:prop><D:notificationtype/><D:resourcetype/></D:prop></D:propfind>`
	req, err := http.NewRequestWithContext(ctx, "PROPFIND", m.folder.String(), strings.NewReader(query))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Depth", "1")
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := m.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMultiStatus {
		return nil, fmt.Errorf("could not read calendar share notifications: %s", resp.Status)
	}
	var listing struct {
		XMLName   xml.Name `xml:"DAV: multistatus"`
		Responses []struct {
			Href  string `xml:"DAV: href"`
			Stats []struct {
				Status string    `xml:"DAV: status"`
				Invite *struct{} `xml:"DAV: prop>notificationtype>share-invite-notification"`
				Type   *struct {
					Collection *struct{} `xml:"DAV: collection"`
				} `xml:"DAV: prop>resourcetype"`
			} `xml:"DAV: propstat"`
		} `xml:"DAV: response"`
	}
	if err := xml.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&listing); err != nil {
		return nil, err
	}
	var files []*url.URL
	seen := make(map[string]bool)
	for _, resource := range listing.Responses {
		target := shareNotificationURL(m.folder, resource.Href)
		if target == nil || target.RawQuery != "" || !directDAVChild(m.folder.Path, target.Path) || seen[target.Path] {
			continue
		}
		if m.calendarServer {
			// The CalendarServer profile has no notificationtype: every file
			// of the folder is read, and decodeCalendarShare keeps the invites.
			collection := false
			for _, stat := range resource.Stats {
				collection = collection || (stat.Type != nil && stat.Type.Collection != nil)
			}
			if !collection {
				files = append(files, target)
				seen[target.Path] = true
			}
			continue
		}
		for _, stat := range resource.Stats {
			if stat.Invite != nil && statusLineCode(stat.Status)/100 == 2 {
				files = append(files, target)
				seen[target.Path] = true
				break
			}
		}
	}
	return files, nil
}

func (m *shareNotifications) invitations(ctx context.Context) ([]incomingCalendarShare, error) {
	files, err := m.resources(ctx)
	if err != nil {
		return nil, err
	}
	result := []incomingCalendarShare{}
	for _, file := range files {
		invite, err := m.get(ctx, file)
		if err != nil {
			return nil, err
		}
		if invite != nil {
			result = append(result, *invite)
		}
	}
	return result, nil
}

func (m *shareNotifications) get(ctx context.Context, target *url.URL) (*incomingCalendarShare, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", notificationMediaType)
	resp, err := m.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
		return nil, nil
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("could not read calendar share notification: %s", resp.Status)
	}
	invite, err := decodeCalendarShare(io.LimitReader(resp.Body, 64<<10), target, resp.Header.Get("ETag"), m.legacy)
	if m.calendarServer {
		// The folder may hold other files; one that is no notice is skipped.
		if err != nil || invite == nil {
			return nil, nil
		}
		// Answered at the calendar home, not at the notice.
		host := shareNotificationURL(target, invite.host)
		if host == nil || host.RawQuery != "" || invite.uid == "" {
			return nil, nil
		}
		invite.reply, invite.host = m.home, host.EscapedPath()
		return invite, nil
	}
	if err != nil || invite == nil || invite.untyped {
		// With resource-sharing a CalendarServer notice names the calendar's
		// components; without them the share is of something else.
		return nil, err
	}
	invite.host, invite.uid = "", ""
	return invite, nil
}

func decodeCalendarShare(data io.Reader, target *url.URL, etag string, legacy bool) (*incomingCalendarShare, error) {
	var notification struct {
		XMLName xml.Name
		Modern  *struct {
			Pending  *struct{}   `xml:"DAV: invite-noresponse"`
			Access   shareAccess `xml:"DAV: share-access"`
			Shared   string      `xml:"DAV: sharer-resource-uri>href"`
			Owner    string      `xml:"DAV: principal>prop>displayname"`
			OwnerURI string      `xml:"DAV: principal>href"`
			Reply    string      `xml:"DAV: reply-url>href"`
			Props    struct {
				Name string `xml:"DAV: displayname"`
				Type struct {
					Calendar *struct{} `xml:"urn:ietf:params:xml:ns:caldav calendar"`
				} `xml:"DAV: resourcetype"`
			} `xml:"DAV: prop"`
		} `xml:"DAV: share-invite-notification"`
		Legacy *struct {
			UID     string    `xml:"http://calendarserver.org/ns/ uid"`
			Pending *struct{} `xml:"http://calendarserver.org/ns/ invite-noresponse"`
			// calserver puts the status inside an element of its own.
			Wrapped  *struct{}   `xml:"Status>invite-noresponse"`
			Access   shareAccess `xml:"http://calendarserver.org/ns/ access"`
			Calendar *struct{}   `xml:"urn:ietf:params:xml:ns:caldav supported-calendar-component-set"`
			// calendsd's name for the calendar; urn:x-calserver is the
			// namespace an older calendsd puts it in.
			Name    string `xml:"urn:calendsd calendar-name"`
			OldName string `xml:"urn:x-calserver calendar-name"`
			Shared  struct {
				Href string `xml:"DAV: href"`
			} `xml:"http://calendarserver.org/ns/ hosturl"`
			Owner struct {
				Href string `xml:"DAV: href"`
				Name string `xml:"http://calendarserver.org/ns/ common-name"`
			} `xml:"http://calendarserver.org/ns/ organizer"`
		} `xml:"http://calendarserver.org/ns/ invite-notification"`
	}
	if err := xml.NewDecoder(data).Decode(&notification); err != nil {
		return nil, err
	}
	invite := incomingCalendarShare{Path: target.Path, etag: etag}
	var access shareAccess
	switch notification.XMLName {
	case xml.Name{Space: "DAV:", Local: "notification"}:
		value := notification.Modern
		if value == nil || value.Pending == nil || value.Props.Type.Calendar == nil {
			return nil, nil
		}
		invite.reply = shareNotificationURL(target, value.Reply)
		invite.Name = shareNotificationLabel(value.Props.Name, value.Shared)
		invite.Owner = shareNotificationLabel(value.Owner, value.OwnerURI)
		access = value.Access
	case xml.Name{Space: "http://calendarserver.org/ns/", Local: "notification"}:
		value := notification.Legacy
		if !legacy || value == nil || (value.Pending == nil && value.Wrapped == nil) {
			return nil, nil
		}
		// Cyrus sends this representation while accepting DAV replies at the
		// notification resource itself when it advertises both sharing profiles.
		// A server with the CalendarServer profile alone shares only calendars
		// and does not say so in the notice; its caller sets the reply target.
		invite.reply = target
		invite.host, invite.uid = value.Shared.Href, strings.TrimSpace(value.UID)
		invite.untyped = value.Calendar == nil
		// calendsd sends the calendar's name. Without one Cyrus's path is a
		// name, and the path of a server with the CalendarServer profile
		// alone is not.
		invite.Name = strings.TrimSpace(value.Name)
		if invite.Name == "" {
			invite.Name = strings.TrimSpace(value.OldName)
		}
		if invite.Name == "" && !invite.untyped {
			invite.Name = shareNotificationLabel("", value.Shared.Href)
		}
		invite.Owner = shareNotificationLabel(value.Owner.Name, value.Owner.Href)
		access = value.Access
	default:
		return nil, nil
	}
	if invite.reply == nil || access.level() == "" {
		return nil, nil
	}
	invite.Access = access.level()
	return &invite, nil
}

type shareAccess struct {
	Read      *struct{} `xml:"read"`
	ReadWrite *struct{} `xml:"read-write"`
}

func (a shareAccess) level() string {
	if a.ReadWrite != nil {
		return "read-write"
	}
	if a.Read != nil {
		return "read"
	}
	return ""
}

func (m *shareNotifications) respond(ctx context.Context, target *url.URL, invite *incomingCalendarShare, action string) (string, error) {
	if action == "dismiss" {
		err := davsave.Delete(ctx, m.client, target.String(), invite.etag, nil)
		if errors.Is(err, davsave.ErrConflict) {
			return "", errChangedElsewhere
		}
		return "", err
	}
	if m.calendarServer {
		return m.respondCalendarServer(ctx, target, invite, action)
	}
	body := `<D:invite-reply xmlns:D="DAV:"><D:invite-declined/></D:invite-reply>`
	if action == "accept" {
		body = `<D:invite-reply xmlns:D="DAV:"><D:invite-accepted/><D:create-in><D:href>` +
			xmlEscape(m.home.EscapedPath()) + `</D:href></D:create-in></D:invite-reply>`
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, invite.reply.String(), strings.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", shareReplyMediaType)
	if davsave.Strong(invite.etag) && invite.reply.Path == target.Path {
		req.Header.Set("If-Match", `"`+davsave.Unquote(invite.etag)+`"`)
	}
	resp, err := m.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
		return "", errGone
	}
	if resp.StatusCode == http.StatusPreconditionFailed {
		return "", errChangedElsewhere
	}
	if resp.StatusCode/100 != 2 {
		return "", fmt.Errorf("could not respond to the calendar share: %s", resp.Status)
	}
	// Servers can remove the notice themselves. Once the reply succeeded,
	// deleting a remaining notice merely clears it from the recipient’s list.
	_ = davsave.Delete(ctx, m.client, target.String(), invite.etag, nil)
	if action == "accept" {
		if location := shareNotificationURL(invite.reply, resp.Header.Get("Location")); location != nil &&
			location.RawQuery == "" && directDAVChild(m.home.Path, location.Path) {
			return location.Path, nil
		}
	}
	return "", nil
}

// respondCalendarServer answers with a CalendarServer invite-reply sent to
// the calendar home, naming the shared calendar and the notice. An accept is
// answered with the new calendar in shared-as.
func (m *shareNotifications) respondCalendarServer(ctx context.Context, target *url.URL, invite *incomingCalendarShare, action string) (string, error) {
	answer := "invite-declined"
	if action == "accept" {
		answer = "invite-accepted"
	}
	body := `<CS:invite-reply xmlns:CS="` + calendarServerNamespace + `" xmlns:D="DAV:">` +
		`<CS:hosturl><D:href>` + xmlEscape(invite.host) + `</D:href></CS:hosturl>` +
		`<CS:in-reply-to>` + xmlEscape(invite.uid) + `</CS:in-reply-to><CS:` + answer + `/></CS:invite-reply>`
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, m.home.String(), strings.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := m.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var shared struct {
		XMLName xml.Name `xml:"http://calendarserver.org/ns/ shared-as"`
		Href    string   `xml:"DAV: href"`
	}
	decodeErr := xml.NewDecoder(io.LimitReader(resp.Body, 64<<10)).Decode(&shared)
	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
		return "", errGone
	}
	if resp.StatusCode/100 != 2 {
		return "", fmt.Errorf("could not respond to the calendar share: %s", resp.Status)
	}
	// The server keeps the notice of an accepted share.
	_ = davsave.Delete(ctx, m.client, target.String(), invite.etag, nil)
	if action == "accept" && decodeErr == nil {
		if location := shareNotificationURL(m.home, shared.Href); location != nil &&
			location.RawQuery == "" && directDAVChild(m.home.Path, location.Path) {
			return location.Path, nil
		}
	}
	return "", nil
}

func shareNotificationURL(base *url.URL, href string) *url.URL {
	if base == nil || strings.TrimSpace(href) == "" {
		return nil
	}
	target, err := base.Parse(strings.TrimSpace(href))
	if err != nil || target.Scheme != base.Scheme || !strings.EqualFold(base.Host, target.Host) ||
		target.User != nil || target.Fragment != "" || target.Path == "" {
		return nil
	}
	return target
}

func directDAVChild(parent, child string) bool {
	parent, child = normalizeDAVPath(parent), normalizeDAVPath(child)
	return parent != child && path.Dir(child) == parent
}

func shareNotificationLabel(name, href string) string {
	if name = strings.TrimSpace(name); name != "" {
		return name
	}
	if parsed, err := url.Parse(href); err == nil && parsed.Path != "" {
		return path.Base(parsed.Path)
	}
	return ""
}
