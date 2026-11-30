package alpscarddav

import (
	"net/http"
	"reflect"
	"testing"

	"github.com/emersion/go-vcard"
)

func TestContactGroupSuggestionsExpandDeliverableMembers(t *testing.T) {
	h := newHarness(t)
	const graceUID = "b12783b0-2e83-49ab-8de9-84314050ae0b"
	const teamUID = "urn:uuid:f47114db-865b-4b7f-9fa9-fc901bfc688b"
	const nestedUID = "a7701e63-2914-46be-a9df-e6a3dd7d73e0"
	person := vcard.Card{}
	person.SetValue(vcard.FieldVersion, "3.0")
	person.SetValue(vcard.FieldUID, graceUID)
	person.SetValue(vcard.FieldFormattedName, "Grace Test")
	person.SetValue(vcard.FieldEmail, "grace@example.test")
	h.dav.save(testBook+"grace.vcf", person)

	group := func(uid, name, kind, member string, members ...string) vcard.Card {
		card := vcard.Card{}
		card.SetValue(vcard.FieldVersion, "4.0")
		card.SetValue(vcard.FieldUID, uid)
		card.SetValue(vcard.FieldFormattedName, name)
		card.SetValue(kind, "group")
		for _, value := range members {
			card[member] = append(card[member], &vcard.Field{Value: value})
		}
		return card
	}
	h.dav.save(testBook+"group.vcf", group(teamUID, "Project test team", vcard.FieldKind, vcard.FieldMember,
		"urn:uuid:"+graceUID, "urn:uuid:"+nestedUID, "mailto:GRACE@example.test", "urn:uuid:3a3df418-eba2-40fe-9e5b-86e7c50c2661"))
	h.dav.save(testBook+"nested.vcf", group(nestedUID, "Nested team", "X-ADDRESSBOOKSERVER-KIND", "X-ADDRESSBOOKSERVER-MEMBER",
		teamUID, "mailto:another%40example.test", "mailto:bad,not-an-address@example.test", "https://example.test/unlisted.vcf"))
	h.dav.save(testBook+"empty.vcf", group("empty-test-group", "Project test empty", vcard.FieldKind, vcard.FieldMember))

	result := h.do(http.MethodGet, "/contacts/group-suggestions?query=project", nil)
	h.expect(result, http.StatusOK)
	type member struct{ Name, Address string }
	var groups []struct {
		Name    string
		Members []member
	}
	h.decode(result, &groups)
	if len(groups) != 1 || groups[0].Name != "Project test team" {
		t.Fatalf("group suggestions = %+v", groups)
	}
	want := []member{{Name: "Grace Test", Address: "grace@example.test"}, {Address: "another@example.test"}}
	if !reflect.DeepEqual(groups[0].Members, want) {
		t.Errorf("expanded members = %+v, want %+v", groups[0].Members, want)
	}
}
