package itip

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
)

func parse(t *testing.T, text string) *ical.Calendar {
	t.Helper()
	cal, err := ical.NewDecoder(strings.NewReader(strings.ReplaceAll(text, "\n", "\r\n"))).Decode()
	if err != nil {
		t.Fatalf("decoding: %v", err)
	}
	return cal
}

func encode(t *testing.T, cal *ical.Calendar) string {
	t.Helper()
	var b strings.Builder
	if err := ical.NewEncoder(&b).Encode(cal); err != nil {
		t.Fatalf("encoding: %v", err)
	}
	return b.String()
}

// As Google Calendar sends one: the organizer listed among the attendees.
const googleRequest = `BEGIN:VCALENDAR
PRODID:-//Google Inc//Google Calendar 70.9054//EN
VERSION:2.0
CALSCALE:GREGORIAN
METHOD:REQUEST
BEGIN:VEVENT
DTSTART:20260916T080000Z
DTEND:20260916T090000Z
DTSTAMP:20260914T101500Z
ORGANIZER;CN=Grace Hopper:mailto:grace@example.org
UID:7kukuqrfedlm2f9t5a6uq9m1jp@google.com
ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=TRUE
 ;CN=Grace Hopper;X-NUM-GUESTS=0:mailto:grace@example.org
ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=
 TRUE;CN=Ada@Example.com;X-NUM-GUESTS=0:mailto:Ada@Example.com
SEQUENCE:0
STATUS:CONFIRMED
SUMMARY:Compiler review
LOCATION:Room 4
BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:This is an event reminder
TRIGGER:-P0DT0H10M0S
END:VALARM
END:VEVENT
END:VCALENDAR
`

// As Outlook sends one: a Windows zone name, defined by the VTIMEZONE it
// carries.
const outlookRequest = `BEGIN:VCALENDAR
METHOD:REQUEST
PRODID:Microsoft Exchange Server 2010
VERSION:2.0
BEGIN:VTIMEZONE
TZID:W. Europe Standard Time
BEGIN:STANDARD
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
ORGANIZER;CN=Grace Hopper:mailto:grace@example.org
ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=Ada:mailto:ada@example.com
RRULE:FREQ=WEEKLY;BYDAY=WE
UID:040000008200E00074C5B7101A82E0080000000001
SUMMARY;LANGUAGE=en-US:Weekly sync
DTSTART;TZID=W. Europe Standard Time:20260916T100000
DTEND;TZID=W. Europe Standard Time:20260916T110000
SEQUENCE:0
DTSTAMP:20260914T101500Z
END:VEVENT
END:VCALENDAR
`

func TestAddressReadsMailtoOnly(t *testing.T) {
	for value, want := range map[string]string{
		"mailto:Ada@Example.com":    "ada@example.com",
		"MAILTO:ada@example.com":    "ada@example.com",
		" mailto:ada%40example.com": "ada@example.com",
		"urn:uuid:1234":             "",
		"mailto:not-an-address":     "",
	} {
		if got := Address(value); got != want {
			t.Errorf("Address(%q) = %q, want %q", value, got, want)
		}
	}
}

func TestTimeResolvesAWindowsZoneThroughItsVTIMEZONE(t *testing.T) {
	cal := parse(t, outlookRequest)
	start := Master(cal).Props.Get(ical.PropDateTimeStart)
	got, isDate, err := Time(cal, start)
	if err != nil || isDate {
		t.Fatalf("Time: %v, isDate %v", err, isDate)
	}
	// Mid-September is summer time, UTC+2.
	if want := time.Date(2026, 9, 16, 8, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Fatalf("read %v, want %v", got.UTC(), want)
	}

	// And after the last Sunday of October, standard time, UTC+1.
	winter := *start
	winter.Value = "20261104T100000"
	got, _, _ = Time(cal, &winter)
	if want := time.Date(2026, 11, 4, 9, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Fatalf("read %v in November, want %v", got.UTC(), want)
	}
}

func TestTimeUsesAKnownZoneAndReadsTheRestAsUTC(t *testing.T) {
	prop := ical.NewProp(ical.PropDateTimeStart)
	prop.Value = "20260916T100000"
	prop.Params.Set(ical.ParamTimezoneID, "America/New_York")
	got, _, err := Time(nil, prop)
	if err != nil || !got.Equal(time.Date(2026, 9, 16, 14, 0, 0, 0, time.UTC)) {
		t.Fatalf("New York: %v %v", got.UTC(), err)
	}
	prop.Params.Set(ical.ParamTimezoneID, "Nowhere Standard Time")
	if got, _, _ := Time(nil, prop); !got.Equal(time.Date(2026, 9, 16, 10, 0, 0, 0, time.UTC)) {
		t.Fatalf("an unknown zone read as %v", got)
	}
	date := ical.NewProp(ical.PropDateTimeStart)
	date.Value = "20260916"
	if got, isDate, _ := Time(nil, date); !isDate || got.Format("20060102") != "20260916" {
		t.Fatalf("a date read as %v, %v", got, isDate)
	}
}

// A listing reads the series' zone for each occurrence it generates, and a
// range that moves the later ones reads it again for each. The zone is read
// from the system once: reading a time in it again allocates nothing.
func TestZonedTimesReadTheirZoneOnce(t *testing.T) {
	prop := ical.NewProp(ical.PropDateTimeStart)
	prop.Value = "20261025T020000"
	prop.Params.Set(ical.ParamTimezoneID, "Europe/Berlin")
	instant := time.Date(2026, 10, 25, 1, 30, 0, 0, time.UTC)
	reads := map[string]func(){
		"Time": func() {
			if got, _, err := Time(nil, prop); err != nil || !got.Equal(time.Date(2026, 10, 25, 0, 0, 0, 0, time.UTC)) {
				t.Fatalf("Berlin at 02:00 on October 25 read as %v, %v", got.UTC(), err)
			}
		},
		"ZonedTime": func() {
			local, ok := ZonedTime(nil, instant, "Europe/Berlin")
			if _, offset := local.Zone(); !ok || local.Hour() != 2 || offset != 3600 {
				t.Fatalf("01:30 UTC on October 25 in Berlin is %v, %v", local, ok)
			}
		},
	}
	for name, read := range reads {
		read()
		if allocations := testing.AllocsPerRun(10, read); allocations != 0 {
			t.Errorf("%s allocated %v times for a zone it had read", name, allocations)
		}
	}
}

