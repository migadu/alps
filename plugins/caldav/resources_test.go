package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
)

func TestEventSavesResourceTypesAndKeepsExistingTypes(t *testing.T) {
	h := newHarness(t)
	types := map[string]string{
		"atlas-room@example.test": "ROOM",
		"projector@example.test":  "RESOURCE",
		"guest@example.test":      "INDIVIDUAL",
	}
	attendees := []map[string]string{
		{"email": "atlas-room@example.test", "userType": "ROOM"},
		{"email": "projector@example.test", "userType": "RESOURCE"},
		{"email": "guest@example.test"},
	}
	body := map[string]any{
		"summary": "Planning with the projector", "calendarPath": testCalendar,
		"start": "2026-09-13T13:00:00Z", "end": "2026-09-13T14:00:00Z",
		"attendees": attendees,
	}
	response := h.do(http.MethodPost, "/calendar/events", body)
	h.expect(response, http.StatusOK)
	var saved Saved
	h.decode(response, &saved)
	assertTypes := func() {
		t.Helper()
		stored := h.dav.get(t, saved.Path)
		event := stored.Data.Events()[0].Component
		for address, want := range types {
			property := itip.Attendee(event, address)
			if property == nil {
				t.Fatalf("missing attendee %s", address)
			}
			if got := property.Params.Get(ical.ParamCalendarUserType); got != want {
				t.Errorf("%s CUTYPE = %q, want %q", address, got, want)
			}
		}
	}
	assertTypes()

	// An older client sends only the address and name when editing.
	delete(attendees[0], "userType")
	delete(attendees[1], "userType")
	body["etag"] = h.listed(saved.Path).ETag
	body["summary"] = "Planning with the projector and whiteboard"
	h.expect(h.do(http.MethodPost, "/calendar/events/"+pathParam(saved.Path)+"/edit", body), http.StatusOK)
	assertTypes()
}
