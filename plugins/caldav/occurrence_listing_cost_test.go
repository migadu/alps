package alpscaldav

import (
	"context"
	"fmt"
	"net/http"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
)

// Each listed occurrence of a series costs the same however many detached
// occurrences the calendar object holds: the object is read once, not once
// per row. That holds for a personal series, and for the rows a change from
// a day on generates in a meeting the user organizes, which is read through
// that change, with email or with server scheduling. Allocated bytes measure
// that without timing it.
func TestListingCostPerOccurrenceDoesNotGrowWithTheSeries(t *testing.T) {
	type object struct {
		meeting, server bool
	}
	perRow := func(components int, kind object) uint64 {
		h := startHarness(t, harnessOptions{wrap: (&davFront{autoSchedule: kind.server}).wrap})
		h.dav.returnWholeObjects = true
		head := "UID:busy\nDTSTAMP:20260101T000000Z\n"
		if kind.meeting {
			head += "ORGANIZER:mailto:" + testUser + "\nATTENDEE;PARTSTAT=ACCEPTED:mailto:" + testUser + "\n" +
				"ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:grace@example.org\n"
		}
		var ics strings.Builder
		ics.WriteString("BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n" +
			"BEGIN:VEVENT\n" + head + "SUMMARY:Daily\nDTSTART:20260101T090000Z\nDTEND:20260101T100000Z\nRRULE:FREQ=DAILY\nEND:VEVENT\n")
		components--
		if kind.meeting {
			// From February on, half an hour later: the listed weeks are
			// this change's rows.
			ics.WriteString("BEGIN:VEVENT\n" + head + "SUMMARY:Later\nRECURRENCE-ID;RANGE=THISANDFUTURE:20260201T090000Z\n" +
				"DTSTART:20260201T093000Z\nDTEND:20260201T103000Z\nEND:VEVENT\n")
			components--
		}
		// Detached occurrences from 2028, well after the listed weeks.
		moved := time.Date(2028, 1, 1, 9, 0, 0, 0, time.UTC)
		for i := range components {
			slot := moved.AddDate(0, 0, i+1)
			fmt.Fprintf(&ics, "BEGIN:VEVENT\n"+head+"SUMMARY:Moved\n"+
				"RECURRENCE-ID:%s\nDTSTART:%s\nDTEND:%s\nEND:VEVENT\n",
				slot.Format("20060102T150405Z"), slot.Add(time.Hour).Format("20060102T150405Z"),
				slot.Add(2*time.Hour).Format("20060102T150405Z"))
		}
		ics.WriteString("END:VCALENDAR\n")
		h.dav.save(testCalendar+"busy.ics", parseICS(t, ics.String()))

		list := func(days int) uint64 {
			path := fmt.Sprintf("/calendar/events?start=2026-03-01T00:00:00Z&end=%s&instances=1",
				time.Date(2026, 3, 1+days, 0, 0, 0, 0, time.UTC).Format(time.RFC3339))
			listing := func() {
				r := h.do(http.MethodGet, path, nil)
				h.expect(r, http.StatusOK)
				if rows := strings.Count(string(r.body), `"recurrenceId"`); rows != days {
					t.Fatalf("listed %d occurrences in %d days", rows, days)
				}
			}
			listing()
			// The fewest bytes of a few runs leaves out a garbage collection
			// that happens to fall within one of them.
			least := ^uint64(0)
			for range 3 {
				least = min(least, allocatedBytes(listing))
			}
			return least
		}
		one, many := list(1), list(65)
		return (max(many, one) - one) / 64
	}
	for name, kind := range map[string]object{
		"a personal series":                {},
		"a meeting with email scheduling":  {meeting: true},
		"a meeting with server scheduling": {meeting: true, server: true},
	} {
		// Buffers that grow in steps move a row's share by a kilobyte or so.
		small, large := perRow(64, kind), perRow(4096, kind)
		if large > 4*small {
			t.Errorf("%s: each listed occurrence allocated %d bytes with 4,096 components, %d with 64", name, large, small)
		}
	}
}

