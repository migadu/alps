package alpscaldav

import (
	"cmp"
	"context"
	"encoding/xml"
	"errors"
	"io"
	"net/http"
	"net/url"
	"path"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

// The reported length describes the whole resource. Ask for only the
// iCalendar fields needed to identify and link to that object.
const calendarStorageQuery = `<C:calendar-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
	<D:prop>
		<D:getcontentlength/>
		<C:calendar-data>
			<C:comp name="VCALENDAR">
				<C:prop name="VERSION"/>
				<C:comp name="VEVENT">
					<C:prop name="UID"/><C:prop name="SUMMARY"/><C:prop name="RECURRENCE-ID"/>
				</C:comp>
			</C:comp>
		</C:calendar-data>
	</D:prop>
	<C:filter><C:comp-filter name="VCALENDAR"><C:comp-filter name="VEVENT"/></C:comp-filter></C:filter>
</C:calendar-query>`

const (
	calendarStorageCount    = 10
	calendarStorageMaxBytes = 8 << 20
	calendarStorageTimeout  = 8 * time.Second
)

type calendarStorageItem struct {
	Path     string `json:"path"`
	UID      string `json:"uid"`
	Summary  string `json:"summary"`
	Calendar string `json:"calendar"`
	Bytes    uint64 `json:"bytes"`
}

type calendarStorageResult struct {
	Items   []calendarStorageItem `json:"items"`
	Partial bool                  `json:"partial"`
}

type calendarStorageResponse struct {
	Href      string `xml:"DAV: href"`
	Propstats []struct {
		Status string `xml:"DAV: status"`
		Prop   struct {
			Length string `xml:"DAV: getcontentlength"`
			Data   string `xml:"urn:ietf:params:xml:ns:caldav calendar-data"`
		} `xml:"DAV: prop"`
	} `xml:"DAV: propstat"`
}

func (p *plugin) largestCalendarItems(ctx *alps.Context) error {
	request, cancel := context.WithTimeout(ctx.Request.Context(), calendarStorageTimeout)
	defer cancel()
	// Without a calendar, the listing covers the user's own calendars. A
	// delegated calendar is scanned only when the request names it.
	selected := ctx.QueryParam("calendar")
	var calendars []caldav.Calendar
	var err error
	if selected == "" {
		_, calendars, err = p.clientWithCalendars(request, ctx.Session)
	} else {
		_, calendars, _, err = p.clientWithAccessibleCalendars(request, ctx.Session)
	}
	if err != nil {
		return err
	}
	if selected != "" {
		cleaned, err := requireReadableCalendarPath(selected, calendars)
		if err != nil {
			return err
		}
		index := slices.IndexFunc(calendars, func(c caldav.Calendar) bool {
			return normalizeDAVPath(c.Path) == cleaned
		})
		calendars = calendars[index : index+1]
	}
	result := calendarStorageResult{Items: make([]calendarStorageItem, 0, calendarStorageCount+1)}
	conn := p.requestConnection(ctx)
	budget := io.LimitedReader{N: calendarStorageMaxBytes}
	for _, calendar := range calendars {
		if !holdsComponent(calendar, ical.CompEvent) {
			continue
		}
		if request.Err() != nil || budget.N == 0 {
			result.Partial = true
			break
		}
		target := davsave.URL(conn.url, normalizeDAVPath(calendar.Path)+"/")
		err := readCalendarStorage(request, conn.client, target, &budget, func(response calendarStorageResponse, base *url.URL) {
			item, ok := sizedCalendarEvent(response, base)
			if !ok || slices.ContainsFunc(result.Items, func(other calendarStorageItem) bool { return other.Path == item.Path }) {
				return
			}
			item.Calendar = calendar.Name
			result.Items = append(result.Items, item)
			slices.SortFunc(result.Items, func(a, b calendarStorageItem) int {
				if a.Bytes != b.Bytes {
					return cmp.Compare(b.Bytes, a.Bytes)
				}
				return cmp.Compare(a.Path, b.Path)
			})
			if len(result.Items) > calendarStorageCount {
				result.Items = result.Items[:calendarStorageCount]
			}
		})
		result.Partial = result.Partial || err != nil
	}
	ctx.Response.Header().Set("Cache-Control", "no-store")
	return ctx.JSON(http.StatusOK, result)
}

func readCalendarStorage(ctx context.Context, client *http.Client, target string, budget *io.LimitedReader, add func(calendarStorageResponse, *url.URL)) error {
	req, err := http.NewRequestWithContext(ctx, "REPORT", target, strings.NewReader(calendarStorageQuery))
	if err != nil {
		return err
	}
	req.Header.Set("Depth", "1")
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMultiStatus {
		return errors.New("CalDAV server didn't list calendar storage: " + resp.Status)
	}

	budget.R = resp.Body
	decoder := xml.NewDecoder(budget)
	for {
		token, err := decoder.Token()
		if err != nil {
			return err
		}
		root, ok := token.(xml.StartElement)
		if !ok {
			continue
		}
		if root.Name != (xml.Name{Space: "DAV:", Local: "multistatus"}) {
			return errors.New("CalDAV calendar storage response is not a multistatus")
		}
		break
	}
	for {
		token, err := decoder.Token()
		if err != nil {
			return err
		}
		switch element := token.(type) {
		case xml.StartElement:
			if element.Name != (xml.Name{Space: "DAV:", Local: "response"}) {
				if err := decoder.Skip(); err != nil {
					return err
				}
				continue
			}
			var response calendarStorageResponse
			if err := decoder.DecodeElement(&response, &element); err != nil {
				return err
			}
			add(response, resp.Request.URL)
		case xml.EndElement:
			return nil
		}
	}
}

func sizedCalendarEvent(response calendarStorageResponse, base *url.URL) (calendarStorageItem, bool) {
	var item calendarStorageItem
	href, err := url.Parse(strings.TrimSpace(response.Href))
	if err != nil || href.Path == "" || href.RawQuery != "" || href.Fragment != "" {
		return item, false
	}
	resolved := base.ResolveReference(href)
	item.Path = normalizeDAVPath(resolved.Path)
	if resolved.Scheme != base.Scheme || resolved.Host != base.Host || path.Dir(item.Path) != normalizeDAVPath(base.Path) {
		return item, false
	}

	var length, data string
	for _, propstat := range response.Propstats {
		if statusLineCode(propstat.Status)/100 != 2 {
			continue
		}
		if propstat.Prop.Length != "" {
			length = propstat.Prop.Length
		}
		if propstat.Prop.Data != "" {
			data = propstat.Prop.Data
		}
	}
	size, err := strconv.ParseUint(strings.TrimSpace(length), 10, 64)
	if err != nil || data == "" {
		return item, false
	}
	calendar, err := ical.NewDecoder(strings.NewReader(data)).Decode()
	if err != nil {
		return item, false
	}
	event := itip.Master(calendar)
	if event == nil || event.Name != ical.CompEvent {
		return item, false
	}
	item.Bytes = size
	item.UID = itip.UID(event)
	item.Summary, _ = event.Props.Text(ical.PropSummary)
	return item, item.UID != ""
}
