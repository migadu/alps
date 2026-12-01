package alpscaldav

import (
	"context"
	"crypto/ecdh"
	"crypto/sha256"
	"encoding/base64"
	"encoding/xml"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/netguard"
	"github.com/migadu/go-webdav/caldav"
)

// lookupPushHost resolves the name of a push service; tests replace it.
var lookupPushHost = net.DefaultResolver.LookupIPAddr

const pushPropertiesQuery = `<D:propfind xmlns:D="DAV:" xmlns:P="https://bitfire.at/webdav-push"><D:prop><P:transports/><P:topic/><P:supported-triggers/></D:prop></D:propfind>`

type pushCollection struct {
	Path     string `json:"path"`
	Topic    string `json:"topic"`
	VAPIDKey string `json:"vapidKey"`
}

type pushDiscovery struct {
	Scope       string           `json:"scope"`
	Collections []pushCollection `json:"collections"`
}

type pushSubscription struct {
	Scope    string `json:"scope"`
	VAPIDKey string `json:"vapidKey"`
	Endpoint string `json:"endpoint"`
	P256DH   string `json:"p256dh"`
	Auth     string `json:"auth"`
	// host is the endpoint's host name, once valid has accepted it.
	host string
}

// localNames are the names that RFC 6761, RFC 6762, RFC 7686, RFC 8375 and
// RFC 9476 set aside, that ICANN keeps for private use (internal), and that
// private networks commonly use. No public push service is under one.
var localNames = []string{"localhost", "local", "internal", "home.arpa", "test", "invalid", "example", "onion", "alt",
	"lan", "home", "corp", "localdomain"}

// pushServiceName reports whether a lower-case host can be the name of a
// public push service: two labels or more of letters, digits and hyphens,
// with a top level that begins with a letter, which no IP address has,
// written in full or in numeric shorthand.
func pushServiceName(host string) bool {
	labels := strings.Split(host, ".")
	if len(host) > 253 || len(labels) < 2 {
		return false
	}
	for _, label := range labels {
		if label == "" || len(label) > 63 || label[0] == '-' || label[len(label)-1] == '-' ||
			strings.IndexFunc(label, func(r rune) bool { return (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '-' }) >= 0 {
			return false
		}
	}
	if top := labels[len(labels)-1]; top[0] < 'a' || top[0] > 'z' {
		return false
	}
	for _, name := range localNames {
		if host == name || strings.HasSuffix(host, "."+name) {
			return false
		}
	}
	return true
}

const pushLookupTimeout = 5 * time.Second

// publicPushHost reports whether a push service's name resolves, and only to
// public addresses. The CalDAV server, not alps, connects to the endpoint,
// so alps cannot hold that connection to public addresses as it does its
// own: it passes on only a name that leads to them.
func publicPushHost(ctx context.Context, host string) bool {
	ctx, cancel := context.WithTimeout(ctx, pushLookupTimeout)
	defer cancel()
	addresses, err := lookupPushHost(ctx, host)
	if err != nil || len(addresses) == 0 {
		return false
	}
	for _, address := range addresses {
		if netguard.IsDisallowedIP(address.IP) {
			return false
		}
	}
	return true
}

type pushProperties struct {
	Topic      string `xml:"https://bitfire.at/webdav-push topic"`
	Transports struct {
		WebPush struct {
			Key struct {
				Type  string `xml:"type,attr"`
				Value string `xml:",chardata"`
			} `xml:"https://bitfire.at/webdav-push vapid-public-key"`
		} `xml:"https://bitfire.at/webdav-push web-push"`
	} `xml:"https://bitfire.at/webdav-push transports"`
	Triggers struct {
		ContentUpdate struct {
			Depth string `xml:"DAV: depth"`
		} `xml:"https://bitfire.at/webdav-push content-update"`
	} `xml:"https://bitfire.at/webdav-push supported-triggers"`
}

func pushKey(value string) string {
	decoded, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(strings.TrimSpace(value), "="))
	if err != nil {
		return ""
	}
	if _, err := ecdh.P256().NewPublicKey(decoded); err != nil {
		return ""
	}
	return base64.RawURLEncoding.EncodeToString(decoded)
}

