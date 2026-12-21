package alpscarddav

import (
	"net/http"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/emersion/go-vcard"
)

// sharedBook is a second address book in the same home set as testBook.
const sharedBook = "/ada/contacts/shared/"

func person(uid, name, email string) vcard.Card {
	card := vcard.Card{}
	card.SetValue(vcard.FieldVersion, "4.0")
	card.SetValue(vcard.FieldUID, uid)
	card.SetValue(vcard.FieldFormattedName, name)
	card.SetValue(vcard.FieldEmail, email)
	return card
}

// twoBooks is an account with Grace in its first address book and Alan in a
// second one.
func twoBooks(t *testing.T) *harness {
	t.Helper()
	h := newHarness(t)
	h.dav.more = []string{sharedBook}
	h.dav.save(testBook+"grace.vcf", grace("+1 555 0100"))
	h.dav.save(sharedBook+"alan.vcf", person("urn:uuid:alan", "Alan Turing", "alan@example.com"))
	return h
}

func listedPaths(h *harness, query string) []string {
	h.t.Helper()
	r := h.do("GET", "/contacts"+query, nil)
	h.expect(r, http.StatusOK)
	var list struct{ Contacts []ContactData }
	h.decode(r, &list)
	var paths []string
	for _, c := range list.Contacts {
		paths = append(paths, c.Path)
	}
	return paths
}

// The contact list read the first address book the server listed and no
// other, so a contact kept in a second book was never shown or suggested.
func TestContactsOfEveryAddressBookAreListed(t *testing.T) {
	h := twoBooks(t)
	got := strings.Join(listedPaths(h, ""), " ")
	if want := testBook + "grace.vcf " + sharedBook + "alan.vcf"; got != want {
		t.Fatalf("listed %q, want %q", got, want)
	}
	got = strings.Join(listedPaths(h, "?query=alan"), " ")
	if want := sharedBook + "alan.vcf"; got != want {
		t.Fatalf("the search found %q, want %q", got, want)
	}
}

// A contact is saved, filed and deleted in the address book it is in.
func TestAContactInAnotherAddressBookIsChangedThere(t *testing.T) {
	h := twoBooks(t)
	alan := sharedBook + "alan.vcf"

	opened := h.opened(alan)
	r := h.do("POST", "/contacts/"+pathParam(alan)+"/edit", map[string]any{
		"name": "Alan M. Turing", "email": "alan@example.com", "etag": opened.ETag,
	})
	h.expect(r, http.StatusOK)
	var saved struct{ Path string }
	h.decode(r, &saved)
	if saved.Path != alan {
		t.Fatalf("saved at %q, want %q", saved.Path, alan)
	}
	if got := valueOf(h.dav.get(t, alan).Card, vcard.FieldFormattedName); got != "Alan M. Turing" {
		t.Fatalf("stored name %q", got)
	}

	h.expect(h.do("POST", "/contacts/"+pathParam(alan)+"/categories", map[string]any{"categories": []string{"Work"}}), http.StatusOK)
	if got := valueOf(h.dav.get(t, alan).Card, vcard.FieldCategories); got != "Work" {
		t.Fatalf("stored categories %q", got)
	}

	h.expect(h.do("DELETE", "/contacts/"+pathParam(alan), nil), http.StatusOK)
	if got := strings.Join(listedPaths(h, ""), " "); got != testBook+"grace.vcf" {
		t.Fatalf("after the delete the list is %q", got)
	}
}

// A new contact goes to the first address book, and a recipient whose address
// any of the account's books already holds is left alone.
func TestANewContactGoesToTheFirstAddressBook(t *testing.T) {
	h := twoBooks(t)

	r := h.do("POST", "/contacts/create", map[string]any{"name": "Alan", "email": "ALAN@example.com"})
	h.expect(r, http.StatusOK)
	var known struct{ Path string }
	h.decode(r, &known)
	if want := sharedBook + "alan.vcf"; known.Path != want {
		t.Fatalf("a known recipient was saved at %q, want the card at %q left alone", known.Path, want)
	}

	r = h.do("POST", "/contacts/create", map[string]any{"name": "Edsger Dijkstra", "email": "edsger@example.com"})
	h.expect(r, http.StatusOK)
	var created struct{ Path string }
	h.decode(r, &created)
	if !strings.HasPrefix(created.Path, testBook) {
		t.Fatalf("created at %q, want a card in %q", created.Path, testBook)
	}
}

// A path is taken only inside one of the account's address books, and never
// as a book itself.
func TestOnlyPathsInsideAnAddressBookAreChanged(t *testing.T) {
	h := twoBooks(t)
	for _, p := range []string{
		sharedBook,
		testHome + "elsewhere/alan.vcf",
		sharedBook + "../elsewhere/alan.vcf",
		"/ada/contacts/shared-backup/alan.vcf",
	} {
		if r := h.do("DELETE", "/contacts/"+pathParam(p), nil); r.status != http.StatusForbidden {
			t.Errorf("DELETE of %q answered %d, want 403: %s", p, r.status, r.body)
		}
		r := h.do("POST", "/contacts/"+pathParam(p)+"/categories", map[string]any{"categories": []string{"Work"}})
		if r.status != http.StatusForbidden {
			t.Errorf("filing %q answered %d, want 403: %s", p, r.status, r.body)
		}
	}
	if len(listedPaths(h, "")) != 2 {
		t.Fatal("a refused request changed the address books")
	}
}

