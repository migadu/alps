package alps

import (
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"
	"sync"
)

// Logger is a simple logging interface.
type Logger interface {
	Print(i ...interface{})
	Printf(format string, args ...interface{})
	Debug(i ...interface{})
	Debugf(format string, args ...interface{})
	Info(i ...interface{})
	Infof(format string, args ...interface{})
	Error(i ...interface{})
	Errorf(format string, args ...interface{})
	Warn(i ...interface{})
	Warnf(format string, args ...interface{})
	Fatal(i ...interface{})
	Fatalf(format string, args ...interface{})
	SetLevel(level slog.Level)
	// Reopen closes and reopens the log file after a rotation tool such as
	// newsyslog has moved it aside. The boolean reports whether a file was
	// reopened; non-file destinations return false without an error.
	Reopen() (bool, error)
	// Slog is the structured logger underneath, for lines whose parts are
	// fields to search by (who signed in, from where) rather than a sentence.
	Slog() *slog.Logger
}

type logger struct {
	slog   *slog.Logger
	level  *slog.LevelVar
	closer io.Closer // for file handles
	file   *logFile  // set when Output is a file path, for Reopen
}

// LoggerOptions configures logger creation.
type LoggerOptions struct {
	Output string // "stderr", "stdout", "syslog", or file path
	Format string // "json" or "console"
	Level  string // "debug", "info", "warn", "error"
}

// NewLogger creates a new logger using slog.
func NewLogger() Logger {
	return NewLoggerWithOptions(LoggerOptions{
		Output: "stdout",
		Format: "json",
		Level:  "info",
	})
}

// NewDevelopmentLogger creates a logger for development.
func NewDevelopmentLogger() Logger {
	return NewLoggerWithOptions(LoggerOptions{
		Output: "stdout",
		Format: "console",
		Level:  "debug",
	})
}

var syslogWriterFactory = newSyslogWriter

// NewLoggerWithOptions creates a logger with custom options.
func NewLoggerWithOptions(opts LoggerOptions) Logger {
	level := &slog.LevelVar{}
	level.Set(parseLevel(opts.Level))

	var writer io.Writer
	var closer io.Closer
	var file *logFile

	// Determine output destination
	switch opts.Output {
	case "", "stdout":
		writer = os.Stdout
	case "stderr":
		writer = os.Stderr
	case "syslog":
		// Use syslog for output
		syslogWriter, err := syslogWriterFactory()
		if err != nil {
			// Fallback to stderr if syslog fails
			fmt.Fprintf(os.Stderr, "Failed to connect to syslog: %v, falling back to stderr\n", err)
			writer = os.Stderr
		} else {
			writer = syslogWriter
			closer = syslogWriter
		}
	default:
		// Assume it's a file path
		lf, err := openLogFile(opts.Output)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Failed to open log file %s: %v, falling back to stderr\n", opts.Output, err)
			writer = os.Stderr
		} else {
			writer = lf
			closer = lf
			file = lf
		}
	}

	var syslogState *syslogHandlerState
	if sink, ok := writer.(syslogSeverityWriter); opts.Output == "syslog" && ok {
		syslogState = &syslogHandlerState{sink: sink}
		writer = syslogState
	}

	// Determine handler format
	var handler slog.Handler
	if opts.Format == "json" {
		handler = slog.NewJSONHandler(writer, &slog.HandlerOptions{
			Level: level,
		})
	} else {
		handler = slog.NewTextHandler(writer, &slog.HandlerOptions{
			Level: level,
		})
	}

	if syslogState != nil {
		handler = &syslogHandler{Handler: handler, state: syslogState}
	}

	return &logger{
		slog:   slog.New(handler),
		level:  level,
		closer: closer,
		file:   file,
	}
}

// logFile is a log output that can be reopened under a running handler.
// newsyslog renames the file and then signals the process; writing on
// through the old descriptor would fill the rotated file, which is then
// compressed and lost.
type logFile struct {
	mu   sync.Mutex
	path string
	f    *os.File
}

func openLogFile(path string) (*logFile, error) {
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
	if err != nil {
		return nil, err
	}
	return &logFile{path: path, f: f}, nil
}

func (lf *logFile) Write(p []byte) (int, error) {
	lf.mu.Lock()
	defer lf.mu.Unlock()
	return lf.f.Write(p)
}

func (lf *logFile) Close() error {
	lf.mu.Lock()
	defer lf.mu.Unlock()
	return lf.f.Close()
}