// A calendar can name any zone. The names kept stay within their bound, and
// a name beyond it, known or not, is still read.
func TestZoneNamesKeptStayWithinTheirBound(t *testing.T) {
	keptZones.Lock()
	before := keptZones.byName
	keptZones.byName = make(map[string]*time.Location)
	keptZones.Unlock()
	t.Cleanup(func() {
		keptZones.Lock()
		keptZones.byName = before
		keptZones.Unlock()
	})
	for i := range 2 * maxKeptZones {
		if _, ok := loadLocation(fmt.Sprintf("Nowhere/Zone %d", i)); ok {
			t.Fatalf("an unknown zone %d was found", i)
		}
	}
	if _, ok := loadLocation("Europe/Berlin"); !ok {
		t.Fatal("Europe/Berlin was not found once the names kept were full")
	}
	keptZones.RLock()
	defer keptZones.RUnlock()
	if keptZones.byName["Europe/Berlin"] == nil {
		t.Error("unknown TZIDs prevented a valid system zone from being cached")
	}
	if kept := len(keptZones.byName); kept > maxKeptZones {
		t.Fatalf("kept %d zone names, more than %d", kept, maxKeptZones)
	}
}

// Outlook and Exchange define their zones from 1601. Reading a time in one is
// about as much work as in the same zone defined from the year before.
// Allocations measure that work independently of the machine's speed. The
// zone rules kept are let go before each reading, so that each works the
// rules out, as the first reading of a year does.
func TestTimeReadsAZoneFrom1601WithoutWalkingTheCenturies(t *testing.T) {
	work := func(text string) float64 {
		cal := parse(t, text)
		start := Master(cal).Props.Get(ical.PropDateTimeStart)
		return testing.AllocsPerRun(10, func() {
			keptRules.Lock()
			clear(keptRules.byRule)
			keptRules.Unlock()
			if _, _, err := Time(cal, start); err != nil {
				t.Fatal(err)
			}
		})
	}
	from1601 := work(outlookRequest)
	from2025 := work(strings.ReplaceAll(outlookRequest, "DTSTART:1601", "DTSTART:2025"))
	if from1601 > 2*from2025 {
		t.Fatalf("a time in a zone from 1601 took %v allocations, from 2025 %v", from1601, from2025)
	}
}

func TestTimeKeepsTheYearsAndDatesOfAZoneRule(t *testing.T) {
	const october = `BEGIN:STANDARD
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
END:STANDARD
`
	for name, test := range map[string]struct {
		observances string
		offsets     map[string]string
	}{
		"summer time every other year": {october + `BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;INTERVAL=2;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
`, map[string]string{"20250701T120000": "+0200", "20260701T120000": "+0100", "20270701T120000": "+0200"}},
		"three summers": {october + `BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;COUNT=3;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
`, map[string]string{"16030701T120000": "+0200", "16040701T120000": "+0100", "20260701T120000": "+0100"}},
		"rules from late in their first year": {`BEGIN:STANDARD
DTSTART:19961027T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:19810329T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
`, map[string]string{"20260118T090000": "+0100", "20260705T090000": "+0200", "20261231T090000": "+0100"}},
		"summer time from each leap day": {october + `BEGIN:DAYLIGHT
DTSTART:16040229T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY
END:DAYLIGHT
`, map[string]string{"20240701T120000": "+0200", "20250701T120000": "+0100", "20260701T120000": "+0100", "20280701T120000": "+0200"}},
	} {
		t.Run(name, func(t *testing.T) {
			cal := parse(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:test\nBEGIN:VTIMEZONE\nTZID:Test Zone\n"+
				test.observances+"END:VTIMEZONE\nEND:VCALENDAR\n")
			for wall, want := range test.offsets {
				prop := ical.NewProp(ical.PropDateTimeStart)
				prop.Value = wall
				prop.Params.Set(ical.ParamTimezoneID, "Test Zone")
				if got, _, err := Time(cal, prop); err != nil || got.Format("-0700") != want {
					t.Errorf("%s read as %v (%v), want offset %s", wall, got, err, want)
				}
			}
		})
	}
}

func TestReplyNamesOnlyTheAttendeeWithoutAlarms(t *testing.T) {
	cal := Stored(parse(t, googleRequest))
	if !Answer(cal, "ada@example.com", Accepted) {
		t.Fatal("Ada is an attendee")
	}
	now := time.Date(2026, 9, 14, 12, 0, 0, 0, time.UTC)
	reply, err := Reply(cal, "ada@example.com", now)
	if err != nil {
		t.Fatal(err)
	}
	if Method(reply) != MethodReply {
		t.Fatalf("method %q", Method(reply))
	}
	item := Master(reply)
	attendees := Attendees(item)
	if len(attendees) != 1 || attendees[0].Address != "ada@example.com" || attendees[0].Status != Accepted {
		t.Fatalf("attendees %+v", attendees)
	}
	if Organizer(item).Address != "grace@example.org" || UID(item) != "7kukuqrfedlm2f9t5a6uq9m1jp@google.com" {
		t.Fatalf("organizer or UID lost: %s", encode(t, reply))
	}
	if hasAlarm(item) {
		t.Fatal("the reply carries the attendee's reminder")
	}
	if got, _ := stamp(item); !got.Equal(now) {
		t.Fatalf("stamped %v", got)
	}
	// The copy itself is untouched by building the reply.
	if len(Attendees(Master(cal))) != 2 || !hasAlarm(Master(cal)) {
		t.Fatal("building the reply changed the stored copy")
	}
	encode(t, reply)

	if _, err := Reply(cal, "mallory@example.net", now); !errors.Is(err, ErrNotInvited) {
		t.Fatalf("a reply for someone not invited: %v", err)
	}
}

func TestStoredDropsMethod(t *testing.T) {
	cal := Stored(parse(t, googleRequest))
	if Method(cal) != "" || !strings.Contains(encode(t, cal), "SUMMARY:Compiler review") {
		t.Fatalf("stored copy: %s", encode(t, cal))
	}
}

