package alpscaldav

import "time"

const homeSetTTL = 10 * time.Minute

// homeSetClock keeps expiry tests deterministic without sleeping.
var homeSetClock = time.Now

type homeSetEntry struct {
	path, principal string
	fetched         time.Time
	proxyKnown      bool
	proxySupported  bool
}
