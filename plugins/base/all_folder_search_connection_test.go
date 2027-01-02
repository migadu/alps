package alpsbase

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// steppedSearch is a mail server that searches every folder a step at a time.
// Each step says on started that it has begun, and takes until it is told to
// go on.
type steppedSearch struct {
	allFolderSearchFixture
	steps   int
	started chan int
	goOn    chan struct{}
}

func (p steppedSearch) SearchAllFoldersStep(search *provider.AllFolderSearch) error {
	step, _ := search.Progress.(int)
	step++
	p.started <- step
	<-p.goOn
	search.Progress = step
	if step < p.steps {
		return nil
	}
	var err error
	search.Messages, search.Info, err = p.SearchMessages("*", search.Query, search.SortOrder, search.Page, search.PageSize)
	search.Done = err == nil
	return err
}

func newSteppedSearchServer(t *testing.T, steps int, adjust func(*alps.Options)) (*testServer, steppedSearch) {
	t.Helper()
	search := steppedSearch{steps: steps, started: make(chan int, 100), goOn: make(chan struct{}, 100)}
	s := newTestServerWithOptionsWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), adjust, func(p provider.MailProvider) provider.MailProvider {
		search := search
		search.allFolderSearchFixture = allFolderSearchFixture{p}
		return search
	})
	s.login()
	// No step is left waiting when the test ends, whatever becomes of it.
	t.Cleanup(func() {
		for range cap(search.goOn) - len(search.goOn) {
			search.goOn <- struct{}{}
		}
	})
	return s, search
}

// ask sends a request, and answers what comes back on a channel.
func (s *testServer) ask(method, path string, body any) chan response {
	answer := make(chan response, 1)
	go func() { answer <- s.do(method, path, body) }()
	return answer
}

func (s *testServer) expectFound(search chan response, want int) {
	s.t.Helper()
	select {
	case r := <-search:
		s.expect(r, http.StatusOK)
		var found struct{ Total int }
		r.json(s.t, &found)
		if found.Total != want {
			s.t.Errorf("the search found %d messages, want %d", found.Total, want)
		}
	case <-time.After(10 * time.Second):
		s.t.Fatal("the search was not answered")
	}
}

// A search of every folder takes as long as all of them together on a server
// without MULTISEARCH. What the user opens meanwhile does not wait for it.
func TestHTTP_ASearchOfAllFoldersHoldsUpNoFolder(t *testing.T) {
	s, steps := newSteppedSearchServer(t, 1, nil)
	search := s.ask("GET", "/mailboxes/%2A?query=engines", nil)
	<-steps.started

	select {
	case r := <-s.ask("GET", "/mailboxes/INBOX?page=0", nil):
		s.expect(r, http.StatusOK)
	case <-time.After(5 * time.Second):
		t.Error("the Inbox waited for the search of every folder")
	}

	steps.goOn <- struct{}{}
	s.expectFound(search, 1)
}

// What else runs on the connection the search has (a draft saved, a check for
// new mail) has its turn after the folder being searched, not after them all.
func TestHTTP_OtherWorkGoesBetweenTheFoldersOfASearchOfAll(t *testing.T) {
	for name, adjust := range map[string]func(*alps.Options){
		"on the background connection":    nil,
		"on the session's own connection": func(o *alps.Options) { o.DisableBackgroundConnection = true },
	} {
		for _, work := range []struct {
			name, method, path string
			body               any
		}{
			{"a draft", "POST", "/messages", url.Values{"save_as_draft": {"1"}, "to": {"ada@remote.test"}, "subject": {"Notes"}, "text": {"Draft"}}},
			{"a check for new mail", "GET", "/mailboxes/INBOX/status", nil},
			{"a conversation", "GET", "/mailboxes/INBOX/messages/{uid}/thread", nil},
		} {
			t.Run(work.name+" "+name, func(t *testing.T) {
				const folders = 50
				s, steps := newSteppedSearchServer(t, folders, adjust)
				path := strings.Replace(work.path, "{uid}", uidOfSubject(t, s, "Engines"), 1)
				search := s.ask("GET", "/mailboxes/%2A?query=engines", nil)
				<-steps.started
				other := s.ask(work.method, path, work.body)
				go func() {
					for range folders {
						time.Sleep(10 * time.Millisecond)
						steps.goOn <- struct{}{}
					}
				}()

				select {
				case r := <-other:
					s.expect(r, http.StatusOK)
				case r := <-search:
					t.Error("it waited for the whole search")
					s.expect(r, http.StatusOK)
					return
				}
				s.expectFound(search, 1)
			})
		}
	}
}

// A search the browser has given up on ends with the folder it is at.
func TestHTTP_AnAbandonedSearchOfAllFoldersEndsWithItsStep(t *testing.T) {
	s, steps := newSteppedSearchServer(t, 3, nil)
	ctx, leave := context.WithCancel(context.Background())
	req, err := http.NewRequestWithContext(ctx, "GET", s.url+"/mailboxes/%2A?query=engines", nil)
	if err != nil {
		t.Fatal(err)
	}
	gone := make(chan error, 1)
	go func() {
		r, err := s.client.Do(req)
		if err == nil {
			r.Body.Close()
		}
		gone <- err
	}()
	<-steps.started
	leave()
	if err := <-gone; err == nil {
		t.Fatal("the search was answered")
	}
	// The server hears of it before the step is over.
	time.Sleep(100 * time.Millisecond)
	for range 3 {
		steps.goOn <- struct{}{}
	}
	select {
	case step := <-steps.started:
		t.Errorf("step %d was begun for nobody", step)
	case <-time.After(300 * time.Millisecond):
	}
}

// So does one whose user signs out meanwhile. On a session that has ended, each
// step would sign in to the mail server again.
func TestHTTP_ASearchOfAllFoldersEndsWithItsSession(t *testing.T) {
	s, steps := newSteppedSearchServer(t, 3, nil)
	search := s.ask("GET", "/mailboxes/%2A?query=engines", nil)
	<-steps.started
	s.expect(s.do("DELETE", "/session", nil), http.StatusOK)
	for range 3 {
		steps.goOn <- struct{}{}
	}
	s.expect(<-search, http.StatusServiceUnavailable)
	select {
	case step := <-steps.started:
		t.Errorf("step %d was begun after the sign-out", step)
	default:
	}
}

// The answer may take longer than write_timeout_sec: cut off there, the
// browser would ask again, and have every folder searched again each time.
func TestHTTP_ASearchOfAllFoldersOutlastsTheWriteTimeout(t *testing.T) {
	s, steps := newSteppedSearchServer(t, 1, nil)
	strict := httptest.NewUnstartedServer(s.server)
	strict.Config.WriteTimeout = 200 * time.Millisecond
	strict.Start()
	t.Cleanup(strict.Close)
	s.url = strict.URL

	search := s.ask("GET", "/mailboxes/%2A?query=engines", nil)
	<-steps.started
	time.Sleep(400 * time.Millisecond)
	steps.goOn <- struct{}{}
	s.expectFound(search, 1)
}
