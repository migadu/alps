package alpscaldav

import (
	"bytes"
	"context"
	"encoding/xml"
	"io"
	"net/http"
	"net/mail"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/google/uuid"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
)

type availabilityRange struct {
	Start time.Time `json:"start"`
	End   time.Time `json:"end"`
}

type guestAvailability struct {
	Email  string              `json:"email"`
	Status string              `json:"status"`
	Busy   []availabilityRange `json:"busy,omitempty"`
}

type availabilityResult struct {
	Status string              `json:"status"`
	Guests []guestAvailability `json:"guests,omitempty"`
}

func (p *plugin) guestAvailability(ctx *alps.Context) error {
	var req struct {
		Start     string   `json:"start"`
		End       string   `json:"end"`
		TimeZone  string   `json:"timeZone,omitempty"`
		Attendees []Person `json:"attendees"`
	}
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	var start, end time.Time
	var err error
	if req.TimeZone != "" {
		start, end, err = newEventTimes(eventRequest{
			EventData: EventData{Start: req.Start, End: req.End},
			TimeZone:  req.TimeZone,
		})
		if err != nil {
			return err
		}
	} else {
		start, err = time.Parse(time.RFC3339, req.Start)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, "availability requires a positive time range")
		}
		end, err = time.Parse(time.RFC3339, req.End)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, "availability requires a positive time range")
		}
	}
	if start.IsZero() || !start.Before(end) {
		return alps.NewHTTPError(http.StatusBadRequest, "availability requires a positive time range")
	}
	parties, err := partiesOf(req.Attendees)
	if err != nil {
		return err
	}
	if len(parties) == 0 {
		return alps.NewHTTPError(http.StatusBadRequest, "availability requires at least one guest")
	}
	seen := make(map[string]struct{}, len(parties))
	guests := make([]string, 0, len(parties))
	for _, party := range parties {
		if _, ok := seen[party.Address]; !ok {
			guests = append(guests, party.Address)
			seen[party.Address] = struct{}{}
		}
	}
	return ctx.JSON(http.StatusOK, p.queryAvailability(ctx, availabilityRange{Start: start.UTC(), End: end.UTC()}, guests))
}

func availabilityStatus(code int) string {
	switch code {
	case http.StatusUnauthorized, http.StatusForbidden:
		return "restricted"
	case http.StatusNotFound, http.StatusMethodNotAllowed, http.StatusNotImplemented:
		return "unsupported"
	default:
		return "unavailable"
	}
}

type availabilityHrefs struct {
	Hrefs []string `xml:"DAV: href"`
}

