package alpsbase

import (
	"slices"
	"testing"
)

func TestHTTP_DeleteMailboxIfEmpty(t *testing.T) {
	s := newTestServer(t)
	s.login()
	for _, name := range []string{"Work", "Workday", "Parent", "Late"} {
		if err := s.store.CreateMailbox(name); err != nil {
			t.Fatal(err)
		}
	}

	// Both changes happen after the sidebar got a list of empty folders.
	s.expect(s.do("GET", "/mailboxes", nil), 200)
	if err := s.store.CreateMailbox("Parent.Child"); err != nil {
		t.Fatal(err)
	}
	if _, _, _, err := s.store.AppendMessage("Late", rawMessage("From: a@example.test\r\nSubject: keep\r\n\r\nbody"), 0); err != nil {
		t.Fatal(err)
	}

	for _, name := range []string{"Parent", "Late", "Work"} {
		r := s.do("POST", "/mailboxes/"+name+"/delete-if-empty", nil)
		s.expect(r, 200)
		var result struct{ Deleted bool }
		r.json(t, &result)
		if result.Deleted != (name == "Work") {
			t.Errorf("deleted %s = %v", name, result.Deleted)
		}
	}

	r := s.do("GET", "/mailboxes", nil)
	s.expect(r, 200)
	var page mailboxPage
	r.json(t, &page)
	listed := page.names()
	if slices.Contains(listed, "Work") {
		t.Errorf("deleted folder still listed: %v", listed)
	}
	for _, name := range []string{"Workday", "Parent", "Parent.Child", "Late"} {
		if !slices.Contains(listed, name) {
			t.Errorf("missing %s after deletion: %v", name, listed)
		}
	}
	if len(s.mailbox("Late").Messages) != 1 {
		t.Error("lost the new message")
	}
}
