package maildir

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"strings"

	"github.com/emersion/go-maildir"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
)

type Provider struct {
	basePath string
	username string
}

func NewProvider(basePath, username string) *Provider {
	return &Provider{
		basePath: basePath,
		username: username,
	}
}

func (p *Provider) Close() error {
	return nil
}

// getDir is the path of the mailbox name's maildir beneath the user's: "."
// for INBOX, the maildir itself, and a Maildir++ folder for any other, its
// name after a dot (Archive.2024 is .Archive.2024).
//
// A name that is not a folder's is refused before anything touches the file
// system. Joined to the maildir as it came, "." named the maildir itself, so
// deleting it deleted every folder the user had; ".." and a path through it
// named directories outside, another user's maildir among them.
func (p *Provider) getDir(name string) (string, error) {
	if name == "INBOX" {
		return ".", nil
	}
	if !folderName(name) {
		return "", refused("not a folder name: %q", name)
	}
	return "." + name, nil
}

// openRoot opens the user's maildir, which every path below it is resolved
// beneath (see box). One not on disk yet, as for an account nothing has been
// delivered to, is no root, and no error.
func (p *Provider) openRoot() (*os.Root, error) {
	root, err := os.OpenRoot(p.basePath)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	return root, err
}

// makeRoot opens the user's maildir, making its directory first if it is not
// there, for a write that needs it.
func (p *Provider) makeRoot() (*os.Root, error) {
	if err := os.MkdirAll(p.basePath, 0o700); err != nil {
		return nil, err
	}
	return os.OpenRoot(p.basePath)
}

func closeRoot(root *os.Root) {
	if root != nil {
		root.Close()
	}
}

// openBox opens the mailbox name, after refusing a name that is not a
// folder's. The caller closes its root (closeRoot).
func (p *Provider) openBox(name string) (box, error) {
	dir, err := p.getDir(name)
	if err != nil {
		return box{}, err
	}
	root, err := p.openRoot()
	if err != nil {
		return box{}, err
	}
	return box{root: root, dir: dir}, nil
}

// folderName reports whether name names a Maildir++ folder: one or more
// names joined by the delimiter, none of them empty, and no path separator
// or NUL. With that, "." and its name stay one entry of the maildir.
func folderName(name string) bool {
	if name == "" || name == "*" || strings.HasPrefix(name, ".") || strings.HasSuffix(name, ".") || strings.Contains(name, "..") {
		return false
	}
	return !strings.ContainsAny(name, "/\\\x00")
}

// The mailbox verbs answer as an IMAP server does, with the response codes
// the mail routes tell the page from (see mailboxErrorStatus).
func refused(format string, args ...any) error {
	return &imap.Error{Type: imap.StatusResponseTypeNo, Code: imap.ResponseCodeCannot, Text: fmt.Sprintf(format, args...)}
}

func nonexistent(name string) error {
	return &imap.Error{Type: imap.StatusResponseTypeNo, Code: imap.ResponseCodeNonExistent, Text: fmt.Sprintf("no folder %q", name)}
}

func alreadyExists(name string) error {
	return &imap.Error{Type: imap.StatusResponseTypeNo, Code: imap.ResponseCodeAlreadyExists, Text: fmt.Sprintf("folder %q exists", name)}
}

// openBoxes is openBox for the two mailboxes of a move or a copy, beneath one
// root.
func (p *Provider) openBoxes(source, dest string) (box, box, error) {
	src, err := p.getDir(source)
	if err != nil {
		return box{}, box{}, err
	}
	dst, err := p.getDir(dest)
	if err != nil {
		return box{}, box{}, err
	}
	root, err := p.openRoot()
	if err != nil {
		return box{}, box{}, err
	}
	return box{root: root, dir: src}, box{root: root, dir: dst}, nil
}

// isFolder reports whether the box is there, as a directory: a link, even to
// one, is not.
func isFolder(b box) (bool, error) {
	if b.root == nil {
		return false, nil
	}
	info, err := b.root.Lstat(b.dir)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return info.IsDir(), nil
}