func TestNewerComparesSequenceThenStamp(t *testing.T) {
	a := Master(parse(t, googleRequest))
	b := Master(parse(t, googleRequest))
	if Newer(a, b) || Newer(b, a) {
		t.Fatal("the same revision is newer than itself")
	}
	b.Props.SetDateTime(ical.PropDateTimeStamp, time.Date(2026, 9, 15, 0, 0, 0, 0, time.UTC))
	if !Newer(b, a) || Newer(a, b) {
		t.Fatal("a later stamp at the same sequence is not newer")
	}
	SetSequence(a, 1)
	if !Newer(a, b) {
		t.Fatal("a higher sequence stamped earlier is not newer")
	}
}

func TestUpdateKeepsTheAnswerUnlessMoved(t *testing.T) {
	stored := Stored(parse(t, googleRequest))
	Answer(stored, "ada@example.com", Accepted)

	renamed := parse(t, googleRequest)
	// The organizer's update carries no reminder; the attendee's own stays.
	dropAlarms(Master(renamed))
	Master(renamed).Props.SetText(ical.PropSummary, "Compiler review (room change)")
	SetSequence(Master(renamed), 1)
	got := Update(stored, renamed, "ada@example.com")
	if Method(got) != "" {
		t.Fatal("the updated copy carries METHOD")
	}
	if s := partyOf(Attendee(Master(got), "ada@example.com")).Status; s != Accepted {
		t.Fatalf("a renamed meeting lost the answer: %s", s)
	}
	if text, _ := Master(got).Props.Text(ical.PropSummary); text != "Compiler review (room change)" {
		t.Fatalf("summary %q", text)
	}
	if !hasAlarm(Master(got)) {
		t.Fatal("the attendee's reminder was dropped")
	}

	moved := parse(t, googleRequest)
	Master(moved).Props.Get(ical.PropDateTimeStart).Value = "20260917T080000Z"
	Master(moved).Props.Get(ical.PropDateTimeEnd).Value = "20260917T090000Z"
	SetSequence(Master(moved), 2)
	got = Update(stored, moved, "ada@example.com")
	if s := partyOf(Attendee(Master(got), "ada@example.com")).Status; s != NeedsAction {
		t.Fatalf("a moved meeting kept the answer to the old time: %s", s)
	}
}

// An attendee's copy of an all-day series, with the 23rd stored on its own
// under the given RECURRENCE-ID line.
func allDaySeries(t *testing.T, method, recurrenceID string) *ical.Calendar {
	t.Helper()
	item := `BEGIN:VEVENT
UID:offsite
DTSTAMP:20260901T000000Z
SEQUENCE:1
DTSTART;VALUE=DATE:20260923
DTEND;VALUE=DATE:20260924
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com
SUMMARY:Offsite
END:VEVENT
`
	series := strings.Replace(item, "DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924\n",
		"DTSTART;VALUE=DATE:20260916\nDTEND;VALUE=DATE:20260917\nRRULE:FREQ=WEEKLY;COUNT=3\n", 1)
	occurrence := strings.Replace(item, "SEQUENCE:1\n", "SEQUENCE:1\n"+recurrenceID+"\n", 1)
	return parse(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+method+series+occurrence+"END:VCALENDAR\n")
}

// The organizer's app and the attendee's can name an occurrence of an
// all-day series, one with a date and the other with a time in its zone. An
// update or cancellation of that occurrence is for the day all the same.
func TestUpdateAndCancelNameAnAllDayOccurrenceByItsDay(t *testing.T) {
	const date, midnight = "RECURRENCE-ID;VALUE=DATE:20260923", "RECURRENCE-ID;TZID=Europe/Berlin:20260923T000000"
	for name, ids := range map[string][2]string{
		"stored as a date, sent with a time": {date, midnight},
		"stored with a time, sent as a date": {midnight, date},
	} {
		stored, sent := ids[0], ids[1]
		t.Run(name, func(t *testing.T) {
			copy := allDaySeries(t, "", stored)
			Attendee(Items(copy)[1], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Accepted)
			updated := Update(copy, allDaySeries(t, "METHOD:REQUEST\n", sent), "ada@example.com")
			if len(Items(updated)) != 2 || partyOf(Attendee(Items(updated)[1], "ada@example.com")).Status != Accepted {
				t.Errorf("the update dropped the answer to the 23rd: %s", encode(t, updated))
			}

			cancel := allDaySeries(t, "METHOD:CANCEL\n", sent)
			cancel.Children = Items(cancel)[1:]
			if ApplyCancel(copy, cancel) {
				t.Fatal("cancelling the 23rd removed the series")
			}
			if items := Items(copy); len(items) != 1 {
				t.Errorf("the cancelled 23rd is still stored on its own: %s", encode(t, copy))
			}
		})
	}
}

func TestUpdateNamesAnIncomingOverrideByItsOwnSeries(t *testing.T) {
	const incomingID = "20260922T100000Z"
	stored := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
	Attendee(Items(stored)[1], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Accepted)
	request := allDaySeries(t, "METHOD:REQUEST\n", "RECURRENCE-ID:"+incomingID)
	Master(request).Props.Get(ical.PropRecurrenceRule).Value = "FREQ=WEEKLY;BYDAY=TU,WE;COUNT=6"

	updated := Update(stored, request, "ada@example.com")
	item := Items(updated)[1]
	if got := item.Props.Get(ical.PropRecurrenceID).Value; got != incomingID {
		t.Errorf("the incoming Tuesday was stored with RECURRENCE-ID %s, want %s", got, incomingID)
	}
	if got := partyOf(Attendee(item, "ada@example.com")).Status; got != NeedsAction {
		t.Errorf("the incoming Tuesday took the answer from Wednesday: %s", got)
	}
}

