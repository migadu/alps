package alpscarddav

import (
	"errors"
	"fmt"
	"net/http"
	"net/mail"
	"net/url"
	"sort"
	"strings"

	"github.com/emersion/go-vcard"
	"github.com/google/uuid"
	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/carddav"
)

const legacyGroupKind = "X-ADDRESSBOOKSERVER-KIND"
const legacyGroupMember = "X-ADDRESSBOOKSERVER-MEMBER"

type groupMember struct {
	Name    string `json:"name"`
	Address string `json:"address"`
}

type contactGroupSuggestion struct {
	Name    string        `json:"name"`
	Members []groupMember `json:"members"`
}

func isContactGroup(card vcard.Card) bool {
	kind := card.Value(vcard.FieldKind)
	if kind == "" {
		kind = card.Value(legacyGroupKind)
	}
	return strings.EqualFold(strings.TrimSpace(kind), "group")
}

// A vCard UUID is sometimes spelled bare and sometimes as a URN.
func memberUID(value string) string {
	value = strings.TrimSpace(value)
	if id, err := uuid.Parse(value); err == nil {
		return id.String()
	}
	return value
}

func memberReferences(card vcard.Card) []string {
	var references []string
	for _, key := range []string{vcard.FieldMember, legacyGroupMember} {
		for _, field := range card[key] {
			references = append(references, field.Value)
		}
	}
	return references
}

func deliverableAddress(value string) string {
	if parsed, err := mail.ParseAddress(strings.TrimSpace(value)); err == nil {
		return parsed.Address
	}
	return ""
}

func addressFromMemberURI(reference string) string {
	uri, err := url.Parse(reference)
	if err != nil || !strings.EqualFold(uri.Scheme, "mailto") || uri.Opaque == "" {
		return ""
	}
	value, err := url.PathUnescape(uri.Opaque)
	if err != nil {
		return ""
	}
	return deliverableAddress(value)
}

func contactMember(card vcard.Card) groupMember {
	member := groupMember{Name: card.Value(vcard.FieldFormattedName)}
	if preferred := card.Preferred(vcard.FieldEmail); preferred != nil {
		member.Address = deliverableAddress(preferred.Value)
	}
	for _, field := range card[vcard.FieldEmail] {
		if member.Address != "" {
			break
		}
		member.Address = deliverableAddress(field.Value)
	}
	return member
}

func expandContactGroup(cards []carddav.AddressObject, byUID map[string]int, root int) []groupMember {
	visited := map[int]bool{root: true}
	seenAddresses := make(map[string]bool)
	pending := memberReferences(cards[root].Card)
	var members []groupMember
	for len(pending) > 0 {
		ref := strings.TrimSpace(pending[0])
		pending = pending[1:]
		member := groupMember{Address: addressFromMemberURI(ref)}
		if member.Address == "" {
			i, found := byUID[memberUID(ref)]
			if !found || i < 0 || visited[i] {
				continue
			}
			visited[i] = true
			card := cards[i].Card
			if isContactGroup(card) {
				pending = append(pending, memberReferences(card)...)
				continue
			}
			member = contactMember(card)
		}
		key := strings.ToLower(member.Address)
		if key != "" && !seenAddresses[key] {
			seenAddresses[key] = true
			members = append(members, member)
		}
	}
	return members
}

func (p *plugin) contactGroupSuggestions(ctx *alps.Context) error {
	query := strings.ToLower(strings.TrimSpace(ctx.QueryParam("query")))
	groups := []contactGroupSuggestion{}
	if query == "" {
		return ctx.JSON(http.StatusOK, groups)
	}
	client, books, err := p.clientWithAddressBooks(ctx.Request.Context(), ctx.Session)
	if errors.Is(err, errNoAddressBook) {
		return ctx.JSON(http.StatusOK, groups)
	}
	if err != nil {
		return err
	}
	// A book that cannot be read is left out, as the contact list leaves it
	// out; with none readable the request fails.
	var failed int
	var failure error
	for _, book := range books {
		found, err := groupSuggestionsIn(ctx, client, book.Path, query)
		if err != nil {
			if ctx.Request.Context().Err() != nil {
				return err
			}
			if failure == nil {
				failure = err
			}
			failed++
			p.srv.Logger().Printf("carddav: address book %q could not be read: %v", book.Path, err)
			continue
		}
		groups = append(groups, found...)
	}
	if failed == len(books) {
		return failure
	}
	sort.SliceStable(groups, func(i, j int) bool { return groups[i].Name < groups[j].Name })
	return ctx.JSON(http.StatusOK, groups)
}

// groupSuggestionsIn returns one address book's groups that match query, each
// with its members. A member is looked up among the cards of the same book.
func groupSuggestionsIn(ctx *alps.Context, client *carddav.Client, book, query string) ([]contactGroupSuggestion, error) {
	var groups []contactGroupSuggestion
	// Resolve references from this address book's objects. No member URI
	// initiates a separate request.
	cards, err := client.QueryAddressBook(ctx.Request.Context(), book, &carddav.AddressBookQuery{
		FilterTest: carddav.FilterAllOf,
		DataRequest: carddav.AddressDataRequest{Props: []string{
			vcard.FieldUID, vcard.FieldFormattedName, vcard.FieldEmail, vcard.FieldKind, vcard.FieldMember,
			legacyGroupKind, legacyGroupMember,
		}},
	})
	if err != nil {
		return nil, fmt.Errorf("query address book group members: %w", err)
	}
	byUID := make(map[string]int, len(cards))
	for i, object := range cards {
		uid := memberUID(object.Card.Value(vcard.FieldUID))
		if uid == "" {
			continue
		}
		if _, duplicate := byUID[uid]; duplicate {
			byUID[uid] = -1
		} else {
			byUID[uid] = i
		}
	}
	for i, object := range cards {
		card := object.Card
		if !isContactGroup(card) {
			continue
		}
		name := card.Value(vcard.FieldFormattedName)
		if name == "" || (!strings.Contains(strings.ToLower(name), query) &&
			!strings.Contains(strings.ToLower(card.Value(vcard.FieldEmail)), query)) {
			continue
		}
		if members := expandContactGroup(cards, byUID, i); len(members) > 0 {
			groups = append(groups, contactGroupSuggestion{Name: name, Members: members})
		}
	}
	return groups, nil
}
