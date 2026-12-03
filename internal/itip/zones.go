package itip

import (
	"strings"
	"sync"
	"time"
)

// Bound both the number of cached zones and the bytes retained per name.
const (
	maxKeptZones         = 1024
	maxKeptZoneNameBytes = 256
)

// keptZones holds successfully loaded system zones. LoadLocation reads and
// parses each zone's file, and recurrence expansion can ask for the same zone
// several times per occurrence. A cached zone is read again after restart.
var keptZones = struct {
	sync.RWMutex
	byName map[string]*time.Location
}{byName: make(map[string]*time.Location)}

// loadSystemZone and readRuleOnset are time.LoadLocation and lastOnset, as
// variables so that a test can count what reaches them.
var (
	loadSystemZone = time.LoadLocation
	readRuleOnset  = lastOnset
)

// loadLocation reuses a system zone without caching unknown calendar TZIDs.
func loadLocation(tzid string) (*time.Location, bool) {
	keptZones.RLock()
	loc := keptZones.byName[tzid]
	keptZones.RUnlock()
	if loc != nil {
		return loc, true
	}
	if len(tzid) > maxKeptZoneNameBytes {
		loc, err := loadSystemZone(tzid)
		return loc, err == nil
	}
	// The location can retain its name. Copy it before loading so a cached
	// zone owns only its name even when the input is part of a larger string.
	name := strings.Clone(tzid)
	loc, err := loadSystemZone(name)
	if err != nil {
		return nil, false
	}
	keptZones.Lock()
	if len(keptZones.byName) < maxKeptZones {
		keptZones.byName[name] = loc
	}
	keptZones.Unlock()
	return loc, true
}
