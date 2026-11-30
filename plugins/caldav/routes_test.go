package alpscaldav

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
	"github.com/migadu/go-webdav/caldav"
)

func TestResolveDAVPath(t *testing.T) {
	cases := []struct {
		name     string
		basePath string
		href     string
		want     string
	}{
		{"root base, absolute href", "/", "/dav/calendars/u/c/", "/dav/calendars/u/c/"},
		{"non-root base does not double-prefix", "/dav/", "/dav/calendars/u/c/", "/dav/calendars/u/c/"},
		// path.Join cleans the trailing slash; the handler re-adds it afterward.
		{"relative href joins onto base", "/dav/", "sub/c/", "/dav/sub/c"},
		{"full URL href uses its path", "/dav/", "https://dav.example.com/dav/calendars/u/c/", "/dav/calendars/u/c/"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			base := &url.URL{Scheme: "https", Host: "dav.example.com", Path: tc.basePath}
			if got := resolveDAVPath(base, tc.href); got != tc.want {
				t.Errorf("resolveDAVPath(%q, %q) = %q, want %q", tc.basePath, tc.href, got, tc.want)
			}
		})
	}
}

func TestXMLEscape(t *testing.T) {
	cases := map[string]string{
		"Me & You":                  "Me &amp; You",
		"<script>alert(1)</script>": "&lt;script&gt;alert(1)&lt;/script&gt;",
		"plain":                     "plain",
		`a"b`:                       "a&#34;b",
	}
	for in, want := range cases {
		if got := xmlEscape(in); got != want {
			t.Errorf("xmlEscape(%q) = %q, want %q", in, got, want)
		}
	}
}

func calendarObjectOf(event *ical.Event) *caldav.CalendarObject {
	cal := ical.NewCalendar()
	cal.Children = append(cal.Children, event.Component)
	return &caldav.CalendarObject{Data: cal}
}

func extractEventData(co *caldav.CalendarObject) (EventData, error) {
	master := itip.Master(co.Data)
	if master == nil || master.Name != ical.CompEvent {
		return EventData{}, fmt.Errorf("no event in calendar object")
	}
	return eventDataFor(co, master), nil
}

