package alpscaldav

import (
	"context"
	"fmt"
	"net/http"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
)

// Each listed occurrence of a series costs the same however many detached
// occurrences the calendar object holds: the object is read once, not once
// per row. That holds for a personal series, and for the rows a change from
// a day on generates in a meeting the user organizes, which is read through
// that change, with email or with server scheduling. Allocated bytes measure
// that without timing it.
func TestListingCostPerOccurrenceDoesNotGrowWithTheSeries(t *testing.T) {
	type object struct {
		meeting, server bool
	}
	perRow := func(components int, kind object) uint64 {
		h := startHarness(t, harnessOptions{wrap: (&davFront{autoSchedule: kind.server}).wrap})
		h.dav.returnWholeObjects = true
		head := "UID:busy\nDTSTAMP:20260101T000000Z\n"
		if kind.meeting {
			head += "ORGANIZER:mailto:" + testUser + "\nATTENDEE;PARTSTAT=ACCEPTED:mailto:" + testUser + "\n" +
				"ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:grace@example.org\n"
		}
		var ics strings.Builder
		ics.WriteString("BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\n" +
			"BEGIN:VEVENT\n" + head + "SUMMARY:Daily\nDTSTART:20260101T090000Z\nDTEND:20260101T100000Z\nRRULE:FREQ=DAILY\nEND:VEVENT\n")
		components--
		if kind.meeting {
			// From February on, half an hour later: the listed weeks are
			// this change's rows.
			ics.WriteString("BEGIN:VEVENT\n" + head + "SUMMARY:Later\nRECURRENCE-ID;RANGE=THISANDFUTURE:20260201T090000Z\n" +
				"DTSTART:20260201T093000Z\nDTEND:20260201T103000Z\nEND:VEVENT\n")
			components--
		}
		// Detached occurrences from 2028, well after the listed weeks.
		moved := time.Date(2028, 1, 1, 9, 0, 0, 0, time.UTC)
		for i := range components {
			slot := moved.AddDate(0, 0, i+1)
			fmt.Fprintf(&ics, "BEGIN:VEVENT\n"+head+"SUMMARY:Moved\n"+
				"RECURRENCE-ID:%s\nDTSTART:%s\nDTEND:%s\nEND:VEVENT\n",
				slot.Format("20060102T150405Z"), slot.Add(time.Hour).Format("20060102T150405Z"),
				slot.Add(2*time.Hour).Format("20060102T150405Z"))
		}
		ics.WriteString("END:VCALENDAR\n")
		h.dav.save(testCalendar+"busy.ics", parseICS(t, ics.String()))

		list := func(days int) uint64 {
			path := fmt.Sprintf("/calendar/events?start=2026-03-01T00:00:00Z&end=%s&instances=1",
				time.Date(2026, 3, 1+days, 0, 0, 0, 0, time.UTC).Format(time.RFC3339))
			listing := func() {
				r := h.do(http.MethodGet, path, nil)
				h.expect(r, http.StatusOK)
				if rows := strings.Count(string(r.body), `"recurrenceId"`); rows != days {
					t.Fatalf("listed %d occurrences in %d days", rows, days)
				}
			}
			listing()
			// The fewest bytes of a few runs leaves out a garbage collection
			// that happens to fall within one of them.
			least := ^uint64(0)
			for range 3 {
				least = min(least, allocatedBytes(listing))
			}
			return least
		}
		one, many := list(1), list(65)
		return (max(many, one) - one) / 64
	}
	for name, kind := range map[string]object{
		"a personal series":                {},
		"a meeting with email scheduling":  {meeting: true},
		"a meeting with server scheduling": {meeting: true, server: true},
	} {
		// Buffers that grow in steps move a row's share by a kilobyte or so.
		small, large := perRow(64, kind), perRow(4096, kind)
		if large > 4*small {
			t.Errorf("%s: each listed occurrence allocated %d bytes with 4,096 components, %d with 64", name, large, small)
		}
	}
}

