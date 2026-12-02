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
