package alpsbase

import (
	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-smtp"
	"net"
	"net/http"
	"net/url"
	"strings"
	"testing"
)

type limitedMailStore struct {
	provider.MailProvider
	size int64
}

func (p limitedMailStore) MessageSizeLimit() (int64, bool) { return p.size, p.size >= 0 }

func listenLimitedSubmission(t *testing.T, size int64) string {
	t.Helper()
	srv := smtp.NewServer(&smtpRecorder{})
	srv.Domain = "localhost"
	srv.AllowInsecureAuth = true
	srv.MaxMessageBytes = size
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go srv.Serve(listener)
	t.Cleanup(func() { srv.Close() })
	return "smtp+insecure://" + listener.Addr().String()
}

func TestHTTP_AttachmentBudgetObservesAdvertisedMessageLimits(t *testing.T) {
	for _, tc := range []struct {
		name         string
		append, smtp int64
		configured   int
		largest      float64
	}{
		{"no upstream limits", -1, 0, 32, 32},
		{"zero APPENDLIMIT", 0, 10_000_000, 32, 0},
		{"IMAP25MiB", 25 << 20, 0, 32, 19},
		{"SMTP10MB", -1, 10_000_000, 32, 8},
		{"smaller SMTP wins", 25 << 20, 10_000_000, 32, 8},
		{"configured limit wins", 25 << 20, 10_000_000, 4, 4},
	} {
		t.Run(tc.name, func(t *testing.T) {
			server := newTestServerWithOptionsWrapping(t, listenLimitedSubmission(t, tc.smtp), alps.NewLogger(), func(o *alps.Options) { o.MaxAttachmentMiB = tc.configured }, func(p provider.MailProvider) provider.MailProvider { return limitedMailStore{p, tc.append} })
			server.login()
			for _, path := range []string{"/session", "/settings"} {
				response := server.do(http.MethodGet, path, nil)
				server.expect(response, http.StatusOK)
				var data struct{ MaxAttachmentMiB float64 }
				response.json(t, &data)
				if data.MaxAttachmentMiB < 0 || data.MaxAttachmentMiB > tc.largest || tc.largest > 0 && data.MaxAttachmentMiB == 0 {
					t.Errorf("%s advertises %.3fMiB, want positive and <=%.1fMiB", path, data.MaxAttachmentMiB, tc.largest)
				}
			}
		})
	}
}

// Each carried part counts once against the same budget as new uploads.
func TestHTTP_ComposeDeduplicatesAndBoundsCarriedAttachments(t *testing.T) {
	s := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) {
		o.MaxAttachmentMiB = 1
	})
	s.login()

	file := "--b\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=blob.bin\r\n\r\n" + strings.Repeat("A", 400<<10) + "\r\n"
	draft := "From: " + testUser + "\r\nSubject: Draft\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n" +
		"--b\r\nContent-Type: text/plain\r\n\r\nhi\r\n" + strings.Repeat(file, 3) + "--b--\r\n"
	_, uid, _, err := s.store.AppendMessage("INBOX", rawMessage(draft), 0)
	if err != nil {
		t.Fatal(err)
	}
	form := url.Values{
		"save_as_draft":    {"1"},
		"to":               {"bob@example.com"},
		"subject":          {"Draft"},
		"text":             {"body"},
		"source_mailbox":   {"INBOX"},
		"source_uid":       {uid.String()},
		"prev_attachments": {"2,2,02,2,2,2,2,2,2,2"},
	}
	r := s.do("POST", "/messages", form)
	s.expect(r, http.StatusOK)
	var saved struct {
		Attachments []map[string]any `json:"attachments"`
	}
	r.json(t, &saved)
	if len(saved.Attachments) != 1 {
		t.Errorf("saved %d attachments, want one", len(saved.Attachments))
	}

	form.Set("prev_attachments", "2,3,4")
	s.expect(s.do("POST", "/messages", form), http.StatusRequestEntityTooLarge)
}

func TestHTTP_MaildirHeaderBudgetAppliesToReaderAndDownload(t *testing.T) {
	s := newTestServer(t)
	s.login()
	raw := "Content-Type: multipart/mixed; boundary=b\r\n\r\n" +
		"--b\r\nContent-Type: message/rfc822\r\n\r\n" +
		"X: " + strings.Repeat("x", provider.MaxPartHeaderBytes-6) + "\r\n\r\nbody\r\n--b--\r\n"
	_, uid, _, err := s.store.AppendMessage("INBOX", rawMessage(raw), 0)
	if err != nil {
		t.Fatal(err)
	}
	path := "/mailboxes/INBOX/messages/" + uid.String()
	for _, suffix := range []string{"", "/raw?part=1.1"} {
		s.expect(s.do(http.MethodGet, path+suffix, nil), http.StatusRequestEntityTooLarge)
	}
}

// The reader's budget includes charset conversion. The original file is
// available for download in full, even with a warm reader cache.
func TestHTTP_OversizedReaderTextIsAnAttachment(t *testing.T) {
	s := newTestServer(t)
	s.login()
	payload := strings.Repeat("\x80", 6<<20) // each byte becomes a three-byte euro sign
	header := "From: " + testUser + "\r\nSubject: Body\r\nMIME-Version: 1.0\r\n"
	text := "Content-Type: text/plain; charset=windows-1252\r\n\r\n" + payload
	for _, tc := range []struct{ message, want, path string }{
		{header + text, "", "1"},
		{header + "Content-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\nintro\r\n--b\r\n" + text + "\r\n--b--\r\n", "intro", "2"},
	} {
		_, uid, _, err := s.store.AppendMessage("INBOX", rawMessage(tc.message), 0)
		if err != nil {
			t.Fatal(err)
		}
		path := "/mailboxes/INBOX/messages/" + uid.String()
		r := s.do("GET", path, nil)
		s.expect(r, http.StatusOK)
		var opened struct {
			Body        *string
			Attachments []struct{ Path []int }
		}
		r.json(t, &opened)
		if opened.Body == nil || *opened.Body != tc.want || len(opened.Attachments) != 1 || formatPartPath(opened.Attachments[0].Path) != tc.path {
			t.Errorf("want only %q in the body and part %s available for download", tc.want, tc.path)
		}
		r = s.do("GET", path+"/raw?part="+tc.path, nil)
		s.expect(r, http.StatusOK)
		if string(r.body) != payload {
			t.Errorf("downloaded %d bytes, want the original file", len(r.body))
		}
	}
}
