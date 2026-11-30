package alpscaldav

import (
	"net/http"
	"testing"

	"github.com/emersion/go-ical"
)

func TestTaskDueRemindersRoundTrip(t *testing.T) {
	h := newHarness(t)
	body := map[string]any{
		"title": "Review notes", "due": "2026-09-16T09:00:00Z",
		"reminders": []Reminder{{Amount: 15, Unit: "minute", When: "before-end"}},
	}
	type taskWithReminders struct {
		TaskData
		Reminders      []Reminder `json:"reminders"`
		OtherReminders bool       `json:"otherReminders"`
	}
	r := h.do(http.MethodPost, "/calendar/tasks", body)
	h.expect(r, http.StatusOK)
	var created taskWithReminders
	h.decode(r, &created)
	if len(created.Reminders) != 1 || created.Reminders[0].When != "before-end" {
		t.Fatalf("created reminders %+v", created.Reminders)
	}
	todo := storedTask(t, h, created.Path)
	trigger := todo.Children[0].Props.Get(ical.PropTrigger)
	if trigger.Value != "-PT15M" || trigger.Params.Get(ical.ParamRelated) != "END" {
		t.Fatalf("created trigger %+v", trigger)
	}

	// Another client adds an alarm relative to the task's start.
	todo.Props.Set(&ical.Prop{Name: ical.PropDateTimeStart, Value: "20260916T080000Z"})
	todo.Children = append(todo.Children, testAlarm("DISPLAY", "-PT5M", "Start work"))
	h.dav.save(created.Path, calendarOf(todo))

	r = h.do(http.MethodGet, "/calendar/tasks", nil)
	h.expect(r, http.StatusOK)
	var page struct{ Tasks []taskWithReminders }
	h.decode(r, &page)
	if len(page.Tasks) != 1 || len(page.Tasks[0].Reminders) != 1 || !page.Tasks[0].OtherReminders {
		t.Fatalf("listed tasks %+v", page.Tasks)
	}
	loaded := page.Tasks[0]
	edit := "/calendar/tasks/" + pathParam(loaded.Path) + "/edit"
	body["etag"] = loaded.ETag
	body["reminders"] = []Reminder{{Index: loaded.Reminders[0].Index, Amount: 1, Unit: "hour", When: "after-end"}}
	r = h.do(http.MethodPost, edit, body)
	h.expect(r, http.StatusOK)
	var saved taskWithReminders
	h.decode(r, &saved)
	todo = storedTask(t, h, created.Path)
	if len(todo.Children) != 2 || valueIn(todo.Children[0], ical.PropTrigger) != "PT1H" || valueIn(todo.Children[1], ical.PropTrigger) != "-PT5M" {
		t.Fatal("the edited due reminder and imported start reminder must both be stored")
	}

	// Removing the due date requires resolving the reminder that uses it.
	body["due"], body["etag"] = "", saved.ETag
	delete(body, "reminders")
	h.expect(h.do(http.MethodPost, edit, body), http.StatusBadRequest)
	body["reminders"] = []Reminder{}
	h.expect(h.do(http.MethodPost, edit, body), http.StatusOK)
	todo = storedTask(t, h, created.Path)
	if len(todo.Children) != 1 || valueIn(todo.Children[0], ical.PropTrigger) != "-PT5M" || todo.Props.Get(ical.PropDue) != nil {
		t.Fatal("the start reminder must survive clearing the due date and its reminder")
	}
}

func TestTaskRequiresADueDateForNewReminders(t *testing.T) {
	h := newHarness(t)
	body := map[string]any{
		"title": "Review notes", "reminders": []Reminder{{Amount: 15, Unit: "minute", When: "before-end"}},
	}
	h.expect(h.do(http.MethodPost, "/calendar/tasks", body), http.StatusBadRequest)
	body["due"] = "2026-09-16T09:00:00Z"
	body["reminders"] = []Reminder{{Amount: 15, Unit: "minute", When: "before-start"}}
	h.expect(h.do(http.MethodPost, "/calendar/tasks", body), http.StatusBadRequest)
}

func TestTaskDueDateStillAnchorsAnUnsupportedAlarm(t *testing.T) {
	h := newHarness(t)
	path := testCalendar + "report.ics"
	todo := newTodo("report", setProp(ical.PropSummary, "Write report"), setProp(ical.PropDue, "20260916T090000Z"))
	alarm := testAlarm("AUDIO", "-PT5M", "")
	alarm.Props.Get(ical.PropTrigger).Params = ical.Params{ical.ParamRelated: {"END"}}
	todo.Children = append(todo.Children, alarm)
	h.dav.save(path, calendarOf(todo))
	loaded := findTask(t, h.listTasks("").Tasks, "Write report")
	if !loaded.OtherDueReminders {
		t.Fatal("the editor needs the due-date requirement for the imported alarm")
	}
	edit := "/calendar/tasks/" + pathParam(path) + "/edit"
	h.expect(h.do(http.MethodPost, edit, map[string]any{"title": "Write report", "reminders": []Reminder{}}), http.StatusBadRequest)
	stored := storedTask(t, h, path)
	if valueIn(stored, ical.PropDue) != "20260916T090000Z" || len(stored.Children) != 1 {
		t.Fatal("refusing the edit must preserve the due date and audio alarm")
	}
}
