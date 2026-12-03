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

// observance is a STANDARD or DAYLIGHT observance of Test Zone.
func observance(name, start, from, to, rule string) string {
	return "BEGIN:" + name + "\nDTSTART:" + start + "\nTZOFFSETFROM:" + from + "\nTZOFFSETTO:" + to +
		"\nRRULE:" + rule + "\nEND:" + name + "\n"
}

// summer and winter are observances that move the clock to +0200 and back to
// +0100.
func summer(start, rule string) string { return observance("DAYLIGHT", start, "+0100", "+0200", rule) }
func winter(start, rule string) string { return observance("STANDARD", start, "+0200", "+0100", rule) }

// testZone is a calendar that defines Test Zone by its observances.
func testZone(t *testing.T, observances string) *ical.Calendar {
	t.Helper()
	return parse(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:test\nBEGIN:VTIMEZONE\nTZID:Test Zone\n"+
		observances+"END:VTIMEZONE\nEND:VCALENDAR\n")
}

// inTestZone is a DTSTART at a wall time in Test Zone.
func inTestZone(wall string) *ical.Prop {
	prop := ical.NewProp(ical.PropDateTimeStart)
	prop.Value = wall
	prop.Params.Set(ical.ParamTimezoneID, "Test Zone")
	return prop
}

// A zone's rules can change its clocks daily, weekly or monthly. Defined from
// 1601, as Outlook defines its zones, each rule has the onsets it has from its
// start, in 2026 as in its first years.
func TestAZoneThatChangesOftenKeepsTheOnsetsOfItsRules(t *testing.T) {
	// 1601-01-01 is a Monday. 2026-09-14 is a Monday too, 155,484 days and
	// 22,212 weeks later.
	for name, test := range map[string]struct {
		observances string
		offsets     map[string]string
	}{
		"summer from 02:00 and winter from 14:00 each day": {
			summer("16010101T020000", "FREQ=DAILY") + winter("16010101T140000", "FREQ=DAILY"),
			map[string]string{"20260916T100000": "+0200", "20260916T160000": "+0100", "20261231T010000": "+0100", "20261231T030000": "+0200"},
		},
		"summer and winter each every third day": {
			summer("16010101T020000", "FREQ=DAILY;INTERVAL=3") + winter("16010102T020000", "FREQ=DAILY;INTERVAL=3"),
			map[string]string{"20260914T100000": "+0200", "20260916T100000": "+0100", "20260917T100000": "+0200"},
		},
		"summer from Mondays and winter from Thursdays": {
			summer("16010101T020000", "FREQ=WEEKLY") + winter("16010104T020000", "FREQ=WEEKLY;BYDAY=TH"),
			map[string]string{"20260916T100000": "+0200", "20260918T100000": "+0100"},
		},
		"summer and winter each every other Monday": {
			summer("16010101T020000", "FREQ=WEEKLY;INTERVAL=2") + winter("16010108T020000", "FREQ=WEEKLY;INTERVAL=2"),
			map[string]string{"20260916T100000": "+0200", "20260923T100000": "+0100"},
		},
		"summer from the 1st and winter from the 15th": {
			summer("16010101T020000", "FREQ=MONTHLY") + winter("16010115T020000", "FREQ=MONTHLY"),
			map[string]string{"20260910T100000": "+0200", "20260920T100000": "+0100"},
		},
		"summer from each last Sunday and winter from the 10th": {
			summer("16010101T020000", "FREQ=MONTHLY;BYDAY=-1SU") + winter("16010110T020000", "FREQ=MONTHLY;BYMONTHDAY=10"),
			map[string]string{"20260909T100000": "+0200", "20260920T100000": "+0100", "20260928T100000": "+0200"},
		},
		// Easter 2026 is April 5, a week after the last Sunday of March. An
		// Easter offset is not read in a zone's rule: winter keeps its start.
		"winter from each Easter, read daily": {
			summer("16010101T020000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3") + winter("16010101T020000", "FREQ=DAILY;BYEASTER=0"),
			map[string]string{"20260401T100000": "+0200", "20260410T100000": "+0200"},
		},
		"winter from each Easter, read weekly": {
			summer("16010101T020000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3") + winter("16010101T020000", "FREQ=WEEKLY;BYEASTER=0"),
			map[string]string{"20260401T100000": "+0200", "20260410T100000": "+0200"},
		},
		"three days of summer": {
			winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10") + summer("20260914T020000", "FREQ=DAILY;COUNT=3"),
			map[string]string{"20260901T100000": "+0100", "20260915T100000": "+0200", "20260920T100000": "+0200", "20261101T100000": "+0100"},
		},
	} {
		t.Run(name, func(t *testing.T) {
			cal := testZone(t, test.observances)
			for wall, want := range test.offsets {
				if got, _, err := Time(cal, inTestZone(wall)); err != nil || got.Format("-0700") != want {
					t.Errorf("%s read as %v (%v), want offset %s", wall, got, err, want)
				}
			}
		})
	}
}

