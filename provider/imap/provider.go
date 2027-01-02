package imap

import (
	"bufio"
	"bytes"
	"cmp"
	"errors"
	"fmt"
	"log"
	"log/slog"
	"net"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/emersion/go-message"
	"github.com/emersion/go-message/textproto"
	"github.com/migadu/alps/internal/safego"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
)

const (
	// MaxMessagesForThreading represents the threshold for disabling the IMAP THREAD
	// algorithms. Threading massive mailboxes (> 10k messages) causes severe O(N) performance
	// degradation on the IMAP server (high CPU/RAM usage), massive network payloads (1MB+),
	// and backend bottlenecks, essentially acting as an accidental DoS.
	MaxMessagesForThreading = 10000
)

// maxMessagesForSorting is the largest folder listed in date order. SORT
// answers every UID of the folder, some seven bytes each, and is asked again
// only when a message arrives or goes (see sortedMailboxUIDs). A folder
// between the two limits is listed flat, in date order; one beyond this is
// listed in the order its mail arrived. Tests lower it.
var maxMessagesForSorting uint32 = 100000

// sortsLargeFolder reports whether a folder too large to thread is still
// listed in date order: the server has SORT, and the folder is within
// maxMessagesForSorting. Its order by arrival is not its order by date. A
// program that writes messages again, to strip attachments or to move a
// mailbox between servers, files old mail anew, and that mail was listed above
// the newest.
func (p *IMAPProvider) sortsLargeFolder(mbox *imapclient.SelectedMailbox) bool {
	return mbox != nil && mbox.NumMessages <= maxMessagesForSorting && p.client.Caps().Has(imap.CapSort)
}

func isMailboxMassive(mbox *imapclient.SelectedMailbox) bool {
	return mbox != nil && mbox.NumMessages > MaxMessagesForThreading
}

type IMAPProvider struct {
	client      *imapclient.Client
	store       provider.Store
	debug       bool
	authservIDs []string
	// specialMailboxes remembers the folder FindMailboxByType found for each
	// type on this connection.
	specialMailboxes map[provider.MailboxType]provider.Mailbox

	// selectedUIDValidity is the UIDVALIDITY the selected mailbox was
	// selected with; selectMailbox is the only place that selects.
	// selectedUIDNext is its UIDNEXT then, or 0 when the server did not say
	// (see arrivedSinceSelect).
	selectedUIDValidity uint32
	selectedUIDNext     imap.UID
	verdicts            *provider.VerdictCache // the session's, once it is shared: see ShareVerdicts
	previews            *provider.PreviewCache // the session's, once it is shared: see SharePreviews
	dateCache           map[string]*mailboxDates
	threads             map[string]*threadCache
	// sorts are the mailboxes' messages in date order, for listing them flat
	// (see sortedMailboxUIDs).
	sorts map[string]*sortCache
	// threadUses counts uses of the kept conversations and orders, to tell
	// which were used least recently. It is guarded by cacheLock.
	threadUses uint64
	// threadFallbacks names the mailboxes already reported as listing flat,
	// so a server that refuses THREAD is logged once per session per mailbox.
	threadFallbacks map[string]bool
	// listReturnRefused records that the server answered LIST's RETURN form
	// with BAD although it advertises it, so later listings go straight to a
	// plain LIST instead of paying for the refusal each time.
	listReturnRefused bool
	// namespaces is what NAMESPACE answered, asked once per connection
	// (namespacesRead); nil for a server without namespaces. See namespaces.go.
	namespaces     *imap.NamespaceData
	namespacesRead bool
	cacheLock      sync.RWMutex

	// news passes on what the server says unasked; nil for a connection made
	// without it (see Idle). idled is what the mailbox the last IDLE waited
	// on was as it ended (see Idle).
	news  *mailboxNews
	idled idledMailbox
	// selects counts the mailboxes selected, to tell whether the one
	// selected now was selected again since the last IDLE (see Idle).
	selects uint64
	// responseTimeout bounds every wait for a server answer, matching the
	// client's ResponseTimeout. The longer IDLE wait only applies to news.
	responseTimeout time.Duration
	// condstore says that the server numbers the changes to the mailboxes'
	// messages for this connection (see TrackChanges). kept is the status
	// of the mailbox selected, as the last STATUS of it answered (see
	// selectedStatus).
	condstore bool
	kept      *keptStatus
}

func NewIMAPProvider(client *imapclient.Client, debug bool) *IMAPProvider {
	if client == nil {
		return &IMAPProvider{client: nil, store: nil, debug: debug}
	}
	store, _ := newStore(client)
	return &IMAPProvider{
		client:    client,
		store:     store,
		debug:     debug,
		verdicts:  &provider.VerdictCache{},
		previews:  &provider.PreviewCache{},
		dateCache: make(map[string]*mailboxDates),
	}
}

// mailboxDates are the dates sortGroups sorted a mailbox's conversations by,
// by UID, with the UIDVALIDITY the UIDs were read under. A mailbox deleted and
// made again, here or in another program, numbers its messages from 1 again
// under a new UIDVALIDITY, and taken by UID alone, the old messages' dates
// ordered the new ones.
type mailboxDates struct {
	uidValidity uint32
	dates       map[uint32]time.Time
}

// forgetMailbox drops what this connection keeps of a mailbox it deleted or
// renamed away: the dates its conversations were sorted by, the
// conversations, and its messages' order. None would be taken for a new
// mailbox's, whose UIDVALIDITY is another, but they would be kept for nothing.
func (p *IMAPProvider) forgetMailbox(name string) {
	p.cacheLock.Lock()
	defer p.cacheLock.Unlock()
	delete(p.dateCache, name)
	delete(p.threads, name)
	delete(p.sorts, name)
}

// GetStore returns the per-user store for this provider
func (p *IMAPProvider) GetStore() (provider.Store, error) {
	if p.store == nil {
		return nil, provider.ErrNoStoreEntry // Or a suitable error
	}
	return p.store, nil
}

// Close closes the IMAP connection
func (p *IMAPProvider) Close() error {
	if p.client != nil {
		if err := p.client.Logout().Wait(); err != nil {
			// ignore logout errors, we just want to flush
		}
		return p.client.Close()
	}
	return nil
}

// Disconnect closes the connection at once, without LOGOUT: see
// provider.Disconnecter.
func (p *IMAPProvider) Disconnect() error {
	if p.client != nil {
		return p.client.Close()
	}
	return nil
}

// ConnectionLost reports whether the client's connection has ended: the mail
// server dropped it, said BYE, or it was logged out. The client enters the
// logout state before it fails the commands still out, so an operation that
// failed for the connection's end finds it there. A command sent after fails
// with an unexpected EOF of the client's own, which the provider's errors
// often carry only as text ("failed to select mailbox: unexpected EOF").
func (p *IMAPProvider) ConnectionLost() bool {
	return p.client != nil && p.client.State() == imap.ConnStateLogout
}

// ListMailboxes returns all mailboxes
func (p *IMAPProvider) ListMailboxes() ([]provider.Mailbox, error) {
	mailboxes, _, err := p.ListMailboxesPartial()
	return mailboxes, err
}

// ListMailboxesPartial is ListMailboxes, and the prefixes of the namespaces
// of other people's folders the server refused to list (see
// withOtherNamespaces).
func (p *IMAPProvider) ListMailboxesPartial() ([]provider.Mailbox, []string, error) {
	// RETURN is LIST-EXTENDED syntax (RFC 5258), which IMAP4rev2 includes and
	// CapSet.Has counts for it. LIST-STATUS (RFC 5819) is a RETURN option, so
	// a server that offers it takes the RETURN form too, even where it does
	// not advertise LIST-EXTENDED on its own. To an IMAP4rev1 server with
	// neither, RETURN is two extra arguments to a two-argument command
	// (RFC 3501 §6.3.8), which it may answer with BAD, so such a server is
	// asked a plain LIST.
	caps := p.client.Caps()
	var options *imap.ListOptions
	if (caps.Has(imap.CapListExtended) || caps.Has(imap.CapListStatus)) && !p.refusedListReturn() {
		options = &imap.ListOptions{ReturnSubscribed: true}
		options.ReturnSpecialUse = caps.Has(imap.CapSpecialUse)
		if caps.Has(imap.CapListStatus) {
			// The same items GetMailboxStatus asks for, so that the counts a
			// listing reads and the ones a check for new mail reads compare.
			options.ReturnStatus = p.statusItems()
		}
	}

	mailboxes, err := p.listMailboxes("*", options)
	var imapErr *imap.Error
	if options != nil && errors.As(err, &imapErr) && imapErr.Type == imap.StatusResponseTypeBad {
		// A server that advertises the RETURN form and still refuses it is
		// asked once more without it, rather than leaving the user with no
		// folders at all, and is not asked for it again in this session.
		log.Printf("alps/provider: IMAP server refused LIST with RETURN options, listing without them from now on: %v", err)
		p.noteListReturnRefused()
		options = nil
		mailboxes, err = p.listMailboxes("*", nil)
	}
	var unlisted []string
	if err == nil {
		// Other people's folders: where they are, and what the user may do
		// in them (see namespaces.go).
		mailboxes, unlisted, err = p.withOtherNamespaces(mailboxes, options)
	}
	if err != nil {
		return nil, nil, p.lostIf(fmt.Errorf("failed to list mailboxes: %w", err))
	}
	return mailboxes, unlisted, nil
}

func (p *IMAPProvider) refusedListReturn() bool {
	p.cacheLock.RLock()
	defer p.cacheLock.RUnlock()
	return p.listReturnRefused
}

func (p *IMAPProvider) noteListReturnRefused() {
	p.cacheLock.Lock()
	defer p.cacheLock.Unlock()
	p.listReturnRefused = true
}

// listMailboxes lists the folders that match pattern with one LIST "",
// sending the given RETURN options or, when they are nil, a plain LIST, whose
// subscriptions are read with an LSUB of the same pattern sent behind it (see
// markSubscriptions). "*" is every folder.
func (p *IMAPProvider) listMailboxes(pattern string, options *imap.ListOptions) ([]provider.Mailbox, error) {
	var mailboxes []provider.Mailbox
	list := p.client.List("", pattern, options)
	var subscribed <-chan subscriptionsRead
	if options == nil {
		// Sent before the LIST is answered, so that its answer costs no wait
		// of its own.
		subscribed = p.readSubscriptions(p.client.Lsub("", pattern))
	}
	for {
		data := list.Next()
		if data == nil {
			break
		}

		// A plain LIST says nothing about subscriptions: every folder counts
		// as subscribed until markSubscriptions reads them below.
		subscribed := options == nil
		for _, attr := range data.Attrs {
			if string(attr) == "\\Subscribed" {
				subscribed = true
				break
			}
		}

		mbox := provider.Mailbox{
			Name:       data.Mailbox,
			Delimiter:  data.Delim,
			Attributes: make([]string, len(data.Attrs)),
			Total:      -1,
			Unseen:     -1,
			Subscribed: subscribed,
		}
		for i, attr := range data.Attrs {
			mbox.Attributes[i] = string(attr)
		}
		if data.Status != nil {
			mbox.Unseen = int(*data.Status.NumUnseen)
			mbox.Total = int(*data.Status.NumMessages)
			mbox.UIDValidity = data.Status.UIDValidity
			mbox.UIDNext = uint32(data.Status.UIDNext)
			mbox.HighestModSeq = data.Status.HighestModSeq
		}
		mailboxes = append(mailboxes, mbox)
	}
	if err := list.Close(); err != nil {
		if subscribed != nil {
			safego.Raise((<-subscribed).err)
		}
		return nil, err
	}
	if subscribed != nil {
		read := <-subscribed
		safego.Raise(read.err)
		p.markSubscriptions(mailboxes, read.subscribed)
	}

	sortMailboxes(mailboxes)
	return mailboxes, nil
}

// sortMailboxes puts INBOX first and the other folders after it by name.
func sortMailboxes(mailboxes []provider.Mailbox) {
	sort.Slice(mailboxes, func(i, j int) bool {
		if mailboxes[i].Name == "INBOX" {
			return true
		}
		if mailboxes[j].Name == "INBOX" {
			return false
		}
		return mailboxes[i].Name < mailboxes[j].Name
	})
}

// mailboxStatusItems is what a STATUS asks for. The client only reads it.
var mailboxStatusItems = &imap.StatusOptions{
	NumMessages: true,
	UIDValidity: true,
	UIDNext:     true,
	NumUnseen:   true,
}

// GetMailboxStatus returns status for a specific mailbox
//
// UIDNEXT costs nothing more in the same STATUS, and it tells a message that
// arrived as another went from no change at all, which the two counts cannot.
//
// Where changes are numbered, the mailbox selected on the connection is asked
// with a NOOP instead, while nothing changed in it (see selectedStatus).
func (p *IMAPProvider) GetMailboxStatus(name string) (*provider.MailboxStatus, error) {
	if status, ok := p.selectedStatus(name); ok {
		return status, nil
	}
	return p.statusOf(name)
}

// GetMailboxStatuses asks for several mailboxes' status at once. Every STATUS
// is sent before the first answer is awaited, so the answers arrive in one
// round trip rather than one each: on a server without LIST-STATUS, that is
// what the folder list's counts cost.
//
// The mailbox selected on the connection is asked as GetMailboxStatus asks
// it: where changes are numbered, with a NOOP and a FETCH while nothing
// changed in it, sent with the others' STATUS, and with a STATUS kept for the
// next check otherwise. The check for new mail asks for its folders this way,
// the Inbox on screen among them.
func (p *IMAPProvider) GetMailboxStatuses(names []string) ([]*provider.MailboxStatus, []error) {
	var check *selectedCheck
	checked := -1
	sent := make([]*sentStatus, len(names))
	for i, name := range names {
		if check == nil {
			if check = p.sendSelectedCheck(name); check != nil {
				checked = i
				continue
			}
		}
		sent[i] = p.sendStatus(name)
	}
	statuses := make([]*provider.MailboxStatus, len(names))
	errs := make([]error, len(names))
	for i, name := range names {
		if i != checked {
			statuses[i], errs[i] = p.waitStatus(sent[i])
			continue
		}
		var ok bool
		if statuses[i], ok = p.waitSelectedCheck(check); !ok {
			// Something changed, or the check could not tell: a STATUS, as
			// GetMailboxStatus sends then, behind the others still out.
			statuses[i], errs[i] = p.statusOf(name)
		}
	}
	return statuses, errs
}

func mailboxStatusOf(cmd *imapclient.StatusCommand) (*provider.MailboxStatus, error) {
	status, err := cmd.Wait()
	if err != nil {
		return nil, fmt.Errorf("failed to get mailbox status: %v", err)
	}
	return &provider.MailboxStatus{
		Name:          status.Mailbox,
		NumMessages:   *status.NumMessages,
		NumUnseen:     *status.NumUnseen,
		UIDValidity:   status.UIDValidity,
		UIDNext:       uint32(status.UIDNext),
		HighestModSeq: status.HighestModSeq,
	}, nil
}

// FindMailboxByType finds a mailbox by its type (Sent, Drafts, etc.)
//
// The answer is remembered for the connection. Which folder is Drafts or Sent
// does not change from one save to the next, and every send and every draft
// autosave, seconds after typing stops, asked the server again. Creating,
// renaming or deleting a folder here forgets it, and an append that finds the
// remembered folder gone looks it up again (see AppendMessage).
func (p *IMAPProvider) FindMailboxByType(mboxType provider.MailboxType) (*provider.Mailbox, error) {
	mbox, _, err := p.findMailboxByType(mboxType)
	return mbox, err
}