func samePushOrigin(left, right *url.URL) bool {
	return strings.EqualFold(left.Scheme, right.Scheme) && strings.EqualFold(left.Host, right.Host)
}

func pushDAVClient(conn *requestConnection) *http.Client {
	client := *conn.client
	check := client.CheckRedirect
	client.CheckRedirect = func(request *http.Request, via []*http.Request) error {
		if via[0].Method == http.MethodPost || !samePushOrigin(request.URL, conn.url) || len(via) >= 10 {
			return http.ErrUseLastResponse
		}
		if check != nil {
			return check(request, via)
		}
		return nil
	}
	return &client
}

func discoverPush(ctx *alps.Context, client *http.Client, server *url.URL, home string, calendars []caldav.Calendar) []pushCollection {
	collections := []pushCollection{}
	request, err := http.NewRequestWithContext(ctx.Request.Context(), "PROPFIND",
		davsave.URL(server, home), strings.NewReader(pushPropertiesQuery))
	if err != nil {
		return collections
	}
	request.Header.Set("Depth", "1")
	request.Header.Set("Content-Type", "application/xml; charset=utf-8")
	response, err := client.Do(request)
	if err != nil {
		return collections
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusMultiStatus {
		return collections
	}
	var payload struct {
		XMLName   xml.Name `xml:"DAV: multistatus"`
		Responses []struct {
			Href      string `xml:"DAV: href"`
			PropStats []struct {
				Status string         `xml:"DAV: status"`
				Prop   pushProperties `xml:"DAV: prop"`
			} `xml:"DAV: propstat"`
		} `xml:"DAV: response"`
	}
	if xml.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&payload) != nil {
		return collections
	}
	known := make(map[string]string, len(calendars))
	for _, calendar := range calendars {
		known[strings.TrimRight(calendar.Path, "/")] = calendar.Path
	}
	for _, match := range payload.Responses {
		href, err := request.URL.Parse(strings.TrimSpace(match.Href))
		if err != nil || !samePushOrigin(href, server) {
			continue
		}
		pathKey := strings.TrimRight(href.Path, "/")
		path, ok := known[pathKey]
		if !ok {
			continue
		}
		var depth, vapid, topic string
		for _, stat := range match.PropStats {
			status := strings.Fields(stat.Status)
			if len(status) < 2 || status[1] != "200" {
				continue
			}
			props := stat.Prop
			if value := strings.TrimSpace(props.Triggers.ContentUpdate.Depth); value != "" {
				depth = value
			}
			if key := props.Transports.WebPush.Key; key.Type == "p256ecdsa" {
				vapid = pushKey(key.Value)
			}
			if value := strings.TrimSpace(props.Topic); value != "" {
				topic = value
			}
		}
		if (depth == "1" || depth == "infinity") && vapid != "" && topic != "" {
			collections = append(collections, pushCollection{Path: path, Topic: topic, VAPIDKey: vapid})
			delete(known, pathKey)
		}
	}
	return collections
}

func calendarPushScope(ctx *alps.Context, conn *requestConnection) string {
	scope := sha256.Sum256([]byte(ctx.Session.Username() + "\x00" + conn.username + "\x00" +
		conn.url.Scheme + "://" + conn.url.Host + conn.url.EscapedPath()))
	return base64.RawURLEncoding.EncodeToString(scope[:])
}