func TestDetachedAllDayCopiesUseTheirOriginalDates(t *testing.T) {
	stored := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
	first := Items(stored)[1]
	first.Props.Get(ical.PropDateTimeStart).Value = "20260924"
	first.Props.Get(ical.PropDateTimeEnd).Value = "20260925"
	second := CloneComponent(first)
	second.Props.Get(ical.PropRecurrenceID).Value = "20260924"
	second.Props.Get(ical.PropDateTimeStart).Value = "20260925"
	second.Props.Get(ical.PropDateTimeEnd).Value = "20260926"
	stored.Children = []*ical.Component{first, second}

	// Honolulu's September 23 midnight refers to the first slot even though
	// that occurrence was moved to the second slot's original day.
	cancel := allDaySeries(t, "METHOD:CANCEL\n", "RECURRENCE-ID:20260923T100000Z")
	cancel.Children = Items(cancel)[1:]
	copy := Clone(stored)
	if gone := ApplyCancel(copy, cancel); gone || len(Items(copy)) != 1 || Master(copy).Props.Get(ical.PropRecurrenceID).Value != "20260924" {
		t.Errorf("cancellation of September 23 did not leave September 24: %s", encode(t, copy))
	}

	for _, test := range []struct{ id, wantDay string }{
		{"20260923T100000Z", "20260923"}, // Both slots exist. Prefer the nearer midnight.
		{"20260923T120000Z", "20260924"}, // At noon, prefer the following day.
	} {
		t.Run(test.id, func(t *testing.T) {
			copy := Clone(stored)
			reply := allDaySeries(t, "METHOD:REPLY\n", "RECURRENCE-ID:"+test.id)
			reply.Children = Items(reply)[1:]
			Attendee(Items(reply)[0], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Tentative)
			if !HoldsReply(copy, reply) {
				t.Fatal("the stored copy should hold the reply's slot")
			}
			if changed, err := ApplyReply(copy, reply); err != nil || !changed {
				t.Fatalf("changed %v, err %v", changed, err)
			}
			for _, item := range Items(copy) {
				day := item.Props.Get(ical.PropRecurrenceID).Value
				if got := partyOf(Attendee(item, "ada@example.com")).Status; (got == Tentative) != (day == test.wantDay) {
					t.Errorf("slot %s has status %s, wanted Tentative only for %s", day, got, test.wantDay)
				}
			}
		})
	}
}

// The attendee's copy holds a change from the 23rd on (RANGE=THISANDFUTURE).
// The organizer cancels just the 23rd, in either form. That day goes, and the
// change still governs the 30th.
func TestApplyCancelOfARangeFirstOccurrenceKeepsTheRange(t *testing.T) {
	const midnight = "TZID=Europe/Berlin:20260923T000000"
	for name, test := range map[string]struct {
		stored, sent string
		timed        bool
		exdate       string
	}{
		"all-day, stored as a date, sent with a time": {"VALUE=DATE:20260923", midnight, false, "VALUE=DATE:20260923"},
		"all-day, stored with a time, sent as a date": {midnight, "VALUE=DATE:20260923", false, "VALUE=DATE:20260923"},
		"all-day, both as a date":                     {"VALUE=DATE:20260923", "VALUE=DATE:20260923", false, "VALUE=DATE:20260923"},
		"timed, both in UTC":                          {"VALUE=DATE-TIME:20260923T080000Z", "VALUE=DATE-TIME:20260923T080000Z", true, "VALUE=DATE-TIME:20260923T080000Z"},
	} {
		t.Run(name, func(t *testing.T) {
			series := func(method, id string) *ical.Calendar {
				cal := allDaySeries(t, method, "RECURRENCE-ID;"+id)
				if test.timed {
					for _, item := range Items(cal) {
						for _, prop := range []*ical.Prop{item.Props.Get(ical.PropDateTimeStart), item.Props.Get(ical.PropDateTimeEnd)} {
							prop.Params.Del(ical.ParamValue)
							prop.Value += "T080000Z"
						}
					}
				}
				return cal
			}
			copy := series("", test.stored)
			changed := Items(copy)[1]
			changed.Props.Get(ical.PropRecurrenceID).Params.Set(ical.ParamRange, "THISANDFUTURE")
			changed.Props.SetText(ical.PropSummary, "Offsite, new venue")
			cancel := series("METHOD:CANCEL\n", test.sent)
			cancel.Children = Items(cancel)[1:]
			if ApplyCancel(copy, cancel) {
				t.Fatal("cancelling the 23rd removed the series")
			}
			items := Items(copy)
			if len(items) != 2 || rangeID(items[1]) == nil {
				t.Fatalf("cancelling the 23rd took the change for the 30th with it: %s", encode(t, copy))
			}
			exdates := Master(copy).Props[ical.PropExceptionDates]
			want := strings.SplitN(test.exdate, ":", 2)
			valueType := strings.TrimPrefix(want[0], "VALUE=")
			if len(exdates) != 1 || exdates[0].Value != want[1] || (exdates[0].Params.Get(ical.ParamValue) != valueType &&
				!(valueType == "DATE-TIME" && exdates[0].Params.Get(ical.ParamValue) == "")) {
				t.Fatalf("the 23rd is not excluded as %s in the series' own form: %+v", test.exdate, exdates)
			}
		})
	}
}

// The attendee's copy holds a change from the 23rd on, and the organizer's
// update names it in the other form. It stays one change from the 23rd on.
func TestUpdateKeepsARangeNamedInTheOtherForm(t *testing.T) {
	const date, midnight = "RECURRENCE-ID;RANGE=THISANDFUTURE;VALUE=DATE:20260923", "RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Berlin:20260923T000000"
	for name, ids := range map[string][2]string{
		"stored as a date, sent with a time": {date, midnight},
		"stored with a time, sent as a date": {midnight, date},
	} {
		stored, sent := ids[0], ids[1]
		t.Run(name, func(t *testing.T) {
			copy := allDaySeries(t, "", stored)
			Attendee(Items(copy)[1], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Accepted)
			// The change reached the attendee after the series was last sent.
			Items(copy)[1].Props.SetDateTime(ical.PropDateTimeStamp, time.Date(2026, 9, 2, 0, 0, 0, 0, time.UTC))
			updated := Update(copy, allDaySeries(t, "METHOD:REQUEST\n", sent), "ada@example.com")
			items := Items(updated)
			if len(items) != 2 || rangeID(items[1]) == nil || partyOf(Attendee(items[1], "ada@example.com")).Status != Accepted {
				t.Fatalf("the update did not keep one change from the 23rd with the answer: %s", encode(t, updated))
			}
		})
	}
}

