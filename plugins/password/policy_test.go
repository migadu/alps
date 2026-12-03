package password

import (
	"strings"
	"testing"
)

func TestPasswordPolicyOptionsRejectInvalidValues(t *testing.T) {
	for _, tc := range []struct {
		name   string
		option string
		value  any
	}{
		{"negative minimum", "min_length", int64(-1)},
		{"minimum above the API range", "min_length", int64(1 << 53)},
		{"fractional minimum", "min_length", 1.5},
		{"floating-point minimum", "min_length", 12.0},
		{"string minimum", "min_length", "12"},
		{"null minimum", "min_length", nil},
		{"string exit flag", "command_policy_exit_codes", "true"},
		{"null exit flag", "command_policy_exit_codes", nil},
		{"exit flag on an HTTP backend", "command_policy_exit_codes", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			opts := map[string]any{"endpoint": "https://admin.example.test/api", tc.option: tc.value}
			if _, err := parseConfig(opts); err == nil || !strings.Contains(err.Error(), tc.option) {
				t.Fatalf("want an error naming %s, got %v", tc.option, err)
			}
		})
	}
}
