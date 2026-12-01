package alpscaldav

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav"
)

const scheduleForceSend = "SCHEDULE-FORCE-SEND"

func usesServerScheduling(p *ical.Prop) bool {
	if p == nil {
		return false
	}
	agents := p.Params.Values("SCHEDULE-AGENT")
	return len(agents) == 0 || len(agents) == 1 && strings.EqualFold(agents[0], "SERVER")
}

// For a series with one master the server can generate the series REQUEST
// from that master. Collections with detached or independently edited
// occurrences need per-occurrence scheduling and are left to their editors.
func resendMaster(calendar *ical.Calendar) *ical.Component {
	items := itip.Items(calendar)
	if len(items) != 1 || items[0].Name != ical.CompEvent || items[0].Props.Get(ical.PropRecurrenceID) != nil {
		return nil
	}
	event := items[0]
	if p := event.Props.Get(ical.PropStatus); p != nil && strings.EqualFold(p.Value, "CANCELLED") {
		return nil
	}
	organizers := event.Props[ical.PropOrganizer]
	if len(organizers) != 1 || !usesServerScheduling(&organizers[0]) || len(organizers[0].Params.Values(scheduleForceSend)) != 0 {
		return nil
	}
	for _, attendee := range event.Props[ical.PropAttendee] {
		// A server should have consumed this transient parameter. If it is
		// still stored, another delivery cannot safely preserve it.
		if len(attendee.Params.Values(scheduleForceSend)) != 0 {
			return nil
		}
	}
	return event
}

func resendGuests(master *ical.Component, acct *schedulingAccount) map[string]*ical.Prop {
	attendees := master.Props[ical.PropAttendee]
	guests := make(map[string]*ical.Prop, len(attendees))
	for i := range attendees {
		address := itip.Address(attendees[i].Value)
		if address == "" || acct.owns(address) {
			continue
		}
		if _, duplicate := guests[address]; duplicate || !usesServerScheduling(&attendees[i]) {
			guests[address] = nil
			continue
		}
		guests[address] = &attendees[i]
	}
	return guests
}

// CalDAV servers such as Cyrus send a weak validator for a compressed GET.
// A resend can only use a strong validator for the stored representation.
type resendIdentityTransport struct{ http.RoundTripper }

func (transport resendIdentityTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	request := req.Clone(req.Context())
	request.Header.Set("Accept-Encoding", "identity")
	return transport.RoundTripper.RoundTrip(request)
}

func (p *plugin) resendInvitation(ctx *alps.Context) error {
	var input struct {
		Recipient string `json:"recipient"`
		ETag      string `json:"etag"`
	}
	if err := ctx.BindJSON(&input); err != nil {
		return ctx.RespondBindError(err)
	}
	if !davsave.Strong(input.ETag) {
		return alps.NewHTTPError(http.StatusPreconditionRequired, "an event version is required to resend an invitation")
	}
	objectPath, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	request := ctx.Request.Context()
	client, calendars, _, err := p.clientWithAccessibleCalendars(request, ctx.Session)
	if err != nil {
		return err
	}
	objectPath, err = requireCalendarObjectPath(objectPath, calendars)
	if err != nil {
		return err
	}
	conn := p.requestConnection(ctx)
	identityHTTP := *conn.client
	identityHTTP.Transport = resendIdentityTransport{identityHTTP.Transport}
	identityClient, err := newClient(conn.url, &identityHTTP)
	if err != nil {
		return err
	}
	object, err := identityClient.GetCalendarObject(request, objectPath)
	if err != nil {
		if notFound(err) {
			return errGone
		}
		return fmt.Errorf("failed to get CalDAV event for resending: %w", err)
	}
	if object.ReadOnly {
		return errCalendarReadOnly
	}
	if !davsave.Strong(object.ETag) {
		return alps.NewHTTPError(http.StatusPreconditionRequired, "the calendar server did not provide a strong event version")
	}
	if !davsave.Same(input.ETag, object.ETag) {
		return errChangedElsewhere
	}
	acct := p.scheduling(ctx, client)
	master := resendMaster(object.Data)
	if !acct.server || master == nil {
		return alps.NewHTTPError(http.StatusConflict, "this calendar event does not support resending invitations")
	}
	if meetingOf(master, acct).role != "organizer" {
		return alps.NewHTTPError(http.StatusForbidden, "only the organizer can resend an invitation")
	}
	if ended(object.Data, clock()) {
		return errEventOver
	}
	recipient := strings.ToLower(strings.TrimSpace(input.Recipient))
	if resendGuests(master, acct)[recipient] == nil {
		return alps.NewHTTPError(http.StatusConflict, "this guest does not use the calendar server's scheduling")
	}
	if err := requireResendWriteAccess(request, conn, objectPath); err != nil {
		return err
	}
	calendar := itip.Clone(object.Data)
	attendee := resendGuests(itip.Master(calendar), acct)[recipient]
	attendee.Params.Set(scheduleForceSend, "REQUEST")
	if _, err := p.putCalendar(ctx, client, objectPath, calendar, object.ETag); err != nil {
		return err
	}
	return ctx.JSON(http.StatusOK, map[string]bool{"requested": true})
}

// A GET provides calendar data and a version. PROPFIND can additionally
// reveal an object ACL that is narrower than its collection's privileges.
func requireResendWriteAccess(ctx context.Context, conn *requestConnection, objectPath string) error {
	client, err := webdav.NewClient(conn.client, conn.url.String())
	if err != nil {
		return err
	}
	name := xml.Name{Space: "DAV:", Local: "current-user-privilege-set"}
	props, err := client.DeadProperties(ctx, objectPath, name)
	if err != nil {
		if notFound(err) {
			return errGone
		}
		var denied *webdav.HTTPError
		if errors.As(err, &denied) && denied.Code == http.StatusForbidden {
			return errCalendarReadOnly
		}
		return fmt.Errorf("failed to check the event's CalDAV privileges: %w", err)
	}
	for _, prop := range props {
		if prop.XMLName != name {
			continue
		}
		var permissions struct {
			Privileges []struct {
				All          *struct{} `xml:"DAV: all"`
				Write        *struct{} `xml:"DAV: write"`
				WriteContent *struct{} `xml:"DAV: write-content"`
			} `xml:"DAV: privilege"`
		}
		data := "<permissions>" + string(prop.InnerXML) + "</permissions>"
		if err := xml.Unmarshal([]byte(data), &permissions); err != nil {
			return err
		}
		// Some servers apply ACLs at the collection level and return an empty
		// set for objects. The successful GET already established read access.
		if len(permissions.Privileges) == 0 {
			return nil
		}
		for _, privilege := range permissions.Privileges {
			if privilege.All != nil || privilege.Write != nil || privilege.WriteContent != nil {
				return nil
			}
		}
		return errCalendarReadOnly
	}
	return nil
}