func (p *Provider) ListMailboxes() ([]provider.Mailbox, error) {
	var mailboxes []provider.Mailbox

	// A maildir that cannot be opened lists as an empty INBOX, as one whose
	// messages cannot be read does.
	root, _ := p.openRoot()
	defer closeRoot(root)

	// Add INBOX
	inboxMsgs, _ := getAllMessages(box{root: root, dir: "."})
	mailboxes = append(mailboxes, provider.Mailbox{
		Name:       "INBOX",
		Delimiter:  '.',
		Total:      len(inboxMsgs),
		Unseen:     countUnseen(inboxMsgs),
		Subscribed: true,
	})

	// Add subfolders
	if root == nil {
		return mailboxes, nil
	}
	top, err := root.Open(".")
	if err != nil {
		return mailboxes, nil
	}
	entries, err := top.ReadDir(-1)
	top.Close()
	if err != nil {
		return mailboxes, nil
	}

	for _, entry := range entries {
		if !entry.IsDir() || !strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		// Exclude special Maildir dirs if they somehow got prefixed with dot (rare)
		if entry.Name() == "." || entry.Name() == ".." {
			continue
		}

		name := strings.TrimPrefix(entry.Name(), ".")
		dir, err := p.getDir(name)
		if err != nil {
			// A directory alps could not name, and so could not open.
			continue
		}
		msgs, _ := getAllMessages(box{root: root, dir: dir})

		mailboxes = append(mailboxes, provider.Mailbox{
			Name:       name,
			Delimiter:  '.',
			Total:      len(msgs),
			Unseen:     countUnseen(msgs),
			Subscribed: true, // Assume all are subscribed for now
		})
	}

	return mailboxes, nil
}

func (p *Provider) GetMailboxStatus(name string) (*provider.MailboxStatus, error) {
	b, err := p.openBox(name)
	if err != nil {
		return nil, err
	}
	defer closeRoot(b.root)
	msgs, err := getAllMessages(b)
	if err != nil {
		return nil, err
	}

	return &provider.MailboxStatus{
		Name:        name,
		NumMessages: uint32(len(msgs)),
		NumUnseen:   uint32(countUnseen(msgs)),
	}, nil
}

// mailboxNameForType maps a special-use mailbox type to its canonical folder name.
func mailboxNameForType(mboxType provider.MailboxType) (string, error) {
	switch mboxType {
	case provider.MailboxTypeSent:
		return "Sent", nil
	case provider.MailboxTypeDrafts:
		return "Drafts", nil
	case provider.MailboxTypeTrash:
		return "Trash", nil
	case provider.MailboxTypeJunk:
		return "Junk", nil
	case provider.MailboxTypeArchive:
		return "Archive", nil
	default:
		return "", fmt.Errorf("unknown mailbox type %v", mboxType)
	}
}

func (p *Provider) FindMailboxByType(mboxType provider.MailboxType) (*provider.Mailbox, error) {
	mailboxes, err := p.ListMailboxes()
	if err != nil {
		return nil, err
	}

	targetName, err := mailboxNameForType(mboxType)
	if err != nil {
		return nil, err
	}

	for _, m := range mailboxes {
		if strings.EqualFold(m.Name, targetName) {
			return &m, nil
		}
	}

	// The same exact aliases recognized by IMAP and the webmail page.
	var aliases []string
	switch mboxType {
	case provider.MailboxTypeDrafts:
		aliases = []string{"Draft"}
	case provider.MailboxTypeTrash:
		aliases = []string{"Deleted", "Deleted Items"}
	case provider.MailboxTypeJunk:
		aliases = []string{"Spam"}
	case provider.MailboxTypeArchive:
		aliases = []string{"Archives"}
	}
	for _, alias := range aliases {
		for _, m := range mailboxes {
			if strings.EqualFold(m.Name, alias) {
				return &m, nil
			}
		}
	}

	// No such folder is answered as none, not as a failure, as the IMAP
	// provider answers it. A conversation read in an account without Sent has
	// no replies to look for there, and was taken for one whose look in Sent
	// had failed.
	return nil, nil
}

