// Search All without MULTISEARCH but with SORT reads the dates of only the
// matches that can reach the page, and gives the same pages as without SORT.
package imap

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"testing"

	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
)

// envelopesAnswered matches each envelope the server sends.
var envelopesAnswered = regexp.MustCompile(`(?m)^\* \d+ FETCH .*ENVELOPE`)

// storyAccount spreads stories over INBOX and Archive, with shared dates.
func storyAccount(t *testing.T, s *memServer) *IMAPProvider {
	t.Helper()
	p := memIMAP(t, s,
		datedMessage("story 1", "Mon, 07 Sep 2026 10:00:00 +0000"),
		datedMessage("story 2", "Mon, 07 Sep 2026 10:00:00 +0000"),
		datedMessage("story 3", "Mon, 07 Sep 2026 09:00:00 +0000"),
		datedMessage("story 4", "Mon, 07 Sep 2026 09:00:00 +0000"),
		datedMessage("story 5", "Mon, 07 Sep 2026 09:00:00 +0000"),
		datedMessage("story 6", "Mon, 07 Sep 2026 08:00:00 +0000"),
		datedMessage("other", "Mon, 07 Sep 2026 11:00:00 +0000"))
	subscribe(t, s, "INBOX")
	addFolder(t, s, "Archive", true,
		datedMessage("story 7", "Mon, 07 Sep 2026 09:00:00 +0000"),
		datedMessage("story 8", "Mon, 07 Sep 2026 10:00:00 +0000"),
		datedMessage("story 9", "Mon, 07 Sep 2026 09:00:00 +0000"),
		datedMessage("story 10", "Mon, 07 Sep 2026 07:00:00 +0000"))
	return p
}

// Every page, in either order and at any page size, is the same with SORT as
// without it.
func TestSearchAllPagesTheSameWithAndWithoutSort(t *testing.T) {
	sorted := storyAccount(t, &memServer{caps: imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapSort: {}}})
	unsorted := storyAccount(t, &memServer{})

	for _, order := range []string{"desc", "asc"} {
		for _, size := range []int{1, 2, 3, 4} {
			for page := 0; page*size < 12; page++ {
				name := fmt.Sprintf("%s, %d a page, page %d", order, size, page)
				got, gotInfo, err := sorted.SearchMessages("*", "story", order, page, size)
				if err != nil {
					t.Fatalf("%s with SORT: %v", name, err)
				}
				want, wantInfo, err := unsorted.SearchMessages("*", "story", order, page, size)
				if err != nil {
					t.Fatalf("%s without SORT: %v", name, err)
				}
				if gotInfo.Total != 10 || wantInfo.Total != 10 {
					t.Errorf("%s: %d matches with SORT and %d without, want 10", name, gotInfo.Total, wantInfo.Total)
				}
				if fmt.Sprint(foundIn(got)) != fmt.Sprint(foundIn(want)) {
					t.Errorf("%s: %q with SORT, %q without", name, foundIn(got), foundIn(want))
				}
			}
		}
	}
}

// With SORT, the first page reads a few envelopes, not one per match.
func TestSearchAllWithSortReadsFewEnvelopes(t *testing.T) {
	s := &memServer{caps: imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapSort: {}}}
	var inbox, archive []string
	for i := 0; i < 20; i++ {
		inbox = append(inbox, datedMessage("news", fmt.Sprintf("Mon, 07 Sep 2026 %02d:00:00 +0000", i)))
		archive = append(archive, datedMessage("news", fmt.Sprintf("Tue, 08 Sep 2026 %02d:30:00 +0000", i)))
	}
	p := memIMAP(t, s, inbox...)
	subscribe(t, s, "INBOX")
	addFolder(t, s, "Archive", true, archive...)

	before := len(s.traffic.String())
	msgs, info, err := p.SearchMessages("*", "news", "desc", 0, 2)
	if err != nil {
		t.Fatal(err)
	}
	if info.Total != 40 || len(msgs) != 2 {
		t.Fatalf("%d rows of %d matches, want 2 of 40", len(msgs), info.Total)
	}
	if got := foundIn(msgs); fmt.Sprint(got) != "[Archive/20 Archive/19]" {
		t.Errorf("found %q, want the two newest in Archive", got)
	}
	// Four dates per folder, and the page's two rows.
	if n := len(envelopesAnswered.FindAllString(s.traffic.String()[before:], -1)); n > 10 {
		t.Errorf("%d envelopes read for a page of 2, want at most 10", n)
	}
}

// tiesNewestFirstSession answers SORT in reverse, so tied messages come newest
// first; RFC 5256 says they SHOULD come oldest first.
type tiesNewestFirstSession struct {
	imapserver.Session
}

func (s tiesNewestFirstSession) Sort(ctx context.Context, kind imapserver.NumKind, sortCriteria []imap.SortCriterion, charset string, searchCriteria *imap.SearchCriteria, options *imap.SortOptions) (*imap.SortData, error) {
	data, err := s.Session.Sort(ctx, kind, sortCriteria, charset, searchCriteria, options)
	if data != nil {
		slices.Reverse(data.All)
	}
	return data, err
}