// A daily series at 09:00 in Berlin resolves its zone for each occurrence it
// lists, and a change from February 1 on that moves the later ones to 09:30
// resolves it again for each, so they keep their local time across a change
// of offset. The zone is read once, so each occurrence costs about what it
// costs in the same series without a zone. Allocations count that work.
func TestListingCostPerOccurrenceInAZoneMatchesAFloatingSeries(t *testing.T) {
	perRow := func(zone string, withRange bool) float64 {
		ics := "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:standup\nSUMMARY:Standup\n" +
			"DTSTAMP:20260101T000000Z\nDTSTART" + zone + ":20260101T090000\nDTEND" + zone + ":20260101T100000\nRRULE:FREQ=DAILY\nEND:VEVENT\n"
		if withRange {
			ics += "BEGIN:VEVENT\nUID:standup\nSUMMARY:Standup\nDTSTAMP:20260101T000000Z\n" +
				"RECURRENCE-ID;RANGE=THISANDFUTURE" + zone + ":20260201T090000\n" +
				"DTSTART" + zone + ":20260202T093000\nDTEND" + zone + ":20260202T103000\nEND:VEVENT\n"
		}
		cal := parseICS(t, ics+"END:VCALENDAR\n")
		master := itip.Master(cal)
		// From March to September, across the change to summer time.
		from := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
		list := func(days int) float64 {
			return testing.AllocsPerRun(3, func() {
				if listed, err := occurrences(t.Context(), cal, master, from, from.AddDate(0, 0, days)); err != nil || len(listed) != days {
					t.Fatalf("listed %d occurrences in %d days: %v", len(listed), days, err)
				}
			})
		}
		return (list(201) - list(1)) / 200
	}
	for name, withRange := range map[string]bool{"the series alone": false, "with a range": true} {
		zoned, floating := perRow(";TZID=Europe/Berlin", withRange), perRow("", withRange)
		if zoned > floating+3 {
			t.Errorf("%s, each occurrence in Berlin took %.1f allocations, %.1f without a zone", name, zoned, floating)
		}
	}
}

// An app can write the days it leaves out of an all-day series as UTC times.
// One between 10:00 and 12:00 is the midnight of a zone east or west of UTC,
// and the series tells which day it names. Each such exclusion costs a
// listing the same however long ago the series started, whether its rule
// has a count, and however many extra dates it has.
func TestListingCostPerAllDayExclusionDoesNotGrowWithTheSeries(t *testing.T) {
	perExclusion := func(start, rule string, extraDates int) float64 {
		first, err := time.Parse("20060102", start)
		if err != nil {
			t.Fatal(err)
		}
		listing := func(exclusions int) float64 {
			var ics strings.Builder
			fmt.Fprintf(&ics, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:review\nSUMMARY:Review\n"+
				"DTSTAMP:20260101T000000Z\nDTSTART;VALUE=DATE:%s\nDTEND;VALUE=DATE:%s\nRRULE:%s\n",
				start, first.AddDate(0, 0, 1).Format("20060102"), rule)
			for i := range extraDates {
				fmt.Fprintf(&ics, "RDATE;VALUE=DATE:%s\n", time.Date(2025, 1, 1+i, 0, 0, 0, 0, time.UTC).Format("20060102"))
			}
			// The first Tuesday of each month from December 2026, at
			// midnight 13 hours east of UTC.
			for i := range exclusions {
				day := time.Date(2026, 12+time.Month(i), 1, 0, 0, 0, 0, time.UTC)
				for day.Weekday() != time.Tuesday {
					day = day.AddDate(0, 0, 1)
				}
				fmt.Fprintf(&ics, "EXDATE:%s\n", day.Add(-13*time.Hour).Format("20060102T150405Z"))
			}
			ics.WriteString("END:VEVENT\nEND:VCALENDAR\n")
			cal := parseICS(t, ics.String())
			master := itip.Master(cal)
			from, until := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
			return testing.AllocsPerRun(3, func() {
				if _, err := occurrences(context.Background(), cal, master, from, until); err != nil {
					t.Fatal(err)
				}
			})
		}
		return (listing(25) - listing(5)) / 20
	}
	const rule = "FREQ=MONTHLY;BYDAY=1TU"
	recent := perExclusion("20160105", rule, 0)
	for name, cost := range map[string]float64{
		"from 1700":            perExclusion("17000105", rule, 0),
		"from 1700, counted":   perExclusion("17000105", rule+";COUNT=4000", 0),
		"with 300 extra dates": perExclusion("20160105", rule, 300),
	} {
		if cost > 2*recent {
			t.Errorf("%s: each exclusion took %.0f allocations, %.0f in a series from 2016", name, cost, recent)
		}
	}
}

// allocatedBytes counts the bytes f allocates.
func allocatedBytes(f func()) uint64 {
	defer runtime.GOMAXPROCS(runtime.GOMAXPROCS(1))
	var before, after runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&before)
	f()
	runtime.ReadMemStats(&after)
	return after.TotalAlloc - before.TotalAlloc
}

// Listing December 2026 costs the same for a series that started in 1800 as
// for one that started in 2016, which follows the same calendar: the rule
// is not walked from its start on every listing. Allocations count that
// work: these rules allocate for each month or year they pass.
func TestListingCostDoesNotGrowWithTheSeriesAge(t *testing.T) {
	from, until := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, rule := range []string{"FREQ=MONTHLY;BYDAY=1TU", "FREQ=YEARLY;BYMONTH=12;BYDAY=1TU"} {
		for _, kind := range seriesKinds {
			listing := func(year int) float64 {
				cal := repeatingSeries(t, kind, time.Date(year, 1, 5, 9, 0, 0, 0, time.UTC), rule, "", "")
				master := itip.Master(cal)
				return testing.AllocsPerRun(3, func() {
					if listed, err := occurrences(t.Context(), cal, master, from, until); err != nil || len(listed) != 1 {
						t.Fatalf("%s, %s from %d: listed %d occurrences in December 2026, %v", rule, kind.name, year, len(listed), err)
					}
				})
			}
			recent, old := listing(2016), listing(1800)
			if old > 2*recent {
				t.Errorf("%s, %s: listing took %.0f allocations from 1800, %.0f from 2016", rule, kind.name, old, recent)
			}
		}
	}
}

