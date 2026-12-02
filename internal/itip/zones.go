package itip

import (
	"sync"
	"time"
)

// maxKeptZones bounds the zone names kept. A system has a few hundred zones,
// more names reach them, and a calendar can name any zone, known or not.
const maxKeptZones = 1024

// keptZones holds what time.LoadLocation answered for each TZID, nil for a
// name it does not know. LoadLocation reads and parses the zone's file on
// every call, and a listing resolves the series' zone for each occurrence it
// generates, twice more for one a range moves. A zone changed on disk is read
// again when ALPS restarts.
var keptZones = struct {
	sync.RWMutex
	byName map[string]*time.Location
}{byName: make(map[string]*time.Location)}

// loadLocation is time.LoadLocation for a TZID, reading each zone once.
func loadLocation(tzid string) (*time.Location, bool) {
	keptZones.RLock()
	loc, kept := keptZones.byName[tzid]
	keptZones.RUnlock()
	if kept {
		return loc, loc != nil
	}
	loc, err := time.LoadLocation(tzid)
	if err != nil {
		loc = nil
	}
	keptZones.Lock()
	if len(keptZones.byName) < maxKeptZones {
		keptZones.byName[tzid] = loc
	}
	keptZones.Unlock()
	return loc, loc != nil
}
