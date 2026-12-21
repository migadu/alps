package alpscarddav

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strings"
	"time"

	"github.com/emersion/go-vcard"
	"github.com/google/uuid"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/davsave"
	"github.com/migadu/go-webdav"
	"github.com/migadu/go-webdav/carddav"
)

type ContactProperty struct {
	Value string `json:"value"`
	Type  string `json:"type,omitempty"`
	// Position among the last saved nonempty copies; -1 adds a new copy.
	// Only newer editors send it. Legacy clients retain value/order matching.
	SourceIndex *int `json:"source_index,omitempty"`
}

type ContactData struct {
	UID          string            `json:"uid"`
	Name         string            `json:"name"`
	Group        bool              `json:"group,omitempty"`
	Email        string            `json:"email"`
	Emails       []ContactProperty `json:"emails,omitempty"`
	Phone        string            `json:"phone,omitempty"`
	Phones       []ContactProperty `json:"phones,omitempty"`
	Organization string            `json:"organization,omitempty"`
	Title        string            `json:"title,omitempty"`
	Address      string            `json:"address,omitempty"`
	Birthday     string            `json:"birthday,omitempty"`
	Note         string            `json:"note,omitempty"`
	URL          string            `json:"url,omitempty"`
	Nickname     string            `json:"nickname,omitempty"`
	Avatar       string            `json:"avatar,omitempty"`
	Categories   []string          `json:"categories,omitempty"`
	Revision     string            `json:"revision,omitempty"`
	PublicKey    string            `json:"public_key,omitempty"`
	Path         string            `json:"path"`
	// The version this was read at. An edit sends it back, and is refused
	// with 412 if the card has been saved elsewhere since.
	ETag string `json:"etag,omitempty"`
	// Address part by part, which the page edits: see setAddressParts.
	// Absent for a card without one.
	AddressParts *PostalAddress `json:"address_parts,omitempty"`
}

// PostalAddress is an ADR's seven components (RFC 6350, 6.3.1) as the page
// shows and edits them: their escapes undone, and trimmed.
type PostalAddress struct {
	POBox      string `json:"po_box,omitempty"`
	Extended   string `json:"extended,omitempty"`
	Street     string `json:"street,omitempty"`
	Locality   string `json:"locality,omitempty"`
	Region     string `json:"region,omitempty"`
	PostalCode string `json:"postal_code,omitempty"`
	Country    string `json:"country,omitempty"`
}

// components are a's parts in the order of an ADR value's, each trimmed.
func (a PostalAddress) components() [7]string {
	parts := [7]string{a.POBox, a.Extended, a.Street, a.Locality, a.Region, a.PostalCode, a.Country}
	for i := range parts {
		parts[i] = strings.TrimSpace(parts[i])
	}
	return parts
}

// postalAddressOf is the address f holds, as the page is given it.
func postalAddressOf(f *vcard.Field) PostalAddress {
	c := addressComponents(f.Value)
	part := func(i int) string { return strings.TrimSpace(unescapeText(c[i])) }
	return PostalAddress{
		POBox: part(0), Extended: part(1), Street: part(2), Locality: part(3),
		Region: part(4), PostalCode: part(5), Country: part(6),
	}
}

type ContactDetailData struct {
	ContactData
	VCard string `json:"vcard"`
}

func extractTypedProperties(fields []*vcard.Field) []ContactProperty {
	var props []ContactProperty
	for _, f := range fields {
		val := strings.TrimSpace(f.Value)
		if val == "" {
			continue
		}
		props = append(props, ContactProperty{
			Value: val,
			Type:  shownType(f),
		})
	}
	return props
}

// shownType is the one type the page shows for an address or a number: the
// first that is not "pref", in lower case.
func shownType(f *vcard.Field) string {
	for _, t := range f.Params.Types() {
		t = strings.TrimSpace(t)
		if strings.EqualFold(t, "pref") || t == "" {
			continue
		}
		return strings.ToLower(t)
	}
	return ""
}

// setShownType gives f the type the page sent for it, when that is not the
// one it showed. The page shows one type, so a new one replaces them all,
// but for "pref", which says which address is preferred rather than what
// kind it is. The field's other parameters stay.
func setShownType(f *vcard.Field, t string) {
	t = strings.ToLower(strings.TrimSpace(t))
	if t == shownType(f) {
		return
	}
	var types []string
	for _, old := range f.Params[vcard.ParamType] {
		if strings.EqualFold(strings.TrimSpace(old), "pref") {
			types = append(types, old)
		}
	}
	if t != "" {
		types = append(types, strings.ToUpper(t))
	}
	if len(types) == 0 {
		delete(f.Params, vcard.ParamType)
		return
	}
	if f.Params == nil {
		f.Params = vcard.Params{}
	}
	f.Params[vcard.ParamType] = types
}

