package alpsbase

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

func TestAccountSettingsPresence(t *testing.T) {
	var calls atomic.Int32
	endpoint := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		fmt.Fprint(w, `{"theme":"nord"}`)
	}))
	defer endpoint.Close()
	ctx := &alps.Context{}
	ctx.Server = &alps.Server{Options: &alps.Options{Domain: alps.DomainOptions{DefaultsEndpoint: endpoint.URL}}}
	ctx.Request = httptest.NewRequest("GET", "/settings", nil)
	ctx.Session = &alps.Session{}
	for _, result := range []error{nil, fmt.Errorf("store unavailable"), provider.ErrNoStoreEntry} {
		_, inherited, err := accountSettings(ctx, noSettings{}, func(string, interface{}) error { return result })
		if inherited != (result == provider.ErrNoStoreEntry) || (err != nil && err != result) {
			t.Fatalf("read %v: inherited %v, error %v", result, inherited, err)
		}
	}
	if calls.Load() != 0 {
		t.Fatal("unexpected lookup for a session without a domain")
	}
}