// The organizer cancels an all-day series from the 23rd on, naming that day
// in the other form than the attendee's copy. The copy's occurrence of the
// 23rd goes, and the cancellation is kept as a DATE, the series' own form.
func TestApplyRangeCancelNamesAnAllDaySeriesByDay(t *testing.T) {
	const date, midnight = "VALUE=DATE:20260923", "TZID=Europe/Berlin:20260923T000000"
	for name, ids := range map[string][2]string{
		"stored as a date, sent with a time": {date, midnight},
		"stored with a time, sent as a date": {midnight, date},
	} {
		stored, sent := ids[0], ids[1]
		t.Run(name, func(t *testing.T) {
			copy := allDaySeries(t, "", "RECURRENCE-ID;"+stored)
			cancel := allDaySeries(t, "METHOD:CANCEL\n", "RECURRENCE-ID;RANGE=THISANDFUTURE;"+sent)
			cancel.Children = Items(cancel)[1:]
			if ApplyCancel(copy, cancel) {
				t.Fatal("cancelling from the 23rd on removed the series")
			}
			items := Items(copy)
			if len(items) != 2 || items[1].Props.Get(ical.PropStatus) == nil {
				t.Fatalf("the 23rd is still stored on its own beside the cancellation: %s", encode(t, copy))
			}
			id := rangeID(items[1])
			if id == nil || id.Value != "20260923" || id.Params.Get(ical.ParamValue) != string(ical.ValueDate) {
				t.Fatalf("the cancellation from the 23rd on is not named as a date: %s", encode(t, copy))
			}
		})
	}
}

// The attendee's copy holds the organizer's cancellation from the 23rd on,
// which arrived after an update that still changes the series from the 30th
// on. That change, named in the other form, is cancelled with the rest.
func TestUpdateKeepsAnAllDayRangeCancelledInTheOtherForm(t *testing.T) {
	const date, midnight = "VALUE=DATE:202609", "TZID=Europe/Berlin:202609"
	for name, ids := range map[string][2]string{
		"stored as a date, sent with a time": {date, midnight},
		"stored with a time, sent as a date": {midnight, date},
	} {
		stored, sent := ids[0], ids[1]
		t.Run(name, func(t *testing.T) {
			day := func(form, n string) string {
				if strings.HasPrefix(form, "TZID") {
					return form + n + "T000000"
				}
				return form + n
			}
			copy := allDaySeries(t, "", "RECURRENCE-ID;RANGE=THISANDFUTURE;"+day(stored, "23"))
			cancelled := Items(copy)[1]
			cancelled.Props.SetText(ical.PropStatus, "CANCELLED")
			cancelled.Props.SetDateTime(ical.PropDateTimeStamp, time.Date(2026, 9, 5, 0, 0, 0, 0, time.UTC))

			request := allDaySeries(t, "METHOD:REQUEST\n", "RECURRENCE-ID;RANGE=THISANDFUTURE;"+day(sent, "30"))
			later := Items(request)[1]
			later.Props.Get(ical.PropDateTimeStart).Value = "20260930"
			later.Props.Get(ical.PropDateTimeEnd).Value = "20261001"
			later.Props.SetText(ical.PropSummary, "Offsite, new venue")

			updated := Update(copy, request, "ada@example.com")
			if items := Items(updated); len(items) != 2 || items[1].Props.Get(ical.PropStatus) == nil {
				t.Fatalf("the older change from the 30th on outlived the cancellation from the 23rd: %s", encode(t, updated))
			}
		})
	}
}

// An organizer's app east of UTC that writes an all-day occurrence in UTC
// names that day's local midnight, which falls on the UTC evening before: the
// Berlin 23rd is 20260922T220000Z, the Auckland one 20260922T110000Z, the New
// York one 20260923T040000Z. Of the UTC date and the next day, the one that is
// a day of the series is meant; where both are, the nearer midnight.
func TestApplyCancelReadsAnAllDayOccurrenceInUTCAsItsLocalDay(t *testing.T) {
	for name, test := range map[string]struct{ rule, sent string }{
		"weekly, from Berlin":                     {"FREQ=WEEKLY;COUNT=3", "20260922T220000Z"},
		"weekly, from Auckland":                   {"FREQ=WEEKLY;COUNT=3", "20260922T110000Z"},
		"weekly, from New York":                   {"FREQ=WEEKLY;COUNT=3", "20260923T040000Z"},
		"daily, from Berlin, the nearer midnight": {"FREQ=DAILY;COUNT=10", "20260922T220000Z"},
	} {
		t.Run(name, func(t *testing.T) {
			copy := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
			Master(copy).Props.Get(ical.PropRecurrenceRule).Value = test.rule
			cancel := allDaySeries(t, "METHOD:CANCEL\n", "RECURRENCE-ID:"+test.sent)
			cancel.Children = Items(cancel)[1:]
			if ApplyCancel(copy, cancel) {
				t.Fatal("cancelling the 23rd removed the series")
			}
			if len(Items(copy)) != 1 {
				t.Errorf("the 23rd is still stored on its own: %s", encode(t, copy))
			}
			exdates := Master(copy).Props[ical.PropExceptionDates]
			if len(exdates) != 1 || exdates[0].Value != "20260923" || exdates[0].Params.Get(ical.ParamValue) != string(ical.ValueDate) {
				t.Errorf("excluded %+v, want the 23rd as a date", exdates)
			}
		})
	}
}

// Local midnight west of UTC, down to -12:00, is on the same UTC date at
// 12:00 at the latest; east of UTC, up to +14:00, it is on the UTC evening
// before, from 10:00. A UTC time outside 10:00 to 12:00 therefore names one
// day only, whatever days the series has: a Tuesday at 04:00Z is New York's
// Tuesday, and a Wednesday at 15:00Z is Tokyo's Thursday. Only inside it are
// the series and then the nearer midnight asked.
func TestOccurrenceDayOfAUTCTimeFollowsTheOffsetsThatReachIt(t *testing.T) {
	for _, test := range []struct{ rule, sent, want string }{
		{"FREQ=WEEKLY;COUNT=3", "20260922T040000Z", "20260922"},
		{"FREQ=WEEKLY;COUNT=3", "20260922T090000Z", "20260922"},
		{"FREQ=WEEKLY;COUNT=3", "20260923T150000Z", "20260924"},
		{"FREQ=WEEKLY;COUNT=3", "20260922T150000Z", "20260923"},
		{"FREQ=WEEKLY;COUNT=3", "20260922T220000Z", "20260923"},
		{"FREQ=WEEKLY;COUNT=3", "20260923T000000Z", "20260923"},
		{"FREQ=WEEKLY;COUNT=3", "20260922T100000Z", "20260923"},
		{"FREQ=WEEKLY;COUNT=3", "20260922T110000Z", "20260923"},
		{"FREQ=WEEKLY;COUNT=3", "20260923T110000Z", "20260923"},
		{"FREQ=WEEKLY;COUNT=3", "20260922T120000Z", "20260923"},
		{"FREQ=DAILY;COUNT=10", "20260922T110000Z", "20260922"},
		{"FREQ=DAILY;COUNT=10", "20260922T120000Z", "20260923"},
	} {
		t.Run(test.rule+" "+test.sent, func(t *testing.T) {
			series := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
			master := Master(series)
			master.Props.Get(ical.PropRecurrenceRule).Value = test.rule
			prop := ical.NewProp(ical.PropRecurrenceID)
			prop.Value = test.sent
			day, err := OccurrenceDay(series, prop, master)
			if err != nil {
				t.Fatal(err)
			}
			if got := day.Format("20060102"); got != test.want {
				t.Errorf("%s read as %s, want %s", test.sent, got, test.want)
			}
		})
	}
}