// timeCost is the cheapest of several readings of a wall time in Test Zone,
// each with no zone rules kept, as for the first time read in a year. Walking
// a rule's days allocates nothing, so the time it takes is what is compared,
// and a busy machine slows both readings alike.
func timeCost(t *testing.T, observances, wall string) time.Duration {
	t.Helper()
	cal := testZone(t, observances)
	prop := inTestZone(wall)
	cheapest := time.Duration(1<<63 - 1)
	for range 15 {
		keptRules.Lock()
		clear(keptRules.byRule)
		keptRules.Unlock()
		began := time.Now()
		if _, _, err := Time(cal, prop); err != nil {
			t.Fatal(err)
		}
		cheapest = min(cheapest, time.Since(began))
	}
	return cheapest
}

// Reading a time in a zone whose rules change its clocks daily, weekly or
// monthly, defined from 1601, costs about what it costs in the same zone
// defined from the year before.
func TestAZoneThatChangesOftenIsReadWithinAFixedAmountOfWork(t *testing.T) {
	for _, rule := range []string{
		"FREQ=DAILY",
		"FREQ=DAILY;INTERVAL=3",
		"FREQ=WEEKLY;BYDAY=MO,TH",
		"FREQ=MONTHLY",
		"FREQ=MONTHLY;BYDAY=-1SU",
		"FREQ=DAILY;COUNT=1000000",
		"FREQ=WEEKLY;COUNT=1000000",
	} {
		zone := winter("16010101T030000", "FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10") + summer("16010101T020000", rule)
		from1601 := timeCost(t, zone, "20260916T100000")
		from2025 := timeCost(t, strings.ReplaceAll(zone, "DTSTART:1601", "DTSTART:2025"), "20260916T100000")
		if from1601 > 4*from2025 {
			t.Errorf("%s: a time in a zone from 1601 took %v, from 2025 %v", rule, from1601, from2025)
		}
	}
}

// A rule with a count is counted from its observance's start, for its first
// 1,000 intervals at most. A time past them reads the rule's last onset within
// them.
func TestACountedZoneRuleIsReadForItsFirstThousandIntervals(t *testing.T) {
	// 2020-01-01 and 1,000 days are 2022-09-27.
	cal := testZone(t, summer("20200101T020000", "FREQ=DAILY;COUNT=5000")+winter("20200101T140000", "FREQ=DAILY"))
	for wall, want := range map[string]string{
		"20200101T100000": "+0200",
		"20220926T100000": "+0200",
		"20220927T100000": "+0100",
		"20260916T100000": "+0100",
	} {
		if got, _, err := Time(cal, inTestZone(wall)); err != nil || got.Format("-0700") != want {
			t.Errorf("%s read as %v (%v), want offset %s", wall, got, err, want)
		}
	}
}
