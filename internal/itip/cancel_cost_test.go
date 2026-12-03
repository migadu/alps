package itip

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
)

// cancellation is a CANCEL from grace@example.org of the item with uid,
// repeating the line that names what it cancels.
func cancellation(t *testing.T, uid, recurrenceID string, items int) *ical.Calendar {
	t.Helper()
	var text strings.Builder
	text.WriteString("BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nMETHOD:CANCEL\n")
	for range items {
		fmt.Fprintf(&text, "BEGIN:VEVENT\nUID:%s\nDTSTAMP:20260901T000000Z\nSEQUENCE:1\n%s\n"+
			"ORGANIZER:mailto:grace@example.org\nSTATUS:CANCELLED\nEND:VEVENT\n", uid, recurrenceID)
	}
	text.WriteString("END:VCALENDAR\n")
	return parse(t, text.String())
}

// perItem is what each further item of a cancellation adds to the
// allocations of run, between one of 5 items and one of 25.
func perItem(t *testing.T, stored *ical.Calendar, cancel func(items int) *ical.Calendar, run func(stored, cancel *ical.Calendar)) float64 {
	t.Helper()
	cost := func(items int) float64 {
		message := cancel(items)
		return testing.AllocsPerRun(3, func() { run(stored, message) })
	}
	return (cost(25) - cost(5)) / 20
}

func applyToCopy(stored, cancel *ical.Calendar) { ApplyCancel(Clone(stored), cancel) }

func checkCancelled(stored, cancel *ical.Calendar) { Cancelled(stored, cancel) }

// A change from a day on can name its day as a UTC time between 10:00 and
// 12:00, which asks the all-day series which of two days it names. A
// cancellation reads the series once, however many such items it holds: each
// costs the same however long ago the series started. Allocations count the
// work: this rule allocates for each month it passes from its start.
func TestCancellingFromADayReadsTheSeriesOnce(t *testing.T) {
	series := func(start string) *ical.Calendar {
		first, err := time.Parse("20060102", start)
		if err != nil {
			t.Fatal(err)
		}
		stored := parse(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:review\nDTSTAMP:20260901T000000Z\nSEQUENCE:1\n"+
			"DTSTART;VALUE=DATE:"+start+"\nDTEND;VALUE=DATE:"+first.AddDate(0, 0, 1).Format("20060102")+"\n"+
			"RRULE:FREQ=MONTHLY;BYDAY=1TU;COUNT=4000\nORGANIZER:mailto:grace@example.org\nSUMMARY:Review\nEND:VEVENT\nEND:VCALENDAR\n")
		// Cancelled from Tuesday, December 1, 2026 on, so that each item of
		// a cancellation from then on is already reflected.
		ApplyCancel(stored, cancellation(t, "review", "RECURRENCE-ID;RANGE=THISANDFUTURE:20261201T110000Z", 1))
		return stored
	}
	cancel := func(items int) *ical.Calendar {
		return cancellation(t, "review", "RECURRENCE-ID;RANGE=THISANDFUTURE:20261201T110000Z", items)
	}
	for name, run := range map[string]func(stored, cancel *ical.Calendar){"Cancelled": checkCancelled, "ApplyCancel": applyToCopy} {
		recent, old := series("20160105"), series("17000105")
		if !Cancelled(old, cancel(1)) {
			t.Fatalf("the cancellation is not stored: %s", encode(t, old))
		}
		if recentCost, oldCost := perItem(t, recent, cancel, run), perItem(t, old, cancel, run); oldCost > 2*recentCost+10 {
			t.Errorf("%s: each item took %.0f allocations in a series from 1700, %.0f in one from 2016", name, oldCost, recentCost)
		}
	}
}

// A cancellation reads the days a series excludes once, however many items
// it holds: each costs the same however many days are excluded. Here every
// item names a day already excluded.
func TestCancellingAnOccurrenceReadsTheExclusionsOnce(t *testing.T) {
	// The 2,000th Monday from the start, the last day the longer series
	// excludes.
	cancelled := time.Date(2026, 1, 5+7*1999, 9, 0, 0, 0, time.UTC).Format("20060102T150405Z")
	series := func(excluded int) *ical.Calendar {
		var text strings.Builder
		text.WriteString("BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:standup\nDTSTAMP:20260901T000000Z\nSEQUENCE:1\n" +
			"DTSTART:20260105T090000Z\nDTEND:20260105T091500Z\nRRULE:FREQ=WEEKLY\nORGANIZER:mailto:grace@example.org\nSUMMARY:Standup\n")
		for i := range excluded - 1 {
			fmt.Fprintf(&text, "EXDATE:%s\n", time.Date(2026, 1, 5+7*i, 9, 0, 0, 0, time.UTC).Format("20060102T150405Z"))
		}
		fmt.Fprintf(&text, "EXDATE:%s\n", cancelled)
		text.WriteString("END:VEVENT\nEND:VCALENDAR\n")
		return parse(t, text.String())
	}
	cancel := func(items int) *ical.Calendar {
		return cancellation(t, "standup", "RECURRENCE-ID:"+cancelled, items)
	}
	for name, run := range map[string]func(stored, cancel *ical.Calendar){"Cancelled": checkCancelled, "ApplyCancel": applyToCopy} {
		few, many := series(20), series(2000)
		if !Cancelled(few, cancel(1)) || !Cancelled(many, cancel(1)) {
			t.Fatalf("the cancelled day is not excluded")
		}
		if fewCost, manyCost := perItem(t, few, cancel, run), perItem(t, many, cancel, run); manyCost > 2*fewCost+10 {
			t.Errorf("%s: each item took %.0f allocations with 2,000 days excluded, %.0f with 20", name, manyCost, fewCost)
		}
	}
}