// An extra date of an all-day series written as a UTC time adds the day the
// offsets that reach that time give it, and the nearer midnight between 10:00
// and 12:00, where the series cannot be asked about its own extra date. A
// value between 10:00 and 12:00 then finds that day: Wednesdays, with Tuesday
// the 22nd added as the Berlin midnight and Saturday the 26th as 11:00 UTC on
// the 26th.
func TestOccurrenceDayFindsAnAllDayExtraDateWrittenInUTC(t *testing.T) {
	for _, test := range []struct{ rdate, sent, want string }{
		{"20260921T220000Z", "20260921T110000Z", "20260922"},
		{"20260921T220000Z", "20260922T110000Z", "20260922"},
		{"20260926T110000Z", "20260925T110000Z", "20260926"},
		{"20260926T110000Z", "20260926T110000Z", "20260926"},
	} {
		t.Run(test.rdate+" "+test.sent, func(t *testing.T) {
			series := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
			master := Master(series)
			rdate := ical.NewProp(ical.PropRecurrenceDates)
			rdate.Value = test.rdate
			master.Props.Set(rdate)
			prop := ical.NewProp(ical.PropRecurrenceID)
			prop.Value = test.sent
			day, err := OccurrenceDay(series, prop, master)
			if err != nil {
				t.Fatal(err)
			}
			if got := day.Format("20060102"); got != test.want {
				t.Errorf("%s read as %s, want %s", test.sent, got, test.want)
			}
		})
	}
}

// A daily series cancelled from the Berlin 23rd on, named in UTC, keeps the
// 22nd, and the cancellation is stored from the 23rd on as a date.
func TestApplyRangeCancelReadsAnAllDayCutoffInUTCAsItsLocalDay(t *testing.T) {
	copy := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260922")
	Master(copy).Props.Get(ical.PropRecurrenceRule).Value = "FREQ=DAILY;COUNT=10"
	cancel := allDaySeries(t, "METHOD:CANCEL\n", "RECURRENCE-ID;RANGE=THISANDFUTURE:20260922T220000Z")
	cancel.Children = Items(cancel)[1:]
	if ApplyCancel(copy, cancel) {
		t.Fatal("cancelling from the 23rd on removed the series")
	}
	items := Items(copy)
	if len(items) != 3 || items[1].Props.Get(ical.PropRecurrenceID).Value != "20260922" {
		t.Fatalf("the 22nd went with the days from the 23rd on: %s", encode(t, copy))
	}
	if id := rangeID(items[2]); id == nil || id.Value != "20260923" || id.Params.Get(ical.ParamValue) != string(ical.ValueDate) {
		t.Fatalf("the cancellation is not stored from the 23rd on as a date: %s", encode(t, copy))
	}
}

// A guest's app in Berlin answers the 23rd of an all-day series in UTC.
func TestApplyReplyReadsAnAllDayOccurrenceInUTCAsItsLocalDay(t *testing.T) {
	stored := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260923")
	reply := allDaySeries(t, "METHOD:REPLY\n", "RECURRENCE-ID:20260922T220000Z")
	reply.Children = Items(reply)[1:]
	Attendee(Items(reply)[0], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Tentative)
	if changed, err := ApplyReply(stored, reply); err != nil || !changed {
		t.Fatalf("changed %v, err %v", changed, err)
	}
	if partyOf(Attendee(Items(stored)[1], "ada@example.com")).Status != Tentative {
		t.Fatalf("the answer did not reach the 23rd: %s", encode(t, stored))
	}
}

func TestApplyCancelOfAWholeSeriesAndOfOneOccurrence(t *testing.T) {
	stored := Stored(parse(t, outlookRequest))
	whole := parse(t, strings.Replace(outlookRequest, "METHOD:REQUEST", "METHOD:CANCEL", 1))
	if !ApplyCancel(Clone(stored), whole) {
		t.Fatal("cancelling the series leaves something")
	}

	one := parse(t, strings.Replace(outlookRequest, "METHOD:REQUEST", "METHOD:CANCEL", 1))
	rid := ical.NewProp(ical.PropRecurrenceID)
	rid.Value = "20260923T100000"
	rid.Params.Set(ical.ParamTimezoneID, "W. Europe Standard Time")
	Master(one).Props.Set(rid)

	// The stored copy has an override for that week, written in UTC.
	override := CloneComponent(Master(stored))
	override.Props.Del(ical.PropRecurrenceRule)
	utcRID := ical.NewProp(ical.PropRecurrenceID)
	utcRID.Value = "20260923T080000Z"
	override.Props.Set(utcRID)
	stored.Children = append(stored.Children, override)

	if ApplyCancel(stored, one) {
		t.Fatal("cancelling one week removed the series")
	}
	if len(Items(stored)) != 1 {
		t.Fatalf("the override for the cancelled week is still there: %s", encode(t, stored))
	}
	exdates := Master(stored).Props[ical.PropExceptionDates]
	if len(exdates) != 1 || exdates[0].Value != "20260923T100000" || exdates[0].Params.Get(ical.ParamTimezoneID) != "W. Europe Standard Time" {
		t.Fatalf("EXDATE %+v", exdates)
	}
}