// findMailboxByType is FindMailboxByType, and reports whether the answer was
// remembered rather than listed.
func (p *IMAPProvider) findMailboxByType(mboxType provider.MailboxType) (*provider.Mailbox, bool, error) {
	p.cacheLock.RLock()
	known, ok := p.specialMailboxes[mboxType]
	p.cacheLock.RUnlock()
	if ok {
		return &known, true, nil
	}

	mbox, err := p.listMailboxByType(mboxType)
	if err != nil || mbox == nil {
		// No such folder is not remembered: one may be created elsewhere.
		return mbox, false, err
	}
	p.cacheLock.Lock()
	if p.specialMailboxes == nil {
		p.specialMailboxes = make(map[provider.MailboxType]provider.Mailbox)
	}
	p.specialMailboxes[mboxType] = *mbox
	p.cacheLock.Unlock()
	return mbox, false, nil
}

// forgetSpecialMailboxes drops what FindMailboxByType remembered, for a change
// to which folders exist.
func (p *IMAPProvider) forgetSpecialMailboxes() {
	p.cacheLock.Lock()
	p.specialMailboxes = nil
	p.cacheLock.Unlock()
}

// listMailboxByType finds a personal folder of the type. Shared folders can
// advertise the same attributes, but must never receive this user's drafts
// or outgoing mail.
func (p *IMAPProvider) listMailboxByType(mboxType provider.MailboxType) (*provider.Mailbox, error) {
	var attr imap.MailboxAttr
	var fallbackNames []string

	switch mboxType {
	case provider.MailboxTypeSent:
		attr = imap.MailboxAttrSent
		fallbackNames = []string{"Sent"}
	case provider.MailboxTypeDrafts:
		attr = imap.MailboxAttrDrafts
		fallbackNames = []string{"Drafts", "Draft"}
	case provider.MailboxTypeTrash:
		attr = imap.MailboxAttrTrash
		fallbackNames = []string{"Trash", "Deleted", "Deleted Items"}
	case provider.MailboxTypeJunk:
		attr = imap.MailboxAttrJunk
		fallbackNames = []string{"Junk", "Spam"}
	case provider.MailboxTypeArchive:
		attr = imap.MailboxAttrArchive
		fallbackNames = []string{"Archive", "Archives"}
	}

	ns, err := p.readNamespaces()
	if err != nil {
		return nil, err
	}
	pattern := "%"
	if ns != nil {
		// Personal folders may be nested under INBOX. or another prefix.
		pattern = "*"
	}
	list := p.client.List("", pattern, nil)

	var attrMatched bool
	var best *imap.ListData
	bestRank := len(fallbackNames)
	for {
		mbox := list.Next()
		if mbox == nil {
			break
		}
		if kind, _ := namespaceOf(ns, mbox.Mailbox); kind != "" {
			continue
		}
		attrs := make([]string, len(mbox.Attrs))
		for i, a := range mbox.Attrs {
			attrs[i] = string(a)
		}
		if !selectable(&provider.Mailbox{Attributes: attrs}) {
			continue
		}

		for _, a := range mbox.Attrs {
			if attr == a {
				best = mbox
				attrMatched = true
				break
			}
		}
		if attrMatched {
			break
		}

		name := mbox.Mailbox
		if ns != nil {
			longest := 0
			for _, personal := range ns.Personal {
				if strings.HasPrefix(name, personal.Prefix) && len(personal.Prefix) > longest {
					longest = len(personal.Prefix)
				}
			}
			name = name[longest:]
		}
		for rank, fallback := range fallbackNames {
			if strings.EqualFold(fallback, name) && rank < bestRank {
				best = mbox
				bestRank = rank
				break
			}
		}
	}
	if err := list.Close(); err != nil {
		return nil, p.lostIf(fmt.Errorf("failed to get mailbox with attribute %q: %w", attr, err))
	}

	if best == nil {
		return nil, nil
	}

	result := &provider.Mailbox{
		Name:       best.Mailbox,
		Delimiter:  best.Delim,
		Attributes: make([]string, len(best.Attrs)),
		Total:      -1,
		Unseen:     -1,
	}
	for i, attr := range best.Attrs {
		result.Attributes[i] = string(attr)
	}
	return result, nil
}

// CreateMailbox creates a new mailbox and subscribes to it.
//
// IMAP leaves the two apart, and many servers do not subscribe a mailbox on
// CREATE: a folder made here was then missing from every client that shows
// subscribed folders only. Subscribing is what a mail client's New Folder
// does. A refused
// SUBSCRIBE does not undo or fail the create, since the folder exists either
// way and saying it could not be created would be untrue.
func (p *IMAPProvider) CreateMailbox(name string) error {
	defer p.forgetSpecialMailboxes()
	if err := p.client.Create(name, nil).Wait(); err != nil {
		return err
	}
	if err := p.client.Subscribe(name).Wait(); err != nil {
		log.Printf("alps/provider: created %q, but the server refused to subscribe to it: %v", name, err)
	}
	return nil
}

// DeleteMailbox deletes a mailbox
func (p *IMAPProvider) DeleteMailbox(name string) error {
	defer p.forgetSpecialMailboxes()
	defer p.forgetMailbox(name)
	cmd := p.client.Delete(name)
	return cmd.Wait()
}

// DeleteMailboxIfEmpty checks the hierarchy and count on this connection.
// LIST's pattern can also match siblings (and names can contain wildcards),
// so look for the exact folder and use its delimiter to identify children.
func (p *IMAPProvider) DeleteMailboxIfEmpty(name string) (bool, error) {
	folders, err := p.client.List("", name+"*", nil).Collect()
	if err != nil {
		return false, err
	}
	var folder *imap.ListData
	for _, f := range folders {
		if f.Mailbox == name {
			folder = f
			break
		}
	}
	if folder == nil || slices.Contains(folder.Attrs, imap.MailboxAttrNoSelect) ||
		slices.Contains(folder.Attrs, imap.MailboxAttrNonExistent) || slices.Contains(folder.Attrs, imap.MailboxAttrHasChildren) {
		return false, nil
	}
	if folder.Delim != 0 {
		prefix := name + string(folder.Delim)
		for _, f := range folders {
			if strings.HasPrefix(f.Mailbox, prefix) {
				return false, nil
			}
		}
	}

	// IMAP has no conditional DELETE. Ask for MESSAGES immediately before
	// DELETE, with no intervening command or round trip to the browser.
	status, err := p.client.Status(name, &imap.StatusOptions{NumMessages: true}).Wait()
	if err != nil || status == nil || status.NumMessages == nil || *status.NumMessages != 0 {
		return false, err
	}
	err = p.DeleteMailbox(name)
	return err == nil, err
}

// EmptyMailbox deletes every message in a mailbox, and returns how many there
// were when it started.
//
// The count comes from a SELECT issued HERE, never from the client's cached
// view of the mailbox. `ensureMailboxSelected` is a no-op when the mailbox is
// already the selected one, and the NumMessages it then leaves behind is
// whatever the last command on this connection happened to observe. A stale
// zero made this method return nil without touching a thing — and nil is what
// the route reports to the user as "Mailbox emptied", over a folder still full
// of mail. A re-SELECT of the mailbox already selected is one cheap round trip,
// and it is the only way to know the answer is current.
func (p *IMAPProvider) EmptyMailbox(name string) (int, error) {
	data, err := p.selectMailbox(name)
	if err != nil {
		return 0, err
	}

	if data.NumMessages == 0 {
		return 0, nil
	}

	var seqSet imap.SeqSet
	seqSet.AddRange(1, data.NumMessages)

	err = p.client.Store(seqSet, &imap.StoreFlags{
		Op:     imap.StoreFlagsAdd,
		Silent: true,
		Flags:  []imap.Flag{imap.FlagDeleted},
	}, nil).Close()
	if err != nil {
		return 0, err
	}

	if err := p.client.Expunge().Close(); err != nil {
		return 0, err
	}
	return int(data.NumMessages), nil
}

// RenameMailbox renames a mailbox
func (p *IMAPProvider) RenameMailbox(oldName, newName string) error {
	defer p.forgetSpecialMailboxes()
	defer p.forgetMailbox(oldName)
	cmd := p.client.Rename(oldName, newName, nil)
	return cmd.Wait()
}

// SubscribeMailbox subscribes to a mailbox
func (p *IMAPProvider) SubscribeMailbox(name string) error {
	return p.client.Subscribe(name).Wait()
}

// UnsubscribeMailbox unsubscribes from a mailbox
func (p *IMAPProvider) UnsubscribeMailbox(name string) error {
	return p.client.Unsubscribe(name).Wait()
}

// ensureMailboxSelected ensures the mailbox is selected.
func (p *IMAPProvider) ensureMailboxSelected(mboxName string) error {
	if p.isSelected(mboxName) {
		return nil
	}
	_, err := p.selectMailbox(mboxName)
	return err
}

// selectMailbox selects mailbox. The client records the mailbox selected, or
// none after a SELECT the server refused (RFC 3501 §6.3.1), before its Wait
// returns, and follows the messages that arrive and go: Mailbox() is the
// record to go by.
func (p *IMAPProvider) selectMailbox(mailbox string) (*imap.SelectData, error) {
	if was := p.client.Mailbox(); was != nil && was.Name != mailbox && p.news != nil {
		uidNext := p.selectedUIDNext
		if snapshot := p.idled; snapshot.known && snapshot.mailbox == was.Name && snapshot.selects == p.selects {
			uidNext = snapshot.uidNext
		}
		// Unsolicited selected changes can advance UIDNEXT beyond either
		// snapshot. Do not mistake the first later STATUS for a baseline.
		if p.news.heard.Load() {
			uidNext = 0
		}
		p.news.folders.left(was.Name, was.NumMessages, p.selectedUIDValidity, uidNext)
	}
	data, err := p.client.Select(mailbox, nil).Wait()
	if err != nil {
		return nil, fmt.Errorf("failed to select mailbox: %v", err)
	}
	p.selectedUIDValidity = data.UIDValidity
	p.selectedUIDNext = data.UIDNext
	p.selects++
	return data, nil
}

// SelectedUIDValidity is the UIDVALIDITY under which the last part was read.
// Another selected mailbox, or an unknown UIDVALIDITY, is reported as zero.
func (p *IMAPProvider) SelectedUIDValidity(mailbox string) uint32 {
	if !p.isSelected(mailbox) {
		return 0
	}
	return p.selectedUIDValidity
}

// arrivedSinceSelect reports whether uid may name a message that came into
// the selected mailbox after it was selected. Such a message may not be
// announced to this session yet, and a UID FETCH that misses it is worth
// asking again after a NOOP. Any other message that is still there is in the
// session's view, so a UID FETCH that does not answer it means it is gone.
func (p *IMAPProvider) arrivedSinceSelect(uid imap.UID) bool {
	return p.selectedUIDNext == 0 || uid >= p.selectedUIDNext
}

type ThreadGroup struct {
	RepUID uint32
	UIDs   []uint32
}

// messageSortCriteria is what the user's settings order a listing by: "date",
// the default, or the order mail was filed in.
func (p *IMAPProvider) messageSortCriteria() string {
	var s struct {
		MessageSortCriteria string `json:"message_sort_criteria"`
	}
	sortCriteria := "date" // Default to date
	if p.store != nil {
		if err := p.store.Get("base.settings", &s); err == nil && s.MessageSortCriteria != "" {
			sortCriteria = s.MessageSortCriteria
		}
	}
	return sortCriteria
}

func (p *IMAPProvider) sortGroups(mailbox string, groups []ThreadGroup, sortOrder string) error {
	if len(groups) == 0 {
		return nil
	}

	sortCriteria := p.messageSortCriteria()
	if sortCriteria == "date" {
		// 1. Sort all groups by RepUID first (filing date / sequential proxy)
		if sortOrder == "asc" {
			sort.Slice(groups, func(i, j int) bool {
				return groups[i].RepUID < groups[j].RepUID
			})
		} else {
			sort.Slice(groups, func(i, j int) bool {
				return groups[i].RepUID > groups[j].RepUID
			})
		}

		// 2. Define the sliding window of the newest messages by UID.
		// For descending, newest are at the beginning. For ascending, they are at the end.
		windowSize := 1000
		if len(groups) < windowSize {
			windowSize = len(groups)
		}

		var windowGroups []ThreadGroup
		if sortOrder == "asc" {
			windowStart := len(groups) - windowSize
			windowGroups = groups[windowStart:]
		} else {
			windowGroups = groups[:windowSize]
		}

		// A server with SORT orders the window by date itself. RFC 5256's DATE
		// key is the Date header, else the internal date: the fallback the
		// envelope fetch below applies. That fetch, one envelope per thread,
		// took most of a second for a large inbox.
		if p.client.Caps().Has(imap.CapSort) && p.sortWindowByDate(windowGroups, sortOrder) {
			return nil
		}

		// 3. Initialize cache
		p.cacheLock.Lock()
		if p.dateCache == nil {
			p.dateCache = make(map[string]*mailboxDates)
		}
		// The mailbox is the selected one, and its UIDs are read under the
		// UIDVALIDITY it was selected with.
		kept := p.dateCache[mailbox]
		if kept == nil || kept.uidValidity != p.selectedUIDValidity || len(kept.dates) > 10000 {
			kept = &mailboxDates{uidValidity: p.selectedUIDValidity, dates: make(map[uint32]time.Time)}
			p.dateCache[mailbox] = kept
		}
		mboxCache := kept.dates
		p.cacheLock.Unlock()

		// 4. Batch-fetch only for uncached UIDs in the window
		var uidsToFetch []uint32
		p.cacheLock.RLock()
		for _, g := range windowGroups {
			if _, cached := mboxCache[g.RepUID]; !cached {
				uidsToFetch = append(uidsToFetch, g.RepUID)
			}
		}
		p.cacheLock.RUnlock()

		if len(uidsToFetch) > 0 {
			var repUIDSet imap.UIDSet
			for _, uid := range uidsToFetch {
				repUIDSet.AddNum(imap.UID(uid))
			}

			fetchOptions := imap.FetchOptions{
				Envelope:     true,
				InternalDate: true,
			}
			imapMsgs, err := p.client.Fetch(repUIDSet, &fetchOptions).Collect()
			if err != nil {
				return err
			}

			p.cacheLock.Lock()
			for _, msg := range imapMsgs {
				date := time.Time{}
				if msg.Envelope != nil {
					date = msg.Envelope.Date
				}
				if date.IsZero() {
					date = msg.InternalDate
				}
				mboxCache[uint32(msg.UID)] = date
			}
			p.cacheLock.Unlock()
		}

		// 5. Sort the window in-place chronologically by actual date
		p.cacheLock.RLock()
		if sortOrder == "asc" {
			sort.Slice(windowGroups, func(i, j int) bool {
				d1 := mboxCache[windowGroups[i].RepUID]
				d2 := mboxCache[windowGroups[j].RepUID]
				if d1.Equal(d2) {
					return windowGroups[i].RepUID < windowGroups[j].RepUID
				}
				return d1.Before(d2)
			})
		} else {
			sort.Slice(windowGroups, func(i, j int) bool {
				d1 := mboxCache[windowGroups[i].RepUID]
				d2 := mboxCache[windowGroups[j].RepUID]
				if d1.Equal(d2) {
					return windowGroups[i].RepUID > windowGroups[j].RepUID
				}
				return d1.After(d2)
			})
		}
		p.cacheLock.RUnlock()
	} else {
		// Default to UID (Filing Date) sorting for all groups
		if sortOrder == "asc" {
			sort.Slice(groups, func(i, j int) bool {
				return groups[i].RepUID < groups[j].RepUID
			})
		} else {
			sort.Slice(groups, func(i, j int) bool {
				return groups[i].RepUID > groups[j].RepUID
			})
		}
	}

	return nil
}