// discoverAvailability reads the signed-in principal's Outbox and eligible
// organizer addresses in the same authenticated request (RFC 6638 §2.1.1).
func discoverAvailability(ctx context.Context, client *http.Client, principal *url.URL, sessionAddress string) (string, string, string) {
	const body = `<D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:prop><C:schedule-outbox-URL/><C:calendar-user-address-set/></D:prop></D:propfind>`
	req, err := http.NewRequestWithContext(ctx, "PROPFIND", principal.String(), strings.NewReader(body))
	if err != nil {
		return "", "", "unavailable"
	}
	req.Header.Set("Depth", "0")
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := client.Do(req)
	if err != nil {
		return "", "", "unavailable"
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMultiStatus {
		return "", "", availabilityStatus(resp.StatusCode)
	}
	var props struct {
		XMLName   xml.Name `xml:"DAV: multistatus"`
		Responses []struct {
			Href  string `xml:"DAV: href"`
			Stats []struct {
				Status string `xml:"DAV: status"`
				Props  struct {
					Outbox    *availabilityHrefs `xml:"urn:ietf:params:xml:ns:caldav schedule-outbox-URL"`
					Addresses availabilityHrefs  `xml:"urn:ietf:params:xml:ns:caldav calendar-user-address-set"`
				} `xml:"DAV: prop"`
			} `xml:"DAV: propstat"`
		} `xml:"DAV: response"`
	}
	if err := xml.NewDecoder(io.LimitReader(resp.Body, 256<<10)).Decode(&props); err != nil {
		return "", "", "unavailable"
	}
	var outbox, organizer string
	outboxStatus := "unsupported"
	for _, response := range props.Responses {
		at := sameAvailabilityOrigin(principal, response.Href)
		if at == nil || strings.TrimRight(at.Path, "/") != strings.TrimRight(principal.Path, "/") {
			continue
		}
		for _, prop := range response.Stats {
			fields := strings.Fields(prop.Status)
			if len(fields) < 2 {
				continue
			}
			code, _ := strconv.Atoi(fields[1])
			if code != http.StatusOK {
				if prop.Props.Outbox != nil {
					outboxStatus = availabilityStatus(code)
				}
				continue
			}
			if prop.Props.Outbox != nil && len(prop.Props.Outbox.Hrefs) == 1 {
				target := sameAvailabilityOrigin(principal, prop.Props.Outbox.Hrefs[0])
				if target != nil && target.Path != principal.Path {
					outbox = target.String()
				}
			}
			for _, href := range prop.Props.Addresses.Hrefs {
				if address := availabilityAddress(href); address != "" && (organizer == "" || strings.EqualFold(address, sessionAddress)) {
					organizer = address
				}
			}
		}
	}
	if outbox == "" {
		return "", "", outboxStatus
	}
	if organizer == "" {
		return "", "", "unsupported"
	}
	return outbox, organizer, "ok"
}

func sameAvailabilityOrigin(base *url.URL, href string) *url.URL {
	if strings.TrimSpace(href) == "" {
		return nil
	}
	target, err := base.Parse(strings.TrimSpace(href))
	if err != nil || !strings.EqualFold(target.Hostname(), base.Hostname()) || target.Scheme != base.Scheme ||
		target.User != nil || target.Fragment != "" || target.RawQuery != "" {
		return nil
	}
	port := func(u *url.URL) string {
		if p := u.Port(); p != "" {
			return p
		}
		if u.Scheme == "http" {
			return "80"
		}
		return "443"
	}
	if port(target) != port(base) {
		return nil
	}
	return target
}

func availabilityAddress(href string) string {
	u, err := url.Parse(strings.TrimSpace(href))
	if err != nil || !strings.EqualFold(u.Scheme, "mailto") || u.RawQuery != "" || u.Fragment != "" {
		return ""
	}
	addr, err := url.PathUnescape(u.Opaque)
	if err != nil {
		return ""
	}
	parsed, err := mail.ParseAddress(addr)
	if err != nil || parsed.Address != addr || strings.ContainsAny(addr, " \r\n") {
		return ""
	}
	return strings.ToLower(addr)
}

func (p *plugin) queryAvailability(ctx *alps.Context, window availabilityRange, guests []string) availabilityResult {
	request := ctx.Request.Context()
	conn := p.requestConnection(ctx)
	client := *conn.client
	// The discovered Outbox receives only its own connection's query.
	client.CheckRedirect = func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }
	c, err := newClient(conn.url, &client)
	if err != nil {
		return availabilityResult{Status: "unavailable"}
	}
	principalPath, err := c.FindCurrentUserPrincipal(request)
	if err != nil {
		return availabilityResult{Status: "unavailable"}
	}
	base := *conn.url
	base.User = nil
	principal, err := url.Parse(davsave.URL(&base, principalPath))
	if err != nil {
		return availabilityResult{Status: "unavailable"}
	}
	outbox, organizer, status := discoverAvailability(request, &client, principal, ctx.Session.Address())
	if status != "ok" {
		return availabilityResult{Status: status}
	}

	uid := uuid.NewString()
	cal := ical.NewCalendar()
	cal.Props.SetText(ical.PropProductID, "-//migadu//alps//EN")
	cal.Props.SetText(ical.PropVersion, "2.0")
	cal.Props.SetText(ical.PropMethod, "REQUEST")
	freebusy := ical.NewComponent(ical.CompFreeBusy)
	freebusy.Props.SetText(ical.PropUID, uid)
	freebusy.Props.SetDateTime(ical.PropDateTimeStamp, clock().UTC())
	freebusy.Props.SetDateTime(ical.PropDateTimeStart, window.Start.UTC())
	freebusy.Props.SetDateTime(ical.PropDateTimeEnd, window.End.UTC())
	freebusy.Props.Set(&ical.Prop{Name: ical.PropOrganizer, Value: "mailto:" + url.PathEscape(organizer)})
	for _, guest := range guests {
		freebusy.Props.Add(&ical.Prop{Name: ical.PropAttendee, Value: "mailto:" + url.PathEscape(guest)})
	}
	cal.Children = append(cal.Children, freebusy)
	var body bytes.Buffer
	if err := ical.NewEncoder(&body).Encode(cal); err != nil {
		return availabilityResult{Status: "unavailable"}
	}
	req, err := http.NewRequestWithContext(request, http.MethodPost, outbox, &body)
	if err != nil {
		return availabilityResult{Status: "unavailable"}
	}
	req.Header.Set("Content-Type", "text/calendar; charset=utf-8")
	resp, err := client.Do(req)
	if err != nil {
		return availabilityResult{Status: "unavailable"}
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return availabilityResult{Status: availabilityStatus(resp.StatusCode)}
	}
	return decodeAvailability(resp.Body, uid, organizer, window, guests)
}

