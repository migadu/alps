package alpsbase

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/migadu/alps"
)

func (s *testServer) expectPasswordMinimum(want int) {
	s.t.Helper()
	r := s.do(http.MethodGet, "/password/policy", nil)
	s.expect(r, http.StatusOK)
	var body map[string]int
	r.json(s.t, &body)
	if got, present := body["min_length"]; !present || got != want || len(body) != 1 {
		s.t.Fatalf("policy response %s, want only min_length=%d", r.body, want)
	}
}

func (s *testServer) expectPasswordTooShort(r response, want int) {
	s.t.Helper()
	s.expectCode(r, http.StatusBadRequest, "password_too_short")
	var body struct {
		MinLength int `json:"min_length"`
	}
	r.json(s.t, &body)
	if body.MinLength != want {
		s.t.Fatalf("minimum in response %s, want %d", r.body, want)
	}
}

func TestHTTP_PasswordPolicyEnforcesUnicodeMinimum(t *testing.T) {
	var calls atomic.Int32
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		w.WriteHeader(http.StatusUnprocessableEntity)
	}))
	t.Cleanup(backend.Close)
	s, config := newLimitedServer(t, func(o *alps.Options) {
		o.Plugins = map[string]alps.PluginConfig{"password": {Enabled: true, Options: map[string]any{
			"endpoint": backend.URL, "token": "admin secret", "min_length": int64(3),
		}}}
	})
	s.expect(s.do(http.MethodGet, "/password/policy", nil), http.StatusUnauthorized)
	s.login()
	s.expectPasswordMinimum(3)

	// Two Unicode code points, in seven UTF-8 bytes and three UTF-16 code units.
	short := "🦜界"
	s.expectPasswordTooShort(s.changePassword(short), 3)
	s.expectPasswordTooShort(s.do(http.MethodPost, "/password/change", url.Values{
		"old_password": {testPassword}, "password": {short},
	}), 3)
	if got := calls.Load(); got != 0 {
		t.Fatalf("short passwords made %d backend calls", got)
	}

	s.expectCode(s.changePassword(short+"x"), http.StatusBadRequest, "password_change_rejected")
	if got := calls.Load(); got != 1 {
		t.Fatalf("password at the minimum made %d backend calls, want 1", got)
	}

	for range config.UsernameFailsPerQuarter {
		r := s.do(http.MethodPost, "/password/change", map[string]string{"old_password": "wrong", "password": short})
		s.expectCode(r, http.StatusForbidden, "current_password_incorrect")
	}
	s.expectCode(s.changePassword(short), http.StatusTooManyRequests, "rate_limited")
	if got := calls.Load(); got != 1 {
		t.Fatalf("password attempts made %d backend calls, want 1", got)
	}
}

func TestHTTP_PasswordPolicyUsesTheRoutedBlock(t *testing.T) {
	for _, tc := range []struct {
		name string
		opts map[string]any
		min  int
	}{
		{name: "omitted minimum", opts: map[string]any{}},
		{name: "routed minimum", opts: map[string]any{"min_length": int64(3)}, min: 3},
		{name: "invalid minimum", opts: map[string]any{"min_length": "3"}, min: -1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var calls atomic.Int32
			backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				calls.Add(1)
				w.WriteHeader(http.StatusUnprocessableEntity)
			}))
			t.Cleanup(backend.Close)
			s, _ := newLimitedServer(t, func(o *alps.Options) {
				o.Plugins = map[string]alps.PluginConfig{"password": {Enabled: true, Options: map[string]any{
					"endpoint": "http://127.0.0.1:1/unused", "min_length": int64(12),
				}}}
				tc.opts["endpoint"] = backend.URL
				o.Provider = routedPassword{o.Provider, tc.opts}
			})
			s.login()
			if tc.min < 0 {
				s.expectCode(s.do(http.MethodGet, "/password/policy", nil), http.StatusInternalServerError, "password_service_unavailable")
				s.expectCode(s.changePassword("short"), http.StatusInternalServerError, "password_service_unavailable")
				if got := calls.Load(); got != 0 {
					t.Fatalf("invalid options made %d backend calls", got)
				}
				return
			}

			s.expectPasswordMinimum(tc.min)
			if tc.min > 0 {
				s.expectPasswordTooShort(s.changePassword("xy"), tc.min)
			}
			s.expectCode(s.changePassword("xyz"), http.StatusBadRequest, "password_change_rejected")
			if got := calls.Load(); got != 1 {
				t.Fatalf("password attempts made %d backend calls, want 1", got)
			}
		})
	}
}

func TestHTTP_PasswordPolicyEnforcesMinimumBeforeTheCommand(t *testing.T) {
	program := passwordScript(t, setPassword)
	s := newCommandServer(t, func(passwd string) (map[string]any, map[string]any) {
		block := commandOptions(program, passwd, "{email}")
		block["min_length"] = int64(3)
		return block, nil
	})
	s.login()
	s.expectPasswordMinimum(3)
	s.expectPasswordTooShort(s.changePassword("🦜界"), 3)
	if !s.signsIn(testPassword) {
		t.Fatal("the command changed the password after a policy refusal")
	}
	s.expectCode(s.changePassword("🦜界x"), http.StatusOK, "password_changed")
	if !s.signsIn("🦜界x") {
		t.Fatal("the password at the minimum was not changed")
	}
}

func TestHTTP_PasswordCommandPolicyExitCodes(t *testing.T) {
	program := passwordScript(t, "printf '%s\\n' 'operator diagnostic' >&2\nexit \"$1\"\n")
	for _, tc := range []struct {
		name  string
		exit  int
		optIn bool
		code  string
	}{
		{"minimum", 10, true, "password_too_short"},
		{"strength", 11, true, "password_too_weak"},
		{"unknown exit", 12, true, "password_change_rejected"},
		{"legacy exit", 10, false, "password_change_rejected"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := newCommandServer(t, func(string) (map[string]any, map[string]any) {
				block := commandOptions(program, strconv.Itoa(tc.exit))
				block["min_length"] = int64(1)
				if tc.optIn {
					block["command_policy_exit_codes"] = true
				}
				return block, nil
			})
			s.login()
			r := s.changePassword("new horse")
			s.expectCode(r, http.StatusBadRequest, tc.code)
			var body map[string]any
			r.json(t, &body)
			if _, ok := body["min_length"]; ok || strings.Contains(string(r.body), "operator diagnostic") {
				t.Fatalf("command supplied details in response: %s", r.body)
			}
			if !s.signsIn(testPassword) {
				t.Fatal("a command refusal changed the password")
			}
		})
	}
}
