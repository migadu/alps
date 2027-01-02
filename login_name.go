package alps

import (
	"errors"
	"strings"
	"unicode"
)

// ErrInvalidLoginName is the refusal of a name no account signs in with: see
// CheckLoginName.
var ErrInvalidLoginName = errors.New("the login name holds whitespace or a control character")

// TrimLoginName drops the whitespace around a name as a user gives it, at
// sign-in or to link an account, which a paste or a phone's keyboard leaves
// there. It is done once, where the name comes in, before the limits kept
// under the name and the mail server are asked.
func TrimLoginName(name string) string {
	return strings.TrimFunc(name, isLoginNameSpace)
}

// CheckLoginName refuses, with ErrInvalidLoginName, a name that holds
// whitespace or a control character, anywhere in it.
//
// A name is used as it is given: the servers are signed in to with it, the
// user's address is worked out from it, and the limits and the records kept
// for an account are kept under it. So an account has one name, and a name
// some server would tidy up into it is not it: one a user gives goes through
// TrimLoginName first. A bare user name and a master user's login hold
// neither, and pass as they are.
func CheckLoginName(name string) error {
	for _, r := range name {
		if isLoginNameSpace(r) || unicode.IsControl(r) {
			return ErrInvalidLoginName
		}
	}
	return nil
}

// isLoginNameSpace reports whether r is whitespace in a login name. The byte
// order mark is none to Unicode, but it is to a browser, whose forms treat the
// name the same way.
func isLoginNameSpace(r rune) bool {
	return unicode.IsSpace(r) || r == '\ufeff'
}