type availabilityReply struct {
	Recipient struct {
		Href string `xml:"DAV: href"`
	} `xml:"urn:ietf:params:xml:ns:caldav recipient"`
	Status string `xml:"urn:ietf:params:xml:ns:caldav request-status"`
	Data   string `xml:"urn:ietf:params:xml:ns:caldav calendar-data"`
}

func decodeAvailability(body io.Reader, uid, organizer string, window availabilityRange, guests []string) availabilityResult {
	var data struct {
		XMLName xml.Name            `xml:"urn:ietf:params:xml:ns:caldav schedule-response"`
		Replies []availabilityReply `xml:"urn:ietf:params:xml:ns:caldav response"`
	}
	if err := xml.NewDecoder(io.LimitReader(body, 2<<20)).Decode(&data); err != nil {
		return availabilityResult{Status: "unavailable"}
	}
	replies := make(map[string][]availabilityReply)
	for _, reply := range data.Replies {
		address := availabilityAddress(reply.Recipient.Href)
		replies[address] = append(replies[address], reply)
	}
	result := availabilityResult{Status: "ok", Guests: make([]guestAvailability, 0, len(guests))}
	for _, guest := range guests {
		status := guestAvailability{Email: guest, Status: "unavailable"}
		if reply := replies[guest]; len(reply) == 1 {
			status.Status = availabilityRequestStatus(reply[0].Status)
			if status.Status == "ok" {
				status.Busy, status.Status = busyPeriods(reply[0].Data, uid, organizer, guest, window)
			}
		}
		result.Guests = append(result.Guests, status)
	}
	return result
}

func availabilityRequestStatus(value string) string {
	code, _, _ := strings.Cut(value, ";")
	switch strings.TrimSpace(code) {
	case "2.0":
		return "ok"
	case "3.8":
		return "restricted"
	default:
		return "unavailable"
	}
}

const utcCalendarTime = "20060102T150405Z"

func busyPeriods(data, uid, organizer, guest string, window availabilityRange) ([]availabilityRange, string) {
	cal, err := ical.NewDecoder(strings.NewReader(strings.TrimSpace(data))).Decode()
	if err != nil || len(cal.Children) != 1 {
		return nil, "unavailable"
	}
	method, _ := cal.Props.Text(ical.PropMethod)
	item := cal.Children[0]
	if method != "REPLY" || item.Name != ical.CompFreeBusy || itip.UID(item) != uid {
		return nil, "unavailable"
	}
	from, to := item.Props.Get(ical.PropOrganizer), item.Props.Values(ical.PropAttendee)
	if from == nil || availabilityAddress(from.Value) != organizer || len(to) != 1 || availabilityAddress(to[0].Value) != guest {
		return nil, "unavailable"
	}
	for _, prop := range item.Props.Values(ical.PropRequestStatus) {
		if status := availabilityRequestStatus(prop.Value); status != "ok" {
			return nil, status
		}
	}
	start, end, _, ok := itemTimes(cal, item)
	if !ok || start.After(window.Start) || end.Before(window.End) {
		return nil, "unavailable"
	}
	var periods []availabilityRange
	for _, prop := range item.Props.Values(ical.PropFreeBusy) {
		if strings.EqualFold(prop.Params.Get("FBTYPE"), "FREE") {
			continue
		}
		for _, value := range strings.Split(prop.Value, ",") {
			period, ok := availabilityPeriod(value)
			if !ok {
				return nil, "unavailable"
			}
			if period.Start.Before(window.Start) {
				period.Start = window.Start
			}
			if period.End.After(window.End) {
				period.End = window.End
			}
			if period.Start.Before(period.End) {
				periods = append(periods, period)
			}
		}
	}
	if len(periods) == 0 {
		return nil, "free"
	}
	slices.SortFunc(periods, func(a, b availabilityRange) int { return a.Start.Compare(b.Start) })
	return periods, "busy"
}

func availabilityPeriod(value string) (availabilityRange, bool) {
	first, last, ok := strings.Cut(strings.TrimSpace(value), "/")
	start, err := time.Parse(utcCalendarTime, first)
	if !ok || err != nil {
		return availabilityRange{}, false
	}
	end, err := time.Parse(utcCalendarTime, last)
	if strings.HasPrefix(last, "P") {
		prop := ical.Prop{Name: ical.PropDuration, Value: last}
		var duration time.Duration
		duration, err = prop.Duration()
		end = start.Add(duration)
	}
	return availabilityRange{Start: start, End: end}, err == nil && start.Before(end)
}