// sortWindowByDate orders groups by their representative message's date with
// the server's SORT, newest first unless sortOrder is "asc", and reports
// whether the server answered. Messages with the same date keep the server's
// order, which RFC 5256 breaks by sequence number; a group the server did not
// return goes last.
func (p *IMAPProvider) sortWindowByDate(groups []ThreadGroup, sortOrder string) bool {
	var reps imap.UIDSet
	for _, g := range groups {
		reps.AddNum(imap.UID(g.RepUID))
	}
	data, err := p.client.UIDSort(&imapclient.SortOptions{
		SearchCriteria: &imap.SearchCriteria{UID: []imap.UIDSet{reps}},
		SortCriteria:   []imap.SortCriterion{{Key: imap.SortKeyDate, Reverse: sortOrder != "asc"}},
	}).Wait()
	if err != nil {
		if p.debug {
			slog.Debug("thread sort: SORT failed, fetching envelopes instead", "error", err)
		}
		return false
	}
	position := make(map[uint32]int, len(data.UIDs))
	for i, uid := range data.UIDs {
		position[uint32(uid)] = i
	}
	sort.SliceStable(groups, func(i, j int) bool {
		pi, iok := position[groups[i].RepUID]
		pj, jok := position[groups[j].RepUID]
		if iok != jok {
			return iok
		}
		return pi < pj
	})
	return true
}

func (p *IMAPProvider) fetchThreadGroups(criteria *imap.SearchCriteria) ([]ThreadGroup, error) {
	var algo imap.ThreadAlgorithm
	if p.client.Caps().Has(imap.Cap("THREAD=REFS")) {
		algo = imap.ThreadAlgorithm("REFS")
	} else if p.client.Caps().Has(imap.Cap("THREAD=REFERENCES")) {
		algo = imap.ThreadReferences
	} else if p.client.Caps().Has(imap.Cap("THREAD=ORDEREDSUBJECT")) {
		algo = imap.ThreadOrderedSubject
	}

	if algo == "" {
		return nil, fmt.Errorf("threading not supported by server")
	}

	options := imapclient.ThreadOptions{
		Algorithm:      algo,
		SearchCriteria: criteria,
	}
	threadTrees, err := p.client.UIDThread(&options).Wait()
	if err != nil {
		return nil, fmt.Errorf("UID THREAD failed: %w", err)
	}

	var groups []ThreadGroup

	var collect func(*imap.ThreadData) []uint32
	collect = func(t *imap.ThreadData) []uint32 {
		var uids []uint32
		uids = append(uids, t.Chain...)
		for i := range t.SubThreads {
			uids = append(uids, collect(&t.SubThreads[i])...)
		}
		return uids
	}

	for i := range threadTrees {
		uids := collect(&threadTrees[i])
		if len(uids) == 0 {
			continue
		}

		// Find representative UID (max UID in the thread)
		var repUID uint32
		for _, uid := range uids {
			if uid > repUID {
				repUID = uid
			}
		}

		groups = append(groups, ThreadGroup{
			RepUID: repUID,
			UIDs:   uids,
		})
	}

	return groups, nil
}

// mailboxShape is what a mailbox's conversations depend on: which messages it
// holds. A message's headers never change, so neither does the conversation it
// belongs to, and a flag change moves nothing between conversations. Within one
// UIDVALIDITY a message that arrives takes a UID above every other, so the
// highest UID moves whenever one does, and one that goes without another
// arriving lowers the count. The same count and highest UID are the same
// messages.
//
// UIDNEXT would serve as well, but for the selected mailbox it is known only
// from its SELECT, which new mail leaves behind, and RFC 9051 asks clients not
// to send STATUS for the selected mailbox.
type mailboxShape struct {
	uidValidity uint32
	messages    uint32
	lastUID     imap.UID
}

// threadCache is one mailbox's conversations as THREAD answered them for the
// whole mailbox, in the order a page last asked for, while the mailbox has the
// shape they were answered for.
type threadCache struct {
	shape  mailboxShape
	groups []ThreadGroup
	// order is the sortOrderKey the groups are sorted by, or "" for THREAD's
	// own order. One order is kept: sortGroups orders by RepUID before
	// anything else, so what it answers does not depend on the order it was
	// given, and a page in another order sorts a copy and keeps that.
	order string
	// used is the provider's threadUses when the entry was last used; the
	// least recent goes first.
	used uint64
}

// maxThreadCaches bounds how many mailboxes' conversations a session keeps.
const maxThreadCaches = 8

// currentShape asks the server what the selected mailbox holds now. A NOOP
// brings the message count up to date, unless fresh says one has just been
// answered for it, and once it has finished, a FETCH of the last message by
// its number reads that message's UID. UIDVALIDITY is the one the mailbox was
// selected with.
//
// The two are not sent together, though that would save a round trip. A
// FETCH by number takes the first FETCH response for that number as its
// answer, and the NOOP's updates can carry one. When another client flags the
// last message, removes an earlier one and files a new one, the flag update
// names the old last message by the number the new one ends up with, and is
// taken for the answer: the folder looks unchanged. RFC 9051 §5.5 asks a
// client to wait for a command such as NOOP to finish before it sends one
// that names messages by number, for this reason.
func (p *IMAPProvider) currentShape(fresh bool) (mailboxShape, error) {
	if !fresh {
		if err := p.client.Noop().Wait(); err != nil {
			return mailboxShape{}, err
		}
	}
	mbox := p.client.Mailbox()
	if mbox == nil {
		return mailboxShape{}, errors.New("no mailbox selected")
	}

	shape := mailboxShape{uidValidity: p.selectedUIDValidity, messages: mbox.NumMessages}
	if shape.messages == 0 {
		return shape, nil
	}
	msgs, err := p.client.Fetch(imap.SeqSetNum(shape.messages), &imap.FetchOptions{UID: true}).Collect()
	if err != nil {
		return mailboxShape{}, err
	}
	for _, msg := range msgs {
		if msg.UID > shape.lastUID {
			shape.lastUID = msg.UID
		}
	}
	if shape.lastUID == 0 {
		return mailboxShape{}, errors.New("the server named no UID for the last message")
	}
	return shape, nil
}

// mailboxThreads answers the selected mailbox's conversations, as THREAD
// answers them for the whole mailbox, threading it only when its messages are
// not the ones it was last threaded with.
//
// THREAD is answered over the whole mailbox, so its cost is the mailbox's size
// rather than a page's, and it was sent again for every page, for every
// listing after a cached page was dropped, and for a conversation opened
// without its members at hand. A server that rate-limits it then refused it,
// and the folder was listed without grouping.
//
// The cache entry is returned with the groups, for the order kept with them,
// or nil when the mailbox's shape could not be told and nothing was kept. The
// groups are shared: callers must not change them. fresh is currentShape's.
func (p *IMAPProvider) mailboxThreads(mailbox string, fresh bool) (*threadCache, []ThreadGroup, error) {
	shape, shapeErr := p.currentShape(fresh)
	if shapeErr == nil {
		p.cacheLock.Lock()
		entry := p.threads[mailbox]
		if entry != nil && entry.shape == shape {
			p.threadUses++
			entry.used = p.threadUses
			p.cacheLock.Unlock()
			return entry, entry.groups, nil
		}
		p.cacheLock.Unlock()
	} else if p.debug {
		slog.Debug("thread cache: cannot tell what the mailbox holds, threading it", "mailbox", mailbox, "error", shapeErr)
	}

	groups, err := p.fetchThreadGroups(&imap.SearchCriteria{})
	if err != nil {
		return nil, nil, err
	}
	if shapeErr != nil {
		return nil, groups, nil
	}

	p.cacheLock.Lock()
	defer p.cacheLock.Unlock()
	p.threadUses++
	entry := &threadCache{shape: shape, groups: groups, used: p.threadUses}
	if p.threads == nil {
		p.threads = make(map[string]*threadCache)
	}
	if _, ok := p.threads[mailbox]; !ok && len(p.threads) >= maxThreadCaches {
		var oldest string
		for name, e := range p.threads {
			if oldest == "" || e.used < p.threads[oldest].used {
				oldest = name
			}
		}
		delete(p.threads, oldest)
	}
	p.threads[mailbox] = entry
	return entry, groups, nil
}

// sortCache is one mailbox's UIDs in date order, as SORT answered them for
// the whole mailbox, while the mailbox has the shape they were answered for.
type sortCache struct {
	shape   mailboxShape
	reverse bool
	uids    []imap.UID
	used    uint64
}

// sortedMailboxUIDs answers the selected mailbox's UIDs in date order, newest
// first when reverse, sorting them only when the mailbox's messages are not
// the ones they were last sorted with, in that order.
//
// SORT is answered over the whole mailbox, as THREAD is (see mailboxThreads),
// and a folder listed flat in date order was sorted again for every page and
// every listing after a cached page was dropped. Its messages' dates are their
// Date headers, which never change, so only another message moves the order.
// One order is kept per mailbox: a page in the other sorts again. The UIDs are
// shared: callers must not change them.
func (p *IMAPProvider) sortedMailboxUIDs(mailbox string, reverse, fresh bool) ([]imap.UID, error) {
	shape, shapeErr := p.currentShape(fresh)
	if shapeErr == nil {
		p.cacheLock.Lock()
		entry := p.sorts[mailbox]
		if entry != nil && entry.shape == shape && entry.reverse == reverse {
			p.threadUses++
			entry.used = p.threadUses
			p.cacheLock.Unlock()
			return entry.uids, nil
		}
		p.cacheLock.Unlock()
	} else if p.debug {
		slog.Debug("sort cache: cannot tell what the mailbox holds, sorting it", "mailbox", mailbox, "error", shapeErr)
	}

	data, err := p.client.UIDSort(&imapclient.SortOptions{
		SearchCriteria: &imap.SearchCriteria{},
		SortCriteria:   []imap.SortCriterion{{Key: imap.SortKeyDate, Reverse: reverse}},
	}).Wait()
	if err != nil {
		return nil, err
	}
	if shapeErr != nil {
		return data.UIDs, nil
	}

	p.cacheLock.Lock()
	defer p.cacheLock.Unlock()
	p.threadUses++
	if p.sorts == nil {
		p.sorts = make(map[string]*sortCache)
	}
	if _, ok := p.sorts[mailbox]; !ok && len(p.sorts) >= maxThreadCaches {
		var oldest string
		for name, e := range p.sorts {
			if oldest == "" || e.used < p.sorts[oldest].used {
				oldest = name
			}
		}
		delete(p.sorts, oldest)
	}
	p.sorts[mailbox] = &sortCache{shape: shape, reverse: reverse, uids: data.UIDs, used: p.threadUses}
	return data.UIDs, nil
}

// sortOrderKey names an order of a mailbox's conversations: the user's sort
// setting and the direction.
func sortOrderKey(sortCriteria, sortOrder string) string {
	return sortCriteria + " " + sortOrder
}

// sortedMailboxThreads answers the selected mailbox's conversations in the
// order a page shows them, sorting them only when they are not sorted that way
// already. With the date order a server with SORT is asked to sort them, which
// is another command over the mailbox.
func (p *IMAPProvider) sortedMailboxThreads(mailbox, sortOrder string, fresh bool) ([]ThreadGroup, error) {
	entry, groups, err := p.mailboxThreads(mailbox, fresh)
	if err != nil {
		return nil, err
	}
	key := sortOrderKey(p.messageSortCriteria(), sortOrder)
	if entry != nil {
		p.cacheLock.RLock()
		kept, order := entry.groups, entry.order
		p.cacheLock.RUnlock()
		if order == key {
			return kept, nil
		}
		groups = kept
	}

	sorted := append([]ThreadGroup(nil), groups...)
	if err := p.sortGroups(mailbox, sorted, sortOrder); err != nil {
		return nil, fmt.Errorf("failed to sort thread groups: %w", err)
	}
	if entry != nil {
		p.cacheLock.Lock()
		entry.groups, entry.order = sorted, key
		p.cacheLock.Unlock()
	}
	return sorted, nil
}

// refusedByServer reports whether err is the server declining a command with a
// tagged NO or BAD, rather than the connection or the client giving out.
//
// Only a refusal is worth answering differently. Anything else — a dead
// socket, a malformed response — will fail the next command on this connection
// too, and the caller is better served by the original error than by a second
// one from a fallback that never had a chance.
// searchFailed is the error of a search the server refused. A refusal for one
// of its limits (RFC 5530 [LIMIT]) is a provider.LimitError, with the wait
// the server named when it named one: Sora refuses every search, SORT and
// THREAD with NO [LIMIT] once the account's search budget is used up, and
// says "please wait 42s". The page can then say the server asked to slow
// down, rather than that the folder could not be read. A listing without a
// query is not refused this way: it lists by number instead (see
// SearchMessages).
func searchFailed(command string, err error) error {
	var imapErr *imap.Error
	if errors.As(err, &imapErr) && imapErr.Code == imap.ResponseCodeLimit {
		return &provider.LimitError{RetryAfter: waitNamedIn(imapErr.Text), Cause: fmt.Errorf("%s refused: %w", command, err)}
	}
	return fmt.Errorf("%s failed: %v", command, err)
}

// waitAsked is "wait", then a duration as Go writes one ("42s", "1m5s"): how
// Sora's refusal says how long to wait. RFC 5530 gives [LIMIT] no time of its
// own, so a refusal that says none, or says it otherwise, names none.
var waitAsked = regexp.MustCompile(`(?i)\bwait ((?:\d+(?:\.\d+)?(?:ns|us|µs|ms|s|m|h))+)\b`)

// waitNamedIn is the wait text names, or 0 for none.
func waitNamedIn(text string) time.Duration {
	m := waitAsked.FindStringSubmatch(text)
	if m == nil {
		return 0
	}
	wait, err := time.ParseDuration(m[1])
	if err != nil || wait < 0 {
		return 0
	}
	return wait
}

func refusedByServer(err error) bool {
	var imapErr *imap.Error
	if !errors.As(err, &imapErr) {
		return false
	}
	return imapErr.Type == imap.StatusResponseTypeNo || imapErr.Type == imap.StatusResponseTypeBad
}

// noteThreadFallback records that a mailbox is being listed flat, and reports
// whether this is the first time for this session. A server that refuses
// THREAD refuses it for every page, so the operator wants to hear once, not on
// each click.
func (p *IMAPProvider) noteThreadFallback(mailbox string) bool {
	p.cacheLock.Lock()
	defer p.cacheLock.Unlock()
	if p.threadFallbacks == nil {
		p.threadFallbacks = make(map[string]bool)
	}
	if p.threadFallbacks[mailbox] {
		return false
	}
	p.threadFallbacks[mailbox] = true
	return true
}