func (p *plugin) calendarPushSupport(ctx *alps.Context) error {
	_, home, calendars, err := p.clientWithHomeSet(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	conn := p.requestConnection(ctx)
	return ctx.JSON(http.StatusOK, pushDiscovery{
		Scope:       calendarPushScope(ctx, conn),
		Collections: discoverPush(ctx, pushDAVClient(conn), conn.url, home, calendars),
	})
}

// valid reports whether the subscription has what a browser's push service
// hands out: an https endpoint on the default port, without credentials, on
// the DNS name of a public service.
func (s *pushSubscription) valid() bool {
	endpoint, err := url.Parse(s.Endpoint)
	if err != nil || endpoint.Scheme != "https" || endpoint.User != nil || endpoint.Fragment != "" || endpoint.Opaque != "" ||
		(endpoint.Port() != "" && endpoint.Port() != "443") {
		return false
	}
	s.host = strings.ToLower(endpoint.Hostname())
	if !pushServiceName(s.host) {
		return false
	}
	// The CalDAV server is given the endpoint as checked.
	endpoint.Host = s.host
	s.Endpoint = endpoint.String()
	s.VAPIDKey = pushKey(s.VAPIDKey)
	s.P256DH = pushKey(s.P256DH)
	auth, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(s.Auth, "="))
	if err != nil || len(auth) != 16 || s.VAPIDKey == "" || s.P256DH == "" {
		return false
	}
	s.Auth = base64.RawURLEncoding.EncodeToString(auth)
	return true
}

func (s pushSubscription) registration(expires time.Time) string {
	var endpoint strings.Builder
	_ = xml.EscapeText(&endpoint, []byte(s.Endpoint))
	return `<push-register xmlns="https://bitfire.at/webdav-push" xmlns:D="DAV:">
<subscription><web-push-subscription><push-resource>` + endpoint.String() + `</push-resource>
<content-encoding>aes128gcm</content-encoding><subscription-public-key type="p256dh">` + s.P256DH + `</subscription-public-key>
<auth-secret>` + s.Auth + `</auth-secret></web-push-subscription></subscription>
<trigger><content-update><D:depth>1</D:depth></content-update></trigger>
<expires>` + expires.UTC().Format(http.TimeFormat) + `</expires></push-register>`
}

func (p *plugin) registerCalendarPush(ctx *alps.Context) error {
	var subscription pushSubscription
	if err := ctx.BindJSON(&subscription); err != nil || !subscription.valid() {
		return alps.NewHTTPError(http.StatusBadRequest, "invalid Web Push subscription")
	}
	conn := p.requestConnection(ctx)
	if subscription.Scope != calendarPushScope(ctx, conn) {
		return alps.NewHTTPError(http.StatusConflict, "calendar push account changed")
	}
	if !publicPushHost(ctx.Request.Context(), subscription.host) {
		return alps.NewHTTPError(http.StatusBadRequest, "invalid Web Push subscription")
	}
	_, home, calendars, err := p.clientWithHomeSet(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	client := pushDAVClient(conn)
	expires := time.Now().Add(30 * time.Minute)
	body := subscription.registration(expires)
	topics := []string{}
	for _, collection := range discoverPush(ctx, client, conn.url, home, calendars) {
		if collection.VAPIDKey != subscription.VAPIDKey {
			continue
		}
		request, err := http.NewRequestWithContext(ctx.Request.Context(), http.MethodPost,
			davsave.URL(conn.url, collection.Path), strings.NewReader(body))
		if err != nil {
			continue
		}
		request.Header.Set("Content-Type", "application/xml; charset=utf-8")
		reply, err := client.Do(request)
		if err != nil {
			continue
		}
		_, _ = io.Copy(io.Discard, io.LimitReader(reply.Body, 4096))
		reply.Body.Close()
		if reply.StatusCode != http.StatusCreated && reply.StatusCode != http.StatusNoContent {
			continue
		}
		if expiry, err := http.ParseTime(reply.Header.Get("Expires")); err == nil && expiry.Before(expires) {
			expires = expiry
		}
		topics = append(topics, collection.Topic)
	}
	return ctx.JSON(http.StatusOK, map[string]any{"topics": topics, "expires": expires})
}
