package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func testAlarm(action, trigger, description string) *ical.Component {
	alarm := ical.NewComponent(ical.CompAlarm)
	alarm.Props.SetText(ical.PropAction, action)
	if description != "" {
		alarm.Props.SetText(ical.PropDescription, description)
	}
	alarm.Props.Set(&ical.Prop{Name: ical.PropTrigger, Value: trigger})
	return alarm
}

func TestEventReminderEditsPreserveOtherAlarms(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "review.ics"
	cal := eventCalendar("review", "Review")
	audio := testAlarm("AUDIO", "-PT5M", "")
	mixed := testAlarm("DISPLAY", "-P1DT30M", "Check notes")
	absolute := testAlarm("DISPLAY", "20260916T060000Z", "Early call")
	absolute.Props.Get(ical.PropTrigger).Params = ical.Params{ical.ParamValue: {"DATE-TIME"}}
	itip.Master(cal).Children = []*ical.Component{
		testAlarm("DISPLAY", "-PT15M", "Bring the draft"), audio,
		testAlarm("DISPLAY", "-PT1H", "First notice"), mixed, absolute,
	}
	h.dav.save(path, cal)

	r := h.do(http.MethodGet, "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil)
	h.expect(r, http.StatusOK)
	var page struct {
		Events []struct {
			Reminders []struct {
				Index  *int   `json:"index"`
				Amount int    `json:"amount"`
				Unit   string `json:"unit"`
				When   string `json:"when"`
			} `json:"reminders"`
			OtherReminders bool `json:"otherReminders"`
		}
	}
	h.decode(r, &page)
	if len(page.Events) != 1 || len(page.Events[0].Reminders) != 2 || !page.Events[0].OtherReminders {
		t.Fatalf("listed reminders %+v", page.Events)
	}
	first := page.Events[0].Reminders[0]
	if first.Index == nil || *first.Index != 0 || first.Amount != 15 || first.Unit != "minute" || first.When != "before-start" {
		t.Fatalf("listed first reminder %+v", first)
	}

	body := meetingBody("Team review")
	body["reminders"] = []map[string]any{
		{"index": 0, "amount": 2, "unit": "day", "when": "before-start"},
		{"amount": 1, "unit": "week", "when": "after-end"},
	}
	h.saveMeeting(path, body)
	stored := itip.Master(h.dav.get(t, path).Data).Children
	if len(stored) != 5 {
		t.Fatalf("stored %d alarms, want 5", len(stored))
	}
	for i, want := range []string{"-P2D", "-PT5M", "-P1DT30M", "20260916T060000Z", "P1W"} {
		if got := stored[i].Props.Get(ical.PropTrigger).Value; got != want {
			t.Errorf("alarm %d trigger %q, want %q", i, got, want)
		}
	}
	if got, _ := stored[0].Props.Text(ical.PropDescription); got != "Bring the draft" {
		t.Errorf("description of edited reminder %q", got)
	}
	if got := stored[4].Props.Get(ical.PropTrigger).Params.Get(ical.ParamRelated); got != "END" {
		t.Errorf("added reminder RELATED=%q, want END", got)
	}
	if got, _ := stored[4].Props.Text(ical.PropDescription); got != "Team review" {
		t.Errorf("description of added reminder %q", got)
	}

	h.saveMeeting(path, meetingBody("Title only"))
	if got := len(itip.Master(h.dav.get(t, path).Data).Children); got != 5 {
		t.Fatalf("old client editing a title left %d alarms, want 5", got)
	}
}

func TestEventReminderStaysOutOfAnInvitation(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	body := meetingBody("Review", Person{Email: "grace@example.org"})
	body["reminders"] = []map[string]any{{"amount": 10, "unit": "minute", "when": "before-start"}}
	saved := h.saveMeeting("", body)
	if got := len(itip.Master(h.dav.get(t, saved.Path).Data).Children); got != 1 {
		t.Fatalf("stored %d reminders, want 1", got)
	}
	sent := mails.messages()
	if len(sent) != 1 {
		t.Fatalf("expected one invitation, sent %d", len(sent))
	}
	method, invitation, _ := calendarPart(t, sent[0])
	if method != "REQUEST" || len(itip.Master(invitation).Children) != 0 {
		t.Fatal("invitation did not omit the event's reminder")
	}
}

func TestOccurrenceEditsReminders(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "weekly.ics"
	cal := eventCalendar("weekly", "Weekly")
	master := itip.Master(cal)
	master.Props.Set(&ical.Prop{Name: ical.PropRecurrenceRule, Value: "FREQ=WEEKLY"})
	master.Children = []*ical.Component{testAlarm("DISPLAY", "-PT15M", "Weekly")}
	h.dav.save(path, cal)
	opened := h.dav.get(t, path)

	body := map[string]any{
		"summary":      "Weekly special",
		"start":        "2026-09-21T09:00:00Z",
		"end":          "2026-09-21T10:00:00Z",
		"recurrenceId": "2026-09-21T09:00:00Z",
		"etag":         opened.ETag,
		"reminders":    []map[string]any{{"index": 0, "amount": 30, "unit": "minute", "when": "before-start"}},
	}
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", body), http.StatusOK)

	stored := h.dav.get(t, path).Data
	masterTrigger := itip.Master(stored).Children[0].Props.Get(ical.PropTrigger).Value
	if masterTrigger != "-PT15M" {
		t.Fatalf("master trigger changed to %q, want -PT15M", masterTrigger)
	}
	var detached *ical.Component
	for _, ev := range stored.Events() {
		if ev.Props.Get(ical.PropRecurrenceID) != nil {
			detached = ev.Component
		}
	}
	if detached == nil || len(detached.Children) != 1 {
		t.Fatalf("detached occurrence missing reminder: %+v", detached)
	}
	if got := detached.Children[0].Props.Get(ical.PropTrigger).Value; got != "-PT30M" {
		t.Fatalf("occurrence trigger %q, want -PT30M", got)
	}

	reply := h.do(http.MethodGet, "/calendar/events?start=2026-09-20T00:00:00Z&end=2026-09-23T00:00:00Z&instances=1", nil)
	h.expect(reply, http.StatusOK)
	var listed struct {
		Events []struct {
			Reminders []struct {
				Amount int    `json:"amount"`
				Unit   string `json:"unit"`
				When   string `json:"when"`
			} `json:"reminders"`
		} `json:"events"`
	}
	h.decode(reply, &listed)
	if len(listed.Events) != 1 || len(listed.Events[0].Reminders) != 1 || listed.Events[0].Reminders[0].Amount != 30 {
		t.Fatalf("listed occurrence reminders %+v, want 30 minute reminder", listed.Events)
	}
}