// threadedPage paints one page of a THREADed message list: group the mailbox
// into conversations, order the groups, then fetch and convert just the page's
// messages. ListMessages and SearchMessages share it — they differ only in the
// criteria they thread over. whole says the criteria pick out every message,
// and then the conversations are kept for the next page (see mailboxThreads);
// fresh says a NOOP has just been answered for the mailbox (see currentShape).
//
// Its error is RECOVERABLE by design. Nothing here touches session state, so a
// caller that gets one can simply carry on down its own unthreaded path, which
// is what both of them do.
func (p *IMAPProvider) threadedPage(mailbox string, criteria *imap.SearchCriteria, whole, fresh bool, sortOrder string, page, pageSize int) ([]provider.Message, int, error) {
	var groups []ThreadGroup
	var err error
	if whole {
		groups, err = p.sortedMailboxThreads(mailbox, sortOrder, fresh)
		if err != nil {
			return nil, 0, err
		}
	} else {
		groups, err = p.fetchThreadGroups(criteria)
		if err != nil {
			return nil, 0, err
		}

		// Sort groups based on criteria and sortOrder
		if err := p.sortGroups(mailbox, groups, sortOrder); err != nil {
			return nil, 0, fmt.Errorf("failed to sort thread groups: %w", err)
		}
	}

	total := len(groups)
	from := page * pageSize
	to := from + pageSize
	if from >= total {
		return nil, total, nil
	}
	if to > total {
		to = total
	}
	paginatedGroups := groups[from:to]

	// A row's message is fetched with its structure, which its row and the
	// reader opened from it use. The other messages of its conversation are
	// fetched with what the list shows of them, their flags and envelope:
	// a page of a few long conversations fetched hundreds of structures. The
	// two FETCHes go out together, and the answers are told apart by UID.
	var repSet, memberSet imap.UIDSet
	for _, g := range paginatedGroups {
		for _, uid := range g.UIDs {
			if uid == g.RepUID {
				repSet.AddNum(imap.UID(uid))
			} else {
				memberSet.AddNum(imap.UID(uid))
			}
		}
	}

	preview := p.listingPreview()
	repCmd := p.client.Fetch(repSet, &imap.FetchOptions{
		Flags:         true,
		Envelope:      true,
		UID:           true,
		RFC822Size:    true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
		Preview:       preview,
	})
	type fetched struct {
		msgs []*imapclient.FetchMessageBuffer
		err  error
	}
	members := make(chan fetched, 1)
	if len(memberSet) > 0 {
		memberCmd := p.client.Fetch(memberSet, &imap.FetchOptions{
			Flags:      true,
			Envelope:   true,
			UID:        true,
			RFC822Size: true,
		})
		go func() {
			defer func() {
				if v := recover(); v != nil {
					members <- fetched{err: safego.Recovered("FETCH of the conversations' other messages", v)}
				}
			}()
			msgs, err := memberCmd.Collect()
			members <- fetched{msgs, err}
		}()
	} else {
		members <- fetched{}
	}
	imapMsgs, err := repCmd.Collect()
	memberMsgs := <-members
	safego.Raise(memberMsgs.err)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to fetch representative messages: %w", err)
	}
	if memberMsgs.err != nil {
		return nil, 0, fmt.Errorf("failed to fetch the conversations' other messages: %w", memberMsgs.err)
	}

	msgMap := make(map[uint32]*imapclient.FetchMessageBuffer)
	for _, msg := range append(imapMsgs, memberMsgs.msgs...) {
		msgMap[uint32(msg.UID)] = msg
	}

	msgs := make([]provider.Message, 0, len(paginatedGroups))
	for _, g := range paginatedGroups {
		fetchMsg, ok := msgMap[g.RepUID]
		if !ok {
			continue
		}
		converted := p.convertListedMessage(fetchMsg, mailbox, preview != nil)
		converted.ThreadCount = len(g.UIDs)
		converted.ThreadUIDs = make([]string, len(g.UIDs))
		for idx, u := range g.UIDs {
			converted.ThreadUIDs[idx] = strconv.FormatUint(uint64(u), 10)
		}

		// Sort sub-messages in ascending order (chronological) and assign them.
		// A copy: the groups may be the ones kept for the next page.
		members := append([]uint32(nil), g.UIDs...)
		sort.Slice(members, func(i, j int) bool {
			return members[i] < members[j]
		})

		var subMessages []provider.Message
		for _, uid := range members {
			if uid == g.RepUID {
				continue
			}
			subFetchMsg, ok := msgMap[uid]
			if !ok {
				continue
			}
			subMessages = append(subMessages, p.convertIMAPMessage(subFetchMsg, mailbox))
		}
		converted.SubMessages = subMessages

		msgs = append(msgs, converted)
	}

	return msgs, total, nil
}

// ListMessages returns a paginated list of messages
func (p *IMAPProvider) ListMessages(mailbox string, sortOrder string, page, pageSize int) ([]provider.Message, provider.PageInfo, error) {
	// A NOOP will ensure we notice any new message
	noop := p.client.Noop()
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, provider.PageInfo{}, err
	}
	if err := noop.Wait(); err != nil {
		return nil, provider.PageInfo{}, err
	}

	var s struct {
		UI struct {
			EnableThreading *bool `json:"enableThreading"`
		} `json:"ui"`
	}
	enableThreading := true
	if p.store != nil {
		if err := p.store.Get("base.settings", &s); err == nil && s.UI.EnableThreading != nil {
			enableThreading = *s.UI.EnableThreading
		}
	}

	mbox := p.client.Mailbox()
	if isMailboxMassive(mbox) {
		enableThreading = false
	}

	if enableThreading && p.HasThreadCapability() {
		// The NOOP above has brought the mailbox's count up to date.
		msgs, total, err := p.threadedPage(mailbox, &imap.SearchCriteria{}, true, true, sortOrder, page, pageSize)
		if err == nil {
			return msgs, provider.PageInfo{Total: total, Threaded: true}, nil
		}
		if !p.fallBackToFlat(mailbox, err) {
			return nil, provider.PageInfo{}, err
		}
	}

	return p.listByNumber(mailbox, sortOrder, page, pageSize)
}

// listByNumber lists a page of the selected mailbox by message number, the
// order mail arrived in, newest first unless sortOrder is "asc". It searches
// for nothing, so a server that refuses searches still answers it. Each row is
// a thread of its own, so the reader opened from it does not thread either.
func (p *IMAPProvider) listByNumber(mailbox string, sortOrder string, page, pageSize int) ([]provider.Message, provider.PageInfo, error) {
	mbox := p.client.Mailbox()
	if mbox == nil {
		return nil, provider.PageInfo{}, errors.New("no mailbox selected")
	}
	total := int(mbox.NumMessages)

	var from, to int
	if sortOrder == "asc" {
		from = page*pageSize + 1
		to = from + pageSize - 1
		if to > total {
			to = total
		}
		if from > total {
			return nil, provider.PageInfo{Total: total}, nil
		}
	} else {
		to = total - page*pageSize
		from = to - pageSize + 1
		if from <= 0 {
			from = 1
		}
		if to <= 0 {
			return nil, provider.PageInfo{Total: total}, nil
		}
	}

	var seqSet imap.SeqSet
	seqSet.AddRange(uint32(from), uint32(to))
	options := imap.FetchOptions{
		Flags:         true,
		Envelope:      true,
		UID:           true,
		RFC822Size:    true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
		Preview:       p.listingPreview(),
	}
	imapMsgs, err := p.client.Fetch(seqSet, &options).Collect()
	if err != nil {
		return nil, provider.PageInfo{}, fmt.Errorf("failed to fetch message list: %v", err)
	}

	msgs := make([]provider.Message, 0, len(imapMsgs))
	for _, msg := range imapMsgs {
		converted := p.convertListedMessage(msg, mailbox, options.Preview != nil)
		converted.ThreadUIDs = []string{converted.ID.String()}
		msgs = append(msgs, converted)
	}

	// Reverse list of messages if descending
	if sortOrder == "desc" || sortOrder == "" {
		for i := len(msgs)/2 - 1; i >= 0; i-- {
			opp := len(msgs) - 1 - i
			msgs[i], msgs[opp] = msgs[opp], msgs[i]
		}
	}

	return msgs, provider.PageInfo{Total: total}, nil
}

// SearchMessageIDs answers every UID in the mailbox the query matches, and
// nothing about those messages: what an action on a whole folder is applied to.
// One SEARCH, so the answer is the mailbox as it stands, not the page of a
// listing the client happens to hold.
func (p *IMAPProvider) SearchMessageIDs(mailbox, query string) ([]provider.MessageID, error) {
	if err := ValidateSearch(query); err != nil {
		return nil, err
	}

	if p.client == nil {
		return nil, fmt.Errorf("IMAP client not initialized")
	}
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, err
	}

	criteria := prepareIMAPSearch(query)
	if criteria == nil {
		// No query is the whole mailbox, as an unfiltered listing is.
		criteria = &imap.SearchCriteria{}
	}

	data, err := p.client.UIDSearch(criteria, nil).Wait()
	if err != nil {
		return nil, fmt.Errorf("failed to search %q: %v", mailbox, err)
	}

	uids := data.AllUIDs()
	ids := make([]provider.MessageID, 0, len(uids))
	for _, uid := range uids {
		ids = append(ids, IMAPUID(uid))
	}
	return ids, nil
}

// SearchMessages searches messages in a mailbox
func (p *IMAPProvider) SearchMessages(mailbox, query string, sortOrder string, page, pageSize int) ([]provider.Message, provider.PageInfo, error) {
	if err := ValidateSearch(query); err != nil {
		return nil, provider.PageInfo{}, err
	}

	if mailbox == "*" {
		return p.searchAllFolders(query, sortOrder, page, pageSize)
	}

	// A NOOP, as ListMessages sends, for mail that arrived since the mailbox
	// was selected. A check for new mail reads the counts on the session's
	// other connection, and this one is told of the arrival only by a command
	// that lets the server say so. Without it, the listing that followed the
	// check went without the new mail, unless something else had been asked
	// on this connection first, as the folder list was when every change
	// dropped it.
	noop := p.client.Noop()
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, provider.PageInfo{}, err
	}
	if err := noop.Wait(); err != nil {
		return nil, provider.PageInfo{}, err
	}

	mbox := p.client.Mailbox()
	if isMailboxMassive(mbox) && query == "" && !p.sortsLargeFolder(mbox) {
		// Nothing orders this folder by date at a cost worth paying: it is
		// listed in the order its mail arrived.
		return p.listByNumber(mailbox, sortOrder, page, pageSize)
	}

	searchCriteria := prepareIMAPSearch(query)

	var s struct {
		UI struct {
			EnableThreading *bool `json:"enableThreading"`
		} `json:"ui"`
	}
	enableThreading := true
	if p.store != nil {
		if err := p.store.Get("base.settings", &s); err == nil && s.UI.EnableThreading != nil {
			enableThreading = *s.UI.EnableThreading
		}
	}

	mbox = p.client.Mailbox()
	if isMailboxMassive(mbox) {
		enableThreading = false
	}

	if enableThreading && p.HasThreadCapability() {
		msgs, total, err := p.threadedPage(mailbox, searchCriteria, query == "", true, sortOrder, page, pageSize)
		if err == nil {
			return msgs, provider.PageInfo{Total: total, Threaded: true}, nil
		}
		if !p.fallBackToFlat(mailbox, err) {
			return nil, provider.PageInfo{}, err
		}
		// A server can refuse THREAD over a folder it will happily list — it is
		// the most expensive thing a client asks for, so it is the first thing
		// a server throttles (ours answers `NO [LIMIT] ... slow down`). That is
		// a reason to show the folder UNTHREADED, not to fail the page: a flat
		// list is the whole folder, just without the grouping. Same call the
		// SORT fallback in sortGroups makes.
		if p.debug {
			slog.Debug("threaded list: THREAD failed, listing flat instead", "error", err)
		}
	}

	// Without a query the listing is the whole folder, and message numbers
	// list all of it, in the order mail arrived. When the server refuses the
	// SORT or SEARCH asked for below, the folder is listed by number instead.
	// A server that rations searches refuses them once it has refused THREAD:
	// Sora charges THREAD, SORT and SEARCH to one budget per account. That
	// costs at most the date order, not the folder. A search with a query has
	// no such answer, since only the server knows what matches, and fails as
	// before.
	// The initial NOOP has already brought the selected mailbox up to date.
	byNumber := func(command string, refusal error) ([]provider.Message, provider.PageInfo, error) {
		if p.debug {
			slog.Debug("flat list: command refused, listing by number instead", "command", command, "error", refusal)
		}
		return p.listByNumber(mailbox, sortOrder, page, pageSize)
	}

	reverse := sortOrder == "desc" || sortOrder == ""
	var uids []imap.UID
	if !p.client.Caps().Has(imap.CapSort) {
		data, err := p.client.UIDSearch(searchCriteria, nil).Wait()
		if err != nil {
			if query == "" && refusedByServer(err) {
				return byNumber("SEARCH", err)
			}
			return nil, provider.PageInfo{}, searchFailed("SEARCH", err)
		}
		if data != nil {
			uids = data.AllUIDs()
		}
		if reverse {
			slices.Reverse(uids)
		}
	} else if query == "" {
		// The whole folder: its order is kept (see sortedMailboxUIDs).
		var err error
		uids, err = p.sortedMailboxUIDs(mailbox, reverse, true)
		if err != nil {
			if refusedByServer(err) {
				return byNumber("SORT", err)
			}
			return nil, provider.PageInfo{}, searchFailed("SORT", err)
		}
	} else {
		sortOptions := &imapclient.SortOptions{
			SearchCriteria: searchCriteria,
			SortCriteria: []imap.SortCriterion{
				{Key: imap.SortKeyDate, Reverse: reverse},
			},
		}
		sortData, err := p.client.UIDSort(sortOptions).Wait()
		if err != nil {
			return nil, provider.PageInfo{}, searchFailed("SORT", err)
		}
		uids = sortData.UIDs
	}

	total := len(uids)

	from := page * pageSize
	to := from + pageSize
	if from >= len(uids) {
		return nil, provider.PageInfo{Total: total}, nil
	}
	if to > len(uids) {
		to = len(uids)
	}
	uids = uids[from:to]

	indexes := make(map[imap.UID]int)
	for i, uid := range uids {
		indexes[uid] = i
	}

	options := imap.FetchOptions{
		Envelope:      true,
		Flags:         true,
		UID:           true,
		RFC822Size:    true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
		Preview:       p.listingPreview(),
	}
	results, err := p.client.Fetch(imap.UIDSetNum(uids...), &options).Collect()
	if err != nil {
		return nil, provider.PageInfo{}, fmt.Errorf("failed to fetch message list: %v", err)
	}

	msgs := make([]provider.Message, len(uids))
	for _, msg := range results {
		i, ok := indexes[msg.UID]
		if !ok {
			continue
		}
		msgs[i] = p.convertListedMessage(msg, mailbox, options.Preview != nil)
	}

	var validMsgs []provider.Message
	for _, msg := range msgs {
		if msg.ID != nil {
			validMsgs = append(validMsgs, msg)
		}
	}

	return validMsgs, provider.PageInfo{Total: total}, nil
}

// GetMessageMetadata fetches a message's metadata without downloading any body parts
func (p *IMAPProvider) GetMessageMetadata(mailbox string, id provider.MessageID) (*provider.Message, error) {
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, err
	}

	uid := id.(IMAPUID)
	bodySection := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"Authentication-Results"},
		Peek:         true,
	}
	referencesBodySection := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"References"},
		Peek:         true,
	}
	options := imap.FetchOptions{
		Envelope:      true,
		UID:           true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
		Flags:         true,
		RFC822Size:    true,
		BodySection:   []*imap.FetchItemBodySection{bodySection, referencesBodySection},
	}

	msgs, err := p.client.Fetch(imap.UIDSetNum(imap.UID(uid)), &options).Collect()
	if err != nil {
		return nil, fmt.Errorf("failed to fetch message metadata: %v", err)
	} else if len(msgs) == 0 {
		// Try syncing state with NOOP and fetching again, for a message the
		// session may not have been told about yet. Any other is gone.
		if p.arrivedSinceSelect(imap.UID(uid)) {
			if err := p.client.Noop().Wait(); err == nil {
				msgs, err = p.client.Fetch(imap.UIDSetNum(imap.UID(uid)), &options).Collect()
				if err != nil {
					return nil, fmt.Errorf("failed to fetch message metadata after NOOP: %v", err)
				}
			}
		}
		if len(msgs) == 0 {
			return nil, fmt.Errorf("UID %d: %w", uid, provider.ErrMessageNotFound)
		}
	}

	converted := p.convertIMAPMessage(msgs[0], mailbox)
	return &converted, nil
}

// GetMessagePart fetches a message part
func (p *IMAPProvider) GetMessagePart(mailbox string, id provider.MessageID, partPath []int) (*provider.Message, *message.Entity, error) {
	uid := id.(IMAPUID)
	msg, part, _, _, err := p.getMessagePartWithData(mailbox, imap.UID(uid), partPath)
	if err != nil {
		return nil, nil, err
	}
	converted := p.convertIMAPMessage(msg, mailbox)
	return &converted, part, nil
}

