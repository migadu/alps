package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestEventClassificationIsReadAndEdited(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "review.ics"
	cal := eventCalendar("review", "Review")
	itip.Master(cal).Props.SetText(ical.PropClass, "X-ORGANIZATION")
	h.dav.save(path, cal)

	listed := func() *string {
		t.Helper()
		r := h.do(http.MethodGet, "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil)
		h.expect(r, http.StatusOK)
		var page struct {
			Events []struct {
				Classification *string `json:"classification"`
			}
		}
		h.decode(r, &page)
		if len(page.Events) != 1 {
			t.Fatalf("expected one event, got %d", len(page.Events))
		}
		return page.Events[0].Classification
	}
	assertClass := func(want string) {
		t.Helper()
		got := listed()
		if got == nil || *got != want {
			t.Fatalf("listed classification %v, want %q", got, want)
		}
		stored, err := itip.Master(h.dav.get(t, path).Data).Props.Text(ical.PropClass)
		if err != nil || stored != want {
			t.Fatalf("stored classification %q, want %q: %v", stored, want, err)
		}
	}
	assertClass("X-ORGANIZATION")

	// An edit from a client with no classification field preserves what it read.
	h.saveMeeting(path, meetingBody("Team review"))
	assertClass("X-ORGANIZATION")

	body := meetingBody("Team review")
	body["classification"] = "PRIVATE"
	h.saveMeeting(path, body)
	assertClass("PRIVATE")

	body["classification"] = ""
	h.saveMeeting(path, body)
	if listed() != nil || itip.Master(h.dav.get(t, path).Data).Props.Get(ical.PropClass) != nil {
		t.Fatal("clearing the classification must remove CLASS from the stored event")
	}
}

func TestEventRejectsUnsupportedNewClassification(t *testing.T) {
	h := newHarness(t)
	body := meetingBody("Review")
	body["classification"] = "not a classification"
	h.expect(h.do(http.MethodPost, "/calendar/events", body), http.StatusBadRequest)
}

func TestOccurrenceEditsClassification(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "weekly-class.ics"
	cal := eventCalendar("weekly-class", "Weekly")
	master := itip.Master(cal)
	master.Props.Set(&ical.Prop{Name: ical.PropRecurrenceRule, Value: "FREQ=WEEKLY;COUNT=3"})
	master.Props.SetText(ical.PropClass, "PUBLIC")
	h.dav.save(path, cal)
	etag := h.dav.get(t, path).ETag

	body := map[string]any{
		"summary":        "Weekly",
		"start":          "2026-09-21T09:00:00Z",
		"end":            "2026-09-21T10:00:00Z",
		"etag":           etag,
		"recurrenceId":   "2026-09-21T09:00:00Z",
		"classification": "PRIVATE",
	}
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(path)+"/edit", body), http.StatusOK)

	r := h.do(http.MethodGet, "/calendar/events?instances=1&start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z", nil)
	h.expect(r, http.StatusOK)
	var page struct {
		Events []struct {
			RecurrenceID   string `json:"recurrenceId"`
			Classification string `json:"classification"`
		}
	}
	h.decode(r, &page)
	got := map[string]string{}
	for _, ev := range page.Events {
		got[ev.RecurrenceID] = ev.Classification
	}
	if got["2026-09-14T09:00:00Z"] != "PUBLIC" || got["2026-09-21T09:00:00Z"] != "PRIVATE" || got["2026-09-28T09:00:00Z"] != "PUBLIC" {
		t.Fatalf("occurrence classifications = %v, want only 2026-09-21 updated to PRIVATE", got)
	}
}