// Tied messages in another order than alps' still give alps' pages.
func TestSearchAllWithSortKeepsTheOrderOfTiesOnAnyServer(t *testing.T) {
	s := &memServer{
		caps: imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapSort: {}},
		wrap: func(inner imapserver.Session) imapserver.Session { return tiesNewestFirstSession{inner} },
	}
	const date = "Mon, 07 Sep 2026 10:00:00 +0000"
	p := memIMAP(t, s,
		datedMessage("story 1", date), datedMessage("story 2", date),
		datedMessage("story 3", date), datedMessage("story 4", date))
	subscribe(t, s, "INBOX")

	for _, order := range []string{"desc", "asc"} {
		for page, want := range []string{"[INBOX/1]", "[INBOX/2]", "[INBOX/3]", "[INBOX/4]"} {
			msgs, info, err := p.SearchMessages("*", "story", order, page, 1)
			if err != nil {
				t.Fatalf("%s, page %d: %v", order, page, err)
			}
			if got := fmt.Sprint(foundIn(msgs)); got != want || info.Total != 4 {
				t.Errorf("%s, page %d: %s of %d matches, want %s of 4", order, page, got, info.Total, want)
			}
		}
	}
}

// datesOnlyServerReadsSession sorts UID 5 as the oldest match, as a server
// does for a Date header it can read and alps cannot.
type datesOnlyServerReadsSession struct {
	imapserver.Session
}

func (s datesOnlyServerReadsSession) Sort(ctx context.Context, kind imapserver.NumKind, sortCriteria []imap.SortCriterion, charset string, searchCriteria *imap.SearchCriteria, options *imap.SortOptions) (*imap.SortData, error) {
	data, err := s.Session.Sort(ctx, kind, sortCriteria, charset, searchCriteria, options)
	if data == nil || !slices.Contains(data.All, 5) {
		return data, err
	}
	data.All = slices.DeleteFunc(data.All, func(n uint32) bool { return n == 5 })
	if sortCriteria[0].Reverse {
		data.All = append(data.All, 5)
	} else {
		data.All = append([]uint32{5}, data.All...)
	}
	return data, err
}

// A message the server dates otherwise than alps keeps its place in its
// folder's order, so that paging shows every match once, at any page size.
func TestSearchAllWithSortShowsEachMatchOnce(t *testing.T) {
	s := &memServer{
		caps: imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapSort: {}},
		wrap: func(inner imapserver.Session) imapserver.Session { return datesOnlyServerReadsSession{inner} },
	}
	p := memIMAP(t, s,
		datedMessage("story 1", "Tue, 01 Sep 2026 10:00:00 +0000"),
		datedMessage("story 2", "Wed, 02 Sep 2026 10:00:00 +0000"),
		datedMessage("story 3", "Thu, 03 Sep 2026 10:00:00 +0000"),
		datedMessage("story 4", "Fri, 04 Sep 2026 10:00:00 +0000"),
		datedMessage("story 5", "Sun, 20 Mar 2016 13:03:34 0000"))
	subscribe(t, s, "INBOX")
	addFolder(t, s, "Archive", true,
		datedMessage("story 6", "Tue, 01 Sep 2026 22:00:00 +0000"),
		datedMessage("story 7", "Wed, 02 Sep 2026 22:00:00 +0000"),
		datedMessage("story 8", "Thu, 03 Sep 2026 22:00:00 +0000"))

	want := map[string]string{
		"desc": "[INBOX/4 Archive/3 INBOX/3 Archive/2 INBOX/2 Archive/1 INBOX/1 INBOX/5]",
		"asc":  "[INBOX/5 INBOX/1 Archive/1 INBOX/2 Archive/2 INBOX/3 Archive/3 INBOX/4]",
	}
	for _, order := range []string{"desc", "asc"} {
		for _, size := range []int{1, 2, 3} {
			var seen []string
			for page := 0; page*size < 8; page++ {
				msgs, info, err := p.SearchMessages("*", "story", order, page, size)
				if err != nil {
					t.Fatalf("%s, %d a page, page %d: %v", order, size, page, err)
				}
				if info.Total != 8 {
					t.Errorf("%s, %d a page, page %d: %d matches, want 8", order, size, page, info.Total)
				}
				seen = append(seen, foundIn(msgs)...)
			}
			if got := fmt.Sprint(seen); got != want[order] {
				t.Errorf("%s, %d a page: %s, want %s", order, size, got, want[order])
			}
		}
	}
}

// The merged list is as long as the matches there are, whatever page is asked
// for.
func TestMergeCandidatesHoldsTheMatchesAlone(t *testing.T) {
	folders := [][]searchCandidate{{{mailbox: "INBOX", uid: 1}, {mailbox: "INBOX", uid: 2}}, nil, {{mailbox: "Archive", uid: 1}}}
	for limit, want := range map[int]int{0: 0, 2: 2, 3: 3, 1_000_000: 3} {
		if merged := mergeCandidates(folders, "desc", limit); len(merged) != want || cap(merged) != want {
			t.Errorf("limit %d: %d matches in room for %d, want %d", limit, len(merged), cap(merged), want)
		}
	}
}