// GetMessagePartRaw fetches a message part's raw bytes
func (p *IMAPProvider) GetMessagePartRaw(mailbox string, id provider.MessageID, partPath []int, limit int64) (*provider.Message, []byte, []byte, error) {
	uid := id.(IMAPUID)
	msg, headerBuf, bodyBuf, _, _, err := p.getMessagePartRawWith(mailbox, imap.UID(uid), partPath, partRequest{limit: limit})
	if err != nil {
		return nil, nil, nil, err
	}
	converted := p.convertIMAPMessage(msg, mailbox)
	return &converted, headerBuf, bodyBuf, nil
}

// GetMessagePartForDownload reads a part for download, preserving the stored
// octets of text/* parts that IMAP BINARY canonicalizes to CRLF (RFC 3516 §6).
// When stored is true, the caller already knows the part must be read as
// stored (BODY.PEEK) without trying BINARY.PEEK first.
func (p *IMAPProvider) GetMessagePartForDownload(mailbox string, id provider.MessageID, partPath []int, limit int64, stored bool) (*provider.Message, []byte, []byte, error) {
	uid := id.(IMAPUID)
	msg, headerBuf, bodyBuf, _, _, err := p.getMessagePartRawWith(mailbox, imap.UID(uid), partPath, partRequest{limit: limit, stored: stored, preserveText: true})
	if err != nil {
		return nil, nil, nil, err
	}
	converted := p.convertIMAPMessage(msg, mailbox)
	return &converted, headerBuf, bodyBuf, nil
}

// GetMessagePartForReader reads a part of a message with what the reader
// shows beside it, in one FETCH: the envelope, flags and structure, the
// part's MIME header, and the Authentication-Results and References fields.
//
// A listing row has the structure to choose the part from, but not the two
// fields, so a listed message opens with this one read. Without it the
// reader read the message twice: its metadata, for those fields and the
// structure, and then the part.
func (p *IMAPProvider) GetMessagePartForReader(mailbox string, id provider.MessageID, partPath []int) (*provider.Message, []byte, []byte, error) {
	msg, headerBuf, bodyBuf, _, _, err := p.GetMessagePartForReaderWithParts(mailbox, id, partPath, nil)
	return msg, headerBuf, bodyBuf, err
}

// GetMessagePartForReaderWithParts is GetMessagePartForReader, reading in the
// same FETCH the parts at also, each with its MIME header: an HTML body's
// images, which the page asks for as soon as it shows the body. A part the
// server did not send is nil in the answers, which are in the order of also.
func (p *IMAPProvider) GetMessagePartForReaderWithParts(mailbox string, id provider.MessageID, partPath []int, also [][]int) (*provider.Message, []byte, []byte, [][]byte, [][]byte, error) {
	uid := id.(IMAPUID)
	references := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"References"},
		Peek:         true,
	}
	msg, headerBuf, bodyBuf, alsoHeaders, alsoBodies, err := p.getMessagePartRawWith(mailbox, imap.UID(uid), partPath, partRequest{reader: true, also: also, extra: []*imap.FetchItemBodySection{authResultsSection(), references}})
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}
	// The verdict and the References are read out of the fields here, as for
	// any FETCH that carries them.
	converted := p.convertIMAPMessage(msg, mailbox)
	return &converted, headerBuf, bodyBuf, alsoHeaders, alsoBodies, nil
}

// GetMessagePartWithData fetches a message part with both entity and raw data
func (p *IMAPProvider) GetMessagePartWithData(mailbox string, id provider.MessageID, partPath []int) (*provider.Message, *message.Entity, []byte, []byte, error) {
	uid := id.(IMAPUID)
	msg, part, headerBuf, bodyBuf, err := p.getMessagePartWithData(mailbox, imap.UID(uid), partPath)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	converted := p.convertIMAPMessage(msg, mailbox)
	return &converted, part, headerBuf, bodyBuf, nil
}

type partRequest struct {
	limit        int64
	stored       bool // skip BINARY and fetch the part as stored
	preserveText bool // downloads must keep text line endings
	reader       bool
	also         [][]int
	extra        []*imap.FetchItemBodySection
}

func (p *IMAPProvider) getMessagePartRawWith(mailbox string, uid imap.UID, partPath []int, req partRequest) (*imapclient.FetchMessageBuffer, []byte, []byte, [][]byte, [][]byte, error) {
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, nil, nil, nil, nil, err
	}

	// A part, where the server can undo its transfer encoding itself (BINARY,
	// RFC 3516), is asked for as BINARY.PEEK: its bytes as they are, without
	// the third more that base64 sends, and without alps decoding it again.
	// A server may still refuse a part, as one under a transfer encoding it
	// does not know ([UNKNOWN-CTE]); that part is read as stored. The whole
	// message is always read as stored: it is what a download of it gives.
	if !req.stored && len(partPath) > 0 && p.client.Caps().Has(imap.CapBinary) {
		msg, headerBuf, bodyBuf, alsoHeaders, alsoBodies, err := p.fetchPart(uid, partPath, req, true)
		// BINARY canonicalizes text line endings (RFC 3516, section 6).
		// When a cold download discovers a text part, read it as stored
		// through BODY so the caller can undo only its transfer encoding.
		if err == nil && req.preserveText {
			h, parseErr := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerBuf)))
			if parseErr != nil {
				return nil, nil, nil, nil, nil, parseErr
			}
			if isTextMIMEHeader(h) {
				return p.fetchPart(uid, partPath, req, false)
			}
		}
		if err == nil || errors.Is(err, provider.ErrMessageNotFound) || errors.Is(err, provider.ErrPartTooLarge) {
			return msg, headerBuf, bodyBuf, alsoHeaders, alsoBodies, err
		}
	}
	return p.fetchPart(uid, partPath, req, false)
}

func isTextMIMEHeader(h textproto.Header) bool {
	header := message.Header{Header: h}
	mimeType, _, _ := header.ContentType()
	if mimeType == "" {
		raw, _, _ := strings.Cut(h.Get("Content-Type"), ";")
		mimeType = strings.TrimSpace(raw)
	}
	return strings.HasPrefix(strings.ToLower(mimeType), "text/")
}

// fetchPart is one FETCH of a part and its MIME header, and of the parts at
// also with theirs, with the extra sections asked for beside them; the parts
// as BINARY.PEEK where binary says. A part read as BINARY comes with
// "Content-Transfer-Encoding: binary" in its header, which is what its bytes
// now are.
func (p *IMAPProvider) fetchPart(uid imap.UID, partPath []int, req partRequest, binary bool) (*imapclient.FetchMessageBuffer, []byte, []byte, [][]byte, [][]byte, error) {
	also, extra := req.also, req.extra
	budget := int64(provider.MaxPartBytes)
	if req.reader {
		budget = provider.MaxReaderBytes
	}
	limit := req.limit
	if limit <= 0 || limit > budget {
		limit = budget + 1
	}
	partial := &imap.SectionPartial{Size: limit}
	headerItem := &imap.FetchItemBodySection{
		Peek: true,
		Part: partPath,
	}
	if len(partPath) > 0 {
		headerItem.Specifier = imap.PartSpecifierMIME
	} else {
		headerItem.Specifier = imap.PartSpecifierHeader
	}

	// PEEK, like the header: a plain BODY[] fetch sets \Seen on the server as
	// a side effect (RFC 3501, 6.4.5). A read of a message goes through here
	// or through getMessagePartWithData — the reader opening it, an inline
	// image, an attachment, a printout — and none of them is the user saying
	// the message was read. The client sets \Seen itself, when the "Mark as
	// read" setting says to.
	bodyItem := &imap.FetchItemBodySection{
		Peek: true,
		Part: partPath,
	}
	if len(partPath) > 0 {
		bodyItem.Specifier = imap.PartSpecifierNone
	} else {
		bodyItem.Specifier = imap.PartSpecifierText
	}
	binaryItem := &imap.FetchItemBinarySection{Peek: true, Part: partPath}
	bodyItem.Partial, binaryItem.Partial = partial, partial

	options := imap.FetchOptions{
		Envelope:      true,
		UID:           true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
		Flags:         true,
		RFC822Size:    true,
		BodySection:   append([]*imap.FetchItemBodySection{headerItem, bodyItem}, extra...),
	}
	if binary {
		options.BodySection = append([]*imap.FetchItemBodySection{headerItem}, extra...)
		options.BinarySection = []*imap.FetchItemBinarySection{binaryItem}
	}
	type alsoItems struct {
		header, body *imap.FetchItemBodySection
		binary       *imap.FetchItemBinarySection
	}
	alsoSections := make([]alsoItems, len(also))
	for i, path := range also {
		alsoSections[i].header = &imap.FetchItemBodySection{Specifier: imap.PartSpecifierMIME, Part: path, Peek: true}
		options.BodySection = append(options.BodySection, alsoSections[i].header)
		if binary {
			alsoSections[i].binary = &imap.FetchItemBinarySection{Part: path, Peek: true, Partial: partial}
			options.BinarySection = append(options.BinarySection, alsoSections[i].binary)
		} else {
			alsoSections[i].body = &imap.FetchItemBodySection{Specifier: imap.PartSpecifierNone, Part: path, Peek: true, Partial: partial}
			options.BodySection = append(options.BodySection, alsoSections[i].body)
		}
	}

	msg, err := p.fetchParts(uid, &options, budget, req.reader)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}
	headerBuf := msg.FindBodySection(headerItem)
	var bodyBuf []byte
	if binary {
		bodyBuf = msg.FindBinarySection(binaryItem)
	} else {
		bodyBuf = msg.FindBodySection(bodyItem)
	}
	if headerBuf == nil || bodyBuf == nil && !req.reader {
		return nil, nil, nil, nil, nil, fmt.Errorf("server didn't return header and body")
	}
	headerBuf = partHeader(headerBuf, msg.BodyStructure, partPath)
	if binary {
		if headerBuf, err = binaryHeader(headerBuf); err != nil {
			return nil, nil, nil, nil, nil, err
		}
	}

	var alsoHeaders, alsoBodies [][]byte
	if len(also) > 0 {
		alsoHeaders, alsoBodies = make([][]byte, len(also)), make([][]byte, len(also))
		for i, items := range alsoSections {
			header := msg.FindBodySection(items.header)
			var body []byte
			if binary {
				body = msg.FindBinarySection(items.binary)
			} else {
				body = msg.FindBodySection(items.body)
			}
			if header == nil || body == nil {
				continue
			}
			header = partHeader(header, msg.BodyStructure, also[i])
			if binary {
				if header, err = binaryHeader(header); err != nil {
					continue
				}
			}
			alsoHeaders[i], alsoBodies[i] = header, body
		}
	}

	return msg, headerBuf, bodyBuf, alsoHeaders, alsoBodies, nil
}

// partHeader is a part's MIME header as the server answered it, with the
// type, transfer encoding and disposition it leaves out taken from the
// message's structure.
//
// A message that is not a multipart has one part, whose fields are in the
// message's own header. Some servers answer BODY[1.MIME] of it with no fields
// (RFC 3501 does not say what it holds), and the part was then read as plain
// text under no transfer encoding: quoted-printable HTML was shown with its
// `=09` and `=3D`. The structure, read in the same FETCH, has them.
func partHeader(headerBuf []byte, structure imap.BodyStructure, partPath []int) []byte {
	if structure == nil || len(partPath) == 0 {
		return headerBuf
	}
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerBuf)))
	if err != nil && len(bytes.TrimSpace(headerBuf)) > 0 {
		return headerBuf
	}
	header := message.Header{Header: h}
	if header.Has("Content-Type") && header.Has("Content-Transfer-Encoding") && header.Has("Content-Disposition") {
		return headerBuf
	}
	var part *imap.BodyStructureSinglePart
	structure.Walk(func(path []int, node imap.BodyStructure) bool {
		if slices.Equal(path, partPath) {
			part, _ = node.(*imap.BodyStructureSinglePart)
		}
		return part == nil
	})
	if part == nil {
		return headerBuf
	}
	changed := false
	if !header.Has("Content-Type") && part.Type != "" && part.Subtype != "" {
		header.SetContentType(part.MediaType(), part.Params)
		changed = true
	}
	if !header.Has("Content-Transfer-Encoding") && part.Encoding != "" {
		header.Set("Content-Transfer-Encoding", part.Encoding)
		changed = true
	}
	if disposition := part.Disposition(); !header.Has("Content-Disposition") && disposition != nil && disposition.Value != "" {
		header.SetContentDisposition(disposition.Value, disposition.Params)
		changed = true
	}
	if !changed {
		return headerBuf
	}
	var completed bytes.Buffer
	if err := textproto.WriteHeader(&completed, header.Header); err != nil {
		return headerBuf
	}
	return completed.Bytes()
}

// binaryHeader is a part's MIME header saying
// "Content-Transfer-Encoding: binary", for the part's bytes read as BINARY.
func binaryHeader(headerBuf []byte) ([]byte, error) {
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerBuf)))
	if err != nil {
		return nil, fmt.Errorf("failed to read part header: %v", err)
	}
	h.Set("Content-Transfer-Encoding", "binary")
	var rewritten bytes.Buffer
	if err := textproto.WriteHeader(&rewritten, h); err != nil {
		return nil, err
	}
	return rewritten.Bytes(), nil
}

func (p *IMAPProvider) getMessagePartWithData(mailbox string, uid imap.UID, partPath []int) (*imapclient.FetchMessageBuffer, *message.Entity, []byte, []byte, error) {
	msg, headerBuf, bodyBuf, _, _, err := p.getMessagePartRawWith(mailbox, uid, partPath, partRequest{stored: true})
	if err != nil {
		return nil, nil, nil, nil, err
	}
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerBuf)))
	if err != nil {
		return nil, nil, nil, nil, fmt.Errorf("failed to read part header: %v", err)
	}

	// A charset alps does not know leaves the part's text as it is stored,
	// its transfer encoding undone: as it must be kept by a draft that
	// carries the part forward, and as good as can be had for any other read.
	part, err := provider.DecodePart(message.Header{Header: h}, bodyBuf)
	if err != nil && !message.IsUnknownCharset(err) {
		return nil, nil, nil, nil, fmt.Errorf("failed to create message reader: %v", err)
	}

	return msg, part, headerBuf, bodyBuf, nil
}

// GetMessagePartsRaw reads several parts of one message as they are stored,
// each with its MIME header, in one FETCH, and returns the headers and the
// bodies in the order of paths.
//
// A draft save carries the parts of the message it forwards, or of the draft
// saved before it, and reads them all on every save. Read one at a time with
// GetMessagePartWithData, that was a round trip per part, and each one also
// fetched the message's envelope and structure, which the save does not use.
// The parts are peeked at, so reading them does not mark the message seen.
//
// As stored, not decoded: the caller decodes them, and needs to know whether
// a text was converted to UTF-8, which a part decoded here left it to guess.
func (p *IMAPProvider) GetMessagePartsRaw(mailbox string, id provider.MessageID, paths [][]int) (headers, bodies [][]byte, err error) {
	return p.GetMessagePartsRawLimit(mailbox, id, paths, provider.MaxPartBytes)
}

