package main

import (
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
)

// The DAV library does not implement schedule-calendar-transp. The test
// account's default calendar supports it, with its two RFC 6638 XML values.
func (b *calendarBackend) serveCalendarProperties(w http.ResponseWriter, r *http.Request, next http.Handler) {
	data, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	r.Body = io.NopCloser(bytes.NewReader(data))
	if !bytes.Contains(data, []byte("schedule-calendar-transp")) {
		if r.Method == "PROPPATCH" {
			b.serveProppatch(w, r)
		} else {
			next.ServeHTTP(w, r)
		}
		return
	}

	if r.Method == "PROPFIND" {
		home, err := b.home(r.Context())
		if err != nil {
			serveDAVError(w, err)
			return
		}
		if r.URL.Path != home || r.Header.Get("Depth") != "1" {
			http.Error(w, "expected the calendar home set", http.StatusBadRequest)
			return
		}
		cals := b.store.calendarsIn(home)
		w.Header().Set("Content-Type", "application/xml; charset=utf-8")
		w.WriteHeader(http.StatusMultiStatus)
		fmt.Fprint(w, xml.Header+`<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">`)
		for _, cal := range cals {
			href := (&url.URL{Path: cal.path}).EscapedPath()
			fmt.Fprint(w, "<D:response><D:href>")
			_ = xml.EscapeText(w, []byte(href))
			fmt.Fprint(w, "</D:href>")
			if cal.freeBusy == "" {
				fmt.Fprint(w, `<D:propstat><D:prop><C:schedule-calendar-transp/></D:prop><D:status>HTTP/1.1 404 Not Found</D:status></D:propstat>`)
			} else {
				fmt.Fprintf(w, `<D:propstat><D:prop><C:schedule-calendar-transp><C:%s/></C:schedule-calendar-transp></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat>`, cal.freeBusy)
			}
			fmt.Fprint(w, "</D:response>")
		}
		fmt.Fprint(w, "</D:multistatus>")
		return
	}

	var patch struct {
		Set struct {
			Prop struct {
				Transparency struct {
					Mode struct{ XMLName xml.Name } `xml:",any"`
				} `xml:"urn:ietf:params:xml:ns:caldav schedule-calendar-transp"`
			} `xml:"DAV: prop"`
		} `xml:"DAV: set"`
	}
	if err := xml.Unmarshal(data, &patch); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	mode := patch.Set.Prop.Transparency.Mode.XMLName
	if mode.Space != "urn:ietf:params:xml:ns:caldav" || (mode.Local != "opaque" && mode.Local != "transparent") {
		http.Error(w, "invalid free/busy mode", http.StatusConflict)
		return
	}
	cal, err := b.GetCalendar(r.Context(), r.URL.Path)
	if err != nil {
		serveDAVError(w, err)
		return
	}
	b.store.mu.Lock()
	c := b.store.calendars[cal.Path]
	if c.freeBusy == "" {
		b.store.mu.Unlock()
		http.Error(w, "free/busy is unavailable", http.StatusForbidden)
		return
	}
	c.freeBusy = mode.Local
	b.store.calendars[cal.Path] = c
	b.store.mu.Unlock()
	w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	w.WriteHeader(http.StatusMultiStatus)
	fmt.Fprint(w, xml.Header+`<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:response><D:href>`)
	_ = xml.EscapeText(w, []byte((&url.URL{Path: cal.Path}).EscapedPath()))
	fmt.Fprint(w, `</D:href><D:propstat><D:prop><C:schedule-calendar-transp/></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`)
}
