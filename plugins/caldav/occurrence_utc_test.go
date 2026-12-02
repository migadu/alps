package alpscaldav

import (
	"net/http"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestOrganizerRecordsAReplyToAMovedAllDayOccurrence(t *testing.T) {
	const header = "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"
	const guest = "grace@example.org"
	asOrganizer := strings.NewReplacer(
		"ORGANIZER:mailto:grace@example.org", "ORGANIZER:mailto:ada@example.com",
		"ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org\n", "",
		"mailto:ada@example.com", "mailto:grace@example.org",
	)
	moveDates := strings.NewReplacer(
		"DTSTART;VALUE=DATE:20260923", "DTSTART;VALUE=DATE:20260924",
		"DTEND;VALUE=DATE:20260924", "DTEND;VALUE=DATE:20260925",
	)
	single := moveDates.Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", itip.NeedsAction))
	rangeUpdate := moveDates.Replace(offsiteDay(1, ";RANGE=THISANDFUTURE;VALUE=DATE:20260923", "Offsite", itip.NeedsAction))
	series := strings.NewReplacer(
		"SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:",
		"ATTENDEE;PARTSTAT=ACCEPTED:mailto:ada@example.com", "ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com",
	).Replace(offsite)

	for _, tc := range []struct {
		name, stored, original, start, end, replyID string
		wantItems                                   int
	}{
		{"standalone, Honolulu midnight", single, "20260923", "20260924", "20260925", "20260923T100000Z", 1},
		{"range, Honolulu midnight", series + rangeUpdate, "20260930", "20261001", "20261002", "20260930T100000Z", 3},
		{"range, Auckland midnight", series + rangeUpdate, "20260930", "20261001", "20261002", "20260929T110000Z", 3},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite.ics"
			h.dav.save(path, parseICS(t, header+asOrganizer.Replace(tc.stored)+"END:VCALENDAR\n"))

			reply := strings.NewReplacer(
				"DTSTART;VALUE=DATE:20260923", "DTSTART;VALUE=DATE:"+tc.start,
				"DTEND;VALUE=DATE:20260924", "DTEND;VALUE=DATE:"+tc.end,
			).Replace(offsiteDay(1, ":"+tc.replyID, "Offsite", itip.Tentative))
			uid := h.deliver(guest, "Tentative", header+"METHOD:REPLY\n"+asOrganizer.Replace(reply)+"END:VCALENDAR\n")
			if view := h.invitation(uid); view.State != invReply || !view.AutoApply {
				t.Errorf("invitation state %q (auto-apply %v), want a reply ready to record", view.State, view.AutoApply)
			}
			h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)

			items := itip.Items(h.dav.get(t, path).Data)
			if len(items) != tc.wantItems {
				t.Fatalf("stored %d components, want %d", len(items), tc.wantItems)
			}
			var answered *ical.Component
			for _, item := range items {
				status := itip.PartyOf(itip.Attendee(item, guest)).Status
				if valueIn(item, ical.PropRecurrenceID) == tc.original {
					answered = item
				} else if status != itip.NeedsAction {
					t.Errorf("reply changed the status on another component to %q", status)
				}
			}
			if answered == nil {
				t.Fatalf("the reply for original slot %s was not recorded", tc.original)
			}
			id := answered.Props.Get(ical.PropRecurrenceID)
			if itip.PartyOf(itip.Attendee(answered, guest)).Status != itip.Tentative ||
				id.ValueType() != ical.ValueDate || id.Params.Get(ical.ParamRange) != "" ||
				valueIn(answered, ical.PropDateTimeStart) != tc.start || valueIn(answered, ical.PropDateTimeEnd) != tc.end {
				t.Fatalf("expected a tentative reply for %s, still held on %s: %+v", tc.original, tc.start, answered.Props)
			}
		})
	}
}

func TestApplyingATitleUpdateKeepsTheAnswerAndReminderOfAMovedAllDayOccurrence(t *testing.T) {
	const header = "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"
	const alarm = "BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Bring slides\nTRIGGER:-PT15M\nEND:VALARM\n"
	const title = "Offsite renamed"
	moveDates := strings.NewReplacer(
		"DTSTART;VALUE=DATE:20260923", "DTSTART;VALUE=DATE:20260924",
		"DTEND;VALUE=DATE:20260924", "DTEND;VALUE=DATE:20260925",
	)
	original := moveDates.Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", itip.Accepted))
	withReminder := strings.Replace(original, "END:VEVENT", alarm+"END:VEVENT", 1)
	series := strings.Replace(offsite, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1)

	for _, tc := range []struct {
		name, master string
		wantItems    int
	}{
		{"standalone", "", 1},
		{"in a series", series, 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite.ics"
			h.dav.save(path, parseICS(t, header+tc.master+withReminder+"END:VCALENDAR\n"))

			update := moveDates.Replace(offsiteDay(2, ":20260923T100000Z", title, itip.NeedsAction))
			uid := h.deliver("grace@example.org", title, header+"METHOD:REQUEST\n"+update+"END:VCALENDAR\n")
			if view := h.invitation(uid); view.State != invUpdate {
				t.Fatalf("invitation state %q, want an update", view.State)
			}
			h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)

			items := itip.Items(h.dav.get(t, path).Data)
			if len(items) != tc.wantItems {
				t.Fatalf("stored %d components, want %d", len(items), tc.wantItems)
			}
			item := items[len(items)-1]
			if id := item.Props.Get(ical.PropRecurrenceID); id == nil || id.Value != "20260923" || id.ValueType() != ical.ValueDate {
				t.Errorf("stored recurrence ID %+v, want the original day as a DATE", id)
			}
			if got := valueIn(item, ical.PropSummary); got != title {
				t.Errorf("stored title %q, want %q", got, title)
			}
			if valueIn(item, ical.PropDateTimeStart) != "20260924" || valueIn(item, ical.PropDateTimeEnd) != "20260925" {
				t.Errorf("title update changed the dates of the moved occurrence: %+v", item.Props)
			}
			if status := itip.PartyOf(itip.Attendee(item, testUser)).Status; status != itip.Accepted {
				t.Errorf("the renamed occurrence has response %q, want %q", status, itip.Accepted)
			}
			if len(item.Children) != 1 || item.Children[0].Name != ical.CompAlarm || valueIn(item.Children[0], ical.PropTrigger) != "-PT15M" {
				t.Errorf("the renamed occurrence lost its reminder: %+v", item.Children)
			}
		})
	}
}
