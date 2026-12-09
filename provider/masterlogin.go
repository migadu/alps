package provider

import "strings"

// MasterLogin is how a master user signs in to another user's mailbox: with
// one login holding the mailbox, a separator and the master user's name, such
// as user@example.com*admin (Dovecot's auth_master_user_separator) or
// user@example.com@admin (sora). The login goes to the servers as it was
// given: they decide who may sign in, and what a master user may do. ALPS
// tells the mailbox from the master user's name only to know whose mailbox
// it is. The zero value knows no master logins, and every login is the
// user's own.
type MasterLogin struct {
	// Separator comes between the mailbox and the master user's name. Empty
	// turns master logins off.
	Separator string
}

// MasterLoginAware is implemented by provider Options that route a login by
// its domain, and so must route a master user's login by its mailbox.
type MasterLoginAware interface {
	SetMasterLogin(MasterLogin)
}

// Split separates a master login into the mailbox and the master user's name.
// ok is false for a login that is the user's own, and mailbox is then the
// login.
//
// The separator is looked for after a quoted local part, which may hold it.
// An "@" separator is looked for after the mailbox's own "@", since the
// first "@" begins the domain. Either side left empty is no master login.
func (m MasterLogin) Split(login string) (mailbox, master string, ok bool) {
	if m.Separator == "" {
		return login, "", false
	}
	start := quotedLocalPartEnd(login)
	if m.Separator == "@" {
		at := strings.IndexByte(login[start:], '@')
		if at < 0 {
			return login, "", false
		}
		start += at + 1
	}
	i := strings.Index(login[start:], m.Separator)
	if i < 0 {
		return login, "", false
	}
	i += start
	mailbox, master = login[:i], login[i+len(m.Separator):]
	if mailbox == "" || master == "" {
		return login, "", false
	}
	return mailbox, master, true
}

// quotedLocalPartEnd is the index just past the closing quote of a login
// that begins with a quoted local part (RFC 5322 §3.4.1), and 0 for any
// other login, or one whose quote is never closed.
func quotedLocalPartEnd(login string) int {
	if !strings.HasPrefix(login, `"`) {
		return 0
	}
	for i := 1; i < len(login); i++ {
		switch login[i] {
		case '\\':
			i++
		case '"':
			return i + 1
		}
	}
	return 0
}
