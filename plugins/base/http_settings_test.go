package alpsbase

import (
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/emersion/go-message/mail"
	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// The sender avatar choice is kept with the account, so it follows the user to
// another browser. The handler copies each UI field by name, and one it does not
// name is dropped without an error.
func TestHTTP_SettingsKeepTheSenderAvatarChoice(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() *bool {
		t.Helper()
		var got struct {
			Settings struct {
				UI struct {
					ShowSenderAvatars *bool `json:"showSenderAvatars"`
				} `json:"ui"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.UI.ShowSenderAvatars
	}
	save := func(ui map[string]any) {
		t.Helper()
		if r := s.do("PUT", "/settings", map[string]any{"ui": ui}); r.status >= 300 {
			t.Fatalf("saving settings: status %d: %s", r.status, r.body)
		}
	}

	if v := saved(); v != nil {
		t.Fatalf("a new account already has a sender avatar choice: %v", *v)
	}

	save(map[string]any{"showSenderAvatars": false})
	if v := saved(); v == nil || *v {
		t.Fatal("turning sender avatars off was not kept")
	}

	save(map[string]any{"themeMode": "dark"})
	if v := saved(); v == nil || *v {
		t.Fatal("a save that did not name sender avatars turned them back on")
	}
}

func TestHTTP_SettingsKeepTheMessagePreviewChoice(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() *bool {
		t.Helper()
		var got struct {
			Settings struct {
				UI struct {
					ShowMessagePreviews *bool `json:"showMessagePreviews"`
				} `json:"ui"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.UI.ShowMessagePreviews
	}
	save := func(ui map[string]any) {
		t.Helper()
		if r := s.do("PUT", "/settings", map[string]any{"ui": ui}); r.status >= 300 {
			t.Fatalf("saving settings: status %d: %s", r.status, r.body)
		}
	}

	if v := saved(); v != nil {
		t.Fatalf("a new account already has a message preview choice: %v", *v)
	}
	save(map[string]any{"showMessagePreviews": false})
	if v := saved(); v == nil || *v {
		t.Fatal("turning message previews off was not kept")
	}
	save(map[string]any{"themeMode": "dark"})
	if v := saved(); v == nil || *v {
		t.Fatal("a save that did not name message previews turned them back on")
	}
	save(map[string]any{"showMessagePreviews": true})
	if v := saved(); v == nil || !*v {
		t.Fatal("turning message previews back on was not kept")
	}
}

func TestHTTP_SettingsKeepTheKeyboardShortcutChoice(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() *bool {
		t.Helper()
		var got struct {
			Settings struct {
				UI struct {
					KeyboardShortcuts *bool `json:"keyboardShortcuts"`
				} `json:"ui"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.UI.KeyboardShortcuts
	}
	if v := saved(); v != nil {
		t.Fatal("a new account already has a keyboard shortcut choice")
	}
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"keyboardShortcuts": false}}), http.StatusOK)
	if v := saved(); v == nil || *v {
		t.Fatal("turning keyboard shortcuts off was not kept")
	}
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"themeMode": "dark"}}), http.StatusOK)
	if v := saved(); v == nil || *v {
		t.Fatal("saving another preference turned keyboard shortcuts on")
	}
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"keyboardShortcuts": true}}), http.StatusOK)
	if v := saved(); v == nil || !*v {
		t.Fatal("turning keyboard shortcuts back on was not kept")
	}
}

// A record with a value this version reads as another type is read around
// that value, and a save keeps the rest of the record.
func TestHTTP_SettingsWithAValueOfAnotherTypeKeepTheRest(t *testing.T) {
	s := newTestServer(t)
	store, err := s.store.GetStore()
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Put(settingsKey, map[string]any{"signature": "Ada", "language": "de", "messages_per_page": "fifty"}); err != nil {
		t.Fatal(err)
	}
	s.login()

	var got struct {
		Settings struct {
			Signature       string `json:"signature"`
			Language        string `json:"language"`
			MessagesPerPage int    `json:"messages_per_page"`
		}
	}
	r := s.do("GET", "/settings", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &got)
	if got.Settings.Signature != "Ada" || got.Settings.Language != "de" || got.Settings.MessagesPerPage != 50 {
		t.Errorf("read %+v", got.Settings)
	}

	s.expect(s.do("PUT", "/settings", map[string]any{"signature": "Ada L."}), http.StatusOK)
	var saved map[string]any
	if err := store.Get(settingsKey, &saved); err != nil {
		t.Fatal(err)
	}
	if saved["signature"] != "Ada L." || saved["language"] != "de" || saved["messages_per_page"] != 50.0 {
		t.Errorf("saved %v", saved)
	}
}

// A record that does not decode is removed, and the account starts again from
// the defaults. Kept, it read as no record, and the settings page saved this
// browser's settings over it; refused, it kept the account from saving any.
func TestHTTP_SettingsThatDoNotDecodeAreRemoved(t *testing.T) {
	s := newTestServer(t)
	store, err := s.store.GetStore()
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Put(settingsKey, "not a settings record"); err != nil {
		t.Fatal(err)
	}
	multipart := "From: Charles <charles@remote.test>\r\nTo: " + testUser + "\r\nSubject: Gears\r\nDate: Tue, 03 Jan 2006 15:04:05 +0000\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=b\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\nbody of Gears\r\n--b--\r\n"
	if _, _, _, err := s.store.AppendMessage("INBOX", rawMessage(multipart), 0); err != nil {
		t.Fatal(err)
	}
	s.login()

	gone := func() {
		t.Helper()
		var record any
		if err := store.Get(settingsKey, &record); !errors.Is(err, provider.ErrNoStoreEntry) {
			t.Errorf("the record is still %v, %v", record, err)
		}
	}
	page := s.mailbox("INBOX")
	if len(page.Messages) != 3 || page.Messages[0].Envelope.Subject != "Gears" {
		t.Fatalf("the inbox lists %+v", page.Messages)
	}
	s.expect(s.do("GET", "/mailboxes/INBOX/messages/"+page.Messages[0].UID, nil), http.StatusOK)
	gone()

	if err := store.Put(settingsKey, "not a settings record"); err != nil {
		t.Fatal(err)
	}
	var got struct {
		Settings struct {
			MessagesPerPage int `json:"messages_per_page"`
		}
	}
	r := s.do("GET", "/settings", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &got)
	if got.Settings.MessagesPerPage != 50 {
		t.Errorf("read %+v, want the defaults", got.Settings)
	}
	gone()

	s.expect(s.do("PUT", "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	var saved map[string]any
	if err := store.Get(settingsKey, &saved); err != nil || saved["signature"] != "Ada" {
		t.Errorf("saved %v, %v", saved, err)
	}
}

// The display name is free text, and whatever it holds, a message sent or a
// draft saved under it says From that name and the account's address. Pasted
// in front of the address, a comma in it ("Doe, Jane") made From two
// addresses, the first with none, and every send and every draft save failed.
func TestHTTP_TheDisplayNameIsSentAsWritten(t *testing.T) {
	smtpServer, rec := listenRecorder(t)
	s := newTestServerWithSMTP(t, smtpServer)
	s.login()

	fromOf := func(raw string) (*mail.Address, error) {
		r, err := mail.CreateReader(strings.NewReader(raw))
		if err != nil {
			return nil, err
		}
		list, err := r.Header.AddressList("From")
		if err != nil || len(list) != 1 {
			return nil, errors.New("From is " + r.Header.Get("From"))
		}
		return list[0], nil
	}
	for i, name := range []string{
		"Doe, Jane",
		`Jane "JJ" Doe`,
		"Jane (work) Doe",
		`Back\slash`,
		"Ada <ada@elsewhere.test>",
		"Jöhn Døe",
		"Døe, Jöhn",
	} {
		s.expect(s.do("PUT", "/settings", map[string]any{"from": name}), http.StatusOK)
		subject := "Notes " + strconv.Itoa(i)
		form := url.Values{"to": {"charles@remote.test"}, "subject": {subject}, "text": {"See you."}}

		s.expect(s.do("POST", "/messages", form), http.StatusOK)
		rec.mu.Lock()
		data, envelopeFrom := rec.data, rec.from
		rec.mu.Unlock()
		if addr, err := fromOf(data); err != nil || addr.Name != name || addr.Address != testUser {
			t.Errorf("sent under %q: From %+v, %v", name, addr, err)
		}
		if envelopeFrom != testUser {
			t.Errorf("sent under %q: MAIL FROM %q", name, envelopeFrom)
		}

		form.Set("save_as_draft", "1")
		r := s.do("POST", "/messages", form)
		s.expect(r, http.StatusOK)
		var saved struct {
			Mailbox string `json:"draft_mailbox"`
		}
		r.json(t, &saved)
		uid := ""
		for _, m := range s.mailbox(saved.Mailbox).Messages {
			if m.Envelope.Subject == subject {
				uid = m.UID
			}
		}
		if uid == "" {
			t.Errorf("the draft saved under %q is not in %s", name, saved.Mailbox)
			continue
		}
		r = s.do("GET", "/mailboxes/"+url.PathEscape(url.PathEscape(saved.Mailbox))+"/messages/"+uid+"/raw", nil)
		s.expect(r, http.StatusOK)
		if addr, err := fromOf(string(r.body)); err != nil || addr.Name != name || addr.Address != testUser {
			t.Errorf("draft saved under %q: From %+v, %v", name, addr, err)
		}
	}
}

func TestHTTP_SettingsWeekStart(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() *int {
		t.Helper()
		var got struct {
			Settings struct {
				WeekStart *int `json:"week_start"`
			} `json:"Settings"`
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.WeekStart
	}

	// Defaults to 1 (Monday) when unspecified
	if v := saved(); v == nil || *v != 1 {
		t.Fatalf("default week_start = %v, want 1", v)
	}

	// Update to 0 (Sunday)
	s.expect(s.do("PUT", "/settings", map[string]any{"week_start": 0}), http.StatusOK)
	if v := saved(); v == nil || *v != 0 {
		t.Fatalf("after update to Sunday, week_start = %v, want 0", v)
	}

	// Update back to 1 (Monday)
	s.expect(s.do("PUT", "/settings", map[string]any{"week_start": 1}), http.StatusOK)
	if v := saved(); v == nil || *v != 1 {
		t.Fatalf("after update to Monday, week_start = %v, want 1", v)
	}
}

func TestHTTP_SettingsPersistCalendarEventDuration(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() int {
		t.Helper()
		var got struct {
			Settings struct {
				Duration int `json:"calendar_event_duration"`
			}
		}
		r := s.do(http.MethodGet, "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.Duration
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"calendar_event_duration": 45}), http.StatusOK)
	if got := saved(); got != 45 {
		t.Fatalf("saved calendar event duration %d, want 45", got)
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"calendar_event_duration": 0}), http.StatusBadRequest)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"calendar_event_duration": 1441}), http.StatusBadRequest)
	if got := saved(); got != 45 {
		t.Fatalf("calendar event duration after other settings writes %d, want 45", got)
	}
}

func TestHTTP_SettingsPersistCalendarDefaultView(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() string {
		t.Helper()
		var got struct {
			Settings struct {
				View string `json:"calendar_default_view"`
			}
		}
		r := s.do(http.MethodGet, "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.View
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"calendar_default_view": "week"}), http.StatusOK)
	if got := saved(); got != "week" {
		t.Fatalf("saved default calendar view %q, want week", got)
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"calendar_default_view": "unknown"}), http.StatusBadRequest)
	if got := saved(); got != "week" {
		t.Fatalf("default calendar view after other writes %q, want week", got)
	}
}

func TestHTTP_SettingsPersistAfterRemove(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() string {
		t.Helper()
		var got struct {
			Settings struct {
				AfterRemove string `json:"after_remove"`
			}
		}
		r := s.do(http.MethodGet, "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.AfterRemove
	}
	if got := saved(); got != "" {
		t.Fatalf("after_remove before any write %q, want empty for the default", got)
	}
	for _, choice := range []string{"previous", "list", "next"} {
		s.expect(s.do(http.MethodPut, "/settings", map[string]any{"after_remove": choice}), http.StatusOK)
		if got := saved(); got != choice {
			t.Fatalf("saved after_remove %q, want %q", got, choice)
		}
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"after_remove": "list"}), http.StatusOK)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"after_remove": "close"}), http.StatusBadRequest)
	if got := saved(); got != "list" {
		t.Fatalf("after_remove after other writes %q, want list", got)
	}
}

func TestHTTP_SettingsPersistComposeMaximized(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() bool {
		t.Helper()
		var got struct {
			Settings struct {
				ComposeMaximized bool `json:"compose_maximized"`
			}
		}
		r := s.do(http.MethodGet, "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.ComposeMaximized
	}
	if saved() {
		t.Fatal("compose_maximized before any write is on, want off")
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"compose_maximized": true}), http.StatusOK)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	if !saved() {
		t.Fatal("compose_maximized after another write is off, want it kept on")
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"compose_maximized": false}), http.StatusOK)
	if saved() {
		t.Fatal("compose_maximized is on after it was turned off")
	}
}

func TestHTTP_SettingsPersistReplyFromReceived(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() bool {
		t.Helper()
		var got struct {
			Settings struct {
				ReplyFromReceived bool `json:"reply_from_received"`
			}
		}
		r := s.do(http.MethodGet, "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.ReplyFromReceived
	}
	if saved() {
		t.Fatal("reply_from_received before any write is on, want off")
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"reply_from_received": true}), http.StatusOK)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	if !saved() {
		t.Fatal("reply_from_received after another write is off, want it kept on")
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"reply_from_received": false}), http.StatusOK)
	if saved() {
		t.Fatal("reply_from_received is on after it was turned off")
	}
}

func TestHTTP_SettingsKeepAndClearTheDefaultEventCalendar(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() string {
		t.Helper()
		var body struct {
			Settings struct {
				DefaultEventCalendar string `json:"default_event_calendar"`
			}
		}
		r := s.do(http.MethodGet, "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &body)
		return body.Settings.DefaultEventCalendar
	}
	if got := saved(); got != "" {
		t.Fatalf("new account default event calendar %q, want automatic selection", got)
	}
	path := "/caldav/ada/calendars/team-events/"
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"default_event_calendar": path}), http.StatusOK)
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"week_start": 0}), http.StatusOK)
	if got := saved(); got != path {
		t.Fatalf("account default event calendar %q, want %q", got, path)
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"default_event_calendar": ""}), http.StatusOK)
	if got := saved(); got != "" {
		t.Fatalf("cleared default event calendar %q, want automatic selection", got)
	}
}

func TestHTTP_SettingsWeekStartFromCaldavOptions(t *testing.T) {
	s := newTestServer(t)
	s.server.Options.Plugins = map[string]alps.PluginConfig{
		"caldav": {
			Enabled: true,
			Options: map[string]interface{}{
				"week_start": 0,
			},
		},
	}
	s.login()

	var got struct {
		Settings struct {
			WeekStart *int `json:"week_start"`
		} `json:"Settings"`
	}
	r := s.do("GET", "/settings", nil)
	s.expect(r, http.StatusOK)
	r.json(t, &got)
	if got.Settings.WeekStart == nil || *got.Settings.WeekStart != 0 {
		t.Fatalf("week_start from caldav plugin config = %v, want 0", got.Settings.WeekStart)
	}
}

func TestParseWeekStartOption(t *testing.T) {
	cases := []struct {
		in   any
		want int
	}{
		{0, 0},
		{1, 1},
		{int64(0), 0},
		{int64(1), 1},
		{float64(0), 0},
		{float64(1), 1},
		{"0", 0},
		{"1", 1},
		{"sunday", 0},
		{"Sunday", 0},
		{"SUN", 0},
		{"monday", 1},
		{"Monday", 1},
		{"MON", 1},
		{nil, 1},
		{"tuesday", 1},
		{2, 1},
		{-1, 1},
	}
	for _, tc := range cases {
		if got := parseWeekStartOption(tc.in); got != tc.want {
			t.Errorf("parseWeekStartOption(%v) = %d, want %d", tc.in, got, tc.want)
		}
	}
}

func TestSettingsCheckWeekStart(t *testing.T) {
	bad := 2
	s := &Settings{
		MessagesPerPage: 25,
		WeekStart:       &bad,
	}
	if err := s.check(); err == nil {
		t.Fatalf("check() allowed invalid week_start = %d, want error", bad)
	}
}

// The folders unsubscribed here are kept with the account, a list over its
// cap is refused without touching the one kept, and an empty list clears it.
func TestHTTP_SettingsKeepTheFoldersUnsubscribedHere(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() []string {
		t.Helper()
		var got struct {
			Settings struct {
				UI struct {
					UnsubscribedFolders []string `json:"unsubscribedFolders"`
				} `json:"ui"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.UI.UnsubscribedFolders
	}
	save := func(names []string) response {
		t.Helper()
		return s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"unsubscribedFolders": names}})
	}

	if got := saved(); len(got) != 0 {
		t.Fatalf("a new account already has folders unsubscribed here: %v", got)
	}
	s.expect(save([]string{"Old", "Work/2019"}), http.StatusOK)
	if got := saved(); !slices.Equal(got, []string{"Old", "Work/2019"}) {
		t.Fatalf("kept %v", got)
	}

	// A save that does not name the list leaves it as it is.
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"themeMode": "dark"}}), http.StatusOK)
	if got := saved(); !slices.Equal(got, []string{"Old", "Work/2019"}) {
		t.Fatalf("after another setting was saved: %v", got)
	}

	tooMany := make([]string, maxUnsubscribedFolders+1)
	for i := range tooMany {
		tooMany[i] = "Folder " + strconv.Itoa(i)
	}
	s.expect(save(tooMany), http.StatusBadRequest)
	s.expect(save([]string{"Old", "Old"}), http.StatusBadRequest)
	if got := saved(); !slices.Equal(got, []string{"Old", "Work/2019"}) {
		t.Fatalf("after refused saves: %v", got)
	}

	s.expect(save([]string{}), http.StatusOK)
	if got := saved(); len(got) != 0 {
		t.Fatalf("an empty list kept %v", got)
	}
}

