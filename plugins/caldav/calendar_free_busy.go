package alpscaldav

import (
	"encoding/xml"
	"errors"
	"fmt"
	"net/http"
	"slices"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav"
	"github.com/migadu/go-webdav/caldav"
)

const caldavPropertyNamespace = "urn:ietf:params:xml:ns:caldav"

var scheduleCalendarTransparency = xml.Name{Space: caldavPropertyNamespace, Local: "schedule-calendar-transp"}

func (p *plugin) updateCalendarFreeBusy(ctx *alps.Context) error {
	var request struct {
		IncludeInFreeBusy *bool `json:"includeInFreeBusy"`
	}
	if err := ctx.BindJSON(&request); err != nil {
		return ctx.RespondBindError(err)
	}
	if request.IncludeInFreeBusy == nil {
		return alps.NewHTTPError(http.StatusBadRequest, "includeInFreeBusy is required")
	}
	path, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	requestContext := ctx.Request.Context()
	_, home, calendars, err := p.clientWithHomeSet(requestContext, ctx.Session)
	if err != nil {
		return err
	}
	path, err = requireCalendarPath(path, calendars)
	if err != nil {
		return err
	}
	index := slices.IndexFunc(calendars, func(calendar caldav.Calendar) bool {
		return normalizeDAVPath(calendar.Path) == path
	})
	calendar := calendars[index]

	conn := p.requestConnection(ctx)
	properties, err := readCalendarProperties(requestContext, conn, home)
	if err != nil {
		return alps.NewHTTPError(http.StatusBadGateway, err.Error())
	}
	current, supported := properties.freeBusy[path]
	if !supported {
		return alps.NewHTTPError(http.StatusConflict, "calendar_free_busy_unavailable")
	}
	want := *request.IncludeInFreeBusy
	if current != want {
		client, err := webdav.NewClient(conn.client, conn.url.String())
		if err != nil {
			return err
		}
		mode := "transparent"
		if want {
			mode = "opaque"
		}
		err = client.PatchDeadProperties(requestContext, calendar.Path, []webdav.DeadPropertyPatch{{
			Property: webdav.DeadProperty{
				XMLName:  scheduleCalendarTransparency,
				InnerXML: []byte(fmt.Sprintf(`<%s xmlns="%s"/>`, mode, caldavPropertyNamespace)),
			},
		}})
		var status *webdav.HTTPError
		if errors.As(err, &status) {
			return alps.NewHTTPError(refusalStatus(status.Code), status.Error())
		}
		if err != nil {
			return alps.NewHTTPError(http.StatusBadGateway, err.Error())
		}
		props, readErr := readCalendarProperties(requestContext, conn, home)
		actual, known := props.freeBusy[path]
		if readErr != nil || !known || actual != want {
			return alps.NewHTTPError(http.StatusBadGateway, "CalDAV server did not confirm the free/busy setting")
		}
	}
	return ctx.JSON(http.StatusOK, map[string]bool{"includeInFreeBusy": want})
}
