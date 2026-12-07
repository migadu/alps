package provider

import "testing"

func TestMasterLoginSplit(t *testing.T) {
	for _, c := range []struct {
		name, separator, login string
		mailbox, master        string
		ok                     bool
	}{
		{"off", "", "ada@example.org@admin", "ada@example.org@admin", "", false},
		{"sora's form", "@", "ada@example.org@admin", "ada@example.org", "admin", true},
		{"a master's name holding an @", "@", "ada@example.org@admin@example.net", "ada@example.org", "admin@example.net", true},
		{"an @ separator and an address alone", "@", "ada@example.org", "ada@example.org", "", false},
		{"an @ separator and a bare name", "@", "ada", "ada", "", false},
		{"dovecot's form", "*", "ada@example.org*admin", "ada@example.org", "admin", true},
		{"a bare name with a master", "*", "ada*admin", "ada", "admin", true},
		{"no separator in the login", "*", "ada@example.org", "ada@example.org", "", false},
		{"a quoted local part holding an @", "@", `"a@b"@example.org@admin`, `"a@b"@example.org`, "admin", true},
		{"a quoted local part holding the separator", "*", `"a*b"@example.org`, `"a*b"@example.org`, "", false},
		{"an escaped quote", "*", `"a\"*b"@example.org*admin`, `"a\"*b"@example.org`, "admin", true},
		{"no master's name", "*", "ada@example.org*", "ada@example.org*", "", false},
		{"no mailbox", "*", "*admin", "*admin", "", false},
		{"a separator of more than one character", "%%", "ada@example.org%%admin", "ada@example.org", "admin", true},
	} {
		t.Run(c.name, func(t *testing.T) {
			mailbox, master, ok := MasterLogin{Separator: c.separator}.Split(c.login)
			if mailbox != c.mailbox || master != c.master || ok != c.ok {
				t.Errorf("Split(%q) = %q, %q, %v; want %q, %q, %v", c.login, mailbox, master, ok, c.mailbox, c.master, c.ok)
			}
		})
	}
}
