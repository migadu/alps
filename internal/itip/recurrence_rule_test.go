package itip

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/emersion/go-ical"
	"github.com/teambition/rrule-go"
)

func TestRecurrenceRuleKeepsEasterOffsetsWithinTheYear(t *testing.T) {
	for rule, kept := range map[string]bool{
		"FREQ=WEEKLY;BYDAY=MO":           true,
		"FREQ=YEARLY;BYEASTER=0":         true,
		"FREQ=YEARLY;BYEASTER=-80,0,250": true,
		"FREQ=YEARLY;BYEASTER=-81":       false,
		"FREQ=YEARLY;BYEASTER=251":       false,
		"FREQ=DAILY;BYEASTER=0,300":      false,
	} {
		options, err := RecurrenceRule(rule)
		if (err == nil) != kept || (options != nil) != kept {
			t.Errorf("RecurrenceRule(%q) = %v, %v; kept %v", rule, options, err, kept)
		}
	}
}

// At its bounds, an offset names a day of Easter's year in every year the
// calendar reaches, its first and its last day among them.
func TestEasterOffsetBoundsHoldInEveryYear(t *testing.T) {
	options, err := RecurrenceRule("FREQ=YEARLY;BYEASTER=-80,250")
	if err != nil {
		t.Fatal(err)
	}
	// The library reads January 1 of year 1, the zero time, as no start.
	options.Dtstart = time.Date(1, time.January, 2, 0, 0, 0, 0, time.UTC)
	options.Until = endOfCalendar
	recurrence, err := rrule.NewRRule(*options)
	if err != nil {
		t.Fatal(err)
	}
	days := make(map[int]int)
	var first, last bool
	for _, at := range recurrence.All() {
		days[at.Year()]++
		first = first || at.YearDay() == 1
		last = last || at.Month() == time.December && at.Day() == 31
	}
	for year := 2; year <= endOfCalendar.Year(); year++ {
		if days[year] != 2 {
			t.Fatalf("the rule names %d days in %d, want 2", days[year], year)
		}
	}
	if !first || !last {
		t.Errorf("the rule names January 1 %v and December 31 %v in some year, want both", first, last)
	}
}

