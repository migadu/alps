package alpscaldav

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/alps/internal/itip"
	"github.com/teambition/rrule-go"
)

// seriesKind is how a series writes its times: in UTC, in a zone, floating,
// or as dates.
type seriesKind struct {
	name   string
	format func(time.Time) string
}

var seriesKinds = []seriesKind{
	{"UTC", func(t time.Time) string { return ":" + t.Format("20060102T150405Z") }},
	{"Berlin", func(t time.Time) string { return ";TZID=Europe/Berlin:" + t.Format("20060102T150405") }},
	{"floating", func(t time.Time) string { return ":" + t.Format("20060102T150405") }},
	{"all-day", func(t time.Time) string { return ";VALUE=DATE:" + t.Format("20060102") }},
}

// repeatingSeries is a series of kind from start, one hour long or one day
// for dates, that repeats by rule. extra goes into the series, others after
// it; both may use %[1]s for the kind's form of a time.
func repeatingSeries(t *testing.T, kind seriesKind, start time.Time, rule, extra, others string) *ical.Calendar {
	t.Helper()
	end := start.Add(time.Hour)
	if kind.name == "all-day" {
		end = start.AddDate(0, 0, 1)
	}
	return parseICS(t, "BEGIN:VCALENDAR\nPRODID:-//test//EN\nVERSION:2.0\nBEGIN:VEVENT\nUID:series\nDTSTAMP:20260101T000000Z\n"+
		"DTSTART"+kind.format(start)+"\nDTEND"+kind.format(end)+"\nRRULE:"+rule+"\n"+extra+"SUMMARY:Series\nEND:VEVENT\n"+others+"END:VCALENDAR\n")
}

func listedStarts(t *testing.T, cal *ical.Calendar, from, until time.Time) []string {
	t.Helper()
	listed, err := occurrences(t.Context(), cal, itip.Master(cal), from, until)
	if err != nil {
		t.Fatal(err)
	}
	var starts []string
	for _, occurrence := range listed {
		starts = append(starts, occurrence.key+"@"+occurrence.start.UTC().Format(time.RFC3339))
	}
	return starts
}

// The rule library stops a rule without an end about 292 years after its
// start. A series that old still repeats: one from 1700 lists in December
// 2026 what the same series from 2016 lists, every day, week, month and year
// it has there, timed in UTC, in a zone, floating or all-day.
func TestAnOpenEndedSeriesFromLongAgoListsItsOccurrences(t *testing.T) {
	from, until := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, rule := range []struct {
		value string
		count int
	}{
		{"FREQ=DAILY", 31},
		{"FREQ=WEEKLY;BYDAY=MO", 4},
		{"FREQ=MONTHLY;BYMONTHDAY=-1", 1},
		{"FREQ=YEARLY;BYMONTH=12;BYDAY=-1FR", 1},
	} {
		for _, kind := range seriesKinds {
			listing := func(year int) []string {
				return listedStarts(t, repeatingSeries(t, kind, time.Date(year, 1, 1, 9, 0, 0, 0, time.UTC), rule.value, "", ""), from, until)
			}
			recent, old := listing(2016), listing(1700)
			if len(recent) != rule.count || !slices.Equal(old, recent) {
				t.Errorf("%s, %s: from 1700 lists %v, from 2016 %v; want %d", rule.value, kind.name, old, recent, rule.count)
			}
		}
	}
}

