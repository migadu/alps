package alpscaldav

import (
	"fmt"
	"maps"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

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
	// Moved a day earlier, the occurrence starts on the day that a midnight
	// 13 hours east of UTC falls on in UTC, and that midnight is nearer the
	// start of the day it was moved to than of its original day.
	moveEarlier := strings.NewReplacer(
		"DTSTART;VALUE=DATE:20260923", "DTSTART;VALUE=DATE:20260922",
		"DTEND;VALUE=DATE:20260924", "DTEND;VALUE=DATE:20260923",
	)
	singleEarlier := moveEarlier.Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", itip.NeedsAction))
	rangeEarlier := moveEarlier.Replace(offsiteDay(1, ";RANGE=THISANDFUTURE;VALUE=DATE:20260923", "Offsite", itip.NeedsAction))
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
		{"standalone a day earlier, Tonga midnight", singleEarlier, "20260923", "20260922", "20260923", "20260922T110000Z", 1},
		{"range a day earlier, Auckland midnight", series + rangeEarlier, "20260930", "20260929", "20260930", "20260929T110000Z", 3},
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
	series := strings.Replace(offsite, "SUMMARY:", "RRULE:FREQ=WEEKLY;COUNT=3\nSUMMARY:", 1)

	// The update names the 23rd with a midnight in UTC. Moved a day earlier,
	// the occurrence starts on the day that Tonga's midnight, 13 hours east of
	// UTC, falls on in UTC.
	for _, tc := range []struct {
		name, master, start, end, updateID string
		wantItems                          int
	}{
		{"standalone", "", "20260924", "20260925", "20260923T100000Z", 1},
		{"in a series", series, "20260924", "20260925", "20260923T100000Z", 2},
		{"standalone a day earlier", "", "20260922", "20260923", "20260922T110000Z", 1},
		{"in a series a day earlier", series, "20260922", "20260923", "20260922T110000Z", 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			moveDates := strings.NewReplacer(
				"DTSTART;VALUE=DATE:20260923", "DTSTART;VALUE=DATE:"+tc.start,
				"DTEND;VALUE=DATE:20260924", "DTEND;VALUE=DATE:"+tc.end,
			)
			original := moveDates.Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", itip.Accepted))
			withReminder := strings.Replace(original, "END:VEVENT", alarm+"END:VEVENT", 1)
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			path := testCalendar + "offsite.ics"
			h.dav.save(path, parseICS(t, header+tc.master+withReminder+"END:VCALENDAR\n"))

			update := moveDates.Replace(offsiteDay(2, ":"+tc.updateID, title, itip.NeedsAction))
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
			if valueIn(item, ical.PropDateTimeStart) != tc.start || valueIn(item, ical.PropDateTimeEnd) != tc.end {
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

// The attendee was invited to the 23rd alone, and it was moved a day earlier.
// The organizer cancels the 23rd and names it with Tonga's midnight, 13 hours
// east of UTC, which falls on the 22nd in UTC. The moved occurrence goes.
func TestCancellingAnAllDayOccurrenceMovedADayEarlier(t *testing.T) {
	const header = "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"
	moveEarlier := strings.NewReplacer(
		"DTSTART;VALUE=DATE:20260923", "DTSTART;VALUE=DATE:20260922",
		"DTEND;VALUE=DATE:20260924", "DTEND;VALUE=DATE:20260923",
	)
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	h.dav.save(testCalendar+"offsite.ics", parseICS(t, header+
		moveEarlier.Replace(offsiteDay(1, ";VALUE=DATE:20260923", "Offsite", itip.Accepted))+"END:VCALENDAR\n"))

	cancel := strings.Replace(moveEarlier.Replace(offsiteDay(2, ":20260922T110000Z", "Offsite", itip.NeedsAction)),
		"SUMMARY:", "STATUS:CANCELLED\nSUMMARY:", 1)
	uid := h.deliver("grace@example.org", "Cancelled", header+"METHOD:CANCEL\n"+cancel+"END:VCALENDAR\n")
	if view := h.invitation(uid); view.State != invCancel {
		t.Fatalf("invitation state %q, want a cancellation", view.State)
	}
	h.expect(h.do(http.MethodPost, "/calendar/invitation/apply", invitationRequest{Mailbox: "INBOX", UID: uid}), http.StatusOK)

	if got := listedOffsite(t, h); len(got) != 0 {
		t.Fatalf("listed %q after the cancellation, want nothing", got)
	}
}

// offsiteWithExtraDay is an all-day series on Wednesdays from September 16
// that another app gave Tuesday the 22nd as an extra date, written as the
// Berlin midnight in UTC. extra goes into the series, others after it.
func offsiteWithExtraDay(extra, others string) string {
	return "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:offsite\nDTSTAMP:20260901T000000Z\n" +
		"DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917\nRRULE:FREQ=WEEKLY;COUNT=3\nRDATE:20260921T220000Z\n" +
		extra + "SUMMARY:Offsite\nEND:VEVENT\n" + others + "END:VCALENDAR\n"
}

// The extra date is listed on the 22nd, the day it names, as an exclusion or
// a moved occurrence that names it in UTC is, and as one that names it as a
// date is. Each removes or moves that one day.
func TestAnAllDayExtraDateNamedInUTCKeepsItsDay(t *testing.T) {
	moved := "BEGIN:VEVENT\nUID:offsite\nDTSTAMP:20260901T000000Z\nRECURRENCE-ID%s\n" +
		"DTSTART;VALUE=DATE:20260924\nDTEND;VALUE=DATE:20260925\nSUMMARY:Moved\nEND:VEVENT\n"
	series := map[string]string{"2026-09-16": "2026-09-16", "2026-09-22": "2026-09-22", "2026-09-23": "2026-09-23", "2026-09-30": "2026-09-30"}
	without := maps.Clone(series)
	delete(without, "2026-09-22")
	withMove := maps.Clone(series)
	withMove["2026-09-22"] = "2026-09-24"
	for _, tc := range []struct {
		name, extra, others string
		want                map[string]string
	}{
		{"listed", "", "", series},
		{"excluded in UTC", "EXDATE:20260921T220000Z\n", "", without},
		{"excluded as a date", "EXDATE;VALUE=DATE:20260922\n", "", without},
		{"excluded at midnight 13 hours east of UTC", "EXDATE:20260921T110000Z\n", "", without},
		{"moved in UTC", "", fmt.Sprintf(moved, ":20260921T220000Z"), withMove},
		{"moved as a date", "", fmt.Sprintf(moved, ";VALUE=DATE:20260922"), withMove},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			h.dav.returnWholeObjects = true
			h.dav.save(testCalendar+"offsite.ics", parseICS(t, offsiteWithExtraDay(tc.extra, tc.others)))
			r := h.do(http.MethodGet, "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-15T00:00:00Z&instances=1", nil)
			h.expect(r, http.StatusOK)
			var result struct {
				Events []struct {
					EventData
					Key string `json:"recurrenceId"`
				}
			}
			h.decode(r, &result)
			got := make(map[string]string)
			for _, event := range result.Events {
				got[event.Key] = strings.TrimSuffix(event.Start, "T00:00:00Z")
			}
			if len(result.Events) != len(tc.want) || !maps.Equal(got, tc.want) {
				t.Fatalf("listed %d occurrences %v, want %v", len(result.Events), got, tc.want)
			}
		})
	}
}

// A new repeat from the extra date on starts the new series that day. The
// series it came from ends before it, and neither keeps the extra date.
func TestChangingTheRepeatFromAnAllDayExtraDateNamedInUTC(t *testing.T) {
	const source = testCalendar + "offsite.ics"
	h := newHarness(t)
	h.dav.returnWholeObjects = true
	version := h.dav.save(source, parseICS(t, offsiteWithExtraDay("", "")))
	r := h.do(http.MethodPost, "/calendar/events/"+pathParam(source)+"/edit", map[string]any{
		"summary":       "Offsite",
		"start":         "2026-09-22T00:00:00Z",
		"end":           "2026-09-23T00:00:00Z",
		"allDay":        true,
		"calendarPath":  testCalendar,
		"etag":          version,
		"recurrenceId":  "2026-09-22",
		"following":     true,
		"replaceRepeat": true,
		"repeatDraft":   repeatRule{Frequency: "DAILY", Interval: 1, Count: 2},
	})
	h.expect(r, http.StatusOK)
	var saved Saved
	h.decode(r, &saved)
	from := time.Date(2026, 9, 1, 0, 0, 0, 0, time.UTC)
	for name, path := range map[string]string{"earlier": source, "new": saved.Path} {
		cal := h.dav.get(t, path).Data
		listed, err := occurrences(t.Context(), cal, itip.Master(cal), from, from.AddDate(0, 2, 0))
		if err != nil {
			t.Fatal(err)
		}
		var days []string
		for _, occurrence := range listed {
			days = append(days, occurrence.start.Format(time.DateOnly))
		}
		want := map[string][]string{"earlier": {"2026-09-16"}, "new": {"2026-09-22", "2026-09-23"}}[name]
		if !slices.Equal(days, want) {
			t.Errorf("the %s series lists %v, want %v: %+v", name, days, want, itip.Master(cal).Props)
		}
	}
}