// GetMessagePartsRawLimit shares a stored-byte budget across all requested parts.
func (p *IMAPProvider) GetMessagePartsRawLimit(mailbox string, id provider.MessageID, paths [][]int, budget int64) (headers, bodies [][]byte, err error) {
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, nil, err
	}
	uid := imap.UID(id.(IMAPUID))

	type partItems struct{ header, body *imap.FetchItemBodySection }
	items := make([]partItems, len(paths))
	var sections []*imap.FetchItemBodySection
	for i, path := range paths {
		header := &imap.FetchItemBodySection{Specifier: imap.PartSpecifierMIME, Part: path, Peek: true}
		body := &imap.FetchItemBodySection{Specifier: imap.PartSpecifierNone, Part: path, Peek: true, Partial: &imap.SectionPartial{Size: min(budget, provider.MaxPartBytes) + 1}}
		if len(path) == 0 {
			header.Specifier = imap.PartSpecifierHeader
			body.Specifier = imap.PartSpecifierText
		}
		items[i] = partItems{header, body}
		sections = append(sections, header, body)
	}
	options := imap.FetchOptions{UID: true, BodySection: sections}
	// The structure is read only with part 1, which is the one part of a
	// message that is not a multipart: see partHeader.
	if slices.ContainsFunc(paths, func(path []int) bool { return slices.Equal(path, []int{1}) }) {
		options.BodyStructure = &imap.FetchItemBodyStructure{Extended: true}
	}

	msg, err := p.fetchParts(uid, &options, budget, false)
	if err != nil {
		return nil, nil, err
	}
	headers, bodies = make([][]byte, len(paths)), make([][]byte, len(paths))
	for i, item := range items {
		headers[i] = msg.FindBodySection(item.header)
		bodies[i] = msg.FindBodySection(item.body)
		if headers[i] == nil || bodies[i] == nil {
			return nil, nil, fmt.Errorf("server didn't return header and body of part %v", paths[i])
		}
		headers[i] = partHeader(headers[i], msg.BodyStructure, paths[i])
	}
	return headers, bodies, nil
}

// SetMessagesFlags sets flags for multiple messages
func (p *IMAPProvider) SetMessagesFlags(mailbox string, ids []provider.MessageID, op provider.FlagOperation) error {
	if len(ids) == 0 {
		return nil
	}
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return err
	}

	var uidSet imap.UIDSet
	for _, id := range ids {
		uid := id.(IMAPUID)
		uidSet.AddNum(imap.UID(uid))
	}

	var imapOp imap.StoreFlagsOp
	switch op.Op {
	case provider.FlagOpSet:
		imapOp = imap.StoreFlagsSet
	case provider.FlagOpAdd:
		imapOp = imap.StoreFlagsAdd
	case provider.FlagOpRemove:
		imapOp = imap.StoreFlagsDel
	}

	flags := make([]imap.Flag, len(op.Flags))
	for i, flag := range op.Flags {
		flags[i] = imap.Flag(flag)
	}

	return p.client.Store(uidSet, &imap.StoreFlags{
		Op:     imapOp,
		Silent: op.Silent,
		Flags:  flags,
	}, nil).Close()
}

// MarkAnswered marks a message as answered
func (p *IMAPProvider) MarkAnswered(mailbox string, id provider.MessageID) error {
	uid := id.(IMAPUID)
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return err
	}

	return p.client.Store(imap.UIDSetNum(imap.UID(uid)), &imap.StoreFlags{
		Op:     imap.StoreFlagsAdd,
		Silent: true,
		Flags:  []imap.Flag{imap.FlagAnswered},
	}, nil).Close()
}

// AppendMessage appends a message to a mailbox and returns the UID
//
// With no mailbox named, the message is filed by type (Sent, Drafts, ...):
// it is the user's own, and stored seen. A message stored into a mailbox the
// caller names is stored as it is, unseen, as a delivery would be, and as the
// maildir provider stores it.
func (p *IMAPProvider) AppendMessage(mailbox string, msg provider.OutgoingMessageWriter, mboxType provider.MailboxType) (*provider.Mailbox, provider.MessageID, uint32, error) {
	if mailbox != "" {
		return p.appendToNamed(mailbox, msg)
	}
	mbox, remembered, err := p.findMailboxByType(mboxType)
	if err != nil {
		return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, err)
	}
	if mbox == nil {
		return nil, nil, 0, fmt.Errorf("%w: unable to resolve mailbox", provider.ErrAppendNotStarted)
	}

	// IMAP needs to know in advance the final size of the message
	var buf bytes.Buffer
	if _, err := msg.WriteTo(&buf); err != nil {
		return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, err)
	}
	size := uint32(buf.Len())
	select {
	case <-p.client.Closed():
		return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, net.ErrClosed)
	default:
	}

	flags := []imap.Flag{imap.FlagSeen}
	if mboxType == provider.MailboxTypeDrafts {
		flags = append(flags, imap.FlagDraft)
	}
	options := imap.AppendOptions{Flags: flags}
	uidNext, err := p.uidNextWithoutUIDPlus(mbox.Name)
	if err != nil {
		return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, err)
	}
	appendData, err := p.appendTo(mbox.Name, buf.Bytes(), &options)
	var imapErr *imap.Error
	if remembered && errors.As(err, &imapErr) && imapErr.Code == imap.ResponseCodeTryCreate {
		// The remembered folder is gone, renamed or deleted by another
		// client: look it up again, once.
		p.forgetSpecialMailboxes()
		if mbox, _, err = p.findMailboxByType(mboxType); err == nil && mbox == nil {
			err = fmt.Errorf("unable to resolve mailbox")
		}
		if err != nil {
			return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, err)
		}
		uidNext, err = p.uidNextWithoutUIDPlus(mbox.Name)
		if err != nil {
			return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, err)
		}
		appendData, err = p.appendTo(mbox.Name, buf.Bytes(), &options)
	}
	if err != nil {
		return nil, nil, 0, err
	}

	// Try to get UID from APPENDUID response. No NOOP is needed after it: an
	// append to the selected mailbox is announced to it with EXISTS.
	var uid provider.MessageID
	if appendData != nil && appendData.UID != 0 {
		uid = IMAPUID(appendData.UID)
	} else if uidNext != 0 {
		uid = p.storedUID(mbox.Name, uidNext, buf.Bytes())
	}

	return mbox, uid, size, nil
}

// appendToNamed stores msg in the mailbox of that name, without flags.
func (p *IMAPProvider) appendToNamed(name string, msg provider.OutgoingMessageWriter) (*provider.Mailbox, provider.MessageID, uint32, error) {
	var buf bytes.Buffer
	if _, err := msg.WriteTo(&buf); err != nil {
		return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, err)
	}
	select {
	case <-p.client.Closed():
		return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, net.ErrClosed)
	default:
	}
	uidNext, err := p.uidNextWithoutUIDPlus(name)
	if err != nil {
		return nil, nil, 0, fmt.Errorf("%w: %w", provider.ErrAppendNotStarted, err)
	}
	appendData, err := p.appendTo(name, buf.Bytes(), &imap.AppendOptions{})
	if err != nil {
		return nil, nil, 0, err
	}
	var uid provider.MessageID
	if appendData != nil && appendData.UID != 0 {
		uid = IMAPUID(appendData.UID)
	} else if uidNext != 0 {
		uid = p.storedUID(name, uidNext, buf.Bytes())
	}
	return &provider.Mailbox{Name: name}, uid, uint32(buf.Len()), nil
}

// uidNextWithoutUIDPlus reads the UID mailbox gives the next message stored
// in it, from a server without UIDPLUS, which will not say which UID it gave
// a message appended to it; 0 from one with UIDPLUS, or when it cannot be
// read. See storedUID.
func (p *IMAPProvider) uidNextWithoutUIDPlus(mailbox string) (imap.UID, error) {
	if p.client.Caps().Has(imap.CapUIDPlus) {
		return 0, nil
	}
	var status *imap.StatusData
	err := p.answeredWithin("STATUS before APPEND", func() (err error) {
		status, err = p.client.Status(mailbox, &imap.StatusOptions{UIDNext: true}).Wait()
		return err
	})
	if err != nil {
		var refused *imap.Error
		if errors.As(err, &refused) && (refused.Type == imap.StatusResponseTypeNo || refused.Type == imap.StatusResponseTypeBad) {
			return 0, nil
		}
		p.client.Close()
		return 0, p.lostIf(err)
	}
	return status.UIDNext, nil
}

// storedUID finds the UID of message, which a server without UIDPLUS has
// just stored in mailbox, by its Message-ID; nil when it cannot be told.
//
// Every save of a draft has the draft's Message-ID, and earlier copies of it
// may be in the mailbox, left by saves that could not name theirs. UIDs only
// grow, so a copy stored since uidNext was read has uidNext or one above it,
// and an earlier copy does not. Only when exactly one copy is so is it this
// message: two would mean another client stored one meanwhile, and either
// could be this one.
func (p *IMAPProvider) storedUID(mailbox string, uidNext imap.UID, message []byte) provider.MessageID {
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(message)))
	if err != nil {
		return nil
	}
	ids := provider.MessageIDs(h.Get("Message-Id"))
	if len(ids) != 1 {
		return nil
	}
	var stored provider.MessageID
	err = p.answeredWithin("UID lookup after APPEND", func() error {
		if err := p.ensureMailboxSelected(mailbox); err != nil {
			return err
		}
		var since imap.UIDSet
		since.AddRange(uidNext, 0)
		data, err := p.client.UIDSearch(&imap.SearchCriteria{
			UID:    []imap.UIDSet{since},
			Header: []imap.SearchCriteriaHeaderField{{Key: "Message-Id", Value: ids[0]}},
		}, nil).Wait()
		if err != nil {
			return err
		}
		// uidNext:* also names the last message if no UID reaches uidNext.
		var candidates imap.UIDSet
		for _, uid := range data.AllUIDs() {
			if uid >= uidNext {
				candidates.AddNum(uid)
			}
		}
		if len(candidates) == 0 {
			return nil
		}
		messages, err := p.client.Fetch(candidates, &imap.FetchOptions{UID: true, Envelope: true}).Collect()
		if err != nil {
			return err
		}
		var found []imap.UID
		for _, message := range messages {
			if message.Envelope == nil || message.UID < uidNext {
				continue
			}
			// HEADER SEARCH is a substring match: only the complete parsed
			// Message-ID can distinguish this draft from a similar ID.
			own := provider.MessageIDs(message.Envelope.MessageID)
			if len(own) == 1 && own[0] == ids[0] {
				found = append(found, message.UID)
			}
		}
		if len(found) == 1 {
			stored = IMAPUID(found[0])
		}
		return nil
	})
	if err != nil {
		// APPEND has already succeeded: a failed auxiliary read leaves its
		// UID unknown and must never authorize repeating the stored write.
		var refused *imap.Error
		if !errors.As(err, &refused) || (refused.Type != imap.StatusResponseTypeNo && refused.Type != imap.StatusResponseTypeBad) {
			p.client.Close()
		}
		return nil
	}
	return stored
}

// appendTo stores one message in the named mailbox.
func (p *IMAPProvider) appendTo(name string, message []byte, options *imap.AppendOptions) (*imap.AppendData, error) {
	appendCmd := p.client.Append(name, int64(len(message)), options)
	if _, err := appendCmd.Write(message); err != nil {
		appendCmd.Close()
		return nil, err
	}
	if err := appendCmd.Close(); err != nil {
		return nil, err
	}
	return appendCmd.Wait()
}

// DeleteMessages deletes multiple messages
func (p *IMAPProvider) DeleteMessages(mailbox string, ids []provider.MessageID) error {
	if len(ids) == 0 {
		return nil
	}
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return err
	}

	var uidSet imap.UIDSet
	for _, id := range ids {
		uid := id.(IMAPUID)
		uidSet.AddNum(imap.UID(uid))
	}

	err := p.client.Store(uidSet, &imap.StoreFlags{
		Op:     imap.StoreFlagsAdd,
		Silent: true,
		Flags:  []imap.Flag{imap.FlagDeleted},
	}, nil).Close()
	if err != nil {
		return err
	}

	// A plain EXPUNGE removes every message in the mailbox flagged \Deleted,
	// including those another client marked for deletion and has not
	// expunged, which its user can still undelete there. UID EXPUNGE (RFC
	// 4315, part of IMAP4rev2) removes only the messages named. A server
	// without it has only the plain EXPUNGE.
	//
	// Either way the server's EXPUNGE responses bring the client's view of
	// the mailbox up to date, so no NOOP is needed after it.
	if p.client.Caps().Has(imap.CapUIDPlus) {
		return p.client.UIDExpunge(uidSet).Close()
	}
	return p.client.Expunge().Close()
}

// MoveMessages moves multiple messages between mailboxes
func (p *IMAPProvider) MoveMessages(sourceMailbox, destMailbox string, ids []provider.MessageID) (map[provider.MessageID]provider.MessageID, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	if err := p.ensureMailboxSelected(sourceMailbox); err != nil {
		return nil, err
	}

	var uidSet imap.UIDSet
	for _, id := range ids {
		uid := id.(IMAPUID)
		uidSet.AddNum(imap.UID(uid))
	}

	if p.client.Caps().Has(imap.CapMove) {
		any, err := p.batchHasMessages(uidSet)
		if err != nil {
			return nil, err
		}
		if !any {
			return map[provider.MessageID]provider.MessageID{}, nil
		}
		moveCmd := p.client.Move(uidSet, destMailbox)
		moveData, err := moveCmd.Wait()
		if err != nil {
			return nil, err
		}

		var uidMapping map[provider.MessageID]provider.MessageID
		if moveData != nil {
			uidMapping = copiedUIDs(moveData.UIDMapping, len(ids))
		}

		// MOVE is atomic (RFC 6851), and a COPYUID answer names the messages
		// that moved, so they are not searched for in the source again.
		if len(uidMapping) > 0 {
			return uidMapping, nil
		}

		// Robust fallback: Some IMAP servers (or specific mailboxes) might copy but not expunge immediately on MOVE.
		// We explicitly verify if the source messages are still present and delete them if necessary.
		searchCmd := p.client.UIDSearch(&imap.SearchCriteria{UID: []imap.UIDSet{uidSet}}, nil)
		searchData, err := searchCmd.Wait()
		if err == nil && searchData != nil && len(searchData.AllUIDs()) > 0 {
			var remainingIDs []provider.MessageID
			for _, uid := range searchData.AllUIDs() {
				remainingIDs = append(remainingIDs, IMAPUID(uid))
			}
			_ = p.DeleteMessages(sourceMailbox, remainingIDs)
		}

		return nil, nil
	}

	// Fallback: copy then delete
	uidMapping, err := p.CopyMessages(sourceMailbox, destMailbox, ids)
	if err != nil {
		return nil, err
	}
	if uidMapping != nil && len(uidMapping) == 0 {
		// A known-empty copy must not delete: without UIDPLUS even an
		// absent UID would expunge unrelated mail already marked Deleted.
		return uidMapping, nil
	}

	err = p.DeleteMessages(sourceMailbox, ids)
	return uidMapping, err
}

// CopyMessages copies messages to another mailbox
func (p *IMAPProvider) CopyMessages(sourceMailbox, destMailbox string, ids []provider.MessageID) (map[provider.MessageID]provider.MessageID, error) {
	if len(ids) == 0 {
		return map[provider.MessageID]provider.MessageID{}, nil
	}
	if err := p.ensureMailboxSelected(sourceMailbox); err != nil {
		return nil, err
	}

	var uidSet imap.UIDSet
	for _, id := range ids {
		uid := id.(IMAPUID)
		uidSet.AddNum(imap.UID(uid))
	}

	any, err := p.batchHasMessages(uidSet)
	if err != nil {
		return nil, err
	}
	if !any {
		return map[provider.MessageID]provider.MessageID{}, nil
	}
	copyCmd := p.client.Copy(uidSet, destMailbox)
	copyData, err := copyCmd.Wait()
	if err != nil {
		return nil, err
	}

	var uidMapping map[provider.MessageID]provider.MessageID
	if copyData != nil {
		uidMapping = copiedUIDs(copyData.UIDMapping, len(ids))
	}
	if len(uidMapping) == 0 {
		return nil, nil
	}

	return uidMapping, nil
}

// copiedUIDs pairs each source UID with its copy's, in COPYUID's copying
// order. The client leaves a mapping it cannot read empty. A mapping pairs
// only the messages asked for, so a longer one is not read.
func copiedUIDs(m imap.UIDMapping, asked int) map[provider.MessageID]provider.MessageID {
	uidMapping := make(map[provider.MessageID]provider.MessageID)
	if m.Cardinality() > uint64(asked) {
		return uidMapping
	}
	for src, dst := range m.All() {
		uidMapping[IMAPUID(src)] = IMAPUID(dst)
	}
	return uidMapping
}