func extractContactData(card vcard.Card, path string) ContactData {
	fn := ""
	if f := card.Preferred(vcard.FieldFormattedName); f != nil {
		fn = f.Value
	}
	emails := extractTypedProperties(card[vcard.FieldEmail])
	email := ""
	if f := card.Preferred(vcard.FieldEmail); f != nil {
		email = f.Value
	} else if len(emails) > 0 {
		email = emails[0].Value
	}
	uid := ""
	if f := card.Preferred(vcard.FieldUID); f != nil {
		uid = f.Value
	}
	phones := extractTypedProperties(card[vcard.FieldTelephone])
	phone := ""
	if f := card.Preferred(vcard.FieldTelephone); f != nil {
		phone = f.Value
	} else if len(phones) > 0 {
		phone = phones[0].Value
	}
	org := ""
	if f := card.Preferred(vcard.FieldOrganization); f != nil {
		org = f.Value
	}
	title := ""
	if f := card.Preferred(vcard.FieldTitle); f != nil {
		title = f.Value
	}
	note := ""
	if f := card.Preferred(vcard.FieldNote); f != nil {
		note = f.Value
	}
	urlVal := ""
	if f := card.Preferred(vcard.FieldURL); f != nil {
		urlVal = f.Value
	}
	nickname := ""
	if f := card.Preferred(vcard.FieldNickname); f != nil {
		nickname = shownListValue(f.Value)
	}
	avatar := ""
	if f := card.Preferred(vcard.FieldPhoto); f != nil {
		avatar = f.Value
		if !strings.HasPrefix(avatar, "data:") && !strings.HasPrefix(avatar, "http") {
			mime := "image/jpeg"
			if types, ok := f.Params["TYPE"]; ok && len(types) > 0 {
				mime = "image/" + strings.ToLower(types[0])
			}
			avatar = "data:" + mime + ";base64," + avatar
		}
	}
	birthday := ""
	if f := card.Preferred(vcard.FieldBirthday); f != nil {
		birthday = birthdayOf(f)
	}

	addrStr := ""
	var addrParts *PostalAddress
	if f := card.Preferred(vcard.FieldAddress); f != nil {
		addrStr = addressLine(f)
		parts := postalAddressOf(f)
		addrParts = &parts
	}

	categories := cardCategories(card)

	revision := ""
	if f := card.Preferred(vcard.FieldRevision); f != nil {
		revision = f.Value
	}

	publicKey := ""
	if f := card.Preferred(vcard.FieldKey); f != nil {
		publicKey = f.Value
	}

	return ContactData{
		UID:          uid,
		Name:         fn,
		Group:        isContactGroup(card),
		Email:        email,
		Emails:       emails,
		Phone:        phone,
		Phones:       phones,
		Organization: org,
		Title:        title,
		Address:      addrStr,
		AddressParts: addrParts,
		Birthday:     birthday,
		Note:         note,
		URL:          urlVal,
		Nickname:     nickname,
		Avatar:       avatar,
		Categories:   categories,
		Revision:     revision,
		PublicKey:    publicKey,
		Path:         path,
	}
}

// appleDate is a date in the form Apple's apps write a birthday in, extended
// or basic, with whatever follows the day left out.
var appleDate = regexp.MustCompile(`^(\d{4})-?(\d{2})-?(\d{2})`)

// yearlessDate is a date without a year as the page writes it, `--1031`
// (RFC 6350), or `--10-31`.
var yearlessDate = regexp.MustCompile(`^--(\d{2})-?(\d{2})$`)

// birthdayOf is a BDAY field's value as the page is given it. Apple's apps
// write a birthday without a year as one in 1604 and name that year in a
// parameter, `BDAY;X-APPLE-OMIT-YEAR=1604:1604-10-31`. Such a birthday is
// given in the vCard form of a date without a year, `--1031`, which the page
// shows as a day and a month; passed on as it was, it read as a date in 1604.
func birthdayOf(f *vcard.Field) string {
	if omitted := f.Params.Get("X-APPLE-OMIT-YEAR"); omitted != "" {
		if m := appleDate.FindStringSubmatch(strings.TrimSpace(f.Value)); m != nil && m[1] == omitted {
			return "--" + m[2] + m[3]
		}
	}
	return f.Value
}

func parseObjectPath(s string) (string, error) {
	p, err := url.PathUnescape(s)
	if err != nil {
		err = fmt.Errorf("failed to parse path: %v", err)
		return "", alps.NewHTTPError(http.StatusBadRequest, err)
	}
	return p, nil
}

// errChangedElsewhere answers a save made against a version that is no longer
// the stored one: most often the user's own phone saved the card while it was
// open here.
var errChangedElsewhere = alps.NewHTTPError(http.StatusPreconditionFailed, "changed elsewhere since it was opened")

// errContactGone answers a read of a card that is no longer stored: most
// often deleted on another device since the page listed it.
var errContactGone = alps.NewHTTPError(http.StatusNotFound, "deleted elsewhere since it was listed")

// cardReadFailed answers a card the CardDAV server did not return. One that
// is no longer stored is errContactGone, for a write that reads the card
// first as for the read itself: the browser can then tell a contact deleted
// elsewhere from an outage, which is all anything else is taken for.
func cardReadFailed(err error) error {
	var refused *webdav.HTTPError
	if errors.As(err, &refused) && refused.Code == http.StatusNotFound {
		return errContactGone
	}
	return fmt.Errorf("failed to query CardDAV address: %v", err)
}

// deleteFailed answers a delete the CardDAV server did not carry out. A card
// already gone is not one: davsave.Delete takes it as deleted, since that is
// what was asked for, and a second click or a delete made on another device
// no longer reads as a failure. A refusal keeps its status, so the browser
// can tell a read-only address book (403) or a version conflict (409, 412)
// from an outage; anything else is an internal error.
func deleteFailed(what string, err error) error {
	if errors.Is(err, davsave.ErrConflict) {
		return errChangedElsewhere
	}
	var refused *davsave.StatusError
	if errors.As(err, &refused) {
		switch refused.Code {
		case http.StatusForbidden:
			return alps.NewHTTPError(http.StatusForbidden, "the server does not allow deleting it")
		case http.StatusConflict:
			return alps.NewHTTPError(http.StatusConflict, "the server cannot delete it as it is")
		}
	}
	return fmt.Errorf("failed to delete %s: %w", what, err)
}

