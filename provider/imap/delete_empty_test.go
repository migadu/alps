package imap

import (
	"testing"

	"github.com/migadu/go-imap"
)

func TestDeleteMailboxIfEmpty(t *testing.T) {
	s := &memServer{}
	p := memIMAP(t, s)
	for _, name := range []string{"Work", "Workday", "Workday/Plans", "Read"} {
		if err := p.CreateMailbox(name); err != nil {
			t.Fatal(err)
		}
	}
	// The listing seen by the page is already stale when Delete is clicked.
	if _, err := p.ListMailboxes(); err != nil {
		t.Fatal(err)
	}
	other := elsewhere(t, s)
	appendTo(t, other, "Read", "From: a@example.test\r\nSubject: keep\r\n\r\nbody")
	if _, err := other.Select("Read", nil).Wait(); err != nil {
		t.Fatal(err)
	}
	if err := other.Store(imap.SeqSetNum(1), &imap.StoreFlags{Op: imap.StoreFlagsAdd, Flags: []imap.Flag{imap.FlagSeen}}, nil).Close(); err != nil {
		t.Fatal(err)
	}

	for _, name := range []string{"Read", "Workday", "Work"} {
		deleted, err := p.DeleteMailboxIfEmpty(name)
		if err != nil || deleted != (name == "Work") {
			t.Errorf("delete %q: deleted %v, err %v", name, deleted, err)
		}
	}
	status, err := p.GetMailboxStatus("Read")
	if err != nil || status.NumMessages != 1 || status.NumUnseen != 0 {
		t.Errorf("read message after Delete: %+v, %v", status, err)
	}
}

func TestDeleteMailboxIfEmptyRequiresLeaf(t *testing.T) {
	for _, list := range [][]string{
		{`* LIST (\HasChildren) "." Work`},
		{`* LIST () "." Work`, `* LIST () "." Work.Plans`},
		{`* LIST (\Noselect) "." Work`},
		{`* LIST () "." Workday`},
	} {
		s := &scriptedIMAP{caps: "IMAP4rev1", list: list}
		p := scriptedProvider(t, s)
		if deleted, err := p.DeleteMailboxIfEmpty("Work"); err != nil || deleted || s.received("STATUS") || s.received("DELETE") {
			t.Errorf("list %v: deleted %v, err %v", list, deleted, err)
		}
	}
}

// The scripted server acknowledges STATUS without returning MESSAGES.
func TestDeleteMailboxIfEmptyRequiresCount(t *testing.T) {
	s := &scriptedIMAP{caps: "IMAP4rev1"}
	p := scriptedProvider(t, s)
	if deleted, err := p.DeleteMailboxIfEmpty("Work"); err != nil || deleted || !s.received("STATUS") || s.received("DELETE") {
		t.Errorf("missing count: deleted %v, err %v", deleted, err)
	}
}