// An absent COPYUID is ambiguous even with UIDPLUS: RFC4315 permits its
// omission for UIDNOTSTICKY and write-only destinations. Establish a wholly
// stale batch from the selected source before filing it instead. A later
// successful command without a mapping retains the existing unknown-count
// behavior; its absent mapping never proves that nothing was copied. A
// UID-only FETCH also avoids charging the server's SEARCH allowance.
func (p *IMAPProvider) batchHasMessages(uids imap.UIDSet) (bool, error) {
	data, err := p.client.Fetch(uids, &imap.FetchOptions{UID: true}).Collect()
	if err != nil {
		return false, err
	}
	return len(data) > 0, nil
}

// authResultsSection fetches the Authentication-Results fields.
func authResultsSection() *imap.FetchItemBodySection {
	return &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"Authentication-Results"},
		Peek:         true,
	}
}

// AuthVerdicts returns the verdicts of the messages among ids in mailbox:
// from the session cache where it has them, and from one fetch of the rest's
// Authentication-Results fields. A server usually reads a header field from
// each stored message, so each message is read once per session. Listings
// carry no verdicts for the same reason: for older mail a server answered
// that header a third of a second per message.
//
// The scope is the mailbox's UIDVALIDITY: the same UID under another scope
// is another message.
func (p *IMAPProvider) AuthVerdicts(mailbox string, ids []provider.MessageID) (map[string]provider.AuthVerdict, string, error) {
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, "", err
	}
	scope := strconv.FormatUint(uint64(p.selectedUIDValidity), 10)

	verdicts := make(map[string]provider.AuthVerdict, len(ids))
	var missing imap.UIDSet
	for _, id := range ids {
		uid, ok := id.(IMAPUID)
		if !ok {
			continue
		}
		if v, ok := p.verdicts.Get(mailbox, scope, uid.String()); ok {
			verdicts[uid.String()] = v
		} else {
			missing.AddNum(imap.UID(uid))
		}
	}
	if len(missing) == 0 {
		return verdicts, scope, nil
	}

	fetched, err := p.client.Fetch(missing, &imap.FetchOptions{
		UID:         true,
		BodySection: []*imap.FetchItemBodySection{authResultsSection()},
	}).Collect()
	if err != nil {
		return verdicts, scope, err
	}
	for _, f := range fetched {
		var v provider.AuthVerdict
		if b := f.FindBodySection(authResultsSection()); b != nil {
			v.BimiPotential, v.BimiFailed = authVerdict(b, p.authservIDs)
		}
		id := IMAPUID(f.UID).String()
		p.verdicts.Put(mailbox, scope, id, v)
		verdicts[id] = v
	}
	return verdicts, scope, nil
}

// ShareVerdicts has the provider keep the verdicts it reads in c, the
// session's cache, rather than in one of its own: see provider.VerdictCache.
func (p *IMAPProvider) ShareVerdicts(c *provider.VerdictCache) {
	p.verdicts = c
}

// rememberVerdict records the verdict of a message whose
// Authentication-Results another fetch read (a message opened, the members of
// a conversation, a page of a search across every mailbox), so that the
// list's request for it is answered without reading them again. Only while
// mailbox is the one selected: the UIDVALIDITY known is that mailbox's.
func (p *IMAPProvider) rememberVerdict(mailbox string, uid imap.UID, v provider.AuthVerdict) {
	if uid == 0 || p.client == nil {
		return
	}
	if !p.isSelected(mailbox) {
		return
	}
	p.verdicts.Put(mailbox, strconv.FormatUint(uint64(p.selectedUIDValidity), 10), IMAPUID(uid).String(), v)
}

// WithAuthservIDs sets the authserv-ids of the receiving mail servers whose
// Authentication-Results fields are trusted as the verdict (see authVerdict).
// They are matched in any case; blank ones are dropped.
func (p *IMAPProvider) WithAuthservIDs(ids []string) *IMAPProvider {
	p.authservIDs = nil
	for _, id := range ids {
		if id = strings.ToLower(strings.TrimSpace(id)); id != "" {
			p.authservIDs = append(p.authservIDs, id)
		}
	}
	return p
}

// authVerdict reads the receiving server's verdict from a block of
// Authentication-Results fields. A receiver prepends its own field, so any
// field below it arrived with the message and says whatever the sender wrote.
// Matching "dmarc=pass" anywhere in the block let a forged field below the
// real one, a comment, or a header.from value that merely contains the words
// mark a spoof as passing, and that verdict decides whether a brand logo is
// drawn.
//
// With trusted authserv-ids, the verdict is the topmost field one of them
// wrote, and a message none of them stamped has none. Without them it is the
// topmost field, which is the sender's own when the receiving server adds no
// field at all.
//
// potential is a dmarc (or bimi) pass; failed is a failing dmarc, dkim or spf
// result, and a pass wins over it.
func authVerdict(raw []byte, trusted []string) (potential, failed bool) {
	value, ok := receiverField(raw, trusted)
	if !ok {
		return false, false
	}
	resinfos := strings.Split(value, ";")
	for _, resinfo := range resinfos[1:] {
		fields := strings.Fields(strings.ToLower(resinfo))
		if len(fields) == 0 {
			continue
		}
		method, result, ok := strings.Cut(fields[0], "=")
		if !ok {
			continue
		}
		switch {
		case (method == "dmarc" || method == "bimi") && result == "pass":
			potential = true
		case method == "dmarc" && result == "fail",
			(method == "dkim" || method == "spf") && (result == "fail" || result == "hardfail"):
			failed = true
		}
	}
	if potential {
		failed = false
	}
	return potential, failed
}

// receiverField returns the value of the topmost Authentication-Results field
// whose authserv-id is trusted, or of the topmost field when none are.
func receiverField(raw []byte, trusted []string) (string, bool) {
	for _, value := range headerValues(raw) {
		if len(trusted) == 0 {
			return value, true
		}
		id, _, _ := strings.Cut(value, ";")
		fields := strings.Fields(strings.ToLower(id))
		if len(fields) == 0 {
			continue
		}
		for _, t := range trusted {
			if fields[0] == t {
				return value, true
			}
		}
	}
	return "", false
}

// headerValues returns the unfolded values of the fields in a header block,
// such as a HEADER.FIELDS fetch returns, in order.
func headerValues(raw []byte) []string {
	var values []string
	for _, line := range strings.Split(strings.ReplaceAll(string(raw), "\r\n", "\n"), "\n") {
		switch {
		case line == "":
			return values
		case line[0] == ' ' || line[0] == '\t':
			if len(values) > 0 {
				values[len(values)-1] += " " + line
			}
		default:
			if _, value, ok := strings.Cut(line, ":"); ok {
				values = append(values, value)
			}
		}
	}
	return values
}

// Helper function to convert IMAP message to alps.Message
func (p *IMAPProvider) convertIMAPMessage(msg *imapclient.FetchMessageBuffer, mailbox string) provider.Message {
	size := uint32(0)
	if msg.RFC822Size != 0 {
		size = uint32(msg.RFC822Size)
	}

	converted := provider.Message{
		ID:      IMAPUID(msg.UID),
		SeqNum:  msg.SeqNum,
		Mailbox: mailbox,
		Size:    size,
	}

	if msg.Flags != nil {
		converted.Flags = make([]provider.Flag, len(msg.Flags))
		for i, flag := range msg.Flags {
			converted.Flags[i] = provider.Flag(flag)
		}
	}

	if msg.Envelope != nil {
		converted.Envelope = convertIMAPEnvelope(msg.Envelope)
	}

	if msg.BodyStructure != nil {
		converted.BodyStructure = &IMAPBodyStructure{msg.BodyStructure}
	}

	if b := msg.FindBodySection(authResultsSection()); b != nil {
		if p.debug {
			slog.Debug("BIMI: Authentication-Results", "uid", msg.UID, "results", string(b))
		}
		converted.BimiPotential, converted.BimiFailed = authVerdict(b, p.authservIDs)
		p.rememberVerdict(mailbox, msg.UID, provider.AuthVerdict{
			BimiPotential: converted.BimiPotential,
			BimiFailed:    converted.BimiFailed,
		})
	}

	refSection := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"References"},
		Peek:         true,
	}
	refBytes := msg.FindBodySection(refSection)
	if refBytes != nil {
		h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(refBytes)))
		if err == nil {
			converted.References = provider.ParseReferences(h.Get("References"))
		}
	}

	return converted
}

func convertIMAPEnvelope(env *imap.Envelope) *provider.Envelope {
	if env == nil {
		return nil
	}

	// InReplyTo is []string in go-imap v2, join them
	inReplyTo := ""
	if len(env.InReplyTo) > 0 {
		inReplyTo = env.InReplyTo[0]
	}

	return &provider.Envelope{
		Date:      env.Date,
		Subject:   env.Subject,
		From:      convertIMAPAddresses(env.From),
		Sender:    convertIMAPAddresses(env.Sender),
		ReplyTo:   convertIMAPAddresses(env.ReplyTo),
		To:        convertIMAPAddresses(env.To),
		Cc:        convertIMAPAddresses(env.Cc),
		Bcc:       convertIMAPAddresses(env.Bcc),
		InReplyTo: inReplyTo,
		MessageID: env.MessageID,
	}
}

func convertIMAPAddresses(addrs []imap.Address) []provider.Address {
	result := make([]provider.Address, len(addrs))
	for i, addr := range addrs {
		result[i] = provider.Address{
			Name:    addr.Name,
			Mailbox: addr.Mailbox,
			Host:    addr.Host,
		}
	}
	return result
}

// IMAPUID implements MessageID for IMAP
type IMAPUID imap.UID

func (uid IMAPUID) String() string {
	return strconv.FormatUint(uint64(uid), 10)
}

func (uid IMAPUID) Provider() string {
	return "imap"
}

func (p *IMAPProvider) ParseMessageID(id string) (provider.MessageID, error) {
	uid, err := strconv.ParseUint(id, 10, 32)
	if err != nil {
		return nil, fmt.Errorf("invalid IMAP UID format: %v", err)
	}
	return IMAPUID(uid), nil
}

// IMAPBodyStructure wraps imap.BodyStructure to implement BodyStructure
type IMAPBodyStructure struct {
	imap.BodyStructure
}

func (bs *IMAPBodyStructure) MediaType() string {
	return bs.BodyStructure.MediaType()
}

func (bs *IMAPBodyStructure) Walk(f func(path []int, part provider.BodyStructure) bool) {
	bs.BodyStructure.Walk(func(path []int, part imap.BodyStructure) bool {
		return f(path, &IMAPBodyStructure{part})
	})
}

func (p *IMAPProvider) HasThreadCapability() bool {
	if p.client == nil {
		return false
	}
	return p.client.Caps().Has(imap.Cap("THREAD=REFS")) ||
		p.client.Caps().Has(imap.Cap("THREAD=REFERENCES")) ||
		p.client.Caps().Has(imap.Cap("THREAD=ORDEREDSUBJECT"))
}

func (p *IMAPProvider) GetMessageThread(mailbox string, targetUID provider.MessageID) ([]provider.Message, error) {
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, err
	}

	// ListMessages does not thread a mailbox this big, and neither does this.
	threading := p.HasThreadCapability() && !isMailboxMassive(p.client.Mailbox())

	if threading {
		// The conversations a listing threaded, while the mailbox still holds
		// the same messages.
		_, groups, err := p.mailboxThreads(mailbox, false)
		if err == nil {
			targetUIDNum, parseErr := strconv.ParseUint(targetUID.String(), 10, 32)
			if parseErr == nil {
				var targetUIDs []uint32
				for _, g := range groups {
					found := false
					for _, u := range g.UIDs {
						if u == uint32(targetUIDNum) {
							found = true
							break
						}
					}
					if found {
						targetUIDs = g.UIDs
						break
					}
				}

				if len(targetUIDs) > 0 {
					if resultMsgs, fetchErr := p.fetchThreadMembers(mailbox, targetUIDs); fetchErr == nil {
						return resultMsgs, nil
					}
				}
			}
		}
	}

	singleMsg, err := p.GetMessageMetadata(mailbox, targetUID)
	if err != nil {
		return nil, err
	}
	return []provider.Message{*singleMsg}, nil
}

// GetThreadMembers reads the messages a conversation is made of, for a caller
// that already knows which UIDs those are.
//
// Finding them is the expensive half. `UID THREAD` is answered for the WHOLE
// mailbox — its cost is the mailbox's size, not the conversation's — and a
// listing has already asked it: every row it draws carries its own thread's
// UIDs (see ListMessages). Without this, opening any message re-threaded the
// mailbox to rediscover a tree the client was already holding, and a message
// with no conversation at all paid it too.
func (p *IMAPProvider) GetThreadMembers(mailbox string, uids []provider.MessageID) ([]provider.Message, error) {
	nums := make([]uint32, 0, len(uids))
	for _, uid := range uids {
		n, err := strconv.ParseUint(uid.String(), 10, 32)
		if err != nil {
			return nil, fmt.Errorf("thread member %q is not a UID: %w", uid.String(), err)
		}
		nums = append(nums, uint32(n))
	}
	if len(nums) == 0 {
		return nil, fmt.Errorf("no thread members named")
	}
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, err
	}
	return p.fetchThreadMembers(mailbox, nums)
}

// fetchThreadMembers reads the named UIDs, oldest first. The mailbox must
// already be selected.
func (p *IMAPProvider) fetchThreadMembers(mailbox string, uids []uint32) ([]provider.Message, error) {
	var uidSet imap.UIDSet
	for _, u := range uids {
		uidSet.AddNum(imap.UID(u))
	}

	bodySection := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"Authentication-Results"},
		Peek:         true,
	}
	referencesBodySection := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"References"},
		Peek:         true,
	}
	fetchOptions := imap.FetchOptions{
		Envelope:      true,
		Flags:         true,
		InternalDate:  true,
		RFC822Size:    true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
		BodySection: []*imap.FetchItemBodySection{
			bodySection, referencesBodySection,
		},
	}

	imapMsgs, err := p.client.Fetch(uidSet, &fetchOptions).Collect()
	if err != nil {
		return nil, err
	}

	msgMap := make(map[uint32]*imapclient.FetchMessageBuffer)
	for _, msg := range imapMsgs {
		msgMap[uint32(msg.UID)] = msg
	}

	ordered := append([]uint32(nil), uids...)
	sort.Slice(ordered, func(i, j int) bool { return ordered[i] < ordered[j] })

	var resultMsgs []provider.Message
	for _, uid := range ordered {
		fetchMsg, ok := msgMap[uid]
		if !ok {
			// Expunged since the listing named it, or never ours.
			continue
		}
		resultMsgs = append(resultMsgs, p.convertIMAPMessage(fetchMsg, mailbox))
	}
	if len(resultMsgs) == 0 {
		return nil, fmt.Errorf("none of the %d named messages are in %s", len(uids), mailbox)
	}
	return resultMsgs, nil
}

// CanSearchAllFolders reports whether the account can search all its
// folders. Every IMAP account can.
func (p *IMAPProvider) CanSearchAllFolders() bool {
	return p.client != nil
}

// hasMultiSearch reports whether the server searches many mailboxes in one
// ESEARCH command.
func (p *IMAPProvider) hasMultiSearch() bool {
	return p.client.Caps().Has(imap.CapMultiSearch)
}

// maxUIDsPerFetch caps the UIDs one FETCH names, so that the command line for
// scattered matches stays within what a server accepts.
const maxUIDsPerFetch = 1000

// searchCandidate is one match from a cross-mailbox search, carrying just
// enough to order the whole result set before any body is fetched.
type searchCandidate struct {
	mailbox string
	uid     uint32
	date    time.Time
}

