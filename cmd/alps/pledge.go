package main

import (
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
	"github.com/migadu/alps/provider/multi"
)

// The modes of -pledge.
const (
	pledgeEnforce = "enforce" // a forbidden system call ends the process
	pledgeTest    = "test"    // a forbidden system call fails with ENOSYS
)

func parsePledgeMode(value string) (string, error) {
	switch value {
	case pledgeEnforce, pledgeTest:
		return value, nil
	}
	return "", fmt.Errorf("expected %s or %s", pledgeEnforce, pledgeTest)
}

// checkPledge refuses a configuration that needs what restrictProcess takes
// away. Such a server would start, and fail later: at the next sign-in,
// password change or certificate renewal.
func checkPledge(config *Config, options *alps.Options) error {
	if !pledgeSupported {
		return errors.New("-pledge works only on OpenBSD")
	}
	if unsupported := pledgeUnsupported(config, options); len(unsupported) > 0 {
		return fmt.Errorf("-pledge does not work with %s", strings.Join(unsupported, ", or with "))
	}
	// Check before the logger and the BIMI cache use these paths. Check the
	// active paths again just before unveil, after the rest of startup.
	if err := checkPledgeTempDir(os.TempDir()); err != nil {
		return err
	}
	switch config.Logging.Output {
	case "", "stdout", "stderr":
		return nil
	default:
		return checkPledgeLog(config.Logging.Output, false)
	}
}

// pledgeUnsupported names what in the configuration does not work under
// -pledge.
func pledgeUnsupported(config *Config, options *alps.Options) []string {
	var unsupported []string
	if config.Logging.Output == "syslog" {
		unsupported = append(unsupported, `[logging] output = "syslog"`)
	}
	// The certificate files of the "file" provider are read once, before the
	// process is restricted.
	if config.TLS.Enabled && config.TLS.Provider == "letsencrypt" {
		unsupported = append(unsupported, `[tls] provider = "letsencrypt"`)
	}
	if config.Cluster.Enabled {
		unsupported = append(unsupported, "[cluster]")
	}

	password := options.Plugins["password"]
	_, command := password.Options["command"]
	maildir := false
	check := func(store provider.Options, password map[string]interface{}) {
		if usesMaildir(store) {
			maildir = true
		}
		if _, ok := password["command"]; ok {
			command = true
		}
	}
	if router, ok := options.Provider.(*multi.Options); ok {
		router.EachBackend(check)
	} else {
		check(options.Provider, nil)
	}
	if maildir {
		unsupported = append(unsupported, "the maildir provider")
	}
	if command && password.Enabled {
		unsupported = append(unsupported, "a password command")
	}
	return unsupported
}

// A multi backend can itself route sign-ins. Only the outer router chooses
// the password service, so follow the nested routers for mail stores alone.
func usesMaildir(store provider.Options) bool {
	if router, ok := store.(*multi.Options); ok {
		var found bool
		router.EachBackend(func(backend provider.Options, _ map[string]interface{}) {
			found = found || usesMaildir(backend)
		})
		return found
	}
	return store != nil && store.Type() == "maildir"
}
