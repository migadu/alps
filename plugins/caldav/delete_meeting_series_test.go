package alpscaldav

import (
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/davsave"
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

func TestDeletingAMeetingSeriesRefusesConcurrentOrganizerUpdate(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	path := testCalendar + "planning.ics"
	meeting := parseICS(t, meetingWithOccurrenceGuests)
	updated := itip.Clone(meeting)
	master := itip.Master(updated)
	itip.SetSequence(master, 8)
	guest := ical.NewProp(ical.PropAttendee)
	guest.Value = "mailto:new-guest@example.org"
	master.Props.Add(guest)

	var h *harness
	var originalVersion string
	h = startHarness(t, harnessOptions{smtp: smtpURL, wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == http.MethodDelete && r.URL.Path == path {
				// A different client saves after ALPS reads the meeting and
				// before the DAV server checks the DELETE's precondition.
				version := h.dav.save(path, updated)
				if match := r.Header.Get("If-Match"); match != "" {
					if !davsave.Same(match, originalVersion) {
						t.Errorf("DELETE guarded version %q, want the inspected %q", match, originalVersion)
					}
					if !davsave.Same(match, version) {
						w.WriteHeader(http.StatusPreconditionFailed)
						return
					}
				}
			}
			next.ServeHTTP(w, r)
		})
	}})
	originalVersion = h.dav.save(path, meeting)
	response := h.do(http.MethodDelete, "/calendar/events/"+pathParam(path)+"?notify=1", nil)
	if response.status != http.StatusPreconditionFailed {
		t.Errorf("DELETE status %d, want 412: %s", response.status, response.body)
	}
	if sent := mails.messages(); len(sent) != 0 {
		t.Errorf("sent %d cancellations from a stale version", len(sent))
	}
	stored := itip.Master(h.dav.get(t, path).Data)
	if itip.Sequence(stored) != 8 || itip.Attendee(stored, "new-guest@example.org") == nil {
		t.Error("concurrent meeting version and new guest were not preserved")
	}
}

func TestDeletingAMeetingSeriesTellsGuestsOfActiveRanges(t *testing.T) {
	rangeMeeting := strings.Replace(meetingWithOccurrenceGuests,
		"RECURRENCE-ID;TZID=Europe/Berlin:20260907T090000",
		"RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20260907T090000", 1)
	const nextRange = `BEGIN:VEVENT
UID:planning@example.com
SUMMARY:Planning
DTSTAMP:20260908T000000Z
RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20260914T090000
DTSTART;TZID=Europe/Berlin:20260914T090000
DTEND;TZID=Europe/Berlin:20260914T100000
SEQUENCE:5
ORGANIZER:mailto:ada@example.com
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
END:VEVENT
END:VCALENDAR
`
	shifted, _, _ := strings.Cut(rangeMeeting, "BEGIN:VEVENT\nUID:planning@example.com\nSUMMARY:Planning with Charles")
	shifted = strings.Replace(shifted, "RRULE:FREQ=WEEKLY;COUNT=6", "RRULE:FREQ=WEEKLY;COUNT=2", 1)
	shifted = strings.Replace(shifted, "RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20260907T090000\n"+
		"DTSTART;TZID=Europe/Berlin:20260907T090000\nDTEND;TZID=Europe/Berlin:20260907T100000",
		"RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20260907T090000\n"+
			"DTSTART;TZID=Europe/Berlin:20260907T150000\nDTEND;TZID=Europe/Berlin:20260907T160000", 1) + "END:VCALENDAR\n"
	for _, tc := range []struct {
		name, fixture string
		until         time.Time
		slot          string
	}{
		{"passed anchor with future rule slots", rangeMeeting, testNow.AddDate(0, 1, 0), "20261005T090000"},
		{"passed anchor with a distant extra date", strings.Replace(rangeMeeting,
			"RRULE:FREQ=WEEKLY;COUNT=6", "RDATE;TZID=Europe/Berlin:20360908T090000", 1), testNow.AddDate(11, 0, 0), "20360908T090000"},
		{"last rule slot shifted into the future", shifted, testNow.AddDate(0, 1, 0), "20260914T090000"},
		{"superseded range without any future slots", strings.Replace(rangeMeeting, "END:VCALENDAR\n", nextRange, 1), testNow.AddDate(0, 1, 0), ""},
		{"last future slot excluded", strings.Replace(rangeMeeting,
			"RRULE:FREQ=WEEKLY;COUNT=6", "EXDATE;TZID=Europe/Berlin:20261005T090000\nRDATE;TZID=Europe/Berlin:20261005T090000", 1), testNow.AddDate(0, 1, 0), ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mails, smtpURL := startMailRecorder(t)
			h := startHarness(t, harnessOptions{smtp: smtpURL})
			path := testCalendar + "planning.ics"
			cal := parseICS(t, tc.fixture)
			revision := 0
			for _, item := range itip.Items(cal) {
				revision = max(revision, itip.Sequence(item))
			}
			const recipient = "edsger@example.org"
			next, err := occurrences(t.Context(), cal, itip.Master(cal), testNow, tc.until)
			if err != nil {
				t.Fatal(err)
			}
			if future := slices.ContainsFunc(next, func(instance eventOccurrence) bool {
				return itip.Attendee(instance.item, recipient) != nil
			}); future != (tc.slot != "") {
				t.Fatalf("fixture future instances for guest = %v, want %v", future, tc.slot != "")
			}
			h.dav.save(path, cal)

			h.expect(h.do(http.MethodDelete, "/calendar/events/"+pathParam(path)+"?notify=1", nil), http.StatusOK)
			count := 0
			for _, mail := range mails.messages() {
				if !slices.Contains(mail.to, recipient) {
					continue
				}
				count++
				method, cancellation, _ := calendarPart(t, mail)
				items := itip.Items(cancellation)
				if method != itip.MethodCancel || len(items) != 1 {
					t.Fatalf("got %s with %d items, want one range cancellation", method, len(items))
				}
				id := items[0].Props.Get(ical.PropRecurrenceID)
				if id == nil || id.Value != tc.slot || id.Params.Get(ical.ParamRange) != thisAndFuture ||
					id.Params.Get(ical.ParamTimezoneID) != "Europe/Berlin" || itip.Sequence(items[0]) <= revision {
					t.Errorf("cancellation recurrence = %v at revision %d, want range from %s at a newer revision", id, itip.Sequence(items[0]), tc.slot)
				}
				if _, end, _, ok := itemTimes(cancellation, items[0]); !ok || !end.After(testNow) {
					t.Errorf("cancellation instance ends at %v, want its effective future time", end)
				}
			}
			want := 0
			if tc.slot != "" {
				want = 1
			}
			if count != want {
				t.Errorf("sent %d cancellations to the range guest, want %d", count, want)
			}
		})
	}
}