// putCard writes card to objectPath, conditional on etag when there is one, and
// returns the ETag of the version written. createOnly refuses an existing path.
func (p *plugin) putCard(ctx *alps.Context, c *carddav.Client, objectPath string, card vcard.Card, etag string, createOnly bool) (string, error) {
	var buf bytes.Buffer
	if err := encodeCard(&buf, card); err != nil {
		return "", fmt.Errorf("failed to encode address object: %v", err)
	}
	target := davsave.URL(p.requestConnection(ctx).url, objectPath)
	var newETag string
	var err error
	if createOnly {
		newETag, err = davsave.Create(ctx.Request.Context(), p.httpClient(ctx), target, vcard.MIMEType, buf.Bytes())
	} else {
		newETag, err = davsave.Put(ctx.Request.Context(), p.httpClient(ctx), target, vcard.MIMEType, buf.Bytes(), etag)
	}
	if errors.Is(err, davsave.ErrConflict) {
		return "", errChangedElsewhere
	}
	if err != nil {
		return "", fmt.Errorf("failed to put address object: %v", err)
	}
	if newETag == "" {
		// Withheld (see davsave.Put). Read back, or the next save from the same
		// editor would carry no version to be checked against.
		if fresh, err := c.GetAddressObject(ctx.Request.Context(), objectPath); err == nil {
			newETag = fresh.ETag
		}
	}
	return newETag, nil
}

// cardCategories is every category of a card: RFC 6350 allows several
// CATEGORIES lines, and each counts. Read from the preferred line alone, the
// others' categories were not shown, and the next write dropped them.
func cardCategories(card vcard.Card) []string {
	var categories []string
	seen := make(map[string]bool)
	for _, f := range categoryFields(card) {
		for _, cat := range listElements(f.Value) {
			if !seen[cat] {
				seen[cat] = true
				categories = append(categories, cat)
			}
		}
	}
	return categories
}

// categoryFields are a card's CATEGORIES lines, the preferred one first.
func categoryFields(card vcard.Card) []*vcard.Field {
	first := card.Preferred(vcard.FieldCategories)
	if first == nil {
		return nil
	}
	fields := []*vcard.Field{first}
	for _, f := range card[vcard.FieldCategories] {
		if f != first {
			fields = append(fields, f)
		}
	}
	return fields
}

// setCategories gives a card the categories the page sent, blank names
// dropped, and drops the property when none are left.
//
// The stored lines are changed in place, as setShownField changes a field
// the page shows: replaced by one bare CATEGORIES, they lost Apple's group,
// which ties the property to its label, their parameters, and every line but
// one. A line other than the preferred one keeps what it holds but the
// categories removed, and goes when none are left; the preferred line holds
// the rest, a category added among them, and is left as written when they
// are the ones it held.
func setCategories(card vcard.Card, categories []string) {
	wanted := make(map[string]bool)
	var valid []string
	for _, cat := range categories {
		cat = strings.TrimSpace(cat)
		if cat != "" && !wanted[cat] {
			wanted[cat] = true
			valid = append(valid, cat)
		}
	}
	fields := categoryFields(card)
	if len(fields) == 0 {
		if len(valid) > 0 {
			card.Add(vcard.FieldCategories, &vcard.Field{Value: listValue(valid)})
		}
		return
	}

	held := make(map[string]bool)
	dropped := make(map[*vcard.Field]bool)
	for _, f := range fields[1:] {
		elements := listElements(f.Value)
		var still []string
		for _, cat := range elements {
			if wanted[cat] {
				still = append(still, cat)
				held[cat] = true
			}
		}
		if len(still) == 0 {
			dropped[f] = true
		} else if len(still) < len(elements) {
			f.Value = listValue(still)
		}
	}

	first := fields[0]
	var rest []string
	// A name may belong to several stored properties (for example the same
	// word in two ALTID language variants). Keep it in every property where
	// it was retained; only genuinely new names go into the preferred one.
	for _, cat := range listElements(first.Value) {
		if wanted[cat] {
			rest = append(rest, cat)
			held[cat] = true
		}
	}
	for _, cat := range valid {
		if !held[cat] {
			rest = append(rest, cat)
		}
	}
	if len(rest) == 0 {
		dropped[first] = true
	} else if !sameSet(listElements(first.Value), rest) {
		first.Value = listValue(rest)
	}

	var kept []*vcard.Field
	for _, f := range card[vcard.FieldCategories] {
		if !dropped[f] {
			kept = append(kept, f)
		}
	}
	if len(kept) == 0 {
		delete(card, vcard.FieldCategories)
		return
	}
	card[vcard.FieldCategories] = kept
}

// sameSet reports whether a and b hold the same strings, in any order.
func sameSet(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	in := make(map[string]int)
	for _, s := range a {
		in[s]++
	}
	for _, s := range b {
		if in[s] == 0 {
			return false
		}
		in[s]--
	}
	return true
}

