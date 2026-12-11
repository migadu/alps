package alpsbase

import (
	"net/http"
	"testing"

	"github.com/migadu/alps"
)

// The settings name the release the server was built as, for the foot of the
// Settings section list, and name none when the build did not.
func TestHTTP_SettingsNameTheServerVersion(t *testing.T) {
	for _, version := range []string{"v1.2.1", ""} {
		server := newTestServerWithOptions(t, "smtp://127.0.0.1:1", alps.NewLogger(), func(o *alps.Options) { o.Version = version })
		server.login()
		response := server.do(http.MethodGet, "/settings", nil)
		server.expect(response, http.StatusOK)
		var data struct{ Version *string }
		response.json(t, &data)
		if data.Version == nil || *data.Version != version {
			t.Errorf("the settings name version %v, want %q", data.Version, version)
		}
	}
}
