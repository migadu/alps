package alpsbase

import (
	"github.com/migadu/alps"
)

func init() {
	p := alps.GoPlugin{Name: "base"}

	registerRoutes(&p)

	p.AddJob("cleanup_bimi_avatars", cleanupBIMIAvatars)

	alps.RegisterPluginLoader(func(s *alps.Server) ([]alps.Plugin, error) {
		// Make an existing cache private while chmod is still allowed.
		// A missing cache waits for the first lookup.
		if root, err := openBIMICache(bimiUpgrade); err == nil {
			root.Close()
		}
		return p.Loader()(s)
	})
}