// A cancellation applied again, as it is named or in another form, finds the
// occurrence already excluded and excludes it no further.
func TestApplyCancelExcludesAnOccurrenceOnce(t *testing.T) {
	cancelOf := func(text, value, tzid string) *ical.Calendar {
		cancel := parse(t, strings.Replace(text, "METHOD:REQUEST", "METHOD:CANCEL", 1))
		rid := ical.NewProp(ical.PropRecurrenceID)
		rid.Value = value
		if tzid != "" {
			rid.Params.Set(ical.ParamTimezoneID, tzid)
		}
		Master(cancel).Props.Set(rid)
		return cancel
	}
	stored := Stored(parse(t, outlookRequest))
	for _, cancel := range []*ical.Calendar{
		cancelOf(outlookRequest, "20260923T100000", "W. Europe Standard Time"),
		cancelOf(outlookRequest, "20260923T100000", "W. Europe Standard Time"),
		cancelOf(outlookRequest, "20260923T080000Z", ""),
	} {
		if ApplyCancel(stored, cancel) {
			t.Fatal("cancelling one week removed the series")
		}
	}
	if exdates := Master(stored).Props[ical.PropExceptionDates]; len(exdates) != 1 {
		t.Fatalf("the cancelled week is excluded %d times: %s", len(exdates), encode(t, stored))
	}

	days := allDaySeries(t, "", "RECURRENCE-ID;VALUE=DATE:20260930")
	for _, recurrenceID := range []string{"RECURRENCE-ID;VALUE=DATE:20260923", "RECURRENCE-ID;TZID=Europe/Berlin:20260923T000000", "RECURRENCE-ID:20260922T220000Z"} {
		cancel := allDaySeries(t, "METHOD:CANCEL\n", recurrenceID)
		cancel.Children = Items(cancel)[1:]
		ApplyCancel(days, cancel)
	}
	if exdates := Master(days).Props[ical.PropExceptionDates]; len(exdates) != 1 {
		t.Fatalf("the cancelled 23rd is excluded %d times: %s", len(exdates), encode(t, days))
	}
}

func TestApplyReply(t *testing.T) {
	organizerCopy := Stored(parse(t, googleRequest))
	answer := Stored(parse(t, googleRequest))
	Answer(answer, "ada@example.com", Tentative)
	reply, err := Reply(answer, "ada@example.com", time.Now())
	if err != nil {
		t.Fatal(err)
	}

	changed, err := ApplyReply(organizerCopy, reply)
	if err != nil || !changed {
		t.Fatalf("changed %v, err %v", changed, err)
	}
	if s := partyOf(Attendee(Master(organizerCopy), "ada@example.com")).Status; s != Tentative {
		t.Fatalf("status %s", s)
	}
	if changed, _ := ApplyReply(organizerCopy, reply); changed {
		t.Fatal("the same answer again changed something")
	}

	crasher := Clone(reply)
	Master(crasher).Props.Get(ical.PropAttendee).Value = "mailto:mallory@example.net"
	if _, err := ApplyReply(organizerCopy, crasher); !errors.Is(err, ErrNotInvited) {
		t.Fatalf("an answer from someone not invited: %v", err)
	}

	SetSequence(Master(organizerCopy), 3)
	if _, err := ApplyReply(organizerCopy, reply); !errors.Is(err, ErrOutdated) {
		t.Fatalf("an answer to an earlier revision: %v", err)
	}
}

// A guest's app can name an occurrence of an all-day series with a time in
// its own zone. The answer is for the occurrence of that day.
func TestApplyReplyNamesAnAllDayOccurrenceByItsDay(t *testing.T) {
	stored := parse(t, `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
BEGIN:VEVENT
UID:offsite
DTSTAMP:20260901T000000Z
DTSTART;VALUE=DATE:20260916
DTEND;VALUE=DATE:20260917
RRULE:FREQ=WEEKLY;COUNT=3
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com
SUMMARY:Offsite
END:VEVENT
BEGIN:VEVENT
UID:offsite
DTSTAMP:20260901T000000Z
RECURRENCE-ID;VALUE=DATE:20260923
DTSTART;VALUE=DATE:20260924
DTEND;VALUE=DATE:20260925
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com
SUMMARY:Offsite, a day later
END:VEVENT
END:VCALENDAR
`)
	reply := parse(t, `BEGIN:VCALENDAR
PRODID:-//test//EN
VERSION:2.0
METHOD:REPLY
BEGIN:VEVENT
UID:offsite
DTSTAMP:20260914T101500Z
RECURRENCE-ID;TZID=Europe/Berlin:20260923T000000
DTSTART;VALUE=DATE:20260924
DTEND;VALUE=DATE:20260925
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=TENTATIVE:mailto:ada@example.com
END:VEVENT
END:VCALENDAR
`)
	changed, err := ApplyReply(stored, reply)
	if err != nil || !changed {
		t.Fatalf("changed %v, err %v", changed, err)
	}
	items := Items(stored)
	if partyOf(Attendee(items[1], "ada@example.com")).Status != Tentative ||
		partyOf(Attendee(items[0], "ada@example.com")).Status != NeedsAction {
		t.Fatalf("the answer should go to the moved day only: %s", encode(t, stored))
	}
}

