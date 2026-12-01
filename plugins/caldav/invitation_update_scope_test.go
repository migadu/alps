package alpscaldav

import (
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestApplyingASeriesUpdateKeepsResponsesAndRemindersWithinScope(t *testing.T) {
	previousClock := clock
	clock = func() time.Time { return time.Date(2026, 9, 15, 0, 0, 0, 0, time.UTC) }
	t.Cleanup(func() { clock = previousClock })
	const item = `BEGIN:VEVENT
UID:offsite
DTSTAMP:20260914T000000Z
SEQUENCE:1
DTSTART;VALUE=DATE:20260916
DTEND;VALUE=DATE:20260917
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com
SUMMARY:Offsite
END:VEVENT
`
	const alarm = `BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:Office reminder
TRIGGER:-PT15M
END:VALARM
`
	const header = "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"
	series := strings.Replace(item, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1)
	occurrence := strings.Replace(item, "DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917",
		"DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924", 1)
	const single = "RECURRENCE-ID;VALUE=DATE:20260923\n"
	const timedSingle = "RECURRENCE-ID:20260923T000000Z\n"
	const following = "RECURRENCE-ID;VALUE=DATE;RANGE=THISANDFUTURE:20260923\n"
	const timedFollowing = "RECURRENCE-ID;RANGE=THISANDFUTURE:20260923T000000Z\n"
	for _, test := range []struct {
		name, storedID, requestedID string
		requestedRange, keepsAnswer bool
	}{
		{"one occurrence to following", single, timedFollowing, true, false},
		{"following to one occurrence", following, timedSingle, false, false},
		{"one occurrence keeps its answer", single, timedSingle, false, true},
		{"following keeps its answer", following, timedFollowing, true, true},
	} {
		t.Run(test.name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite.ics"
			accepted := strings.NewReplacer("PARTSTAT=NEEDS-ACTION", "PARTSTAT=ACCEPTED",
				"END:VEVENT", test.storedID+alarm+"END:VEVENT").Replace(occurrence)
			h.dav.save(path, parseICS(t, header+series+accepted+"END:VCALENDAR\n"))

			requested := strings.Replace(occurrence, "END:VEVENT", test.requestedID+"END:VEVENT", 1)
			update := strings.ReplaceAll(series+requested, "SEQUENCE:1", "SEQUENCE:2")
			uid := h.deliver("grace@example.org", "Updated offsites", header+"METHOD:REQUEST\n"+update+"END:VCALENDAR\n")
			if view := h.invitation(uid); view.State != invUpdate || !view.SenderVerified || !view.AutoApply {
				t.Fatalf("expected a verified auto-applicable organizer update, got %+v", view)
			}
			h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)

			stored := itip.Items(h.dav.get(t, path).Data)
			if len(stored) != 2 {
				t.Fatalf("the updated series has %d components, want 2", len(stored))
			}
			saved := stored[1]
			id := saved.Props.Get(ical.PropRecurrenceID)
			if id == nil || (id.Params.Get(ical.ParamRange) == thisAndFuture) != test.requestedRange {
				t.Fatalf("saved occurrence scope: %+v, want range = %t", id, test.requestedRange)
			}
			want := itip.NeedsAction
			if test.keepsAnswer {
				want = itip.Accepted
			}
			if got := itip.PartyOf(itip.Attendee(saved, "ada@example.com")).Status; got != want {
				t.Errorf("saved attendee answer = %s, want %s", got, want)
			}
			hasAlarm := slices.ContainsFunc(saved.Children, func(child *ical.Component) bool { return child.Name == ical.CompAlarm })
			if hasAlarm != test.keepsAnswer {
				t.Errorf("saved occurrence has a reminder = %t, want %t", hasAlarm, test.keepsAnswer)
			}
		})
	}
}