// addressShown is the order the page shows an address's parts in, as
// indexes into an ADR value's seven: the street, the extended address, the
// post office box, locality, region, postal code and country.
var addressShown = []int{2, 1, 0, 3, 4, 5, 6}

// addressComponents is an ADR value's seven components, as written: an ADR
// is held with its escapes in place (see structuredProperties).
func addressComponents(value string) []string {
	components := splitAt(value, ';')
	for len(components) < 7 {
		components = append(components, "")
	}
	return components
}

// addressLine is an address as the page shows it: its parts on one line,
// their escapes undone.
func addressLine(f *vcard.Field) string {
	components := addressComponents(f.Value)
	var parts []string
	for _, i := range addressShown {
		if components[i] != "" {
			parts = append(parts, unescapeText(components[i]))
		}
	}
	return strings.Join(parts, ", ")
}

// componentValue is a component written for text the page sent: one value,
// a comma in it escaped.
var componentValue = strings.NewReplacer(`\`, `\\`, "\n", `\n`, ",", `\,`, ";", `\;`).Replace

// addShown adds f to a field the page shows one copy of, as the copy it
// shows from then on: the page reads the preferred copy, so f goes first and
// is marked preferred when another copy is. Appended, a value typed in place
// of a cleared copy was not the one the page read back, and the next edit of
// it changed another copy.
func addShown(card vcard.Card, field string, f *vcard.Field) {
	for _, other := range card[field] {
		if other.Params.Get(vcard.ParamPreferred) != "" {
			if f.Params == nil {
				f.Params = vcard.Params{}
			}
			f.Params.Set(vcard.ParamPreferred, "1")
		} else if other.Params.HasType("pref") && !f.Params.HasType("pref") {
			if f.Params == nil {
				f.Params = vcard.Params{}
			}
			f.Params.Add(vcard.ParamType, "pref")
		}
	}
	card[field] = append([]*vcard.Field{f}, card[field]...)
}

// setAddress writes the line the page sent in place of the address it
// showed, f, or as the card's address when it had none; an empty line
// removes f. The card's other addresses stay.
//
// The line is split back into the parts it was made of while it still has
// one part per part of f and none of those parts holds a comma, which the
// line's own commas could not be told from: an edit of the city is an edit
// of the city. An ambiguous line is a separate unstructured address, kept
// beside the original components and their metadata. Later line edits of
// that street-only copy replace it without adding another address.
func setAddress(card vcard.Card, f *vcard.Field, line string) {
	line = strings.TrimSpace(line)
	if f == nil {
		if line != "" {
			addShown(card, vcard.FieldAddress, &vcard.Field{Value: ";;" + componentValue(line) + ";;;;"})
		}
		return
	}
	if line == "" {
		removeField(card, vcard.FieldAddress, f)
		return
	}
	if line == strings.TrimSpace(addressLine(f)) {
		return
	}

	old := addressComponents(f.Value)
	var shown []int
	splittable := true
	for _, i := range addressShown {
		if old[i] != "" {
			shown = append(shown, i)
			splittable = splittable && !strings.Contains(old[i], ",")
		}
	}
	components := append([]string(nil), old...)
	if len(shown) == 1 && shown[0] == 2 {
		// An unstructured line is already wholly in the street component.
		components[2] = componentValue(line)
	} else if parts := strings.Split(line, ","); splittable && len(parts) == len(shown) {
		for k, i := range shown {
			if part := strings.TrimSpace(parts[k]); part != strings.TrimSpace(unescapeText(old[i])) {
				components[i] = componentValue(part)
			}
		}
	} else {
		setAddress(card, nil, line)
		return
	}
	f.Value = strings.Join(components, ";")
	delete(f.Params, "LABEL")
	delete(f.Params, "GEO")
}

// setAddressParts writes the parts the page sent in place of the address it
// showed, f, or as the card's address when it had none; with every part
// empty it removes f. The card's other addresses stay.
//
// Only the parts that changed are written, each as the one value typed. A
// part sent back as the page was given it stays as written, a list among
// them. The line setAddress reads could not say which part was which once
// its shape changed, and an edit then made the whole line the street: the
// city, region, postal code and country went into it, and the post office
// box, which the line does not show, was lost. The address keeps its
// parameters, its type among them, but for a label and a position once a
// part changes, as they describe the address it was.
func setAddressParts(card vcard.Card, f *vcard.Field, parts PostalAddress) {
	given := parts.components()
	if given == ([7]string{}) {
		if f != nil {
			removeField(card, vcard.FieldAddress, f)
		}
		return
	}
	if f == nil {
		written := make([]string, len(given))
		for i, part := range given {
			written[i] = componentValue(part)
		}
		addShown(card, vcard.FieldAddress, &vcard.Field{Value: strings.Join(written, ";")})
		return
	}
	components := addressComponents(f.Value)
	changed := false
	for i, part := range given {
		if part != strings.TrimSpace(unescapeText(components[i])) {
			components[i] = componentValue(part)
			changed = true
		}
	}
	if !changed {
		return
	}
	f.Value = strings.Join(components, ";")
	delete(f.Params, "LABEL")
	delete(f.Params, "GEO")
}

// removeField takes f out of the card's copies of field, and the field out
// of the card with its last copy.
func removeField(card vcard.Card, field string, f *vcard.Field) {
	var kept []*vcard.Field
	for _, other := range card[field] {
		if other != f {
			kept = append(kept, other)
		}
	}
	if len(kept) == 0 {
		delete(card, field)
	} else {
		card[field] = kept
	}
}

// A changed key can use a different representation from the old value. Keep
// identity and preference parameters, but make the value's encoding match it.
// v3 binary keys stay binary when their edited value is still valid base64;
// otherwise v3 uses text. v4 distinguishes a URI (including data:) from text.
func setKeyRepresentation(card vcard.Card, f *vcard.Field, value string) {
	if f.Params == nil {
		f.Params = make(vcard.Params)
	}
	delete(f.Params, "MEDIATYPE") // describes the previous value's data
	if card.Value(vcard.FieldVersion) == "3.0" && strings.EqualFold(f.Params.Get("ENCODING"), "b") {
		if _, err := base64.StdEncoding.DecodeString(value); err == nil {
			f.Params.Set("ENCODING", "b")
			delete(f.Params, "VALUE") // binary is v3's default
			return
		}
	}
	delete(f.Params, "ENCODING")
	if uri, err := url.Parse(value); card.Value(vcard.FieldVersion) != "3.0" && err == nil && uri.IsAbs() {
		f.Params.Set("VALUE", "uri")
	} else {
		f.Params.Set("VALUE", "text")
	}
}

func touchRevision(card vcard.Card) {
	card[vcard.FieldRevision] = []*vcard.Field{{Value: time.Now().UTC().Format("20060102T150405Z")}}
}

func registerRoutes(p *plugin) {
	p.addRoute(http.MethodGet, "/contacts", func(ctx *alps.Context) error {
		queryText := ctx.QueryParam("query")

		c, addressBooks, err := p.clientWithAddressBooks(ctx.Request.Context(), ctx.Session)
		if err != nil {
			if errors.Is(err, errNoAddressBook) {
				return ctx.JSON(http.StatusOK, map[string]interface{}{"contacts": []ContactData{}, "query": queryText})
			}
			return err
		}

		// The whole card, which an empty address-data request asks for. The
		// listing is read for more than its rows' names and addresses: the
		// sidebar's categories and Favorites, the rows' photos, nicknames,
		// organisations and dates, and the key the composer encrypts to. It
		// asked for FN, EMAIL, TEL and UID only, and a server that answers
		// with just the properties asked for (RFC 6352, 10.4), as go-webdav's
		// does, gave every card without the rest.
		query := carddav.AddressBookQuery{
			DataRequest: carddav.AddressDataRequest{},
			PropFilters: []carddav.PropFilter{{
				Name: vcard.FieldFormattedName,
			}},
		}

		if queryText != "" {
			query.PropFilters = []carddav.PropFilter{
				{
					Name:        vcard.FieldFormattedName,
					TextMatches: []carddav.TextMatch{{Text: queryText}},
				},
				{
					Name:        vcard.FieldEmail,
					TextMatches: []carddav.TextMatch{{Text: queryText}},
				},
			}
		}

		aos, unreadable, err := p.queryAddressBooks(ctx.Request.Context(), c, addressBooks, &query)
		if err != nil {
			return fmt.Errorf("failed to query CardDAV addresses: %v", err)
		}

		var contacts []ContactData
		for _, ao := range aos {
			contact := extractContactData(ao.Card, ao.Path)
			contact.ETag = ao.ETag
			contacts = append(contacts, contact)
		}

		listing := map[string]interface{}{
			"contacts": contacts,
			"query":    queryText,
		}
		if len(unreadable) > 0 {
			// The list is short of these books' contacts, and the page says so.
			listing["unreadable_address_books"] = unreadable
		}
		return ctx.JSON(http.StatusOK, listing)
	})

	p.addRoute(http.MethodGet, "/contacts/group-suggestions", p.contactGroupSuggestions)
	p.addRoute(http.MethodGet, "/contacts/{path}", func(ctx *alps.Context) error {
		path, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}

		c, _, err := p.clientWithAddressBooks(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		ao, err := c.GetAddressObject(ctx.Request.Context(), path)
		if err != nil {
			return cardReadFailed(err)
		}

		contact := extractContactData(ao.Card, ao.Path)
		contact.ETag = ao.ETag
		return ctx.JSON(http.StatusOK, ContactDetailData{
			ContactData: contact,
			// Note: Full vCard could be useful if editing is implemented
		})
	})

	updateContact := func(ctx *alps.Context) error {
		var req struct {
			ContactData
			// What the page last held for each field in ChangedFields.
			// Clearing the copy the page shows makes the server's next copy
			// the preferred one, which the page never showed; a value typed
			// into the empty field is then a new copy, not that one's
			// replacement.
			ChangedFrom map[string]string `json:"changed_from"`
			// Nil retains the whole-form contract for older clients. An empty
			// list means that none of the displayed single-copy fields changed.
			ChangedFields []string `json:"changed_fields"`
			// A create that wants the card it describes, whoever else has its
			// address: the contact editor's. Without it a create of an address
			// the book already holds leaves that card alone and answers with
			// its path, which suits the composer saving each recipient but not
			// a contact the user is typing in.
			AllowDuplicate bool `json:"allow_duplicate"`
			// One identity for every retry of the editor's new contact.
			CreationID string `json:"creation_id"`
			// What the page last held of the address part by part, sent by a
			// page that edits it so, with the parts in AddressParts. A page
			// that does not sends the parts it was given back with the rest of
			// the card, and its edit is the line, Address.
			AddressPartsFrom *PostalAddress `json:"address_parts_from"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		creationID := uuid.New()
		if req.CreationID != "" {
			var err error
			creationID, err = uuid.Parse(req.CreationID)
			if err != nil || creationID == uuid.Nil {
				return alps.NewHTTPError(http.StatusBadRequest, fmt.Errorf("invalid contact creation identity"))
			}
		}

		changed := func(field string) bool {
			if req.ChangedFields == nil {
				return true
			}
			for _, name := range req.ChangedFields {
				if name == field {
					return true
				}
			}
			return false
		}
		// unseen reports whether the copy the server would change for the
		// field the page calls name is one the page did not show: its value,
		// as the page reads it, is not the one the page last held.
		unseen := func(name, shown string) bool {
			from, ok := req.ChangedFrom[name]
			return ok && strings.TrimSpace(from) != strings.TrimSpace(shown)
		}

		// The empty case is /contacts/create, where there is no {path} at all and
		// url.PathUnescape("") returns "" with no error. A non-nil error here is
		// therefore a genuinely malformed path, and it was DISCARDED — the
		// comment said so and then did nothing. addressObjectPath was left "",
		// which every branch below reads as "this is a create", so editing a
		// contact through a malformed path silently made a second one instead.
		// The stale err was then shadowed on the next line and gone.
		addressObjectPath, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}

		c, addressBooks, err := p.clientWithAddressBooks(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}
		// A new contact goes to the first address book. An edit stays in the
		// book that holds the card.
		addressBook := &addressBooks[0]

		// An edit addresses an existing object, and the object it addresses is
		// then written back through PutAddressObject. Unconstrained, that writes
		// a vCard over whatever the path names — including an object in a
		// collection that is not one of the account's address books.
		if addressObjectPath != "" {
			addressObjectPath, addressBook, err = requireObjectPathIn(addressObjectPath, addressBooks)
			if err != nil {
				return err
			}
		}

		// Deduplication check for new contacts
		var candidateEmails []string
		if req.Email != "" {
			candidateEmails = append(candidateEmails, req.Email)
		}
		for _, em := range req.Emails {
			v := strings.TrimSpace(em.Value)
			if v != "" {
				already := false
				for _, c := range candidateEmails {
					if strings.EqualFold(c, v) {
						already = true
						break
					}
				}
				if !already {
					candidateEmails = append(candidateEmails, v)
				}
			}
		}

		if addressObjectPath == "" && !req.AllowDuplicate && len(candidateEmails) > 0 {
			query := carddav.AddressBookQuery{
				DataRequest: carddav.AddressDataRequest{
					Props: []string{vcard.FieldEmail},
				},
				PropFilters: []carddav.PropFilter{
					{
						Name: vcard.FieldEmail,
					},
				},
			}
			if aos, _, err := p.queryAddressBooks(ctx.Request.Context(), c, addressBooks, &query); err == nil {
				for _, existingAo := range aos {
					for _, existingEmailField := range existingAo.Card[vcard.FieldEmail] {
						for _, candidate := range candidateEmails {
							if strings.EqualFold(strings.TrimSpace(existingEmailField.Value), strings.TrimSpace(candidate)) {
								// Contact already exists. Do not overwrite.
								return ctx.JSON(http.StatusOK, map[string]string{"ok": "true", "path": existingAo.Path})
							}
						}
					}
				}
			}
		}

		var ao *carddav.AddressObject
		var card vcard.Card
		if addressObjectPath != "" {
			ao, err = c.GetAddressObject(ctx.Request.Context(), addressObjectPath)
			if err != nil {
				return cardReadFailed(err)
			}
			// Compared here as well as sent as If-Match below, because they
			// cover different spans: If-Match only the moment between this read
			// and the write, this the whole time the editor was open.
			if req.ETag != "" && !davsave.Same(req.ETag, ao.ETag) {
				return errChangedElsewhere
			}
			card = ao.Card
		} else {
			card = make(vcard.Card)
		}

		if _, ok := card[vcard.FieldVersion]; !ok {
			var version = "4.0"
			if !addressBook.SupportsAddressData(vcard.MIMEType, version) {
				version = "3.0"
			}
			if !addressBook.SupportsAddressData(vcard.MIMEType, version) {
				return fmt.Errorf("CardDAV server doesn't support vCard %v", version)
			}
			card.SetValue(vcard.FieldVersion, version)
		}

		if field := card.Preferred(vcard.FieldFormattedName); field != nil {
			field.Value = req.Name
		} else {
			card.Add(vcard.FieldFormattedName, &vcard.Field{Value: req.Name})
		}

		setSimpleField := func(field string, val string) {
			val = strings.TrimSpace(val)
			if val == "" {
				delete(card, field)
			} else {
				card[field] = []*vcard.Field{{Value: val}}
			}
		}

		// setShownField writes the value the page sent for a field it shows
		// one copy of: the preferred one, as extractContactData gives it.
		// Sent back as the page was given it, the field is left as stored.
		// Changed, the new value takes that copy's place and keeps its
		// parameters (except a key's changed representation); cleared, that
		// copy goes. The other copies stay either
		// way. Through setSimpleField, a save kept one bare copy of each of
		// these fields: a second URL or key was dropped, and so were the
		// types and languages of the rest, whatever had been edited.
		setShownField := func(field, name, val string) {
			if name != "" && !changed(name) {
				return
			}
			val = strings.TrimSpace(val)
			// A list property is held as written (see listProperties), and the
			// page shows and sends it as one line of text.
			shown, written := func(f *vcard.Field) string { return f.Value }, val
			if listProperties[field] {
				shown, written = func(f *vcard.Field) string { return shownListValue(f.Value) }, writtenListValue(val)
			}
			f := card.Preferred(field)
			if f != nil && name != "" && unseen(name, shown(f)) {
				f = nil
				if val == "" {
					return
				}
			}
			switch {
			case f == nil:
				if val != "" {
					added := &vcard.Field{Value: written}
					if field == vcard.FieldKey {
						setKeyRepresentation(card, added, val)
					}
					addShown(card, field, added)
				}
			case strings.TrimSpace(shown(f)) == val:
			case val == "":
				var kept []*vcard.Field
				for _, other := range card[field] {
					if other != f {
						kept = append(kept, other)
					}
				}
				if len(kept) == 0 {
					delete(card, field)
				} else {
					card[field] = kept
				}
			default:
				if field == vcard.FieldKey {
					setKeyRepresentation(card, f, val)
				}
				f.Value = written
			}
		}

		updateMultiField := func(field string, explicitProps []ContactProperty, fallbackVal string) error {
			if explicitProps != nil {
				// The page lists every copy with a value, in the card's order,
				// and sends the list back. Rebuilt from the list's values and
				// one type each, a save dropped a second type, a preference and
				// an Apple group (and left the group's label behind), whatever
				// had been edited. An entry sent back as it was given is now
				// that copy, as stored. New editors identify the previous copy
				// by position under the checked ETag: a debounce can combine a
				// removal and an edit, so value/order matching is ambiguous.
				// Legacy clients retain that matching. A copy with no entry
				// was removed; an explicit -1 is a new, bare copy.
				var given []*vcard.Field
				for _, f := range card[field] {
					if strings.TrimSpace(f.Value) != "" {
						given = append(given, f)
					}
				}
				var props []ContactProperty
				for _, p := range explicitProps {
					if strings.TrimSpace(p.Value) != "" {
						props = append(props, p)
					}
				}
				used := make(map[*vcard.Field]bool)
				copies := make([]*vcard.Field, len(props))
				indexed := false
				for _, p := range props {
					indexed = indexed || p.SourceIndex != nil
				}
				if indexed && ao != nil && req.ETag == "" {
					return alps.NewHTTPError(http.StatusBadRequest, "indexed contact fields require an etag")
				}
				for i, p := range props {
					if indexed {
						if p.SourceIndex == nil || *p.SourceIndex < -1 || *p.SourceIndex >= len(given) {
							return alps.NewHTTPError(http.StatusBadRequest, "invalid contact field source index")
						}
						if *p.SourceIndex >= 0 {
							f := given[*p.SourceIndex]
							if used[f] {
								return alps.NewHTTPError(http.StatusBadRequest, "duplicate contact field source index")
							}
							copies[i], used[f] = f, true
						}
						continue
					}
					for _, f := range given {
						if !used[f] && strings.TrimSpace(f.Value) == strings.TrimSpace(p.Value) {
							copies[i], used[f] = f, true
							break
						}
					}
				}
				var fields []*vcard.Field
				next := 0
				for i, p := range props {
					f := copies[i]
					if f == nil && !indexed {
						for next < len(given) && used[given[next]] {
							next++
						}
						if next < len(given) {
							f, used[given[next]] = given[next], true
						}
					}
					if f == nil {
						f = &vcard.Field{Value: strings.TrimSpace(p.Value)}
					} else if strings.TrimSpace(f.Value) != strings.TrimSpace(p.Value) {
						f.Value = strings.TrimSpace(p.Value)
					}
					setShownType(f, p.Type)
					fields = append(fields, f)
				}
				if len(fields) > 0 {
					card[field] = fields
				} else {
					delete(card, field)
				}
			} else if fallbackVal != "" {
				if len(card[field]) > 1 {
					found := false
					for i, f := range card[field] {
						if strings.EqualFold(strings.TrimSpace(f.Value), strings.TrimSpace(fallbackVal)) {
							found = true
							if i > 0 {
								match := card[field][i]
								card[field] = append([]*vcard.Field{match}, append(card[field][:i], card[field][i+1:]...)...)
							}
							break
						}
					}
					if !found {
						setShownField(field, "", fallbackVal)
					}
				} else {
					setShownField(field, "", fallbackVal)
				}
			} else {
				setSimpleField(field, fallbackVal)
			}
			return nil
		}

		if err := updateMultiField(vcard.FieldEmail, req.Emails, req.Email); err != nil {
			return err
		}
		if err := updateMultiField(vcard.FieldTelephone, req.Phones, req.Phone); err != nil {
			return err
		}
		setShownField(vcard.FieldOrganization, "organization", req.Organization)
		setShownField(vcard.FieldTitle, "title", req.Title)
		// A birthday sent back as the page was given it is left as stored, its
		// parameters with it: written bare, Apple's birthday without a year
		// became one in 1604, in Apple's own apps too, after any edit here.
		if f := card.Preferred(vcard.FieldBirthday); f == nil || strings.TrimSpace(birthdayOf(f)) != strings.TrimSpace(req.Birthday) {
			// vCard 3.0 has no form for a date without a year (RFC 2426 takes
			// a complete date), so one goes into a 3.0 card as Apple's apps
			// write it, which birthdayOf reads back as a day and a month.
			if m := yearlessDate.FindStringSubmatch(strings.TrimSpace(req.Birthday)); m != nil && card.Value(vcard.FieldVersion) == "3.0" {
				card[vcard.FieldBirthday] = []*vcard.Field{{
					Value:  "1604-" + m[1] + "-" + m[2],
					Params: vcard.Params{"X-APPLE-OMIT-YEAR": []string{"1604"}},
				}}
			} else {
				setSimpleField(vcard.FieldBirthday, req.Birthday)
			}
		}
		setShownField(vcard.FieldNote, "note", req.Note)
		setShownField(vcard.FieldURL, "url", req.URL)
		setShownField(vcard.FieldNickname, "nickname", req.Nickname)
		setShownField(vcard.FieldKey, "public_key", req.PublicKey)

		// A save that sends no categories leaves them as stored. The editor
		// sends none: the toolbar writes them on its own, and the form's copy,
		// sent back, undid a star made while editing.
		if req.Categories != nil {
			setCategories(card, req.Categories)
		}

		// An address sent back as the page was given it is left as stored.
		// Written back as the page's one line on every save, the city,
		// region, postal code and country became part of the street, and the
		// address lost its type and the card its other addresses.
		if changed("address") {
			f := card.Preferred(vcard.FieldAddress)
			switch {
			case req.AddressParts != nil && req.AddressPartsFrom != nil:
				// As for a line, a preferred address the page did not show, as
				// after it cleared the one it did, is left alone, and what was
				// typed is an address of its own.
				if f != nil && postalAddressOf(f).components() != req.AddressPartsFrom.components() {
					f = nil
				}
				setAddressParts(card, f, *req.AddressParts)
			case f != nil && unseen("address", addressLine(f)):
				setAddress(card, nil, req.Address)
			case f == nil || strings.TrimSpace(addressLine(f)) != strings.TrimSpace(req.Address):
				setAddress(card, f, req.Address)
			}
		}

		id := creationID
		if _, ok := card[vcard.FieldUID]; !ok {
			card.SetValue(vcard.FieldUID, id.URN())
		}

		var objectPath, baseETag string
		if ao != nil {
			objectPath, baseETag = ao.Path, ao.ETag
		} else {
			objectPath = path.Join(addressBook.Path, id.String()+".vcf")
		}

		touchRevision(card)

		etag, err := p.putCard(ctx, c, objectPath, card, baseETag, ao == nil && req.CreationID != "")
		if err != nil {
			return err
		}

		return ctx.JSON(http.StatusOK, map[string]string{"ok": "true", "path": objectPath, "etag": etag})
	}

	p.addRoute(http.MethodPost, "/contacts/create", updateContact)
	p.addRoute(http.MethodPost, "/contacts/{path}/edit", updateContact)

	// A field gesture rather than a form save: starring, or adding, renaming or
	// removing a category, on one card or across a selection. Those went through
	// the edit route with the whole card as the LIST had it, so every other
	// field was written back from the version the list was loaded at: a phone
	// number changed elsewhere since was reverted by a star.
	//
	// Only the categories travel. A card saved elsewhere in the meantime is read
	// again and the categories set on top of that, once: the gesture has no
	// opinion about the rest of the card, so there is nothing to lose by
	// re-applying it. A second refusal in a row is reported.
	p.addRoute(http.MethodPost, "/contacts/{path}/categories", func(ctx *alps.Context) error {
		var req struct {
			Categories []string `json:"categories"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		rawPath, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}

		c, addressBooks, err := p.clientWithAddressBooks(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}
		objectPath, _, err := requireObjectPathIn(rawPath, addressBooks)
		if err != nil {
			return err
		}

		for attempt := 1; ; attempt++ {
			ao, err := c.GetAddressObject(ctx.Request.Context(), objectPath)
			if err != nil {
				return cardReadFailed(err)
			}
			setCategories(ao.Card, req.Categories)
			touchRevision(ao.Card)
			etag, err := p.putCard(ctx, c, objectPath, ao.Card, ao.ETag, false)
			if errors.Is(err, errChangedElsewhere) && attempt == 1 {
				continue
			}
			if err != nil {
				return err
			}
			return ctx.JSON(http.StatusOK, map[string]string{"ok": "true", "path": objectPath, "etag": etag})
		}
	})

	p.addRoute(http.MethodDelete, "/contacts/{path}", func(ctx *alps.Context) error {
		rawPath, err := parseObjectPath(ctx.Param("path"))
		if err != nil {
			return err
		}

		// clientWithAddressBooks rather than client: the guard below needs the
		// collections this object may live in, and a DELETE takes children
		// with it, so an unconstrained path turns "delete one contact" into
		// "delete the address book".
		_, addressBooks, err := p.clientWithAddressBooks(ctx.Request.Context(), ctx.Session)
		if err != nil {
			return err
		}

		path, _, err := requireObjectPathIn(rawPath, addressBooks)
		if err != nil {
			return err
		}

		// davsave.Delete rather than go-webdav's RemoveAll, whose error keeps
		// the server's status in a type nothing outside go-webdav can read:
		// see deleteFailed.
		err = davsave.Delete(ctx.Request.Context(), p.httpClient(ctx), davsave.URL(p.requestConnection(ctx).url, path), "", nil)
		if err != nil {
			return deleteFailed("address object", err)
		}

		return ctx.JSON(http.StatusOK, map[string]string{"ok": "true"})
	})
}
