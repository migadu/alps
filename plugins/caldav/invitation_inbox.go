package alpscaldav

import (
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"maps"
	"net/http"
	"net/url"
	"path"
	"slices"
	"strings"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-webdav/caldav"
)

const invitationInboxMailLimit = 100

type invitationInboxItem struct {
	Summary    string   `json:"summary"`
	Method     string   `json:"method"`
	Kind       string   `json:"kind"`
	State      string   `json:"state"`
	Source     string   `json:"source"`
	MessageUID string   `json:"messageUid,omitempty"`
	Person     *Person  `json:"person,omitempty"`
	Copy       *CopyRef `json:"copy,omitempty"`
	CanRespond bool     `json:"canRespond,omitempty"`
}

type invitationInboxView struct {
	Items         []invitationInboxItem `json:"items"`
	MailLimited   bool                  `json:"mailLimited,omitempty"`
	MailFailed    bool                  `json:"mailFailed,omitempty"`
	ServerFailed  bool                  `json:"serverFailed,omitempty"`
	CalendarError bool                  `json:"calendarError,omitempty"`
}

type inboxCandidate struct {
	msg        *invitationMessage
	item       *ical.Component
	method     string
	messageUID string // present only for mail
}

func inboxCandidateOf(msg *invitationMessage, messageUID string) inboxCandidate {
	return inboxCandidate{msg, itip.Master(msg.cal), itip.Method(msg.cal), messageUID}
}

// An organizer's requests and cancellations supersede each other. Replies
// have their own history for each attendee. Overrides have a separate history
// from the series and from other instances.
type inboxKey struct {
	kind, uid, organizer, recurrence, replier string
}

func (in inboxCandidate) key() (inboxKey, bool) {
	if in.item == nil || itip.UID(in.item) == "" {
		return inboxKey{}, false
	}
	org := itip.Organizer(in.item)
	if org == nil {
		return inboxKey{}, false
	}
	key := inboxKey{kind: in.item.Name, uid: itip.UID(in.item), organizer: org.Address}
	switch in.method {
	case itip.MethodRequest, itip.MethodCancel:
	case itip.MethodReply:
		a := itip.Attendees(in.item)
		if len(a) != 1 {
			return inboxKey{}, false
		}
		key.replier = a[0].Address
	default:
		return inboxKey{}, false
	}
	if rid := in.item.Props.Get(ical.PropRecurrenceID); rid != nil {
		if instant, allDay, err := itip.Time(in.msg.cal, rid); err == nil {
			key.recurrence = occurrenceKey(instant, allDay, floatingTime(rid))
		} else {
			key.recurrence = rid.Value + "/" + rid.Params.Get(ical.ParamTimezoneID)
		}
	}
	return key, true
}

func (in inboxCandidate) verified() bool {
	if in.messageUID == "" {
		return true // the authenticated scheduling inbox
	}
	inv := invitation{msg: in.msg}
	if in.method == itip.MethodReply {
		attendees := itip.Attendees(in.item)
		return len(attendees) == 1 && inv.vouches(&attendees[0])
	}
	return inv.vouches(itip.Organizer(in.item))
}

// over reports that the inbox leaves an item out whatever the calendar holds:
// a request or a cancellation for an event that has ended. A reply can say
// when its event is only through the copy, and a change to a range of a
// series can still reach occurrences the copy has.
func (in inboxCandidate) over() bool {
	if in.method == itip.MethodReply {
		return false
	}
	if id := in.item.Props.Get(ical.PropRecurrenceID); id != nil && id.Params.Get(ical.ParamRange) != "" {
		return false
	}
	return ended(in.msg.cal, clock())
}

func (in inboxCandidate) takesPrecedence(old inboxCandidate) bool {
	if incoming, previous := in.verified(), old.verified(); incoming != previous {
		return incoming
	}
	if itip.Newer(in.item, old.item) {
		return true
	}
	if itip.Newer(old.item, in.item) {
		return false
	}
	if in.method != old.method {
		return in.method == itip.MethodCancel
	}
	// When transports carry the same revision, use the server's copy. This
	// also prevents applying the associated email update a second time.
	return in.messageUID == "" && old.messageUID != ""
}

