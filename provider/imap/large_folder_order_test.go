package imap

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/migadu/go-imap"
)

// largeInbox is a folder too large to thread, whose last message to arrive is
// its oldest by date: a message another program wrote again, as one that
// strips attachments does, arrives anew with the date it always had.
func largeInbox(t *testing.T, s *memServer) *IMAPProvider {
	t.Helper()
	first := time.Date(2026, 9, 1, 8, 0, 0, 0, time.UTC)
	messages := make([]string, 0, MaxMessagesForThreading+1)
	for i := 1; i <= MaxMessagesForThreading; i++ {
		messages = append(messages, datedMessage(fmt.Sprintf("m%d", i), first.Add(time.Duration(i)*time.Minute).Format(time.RFC1123Z)))
	}
	messages = append(messages, datedMessage("written again", "Wed, 01 Jan 2020 08:00:00 +0000"))
	return memIMAP(t, s, messages...)
}

func largeFolderCaps(sort bool) imap.CapSet {
	caps := imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapUIDPlus: {}, imap.Cap("THREAD=REFERENCES"): {}}
	if sort {
		caps[imap.CapSort] = struct{}{}
	}
	return caps
}

func pageSubjects(t *testing.T, p *IMAPProvider, sortOrder string) string {
	t.Helper()
	rows, info, err := p.SearchMessages("INBOX", "", sortOrder, 0, 2)
	if err != nil {
		t.Fatal(err)
	}
	if info.Threaded || info.Total != MaxMessagesForThreading+1 {
		t.Fatalf("%d messages, threaded %v; want a flat list of %d", info.Total, info.Threaded, MaxMessagesForThreading+1)
	}
	var subjects []string
	for _, r := range rows {
		subjects = append(subjects, r.Envelope.Subject)
	}
	return strings.Join(subjects, " ")
}

// A folder too large to thread is still listed by date when that is the order
// asked for. It was listed in the order its mail arrived, so mail written
// again by another program showed above the newest.
func TestAFolderTooLargeToThreadIsListedByDate(t *testing.T) {
	s := &memServer{caps: largeFolderCaps(true)}
	p := largeInbox(t, s)

	before := len(s.traffic.String())
	if got, want := pageSubjects(t, p, "desc"), fmt.Sprintf("m%d m%d", MaxMessagesForThreading, MaxMessagesForThreading-1); got != want {
		t.Errorf("newest first: %q, want %q", got, want)
	}
	if got, want := pageSubjects(t, p, "asc"), "written again m1"; got != want {
		t.Errorf("oldest first: %q, want %q", got, want)
	}
	if n := countThreads(s, before); n != 0 {
		t.Errorf("%d THREAD commands for a folder too large to thread, want none", n)
	}
}
