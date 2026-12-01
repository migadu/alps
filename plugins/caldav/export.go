package alpscaldav

import (
	"bytes"
	"fmt"
	"maps"
	"mime"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"unicode"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/caldav"
)

func (p *plugin) exportCalendar(ctx *alps.Context) error {
	raw, err := parseObjectPath(ctx.Param("path"))
	if err != nil {
		return err
	}
	client, calendars, _, err := p.clientWithAccessibleCalendars(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	path, err := requireReadableCalendarPath(raw, calendars)
	if err != nil {
		return err
	}
	i := slices.IndexFunc(calendars, func(calendar caldav.Calendar) bool {
		return normalizeDAVPath(calendar.Path) == path
	})
	calendar := calendars[i]
	if !holdsComponent(calendar, ical.CompEvent) {
		return alps.NewHTTPError(http.StatusBadRequest, "this calendar does not hold events")
	}
	objects, err := client.QueryCalendar(ctx.Request.Context(), calendar.Path, &caldav.CalendarQuery{
		CompRequest: caldav.CalendarCompRequest{Name: "VCALENDAR", AllProps: true, AllComps: true},
		CompFilter: caldav.CompFilter{
			Name: "VCALENDAR", Comps: []caldav.CompFilter{{Name: ical.CompEvent}},
		},
	})
	if err != nil {
		return err
	}
	export, err := mergeExportObjects(objects)
	if err != nil {
		return err
	}
	var contents bytes.Buffer
	if err := ical.NewEncoder(&contents).Encode(export); err != nil {
		return err
	}
	name := strings.TrimSpace(strings.Map(func(r rune) rune {
		if r == '/' || r == '\\' || unicode.IsControl(r) {
			return '-'
		}
		return r
	}, calendar.Name))
	if name == "" {
		name = "calendar"
	}
	ctx.Response.Header().Set("Content-Type", "text/calendar; charset=utf-8")
	ctx.Response.Header().Set("Cache-Control", "private, no-store")
	ctx.Response.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name + ".ics"}))
	_, err = ctx.Response.Write(contents.Bytes())
	return err
}

type exportZone struct {
	id   string
	data *ical.Component
}

// A time zone name is scoped to its source object. In the combined file give
// different definitions distinct names and keep references pointing at them.
func mergeExportObjects(objects []caldav.CalendarObject) (*ical.Calendar, error) {
	used, unbound := exportZoneNames(objects)
	var events, zones []*ical.Component
	written := make(map[string][]exportZone)
	next := 0
	for _, object := range objects {
		if object.Data == nil || len(object.Data.Events()) == 0 {
			continue
		}
		aliases := make(map[string]string)
		for _, child := range object.Data.Children {
			if child.Name != ical.CompTimezone {
				continue
			}
			id, err := child.Props.Text(ical.PropTimezoneID)
			if err != nil || id == "" {
				return nil, fmt.Errorf("export calendar: a time zone has no valid TZID")
			}
			known := written[id]
			previous := slices.IndexFunc(known, func(zone exportZone) bool {
				return reflect.DeepEqual(zone.data, child)
			})
			var destination string
			if previous >= 0 {
				destination = known[previous].id
			} else {
				destination = id
				if len(known) != 0 || unbound[id] {
					for used[destination] {
						next++
						destination = fmt.Sprintf("alps-export-zone-%d", next)
					}
				}
				used[destination] = true
				written[id] = append(known, exportZone{id: destination, data: child})
				zone := child
				if id != destination {
					zone = copyTimeZoneRefs(child, map[string]string{id: destination})
					zone.Props.SetText(ical.PropTimezoneID, destination)
				}
				zones = append(zones, zone)
			}
			if earlier, ok := aliases[id]; ok && earlier != destination {
				return nil, fmt.Errorf("export calendar: conflicting time zone definitions within one object")
			}
			aliases[id] = destination
		}
		for _, event := range object.Data.Events() {
			events = append(events, copyTimeZoneRefs(event.Component, aliases))
		}
	}

	out := ical.NewCalendar()
	out.Props.SetText(ical.PropVersion, "2.0")
	out.Props.SetText(ical.PropProductID, "-//migadu//alps//EN")
	out.Children = append(zones, events...)
	return out, nil
}

func exportZoneNames(objects []caldav.CalendarObject) (used, unbound map[string]bool) {
	used, unbound = make(map[string]bool), make(map[string]bool)
	for _, object := range objects {
		if object.Data == nil {
			continue
		}
		definitions := make(map[string]bool)
		for _, child := range object.Data.Children {
			if child.Name == ical.CompTimezone {
				id, _ := child.Props.Text(ical.PropTimezoneID)
				definitions[id], used[id] = true, true
			}
		}
		for _, event := range object.Data.Events() {
			forTimezoneRefs(event.Component, func(id string) {
				used[id] = true
				if !definitions[id] {
					unbound[id] = true
				}
			})
		}
	}
	return used, unbound
}

func forTimezoneRefs(component *ical.Component, visit func(string)) {
	for _, properties := range component.Props {
		for _, prop := range properties {
			if id := prop.Params.Get(ical.ParamTimezoneID); id != "" {
				visit(id)
			}
		}
	}
	for _, child := range component.Children {
		forTimezoneRefs(child, visit)
	}
}

func copyTimeZoneRefs(component *ical.Component, aliases map[string]string) *ical.Component {
	if len(aliases) == 0 {
		return component
	}
	out := ical.NewComponent(component.Name)
	for key, properties := range component.Props {
		copies := slices.Clone(properties)
		for i, prop := range copies {
			if id := prop.Params.Get(ical.ParamTimezoneID); aliases[id] != "" && aliases[id] != id {
				copies[i].Params = maps.Clone(prop.Params)
				copies[i].Params.Set(ical.ParamTimezoneID, aliases[id])
			}
		}
		out.Props[key] = copies
	}
	for _, child := range component.Children {
		out.Children = append(out.Children, copyTimeZoneRefs(child, aliases))
	}
	return out
}
