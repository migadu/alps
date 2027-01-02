package alpsbase

import (
	"net/http"
	"sync"
	"testing"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// slowAllFolderSearch is a mail server whose search of every folder takes
// until release is closed, and says on started that it has begun.
type slowAllFolderSearch struct {
	allFolderSearchFixture
	started chan struct{}
	release chan struct{}
}

func (p slowAllFolderSearch) SearchMessages(mailbox, query, order string, page, size int) ([]provider.Message, provider.PageInfo, error) {
	if mailbox == allMailboxes {
		p.started <- struct{}{}
		<-p.release
	}
	return p.allFolderSearchFixture.SearchMessages(mailbox, query, order, page, size)
}

// A search of every folder takes as long as all of them together on a server
// without MULTISEARCH. What the user opens meanwhile does not wait for it.
func TestHTTP_ASearchOfAllFoldersHoldsUpNoFolder(t *testing.T) {
	started, release := make(chan struct{}, 1), make(chan struct{})
	s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider {
		return slowAllFolderSearch{allFolderSearchFixture{p}, started, release}
	})
	s.login()
	finish := sync.OnceFunc(func() { close(release) })
	defer finish()

	search := make(chan response, 1)
	go func() { search <- s.do("GET", "/mailboxes/%2A?query=engines", nil) }()
	<-started

	folder := make(chan response, 1)
	go func() { folder <- s.do("GET", "/mailboxes/INBOX?page=0", nil) }()
	select {
	case r := <-folder:
		s.expect(r, http.StatusOK)
	case <-time.After(5 * time.Second):
		t.Error("the Inbox waited for the search of every folder")
	}

	finish()
	r := <-search
	s.expect(r, http.StatusOK)
	var found struct{ Total int }
	r.json(t, &found)
	if found.Total != 1 {
		t.Errorf("the search found %d messages, want 1", found.Total)
	}
}
