package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestOrganizerChangesGuestsOnlyForTheSelectedOccurrence(t *testing.T) {
	for _, mode := range []string{"email", "caldav"} {
		t.Run(mode, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL, wrap: (&davFront{autoSchedule: mode == "caldav"}).wrap})
			path := testCalendar + "meeting-edit.ics"
			version := h.dav.save(path, parseICS(t, meetingToEdit))
			newGuest := "erin@example.org"
			const originalID = "20261025T070000Z"
			request := map[string]any{
				"etag": version, "recurrenceId": "2026-10-25T07:00:00Z", "summary": "Weekly meeting",
				"start": "2026-10-25T07:00:00Z", "end": "2026-10-25T08:00:00Z", "notify": true,
				"attendees": []Person{{Email: newGuest}},
			}
			endpoint := "/calendar/events/" + pathParam(path) + "/edit"
			h.expect(h.do(http.MethodPost, endpoint, request), http.StatusOK)
			stored := h.dav.get(t, path)
			master := itip.Master(stored.Data)
			if itip.Attendee(master, "grace@example.org") == nil || itip.Attendee(master, newGuest) != nil ||
				itip.Sequence(master) != 5 || len(stored.Data.Events()) != 3 {
				t.Fatalf("scoped guest change touched the master: %+v", master.Props)
			}
			sibling := stored.Data.Events()[1].Component
			if itip.Attendee(sibling, "charles@example.org") == nil || itip.Attendee(sibling, newGuest) != nil {
				t.Fatalf("scoped guest change touched another override: %+v", sibling.Props)
			}
			instance := stored.Data.Events()[2].Component
			if got := itip.Attendee(instance, newGuest); got == nil || itip.PartyOf(got).Status != itip.NeedsAction ||
				itip.Attendee(instance, "grace@example.org") != nil || valueIn(instance, ical.PropRecurrenceID) != originalID || itip.Sequence(instance) != 6 {
				t.Fatalf("scoped attendee replacement failed: %+v", instance.Props)
			}
			if mode == "caldav" {
				if len(mails.messages()) != 0 {
					t.Fatal("ALPS duplicated CalDAV scheduling by email")
				}
			} else {
				sent := mails.messages()
				if len(sent) != 2 {
					t.Fatalf("sent %d messages, want a request and a cancellation", len(sent))
				}
				want := map[string]string{"REQUEST": newGuest, "CANCEL": "grace@example.org"}
				for _, mail := range sent {
					method, message, _ := calendarPart(t, mail)
					if want[method] != recipients(mail) || len(message.Events()) != 1 ||
						valueIn(message.Events()[0].Component, ical.PropRecurrenceID) != originalID {
						t.Fatalf("wrong scoped %s audience or event: %q %+v", method, recipients(mail), message.Events())
					}
					delete(want, method)
				}
			}

			request["etag"], request["attendees"] = stored.ETag, []Person{}
			h.expect(h.do(http.MethodPost, endpoint, request), http.StatusOK)
			empty := h.dav.get(t, path)
			instance = empty.Data.Events()[2].Component
			if len(itip.Attendees(instance)) != 0 || itip.Organizer(instance) == nil || itip.Sequence(instance) != 7 {
				t.Fatalf("removing every guest changed the scope or lost the organizer: %+v", instance.Props)
			}
			request["etag"], request["attendees"] = empty.ETag, []Person{{Email: newGuest}}
			h.expect(h.do(http.MethodPost, endpoint, request), http.StatusOK)
			instance = h.dav.get(t, path).Data.Events()[2].Component
			if itip.Attendee(instance, newGuest) == nil || itip.Sequence(instance) != 8 {
				t.Fatalf("reinviting the guest did not supersede the scoped cancellation: %+v", instance.Props)
			}
		})
	}
}

func TestOrganizerRangeEditRefusesGuestChangesAndConflictPreservesGuests(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "meeting-guests-scope.ics"
	version := h.dav.save(path, parseICS(t, meetingToEdit))
	endpoint := "/calendar/events/" + pathParam(path) + "/edit"

	// Range edits cannot change guests.
	rangeReq := map[string]any{
		"etag":         version,
		"recurrenceId": "2026-10-25T07:00:00Z",
		"following":    true,
		"summary":      "Revised range",
		"start":        "2026-10-25T07:00:00Z",
		"end":          "2026-10-25T08:00:00Z",
		"attendees":    []Person{{Email: "erin@example.org"}},
	}
	h.expect(h.do(http.MethodPost, endpoint, rangeReq), http.StatusBadRequest)

	// Resolving a single-occurrence conflict with only summary keeps existing guests.
	conflictReq := map[string]any{
		"etag":          version,
		"recurrenceId":  "2026-10-25T07:00:00Z",
		"resolveFields": []string{"summary"},
		"summary":       "Renamed occurrence",
		"attendees":     []Person{},
		"notify":        false,
	}
	h.expect(h.do(http.MethodPost, endpoint, conflictReq), http.StatusOK)
	stored := h.dav.get(t, path).Data
	instance := stored.Events()[2].Component
	if itip.Attendee(instance, "grace@example.org") == nil || valueIn(instance, ical.PropSummary) != "Renamed occurrence" {
		t.Fatalf("conflict resolution dropped guests or missed summary: %+v", instance.Props)
	}
}
