package alpsbase

import (
	"bytes"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/migadu/alps"
)

// A message whose form does not arrive whole is refused for that. The images
// of an encrypted message travel in the form, so one can be too large, or too
// slow to arrive in time.
func TestAMessageThatDoesNotArriveWholeIsRefusedAsThat(t *testing.T) {
	for _, tc := range []struct {
		name   string
		status int
		code   string
	}{
		{"too large", http.StatusRequestEntityTooLarge, "message_too_large"},
		{"timed out", http.StatusRequestTimeout, "upload_timed_out"},
		{"cut short", http.StatusBadRequest, "invalid_request"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			smtpServer, rec := listenRecorder(t)
			s := newTestServerWithSMTP(t, smtpServer)
			session, err := s.server.Sessions.Put(testUser, testPassword)
			if err != nil {
				t.Fatal(err)
			}
			defer session.Close()

			size := 128 << 10
			if tc.name == "too large" {
				size = maxComposeBodyBytes
			}
			var form bytes.Buffer
			w := multipart.NewWriter(&form)
			for _, field := range [][2]string{{"to", "charles@remote.test"}, {"subject", "Engines"}, {"text", strings.Repeat("x", size)}} {
				if err := w.WriteField(field[0], field[1]); err != nil {
					t.Fatal(err)
				}
			}
			if err := w.Close(); err != nil {
				t.Fatal(err)
			}
			var body io.Reader = &form
			switch tc.name {
			case "timed out":
				body = io.MultiReader(io.LimitReader(&form, 64<<10), timedOutUpload{})
			case "cut short":
				body = io.LimitReader(&form, 64<<10)
			}

			request := httptest.NewRequest(http.MethodPost, "/messages", body)
			request.Header.Set("Content-Type", w.FormDataContentType())
			request.Header.Set("X-Alps-Account", testUser)
			response := httptest.NewRecorder()
			ctx := alps.NewContext(response, request, s.server)
			ctx.Session = session
			if err := handleComposeNew(ctx); err != nil {
				t.Fatal(err)
			}
			if response.Code != tc.status || !strings.Contains(response.Body.String(), `"code":"`+tc.code+`"`) {
				t.Errorf("status %d, want %d: %s", response.Code, tc.status, response.Body)
			}
			rec.mu.Lock()
			defer rec.mu.Unlock()
			if rec.data != "" {
				t.Errorf("a message was sent: %.200s", rec.data)
			}
		})
	}
}
