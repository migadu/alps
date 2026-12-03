package itip

import "testing"

// An organizer's app cancels a floating series from the 23rd on
// (RANGE=THISANDFUTURE), naming the first occurrence it cancels at its clock
// time in the app's own zone. The cancellation is of the occurrences from
// that clock time on, not from that instant: 08:00 in New York is 12:00 UTC,
// later than the floating 08:00 reads without a zone, and 10:00 in Berlin is
// 08:00 UTC, the instant the floating 08:00 reads as, but a later clock time.
// The moved occurrence of the 23rd at 08:00 goes with the first and stays
// with the second, and the copy reads as cancelled only once it is applied.
func TestApplyRangeCancelReadsAFloatingSeriesByClockTime(t *testing.T) {
	for name, test := range map[string]struct {
		sent  string
		keeps bool
	}{
		"from 08:00 in New York": {"TZID=America/New_York:20260923T080000", false},
		"from 10:00 in Berlin":   {"TZID=Europe/Berlin:20260923T100000", true},
	} {
		t.Run(name, func(t *testing.T) {
			copy := floatingSeries(t, "", "RECURRENCE-ID:20260923T080000")
			cancel := floatingSeries(t, "METHOD:CANCEL\n", "RECURRENCE-ID;RANGE=THISANDFUTURE;"+test.sent)
			cancel.Children = Items(cancel)[1:]
			if Cancelled(copy, cancel) {
				t.Fatalf("the copy reads as cancelled before the cancellation is applied: %s", encode(t, copy))
			}
			if ApplyCancel(copy, cancel) {
				t.Fatal("cancelling from the 23rd on removed the series")
			}
			kept := false
			for _, item := range Items(copy)[1:] {
				kept = kept || rangeID(item) == nil
			}
			if kept != test.keeps {
				t.Errorf("the moved occurrence of the 23rd at 08:00 kept %v, want %v: %s", kept, test.keeps, encode(t, copy))
			}
			if !Cancelled(copy, cancel) {
				t.Errorf("the copy does not read as cancelled once the cancellation is applied: %s", encode(t, copy))
			}
		})
	}
}
