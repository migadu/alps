package alpscaldav

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestApplyingMasterDetailsKeepsNewerRangeState(t *testing.T) {
	for _, name := range []string{"edited range", "cancelled range"} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			path := testCalendar + "out-of-order-range.ics"
			series := parseICS(t, strings.NewReplacer(
				"mailto:ada@example.com", "mailto:organizer@example.org",
				"mailto:grace@example.org", "mailto:ada@example.com",
				"mailto:charles@example.org", "mailto:ada@example.com",
			).Replace(meetingToEdit))
			series.Events()[1].Props.Get(ical.PropRecurrenceID).Params.Set(ical.ParamRange, thisAndFuture)
			masterUpdate := itip.Clone(series)
			masterUpdate.Props.SetText(ical.PropMethod, itip.MethodRequest)
			master := itip.Master(masterUpdate)
			master.Props.SetText(ical.PropSummary, "New title on the master")
			master.Props.SetDateTime(ical.PropDateTimeStamp, time.Date(2026, 9, 10, 0, 0, 0, 0, time.UTC))
			itip.SetSequence(master, 6)

			storedRange := series.Events()[1].Component
			storedRange.Props.SetDateTime(ical.PropDateTimeStamp, time.Date(2026, 9, 11, 0, 0, 0, 0, time.UTC))
			if name == "edited range" {
				// A later range revision can have the same sequence with a
				// newer DTSTAMP. Its replacement VTIMEZONE was sent with it.
				const tzid = "Fixture/TwoHours"
				series.Children = append(series.Children, eventTimezone(time.FixedZone(tzid, 2*60*60)))
				for prop, value := range map[string]string{ical.PropDateTimeStart: "20261101T150000", ical.PropDateTimeEnd: "20261101T160000"} {
					date := storedRange.Props.Get(prop)
					date.Value = value
					date.Params.Set(ical.ParamTimezoneID, tzid)
				}
				itip.Attendee(storedRange, "ada@example.com").Params.Set(ical.ParamParticipationStatus, itip.Accepted)
			} else {
				// The guest already received a newer cancellation whose
				// cutoff is before the stale active override in the REQUEST.
				itip.SetSequence(storedRange, 7)
				storedRange.Props.SetText(ical.PropStatus, "CANCELLED")
				storedRange.Props.Get(ical.PropRecurrenceID).Value = "20261025T070000Z"
				storedRange.Props.SetDateTime(ical.PropDateTimeStart, time.Date(2026, 10, 25, 7, 0, 0, 0, time.UTC))
				storedRange.Props.Del(ical.PropDateTimeEnd)
			}
			h.dav.save(path, series)
			var encoded strings.Builder
			if err := ical.NewEncoder(&encoded).Encode(masterUpdate); err != nil {
				t.Fatal(err)
			}
			mail := h.deliver("organizer@example.org", "new master details", strings.ReplaceAll(encoded.String(), "\r\n", "\n"))
			h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: mail}), http.StatusOK)
			stored := h.dav.get(t, path).Data
			if title := valueIn(itip.Master(stored), ical.PropSummary); title != "New title on the master" {
				t.Fatalf("master title = %q", title)
			}
			if len(stored.Events()) != 2 {
				t.Fatalf("got %d events, want the master and the single newer range", len(stored.Events()))
			}
			got := stored.Events()[1].Component
			if !itip.Newer(got, masterUpdate.Events()[1].Component) {
				t.Fatalf("replaced the newer range with the stale revision: %+v", got.Props)
			}
			if name == "edited range" {
				at, _, err := itip.Time(stored, got.Props.Get(ical.PropDateTimeStart))
				if err != nil || at.UTC().Format(time.RFC3339) != "2026-11-01T13:00:00Z" ||
					itip.PartyOf(itip.Attendee(got, "ada@example.com")).Status != itip.Accepted {
					t.Fatalf("lost the newer range's time zone or the attendee answer: %s, %v; %+v", at, err, got.Props)
				}
			} else if valueIn(got, ical.PropRecurrenceID) != "20261025T070000Z" || valueIn(got, ical.PropStatus) != "CANCELLED" {
				t.Fatalf("restored a range covered by the cancellation: %+v", got.Props)
			}
		})
	}
}
