package alpscaldav

import (
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

// meetingWithOccurrenceGuests is a weekly meeting Ada organizes from
// 7 September, a week before the tests' today, with Grace as its guest.
// Occurrences detached from it add a guest of their own: Edsger to the first,
// already over; Charles to the third; Linus to the fourth, since cancelled.
// Grace attends the third as well.
const meetingWithOccurrenceGuests = `BEGIN:VCALENDAR
PRODID:-//Example//EN
VERSION:2.0
BEGIN:VEVENT
UID:planning@example.com
SUMMARY:Planning
DTSTAMP:20260901T000000Z
DTSTART;TZID=Europe/Berlin:20260907T090000
DTEND;TZID=Europe/Berlin:20260907T100000
RRULE:FREQ=WEEKLY;COUNT=6
SEQUENCE:1
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
END:VEVENT
BEGIN:VEVENT
UID:planning@example.com
SUMMARY:Planning
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20260907T090000
DTSTART;TZID=Europe/Berlin:20260907T090000
DTEND;TZID=Europe/Berlin:20260907T100000
SEQUENCE:2
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:edsger@example.org
END:VEVENT
BEGIN:VEVENT
UID:planning@example.com
SUMMARY:Planning with Charles
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20260921T090000
DTSTART;TZID=Europe/Berlin:20260921T110000
DTEND;TZID=Europe/Berlin:20260921T120000
SEQUENCE:4
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:charles@example.org
END:VEVENT
BEGIN:VEVENT
UID:planning@example.com
SUMMARY:Planning
DTSTAMP:20260901T000000Z
RECURRENCE-ID;TZID=Europe/Berlin:20260928T090000
DTSTART;TZID=Europe/Berlin:20260928T090000
DTEND;TZID=Europe/Berlin:20260928T100000
STATUS:CANCELLED
SEQUENCE:3
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:linus@example.org
END:VEVENT
END:VCALENDAR
`

func TestDeletingAMeetingSeriesTellsGuestsOfSingleOccurrences(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	path := testCalendar + "planning.ics"
	h.dav.save(path, parseICS(t, meetingWithOccurrenceGuests))

	r := h.do(http.MethodDelete, "/calendar/events/"+pathParam(path)+"?notify=1", nil)
	h.expect(r, http.StatusOK)

	byRecipient := map[string]*ical.Calendar{}
	for _, m := range mails.messages() {
		method, cal, _ := calendarPart(t, m)
		if method != "CANCEL" {
			t.Fatalf("%s received a %s", recipients(m), method)
		}
		for _, to := range m.to {
			if byRecipient[to] != nil {
				t.Errorf("%s was told twice", to)
			}
			byRecipient[to] = cal
		}
	}
	var told []string
	for to := range byRecipient {
		told = append(told, to)
	}
	slices.Sort(told)
	// Edsger's occurrence is over, and Linus's was cancelled before: neither
	// has anything left to hear.
	if strings.Join(told, ",") != "charles@example.org,grace@example.org" {
		t.Errorf("told %v, want the series guest and the guest of the occurrence still to come", told)
	}

	// Each cancellation is newer than any revision a guest can hold, the
	// detached occurrence's included.
	if grace := byRecipient["grace@example.org"]; grace != nil {
		series := itip.Items(grace)
		if len(series) != 1 || series[0].Props.Get(ical.PropRecurrenceID) != nil || itip.Sequence(series[0]) <= 4 {
			t.Errorf("Grace's cancellation is not of the entire series at a newer revision: %d items, sequence %d", len(series), itip.Sequence(series[0]))
		}
	}
	charles := byRecipient["charles@example.org"]
	if charles == nil {
		t.FailNow()
	}
	occurrence := itip.Items(charles)
	if len(occurrence) != 1 {
		t.Fatalf("Charles's cancellation has %d items, want his occurrence", len(occurrence))
	}
	item := occurrence[0]
	status, _ := item.Props.Text(ical.PropStatus)
	if id := item.Props.Get(ical.PropRecurrenceID); id == nil || id.Value != "20260921T090000" || id.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" {
		t.Errorf("Charles's cancellation names occurrence %+v, want 21 September", id)
	}
	if status != "CANCELLED" || itip.Sequence(item) <= 4 || itip.Attendee(item, "charles@example.org") == nil {
		t.Errorf("Charles's cancellation: status %q, sequence %d, lists him %v", status, itip.Sequence(item), itip.Attendee(item, "charles@example.org") != nil)
	}
}
