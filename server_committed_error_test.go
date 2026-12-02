package alps

import (
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"syscall"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// A route that fails once its answer has begun keeps that answer: the status
// and the bytes already sent are what the client gets, with no error JSON
// written after them.
func TestErrorAfterResponseBeganKeepsTheResponse(t *testing.T) {
	var buf logBuffer
	router := NewRouter(&Server{logger: newBufferLogger(&buf)})
	router.GET("/download", func(ctx *Context) error {
		ctx.Response.Header().Set("Content-Type", "application/octet-stream")
		ctx.Response.Header().Set("Content-Length", "10")
		ctx.Response.WriteHeader(http.StatusOK)
		if _, err := ctx.Response.Write([]byte("hello")); err != nil {
			return err
		}
		return errors.New("source failed mid-body")
	})

	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/download", nil))

	assert.Equal(t, http.StatusOK, w.Code)
	assert.Equal(t, "hello", w.Body.String())
	assert.Equal(t, "application/octet-stream", w.Header().Get("Content-Type"))
	assert.Contains(t, buf.String(), "source failed mid-body", "the failure is still logged")
	assert.NotContains(t, buf.String(), "sending error JSON")
}

// resetWriter is a connection the client has reset: nothing written reaches it.
type resetWriter struct{ *httptest.ResponseRecorder }

func (w resetWriter) Write([]byte) (int, error) {
	return 0, &net.OpError{Op: "write", Net: "tcp", Err: os.NewSyscallError("write", syscall.ECONNRESET)}
}

// A client that hangs up during the answer is not a server error.
func TestClientGoneDuringResponseIsNotLoggedAsError(t *testing.T) {
	var buf logBuffer
	router := NewRouter(&Server{logger: newBufferLogger(&buf)})
	router.GET("/download", func(ctx *Context) error {
		ctx.Response.Header().Set("Content-Length", "10")
		ctx.Response.WriteHeader(http.StatusOK)
		if _, err := ctx.Response.Write([]byte("hello")); err != nil {
			return fmt.Errorf("writing the message: %w", err)
		}
		return nil
	})

	router.ServeHTTP(resetWriter{httptest.NewRecorder()}, httptest.NewRequest(http.MethodGet, "/download", nil))

	for _, line := range strings.Split(strings.TrimSpace(buf.String()), "\n") {
		assert.NotContains(t, line, `"level":"ERROR"`)
	}
}

// Before anything is written, a failure is still answered with error JSON.
func TestErrorBeforeResponseIsAnswered(t *testing.T) {
	router := NewRouter(&Server{logger: &NilLogger{}})
	router.GET("/thing", func(ctx *Context) error {
		return NewHTTPError(http.StatusNotFound, "No such thing")
	})

	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/thing", nil))

	require.Equal(t, http.StatusNotFound, w.Code)
	assert.Contains(t, w.Body.String(), "No such thing")
}
