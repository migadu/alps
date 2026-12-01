package alpscaldav

import (
	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/caldav"
)

func (p *plugin) editInvitedSeriesDetails(ctx *alps.Context, client *caldav.Client, co *caldav.CalendarObject, master *ical.Component, req eventRequest, acct *schedulingAccount) error {
	// The organizer controls the guests, as for a single invitation.
	req.Attendees = nil
	req.Floating = !req.AllDay && floatingTime(master.Props.Get(ical.PropDateTimeStart))
	start, end, err := eventEditorTimes(req)
	if err != nil {
		return err
	}
	event := &ical.Event{Component: master}
	if err := checkSeriesAnchor(co.Data, event, start, end, req); err != nil {
		return err
	}
	// Keep the stored time properties and the organizer's DTSTAMP. The stamp
	// orders incoming iTIP messages that have the same SEQUENCE.
	if err := applyEventDetails(event, req); err != nil {
		return err
	}
	return p.saveOccurrence(ctx, client, co, acct, nil, "", req.Lang)
}
