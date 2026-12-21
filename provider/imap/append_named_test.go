package imap

import (
	"context"
	"net"
	"slices"
	"testing"
	"time"

	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
	"github.com/migadu/go-imap/imapserver/imapmemserver"
)

// A message stored into a mailbox the caller names arrives there as a
// delivery would: in that mailbox, and unread. One filed by type is the
// user's own, and stored read.
func TestAppendToANamedMailboxStoresTheMessageUnread(t *testing.T) {
	user := imapmemserver.NewUser("ada", "pass")
	for _, name := range []string{"INBOX", "Sent"} {
		var options *imap.CreateOptions
		if name == "Sent" {
			options = &imap.CreateOptions{SpecialUse: []imap.MailboxAttr{imap.MailboxAttrSent}}
		}
		if err := user.Create(context.Background(), name, options); err != nil {
			t.Fatal(err)
		}
	}
	mem := imapmemserver.New()
	mem.AddUser(user)
	srv := imapserver.New(&imapserver.Options{
		NewSession: func(*imapserver.Conn) (imapserver.Session, *imapserver.GreetingData, error) {
			return mem.NewSession(), nil, nil
		},
		Caps: imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapSpecialUse: {}}, InsecureAuth: true,
	})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go srv.Serve(ln)
	t.Cleanup(func() { srv.Close() })
	opts, err := (&Config{Server: "imap+insecure://" + ln.Addr().String()}).ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	mp, err := opts.CreateFactory(time.Second, false)("ada", "pass")
	if err != nil {
		t.Fatal(err)
	}
	p := mp.(*IMAPProvider)
	t.Cleanup(func() { p.client.Close() })

	mbox, _, size, err := p.AppendMessage("INBOX", rawMessage(conversation("Notice", "notice@example.test", "")), provider.MailboxTypeSent)
	if err != nil {
		t.Fatal(err)
	}
	if mbox == nil || mbox.Name != "INBOX" || size == 0 {
		t.Errorf("stored in %+v, %d bytes; want INBOX", mbox, size)
	}
	if _, _, _, err := p.AppendMessage("", rawMessage(conversation("Sent", "sent@example.test", "")), provider.MailboxTypeSent); err != nil {
		t.Fatal(err)
	}

	for name, wantSeen := range map[string]bool{"INBOX": false, "Sent": true} {
		messages, _, err := p.ListMessages(name, "desc", 0, 10)
		if err != nil {
			t.Fatal(err)
		}
		if len(messages) != 1 {
			t.Fatalf("%s holds %d messages, want 1", name, len(messages))
		}
		if seen := slices.Contains(messages[0].Flags, provider.FlagSeen); seen != wantSeen {
			t.Errorf("the message in %s: read is %v, want %v (flags %v)", name, seen, wantSeen, messages[0].Flags)
		}
	}
}