// Listing a window gives what listing the series from its start gives in
// that window, for every kind of series and rule: across the changes of
// summer time, at the ends of months and of leap years, with extra and
// excluded dates and occurrences moved alone or from a day on. Where the
// series has no zone, that is also what its rule gives walked from DTSTART.
func TestListingAWindowMatchesListingFromTheStart(t *testing.T) {
	rules := []string{
		"FREQ=DAILY",
		"FREQ=DAILY;INTERVAL=3",
		"FREQ=DAILY;INTERVAL=2;BYMONTH=2,3;BYDAY=MO,FR",
		"FREQ=DAILY;BYHOUR=8,17;BYMINUTE=0,30",
		"FREQ=DAILY;BYHOUR=8,12,18;BYSETPOS=-1",
		"FREQ=DAILY;UNTIL=20260315T000000Z",
		"FREQ=WEEKLY",
		"FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH",
		"FREQ=WEEKLY;INTERVAL=3;WKST=SU;BYDAY=SU,SA",
		"FREQ=WEEKLY;COUNT=60",
		"FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1",
		"FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,WE,SA;BYSETPOS=-1",
		"FREQ=MONTHLY",
		"FREQ=MONTHLY;INTERVAL=5",
		"FREQ=MONTHLY;BYDAY=-1FR",
		"FREQ=MONTHLY;BYMONTHDAY=-1,15;BYSETPOS=1",
		"FREQ=MONTHLY;INTERVAL=2;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
		"FREQ=YEARLY",
		"FREQ=YEARLY;INTERVAL=2;BYMONTH=3,10;BYDAY=-1SU",
		"FREQ=YEARLY;BYWEEKNO=1,53;BYDAY=MO",
		"FREQ=YEARLY;BYYEARDAY=-1,60",
		"FREQ=HOURLY;INTERVAL=7",
	}
	var windows [][2]time.Time
	for month := range 36 {
		first := time.Date(2024, 1+time.Month(month), 1, 0, 0, 0, 0, time.UTC)
		windows = append(windows, [2]time.Time{first, first.AddDate(0, 1, 0)})
	}
	for _, day := range []time.Time{
		time.Date(2026, 3, 29, 0, 0, 0, 0, time.UTC),
		time.Date(2026, 10, 25, 0, 0, 0, 0, time.UTC),
		time.Date(2024, 2, 29, 0, 0, 0, 0, time.UTC),
		time.Date(2025, 12, 31, 12, 0, 0, 0, time.UTC),
	} {
		windows = append(windows, [2]time.Time{day, day.Add(24 * time.Hour)})
	}
	type series struct {
		start         time.Time
		rule          string
		extra, others string
	}
	var all []series
	for _, start := range []time.Time{time.Date(2023, 1, 31, 9, 30, 0, 0, time.UTC), time.Date(2024, 2, 29, 23, 30, 0, 0, time.UTC)} {
		for _, rule := range rules {
			all = append(all, series{start: start, rule: rule})
		}
	}
	// An extra date, an exclusion, one occurrence moved and those from a
	// day on moved by an hour.
	all = append(all, series{
		start: time.Date(2023, 1, 31, 9, 30, 0, 0, time.UTC),
		rule:  "FREQ=DAILY",
		extra: "RDATE%[1]s\nEXDATE%[2]s\n",
		others: "BEGIN:VEVENT\nUID:series\nDTSTAMP:20260101T000000Z\nRECURRENCE-ID%[1]s\nDTSTART%[2]s\nDTEND%[3]s\nSUMMARY:Moved\nEND:VEVENT\n" +
			"BEGIN:VEVENT\nUID:series\nDTSTAMP:20260101T000000Z\nRECURRENCE-ID;RANGE=THISANDFUTURE%[4]s\nDTSTART%[5]s\nDTEND%[6]s\nSUMMARY:Later\nEND:VEVENT\n",
	})
	for _, s := range all {
		for _, kind := range seriesKinds {
			if kind.name == "all-day" && strings.Contains(s.rule, "HOUR") {
				// RFC 5545 §3.3.10 has a date rule repeat by the day.
				continue
			}
			extra, others := s.extra, s.others
			if extra != "" {
				at := func(month, day, hour int) string {
					return kind.format(time.Date(2025, time.Month(month), day, hour, 30, 0, 0, time.UTC))
				}
				extra = fmt.Sprintf(extra, at(6, 14, 7), at(6, 12, 9))
				later := func(day, hour int) string {
					return kind.format(time.Date(2026, 2, day, hour, 30, 0, 0, time.UTC))
				}
				// Timed, an hour later; all-day, a day later.
				moved, movedEnd, laterStart, laterEnd := at(6, 11, 11), at(6, 11, 12), later(1, 10), later(1, 11)
				if kind.name == "all-day" {
					moved, movedEnd, laterStart, laterEnd = at(6, 11, 0), at(6, 12, 0), later(2, 0), later(3, 0)
				}
				others = fmt.Sprintf(others, at(6, 10, 9), moved, movedEnd, later(1, 9), laterStart, laterEnd)
			}
			cal := repeatingSeries(t, kind, s.start, s.rule, extra, others)
			name := fmt.Sprintf("%s from %s, %s", s.rule, s.start.Format(time.DateOnly), kind.name)
			if extra != "" {
				name += ", with changes"
			}
			master := itip.Master(cal)
			everything, err := occurrences(t.Context(), cal, master, time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC))
			if err != nil {
				t.Fatalf("%s: %v", name, err)
			}
			var reference *rrule.RRule
			if extra == "" && kind.name != "Berlin" {
				options, err := rrule.StrToROption(s.rule)
				if err != nil {
					t.Fatal(err)
				}
				options.Dtstart = s.start
				if kind.name == "all-day" {
					options.Dtstart = dateOf(s.start)
				}
				if reference, err = rrule.NewRRule(*options); err != nil {
					t.Fatal(err)
				}
			}
			for _, window := range windows {
				var want []string
				for _, occurrence := range everything {
					if eventOverlaps(occurrence.start, occurrence.end, window[0], window[1]) {
						want = append(want, occurrence.key+"@"+occurrence.start.UTC().Format(time.RFC3339))
					}
				}
				got := listedStarts(t, cal, window[0], window[1])
				if !slices.Equal(got, want) {
					t.Errorf("%s, %s to %s: listed %v, from the start %v", name, window[0].Format(time.DateOnly), window[1].Format(time.DateOnly), got, want)
					continue
				}
				if reference == nil {
					continue
				}
				length := time.Hour
				if kind.name == "all-day" {
					length = 24 * time.Hour
				}
				var fromRule []string
				for _, at := range append([]time.Time{reference.GetDTStart()}, reference.Between(window[0].Add(-length), window[1], true)...) {
					if eventOverlaps(at, at.Add(length), window[0], window[1]) && !slices.ContainsFunc(fromRule, func(s string) bool { return strings.HasSuffix(s, "@"+at.Format(time.RFC3339)) }) {
						fromRule = append(fromRule, "@"+at.Format(time.RFC3339))
					}
				}
				var starts []string
				for _, start := range got {
					starts = append(starts, start[strings.Index(start, "@"):])
				}
				slices.Sort(fromRule)
				slices.Sort(starts)
				if !slices.Equal(starts, fromRule) {
					t.Errorf("%s, %s to %s: listed %v, the rule gives %v", name, window[0].Format(time.DateOnly), window[1].Format(time.DateOnly), starts, fromRule)
				}
			}
		}
	}
}