// floatingSeries is a weekly standup at 08:00 floating time, with the 23rd
// held apart and moved to 09:00. The message's occurrence names its slot
// with recurrenceID.
func floatingSeries(t *testing.T, method, recurrenceID string) *ical.Calendar {
	t.Helper()
	item := `BEGIN:VEVENT
UID:standup
DTSTAMP:20260901T000000Z
SEQUENCE:1
DTSTART:20260923T090000
DTEND:20260923T093000
ORGANIZER:mailto:grace@example.org
ATTENDEE;PARTSTAT=ACCEPTED:mailto:grace@example.org
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:ada@example.com
SUMMARY:Standup
END:VEVENT
`
	series := strings.Replace(item, "DTSTART:20260923T090000\nDTEND:20260923T093000\n",
		"DTSTART:20260916T080000\nDTEND:20260916T083000\nRRULE:FREQ=WEEKLY;COUNT=3\n", 1)
	occurrence := strings.Replace(item, "SEQUENCE:1\n", "SEQUENCE:1\n"+recurrenceID+"\n", 1)
	return parse(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n"+method+series+occurrence+"END:VCALENDAR\n")
}

// A floating time is the same clock time in every zone. A guest's or an
// organizer's app can name an occurrence of a floating series at that clock
// time in its own zone: the message is for the occurrence at that clock
// time, not at that instant. 10:00 in Berlin is 08:00 UTC, the instant a
// floating 08:00 reads as without a zone, but not the clock time of any
// occurrence.
func TestReplyUpdateAndCancelNameAFloatingOccurrenceByItsClockTime(t *testing.T) {
	const stored = "RECURRENCE-ID:20260923T080000"
	const sent, otherClock = "RECURRENCE-ID;TZID=Europe/Berlin:20260923T080000", "RECURRENCE-ID;TZID=Europe/Berlin:20260923T100000"
	reply := func(recurrenceID string) *ical.Calendar {
		cal := floatingSeries(t, "METHOD:REPLY\n", recurrenceID)
		cal.Children = Items(cal)[1:]
		Attendee(Items(cal)[0], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Tentative)
		return cal
	}

	t.Run("reply", func(t *testing.T) {
		copy := floatingSeries(t, "", stored)
		if HoldsReply(copy, reply(otherClock)) {
			t.Fatal("an answer for 10:00 is taken for the occurrence at 08:00")
		}
		if !HoldsReply(copy, reply(sent)) {
			t.Fatal("the copy does not hold the occurrence at 08:00 the answer names")
		}
		if changed, err := ApplyReply(copy, reply(sent)); err != nil || !changed {
			t.Fatalf("changed %v, err %v", changed, err)
		}
		if items := Items(copy); partyOf(Attendee(items[1], "ada@example.com")).Status != Tentative ||
			partyOf(Attendee(items[0], "ada@example.com")).Status != NeedsAction {
			t.Fatalf("the answer should go to the occurrence at 08:00 only: %s", encode(t, copy))
		}
	})

	t.Run("update", func(t *testing.T) {
		copy := floatingSeries(t, "", stored)
		Attendee(Items(copy)[1], "ada@example.com").Params.Set(ical.ParamParticipationStatus, Accepted)
		updated := Update(copy, floatingSeries(t, "METHOD:REQUEST\n", sent), "ada@example.com")
		if len(Items(updated)) != 2 || partyOf(Attendee(Items(updated)[1], "ada@example.com")).Status != Accepted {
			t.Errorf("the update dropped the answer to the 23rd: %s", encode(t, updated))
		}
		updated = Update(copy, floatingSeries(t, "METHOD:REQUEST\n", otherClock), "ada@example.com")
		if partyOf(Attendee(Items(updated)[1], "ada@example.com")).Status != NeedsAction {
			t.Errorf("an occurrence at 10:00 took the answer given for 08:00: %s", encode(t, updated))
		}
	})

	t.Run("cancel", func(t *testing.T) {
		copy := floatingSeries(t, "", stored)
		cancel := floatingSeries(t, "METHOD:CANCEL\n", otherClock)
		cancel.Children = Items(cancel)[1:]
		if ApplyCancel(copy, cancel); len(Items(copy)) != 2 {
			t.Errorf("cancelling 10:00 removed the occurrence at 08:00: %s", encode(t, copy))
		}
		copy = floatingSeries(t, "", stored)
		cancel = floatingSeries(t, "METHOD:CANCEL\n", sent)
		cancel.Children = Items(cancel)[1:]
		if ApplyCancel(copy, cancel) {
			t.Fatal("cancelling the 23rd removed the series")
		}
		if len(Items(copy)) != 1 {
			t.Errorf("the cancelled occurrence at 08:00 is still stored on its own: %s", encode(t, copy))
		}
	})
}

func TestInviteKeepsAnswersAndReportsChanges(t *testing.T) {
	comp := Master(Stored(parse(t, googleRequest)))
	Attendee(comp, "ada@example.com").Params.Set(ical.ParamParticipationStatus, Accepted)

	me := Party{Address: "grace@example.org", Name: "Grace Hopper"}
	added, removed := Invite(comp, me, []Party{
		{Address: "Ada@example.com", Name: "Ada Lovelace"},
		{Address: "charles@example.com"},
	})
	if strings.Join(added, ",") != "charles@example.com" || strings.Join(removed, ",") != "grace@example.org" {
		t.Fatalf("added %v, removed %v", added, removed)
	}
	ada := partyOf(Attendee(comp, "ada@example.com"))
	if ada.Status != Accepted || ada.Name != "Ada Lovelace" {
		t.Fatalf("Ada %+v", ada)
	}
	charles := partyOf(Attendee(comp, "charles@example.com"))
	if charles.Status != NeedsAction || !charles.RSVP {
		t.Fatalf("Charles %+v", charles)
	}
	if Organizer(comp).Address != "grace@example.org" {
		t.Fatal("organizer")
	}

	AskAgain(comp, "grace@example.org")
	if partyOf(Attendee(comp, "ada@example.com")).Status != NeedsAction {
		t.Fatal("AskAgain kept an answer")
	}

	_, removed = Invite(comp, me, nil)
	if len(removed) != 2 || comp.Props.Get(ical.PropOrganizer) != nil || comp.Props.Get(ical.PropAttendee) != nil {
		t.Fatalf("a meeting with nobody invited: removed %v, %s", removed, comp.Props)
	}
}

func TestCancel(t *testing.T) {
	cal := Stored(parse(t, googleRequest))
	now := time.Now()

	everyone := Cancel(cal, nil, now)
	item := Master(everyone)
	if Method(everyone) != MethodCancel || Sequence(item) != 1 || len(Attendees(item)) != 2 {
		t.Fatalf("cancel for everyone: %s", encode(t, everyone))
	}
	if status, _ := item.Props.Text(ical.PropStatus); status != "CANCELLED" {
		t.Fatalf("status %q", status)
	}

	one := Cancel(cal, []string{"ada@example.com"}, now)
	if a := Attendees(Master(one)); len(a) != 1 || a[0].Address != "ada@example.com" || Sequence(Master(one)) != 0 {
		t.Fatalf("cancel for one: %s", encode(t, one))
	}
	if Sequence(Master(cal)) != 0 || Method(cal) != "" {
		t.Fatal("building a cancel changed the copy")
	}
}

func TestRescheduledAndRevised(t *testing.T) {
	a := Master(parse(t, googleRequest))
	b := Master(parse(t, googleRequest))
	if Rescheduled(a, b) || Revised(a, b) {
		t.Fatal("identical items differ")
	}
	b.Props.SetText(ical.PropLocation, "Room 5")
	if Rescheduled(a, b) || !Revised(a, b) {
		t.Fatal("a new room")
	}
	b.Props.Get(ical.PropDateTimeStart).Value = "20260916T083000Z"
	if !Rescheduled(a, b) {
		t.Fatal("a new start")
	}
}
