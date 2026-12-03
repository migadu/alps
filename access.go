package alps

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/migadu/alps/internal/connerr"
)

// accessRecord collects who made a request, for the line logged once it has
// been answered. The line is opened before routing and the session is read
// deeper in, by the auth middleware or by a sign-in, so it is noted on the way
// down and read on the way out. Nil when the access log is off.
type accessRecord struct {
	user    string
	session string
}

type accessRecordKey struct{}

func accessRecordFrom(r *http.Request) *accessRecord {
	a, _ := r.Context().Value(accessRecordKey{}).(*accessRecord)
	return a
}

// noteSession names the session the request was made in. The first one noted
// stands: a switch to a linked account was asked for by the account it left.
func (a *accessRecord) noteSession(s *Session) {
	if a == nil || s == nil || a.session != "" {
		return
	}
	a.user = s.username
	a.session = s.id
}

// accessWriter remembers the status and size of an answer for the access line.
type accessWriter struct {
	http.ResponseWriter
	status int
	bytes  int64
}

func (w *accessWriter) WriteHeader(code int) {
	w.ResponseWriter.WriteHeader(code)
	if w.status == 0 && finalResponseStatus(code) {
		w.status = code
	}
}

func (w *accessWriter) Write(b []byte) (int, error) {
	if w.status == 0 {
		w.status = http.StatusOK
	}
	n, err := w.ResponseWriter.Write(b)
	w.bytes += int64(n)
	return n, err
}

// Unwrap lets http.ResponseController reach the connection's own writer, to
// flush or to set a deadline.
func (w *accessWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

// committedWriter tracks when a final response starts and whether a write
// to the client reported that its connection had closed.
type committedWriter struct {
	http.ResponseWriter
	committed    bool
	disconnected bool
}

// 101 switches protocols and ends the HTTP response. Other 1xx codes leave
// room for the final status.
func finalResponseStatus(code int) bool {
	return code == http.StatusSwitchingProtocols || code >= 200
}

func (w *committedWriter) WriteHeader(code int) {
	// The underlying writer may reject an invalid status before committing.
	w.ResponseWriter.WriteHeader(code)
	if finalResponseStatus(code) {
		w.committed = true
	}
}

func (w *committedWriter) Write(b []byte) (int, error) {
	n, err := w.ResponseWriter.Write(b)
	w.committed = true
	if err != nil && connerr.IsDropped(err) {
		w.disconnected = true
	}
	return n, err
}

func (w *committedWriter) FlushError() error {
	err := http.NewResponseController(w.ResponseWriter).Flush()
	// A supported flush sends the headers first, even if the write fails.
	if !errors.Is(err, http.ErrNotSupported) {
		w.committed = true
		if err != nil && connerr.IsDropped(err) {
			w.disconnected = true
		}
	}
	return err
}

// Unwrap lets http.ResponseController reach the connection's own writer.
func (w *committedWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

func (s *Server) accessLogEnabled() bool {
	return s != nil && s.Options != nil && s.Options.AccessLog
}

// serveLogged serves req and logs one line for it: what was asked, by whom,
// from where, how it was answered and how long that took. The query string is
// left out: it carries search terms and the addresses of remote images.
func (s *Server) serveLogged(h http.Handler, w http.ResponseWriter, req *http.Request) {
	start := time.Now()
	record := &accessRecord{}
	aw := &accessWriter{ResponseWriter: w}
	// Deferred, so that an answer a panic cut off is logged too, with what
	// was sent of it.
	defer func() {
		status := aw.status
		if status == 0 {
			status = http.StatusOK
		}
		args := []any{
			"method", req.Method,
			"path", req.URL.Path,
			"status", status,
			"bytes", aw.bytes,
			"duration_ms", float64(time.Since(start).Microseconds()) / 1000,
			"ip", getClientIP(req, s.Options.TrustedProxies),
		}
		if record.user != "" {
			args = append(args, "user", record.user, "session", record.session)
		}
		s.Logger().Slog().Info("request", args...)
	}()
	h.ServeHTTP(aw, req.WithContext(context.WithValue(req.Context(), accessRecordKey{}, record)))
}
