package alpsbase

import (
	"context"
	"fmt"
	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-smtp"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"testing"
)

type oversizedDraftProvider struct{ provider.MailProvider }

func (p oversizedDraftProvider) AppendMessage(string, provider.OutgoingMessageWriter, provider.MailboxType) (*provider.Mailbox, provider.MessageID, uint32, error) {
	return nil, nil, 0, &imap.Error{Type: imap.StatusResponseTypeNo, Code: imap.ResponseCodeTooBig, Text: "private-host refuses APPEND, limit 26214400"}
}
func TestHTTP_DraftTooBigHasStablePrivate413(t *testing.T) {
	s := newTestServerWrapping(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider { return oversizedDraftProvider{p} })
	s.login()
	r := s.do(http.MethodPost, "/messages", url.Values{"to": {"b@example.test"}, "subject": {"large"}, "text": {"body"}, "save_as_draft": {"1"}})
	s.expect(r, http.StatusRequestEntityTooLarge)
	if !strings.Contains(string(r.body), "message_too_large") || strings.Contains(string(r.body), "private-host") {
		t.Fatalf("oversize response: %s", r.body)
	}
}
func TestHTTP_SMTPTooBigHasStable413(t *testing.T) {
	s := newTestServerWithSMTP(t, listenLimitedSubmission(t, 1024))
	s.login()
	r := s.do(http.MethodPost, "/messages", url.Values{"to": {"b@example.test"}, "subject": {"large"}, "text": {strings.Repeat("large ", 1000)}})
	s.expect(r, http.StatusRequestEntityTooLarge)
	if !strings.Contains(string(r.body), "message_too_large") {
		t.Fatalf("oversize response: %s", r.body)
	}
}

type refusesSMTPData struct{}

func (refusesSMTPData) NewSession(*smtp.Conn) (smtp.Session, error) {
	return &sizeRefusalSMTPSession{smtpSession{b: &smtpRecorder{}}}, nil
}

type sizeRefusalSMTPSession struct{ smtpSession }

func (*sizeRefusalSMTPSession) Data(context.Context, io.Reader) error {
	return &smtp.SMTPError{Code: 552, EnhancedCode: smtp.EnhancedCode{5, 3, 4}, Message: "private-host message file too big"}
}

func TestHTTP_SMTP552RefusalHasStablePrivate413(t *testing.T) {
	smtpServer := smtp.NewServer(refusesSMTPData{})
	smtpServer.Domain = "localhost"
	smtpServer.AllowInsecureAuth = true
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go smtpServer.Serve(listener)
	t.Cleanup(func() { smtpServer.Close() })
	server := newTestServerWithSMTP(t, "smtp+insecure://"+listener.Addr().String())
	server.login()
	response := server.do(http.MethodPost, "/messages", url.Values{"to": {"b@example.test"}, "text": {"small message refused by policy"}})
	server.expect(response, http.StatusRequestEntityTooLarge)
	if !strings.Contains(string(response.body), "message_too_large") || strings.Contains(string(response.body), "private-host") {
		t.Fatalf("size refusal leaked details: %s", response.body)
	}
}

func TestHTTP_SentCopyLimitRefusesBeforeSMTPDelivery(t *testing.T) {
	address, recorder := listenRecorder(t)
	server := newTestServerWrapping(t, address, alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider { return limitedMailStore{p, 1024} })
	server.login()
	response := server.do(http.MethodPost, "/messages", url.Values{"to": {"b@example.test"}, "text": {strings.Repeat("oversize body ", 1000)}})
	server.expect(response, http.StatusRequestEntityTooLarge)
	recorder.mu.Lock()
	defer recorder.mu.Unlock()
	if recorder.data != "" {
		t.Fatal("delivered a message that could not fit its Sent copy")
	}
}

// The Bcc counts towards the copies the mail store keeps, and not towards the
// message submitted, which does not carry it.
func TestHTTP_BccDoesNotCountTowardsTheSubmittedSize(t *testing.T) {
	server := newTestServerWithSMTP(t, listenLimitedSubmission(t, 4096))
	server.login()
	server.expect(server.do(http.MethodGet, "/session", nil), http.StatusOK)
	var bcc []string
	for i := 0; i < 180; i++ {
		bcc = append(bcc, fmt.Sprintf("recipient-%03d-with-long-name@remote.test", i))
	}
	form := url.Values{"to": {"b@example.test"}, "subject": {"small delivered body"}, "text": {"body"}, "bcc": {strings.Join(bcc, ",")}}
	server.expect(server.do(http.MethodPost, "/messages", form), http.StatusOK)
	form.Set("save_as_draft", "1")
	server.expect(server.do(http.MethodPost, "/messages", form), http.StatusRequestEntityTooLarge)
}

func TestHTTP_ASentCopyTooLargeWithItsBccIsRefusedBeforeSMTPDelivery(t *testing.T) {
	address, recorder := listenRecorder(t)
	server := newTestServerWrapping(t, address, alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider { return limitedMailStore{p, 4096} })
	server.login()
	form := url.Values{"to": {"b@example.test"}, "text": {"body"}}
	server.expect(server.do(http.MethodPost, "/messages", form), http.StatusOK)
	recorder.mu.Lock()
	recorder.data = ""
	recorder.mu.Unlock()
	var bcc []string
	for i := 0; i < 180; i++ {
		bcc = append(bcc, fmt.Sprintf("recipient-%03d-with-long-name@remote.test", i))
	}
	form.Set("bcc", strings.Join(bcc, ","))
	server.expect(server.do(http.MethodPost, "/messages", form), http.StatusRequestEntityTooLarge)
	recorder.mu.Lock()
	defer recorder.mu.Unlock()
	if recorder.data != "" {
		t.Fatal("delivered a message whose Sent copy could not fit with its Bcc")
	}
}

func TestHTTP_NonBccAppendLimitRefusesBeforeSMTPWithHigherSubmissionLimit(t *testing.T) {
	address := listenLimitedSubmission(t, 16384)
	server := newTestServerWrapping(t, address, alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider { return limitedMailStore{p, 1024} })
	server.login()
	server.expect(server.do(http.MethodGet, "/session", nil), http.StatusOK)
	form := url.Values{"to": {"b@example.test"}, "text": {strings.Repeat("body ", 500)}}
	server.expect(server.do(http.MethodPost, "/messages", form), http.StatusRequestEntityTooLarge)
}

func TestMessageSizeRefusalDoesNotMislabelMailboxFull(t *testing.T) {
	if messageSizeRefused(&smtp.SMTPError{Code: 552, EnhancedCode: smtp.EnhancedCode{5, 2, 2}, Message: "Mailbox full"}) {
		t.Fatal("mailbox quota is not a message-size refusal")
	}
}

func TestHTTP_ZeroAppendLimitCannotDeliverWithoutSentCopy(t *testing.T) {
	address, recorder := listenRecorder(t)
	server := newTestServerWrapping(t, address, alps.NewLogger(), func(p provider.MailProvider) provider.MailProvider { return limitedMailStore{p, 0} })
	server.login()
	response := server.do(http.MethodPost, "/messages", url.Values{"to": {"b@example.test"}, "text": {"small"}})
	server.expect(response, http.StatusRequestEntityTooLarge)
	recorder.mu.Lock()
	defer recorder.mu.Unlock()
	if recorder.data != "" {
		t.Fatal("delivered when APPENDLIMIT=0 forbids its Sent copy")
	}
}