func TestHTTP_SettingsKeepHiddenCalendars(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() []string {
		t.Helper()
		var got struct {
			Settings struct {
				UI struct {
					HiddenCalendars []string `json:"hiddenCalendars"`
				} `json:"ui"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.UI.HiddenCalendars
	}

	paths := []string{"/calendar/work/", "/calendar/journeys/"}
	save := func(paths []string) response {
		t.Helper()
		return s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"hiddenCalendars": paths}})
	}
	s.expect(save(paths), http.StatusOK)
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"themeMode": "dark"}}), http.StatusOK)
	if got := saved(); !slices.Equal(got, paths) {
		t.Fatalf("hidden calendars = %v, want %v", got, paths)
	}

	s.expect(save([]string{strings.Repeat("あ", maxHiddenCalendarBytes/3+1)}), http.StatusBadRequest)
	s.expect(save([]string{paths[0], paths[0]}), http.StatusBadRequest)
	if got := saved(); !slices.Equal(got, paths) {
		t.Fatalf("after refused saves: hidden calendars = %v, want %v", got, paths)
	}

	s.expect(save([]string{}), http.StatusOK)
	if got := saved(); len(got) != 0 {
		t.Fatalf("an empty list kept %v", got)
	}
}

// The calendar order kept for a CalDAV server that cannot store it is held to
// the caps of the hidden calendars, 200 paths and 8 KiB, since the record is
// one METADATA entry. A refused list leaves the one kept as it was, and the
// next save of another setting goes through.
func TestHTTP_SettingsCapTheCalendarOrder(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() []string {
		t.Helper()
		var got struct {
			Settings struct {
				UI struct {
					CalendarOrder []string `json:"calendarOrder"`
				} `json:"ui"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.UI.CalendarOrder
	}

	paths := []string{"/calendar/work/", "/calendar/journeys/"}
	save := func(paths []string) response {
		t.Helper()
		return s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"calendarOrder": paths}})
	}
	s.expect(save(paths), http.StatusOK)

	many := make([]string, 201)
	for i := range many {
		many[i] = "/calendar/" + strconv.Itoa(i) + "/"
	}
	s.expect(save(many), http.StatusBadRequest)
	s.expect(save([]string{strings.Repeat("a", 8<<10+1)}), http.StatusBadRequest)
	s.expect(save([]string{paths[0], paths[0]}), http.StatusBadRequest)
	s.expect(save([]string{""}), http.StatusBadRequest)
	if got := saved(); !slices.Equal(got, paths) {
		t.Fatalf("after refused saves: calendar order = %v, want %v", got, paths)
	}
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"themeMode": "dark"}}), http.StatusOK)

	s.expect(save([]string{}), http.StatusOK)
	if got := saved(); len(got) != 0 {
		t.Fatalf("an empty list kept %v", got)
	}
}

