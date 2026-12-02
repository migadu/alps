package alps

import (
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"syscall"
	"testing"
	"time"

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

func TestFlushedResponseKeepsItsBody(t *testing.T) {
	for _, mode := range []string{"returned error", "panic"} {
		t.Run(mode, func(t *testing.T) {
			router := NewRouter(&Server{logger: &NilLogger{}})
			router.GET("/stream", func(ctx *Context) error {
				ctx.Response.Header().Set("Content-Type", "text/event-stream")
				if err := http.NewResponseController(ctx.Response).Flush(); err != nil {
					return err
				}
				if mode == "panic" {
					panic("stream failed")
				}
				return errors.New("stream failed")
			})

			w := httptest.NewRecorder()
			router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/stream", nil))
			assert.True(t, w.Flushed)
			assert.Equal(t, http.StatusOK, w.Code)
			assert.Empty(t, w.Body.String())
		})
	}
}

// Hides the recorder's Flush method, as an unsupported writer would.
type writerWithoutFlush struct{ http.ResponseWriter }

func TestUnsupportedFlushLeavesTheResponseOpen(t *testing.T) {
	router := NewRouter(&Server{logger: &NilLogger{}})
	router.GET("/stream", func(ctx *Context) error {
		return http.NewResponseController(ctx.Response).Flush()
	})
	w := httptest.NewRecorder()
	router.ServeHTTP(writerWithoutFlush{w}, httptest.NewRequest(http.MethodGet, "/stream", nil))
	assert.False(t, w.Flushed)
	assert.Equal(t, http.StatusInternalServerError, w.Code)
}

func TestSwitchingProtocolsKeepsTheResponse(t *testing.T) {
	router := NewRouter(&Server{logger: &NilLogger{}})
	router.GET("/upgrade", func(ctx *Context) error {
		ctx.Response.WriteHeader(http.StatusSwitchingProtocols)
		return errors.New("upgrade failed after response")
	})
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/upgrade", nil))
	assert.Equal(t, http.StatusSwitchingProtocols, w.Code)
	assert.Empty(t, w.Body.String())
}

func TestServerWriteErrorStillLogsAtError(t *testing.T) {
	var logs logBuffer
	router := NewRouter(&Server{logger: newBufferLogger(&logs)})
	var writeErr error
	router.GET("/no-body", func(ctx *Context) error {
		ctx.Response.WriteHeader(http.StatusNoContent)
		_, writeErr = ctx.Response.Write([]byte("unexpected body"))
		return writeErr
	})
	finished := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		defer close(finished)
		router.ServeHTTP(w, req)
	}))
	defer server.Close()

	client := server.Client()
	client.Timeout = 5 * time.Second
	resp, err := client.Get(server.URL + "/no-body")
	require.NoError(t, err)
	defer resp.Body.Close()
	<-finished
	require.ErrorIs(t, writeErr, http.ErrBodyNotAllowed)
	require.Equal(t, http.StatusNoContent, resp.StatusCode)
	entries := logs.lines(t, "Request error after the response began: "+http.ErrBodyNotAllowed.Error())
	require.Len(t, entries, 1)
	assert.Equal(t, "ERROR", entries[0]["level"])
}

func TestInvalidStatusPanicReturnsInternalServerError(t *testing.T) {
	router := NewRouter(&Server{logger: &NilLogger{}})
	router.GET("/status", func(ctx *Context) error {
		ctx.Response.WriteHeader(1000)
		return nil
	})
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/status", nil))
	assert.Equal(t, http.StatusInternalServerError, w.Code)
}

func TestRequestBodyLimitClosesTheConnection(t *testing.T) {
	for _, accessLog := range []bool{false, true} {
		t.Run(fmt.Sprintf("access log %t", accessLog), func(t *testing.T) {
			router := NewRouter(&Server{Options: &Options{AccessLog: accessLog}, logger: &NilLogger{}})
			router.POST("/limit", func(ctx *Context) error {
				var value string
				if err := ctx.BindJSONLimit(&value, 4); err != nil {
					return ctx.RespondBindError(err)
				}
				return nil
			})
			server := httptest.NewServer(router)
			defer server.Close()

			client := server.Client()
			client.Timeout = 5 * time.Second
			ordinary, err := client.Post(server.URL+"/limit", "application/json", strings.NewReader(`"ab"`))
			require.NoError(t, err)
			func() {
				defer ordinary.Body.Close()
				_, err := io.Copy(io.Discard, ordinary.Body)
				require.NoError(t, err)
				assert.Equal(t, http.StatusOK, ordinary.StatusCode)
				assert.False(t, ordinary.Close)
			}()

			resp, err := client.Post(server.URL+"/limit", "application/json", strings.NewReader(`"abc"`))
			require.NoError(t, err)
			defer resp.Body.Close()
			body, err := io.ReadAll(resp.Body)
			require.NoError(t, err)
			assert.Equal(t, http.StatusRequestEntityTooLarge, resp.StatusCode)
			assert.JSONEq(t, `{"error":"payload_too_large"}`, string(body))
			assert.True(t, resp.Close)
		})
	}
}
