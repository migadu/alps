package alps

import (
	"errors"
	"unicode"
)

// ErrInvalidLoginName is the refusal of a name no account signs in with: see
// CheckLoginName.
var ErrInvalidLoginName = errors.New("the login name holds whitespace or a control character")

// CheckLoginName refuses, with ErrInvalidLoginName, a name given at sign-in
// that holds whitespace or a control character, anywhere in it.
//
// A name is used as it is given: the servers are signed in to with it, the
// user's address is worked out from it, and the limits and the records kept
// for an account are kept under it. So an account has one name, and a name
// some server would tidy up into it is not it. A bare user name and a master
// user's login hold neither, and pass as they are.
//
// The byte order mark is no whitespace to Unicode, but it is to a browser,
// whose form checks the name the same way.
func CheckLoginName(name string) error {
	for _, r := range name {
		if unicode.IsSpace(r) || unicode.IsControl(r) || r == '\ufeff' {
			return ErrInvalidLoginName
		}
	}
	return nil
}