// Rules are read through RecurrenceRule, or checked with CheckRecurrenceRule
// when go-ical reads them, so that every expansion keeps the same bounds.
func TestRulesAreReadThroughRecurrenceRule(t *testing.T) {
	root := filepath.Join("..", "..")
	reader := filepath.Join(root, "internal", "itip", "recurrence_rule.go")
	fset := token.NewFileSet()
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			if name := entry.Name(); name == "node_modules" || path != root && strings.HasPrefix(name, ".") {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") || path == reader {
			return nil
		}
		file, err := parser.ParseFile(fset, path, nil, 0)
		if err != nil {
			return err
		}
		for _, decl := range file.Decls {
			fn, ok := decl.(*ast.FuncDecl)
			if !ok || fn.Body == nil {
				continue
			}
			var readByICal []token.Pos
			checked := false
			ast.Inspect(fn.Body, func(n ast.Node) bool {
				switch n := n.(type) {
				case *ast.SelectorExpr:
					if n.Sel.Name == "CheckRecurrenceRule" {
						checked = true
					}
					if pkg, ok := n.X.(*ast.Ident); ok && pkg.Name == "rrule" && (strings.HasPrefix(n.Sel.Name, "StrToR") || strings.HasPrefix(n.Sel.Name, "StrSliceToR")) {
						t.Errorf("%s: rrule.%s reads a rule past RecurrenceRule", fset.Position(n.Pos()), n.Sel.Name)
					}
				case *ast.CallExpr:
					if call, ok := n.Fun.(*ast.SelectorExpr); ok {
						switch {
						case call.Sel.Name == "RecurrenceSet":
							t.Errorf("%s: go-ical's RecurrenceSet expands a rule past RecurrenceRule", fset.Position(n.Pos()))
						case call.Sel.Name == "RecurrenceRule" && len(n.Args) == 0:
							readByICal = append(readByICal, n.Pos())
						}
					}
				}
				return true
			})
			if !checked {
				for _, pos := range readByICal {
					t.Errorf("%s: a rule go-ical reads goes unchecked by CheckRecurrenceRule", fset.Position(pos))
				}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// Easter falls between March 22 and April 25, so an offset from it of -80 to
// +250 days names a day of Easter's own year in every year. A rule with an
// offset outside that range names no day: the series has the days its
// DTSTART and RDATEs name, as with any rule the calendar does not read.
func TestOccurrenceDayReadsEasterOffsetsWithinTheYear(t *testing.T) {
	for _, test := range []struct{ name, start, rule, rdate, value, want string }{
		{"first day of the year from the earliest Easter", "18170101", "FREQ=YEARLY;BYEASTER=-80", "", "18171231T110000Z", "1818-01-01"},
		{"last day of the year from the latest Easter", "20380101", "FREQ=YEARLY;BYEASTER=250", "", "20381230T110000Z", "2038-12-31"},
		{"last day of a leap year from the latest Easter", "37840101", "FREQ=YEARLY;BYEASTER=250", "", "37841230T110000Z", "3784-12-31"},
		{"a day before the year of the earliest Easter", "18170101", "FREQ=YEARLY;BYEASTER=-81", "", "18171231T110000Z", "1817-12-31"},
		{"yearly, after the end of the year", "20260101", "FREQ=YEARLY;BYEASTER=300", "", "20260922T110000Z", "2026-09-22"},
		{"daily, before the start of the year", "20260101", "FREQ=DAILY;BYEASTER=-200", "", "20260922T110000Z", "2026-09-22"},
		{"weekly with a count", "20260101", "FREQ=WEEKLY;BYEASTER=400;COUNT=3", "", "20260922T110000Z", "2026-09-22"},
		{"an explicit date beside such a rule", "20260101", "FREQ=YEARLY;BYEASTER=300", "20260923", "20260922T110000Z", "2026-09-23"},
	} {
		t.Run(test.name, func(t *testing.T) {
			defer func() {
				if r := recover(); r != nil {
					t.Fatalf("OccurrenceDay(%q) with %s failed: %v", test.value, test.rule, r)
				}
			}()
			cal := allDayRuleSeries(t, test.start, test.rule)
			if test.rdate != "" {
				date := ical.NewProp(ical.PropRecurrenceDates)
				date.Params.Set(ical.ParamValue, string(ical.ValueDate))
				date.Value = test.rdate
				Master(cal).Props.Set(date)
			}
			rid := ical.NewProp(ical.PropRecurrenceID)
			rid.Value = test.value
			day, err := OccurrenceDay(cal, rid, Master(cal))
			if err != nil || day.Format(time.DateOnly) != test.want {
				t.Fatalf("OccurrenceDay(%q) with %s = %v, %v; want %s", test.value, test.rule, day, err, test.want)
			}
		})
	}
}

// An observance of a VTIMEZONE whose rule has an Easter offset outside the
// year begins at its DTSTART alone, and the zone's other rules still apply.
func TestTimeReadsZoneRulesWithEasterOffsetsWithinTheYear(t *testing.T) {
	cal := parse(t, "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:test\nBEGIN:VTIMEZONE\nTZID:Test Zone\n"+
		"BEGIN:STANDARD\nDTSTART:16010101T030000\nTZOFFSETFROM:+0200\nTZOFFSETTO:+0100\nRRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10\nEND:STANDARD\n"+
		"BEGIN:DAYLIGHT\nDTSTART:16010101T020000\nTZOFFSETFROM:+0100\nTZOFFSETTO:+0200\nRRULE:FREQ=YEARLY;BYEASTER=300\nEND:DAYLIGHT\n"+
		"END:VTIMEZONE\nEND:VCALENDAR\n")
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("reading a time in the zone failed: %v", r)
		}
	}()
	prop := ical.NewProp(ical.PropDateTimeStart)
	prop.Value = "20260701T120000"
	prop.Params.Set(ical.ParamTimezoneID, "Test Zone")
	if got, _, err := Time(cal, prop); err != nil || got.Format("-0700") != "+0100" {
		t.Fatalf("%s read as %v (%v), want offset +0100", prop.Value, got, err)
	}
}