func (p *plugin) invitationInbox(ctx *alps.Context) error {
	c, calendars, err := p.clientWithCalendars(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	acct := p.scheduling(ctx, c)
	view := invitationInboxView{Items: []invitationInboxItem{}}
	candidates, limited, err := collectInvitationMail(ctx)
	view.MailLimited, view.MailFailed = limited, err != nil
	if acct.server {
		fromDAV, err := p.collectSchedulingInbox(ctx, c)
		view.ServerFailed = err != nil
		candidates = append(candidates, fromDAV...)
	}

	latest := make(map[inboxKey]inboxCandidate)
	var keys []inboxKey
	for _, entry := range candidates {
		key, ok := entry.key()
		if !ok {
			continue
		}
		old, exists := latest[key]
		if !exists {
			keys = append(keys, key)
		}
		if !exists || entry.takesPrecedence(old) {
			latest[key] = entry
		}
	}
	// The copies of all the items listed are looked for together, which
	// takes a few requests per calendar however many there are.
	type copyKey struct{ kind, uid string }
	var live []inboxKey
	wanted := make(map[string][]string)
	asked := make(map[copyKey]bool)
	for _, key := range keys {
		if latest[key].over() {
			continue
		}
		live = append(live, key)
		if objectKey := (copyKey{key.kind, key.uid}); !asked[objectKey] {
			asked[objectKey] = true
			wanted[key.kind] = append(wanted[key.kind], key.uid)
		}
	}
	copies := make(map[copyKey]*caldav.CalendarObject)
	unread := make(map[copyKey]bool)
	budget := uidQueryBudget
	for _, kind := range slices.Sorted(maps.Keys(wanted)) {
		found, notRead := findCopies(ctx.Request.Context(), c, calendars, kind, wanted[kind], &budget)
		for uid, copy := range found {
			copies[copyKey{kind, uid}] = copy
		}
		for uid := range notRead {
			unread[copyKey{kind, uid}] = true
		}
	}
	for _, key := range live {
		entry := latest[key]
		objectKey := copyKey{key.kind, key.uid}
		// A copy is only known to be missing when every calendar answered.
		if unread[objectKey] {
			view.CalendarError = true
			continue
		}
		inv := &invitation{msg: entry.msg, method: entry.method, item: entry.item, c: c, calendars: calendars, acct: acct, copy: copies[objectKey]}
		inv.inspectCopy(ctx.Request.Context())
		if row, ok := inboxItemFor(inv, entry.messageUID); ok {
			view.Items = append(view.Items, row)
		}
	}
	return ctx.JSON(http.StatusOK, view)
}

func inboxItemFor(inv *invitation, messageUID string) (invitationInboxItem, bool) {
	var row invitationInboxItem
	if inv.ended {
		return row, false
	}
	row = invitationInboxItem{Method: strings.ToLower(inv.method), Kind: kindName(inv.item), State: inv.state, Source: "email", MessageUID: messageUID}
	party := itip.Organizer(inv.item)
	if inv.replier != nil {
		party = inv.replier
	}
	if party != nil {
		person := personOf(*party)
		row.Person = &person
	}
	row.Summary, _ = inv.item.Props.Text(ical.PropSummary)
	if row.Summary == "" && inv.copyItem != nil {
		row.Summary, _ = inv.copyItem.Props.Text(ical.PropSummary)
	}
	switch inv.state {
	case invAnswer:
		if !inv.canAnswer() {
			return row, false
		}
		// A reply recorded in the actual copy settles a matching request.
		if inv.copyItem != nil {
			if attendee := itip.Attendee(inv.copyItem, inv.me); attendee != nil && itip.PartyOf(attendee).Status != itip.NeedsAction {
				return row, false
			}
		}
	case invUpdate, invCancel, invReply:
	case invUnsupported:
		// A guest's answer the user's meeting cannot record is listed as
		// such, not dropped. A scheduling server records answers itself.
		if inv.method != itip.MethodReply || messageUID == "" {
			return row, false
		}
	case invCancelled, invReplied:
		// The scheduling server can already have processed the message by
		// the time it leaves a notification in its inbox.
		if messageUID != "" {
			return row, false
		}
	default:
		return row, false
	}
	if messageUID != "" {
		if inv.method == itip.MethodRequest {
			if inv.copy != nil {
				row.CanRespond = !inv.copy.ReadOnly && davsave.Strong(inv.copy.ETag)
			} else {
				_, err := targetCalendar(inv.calendars, inv.item.Name, "")
				row.CanRespond = err == nil
			}
		}
		return row, true
	}
	row.Source = "server"
	if inv.method == itip.MethodRequest && inv.state == invAnswer && inv.copyItem != nil {
		row.Copy = &CopyRef{Path: inv.copy.Path, CalendarPath: calendarHolding(inv.copy.Path, inv.calendars), ETag: inv.copy.ETag, ReadOnly: inv.copy.ReadOnly}
		org, copyOrg := itip.Organizer(inv.item), itip.Organizer(inv.copyItem)
		row.CanRespond = org != nil && copyOrg != nil && org.Address == copyOrg.Address &&
			davsave.Strong(inv.copy.ETag) && !inv.copy.ReadOnly && inv.item.Props.Get(ical.PropRecurrenceID) == nil
	}
	return row, true
}

func collectInvitationMail(ctx *alps.Context) ([]inboxCandidate, bool, error) {
	var candidates []inboxCandidate
	var limited bool
	err := ctx.Session.DoMailWithContext(ctx.Request.Context(), func(mp provider.MailProvider) error {
		const mailbox = "INBOX"
		messages, page, err := mp.ListMessages(mailbox, "desc", 0, invitationInboxMailLimit)
		if err != nil {
			return err
		}
		var recent []provider.Message
		for _, message := range messages {
			recent = append(recent, message)
			for i := len(message.SubMessages) - 1; i >= 0 && len(recent) <= invitationInboxMailLimit; i-- {
				recent = append(recent, message.SubMessages[i])
			}
			if len(recent) > invitationInboxMailLimit {
				break
			}
		}
		limited = page.Total > len(messages) || len(recent) > invitationInboxMailLimit
		candidates = nil
		for _, message := range recent[:min(len(recent), invitationInboxMailLimit)] {
			if err := ctx.Request.Context().Err(); err != nil {
				return err
			}
			if message.ID == nil || slices.Contains(message.Flags, provider.FlagDeleted) ||
				(message.BodyStructure != nil && len(calendarParts(message.BodyStructure)) == 0) {
				continue
			}
			msg, err := readInvitationMail(mp, mailbox, message.ID)
			if errors.Is(err, errNoInvitation) {
				continue
			}
			if err != nil {
				return err
			}
			candidates = append(candidates, inboxCandidateOf(msg, message.ID.String()))
		}
		return nil
	})
	return candidates, limited, err
}

func (p *plugin) collectSchedulingInbox(ctx *alps.Context, c *caldav.Client) ([]inboxCandidate, error) {
	inbox, err := p.schedulingInboxPath(ctx, c)
	if err != nil || inbox == "" {
		return nil, err
	}
	objects, err := c.QueryCalendar(ctx.Request.Context(), inbox, &caldav.CalendarQuery{
		CompRequest: caldav.CalendarCompRequest{Name: "VCALENDAR", AllProps: true, AllComps: true},
		CompFilter:  caldav.CompFilter{Name: "VCALENDAR"},
	})
	var candidates []inboxCandidate
	for _, co := range objects {
		if co.Data != nil && path.Dir(path.Clean(co.Path)) == path.Clean(inbox) {
			candidates = append(candidates, inboxCandidateOf(&invitationMessage{cal: co.Data}, ""))
		}
	}
	return candidates, err
}

func (p *plugin) schedulingInboxPath(ctx *alps.Context, c *caldav.Client) (string, error) {
	principal, err := c.FindCurrentUserPrincipal(ctx.Request.Context())
	if err != nil {
		return "", err
	}
	base := p.requestConnection(ctx).url
	const body = `<D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:prop><C:schedule-inbox-URL/></D:prop></D:propfind>`
	req, err := http.NewRequestWithContext(ctx.Request.Context(), "PROPFIND", davsave.URL(base, principal), strings.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Depth", "0")
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	resp, err := p.httpClient(ctx).Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMultiStatus {
		return "", fmt.Errorf("cannot locate the scheduling inbox: %s", resp.Status)
	}
	var result struct {
		XMLName   xml.Name `xml:"DAV: multistatus"`
		Responses []struct {
			Href      string `xml:"DAV: href"`
			Propstats []struct {
				Status string `xml:"DAV: status"`
				Prop   struct {
					Inbox struct {
						Href string `xml:"DAV: href"`
					} `xml:"urn:ietf:params:xml:ns:caldav schedule-inbox-URL"`
				} `xml:"DAV: prop"`
			} `xml:"DAV: propstat"`
		} `xml:"DAV: response"`
	}
	if err := xml.NewDecoder(io.LimitReader(resp.Body, 256<<10)).Decode(&result); err != nil {
		return "", err
	}
	for _, response := range result.Responses {
		returnedPrincipal, err := url.Parse(strings.TrimSpace(response.Href))
		if err != nil || path.Clean(returnedPrincipal.Path) != path.Clean(principal) {
			continue
		}
		for _, stat := range response.Propstats {
			code := statusLineCode(stat.Status)
			if code != http.StatusNotFound && code/100 != 2 {
				return "", fmt.Errorf("cannot locate the scheduling inbox: %s", stat.Status)
			}
			hrefString := strings.TrimSpace(stat.Prop.Inbox.Href)
			if code/100 != 2 || hrefString == "" {
				continue
			}
			href, err := url.Parse(hrefString)
			if err != nil {
				return "", err
			}
			target := req.URL.ResolveReference(href)
			if !strings.EqualFold(target.Host, base.Host) || target.Scheme != base.Scheme || target.User != nil ||
				target.RawQuery != "" || target.Fragment != "" || target.Path == "" || path.Clean(target.Path) == "/" {
				return "", errors.New("invalid scheduling inbox path")
			}
			return target.Path, nil
		}
	}
	return "", nil
}