// candidateBefore orders two matches from a cross-mailbox search.
//
// Date alone is not a total order: bulk mail arrives sharing a timestamp to
// the second, and every page of a search is produced by a fresh sort. Two
// requests that disagreed about how to order tied messages would cut the page
// boundary in different places, and a reader paging through would see one
// message twice and another not at all. Mailbox and UID settle the tie, and
// together they identify a message uniquely.
func candidateBefore(a, b searchCandidate, sortOrder string) bool {
	if !a.date.Equal(b.date) {
		if sortOrder == "asc" {
			return a.date.Before(b.date)
		}
		return a.date.After(b.date)
	}
	if a.mailbox != b.mailbox {
		return a.mailbox < b.mailbox
	}
	return a.uid < b.uid
}

// allFolderProgress is how far a search of every folder has come. A step
// changes it only once it has succeeded.
type allFolderProgress struct {
	criteria *imap.SearchCriteria
	// folders are the ones still to be searched.
	folders []folderToSearch
	// found is what each folder searched has, in order, and total how many
	// matches there are. With SORT, found holds only the matches that can be
	// on the page asked for or before it.
	found [][]searchCandidate
	total int
}

// folderToSearch is a folder a search of every folder has yet to read.
type folderToSearch struct {
	name string
	// matches are its matches, where MULTISEARCH has found them.
	matches []imap.UID
}

// SearchAllFoldersStep does the next step of a search of every subscribed
// folder: first it finds the folders, then it reads one of them at each step,
// and at the last the rows of the page.
func (p *IMAPProvider) SearchAllFoldersStep(search *provider.AllFolderSearch) error {
	if p.client == nil {
		return fmt.Errorf("IMAP client not initialized")
	}
	progress, begun := search.Progress.(*allFolderProgress)
	if !begun {
		progress, err := p.beginAllFolderSearch(search.Query)
		if err != nil {
			return err
		}
		search.Progress = progress
		return nil
	}

	keep := (search.Page + 1) * search.PageSize
	if len(progress.folders) > 0 {
		found, total, err := p.searchFolder(progress.folders[0], progress.criteria, search.SortOrder, keep)
		if err != nil {
			return err
		}
		progress.folders = progress.folders[1:]
		progress.found = append(progress.found, found)
		progress.total += total
		return nil
	}

	messages, err := p.readCandidates(pageOf(mergeCandidates(progress.found, search.SortOrder, keep), search.Page, search.PageSize))
	if err != nil {
		return err
	}
	search.Messages, search.Info, search.Done = messages, provider.PageInfo{Total: progress.total}, true
	return nil
}

// beginAllFolderSearch answers the folders a search of every folder is to
// read. With MULTISEARCH one ESEARCH finds the matches in all the subscribed
// folders, and those that have any are read for the dates; without it each
// subscribed folder is searched, but for one the list shows as empty.
func (p *IMAPProvider) beginAllFolderSearch(query string) (*allFolderProgress, error) {
	if err := ValidateSearch(query); err != nil {
		return nil, err
	}
	progress := &allFolderProgress{criteria: prepareIMAPSearch(query)}
	if p.hasMultiSearch() {
		results, err := p.client.MultiSearch(&imap.SearchSource{Subscribed: true}, progress.criteria, nil).Wait()
		if err != nil {
			return nil, searchFailed("ESEARCH", err)
		}
		for _, data := range results {
			if uids := data.AllUIDs(); len(uids) > 0 {
				progress.folders = append(progress.folders, folderToSearch{name: data.Mailbox, matches: uids})
			}
		}
		return progress, nil
	}

	mailboxes, err := p.ListMailboxes()
	if err != nil {
		return nil, err
	}
	if progress.criteria == nil {
		progress.criteria = &imap.SearchCriteria{}
	}
	for i := range mailboxes {
		mbox := &mailboxes[i]
		if mbox.Subscribed && selectable(mbox) && mbox.Total != 0 {
			progress.folders = append(progress.folders, folderToSearch{name: mbox.Name})
		}
	}
	return progress, nil
}

// searchFolder answers folder's matches in order, and how many there are. A
// folder the server will not select has none; a refused search or a lost
// connection is an error. With SORT, it answers only the matches that can be
// among the first keep.
func (p *IMAPProvider) searchFolder(folder folderToSearch, criteria *imap.SearchCriteria, sortOrder string, keep int) ([]searchCandidate, int, error) {
	if err := p.ensureMailboxSelected(folder.name); err != nil {
		if p.ConnectionLost() {
			return nil, 0, p.lostIf(err)
		}
		return nil, 0, nil
	}
	uids := folder.matches
	if uids == nil {
		if p.client.Caps().Has(imap.CapSort) {
			return p.sortedCandidates(folder.name, criteria, sortOrder, keep)
		}
		data, err := p.client.UIDSearch(criteria, nil).Wait()
		if err != nil {
			return nil, 0, searchFailed("SEARCH", err)
		}
		if uids = data.AllUIDs(); len(uids) == 0 {
			return nil, 0, nil
		}
	}
	found, err := p.collectCandidates(folder.name, uids)
	if err != nil {
		return nil, 0, err
	}
	sort.Slice(found, func(i, j int) bool {
		return candidateBefore(found[i], found[j], sortOrder)
	})
	return found, len(found), nil
}

// sortedCandidates answers the selected mailbox's matches in the order the
// server sorts them by date, and how many there are. It reads the dates of the
// first keep only, plus those past them that share the last one's date, and
// two more for settleDates.
func (p *IMAPProvider) sortedCandidates(mailbox string, criteria *imap.SearchCriteria, sortOrder string, keep int) ([]searchCandidate, int, error) {
	data, err := p.client.UIDSort(&imapclient.SortOptions{
		SearchCriteria: criteria,
		SortCriteria: []imap.SortCriterion{
			{Key: imap.SortKeyDate, Reverse: sortOrder != "asc"},
		},
	}).Wait()
	if err != nil {
		return nil, 0, searchFailed("SORT", err)
	}
	uids := data.UIDs
	if len(uids) == 0 {
		return nil, 0, nil
	}

	end := len(uids)
	if keep > 0 && keep+2 < end {
		end = keep + 2
	}
	dates := make(map[uint32]searchCandidate, end)
	read := func(uids []imap.UID) error {
		found, err := p.collectCandidates(mailbox, uids)
		for _, c := range found {
			dates[c.uid] = c
		}
		return err
	}
	if err := read(uids[:end]); err != nil {
		return nil, 0, err
	}
	inOrder := func() []searchCandidate {
		found := make([]searchCandidate, 0, len(dates))
		for _, uid := range uids {
			if c, ok := dates[uint32(uid)]; ok { // else expunged since the sort
				found = append(found, c)
			}
		}
		return found
	}
	found := inOrder()
	for end < len(uids) && len(found) > keep && found[len(found)-1].date.Equal(found[keep-1].date) {
		next := min(end+keep, len(uids))
		if err := read(uids[end:next]); err != nil {
			return nil, 0, err
		}
		end = next
		found = inOrder()
	}

	// Tied matches go in UID order, as candidateBefore puts them.
	for i := 0; i < len(found); {
		j := i + 1
		for j < len(found) && found[j].date.Equal(found[i].date) {
			j++
		}
		slices.SortFunc(found[i:j], func(a, b searchCandidate) int { return cmp.Compare(a.uid, b.uid) })
		i = j
	}
	settleDates(found, sortOrder)
	return found, len(uids), nil
}

// settleDates gives a match whose date is out of step with the two before it,
// or the two after it, in the server's order the date of its neighbour on that
// side, so that it is shown where the server sorts it: a match the server
// dates otherwise than alps, such as one whose Date header only the server can
// read.
func settleDates(found []searchCandidate, sortOrder string) {
	own := make([]time.Time, len(found))
	for i, c := range found {
		own[i] = c.date
	}
	// apart reports whether matches a and b, a first, are out of step.
	apart := func(a, b int) bool { return later(own[a], own[b], sortOrder) }
	for i := range found {
		switch {
		case i >= 2 && apart(i-1, i) && apart(i-2, i):
			found[i].date = own[i-1]
		case i+2 < len(own) && apart(i, i+1) && apart(i, i+2):
			found[i].date = own[i+1]
		}
	}
}

// later reports whether date comes after other in sortOrder.
func later(date, other time.Time, sortOrder string) bool {
	if sortOrder == "asc" {
		return date.After(other)
	}
	return date.Before(other)
}

// mergeCandidates merges the folders' matches, each folder's in order, into
// the first limit of the whole search, or all of them where they are fewer.
func mergeCandidates(folders [][]searchCandidate, sortOrder string, limit int) []searchCandidate {
	found := 0
	for _, matches := range folders {
		found += len(matches)
	}
	limit = min(limit, found)
	merged := make([]searchCandidate, 0, limit)
	next := make([]int, len(folders))
	for len(merged) < limit {
		best := -1
		for f, found := range folders {
			if next[f] < len(found) && (best < 0 || candidateBefore(found[next[f]], folders[best][next[best]], sortOrder)) {
				best = f
			}
		}
		if best < 0 {
			break
		}
		merged = append(merged, folders[best][next[best]])
		next[best]++
	}
	return merged
}

// collectCandidates reads the date of each message uids names in mailbox,
// selecting it unless it is selected already, so that the matches of every
// folder can be ordered together before any body is fetched. The date is the
// one the message gives, or the time it arrived where it gives none.
func (p *IMAPProvider) collectCandidates(mailbox string, uids []imap.UID) ([]searchCandidate, error) {
	if err := p.ensureMailboxSelected(mailbox); err != nil {
		return nil, err
	}
	candidates := make([]searchCandidate, 0, len(uids))
	for part := range slices.Chunk(uids, maxUIDsPerFetch) {
		var uidSet imap.UIDSet
		for _, uid := range part {
			uidSet.AddNum(uid)
		}
		imapMsgs, err := p.client.Fetch(uidSet, &imap.FetchOptions{
			Envelope:     true,
			InternalDate: true,
			UID:          true,
		}).Collect()
		if err != nil {
			return nil, fmt.Errorf("failed to fetch envelopes for %s: %v", mailbox, err)
		}
		for _, msg := range imapMsgs {
			var date time.Time
			if msg.Envelope != nil {
				date = msg.Envelope.Date
			}
			if date.IsZero() {
				date = msg.InternalDate
			}
			candidates = append(candidates, searchCandidate{
				mailbox: mailbox,
				uid:     uint32(msg.UID),
				date:    date,
			})
		}
	}
	return candidates, nil
}

// searchAllFolders does a search of every folder, all its steps at once.
func (p *IMAPProvider) searchAllFolders(query string, sortOrder string, page, pageSize int) ([]provider.Message, provider.PageInfo, error) {
	search := &provider.AllFolderSearch{Query: query, SortOrder: sortOrder, Page: page, PageSize: pageSize}
	for !search.Done {
		if err := p.SearchAllFoldersStep(search); err != nil {
			return nil, provider.PageInfo{}, err
		}
	}
	return search.Messages, search.Info, nil
}

// pageOf answers the matches of a page, which has none past the last.
func pageOf(candidates []searchCandidate, page, pageSize int) []searchCandidate {
	from := min(page*pageSize, len(candidates))
	return candidates[from:min(from+pageSize, len(candidates))]
}

// readCandidates reads the rows of the matches of one page, in their order.
// One that is gone by now, or whose folder the server will not select any
// more, is left out.
func (p *IMAPProvider) readCandidates(paginated []searchCandidate) ([]provider.Message, error) {
	type pageItem struct {
		candidate searchCandidate
		origIndex int
	}
	byMailbox := make(map[string][]pageItem)
	for idx, c := range paginated {
		byMailbox[c.mailbox] = append(byMailbox[c.mailbox], pageItem{candidate: c, origIndex: idx})
	}

	bodySection := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"Authentication-Results"},
		Peek:         true,
	}
	referencesBodySection := &imap.FetchItemBodySection{
		Specifier:    imap.PartSpecifierHeader,
		HeaderFields: []string{"References"},
		Peek:         true,
	}
	fullFetchOptions := imap.FetchOptions{
		Flags:         true,
		Envelope:      true,
		UID:           true,
		RFC822Size:    true,
		BodyStructure: &imap.FetchItemBodyStructure{Extended: true},
		Preview:       p.listingPreview(),
		BodySection: []*imap.FetchItemBodySection{
			bodySection, referencesBodySection,
		},
	}

	pageMsgs := make([]provider.Message, len(paginated))
	for mboxName, items := range byMailbox {
		if err := p.ensureMailboxSelected(mboxName); err != nil {
			if p.ConnectionLost() {
				return nil, p.lostIf(err)
			}
			continue
		}

		var uidSet imap.UIDSet
		for _, item := range items {
			uidSet.AddNum(imap.UID(item.candidate.uid))
		}

		imapMsgs, err := p.client.Fetch(uidSet, &fullFetchOptions).Collect()
		if err != nil {
			return nil, p.lostIf(fmt.Errorf("failed to fetch messages for %s: %w", mboxName, err))
		}

		msgMap := make(map[uint32]*imapclient.FetchMessageBuffer, len(imapMsgs))
		for _, msg := range imapMsgs {
			msgMap[uint32(msg.UID)] = msg
		}

		for _, item := range items {
			if fetchMsg, ok := msgMap[item.candidate.uid]; ok {
				pageMsgs[item.origIndex] = p.convertListedMessage(fetchMsg, mboxName, fullFetchOptions.Preview != nil)
			}
		}
	}

	var finalMsgs []provider.Message
	for _, m := range pageMsgs {
		if m.ID != nil {
			finalMsgs = append(finalMsgs, m)
		}
	}

	return finalMsgs, nil
}

// fallBackToFlat decides what to do when a threaded page could not be built,
// and reports whether the caller should list the folder flat instead.
//
// THREAD is answered over the whole mailbox, so its cost is the mailbox's
// size, which makes it the first command a loaded server throttles — ours
// answers `NO [LIMIT] ... slow down`. Losing the grouping is not a reason to
// lose the folder, so a refusal falls back. Anything else is the connection
// or the client failing, and the caller sees that error rather than a second
// one from a fallback that would fail the same way.
func (p *IMAPProvider) fallBackToFlat(mailbox string, err error) bool {
	if !refusedByServer(err) {
		return false
	}
	if p.noteThreadFallback(mailbox) {
		log.Printf("alps/provider: IMAP server refused THREAD for %q, listing it without grouping: %v", mailbox, err)
	}
	if p.debug {
		slog.Debug("threaded list: THREAD refused, listing flat instead", "error", err)
	}
	return true
}

// MessageSizeLimit reads global or existing Drafts/Sent APPENDLIMIT values.
// The boolean distinguishes unknown limits from zero, which forbids APPEND.
func (p *IMAPProvider) MessageSizeLimit() (int64, bool) {
	if p.client == nil {
		return 0, false
	}
	caps := p.client.Caps()
	for capability := range caps {
		if digits, ok := strings.CutPrefix(strings.ToUpper(string(capability)), "APPENDLIMIT="); ok {
			if size, err := strconv.ParseUint(digits, 10, 32); err == nil {
				return int64(size), true
			}
		}
	}
	if !caps.Has(imap.CapAppendLimit) {
		return 0, false
	}
	var limit int64
	known := false
	for _, kind := range []provider.MailboxType{provider.MailboxTypeDrafts, provider.MailboxTypeSent} {
		box, err := p.FindMailboxByType(kind)
		if err != nil || box == nil {
			continue
		}
		status, err := p.client.Status(box.Name, &imap.StatusOptions{AppendLimit: true}).Wait()
		if err == nil && status != nil && status.AppendLimit != nil {
			size := int64(*status.AppendLimit)
			if !known || size < limit {
				limit, known = size, true
			}
		}
	}
	return limit, known
}
