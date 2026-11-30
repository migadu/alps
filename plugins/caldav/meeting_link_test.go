package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

const (
	callLink  = "https://meet.example.com/room?guest=yes"
	otherLink = "https://meet.example.com/backup"
	infoLink  = "https://example.com/event-details"
)

func eventWithConferenceLinks() *ical.Calendar {
	cal := eventCalendar("review", "Review")
	props := itip.Master(cal).Props
	props.Set(&ical.Prop{Name: ical.PropURL, Value: infoLink})
	props.Add(&ical.Prop{Name: ical.PropConference, Value: "tel:+15550100"})
	moderator := ical.NewProp(ical.PropConference)
	moderator.Value = "https://meet.example.com/host"
	moderator.Params.Set(ical.ParamFeature, "MODERATOR")
	props.Add(moderator)
	guest := ical.NewProp(ical.PropConference)
	guest.Value = callLink
	guest.Params.Set(ical.ParamLabel, "Join the review")
	props.Add(guest)
	props.Add(&ical.Prop{Name: ical.PropConference, Value: otherLink})
	return cal
}

func listedLinks(t *testing.T, h *harness) (conferenceLink, eventURL string) {
	t.Helper()
	r := h.do(http.MethodGet, "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil)
	h.expect(r, http.StatusOK)
	var page struct {
		Events []struct {
			ConferenceLink string `json:"conferenceLink"`
			EventURL       string `json:"eventUrl"`
		}
	}
	h.decode(r, &page)
	if len(page.Events) != 1 {
		t.Fatalf("expected one event, got %d", len(page.Events))
	}
	return page.Events[0].ConferenceLink, page.Events[0].EventURL
}

func TestEventListsConferenceAndEventWebLinks(t *testing.T) {
	h := newHarness(t)
	h.dav.save(testCalendar+"review.ics", eventWithConferenceLinks())
	if conference, details := listedLinks(t, h); conference != callLink || details != infoLink {
		t.Fatalf("listed conference %q and event URL %q", conference, details)
	}
}

func TestEventEditsThePreferredConferenceLink(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "review.ics"
	h.dav.save(path, eventWithConferenceLinks())
	edit := meetingBody("Review with the team")
	edit["conferenceLink"] = "https://meet.example.com/rescheduled"
	h.saveMeeting(path, edit)

	props := itip.Master(h.dav.get(t, path).Data).Props
	links := props[ical.PropConference]
	if len(links) != 4 || links[0].Value != "tel:+15550100" ||
		links[1].Value != "https://meet.example.com/host" || links[1].Params.Get(ical.ParamFeature) != "MODERATOR" ||
		links[2].Value != edit["conferenceLink"] || links[2].Params.Get(ical.ParamLabel) != "Join the review" ||
		links[3].Value != otherLink || props.Get(ical.PropURL).Value != infoLink {
		t.Fatalf("stored conference links %+v and event URL %+v", links, props.Get(ical.PropURL))
	}

	// A client editing just the title leaves the link intact.
	h.saveMeeting(path, meetingBody("Team review"))
	if conference, _ := listedLinks(t, h); conference != edit["conferenceLink"] {
		t.Fatalf("listed conference after title edit %q", conference)
	}

	// Removing one conference exposes the next web option in the existing object.
	edit["conferenceLink"] = ""
	h.saveMeeting(path, edit)
	if conference, details := listedLinks(t, h); conference != otherLink || details != infoLink {
		t.Fatalf("listed conference %q and event URL %q after removal", conference, details)
	}
}

func TestEventChangeToConferenceLinkReachesGuests(t *testing.T) {
	mails, smtpURL := startMailRecorder(t)
	h := startHarness(t, harnessOptions{smtp: smtpURL})
	body := meetingBody("Review", Person{Email: "grace@example.org"})
	body["conferenceLink"] = callLink
	path := h.saveMeeting("", body).Path

	body["conferenceLink"] = otherLink
	h.saveMeeting(path, body)
	sent := mails.messages()
	if len(sent) != 2 {
		t.Fatalf("sent %d messages, want two for the invitation and link change", len(sent))
	}
	method, invite, _ := calendarPart(t, sent[1])
	link := itip.Master(invite).Props.Get(ical.PropConference)
	if method != "REQUEST" || link == nil || link.Value != otherLink {
		t.Fatalf("method %q, conference link %+v", method, link)
	}
}

func TestEventRequiresAWebConferenceLinkFromTheEditor(t *testing.T) {
	h := newHarness(t)
	body := meetingBody("Review")
	body["conferenceLink"] = "tel:+15550100"
	h.expect(h.do(http.MethodPost, "/calendar/events", body), http.StatusBadRequest)
}

func TestOccurrenceEditsConferenceLink(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "weekly-call.ics"
	cal := eventCalendar("weekly-call", "Weekly")
	master := itip.Master(cal)
	master.Props.Set(&ical.Prop{Name: ical.PropRecurrenceRule, Value: "FREQ=WEEKLY;COUNT=3"})
	master.Props.Add(&ical.Prop{Name: ical.PropConference, Value: callLink})
	h.dav.save(path, cal)
	etag := h.dav.get(t, path).ETag

	body := map[string]any{
		"summary":        "Weekly",
		"start":          "2026-09-21T09:00:00Z",
		"end":            "2026-09-21T10:00:00Z",
		"etag":           etag,
		"recurrenceId":   "2026-09-21T09:00:00Z",
		"conferenceLink": otherLink,
	}
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", body), http.StatusOK)

	r := h.do(http.MethodGet, "/calendar/events?instances=1&start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil)
	h.expect(r, http.StatusOK)
	var page struct {
		Events []struct {
			RecurrenceID   string `json:"recurrenceId"`
			ConferenceLink string `json:"conferenceLink"`
		}
	}
	h.decode(r, &page)
	got := map[string]string{}
	for _, ev := range page.Events {
		got[ev.RecurrenceID] = ev.ConferenceLink
	}
	if got["2026-09-14T09:00:00Z"] != callLink || got["2026-09-21T09:00:00Z"] != otherLink || got["2026-09-28T09:00:00Z"] != callLink {
		t.Fatalf("occurrence conference links = %v, want only 2026-09-21 updated to %q", got, otherLink)
	}
}
