package itip

import (
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/teambition/rrule-go"
)

// countZoneReads counts, for the rest of the test, what reaches the system's
// zones by name, and how often a zone rule's onsets are worked out.
func countZoneReads(t *testing.T) (loads map[string]int, ruleReads func() int) {
	t.Helper()
	var mu sync.Mutex
	loads = make(map[string]int)
	reads := 0
	load, read := loadSystemZone, readRuleOnset
	loadSystemZone = func(name string) (*time.Location, error) {
		mu.Lock()
		loads[name]++
		mu.Unlock()
		return load(name)
	}
	readRuleOnset = func(opt rrule.ROption, through time.Time) time.Time {
		mu.Lock()
		reads++
		mu.Unlock()
		return read(opt, through)
	}
	t.Cleanup(func() { loadSystemZone, readRuleOnset = load, read })
	return loads, func() int {
		mu.Lock()
		defer mu.Unlock()
		return reads
	}
}

// freshZonesKept starts the test with no system zones kept, and puts back
// the ones kept before when it ends.
func freshZonesKept(t *testing.T) {
	t.Helper()
	keptZones.Lock()
	before := keptZones.byName
	keptZones.byName = make(map[string]*time.Location)
	keptZones.Unlock()
	t.Cleanup(func() {
		keptZones.Lock()
		keptZones.byName = before
		keptZones.Unlock()
	})
}

// A series from Outlook names its zone the Windows way, which the system does
// not know, and defines it in a VTIMEZONE. A listing reads that zone for each
// occurrence, at a time of its own each, both ways. The system is asked for
// the Windows name once, and the zone's rules are worked out once for the
// year: the times read after the first in the same year cost none of that.
func TestAWindowsZoneIsReadOnceForASeries(t *testing.T) {
	loads, ruleReads := countZoneReads(t)
	cal := parse(t, outlookRequest)
	start := Master(cal).Props.Get(ical.PropDateTimeStart)
	const tzid = "W. Europe Standard Time"
	read := func(week int) {
		t.Helper()
		wall := time.Date(2026, time.September, 16+7*week, 10, 0, 0, 0, time.UTC)
		point := *start
		point.Value = wall.Format("20060102T150405")
		at, _, err := Time(cal, &point)
		// Summer time ends on the last Sunday of October.
		offset := 2 * time.Hour
		if wall.After(time.Date(2026, time.October, 25, 0, 0, 0, 0, time.UTC)) {
			offset = time.Hour
		}
		if err != nil || !at.Equal(wall.Add(-offset)) {
			t.Fatalf("%s in %s read as %v (%v), want %v", point.Value, tzid, at.UTC(), err, wall.Add(-offset))
		}
		if local, ok := ZonedTime(cal, at, tzid); !ok || local.Hour() != 10 || local.Day() != wall.Day() {
			t.Fatalf("%v in %s is %v, %v; want 10:00 on the %d", at.UTC(), tzid, local, ok, wall.Day())
		}
	}

	read(0)
	first := ruleReads()
	for week := 1; week < 12; week++ {
		read(week)
	}
	if n := loads[tzid]; n > 1 {
		t.Errorf("the system was asked for %q %d times, want once at most", tzid, n)
	}
	if more := ruleReads() - first; more != 0 {
		t.Errorf("the zone's rules were worked out %d times more for 11 more weeks of the same year, want none", more)
	}
}

// A system zone is kept under its own name only. Europe//Berlin and
// Europe/./Berlin reach the same zone on a system with a zoneinfo directory.
// They are read, and not kept: a calendar that named a zone every way there is
// would take the room of the zones named as they are.
func TestZoneSpellingsAreReadButNotKept(t *testing.T) {
	if _, err := time.LoadLocation("Europe//Berlin"); err != nil {
		t.Skip("this system reads its zones by their own names only")
	}
	freshZonesKept(t)
	spellings := 0
	for slashes := 1; spellings < 2*maxKeptZones; slashes++ {
		for dots := 0; dots <= 40 && spellings < 2*maxKeptZones; dots++ {
			name := "Europe" + strings.Repeat("/", slashes) + strings.Repeat("./", dots) + "Berlin"
			if name == "Europe/Berlin" {
				continue
			}
			if _, ok := loadLocation(name); !ok {
				t.Fatalf("%q was not read", name)
			}
			spellings++
		}
	}
	if _, ok := loadLocation("Asia/Tokyo"); !ok {
		t.Fatal("Asia/Tokyo was not read")
	}
	keptZones.RLock()
	defer keptZones.RUnlock()
	if keptZones.byName["Asia/Tokyo"] == nil {
		t.Errorf("Asia/Tokyo was not kept after %d other spellings of Europe/Berlin", spellings)
	}
	if n := len(keptZones.byName); n != 1 {
		t.Errorf("kept %d zones, want Asia/Tokyo alone", n)
	}
}

// The zones kept, and the names the system does not know, are bounded, and a
// full set starts over rather than keep the names read first for the life of
// the process.
func TestZonesKeptStartOverWhenFull(t *testing.T) {
	freshZonesKept(t)
	keptZones.Lock()
	for i := range maxKeptZones {
		keptZones.byName[fmt.Sprintf("Kept/Zone %d", i)] = time.UTC
	}
	keptZones.Unlock()
	if _, ok := loadLocation("Asia/Tokyo"); !ok {
		t.Fatal("Asia/Tokyo was not read")
	}
	keptZones.RLock()
	tokyo, kept := keptZones.byName["Asia/Tokyo"], len(keptZones.byName)
	keptZones.RUnlock()
	if tokyo == nil {
		t.Error("Asia/Tokyo was not kept once the zones kept were full")
	}
	if kept > maxKeptZones {
		t.Errorf("kept %d zones, more than %d", kept, maxKeptZones)
	}

	loads, _ := countZoneReads(t)
	for i := range 2 * maxKeptZones {
		if _, ok := loadLocation(fmt.Sprintf("Nowhere/Zone %d", i)); ok {
			t.Fatalf("an unknown zone %d was found", i)
		}
	}
	for range 3 {
		if _, ok := loadLocation("Nowhere Standard Time"); ok {
			t.Fatal("an unknown zone was found")
		}
	}
	if n := loads["Nowhere Standard Time"]; n > 1 {
		t.Errorf("after %d other unknown names, the system was asked for one more %d times, want once", 2*maxKeptZones, n)
	}
}