// A daily series at 09:00 in Berlin resolves its zone for each occurrence it
// lists, and a change from February 1 on that moves the later ones to 09:30
// resolves it again for each, so they keep their local time across a change
// of offset. The zone is read once, so each occurrence costs about what it
// costs in the same series without a zone. Allocations count that work.
func TestListingCostPerOccurrenceInAZoneMatchesAFloatingSeries(t *testing.T) {
	perRow := func(zone string, withRange bool) float64 {
		ics := "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:standup\nSUMMARY:Standup\n" +
			"DTSTAMP:20260101T000000Z\nDTSTART" + zone + ":20260101T090000\nDTEND" + zone + ":20260101T100000\nRRULE:FREQ=DAILY\nEND:VEVENT\n"
		if withRange {
			ics += "BEGIN:VEVENT\nUID:standup\nSUMMARY:Standup\nDTSTAMP:20260101T000000Z\n" +
				"RECURRENCE-ID;RANGE=THISANDFUTURE" + zone + ":20260201T090000\n" +
				"DTSTART" + zone + ":20260202T093000\nDTEND" + zone + ":20260202T103000\nEND:VEVENT\n"
		}
		cal := parseICS(t, ics+"END:VCALENDAR\n")
		master := itip.Master(cal)
		// From March to September, across the change to summer time.
		from := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
		list := func(days int) float64 {
			return testing.AllocsPerRun(3, func() {
				if listed, err := occurrences(t.Context(), cal, master, from, from.AddDate(0, 0, days)); err != nil || len(listed) != days {
					t.Fatalf("listed %d occurrences in %d days: %v", len(listed), days, err)
				}
			})
		}
		return (list(201) - list(1)) / 200
	}
	for name, withRange := range map[string]bool{"the series alone": false, "with a range": true} {
		zoned, floating := perRow(";TZID=Europe/Berlin", withRange), perRow("", withRange)
		if zoned > floating+3 {
			t.Errorf("%s, each occurrence in Berlin took %.1f allocations, %.1f without a zone", name, zoned, floating)
		}
	}
}

// An app can write the days it leaves out of an all-day series as UTC times.
// One between 10:00 and 12:00 is the midnight of a zone east or west of UTC,
// and the series tells which day it names. Each such exclusion costs a
// listing the same however long ago the series started, whether its rule
// has a count, and however many extra dates it has.
func TestListingCostPerAllDayExclusionDoesNotGrowWithTheSeries(t *testing.T) {
	perExclusion := func(start, rule string, extraDates int) float64 {
		first, err := time.Parse("20060102", start)
		if err != nil {
			t.Fatal(err)
		}
		listing := func(exclusions int) float64 {
			var ics strings.Builder
			fmt.Fprintf(&ics, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:review\nSUMMARY:Review\n"+
				"DTSTAMP:20260101T000000Z\nDTSTART;VALUE=DATE:%s\nDTEND;VALUE=DATE:%s\nRRULE:%s\n",
				start, first.AddDate(0, 0, 1).Format("20060102"), rule)
			for i := range extraDates {
				fmt.Fprintf(&ics, "RDATE;VALUE=DATE:%s\n", time.Date(2025, 1, 1+i, 0, 0, 0, 0, time.UTC).Format("20060102"))
			}
			// The first Tuesday of each month from December 2026, at
			// midnight 13 hours east of UTC.
			for i := range exclusions {
				day := time.Date(2026, 12+time.Month(i), 1, 0, 0, 0, 0, time.UTC)
				for day.Weekday() != time.Tuesday {
					day = day.AddDate(0, 0, 1)
				}
				fmt.Fprintf(&ics, "EXDATE:%s\n", day.Add(-13*time.Hour).Format("20060102T150405Z"))
			}
			ics.WriteString("END:VEVENT\nEND:VCALENDAR\n")
			cal := parseICS(t, ics.String())
			master := itip.Master(cal)
			from, until := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
			return testing.AllocsPerRun(3, func() {
				if _, err := occurrences(context.Background(), cal, master, from, until); err != nil {
					t.Fatal(err)
				}
			})
		}
		return (listing(25) - listing(5)) / 20
	}
	const rule = "FREQ=MONTHLY;BYDAY=1TU"
	recent := perExclusion("20160105", rule, 0)
	for name, cost := range map[string]float64{
		"from 1700":            perExclusion("17000105", rule, 0),
		"from 1700, counted":   perExclusion("17000105", rule+";COUNT=4000", 0),
		"with 300 extra dates": perExclusion("20160105", rule, 300),
	} {
		if cost > 2*recent {
			t.Errorf("%s: each exclusion took %.0f allocations, %.0f in a series from 2016", name, cost, recent)
		}
	}
}

// allocatedBytes counts the bytes f allocates.
func allocatedBytes(f func()) uint64 {
	defer runtime.GOMAXPROCS(runtime.GOMAXPROCS(1))
	var before, after runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&before)
	f()
	runtime.ReadMemStats(&after)
	return after.TotalAlloc - before.TotalAlloc
}