// The folder order is held to caps of its own, 500 names taking 20 KiB, since
// the record is one METADATA entry. A refused list leaves the one kept as it
// was. A record saved before the caps, with a longer order, still loads and
// takes a change to any other setting.
func TestHTTP_SettingsCapTheFolderOrder(t *testing.T) {
	s := newTestServer(t)
	store, err := s.store.GetStore()
	if err != nil {
		t.Fatal(err)
	}
	older := make([]string, 600)
	for i := range older {
		older[i] = "Projects/" + strconv.Itoa(i)
	}
	if err := store.Put(settingsKey, map[string]any{"ui": map[string]any{"customMailboxOrder": older}}); err != nil {
		t.Fatal(err)
	}
	s.login()

	saved := func() []string {
		t.Helper()
		var got struct {
			Settings struct {
				UI struct {
					CustomMailboxOrder []string `json:"customMailboxOrder"`
				} `json:"ui"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.UI.CustomMailboxOrder
	}
	save := func(names []string) response {
		t.Helper()
		return s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"customMailboxOrder": names}})
	}

	if got := saved(); !slices.Equal(got, older) {
		t.Fatalf("an order saved before the caps read as %d names, want %d", len(got), len(older))
	}
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"themeMode": "dark"}}), http.StatusOK)
	if got := saved(); !slices.Equal(got, older) {
		t.Fatalf("after another setting was saved: %d names, want %d", len(got), len(older))
	}

	names := []string{"Work", "Clients", "Clients/Acme"}
	s.expect(save(names), http.StatusOK)

	many := make([]string, 501)
	for i := range many {
		many[i] = "Folder " + strconv.Itoa(i)
	}
	s.expect(save(many), http.StatusBadRequest)
	s.expect(save([]string{strings.Repeat("a", 20<<10+1)}), http.StatusBadRequest)
	s.expect(save([]string{names[0], names[0]}), http.StatusBadRequest)
	s.expect(save([]string{""}), http.StatusBadRequest)
	if got := saved(); !slices.Equal(got, names) {
		t.Fatalf("after refused saves: folder order = %v, want %v", got, names)
	}
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"themeMode": "light"}}), http.StatusOK)

	// At the caps: 500 names of 40 bytes, a deep tree's full names.
	deep := make([]string, 500)
	for i := range deep {
		deep[i] = fmt.Sprintf("Clients/Archive/%024d", i)
	}
	s.expect(save(deep), http.StatusOK)
	if got := saved(); !slices.Equal(got, deep) {
		t.Fatalf("an order at the caps read as %d names, want %d", len(got), len(deep))
	}

	// The JSON stored in IMAP escapes ampersands. These names fit in
	// 20 KiB as text but their encoded order exceeds the entry budget.
	escaped := make([]string, 500)
	for i := range escaped {
		escaped[i] = fmt.Sprintf("Projects/%s%05d", strings.Repeat("&", 25), i)
	}
	s.expect(save(escaped), http.StatusBadRequest)
	if got := saved(); !slices.Equal(got, deep) {
		t.Fatalf("after a refused encoded order: %d names, want the prior %d names", len(got), len(deep))
	}
	s.expect(s.do("PUT", "/settings", map[string]any{"ui": map[string]any{"themeMode": "dark"}}), http.StatusOK)

	s.expect(save([]string{}), http.StatusOK)
	if got := saved(); len(got) != 0 {
		t.Fatalf("an empty list kept %v", got)
	}
}

// The other addresses the user sends from are kept with the account. A list
// that is refused leaves the one kept as it was, the account's own address
// among it too, and an empty list clears it.
func TestHTTP_SettingsKeepTheOtherIdentities(t *testing.T) {
	s := newTestServer(t)
	s.login()

	saved := func() []Identity {
		t.Helper()
		var got struct {
			Settings struct {
				Identities []Identity `json:"identities"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.Settings.Identities
	}
	save := func(identities []Identity) response {
		t.Helper()
		return s.do("PUT", "/settings", map[string]any{"identities": identities})
	}

	if got := saved(); len(got) != 0 {
		t.Fatalf("a new account already has identities: %v", got)
	}
	kept := []Identity{{Name: "Ada at work", Address: "ada@work.example"}, {Address: "lovelace@example.org"}}
	s.expect(save(kept), http.StatusOK)
	if got := saved(); !slices.Equal(got, kept) {
		t.Fatalf("kept %v", got)
	}

	// A save that does not name the list leaves it as it is.
	s.expect(s.do("PUT", "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	if got := saved(); !slices.Equal(got, kept) {
		t.Fatalf("after another setting was saved: %v", got)
	}

	for what, refused := range map[string][]Identity{
		"the account's own address": {{Address: strings.ToUpper(testUser)}},
		"an address twice":          {{Address: "ada@work.example"}, {Address: "ADA@work.example"}},
		"not an address":            {{Name: "Ada", Address: "Ada"}},
	} {
		if r := save(refused); r.status != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400: %s", what, r.status, r.body)
		}
	}
	if got := saved(); !slices.Equal(got, kept) {
		t.Fatalf("after refused saves: %v", got)
	}

	s.expect(save([]Identity{}), http.StatusOK)
	if got := saved(); len(got) != 0 {
		t.Fatalf("an empty list kept %v", got)
	}
}

// How many identities an account may keep is the server's max_identities,
// thirty unless it is set, and the settings say which. An account that has
// more than the limit, as after it was lowered, keeps them, can change and
// remove them and still saves its other settings, and adds none.
func TestHTTP_SettingsHoldIdentitiesToTheConfiguredLimit(t *testing.T) {
	aliases := func(n int) []Identity {
		list := make([]Identity, n)
		for i := range list {
			list[i] = Identity{Address: fmt.Sprintf("alias%d@work.example", i)}
		}
		return list
	}
	serverWith := func(limit int) *testServer {
		s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) { o.MaxIdentities = limit })
		s.login()
		return s
	}
	save := func(s *testServer, identities []Identity) response {
		t.Helper()
		return s.do("PUT", "/settings", map[string]any{"identities": identities})
	}
	read := func(s *testServer) (limit int, identities []Identity) {
		t.Helper()
		var got struct {
			MaxIdentities int
			Settings      struct {
				Identities []Identity `json:"identities"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		return got.MaxIdentities, got.Settings.Identities
	}

	for _, tc := range []struct {
		what       string
		configured int
		limit      int
	}{
		{"not set", 0, 30},
		{"lowered", 3, 3},
		{"raised", 40, 40},
	} {
		t.Run(tc.what, func(t *testing.T) {
			s := serverWith(tc.configured)
			if limit, _ := read(s); limit != tc.limit {
				t.Errorf("the settings give a limit of %d, want %d", limit, tc.limit)
			}
			if r := save(s, aliases(tc.limit+1)); r.status != http.StatusBadRequest {
				t.Errorf("one over the limit: status %d, want 400: %s", r.status, r.body)
			}
			s.expect(save(s, aliases(tc.limit)), http.StatusOK)
			if _, kept := read(s); len(kept) != tc.limit {
				t.Errorf("kept %d identities, want %d", len(kept), tc.limit)
			}
		})
	}

	t.Run("an account over a lowered limit", func(t *testing.T) {
		s := serverWith(0)
		s.expect(save(s, aliases(5)), http.StatusOK)
		s.server.Options.MaxIdentities = 3

		if limit, kept := read(s); limit != 3 || len(kept) != 5 {
			t.Fatalf("limit %d with %d identities kept, want 3 with 5", limit, len(kept))
		}
		s.expect(s.do("PUT", "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
		if r := save(s, aliases(6)); r.status != http.StatusBadRequest {
			t.Errorf("a sixth: status %d, want 400: %s", r.status, r.body)
		}
		renamed := aliases(5)
		renamed[0].Name = "Ada at work"
		s.expect(save(s, renamed), http.StatusOK)
		s.expect(save(s, aliases(4)), http.StatusOK)
		if r := save(s, aliases(5)); r.status != http.StatusBadRequest {
			t.Errorf("back to five: status %d, want 400: %s", r.status, r.body)
		}
		if _, kept := read(s); len(kept) != 4 {
			t.Errorf("kept %d identities, want 4", len(kept))
		}
	})
}

func TestHTTP_SettingsPersistCalendarDisplayZone(t *testing.T) {
	s := newTestServer(t)
	s.login()
	const field = "calendar_display_zone"
	saved := func() string {
		t.Helper()
		var got struct {
			Settings map[string]any
		}
		r := s.do(http.MethodGet, "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		zone, _ := got.Settings[field].(string)
		return zone
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{field: "Europe/Berlin"}), http.StatusOK)
	if got := saved(); got != "Europe/Berlin" {
		t.Fatalf("stored display zone %q, want Europe/Berlin", got)
	}
	for _, invalid := range []string{"Invalid/CalendarZone", "Local"} {
		s.expect(s.do(http.MethodPut, "/settings", map[string]any{field: invalid}), http.StatusBadRequest)
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{"signature": "Ada"}), http.StatusOK)
	if got := saved(); got != "Europe/Berlin" {
		t.Fatalf("an unrelated write changed the display zone to %q", got)
	}
	s.expect(s.do(http.MethodPut, "/settings", map[string]any{field: ""}), http.StatusOK)
	if got := saved(); got != "" {
		t.Fatalf("cleared display zone is %q, want browser default", got)
	}
}

func TestHTTP_Signature(t *testing.T) {
	s := newTestServer(t)
	s.login()
	save := func(body map[string]string, status int) {
		t.Helper()
		s.expect(s.do("PUT", "/settings", body), status)
	}
	check := func(text, html string) {
		t.Helper()
		var got struct {
			Settings struct {
				Text string `json:"signature"`
				HTML string `json:"signature_html"`
			}
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		if got.Settings.Text != text || got.Settings.HTML != html {
			t.Fatalf("signature lengths %d, %d, want %d, %d", len(got.Settings.Text), len(got.Settings.HTML), len(text), len(html))
		}
	}
	text := strings.Repeat("🙂", 2048)
	rich := "<strong>" + text + "</strong>"
	save(map[string]string{"signature": text, "signature_html": rich}, http.StatusOK)
	save(map[string]string{"from": "Ada"}, http.StatusOK)
	check(text, rich)
	save(map[string]string{"signature": text + "a"}, http.StatusBadRequest)
	save(map[string]string{"signature": "Ada", "signature_html": strings.Repeat("x", maxSignatureEntry)}, http.StatusBadRequest)
	// Held to the size it is stored in, where a bracket takes six bytes.
	save(map[string]string{"signature": "Ada", "signature_html": strings.Repeat("<", maxSignatureEntry/3)}, http.StatusBadRequest)
	save(map[string]string{"signature_html": rich}, http.StatusBadRequest)
	check(text, rich)
	// A plain edit by an older client replaces the whole signature.
	save(map[string]string{"signature": "Grace"}, http.StatusOK)
	check("Grace", "")
	save(map[string]string{"signature": ""}, http.StatusOK)
	check("", "")
}

// A signature with a large logo has an entry of its own. The settings record
// keeps the size it had, and a version of alps that does not know the entry
// reads the record as one with a plain signature.
func TestHTTP_LargeSignature(t *testing.T) {
	s := newTestServer(t)
	s.login()
	store, err := s.store.GetStore()
	if err != nil {
		t.Fatal(err)
	}
	save := func(body map[string]string) {
		t.Helper()
		s.expect(s.do("PUT", "/settings", body), http.StatusOK)
	}
	check := func(text, html string) {
		t.Helper()
		var got struct {
			Settings map[string]any
		}
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		if gotHTML, _ := got.Settings["signature_html"].(string); got.Settings["signature"] != text || gotHTML != html {
			t.Fatalf("signature %q with %d bytes of HTML, want %q with %d", got.Settings["signature"], len(gotHTML), text, len(html))
		}
		if _, ok := got.Settings["signature_stored"]; ok {
			t.Error("the answer names where the signature is stored")
		}
	}
	record := func() map[string]any {
		t.Helper()
		var out map[string]any
		if err := store.Get(settingsKey, &out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	stored := func() bool {
		t.Helper()
		var out storedSignature
		err := store.Get(signatureKey, &out)
		if err != nil && !errors.Is(err, provider.ErrNoStoreEntry) {
			t.Fatal(err)
		}
		return err == nil
	}

	large := "<p>" + strings.Repeat("x", 50<<10) + "</p>"
	save(map[string]string{"signature": "Ada", "signature_html": large})
	check("Ada", large)
	if html, ok := record()["signature_html"]; ok {
		t.Fatalf("the settings record holds %d bytes of the signature", len(html.(string)))
	}

	// Another setting leaves it alone.
	save(map[string]string{"from": "Ada Lovelace"})
	check("Ada", large)

	// An entry written for another text, as by a client in between, is not
	// this signature's formatting.
	if err := store.Put(signatureKey, storedSignature{Text: "Grace", HTML: large}); err != nil {
		t.Fatal(err)
	}
	check("Ada", "")
	if err := store.Put(signatureKey, "not a signature"); err != nil {
		t.Fatal(err)
	}
	check("Ada", "")

	// A smaller signature goes back into the record, and the entry goes.
	save(map[string]string{"signature": "Ada", "signature_html": large})
	save(map[string]string{"signature": "Ada", "signature_html": "<b>Ada</b>"})
	check("Ada", "<b>Ada</b>")
	if stored() {
		t.Error("the large signature is still stored after a small one replaced it")
	}
	save(map[string]string{"signature": "Ada", "signature_html": large})
	save(map[string]string{"signature": "Ada"})
	check("Ada", "")
	if stored() {
		t.Error("the large signature is still stored after a plain one replaced it")
	}
}

// signatureErrorProvider's store fails each write of targetKey.
type signatureErrorProvider struct {
	provider.MailProvider
	targetKey string
	cause     error
}

func (p signatureErrorProvider) GetStore() (provider.Store, error) {
	store, err := p.MailProvider.GetStore()
	return signatureErrorStore{store, p.targetKey, p.cause}, err
}

type signatureErrorStore struct {
	provider.Store
	targetKey string
	cause     error
}

func (s signatureErrorStore) Put(key string, v interface{}) error {
	if key == s.targetKey && s.cause != nil {
		return s.cause
	}
	return s.Store.Put(key, v)
}

// A mail server may take entries only up to a smaller size. The browser is
// told the signature is refused, not that the server is in trouble, and the
// signature before it stays.
func TestHTTP_LargeSignatureTheMailServerRefuses(t *testing.T) {
	for cause, status := range map[error]int{
		fmt.Errorf("%w: too large", provider.ErrStoreRefused): http.StatusBadRequest,
		errors.New("connection reset"):                        http.StatusInternalServerError,
	} {
		s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
			return signatureErrorProvider{p, signatureKey, cause}
		})
		s.login()
		s.expect(s.do("PUT", "/settings", map[string]string{"signature": "Ada", "signature_html": "<b>Ada</b>"}), http.StatusOK)
		s.expect(s.do("PUT", "/settings", map[string]string{"signature": "Grace", "signature_html": strings.Repeat("x", 20<<10)}), status)
		var got struct{ Settings Settings }
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		if got.Settings.Signature != "Ada" || got.Settings.SignatureHTML != "<b>Ada</b>" {
			t.Errorf("after %v the signature is %q, %q", cause, got.Settings.Signature, got.Settings.SignatureHTML)
		}
	}
}

func TestHTTP_SettingsEntryTheMailServerRefuses(t *testing.T) {
	for cause, status := range map[error]int{
		fmt.Errorf("%w: too large", provider.ErrStoreRefused): http.StatusBadRequest,
		errors.New("connection reset"):                        http.StatusInternalServerError,
	} {
		var armed error
		s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
			return &dynamicErrorProvider{p, settingsKey, &armed}
		})
		s.login()
		s.expect(s.do("PUT", "/settings", map[string]string{"signature": "Ada", "signature_html": "<b>Ada</b>"}), http.StatusOK)
		armed = cause
		s.expect(s.do("PUT", "/settings", map[string]string{"signature": "Grace", "signature_html": strings.Repeat("x", 12<<10)}), status)
		armed = nil
		var got struct{ Settings Settings }
		r := s.do("GET", "/settings", nil)
		s.expect(r, http.StatusOK)
		r.json(t, &got)
		if got.Settings.Signature != "Ada" || got.Settings.SignatureHTML != "<b>Ada</b>" {
			t.Errorf("after %v the signature is %q, %q", cause, got.Settings.Signature, got.Settings.SignatureHTML)
		}
	}
}

type dynamicErrorProvider struct {
	provider.MailProvider
	targetKey string
	cause     *error
}

func (p *dynamicErrorProvider) GetStore() (provider.Store, error) {
	store, err := p.MailProvider.GetStore()
	return &dynamicErrorStore{store, p.targetKey, p.cause}, err
}

type dynamicErrorStore struct {
	provider.Store
	targetKey string
	cause     *error
}

func (s *dynamicErrorStore) Put(key string, v interface{}) error {
	if key == s.targetKey && *s.cause != nil {
		return *s.cause
	}
	return s.Store.Put(key, v)
}
