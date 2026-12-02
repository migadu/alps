package alpscaldav

import (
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
// per row. Allocated bytes measure that without timing it.
func TestListingCostPerOccurrenceDoesNotGrowWithTheSeries(t *testing.T) {
	perRow := func(components int) uint64 {
		h := newHarness(t)
		h.dav.returnWholeObjects = true
		var ics strings.Builder
		ics.WriteString("BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n" +
			"BEGIN:VEVENT\nUID:busy\nSUMMARY:Daily\nDTSTAMP:20260101T000000Z\n" +
			"DTSTART:20260101T090000Z\nDTEND:20260101T100000Z\nRRULE:FREQ=DAILY\nEND:VEVENT\n")
		// Detached occurrences from 2028, well after the listed weeks.
		moved := time.Date(2028, 1, 1, 9, 0, 0, 0, time.UTC)
		for i := 1; i < components; i++ {
			slot := moved.AddDate(0, 0, i)
			fmt.Fprintf(&ics, "BEGIN:VEVENT\nUID:busy\nSUMMARY:Moved\nDTSTAMP:20260101T000000Z\n"+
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
	// Buffers that grow in steps move a row's share by a kilobyte or so.
	small, large := perRow(64), perRow(4096)
	if large > 4*small {
		t.Fatalf("each listed occurrence allocated %d bytes with 4,096 components, %d with 64", large, small)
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
