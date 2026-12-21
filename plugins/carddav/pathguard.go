package alpscarddav

import (
	"errors"
	"net/http"
	"path"
	"strings"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/carddav"
)

// requireObjectPath checks that a client-supplied DAV path names an OBJECT
// inside `collection`, and returns it cleaned.
//
// The path arrives from the browser, is decoded twice on the way in, and used to
// go straight to GetAddressObject / a DELETE. The DAV server's own ACLs are the
// real boundary — the client authenticates as the signed-in user — but this
// endpoint should not be a general instrument for addressing whatever that user
// can reach, for two reasons:
//
//   - A DELETE removes a resource AND ITS CHILDREN. Point the "delete one
//     contact" route at the address-book collection itself and it deletes every
//     contact in it. Nothing here stopped that.
//   - Dot segments. `path.Clean` resolves `..` before the comparison, so a path
//     that climbs out of the collection and back down cannot masquerade as one
//     inside it.
//
// The collection itself is rejected: every caller of this is addressing one
// object.
func requireObjectPath(raw, collection string) (string, error) {
	if raw == "" {
		return "", alps.NewHTTPError(http.StatusBadRequest, "missing object path")
	}

	cleaned := path.Clean("/" + strings.TrimPrefix(raw, "/"))
	base := path.Clean("/"+strings.TrimPrefix(collection, "/")) + "/"

	if collection == "" {
		// No collection resolved: refuse rather than guess. A guard that falls
		// open when it cannot answer is worse than none, because it reads as
		// one.
		return "", alps.NewHTTPError(http.StatusInternalServerError, "address book not resolved")
	}
	if !strings.HasPrefix(cleaned+"/", base) || cleaned+"/" == base {
		return "", alps.NewHTTPError(http.StatusForbidden, "path is outside the address book")
	}
	return cleaned, nil
}

// requireObjectPathIn is requireObjectPath for an account with several
// address books: the path must name an object inside one of them. It returns
// the path cleaned and the book that holds it.
func requireObjectPathIn(raw string, books []carddav.AddressBook) (string, *carddav.AddressBook, error) {
	if len(books) == 0 {
		_, err := requireObjectPath(raw, "")
		return "", nil, err
	}
	var refusal error
	for i := range books {
		cleaned, err := requireObjectPath(raw, books[i].Path)
		if err == nil {
			return cleaned, &books[i], nil
		}
		// Keep the refusal that says most: a missing path or an unresolved
		// book before "outside the address book".
		var status *alps.HTTPError
		if refusal == nil || (errors.As(err, &status) && status.Code != http.StatusForbidden) {
			refusal = err
		}
	}
	return "", nil, refusal
}