// All-day events are written as DATE values and reported with an explicit
// allDay, rather than stored as UTC-midnight DATE-TIMEs for the client to
// recognise by their suffix.
func TestAllDayEvents(t *testing.T) {
	day := time.Date(2024, 9, 8, 0, 0, 0, 0, time.UTC)
	next := day.AddDate(0, 0, 1)

	t.Run("written as dates and read back as all-day", func(t *testing.T) {
		event := ical.NewEvent()
		if err := setEventTimes(nil, event, day, next, true); err != nil {
			t.Fatal(err)
		}

		start := event.Props.Get(ical.PropDateTimeStart)
		if start.Value != "20240908" || start.ValueType() != ical.ValueDate {
			t.Fatalf("DTSTART = %q (%s), want the DATE 20240908", start.Value, start.ValueType())
		}
		if end := event.Props.Get(ical.PropDateTimeEnd); end.Value != "20240909" {
			t.Fatalf("DTEND = %q, want the exclusive DATE 20240909", end.Value)
		}

		data, err := extractEventData(calendarObjectOf(event))
		if err != nil {
			t.Fatal(err)
		}
		if !data.AllDay || data.Start != "2024-09-08T00:00:00Z" || data.End != "2024-09-09T00:00:00Z" {
			t.Fatalf("got allDay=%v %s..%s", data.AllDay, data.Start, data.End)
		}
	})

	t.Run("switching back to timed drops the DATE type", func(t *testing.T) {
		event := ical.NewEvent()
		if err := setEventTimes(nil, event, day, next, true); err != nil {
			t.Fatal(err)
		}
		if err := setEventTimes(nil, event, day.Add(10*time.Hour), day.Add(11*time.Hour), false); err != nil {
			t.Fatal(err)
		}

		if start := event.Props.Get(ical.PropDateTimeStart); start.Value != "20240908T100000Z" || start.ValueType() == ical.ValueDate {
			t.Fatalf("DTSTART = %q (%s), want a UTC DATE-TIME", start.Value, start.ValueType())
		}
		data, err := extractEventData(calendarObjectOf(event))
		if err != nil {
			t.Fatal(err)
		}
		if data.AllDay {
			t.Fatal("a 10:00-11:00 event was reported as all-day")
		}
	})

	t.Run("a date with no DTEND lasts one day", func(t *testing.T) {
		event := ical.NewEvent()
		event.Props.SetDate(ical.PropDateTimeStart, day)

		data, err := extractEventData(calendarObjectOf(event))
		if err != nil {
			t.Fatal(err)
		}
		if !data.AllDay || data.End != "2024-09-09T00:00:00Z" {
			t.Fatalf("got allDay=%v end=%s", data.AllDay, data.End)
		}
	})

	t.Run("one that ends where it starts lasts its one day", func(t *testing.T) {
		atStart := ical.NewEvent()
		atStart.Props.SetDate(ical.PropDateTimeStart, day)
		atStart.Props.SetDate(ical.PropDateTimeEnd, day)
		noLength := ical.NewEvent()
		noLength.Props.SetDate(ical.PropDateTimeStart, day)
		noLength.Props.SetText(ical.PropDuration, "PT0S")

		for name, event := range map[string]*ical.Event{"DTEND on DTSTART": atStart, "DURATION:PT0S": noLength} {
			data, err := extractEventData(calendarObjectOf(event))
			if err != nil {
				t.Fatal(err)
			}
			if !data.AllDay || data.Start != "2024-09-08T00:00:00Z" || data.End != "2024-09-09T00:00:00Z" {
				t.Fatalf("%s: got allDay=%v %s..%s", name, data.AllDay, data.Start, data.End)
			}
		}
	})

	t.Run("one saved with no length is written as its one day", func(t *testing.T) {
		for _, end := range []time.Time{day, day.Add(12 * time.Hour)} {
			event := ical.NewEvent()
			if err := setEventTimes(nil, event, day, end, true); err != nil {
				t.Fatal(err)
			}
			if got := event.Props.Get(ical.PropDateTimeEnd).Value; got != "20240909" {
				t.Fatalf("ending at %s: DTEND = %q, want the exclusive DATE 20240909", end, got)
			}
		}
	})

	t.Run("events already stored as UTC-midnight date-times stay all-day", func(t *testing.T) {
		event := ical.NewEvent()
		event.Props.SetDateTime(ical.PropDateTimeStart, day)
		event.Props.SetDateTime(ical.PropDateTimeEnd, next)

		data, err := extractEventData(calendarObjectOf(event))
		if err != nil {
			t.Fatal(err)
		}
		if !data.AllDay {
			t.Fatal("an event alps wrote before this change is no longer all-day")
		}
	})

	t.Run("a timed event at local midnight is not all-day", func(t *testing.T) {
		berlin, err := time.LoadLocation("Europe/Berlin")
		if err != nil {
			t.Skip("no tzdata:", err)
		}
		event := ical.NewEvent()
		event.Props.SetDateTime(ical.PropDateTimeStart, time.Date(2024, 9, 8, 0, 0, 0, 0, berlin))
		event.Props.SetDateTime(ical.PropDateTimeEnd, time.Date(2024, 9, 9, 0, 0, 0, 0, berlin))

		data, err := extractEventData(calendarObjectOf(event))
		if err != nil {
			t.Fatal(err)
		}
		if data.AllDay {
			t.Fatal("a TZID midnight-to-midnight event was reported as all-day")
		}
	})
}