// reopen swaps in a fresh descriptor for the path. On failure the old
// descriptor stays, so logging never stops over a rotation gone wrong.
func (lf *logFile) reopen() error {
	f, err := os.OpenFile(lf.path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
	if err != nil {
		return fmt.Errorf("reopen log file %s: %w", lf.path, err)
	}
	lf.mu.Lock()
	old := lf.f
	lf.f = f
	lf.mu.Unlock()
	return old.Close()
}

// parseLevel converts string level to slog.Level
func parseLevel(level string) slog.Level {
	switch strings.ToLower(level) {
	case "debug":
		return slog.LevelDebug
	case "info":
		return slog.LevelInfo
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

func (l *logger) SetLevel(level slog.Level) {
	l.level.Set(level)
}

// LogFilePath returns the path an ALPS logger reopens on SIGHUP. It is empty
// for other destinations, including a fallback to stderr.
func LogFilePath(l Logger) string {
	if log, ok := l.(*logger); ok && log.file != nil {
		return log.file.path
	}
	return ""
}

func (l *logger) Reopen() (bool, error) {
	if l.file == nil {
		return false, nil
	}
	if err := l.file.reopen(); err != nil {
		return false, err
	}
	return true, nil
}

func (l *logger) Slog() *slog.Logger {
	return l.slog
}

func (l *logger) Print(i ...interface{}) {
	l.slog.Info(fmt.Sprint(i...))
}

func (l *logger) Printf(format string, args ...interface{}) {
	l.slog.Info(fmt.Sprintf(format, args...))
}

func (l *logger) Debug(i ...interface{}) {
	l.slog.Debug(fmt.Sprint(i...))
}

func (l *logger) Debugf(format string, args ...interface{}) {
	l.slog.Debug(fmt.Sprintf(format, args...))
}

func (l *logger) Info(i ...interface{}) {
	l.slog.Info(fmt.Sprint(i...))
}

func (l *logger) Infof(format string, args ...interface{}) {
	l.slog.Info(fmt.Sprintf(format, args...))
}

func (l *logger) Error(i ...interface{}) {
	l.slog.Error(fmt.Sprint(i...))
}

func (l *logger) Errorf(format string, args ...interface{}) {
	l.slog.Error(fmt.Sprintf(format, args...))
}

func (l *logger) Warn(i ...interface{}) {
	l.slog.Warn(fmt.Sprint(i...))
}

func (l *logger) Warnf(format string, args ...interface{}) {
	l.slog.Warn(fmt.Sprintf(format, args...))
}

func (l *logger) Fatal(i ...interface{}) {
	l.slog.Error(fmt.Sprint(i...))
	os.Exit(1)
}

func (l *logger) Fatalf(format string, args ...interface{}) {
	l.slog.Error(fmt.Sprintf(format, args...))
	os.Exit(1)
}

// HTTPError represents an HTTP error with a status code.
type HTTPError struct {
	Code    int
	Message interface{}
}

func (e *HTTPError) Error() string {
	return fmt.Sprintf("code=%d, message=%v", e.Code, e.Message)
}

// NewHTTPError creates a new HTTPError.
func NewHTTPError(code int, message ...interface{}) *HTTPError {
	e := &HTTPError{Code: code}
	if len(message) > 0 {
		e.Message = message[0]
	}
	return e
}

// discardLogger swallows everything. It stands in for a Server that was built
// without one, so a plugin logging on a fallback path cannot panic.
type discardLogger struct{}

func (discardLogger) Print(i ...interface{})                    {}
func (discardLogger) Printf(format string, args ...interface{}) {}
func (discardLogger) Debug(i ...interface{})                    {}
func (discardLogger) Debugf(format string, args ...interface{}) {}
func (discardLogger) Info(i ...interface{})                     {}
func (discardLogger) Infof(format string, args ...interface{})  {}
func (discardLogger) Warn(i ...interface{})                     {}
func (discardLogger) Warnf(format string, args ...interface{})  {}
func (discardLogger) Error(i ...interface{})                    {}
func (discardLogger) Errorf(format string, args ...interface{}) {}
func (discardLogger) Fatal(i ...interface{})                    {}
func (discardLogger) Fatalf(format string, args ...interface{}) {}
func (discardLogger) SetLevel(level slog.Level)                 {}
func (discardLogger) Reopen() (bool, error)                     { return false, nil }
func (discardLogger) Slog() *slog.Logger                        { return slog.New(slog.DiscardHandler) }
