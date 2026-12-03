package itip

import (
	"testing"

	"github.com/emersion/go-ical"
)

// An attendee's copy can hold only detached occurrences of an all-day
// series, named by a time at their midnight rather than by a date. Their
// original days are the days the copy knows, whatever form names them, so
// that a UTC time from the organizer's app finds the day it was written for:
// 20260922T110000Z is midnight of the 23rd in Tongatapu.
func TestDetachedAllDayCopiesKnowTheirDaysInAnyForm(t *testing.T) {
	const sent = "RECURRENCE-ID:20260922T110000Z"
	for name, form := range map[string]string{
		"zoned":    "RECURRENCE-ID;TZID=Pacific/Tongatapu:",
		"floating": "RECURRENCE-ID:",
	} {
		t.Run(name, func(t *testing.T) {
			stored := allDaySeries(t, "", form+"20260923T000000")
			first := Items(stored)[1]
			second := CloneComponent(first)
			second.Props.Get(ical.PropRecurrenceID).Value = "20260930T000000"
			second.Props.Get(ical.PropDateTimeStart).Value = "20260930"
			second.Props.Get(ical.PropDateTimeEnd).Value = "20261001"
			stored.Children = []*ical.Component{first, second}

			copy := Clone(stored)
			cancel := allDaySeries(t, "METHOD:CANCEL\n", sent)
			cancel.Children = Items(cancel)[1:]
			if gone := ApplyCancel(copy, cancel); gone {
				t.Fatal("cancelling the 23rd removed the 30th too")
			}
			if items := Items(copy); len(items) != 1 || items[0].Props.Get(ical.PropRecurrenceID).Value != "20260930T000000" {
				t.Errorf("cancelling the 23rd left %d items, want only the 30th: %s", len(items), encode(t, copy))
			}

			copy = Clone(stored)
			reply := allDaySeries(t, "METHOD:REPLY\n", sent)
			reply.Children = Items(reply)[1:]
			Attendee(Items(reply)[0], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Tentative)
			if !HoldsReply(copy, reply) {
				t.Error("the copy does not hold the 23rd the reply names")
			}
			if changed, err := ApplyReply(copy, reply); err != nil || !changed {
				t.Fatalf("applying the reply to the 23rd: changed %v, err %v", changed, err)
			}
			for _, item := range Items(copy) {
				day := item.Props.Get(ical.PropDateTimeStart).Value
				if got := partyOf(Attendee(item, "ada@example.com")).Status; (got == Tentative) != (day == "20260923") {
					t.Errorf("the occurrence on %s has status %s, want Tentative only on the 23rd", day, got)
				}
			}
		})
	}
}