func TestEventEditPreservesTimeZone(t *testing.T) {
	const input = `BEGIN:VCALENDAR
PRODID:-//phone//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:__TZID__
BEGIN:STANDARD
DTSTART:20251026T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:20260329T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:standup
SUMMARY:Standup
DTSTAMP:20260901T000000Z
DTSTART;TZID=__TZID__:20260914T090000
DTEND;TZID=__TZID__:20260914T100000
RRULE:FREQ=WEEKLY
END:VEVENT
END:VCALENDAR
`
	for _, tzid := range []string{"Europe/Berlin", "W. Europe Standard Time"} {
		t.Run(tzid, func(t *testing.T) {
			h := newHarness(t)
			objectPath := testCalendar + "standup.ics"
			h.dav.save(objectPath, parseICS(t, strings.ReplaceAll(input, "__TZID__", tzid)))

			// Read the object the same way the listing does. The test DAV
			// server's REPORT filter cannot read the calendar-defined zone.
			read := func() EventData {
				t.Helper()
				stored := h.dav.get(t, objectPath)
				data, err := extractEventData(&stored)
				if err != nil {
					t.Fatal(err)
				}
				return data
			}
			check := func(start, end string) {
				t.Helper()
				stored := h.dav.get(t, objectPath)
				var keptZone bool
				for _, comp := range stored.Data.Children {
					if comp.Name == ical.CompTimezone && valueIn(comp, ical.PropTimezoneID) == tzid {
						keptZone = true
					}
				}
				event := stored.Data.Events()[0]
				dtstart := event.Props.Get(ical.PropDateTimeStart)
				dtend := event.Props.Get(ical.PropDateTimeEnd)
				if !keptZone || dtstart.Value != start || dtend.Value != end ||
					dtstart.Params.Get(ical.ParamTimezoneID) != tzid || dtend.Params.Get(ical.ParamTimezoneID) != tzid {
					t.Fatalf("stored DTSTART %+v, DTEND %+v, VTIMEZONE kept: %v", dtstart, dtend, keptZone)
				}
			}

			opened := read()
			h.expect(h.saveEvent(opened, "Weekly standup"), http.StatusOK)
			check("20260914T090000", "20260914T100000")

			// Move across the fall transition, editing both wall times as well.
			opened = read()
			opened.Start = "2026-11-02T07:30:00Z"
			opened.End = "2026-11-02T09:30:00Z"
			h.expect(h.saveEvent(opened, "Weekly standup"), http.StatusOK)
			check("20261102T083000", "20261102T103000")
			if got := read(); got.Start != opened.Start || got.End != opened.End {
				t.Fatalf("edited time read as %s..%s, want %s..%s", got.Start, got.End, opened.Start, opened.End)
			}

			// iCalendar's local 02:30 identifies the first fold. A save
			// at the second cannot use the same value without moving it.
			opened = read()
			opened.Start = "2026-10-25T00:30:00Z"
			opened.End = "2026-10-25T02:30:00Z"
			h.expect(h.saveEvent(opened, "Weekly standup"), http.StatusOK)
			check("20261025T023000", "20261025T033000")
			opened = read()
			if opened.Start != "2026-10-25T00:30:00Z" {
				t.Fatalf("repeated wall time read as %s, want the first occurrence", opened.Start)
			}
			opened.Start = "2026-10-25T01:30:00Z"
			h.expect(h.saveEvent(opened, "Edited standup"), http.StatusBadRequest)
			check("20261025T023000", "20261025T033000")
			if got := read(); got.Summary != "Weekly standup" || got.ETag != opened.ETag {
				t.Fatalf("refused edit changed the stored event: %+v", got)
			}
		})
	}
	t.Run("duration specifies the unchanged end", func(t *testing.T) {
		h := newHarness(t)
		objectPath := testCalendar + "standup.ics"
		source := strings.ReplaceAll(input, "__TZID__", "W. Europe Standard Time")
		source = strings.Replace(source, "DTEND;TZID=W. Europe Standard Time:20260914T100000", "DURATION:PT1H", 1)
		h.dav.save(objectPath, parseICS(t, source))
		stored := h.dav.get(t, objectPath)
		opened, err := extractEventData(&stored)
		if err != nil {
			t.Fatal(err)
		}
		h.expect(h.saveEvent(opened, "Weekly standup"), http.StatusOK)
		stored = h.dav.get(t, objectPath)
		event := stored.Data.Events()[0]
		if duration, dtend := valueIn(event.Component, ical.PropDuration), valueIn(event.Component, ical.PropDateTimeEnd); duration != "PT1H" || dtend != "" {
			t.Fatalf("unchanged end stored as DURATION %q, DTEND %q", duration, dtend)
		}
	})
}