// A rule that reaches no date at all, here the first Monday of a February
// when it is the 30th, costs a listing no more than walking that rule for
// 500 years, not the walk to the year 9999 where the rule library stops
// looking.
func TestListingARuleThatReachesNoDateIsBounded(t *testing.T) {
	const rule = "FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30;BYDAY=1MO"
	options, err := rrule.StrToROption(rule)
	if err != nil {
		t.Fatal(err)
	}
	options.Dtstart = time.Date(9500, 1, 1, 9, 0, 0, 0, time.UTC)
	centuries := testing.AllocsPerRun(1, func() {
		recurrence, err := rrule.NewRRule(*options)
		if err != nil {
			t.Fatal(err)
		}
		if at, ok := recurrence.Iterator()(); ok {
			t.Fatalf("the rule reached %v", at)
		}
	})
	from, until := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, kind := range seriesKinds {
		cal := repeatingSeries(t, kind, time.Date(2016, 1, 5, 9, 0, 0, 0, time.UTC), rule, "", "")
		master := itip.Master(cal)
		listing := testing.AllocsPerRun(1, func() {
			if listed, err := occurrences(t.Context(), cal, master, from, until); err != nil || len(listed) != 0 {
				t.Fatalf("%s: listed %d occurrences in December 2026, %v", kind.name, len(listed), err)
			}
		})
		if listing > centuries {
			t.Errorf("%s: listing took %.0f allocations, walking the rule for 500 years %.0f", kind.name, listing, centuries)
		}
	}
}

// A rule with a count is counted from the series' start, however long ago
// that was, and a rule that repeats within a day is read from there too.
// On the way, the rule library goes through every period, and every BYSETPOS
// position in each, whether or not they give a date. A listing and a search
// across all dates go through only a fixed amount of that, as they read only
// so many dates, and past it leave the series out. Here a rule from 1700
// that gives every day of each year by looking up, in each year, every
// position BYSETPOS allows, and a rule that gives a few dates a day, from
// 09:00, by stepping seven seconds at a time from 2020, which comes round to
// other seconds each day. The same days counted without
// the positions still list. Allocated bytes measure the work of the first
// rule, which allocates for each position.
func TestListingACountedRuleReadsItsPeriodsWithinBounds(t *testing.T) {
	positions := make([]string, 0, 2*366)
	for n := 1; n <= 366; n++ {
		positions = append(positions, strconv.Itoa(n), strconv.Itoa(-n))
	}
	from, until := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		start   time.Time
		rule    string
		listed  int
		subDay  bool
		bounded bool
	}{
		{time.Date(1700, 1, 5, 9, 0, 0, 0, time.UTC), "FREQ=YEARLY;COUNT=250000;BYDAY=MO,TU,WE,TH,FR,SA,SU;BYSETPOS=" + strings.Join(positions, ","), 0, false, true},
		{time.Date(2020, 1, 5, 9, 0, 0, 0, time.UTC), "FREQ=SECONDLY;INTERVAL=7;COUNT=250000;BYHOUR=9;BYMINUTE=0", 0, true, true},
		{time.Date(1700, 1, 5, 9, 0, 0, 0, time.UTC), "FREQ=DAILY;COUNT=250000", 31, false, false},
	} {
		name := c.rule
		if len(name) > 40 {
			name = name[:40] + "…"
		}
		for _, kind := range seriesKinds {
			if c.subDay && kind.name == "all-day" {
				continue
			}
			cal := repeatingSeries(t, kind, c.start, c.rule, "", "")
			master := itip.Master(cal)
			var listed []eventOccurrence
			var listErr, searchErr error
			bytes := allocatedBytes(func() {
				listed, listErr = occurrences(t.Context(), cal, master, from, until)
				_, searchErr = matchingOccurrence(t.Context(), cal, master, testNow, "series")
			})
			if c.bounded && (listErr == nil || searchErr == nil) {
				t.Errorf("%s, %s from %d: listed %d occurrences in December 2026 (%v) and searched (%v), want both left out",
					name, kind.name, c.start.Year(), len(listed), listErr, searchErr)
			}
			if !c.bounded && (listErr != nil || searchErr != nil || len(listed) != c.listed) {
				t.Errorf("%s, %s from %d: listed %d occurrences in December 2026 (%v) and searched (%v), want %d",
					name, kind.name, c.start.Year(), len(listed), listErr, searchErr, c.listed)
			}
			if bytes > 64<<20 {
				t.Errorf("%s, %s from %d: listing and searching allocated %d bytes", name, kind.name, c.start.Year(), bytes)
			}
		}
	}
}
