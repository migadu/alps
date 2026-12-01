package alpscaldav

import (
	"fmt"
	"net/http"
	"runtime"
	"strings"
	"testing"
	"time"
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
