package itip

import (
	"fmt"
	"strings"
	"testing"
)

// A copy can hold only detached occurrences of an all-day series, whose days
// decide which day a UTC time between 10:00 and 12:00 names. A cancellation
// that removes one of them and then cancels from a day on reads that time
// against the occurrences left, as the copy is read once it is applied, so
// that a cancellation applied once reads as applied and opening it again
// changes nothing.
func TestACancellationFromADayReadsADetachedCopyAsItIsLeft(t *testing.T) {
	const item = "BEGIN:VEVENT\nUID:offsite\nDTSTAMP:20260901T000000Z\nSEQUENCE:1\n%sDTSTART;VALUE=DATE:%s\nSUMMARY:Offsite\nEND:VEVENT\n"
	calendar := func(method string, items ...string) string {
		return "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n" + method + strings.Join(items, "") + "END:VCALENDAR\n"
	}
	stored := parse(t, calendar("",
		fmt.Sprintf(item, "RECURRENCE-ID;VALUE=DATE:20261123\n", "20261123"),
		fmt.Sprintf(item, "RECURRENCE-ID:20261122T090000Z\n", "20261122")))
	// The 23rd, then everything from 11:00 UTC on the 22nd, which is midnight
	// of the 22nd west of UTC and of the 23rd east of it.
	cancel := parse(t, calendar("METHOD:CANCEL\n",
		fmt.Sprintf(item, "RECURRENCE-ID;VALUE=DATE:20261123\n", "20261123"),
		fmt.Sprintf(item, "RECURRENCE-ID;RANGE=THISANDFUTURE:20261122T110000Z\n", "20261122")))

	copy := Clone(stored)
	if gone := ApplyCancel(copy, cancel); !gone {
		t.Errorf("the cancellation left %s", encode(t, copy))
	}
	if !Cancelled(copy, cancel) {
		t.Error("the cancellation applied once does not read as applied")
	}
}
