package alpscaldav

import (
	"context"
	"crypto/sha256"
	"encoding/xml"
	"errors"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav"
	"github.com/migadu/go-webdav/caldav"
)

var calendarOrderName = xml.Name{Space: "http://apple.com/ns/ical/", Local: "calendar-order"}

const calendarOrderQuery = `<D:propfind xmlns:D="DAV:" xmlns:A="http://apple.com/ns/ical/"><D:prop><A:calendar-order/></D:prop></D:propfind>`

type calendarOrderResponse struct {
	Href      string `xml:"DAV: href"`
	Propstats []struct {
		Status string `xml:"DAV: status"`
		Prop   struct {
			Order *string `xml:"http://apple.com/ns/ical/ calendar-order"`
		} `xml:"DAV: prop"`
	} `xml:"DAV: propstat"`
}

func (p *plugin) calendarOrderLock(conn *requestConnection) *sync.Mutex {
	hash := sha256.Sum256([]byte(conn.cacheKey))
	return &p.calendarOrderLocks[int(hash[0])%len(p.calendarOrderLocks)]
}

// go-webdav's calendar listing doesn't request Apple's optional order
// property. One depth-one query reads it for the whole home.
func readCalendarRanks(ctx context.Context, conn *requestConnection, home string) (map[string]string, error) {
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	target := *conn.url
	target.Path = resolveDAVPath(conn.url, home)
	req, err := http.NewRequestWithContext(ctx, "PROPFIND", target.String(), strings.NewReader(calendarOrderQuery))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Depth", "1")
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := conn.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMultiStatus {
		return nil, errors.New("CalDAV server didn't list calendar order: " + resp.Status)
	}
	var listing struct {
		XMLName   xml.Name                `xml:"DAV: multistatus"`
		Responses []calendarOrderResponse `xml:"DAV: response"`
	}
	if err := xml.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&listing); err != nil {
		return nil, err
	}
	ranks := make(map[string]string)
	for _, resource := range listing.Responses {
		href, err := url.Parse(resource.Href)
		if err != nil || href.Path == "" {
			continue
		}
		for _, propstat := range resource.Propstats {
			if propstat.Prop.Order != nil && statusLineCode(propstat.Status)/100 == 2 {
				path := resp.Request.URL.ResolveReference(href).Path
				ranks[normalizeDAVPath(path)] = *propstat.Prop.Order
			}
		}
	}
	return ranks, nil
}

func orderListedCalendars(calendars []caldav.Calendar, ranks map[string]string) {
	orders := make(map[string]int)
	for path, value := range ranks {
		if rank, err := strconv.Atoi(strings.TrimSpace(value)); err == nil {
			orders[path] = rank
		}
	}
	slices.SortStableFunc(calendars, func(a, b caldav.Calendar) int {
		aRank, aRanked := orders[normalizeDAVPath(a.Path)]
		bRank, bRanked := orders[normalizeDAVPath(b.Path)]
		switch {
		case !aRanked && bRanked, aRanked && bRanked && aRank > bRank:
			return 1
		case aRanked && !bRanked, aRanked && bRanked && aRank < bRank:
			return -1
		default:
			return 0
		}
	})
}

func (p *plugin) calendarOrder(ctx *alps.Context) error {
	var req struct {
		Paths []string `json:"paths"`
	}
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	_, home, calendars, err := p.clientWithHomeSet(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	// The Calendar tab orders event calendars, including collections that
	// accept both types. Each submitted path must be one of those returned
	// by the DAV server. Send the trusted collection href in every write.
	eventCalendars := make(map[string]caldav.Calendar)
	for _, calendar := range calendars {
		components := calendar.SupportedComponentSet
		if len(components) == 0 || slices.ContainsFunc(components, func(component string) bool {
			return strings.EqualFold(component, "VEVENT")
		}) {
			eventCalendars[normalizeDAVPath(calendar.Path)] = calendar
		}
	}
	if len(req.Paths) < 2 || len(req.Paths) != len(eventCalendars) {
		return alps.NewHTTPError(http.StatusConflict, "calendar list changed")
	}
	ordered := make([]caldav.Calendar, 0, len(req.Paths))
	for _, requested := range req.Paths {
		path := normalizeDAVPath(requested)
		calendar, found := eventCalendars[path]
		if !found {
			return alps.NewHTTPError(http.StatusConflict, "calendar list changed")
		}
		ordered = append(ordered, calendar)
		delete(eventCalendars, path)
	}

	conn := p.requestConnection(ctx)
	return ctx.JSON(http.StatusOK, map[string]bool{
		"persisted": p.writeCalendarOrder(ctx.Request.Context(), conn, home, ordered),
	})
}

func (p *plugin) writeCalendarOrder(ctx context.Context, conn *requestConnection, home string, ordered []caldav.Calendar) bool {
	lock := p.calendarOrderLock(conn)
	lock.Lock()
	defer lock.Unlock()

	oldRanks, err := readCalendarRanks(ctx, conn, home)
	if err != nil {
		return false
	}
	client, err := webdav.NewClient(conn.client, conn.url.String())
	if err != nil {
		return false
	}
	for i, calendar := range ordered {
		if calendar.ReadOnly && oldRanks[normalizeDAVPath(calendar.Path)] != strconv.Itoa(i) {
			return false
		}
	}
	type change struct {
		path  string
		value string
	}
	var changed []change
	for i, calendar := range ordered {
		rank := strconv.Itoa(i)
		if oldRanks[normalizeDAVPath(calendar.Path)] == rank {
			continue
		}
		changed = append(changed, change{calendar.Path, rank})
		if err := patchCalendarRank(ctx, client, calendar.Path, rank, false); err != nil {
			// A connection error can arrive after the server applied the write.
			// Read it back before deciding whether that rank needs restoration.
			break
		}
	}
	finalRanks, err := readCalendarRanks(ctx, conn, home)
	if err == nil {
		persisted := true
		for i, calendar := range ordered {
			if finalRanks[normalizeDAVPath(calendar.Path)] != strconv.Itoa(i) {
				persisted = false
				break
			}
		}
		if persisted {
			return true
		}
	}

	// A property write is atomic for one collection. If subsequent writes
	// failed, restore earlier changes before handing the order to settings.
	rollback, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
	defer cancel()
	for i := len(changed) - 1; i >= 0; i-- {
		path, rank := changed[i].path, changed[i].value
		key := normalizeDAVPath(path)
		// If we've observed another client's value, leave it in place.
		if err == nil && finalRanks[key] != rank {
			continue
		}
		old, present := oldRanks[key]
		_ = patchCalendarRank(rollback, client, path, old, !present)
	}
	return false
}

func patchCalendarRank(ctx context.Context, client *webdav.Client, path, value string, remove bool) error {
	return client.PatchDeadProperties(ctx, path, []webdav.DeadPropertyPatch{{
		Remove: remove,
		Property: webdav.DeadProperty{
			XMLName:  calendarOrderName,
			InnerXML: []byte(xmlEscape(value)),
		},
	}})
}