// A group is suggested from whichever address book holds it, and its members
// are the cards of that book.
func TestGroupsOfEveryAddressBookAreSuggested(t *testing.T) {
	h := twoBooks(t)
	group := vcard.Card{}
	group.SetValue(vcard.FieldVersion, "4.0")
	group.SetValue(vcard.FieldUID, "urn:uuid:codebreakers")
	group.SetValue(vcard.FieldFormattedName, "Codebreakers")
	group.SetValue(vcard.FieldKind, "group")
	group[vcard.FieldMember] = []*vcard.Field{{Value: "urn:uuid:alan"}}
	h.dav.save(sharedBook+"codebreakers.vcf", group)

	r := h.do("GET", "/contacts/group-suggestions?query=code", nil)
	h.expect(r, http.StatusOK)
	var groups []struct {
		Name    string
		Members []struct{ Name, Address string }
	}
	h.decode(r, &groups)
	if len(groups) != 1 || groups[0].Name != "Codebreakers" || len(groups[0].Members) != 1 || groups[0].Members[0].Address != "alan@example.com" {
		t.Fatalf("group suggestions = %+v", groups)
	}
}

// sharedBookFails stands in front of the CardDAV server as one whose second
// address book cannot be queried, and whose first cannot either once all is
// set.
func sharedBookFails(all *atomic.Bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "REPORT" && (strings.HasPrefix(r.URL.Path, sharedBook) || all.Load()) {
				http.Error(w, "storage offline", http.StatusInternalServerError)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// One address book that cannot be read took the whole list with it. The
// contacts of the others are listed, with the names of the books left out.
func TestAnUnreadableAddressBookLeavesTheOthersListed(t *testing.T) {
	var all atomic.Bool
	h := newHarnessWrapping(t, sharedBookFails(&all))
	h.dav.more = []string{sharedBook}
	h.dav.save(testBook+"grace.vcf", grace("+1 555 0100"))
	h.dav.save(sharedBook+"alan.vcf", person("urn:uuid:alan", "Alan Turing", "alan@example.com"))

	r := h.do("GET", "/contacts", nil)
	h.expect(r, http.StatusOK)
	var list struct {
		Contacts   []ContactData
		Unreadable []string `json:"unreadable_address_books"`
	}
	h.decode(r, &list)
	if len(list.Contacts) != 1 || list.Contacts[0].Path != testBook+"grace.vcf" {
		t.Fatalf("listed %+v, want Grace alone", list.Contacts)
	}
	if strings.Join(list.Unreadable, " ") != "shared" {
		t.Fatalf("unreadable address books %q, want the shared one named", list.Unreadable)
	}

	// A recipient the readable book holds is still left alone.
	r = h.do("POST", "/contacts/create", map[string]any{"name": "Grace", "email": "grace@example.com"})
	h.expect(r, http.StatusOK)
	var known struct{ Path string }
	h.decode(r, &known)
	if known.Path != testBook+"grace.vcf" {
		t.Fatalf("a known recipient was saved at %q", known.Path)
	}

	// With no book readable there is no list to show.
	all.Store(true)
	h.expect(h.do("GET", "/contacts", nil), http.StatusInternalServerError)
}

// A list every book answered names no unreadable book.
func TestAReadableAccountNamesNoUnreadableAddressBook(t *testing.T) {
	h := twoBooks(t)
	r := h.do("GET", "/contacts", nil)
	h.expect(r, http.StatusOK)
	if strings.Contains(string(r.body), "unreadable_address_books") {
		t.Fatalf("the list names unreadable address books: %s", r.body)
	}
}

// Groups are suggested from the books that can be read.
func TestGroupsAreSuggestedBesideAnUnreadableAddressBook(t *testing.T) {
	var all atomic.Bool
	h := newHarnessWrapping(t, sharedBookFails(&all))
	h.dav.more = []string{sharedBook}
	h.dav.save(testBook+"grace.vcf", grace("+1 555 0100"))
	group := vcard.Card{}
	group.SetValue(vcard.FieldVersion, "4.0")
	group.SetValue(vcard.FieldUID, "urn:uuid:navy")
	group.SetValue(vcard.FieldFormattedName, "Navy")
	group.SetValue(vcard.FieldKind, "group")
	group[vcard.FieldMember] = []*vcard.Field{{Value: "urn:uuid:grace"}}
	h.dav.save(testBook+"navy.vcf", group)

	r := h.do("GET", "/contacts/group-suggestions?query=navy", nil)
	h.expect(r, http.StatusOK)
	var groups []struct{ Name string }
	h.decode(r, &groups)
	if len(groups) != 1 || groups[0].Name != "Navy" {
		t.Fatalf("group suggestions = %+v", groups)
	}
}
