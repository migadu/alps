package tlsmanager

import (
	"context"
	"log/slog"

	"github.com/migadu/alps/internal/safego"
	"golang.org/x/crypto/acme/autocert"
)

// recoveringCache is the certificate store autocert is given. autocert renews
// a certificate on a timer goroutine of its own, and reads and writes the
// store from there, with no recover: a panic in the store, or in what it
// calls (S3, the cluster's leadership), would end the process. Here it is an
// error for autocert to handle as any other, logged with where it began.
type recoveringCache struct {
	cache  autocert.Cache
	logger *slog.Logger
}

func (c recoveringCache) Get(ctx context.Context, name string) (data []byte, err error) {
	err = c.call("certificate store Get", func() (err error) {
		data, err = c.cache.Get(ctx, name)
		return err
	})
	return data, err
}

func (c recoveringCache) Put(ctx context.Context, name string, data []byte) error {
	return c.call("certificate store Put", func() error { return c.cache.Put(ctx, name, data) })
}

func (c recoveringCache) Delete(ctx context.Context, name string) error {
	return c.call("certificate store Delete", func() error { return c.cache.Delete(ctx, name) })
}

func (c recoveringCache) call(what string, fn func() error) error {
	err := safego.Call(what, fn)
	if p, ok := err.(*safego.PanicError); ok {
		safego.Log(c.logger)(p)
	}
	return err
}
