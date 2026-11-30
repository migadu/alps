package alpscaldav

import (
	"slices"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestEventListsCalendarServerSchedulingStatusSeparatelyFromRSVP(t *testing.T) {
	for _, server := range []bool{true, false} {
		name := "email"
		if server {
			name = "server"
		}
		t.Run(name, func(t *testing.T) {
			front := &davFront{autoSchedule: server}
			_, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{wrap: front.wrap, smtp: smtpURL})
			const objectPath = testCalendar + "review.ics"
			ics := strings.NewReplacer(
				"ORGANIZER;CN=Grace Hopper:mailto:grace@example.org", "ORGANIZER:mailto:"+testUser,
				";PARTSTAT=ACCEPTED", `;SCHEDULE-STATUS="1.1,2.0,5.1,5.1";PARTSTAT=ACCEPTED`,
				"ATTENDEE;CN=Ada;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ada@example.com", `ATTENDEE;SCHEDULE-AGENT=CLIENT;SCHEDULE-STATUS=1.0:mailto:alan@example.org`,
			).Replace(request)
			cal, err := ical.NewDecoder(strings.NewReader(ics)).Decode()
			if err != nil {
				t.Fatal(err)
			}
			h.dav.save(objectPath, itip.Stored(cal))
			read := func() []schedulingGuestTestItem {
				var listing schedulingStatusTestListing
				r := h.do("GET", "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil)
				h.expect(r, 200)
				h.decode(r, &listing)
				if len(listing.Events) != 1 || len(listing.Events[0].Attendees) != 2 {
					t.Fatalf("expected a meeting with two guests, got %+v", listing.Events)
				}
				return listing.Events[0].Attendees
			}
			attendees := read()
			var want []string
			if server {
				want = []string{"1.1", "2.0", "5.1"}
			}
			if attendees[0].Status != "accepted" || !slices.Equal(attendees[0].SchedulingStatuses, want) || len(attendees[1].SchedulingStatuses) != 0 {
				t.Fatalf("RSVP and server status are distinct: %+v", attendees)
			}

			// An unrelated change never consumes the scheduling status by
			// rewriting a saved guest from the editor's address and name.
			event := h.listed(objectPath)
			h.expect(h.saveEvent(event, "Updated review"), 200)
			if statuses := read()[0].SchedulingStatuses; !slices.Equal(statuses, want) {
				t.Fatalf("saving lost the calendar server's codes: %v", statuses)
			}
		})
	}
}

type schedulingGuestTestItem struct {
	Status             string
	SchedulingStatuses []string
}

type schedulingStatusTestListing struct {
	Events []struct{ Attendees []schedulingGuestTestItem }
}