// CreateMailbox makes the folder, and says so when it is there already.
// INBOX is the maildir, which is there from the start.
func (p *Provider) CreateMailbox(name string) error {
	dir, err := p.getDir(name)
	if err != nil {
		return err
	}
	// An account may have no physical INBOX before its first delivery. The
	// configured root must exist before creating its first Maildir++ folder.
	root, err := p.makeRoot()
	if err != nil {
		return err
	}
	defer root.Close()
	inbox := box{root: root, dir: "."}
	if name == "INBOX" {
		// Provider setup may initialize a never-delivered INBOX. Once its
		// cur directory exists, creating it again is an existing mailbox.
		if _, err := root.Lstat("cur"); err == nil {
			return alreadyExists(name)
		} else if !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		return inbox.init()
	}
	if err := inbox.init(); err != nil {
		return err
	}
	// The folder itself first, alone, so that one that exists is told
	// from one made now.
	if err := root.Mkdir(dir, 0o700); errors.Is(err, fs.ErrExist) {
		return alreadyExists(name)
	} else if err != nil {
		return err
	}
	return box{root: root, dir: dir}.init()
}

// RenameMailbox renames a folder, which must be there, to a name no folder
// has, including its Maildir++ descendants.
func (p *Provider) RenameMailbox(oldName, newName string) error {
	if oldName == "INBOX" {
		return refused("cannot rename INBOX")
	}

	oldBox, newBox, err := p.openBoxes(oldName, newName)
	if err != nil {
		return err
	}
	defer closeRoot(oldBox.root)
	if ok, err := isFolder(oldBox); err != nil {
		return err
	} else if !ok {
		return nonexistent(oldName)
	}
	if _, err := newBox.root.Lstat(newBox.dir); err == nil {
		return alreadyExists(newName)
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	type rename struct{ old, new string }
	moves := []rename{{oldBox.dir, newBox.dir}}
	top, err := oldBox.root.Open(".")
	if err != nil {
		return err
	}
	entries, err := top.ReadDir(-1)
	top.Close()
	if err != nil {
		return err
	}
	for _, entry := range entries {
		if entry.IsDir() && strings.HasPrefix(entry.Name(), oldBox.dir+".") {
			moves = append(moves, rename{entry.Name(), newBox.dir + strings.TrimPrefix(entry.Name(), oldBox.dir)})
		}
	}
	// Check every target before moving any part of the subtree.
	for _, move := range moves[1:] {
		if _, err := oldBox.root.Lstat(move.new); err == nil {
			return alreadyExists(strings.TrimPrefix(move.new, "."))
		} else if !errors.Is(err, fs.ErrNotExist) {
			return err
		}
	}
	for i, move := range moves {
		if err := oldBox.root.Rename(move.old, move.new); err != nil {
			failures := []error{err}
			for j := i - 1; j >= 0; j-- {
				if undoErr := oldBox.root.Rename(moves[j].new, moves[j].old); undoErr != nil {
					failures = append(failures, undoErr)
				}
			}
			return errors.Join(failures...)
		}
	}
	return nil
}

// DeleteMailbox removes a folder and everything in it. A folder that is not
// there is said to be missing, as an IMAP server says it.
func (p *Provider) DeleteMailbox(name string) error {
	if name == "INBOX" {
		return refused("cannot delete INBOX")
	}
	b, err := p.openBox(name)
	if err != nil {
		return err
	}
	defer closeRoot(b.root)
	if ok, err := isFolder(b); err != nil {
		return err
	} else if !ok {
		return nonexistent(name)
	}
	return b.root.RemoveAll(b.dir)
}

// DeleteMailboxIfEmpty checks Maildir++ descendants beside the folder and
// the files inside it, including deliveries still in tmp or new. Remove only
// empty directories so a concurrent delivery cannot be swept up by RemoveAll.
func (p *Provider) DeleteMailboxIfEmpty(name string) (bool, error) {
	if name == "INBOX" {
		return false, refused("cannot delete INBOX")
	}
	b, err := p.openBox(name)
	if err != nil {
		return false, err
	}
	defer closeRoot(b.root)
	if ok, err := isFolder(b); err != nil || !ok {
		return false, err
	}
	root := b.root.FS()
	entries, err := fs.ReadDir(root, ".")
	if err != nil {
		return false, err
	}
	for _, e := range entries {
		if e.IsDir() && strings.HasPrefix(e.Name(), b.dir+".") {
			return false, nil
		}
	}

	dirs, err := fs.ReadDir(root, b.dir)
	if err != nil {
		return false, err
	}
	for _, d := range dirs {
		if !d.IsDir() || (d.Name() != "cur" && d.Name() != "new" && d.Name() != "tmp") {
			return false, nil
		}
		dir, err := b.root.Open(b.path(d.Name()))
		if err != nil {
			return false, err
		}
		// One entry is enough, even in a folder with years of mail.
		_, err = dir.Readdirnames(1)
		dir.Close()
		if err != io.EOF {
			return false, err
		}
	}
	for _, d := range dirs {
		if err := b.root.Remove(b.path(d.Name())); err != nil {
			return false, errors.Join(err, b.init())
		}
	}
	if err := b.root.Remove(b.dir); err != nil {
		return false, errors.Join(err, b.init())
	}
	return true, nil
}

// EmptyMailbox removes every message in a mailbox and returns how many it
// removed, so a caller can tell an emptied folder from one that was already
// empty. A removal that fails is not counted and is reported: the folder is
// then still holding mail the user was told had gone.
func (p *Provider) EmptyMailbox(name string) (int, error) {
	b, err := p.openBox(name)
	if err != nil {
		return 0, err
	}
	defer closeRoot(b.root)
	messages, err := getAllMessages(b)
	if err != nil {
		return 0, err
	}
	removed := 0
	for _, msg := range messages {
		if err := msg.Remove(); err != nil {
			return removed, err
		}
		removed++
	}
	return removed, nil
}

func (p *Provider) SubscribeMailbox(name string) error {
	// Not natively supported by Maildir, ignore or implement custom store later
	return nil
}

func (p *Provider) UnsubscribeMailbox(name string) error {
	return nil
}

// MaildirMessageID implements provider.MessageID
type MaildirMessageID string

func (id MaildirMessageID) String() string {
	return string(id)
}

func (id MaildirMessageID) Provider() string {
	return "maildir"
}

func (p *Provider) ParseMessageID(id string) (provider.MessageID, error) {
	if !messageKey(id) {
		return nil, refused("not a Maildir message key: %q", id)
	}
	return MaildirMessageID(id), nil
}

// A key identifies one entry, before the Maildir flag suffix. Refuse path
// components even when an internal caller constructs an ID directly.
//
// A backslash is not refused where it is no path separator: a delivery writes
// a "/" or ":" in its host's name as \057 or \072, as go-maildir does, and a
// key with one was listed and could not be opened. ":" is refused as the
// separator of the key from the flags.
func messageKey(key string) bool {
	return key != "" && key != "." && key != ".." && !strings.ContainsAny(key, "/:\x00"+string(os.PathSeparator))
}

// Map maildir flags to provider flags
func maildirFlagsToProviderFlags(mdFlags []maildir.Flag) []provider.Flag {
	var flags []provider.Flag
	for _, f := range mdFlags {
		switch f {
		case maildir.FlagPassed:
			// Passed?
		case maildir.FlagReplied:
			flags = append(flags, provider.FlagAnswered)
		case maildir.FlagSeen:
			flags = append(flags, provider.FlagSeen)
		case maildir.FlagTrashed:
			flags = append(flags, provider.FlagDeleted)
		case maildir.FlagDraft:
			flags = append(flags, provider.FlagDraft)
		case maildir.FlagFlagged:
			flags = append(flags, provider.FlagFlagged)
		}
	}
	return flags
}

func providerFlagsToMaildirFlags(pFlags []provider.Flag) []maildir.Flag {
	var flags []maildir.Flag
	for _, f := range pFlags {
		switch f {
		case provider.FlagAnswered:
			flags = append(flags, maildir.FlagReplied)
		case provider.FlagSeen:
			flags = append(flags, maildir.FlagSeen)
		case provider.FlagDeleted:
			flags = append(flags, maildir.FlagTrashed)
		case provider.FlagDraft:
			flags = append(flags, maildir.FlagDraft)
		case provider.FlagFlagged:
			flags = append(flags, maildir.FlagFlagged)
		}
	}
	return flags
}
