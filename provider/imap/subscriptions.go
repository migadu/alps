package imap

import (
	"log"

	"github.com/migadu/alps/internal/safego"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap/imapclient"
)

// subscriptionsRead is what readSubscriptions read: the folders LSUB listed,
// or nil to leave every folder subscribed, or the panic that ended the read.
type subscriptionsRead struct {
	subscribed map[string]bool
	err        error
}

// readSubscriptions drains LSUB as soon as it is sent. Its replies may arrive
// before LIST completes; leaving them queued would block the shared decoder
// before it can read LIST's answer. A nil result leaves every folder
// subscribed. A panic reading them is answered as its PanicError, for the work
// that waits for them to raise again (see safego.Raise), rather than ending
// the process from a goroutine of its own.
func (p *IMAPProvider) readSubscriptions(lsub *imapclient.ListCommand) <-chan subscriptionsRead {
	result := make(chan subscriptionsRead, 1)
	go func() {
		defer close(result)
		defer func() {
			if v := recover(); v != nil {
				result <- subscriptionsRead{err: safego.Recovered("LSUB", v)}
			}
		}()
		listed, err := lsub.Collect()
		if err != nil {
			if p.debug {
				log.Printf("alps/provider: LSUB failed, counting every folder subscribed: %v", err)
			}
			return
		}
		subscribed := make(map[string]bool, len(listed))
		for _, data := range listed {
			subscribed[data.Mailbox] = true
		}
		result <- subscriptionsRead{subscribed: subscribed}
	}()
	return result
}

// markSubscriptions marks the folders of a plain LIST from the LSUB sent
// with it: the folders LSUB lists are subscribed, and the others are not.
// A refused LSUB leaves every folder subscribed so the sidebar keeps their
// unread counts and a rename can carry the subscription to the new name.
func (p *IMAPProvider) markSubscriptions(mailboxes []provider.Mailbox, subscribed map[string]bool) {
	if subscribed == nil {
		return
	}
	for i := range mailboxes {
		mailboxes[i].Subscribed = subscribed[mailboxes[i].Name]
	}
}
