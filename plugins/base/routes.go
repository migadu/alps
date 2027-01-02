package alpsbase

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"mime"
	"mime/multipart"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata" // Calendar settings accept named zones on standalone installations.
	"unicode/utf8"

	"github.com/emersion/go-message"
	"github.com/emersion/go-message/mail"
	"github.com/emersion/go-message/textproto"
	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/safego"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
	"github.com/migadu/go-smtp"
)

func registerRoutes(p *alps.GoPlugin) {
	// Mailboxes
	p.GET("/mailboxes", handleListMailboxes)
	p.GET("/mailboxes/{mbox}", handleGetMailbox)
	p.GET("/mailboxes/{mbox}/status", handleMailboxStatus)
	p.POST("/mailboxes", handleNewMailbox)
	p.POST("/mailboxes/{mbox}/delete-if-empty", handleDeleteMailboxIfEmpty)
	p.DELETE("/mailboxes/{mbox}", handleDeleteMailbox)
	p.PUT("/mailboxes/{mbox}/rename", handleRenameMailbox)
	p.PUT("/mailboxes/{mbox}/subscribe", handleSubscribeMailbox)
	p.PUT("/mailboxes/{mbox}/unsubscribe", handleUnsubscribeMailbox)
	p.GET("/mailboxes/{mbox}/sharing", handleGetSharing)
	p.PUT("/mailboxes/{mbox}/sharing/{identifier}", handleShareMailbox)
	p.DELETE("/mailboxes/{mbox}/sharing/{identifier}", handleUnshareMailbox)
	p.GET("/quota", handleQuota)

	// Messages
	p.GET("/mailboxes/{mbox}/messages/{uid}", func(ctx *alps.Context) error {
		return handleGetPart(ctx, false)
	})
	p.GET("/mailboxes/{mbox}/messages/{uid}/raw", func(ctx *alps.Context) error {
		return handleGetPart(ctx, true)
	})
	p.GET("/mailboxes/{mbox}/messages/{uid}/thread", handleGetThread)
	p.GET("/mailboxes/{mbox}/verdicts", handleAuthVerdicts)
	p.GET("/mailboxes/{mbox}/previews", handlePreviews)
	p.DELETE("/mailboxes/{mbox}/messages", handleDelete)
	p.POST("/mailboxes/{mbox}/empty", handleEmptyMailbox)
	p.PUT("/mailboxes/{mbox}/messages/move", handleMove)
	p.PUT("/mailboxes/{mbox}/messages/copy", handleCopy)
	p.PUT("/mailboxes/{mbox}/messages/flag", handleSetFlags)
	p.POST("/messages", handleComposeNew)

	// BIMI
	p.GET("/bimi/avatar", handleBIMIAvatar)

	// Attachments
	p.POST("/attachments", handleComposeAttachment)
	p.DELETE("/attachments/{uuid}", handleCancelAttachment)

	// News of new mail, pushed: see handleEvents
	p.GET("/events", handleEvents)

	// Session
	p.POST("/session", handleLogin)
	p.GET("/session", handleGetSession)
	p.DELETE("/session", handleLogout)

	// Proxy
	p.GET("/proxy", handleProxy)

	// Settings & Accounts
	p.GET("/settings", handleSettings)
	p.PUT("/settings", handleSettings)
	registerDAVSettingsRoutes(p)
	registerTrustedSendersRoutes(p)

	// WebAuthn
	p.GET("/settings/2fa", handleSetupPage)
	p.POST("/settings/2fa/begin", handleSetupBegin)
	p.POST("/settings/2fa/finish", handleSetupFinish)
	p.POST("/settings/2fa/credential/{id}/delete", handleDeleteCredential)
	p.POST("/settings/2fa/trust-linked-accounts", handleLinkedAccountsTrust)
	p.POST("/settings/2fa/recovery-codes", handleRecoveryCodes)
	p.POST("/webauthn/verify/begin", handleVerifyBegin)
	p.POST("/webauthn/verify/finish", handleVerifyFinish)
	p.POST("/webauthn/verify/recovery", handleVerifyRecovery)
	p.POST("/settings/2fa/totp/begin", handleTOTPBegin)
	p.POST("/settings/2fa/totp/finish", handleTOTPFinish)
	p.POST("/settings/2fa/totp/delete", handleTOTPDelete)
	p.POST("/webauthn/verify/totp", handleVerifyTOTP)

	p.GET("/accounts", handleSettingsAccounts)
	p.POST("/accounts", handleAddAccount)
	p.DELETE("/accounts/{id}", handleRemoveAccount)
	p.POST("/accounts/switch", handleSwitchAccount)

}

type BaseMailboxData struct {
	Mailboxes []MailboxInfo
	Inbox     *MailboxStatus
	Mailbox   *MailboxStatus
}

// mailboxInfoToStatus converts a MailboxInfo with status data to MailboxStatus
func mailboxInfoToStatus(mbox MailboxInfo) *MailboxStatus {
	numMessages := uint32(mbox.Total)
	numUnseen := uint32(mbox.Unseen)
	status := &MailboxStatus{
		StatusData: &imap.StatusData{
			Mailbox:     mbox.Mailbox,
			NumMessages: &numMessages,
			NumUnseen:   &numUnseen,
		},
	}
	// What LIST-STATUS answered beside the counts, so that a status read with
	// the folder list compares with one a check for new mail reads.
	if mbox.Status != nil {
		status.UIDValidity = mbox.Status.UIDValidity
		status.UIDNext = mbox.Status.UIDNext
		status.HighestModSeq = mbox.Status.HighestModSeq
	}
	return status
}

// invalidateMailboxTree drops every cached entry for a mailbox AND anything
// beneath it, for operations that change which mailboxes exist.
//
// Create, delete and rename passed no names at all, so only the "mailboxes"
// list was cleared and every `status:`, `messages:` and `message:` entry for the
// affected folder survived. Keys are per NAME, so those stale entries are not
// merely wasted memory: delete `Work` and create a new `Work`, or rename one
// away and reuse the name, and `messages:Work:0` is served from the cache —
// the new, empty folder shows the old folder's mail.
//
// The whole message cache goes rather than a prefix, because a prefix over
// mailbox names is the `Archive`/`Arch` trap this review has now fixed three
// times, and getting it wrong HERE means serving one folder's mail under
// another's name. These three operations are rare and the cache refills on the
// next read, so precision buys nothing worth that risk.
func invalidateMailboxTree(ctx *alps.Context) {
	ctx.Session.Cache().Clear()
}

// invalidateMailboxCache brings the session's cache in line with a write that
// changed what the named mailboxes hold: their pages and conversations are
// dropped, and their counts are read again, for the folder list too. With no
// names, the write changed the folder list itself (a subscription), and the
// list is dropped.
//
// It used to drop the folder list and the named folders' counts, so the
// listing that follows every write read every folder's counts again. And it
// dropped every message the session held of each folder; the messages that
// leave a folder are dropped by the write itself now (forgetMessages), and the
// rest are kept. A message's body never changes under its UID. Its flags do,
// and every copy the session holds of it is patched for them
// (applyFlagsToCache).
func invalidateMailboxCache(ctx *alps.Context, mailboxNames ...string) {
	cache := ctx.Session.Cache()
	if len(mailboxNames) == 0 {
		cache.Delete("mailboxes")
		return
	}

	mailboxNames = slices.Compact(slices.Sorted(slices.Values(mailboxNames)))
	for _, name := range mailboxNames {
		dropMailboxListings(cache, name)
	}
	rereadMailboxCounts(ctx, mailboxNames)
}

// rereadMailboxCounts reads the counts of mailboxes a write changed, with a
// STATUS each, sent together, and puts them where the next listing reads
// them: the cached counts, and the folder list (patchListedCounts). A STATUS
// that fails drops the list, as every write's did before: the list is then
// read again, with every folder's counts.
func rereadMailboxCounts(ctx *alps.Context, names []string) {
	cache := ctx.Session.Cache()
	dropAll := func() {
		cache.Delete("mailboxes")
		for _, name := range names {
			cache.Delete("status:" + name)
		}
	}

	// A request whose client has gone does not reach for the connection
	// again: cancelled there, it would close it (see DoMailWithContext).
	if ctx.Request.Context().Err() != nil {
		dropAll()
		return
	}
	var statuses []*MailboxStatus
	err := ctx.Session.DoMailWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		// Sent together, so that the write waits for one round trip rather
		// than one per folder, as a listing's are (getBaseMailboxData).
		got, errs := getMailboxStatusesWithProvider(p, names)
		for _, err := range errs {
			if err != nil {
				return err
			}
		}
		statuses = got
		return nil
	})
	if err != nil {
		ctx.Server.Logger().Debugf("Re-reading the counts of %v after a write failed: %v", names, err)
		dropAll()
		return
	}

	for i, name := range names {
		cache.Set("status:"+name, statuses[i])
	}
	patchListedCounts(cache, names, statuses)
}

// patchListedCounts lays the counts read of the named folders over the folder
// list the session holds. A folder the list does not hold (a write can create
// one, as an APPEND to Sent may) drops the list, which is then read again,
// with every folder's counts.
func patchListedCounts(cache *alps.Cache, names []string, statuses []*MailboxStatus) {
	// Transform the current live list atomically. Separate Get/Replace calls
	// let concurrent checks of different folders erase one another's counts.
	// Update also keeps the original expiry and never recreates a dropped list.
	cache.Update("mailboxes", func(cached any) any {
		mailboxes, ok := cached.([]MailboxInfo)
		if !ok {
			return nil
		}
		// A copy, not the list in place: another request may be reading it.
		updated := slices.Clone(mailboxes)
		for i, name := range names {
			j := slices.IndexFunc(updated, func(mbox MailboxInfo) bool { return mbox.Name() == name })
			if j < 0 || statuses[i] == nil || statuses[i].NumMessages == nil || statuses[i].NumUnseen == nil {
				return nil
			}
			updated[j].Total = int(*statuses[i].NumMessages)
			updated[j].Unseen = int(*statuses[i].NumUnseen)
		}
		return updated
	})
}

// forgetMessages drops what the session holds of messages that have left
// mailbox: their bodies and parts, cached under the UIDs they had there. The
// mailbox's other messages are kept.
func forgetMessages(cache *alps.Cache, mailbox string, uids ...string) {
	if len(uids) == 0 {
		return
	}
	gone := make(map[string]bool, len(uids))
	for _, uid := range uids {
		gone[uid] = true
	}
	// Keys are message:<mailbox>:<uid>:[<part path>]..., and the prefix also
	// matches a mailbox whose name continues with a colon. Its keys read as a
	// UID no message of this mailbox has, and stay.
	prefix := "message:" + mailbox + ":"
	for _, key := range cache.GetKeysWithPrefix(prefix) {
		rest := key[len(prefix):]
		end := strings.Index(rest, ":[")
		if end < 0 || gone[rest[:end]] {
			cache.Delete(key)
		}
	}
}

func idStrings(ids []provider.MessageID) []string {
	strs := make([]string, len(ids))
	for i, id := range ids {
		strs[i] = id.String()
	}
	return strs
}

// dropMailboxListings forgets what this session was told a mailbox holds: its
// pages, and the conversations assembled from them.
//
// The two go together. A cached conversation is named by the same membership
// the pages carry (see listedThreadUIDs), so a page kept past a change it does
// not show is one thing, and a conversation kept past it would be that same
// staleness served to the reader under its own name. The conversations go by
// the messages they hold (dropConversationsHolding): those kept under the
// mailbox's keys, and those of other folders that hold its messages.
func dropMailboxListings(cache *alps.Cache, mailbox string) {
	deleteFolderEntries(cache, "messages", mailbox)
	dropConversationsHolding(cache, mailbox)
}

// deleteFolderEntries deletes the pages ("messages") or the messages read
// ("message") the session holds of mailbox. They are kept under keys that
// begin with kind:<mailbox>:, which also begins the keys of a folder whose
// name goes on from this one's with a colon, as Work:Sub's goes on from
// Work's. A page and a message record the folder they were read from, and one
// of another folder stays: deleted by the prefix, Work:Sub's were read again
// for every change to Work. An entry that names no folder goes, as it cannot
// be told apart.
func deleteFolderEntries(cache *alps.Cache, kind, mailbox string) {
	for _, key := range cache.GetKeysWithPrefix(kind + ":" + mailbox + ":") {
		if cached, ok := cache.Get(key); ok {
			folder := mailbox
			switch entry := cached.(type) {
			case CachedMessages:
				folder = entry.Mailbox
			case CachedMessagePart:
				folder = entry.Mailbox
			}
			if folder != "" && folder != mailbox {
				continue
			}
		}
		cache.Delete(key)
	}
}

// dropConversationsHolding drops the conversations the session holds, under
// any folder's keys, that hold a message of mailbox.
//
// A conversation is kept under the folder it was opened from, and one opened
// from the Inbox holds the user's own replies from Sent. Dropped with Sent's
// own alone, it went on showing a reply that had been deleted or moved, and
// one with the flags it had before the whole of Sent was marked read.
//
// By the folder each member names, not by the key, which names only the
// folder the conversation was opened from; and not by a prefix of the folder's
// name, as a folder whose name goes on from this one's with a colon is
// another. A conversation that holds none of this mailbox's messages stays.
func dropConversationsHolding(cache *alps.Cache, mailbox string) {
	for _, key := range cache.GetKeysWithPrefix("thread:") {
		cached, ok := cache.Get(key)
		if !ok {
			continue
		}
		msgs, ok := cached.([]IMAPMessage)
		if ok && slices.ContainsFunc(msgs, func(m IMAPMessage) bool { return m.Mailbox == mailbox }) {
			cache.Delete(key)
		}
	}
}

// dropRenumberedMailbox forgets everything this session holds about a
// mailbox's messages by UID, for a mailbox whose UIDVALIDITY moved: its pages
// and conversations, and every message read from it.
//
// A new UIDVALIDITY says that every UID may now name a different message. A
// message read under the old one is kept by its UID, and a re-listing keeps a
// cached message that has a body, so the list showed the new message and
// opening it showed the old one: handleGetPart answers message:<mbox>:<uid>:…
// from the cache.
func dropRenumberedMailbox(cache *alps.Cache, mailbox string) {
	dropMailboxListings(cache, mailbox)
	deleteFolderEntries(cache, "message", mailbox)
	cache.Delete("uidvalidity:" + mailbox)
}

// uidMoved reports whether a UIDVALIDITY or UIDNEXT moved from prev to now.
// Either is 0 where it is not known, and then it says nothing.
func uidMoved(prev, now uint32) bool {
	return prev != 0 && now != 0 && prev != now
}

// heldUIDValidities answers the UIDVALIDITY values the session's status,
// pages and raw-part validator were read at, where they are known.
//
// Any can be all that is left from before the folder was
// made again elsewhere. The folder list reads every folder's status again
// without looking at its pages, a check of another folder that finds a change
// drops every status and keeps the pages, and a folder only searched has a
// status and no page. A raw part can outlive both its status and its pages.
func heldUIDValidities(cache *alps.Cache, mailbox string) []uint32 {
	var held []uint32
	if cached, ok := cache.Get("uidvalidity:" + mailbox); ok && cached.(uint32) != 0 {
		held = append(held, cached.(uint32))
	}
	if cached, ok := cache.Get("status:" + mailbox); ok {
		if status := cached.(*MailboxStatus); status.StatusData != nil && status.UIDValidity != 0 {
			held = append(held, status.UIDValidity)
		}
	}
	for _, key := range cache.GetKeysWithPrefix("messages:" + mailbox + ":") {
		cached, ok := cache.Get(key)
		if !ok {
			continue
		}
		// Another folder's pages were read at its own UIDVALIDITY, and taken
		// for this one's they would make it look made again.
		if page, ok := cached.(CachedMessages); ok && page.Mailbox == mailbox && page.Counts.UIDValidity != 0 {
			held = append(held, page.Counts.UIDValidity)
		}
	}
	return held
}

// renumberedSince reports whether any of the held UIDVALIDITY values moved to
// now.
func renumberedSince(held []uint32, now uint32) bool {
	for _, prev := range held {
		if uidMoved(prev, now) {
			return true
		}
	}
	return false
}

// CachedMessages holds cached message list data
type CachedMessages struct {
	// Mailbox is the folder the page lists. A page is found by the prefix of
	// its key, "messages:<folder>:", and the pages of a folder whose name
	// begins with another's and a colon, as "Work:Sub" begins with "Work",
	// have keys with the other folder's prefix too.
	Mailbox  string
	Messages []provider.Message
	Total    int
	// Threaded records what Total counts, so a cache hit reports the same
	// kind of row the live listing would have. See provider.PageInfo.
	Threaded bool
	// Counts are the folder's message and unseen counts as they stood when
	// the page was read, and the page is served only while the folder still
	// has them.
	//
	// A check for new mail drops the pages when the counts it reads differ
	// from the ones the session holds (handleMailboxStatus). But the check is
	// not the only reader of those counts: the folder list that comes with
	// every message and part read fetches them whenever they are missing, and
	// reading a message no page holds is one way they go missing (see
	// applyFlagsToCache). Mail that arrived in between was counted there and
	// nowhere else, the check then saw no change, and the list went on
	// answering from a page that did not hold the new mail until the cache
	// expired. Held by the page itself, the counts tell it that it is out of
	// date, whoever read them.
	Counts mailboxCounts
}

// mailboxCounts is a folder's message and unseen counts, held by value: the
// cached status is a pointer, and its counts the provider's.
//
// UIDValidity and UIDNext go with them, 0 where the provider has none. A
// message that arrives as another goes leaves both counts as they were, and
// moves UIDNext; a folder deleted and made again elsewhere with as many
// messages moves UIDValidity.
//
// HighestModSeq goes with them where the mail server numbers its changes
// (provider.ChangeTracker), 0 otherwise. Any change to the folder's messages
// moves it, a flag set or cleared among them: a star, which leaves the counts
// as they were, as much as a read.
type mailboxCounts struct {
	Known         bool
	Messages      uint32
	Unseen        uint32
	UIDValidity   uint32
	UIDNext       uint32
	HighestModSeq uint64
}

// reflaggedOnly reports whether a folder at now holds the messages it held at
// was, and says which flags changed in between: the same UIDVALIDITY, as many
// messages and the same UIDNEXT, each known, and the changes numbered at both.
// No message came, as one would have moved UIDNEXT, and so none went, as that
// would have lowered the count; what changed is flags alone, and the change
// numbers say which (see reflaggedPage).
//
// It says nothing about whether anything changed: counts equal to each other
// hold the same messages too.
func reflaggedOnly(was, now mailboxCounts) bool {
	return was.Known && now.Known && was.Messages == now.Messages &&
		was.UIDValidity != 0 && was.UIDValidity == now.UIDValidity &&
		was.UIDNext != 0 && was.UIDNext == now.UIDNext &&
		was.HighestModSeq != 0 && now.HighestModSeq != 0
}

// countsOf reads the counts out of a status. A status without them (the
// search across every folder has none) gives counts that match only each
// other, so such a page is served as it always was.
func countsOf(status *MailboxStatus) mailboxCounts {
	if status == nil || status.StatusData == nil || status.NumMessages == nil || status.NumUnseen == nil {
		return mailboxCounts{}
	}
	return mailboxCounts{
		Known:         true,
		Messages:      *status.NumMessages,
		Unseen:        *status.NumUnseen,
		UIDValidity:   status.UIDValidity,
		UIDNext:       uint32(status.UIDNext),
		HighestModSeq: status.HighestModSeq,
	}
}

// shiftListedUnseen moves the unseen count every cached page of a mailbox was
// read at by step, for a message whose \Seen the pages have been brought in
// line with. The server's count moved by the same step, and the pages are
// still what it would list; left behind, they would be read again for a
// change they already show.
func shiftListedUnseen(cache *alps.Cache, mailbox string, step int) {
	for _, key := range cache.GetKeysWithPrefix("messages:" + mailbox + ":") {
		// Under the cache's lock, from the page it holds then: one read before
		// would put back the rows as they were before a change made meanwhile
		// (applyFlagsToCache).
		cache.Update(key, func(cached interface{}) interface{} {
			page, ok := cached.(CachedMessages)
			// Another folder's pages count its own messages, which this change
			// did not touch.
			if !ok || page.Mailbox != mailbox || !page.Counts.Known || (step < 0 && page.Counts.Unseen == 0) {
				return cached
			}
			page.Counts.Unseen = uint32(int64(page.Counts.Unseen) + int64(step))
			return page
		})
	}
}

// CachedMessagePart holds a cached individual message with optional body data
type CachedMessagePart struct {
	Message    *provider.Message
	HeaderData []byte // nil if only envelope/flags are cached
	BodyData   []byte // nil if only envelope/flags are cached
	Mailbox    string
	// UIDValidity is the folder's UIDVALIDITY as the session held it when the
	// message was read, 0 where it was not known. The message is kept by its
	// UID, which names another message once the UIDVALIDITY has moved, and it
	// can outlive everything else the session held of the folder from before
	// (see handleGetPart).
	UIDValidity uint32
	// ReaderFields says that Message carries the verdict and References the
	// reader shows, which only a read of the part for the reader fetches.
	ReaderFields bool
	// BinaryText marks reader text whose line endings BINARY may have
	// canonicalized. A download reads the stored representation instead.
	BinaryText bool
}

// updateCachedMessageFlags updates flags for specific messages in cached message lists.
// It reports whether the mailbox's cached count was dropped (see
// applyFlagsToCache), for the caller to read it again.
func updateCachedMessageFlags(ctx *alps.Context, mailbox string, uid provider.MessageID, addFlags []imap.Flag, removeFlags []imap.Flag) bool {
	return applyFlagsToCache(ctx.Session.Cache(), ctx.Server.Logger().Debugf, mailbox, uid, addFlags, removeFlags)
}

// patchCachedConversations brings the conversations this session has assembled
// in line with a flag change, so a star or a read does not have to throw them
// away (see handleGetThread).
//
// Dropping them would undo the caching exactly where it pays: a reader marks a
// conversation read AS it opens it, and the next thing it asks for is the next
// member of that same conversation. A conversation that does not hold the
// message is left alone — it is not affected by the change — but one whose
// members cannot be told apart from it is dropped rather than guessed at.
//
// Every folder's conversations are looked through, not only this one's: a
// conversation is kept under the folder it was opened from, and one opened
// from the Inbox holds the user's own replies from Sent. Patched under Sent's
// keys alone, a reply starred in Sent was shown unstarred in the Inbox's.
// Finding them all walks no more of the cache than finding this folder's
// did: the cache goes through every key it holds for any prefix.
func patchCachedConversations(cache *alps.Cache, debugf func(string, ...interface{}), mailbox, uidStr string, addFlags, removeFlags []imap.Flag) {
	for _, key := range cache.GetKeysWithPrefix("thread:") {
		patched := false
		cache.Update(key, func(cached interface{}) interface{} {
			msgs, ok := cached.([]IMAPMessage)
			if !ok {
				return nil
			}
			for i := range msgs {
				// By the id the reader names messages with, which is the provider's
				// own: a UID under IMAP, a file name under maildir. It names a
				// message only within its folder, and the conversations walked are
				// every folder's, each holding that folder's messages and the
				// user's own from Sent. Every member names its folder (namedIn).
				// The key is not asked: it names only the folder the conversation
				// was opened from, and Work's begins the keys of Work:Sub too.
				if msgs[i].AlpsUID != uidStr || msgs[i].Mailbox != mailbox {
					continue
				}
				// A reader may be encoding the old conversation now. Its slice,
				// message buffer and flag storage must all stay unchanged. Update
				// publishes the new snapshot atomically, so another flag change
				// cannot overwrite it and an invalidation cannot be undone.
				updated := slices.Clone(msgs)
				message := *msgs[i].FetchMessageBuffer
				flags := slices.Clone(message.Flags)
				for _, flag := range addFlags {
					if !slices.Contains(flags, flag) {
						flags = append(flags, flag)
					}
				}
				for _, flag := range removeFlags {
					for j := len(flags) - 1; j >= 0; j-- {
						if flags[j] == flag {
							flags = append(flags[:j], flags[j+1:]...)
							break
						}
					}
				}
				message.Flags = flags
				updated[i].FetchMessageBuffer = &message
				patched = true
				return updated
			}
			return msgs
		})
		if patched {
			debugf("Updated flags for message %s in conversation %s", uidStr, key)
		}
	}
}

// listedMessage finds the message named uid among a page's rows and, in a
// threaded page, among the earlier messages of each row's conversation, which
// the row (the conversation's latest message) carries as SubMessages. It
// returns a copy of the rows, and the message in it, to be changed there: the
// rows it was given are the cached page's, which a request may be reading.
func listedMessage(rows []provider.Message, uid string) ([]provider.Message, *provider.Message) {
	for i := range rows {
		if rows[i].ID.String() == uid {
			rows = slices.Clone(rows)
			return rows, &rows[i]
		}
		for j := range rows[i].SubMessages {
			if rows[i].SubMessages[j].ID.String() == uid {
				rows = slices.Clone(rows)
				rows[i].SubMessages = slices.Clone(rows[i].SubMessages)
				return rows, &rows[i].SubMessages[j]
			}
		}
	}
	return nil, nil
}

// applyFlagsToCache brings the session's cached copies of one message, and
// its mailbox's unseen count, in line with a flag change the server has made.
// It reports whether it dropped the count instead, as the copies could not say
// what the message was before the change.
func applyFlagsToCache(cache *alps.Cache, debugf func(string, ...interface{}), mailbox string, uid provider.MessageID, addFlags []imap.Flag, removeFlags []imap.Flag) bool {
	// Convert IMAP flags to alps flags
	alpsAddFlags := make([]provider.Flag, len(addFlags))
	for i, f := range addFlags {
		alpsAddFlags[i] = provider.Flag(f)
	}
	alpsRemoveFlags := make([]provider.Flag, len(removeFlags))
	for i, f := range removeFlags {
		alpsRemoveFlags[i] = provider.Flag(f)
	}

	// What the cached copies said about \Seen BEFORE this change. The unseen
	// count may only move when the message really goes from unseen to seen or
	// back: adding \Seen to a message that already has it changes nothing on
	// the server, and a count that dropped on every add fell by two for one
	// message marked read twice.
	var cachedSeen, cachedUnseen bool
	noteSeen := func(flags []provider.Flag) {
		if slices.Contains(flags, provider.Flag(imap.FlagSeen)) {
			cachedSeen = true
		} else {
			cachedUnseen = true
		}
	}

	// The flags after the change, in a list of their own. The cached copies
	// are changed by publishing new ones, never in place: a request may be
	// answering from what it read of them, and a list with room to spare was
	// written through every slice that shared it. Update publishes each new
	// copy under the cache's lock, so that changes made side by side are all
	// kept.
	updateFlags := func(flags []provider.Flag) []provider.Flag {
		flags = slices.Clone(flags)
		// Add new flags
		for _, flag := range alpsAddFlags {
			if !slices.Contains(flags, flag) {
				flags = append(flags, flag)
			}
		}
		// Remove flags
		for _, flag := range alpsRemoveFlags {
			for j := len(flags) - 1; j >= 0; j-- {
				if flags[j] == flag {
					flags = append(flags[:j], flags[j+1:]...)
					break
				}
			}
		}
		return flags
	}

	// Update all cached message pages for this mailbox
	prefix := "messages:" + mailbox + ":"
	keys := cache.GetKeysWithPrefix(prefix)

	// Convert UID to MessageID for comparison
	uidStr := uid.String()

	patchPart := func(key string, prior bool) bool {
		updated := false
		cache.Update(key, func(cached interface{}) interface{} {
			part, ok := cached.(CachedMessagePart)
			if !ok || part.Message == nil || (part.Mailbox != mailbox && !(prior && part.Mailbox == "")) {
				return cached
			}
			if prior {
				// The exact metadata key also identifies an older entry that
				// names no folder; other parts still require explicit provenance.
				noteSeen(part.Message.Flags)
			}
			message := *part.Message
			message.Flags = updateFlags(message.Flags)
			part.Message = &message
			updated = true
			return part
		})
		if updated {
			debugf("Updated flags for message %s in cache key %s", uidStr, key)
		}
		return updated
	}

	// Ask and patch the message's own entry atomically, before touching pages.
	// Concurrent idempotent marks must not both count its old state. A listing
	// originally shares the row with this entry, so each patch publishes its
	// own copy and the untouched page still says what it said before.
	msgKey := fmt.Sprintf("message:%s:%s:[]", mailbox, uidStr)
	messageUpdated := patchPart(msgKey, true)
	for _, key := range keys {
		updated := false
		cache.Update(key, func(cached interface{}) interface{} {
			page, ok := cached.(CachedMessages)
			// Another folder's page lists its own messages, and the UID names
			// a different one there.
			if !ok || page.Mailbox != mailbox {
				return cached
			}
			rows, row := listedMessage(page.Messages, uidStr)
			if row == nil {
				return cached
			}
			noteSeen(row.Flags)
			row.Flags = updateFlags(row.Flags)
			page.Messages = rows
			updated = true
			return page
		})
		if updated {
			messageUpdated = true
			debugf("Updated flags for message %s in cache key %s", uidStr, key)
		}
	}

	// Update the message's own entries: its metadata, and each part read with
	// it. A part is answered with the flags it was cached with, and the reader
	// shows them, so a part that kept its old ones reopened a starred message
	// unstarred, or a message marked unread as read. They are kept across
	// writes now, as the body under a UID does not change.
	//
	// The parts (handleGetPart) are cached with the message as the read found
	// it, flags included. A read leaves \Seen as it is, so an unread message is
	// cached unread, and the reader's own mark-as-read is the change that has
	// to reach them: without it the message reopened unread. They follow the
	// change but are not asked what the message was before it, as the
	// message's own entry was above. That is the listing's to say: a part is
	// not read again when the listing is, and one cached before another client
	// changed the message would move the count for a change that changed
	// nothing.
	for _, key := range cache.GetKeysWithPrefix(fmt.Sprintf("message:%s:%s:[", mailbox, uidStr)) {
		if key != msgKey && patchPart(key, false) {
			messageUpdated = true
		}
	}

	patchCachedConversations(cache, debugf, mailbox, uidStr, addFlags, removeFlags)

	if !messageUpdated {
		debugf("Message %s not found in cache, pages may need refresh", uidStr)
	}

	seenAdded := slices.Contains(addFlags, imap.FlagSeen)
	seenRemoved := slices.Contains(removeFlags, imap.FlagSeen)
	if !seenAdded && !seenRemoved {
		return false
	}

	// The count moves by one where the copies say the message was the other
	// way before the change, and not at all where they say it was this way.
	step := 0
	switch {
	case cachedSeen == cachedUnseen:
	case seenAdded && cachedUnseen:
		step = -1
	case seenRemoved && cachedSeen:
		step = 1
	}

	// The pages move with the server's count, cached status or not. When the
	// copies cannot say what the message was, they keep the count they were
	// read at: if the message was unseen, the next count read is not theirs,
	// and they are read again.
	if step != 0 {
		shiftListedUnseen(cache, mailbox, step)
	}

	statusKey := "status:" + mailbox
	cached, ok := cache.Get(statusKey)
	if !ok {
		return false
	}
	status := cached.(*MailboxStatus)
	if status.NumUnseen == nil {
		return false
	}

	// Copies that disagree, or no copy at all, say nothing reliable about the
	// message's state before the change: drop the count, for the caller to
	// read again. Left missing, the folder list's own count for the folder
	// would be shown in its place (withHeldCounts), and the list outlives
	// writes: a message opened from a search across every folder, which no
	// copy of the folder's own holds, left its folder counted unread until
	// the list expired.
	if cachedSeen == cachedUnseen {
		cache.Delete(statusKey)
		debugf("Dropped cached status for %s: the message's previous \\Seen state is unknown", mailbox)
		return true
	}

	if step == 0 {
		return false
	}
	// A new status, with counts of its own: the cached one is read by every
	// folder list, and the counts it points to may be the provider's.
	var unseen uint32
	moved := false
	cache.Update(statusKey, func(cached interface{}) interface{} {
		status, ok := cached.(*MailboxStatus)
		if !ok || status.StatusData == nil || status.NumUnseen == nil || (step < 0 && *status.NumUnseen == 0) {
			return cached
		}
		data := *status.StatusData
		unseen = uint32(int64(*status.NumUnseen) + int64(step))
		data.NumUnseen = &unseen
		moved = true
		return &MailboxStatus{StatusData: &data}
	})
	if moved {
		debugf("Moved the unseen count for %s to %d", mailbox, unseen)
	}
	return false
}

// heldCounts returns the counts the session holds for a mailbox, or nil when
// it holds none, or not both.
func heldCounts(cache *alps.Cache, mailbox string) *MailboxStatus {
	cached, ok := cache.Get("status:" + mailbox)
	if !ok {
		return nil
	}
	held, ok := cached.(*MailboxStatus)
	if !ok || held.NumUnseen == nil || held.NumMessages == nil {
		return nil
	}
	return held
}

// withHeldCounts returns a copy of a folder list with the counts the session
// holds laid over the list's own. The folder list outlives writes, and a flag
// change moves only its folder's cached counts (applyFlagsToCache): a list
// answered as it was cached showed a folder read, or marked unread, with its
// old count. A copy, as other requests may be reading the cached list.
func withHeldCounts(cache *alps.Cache, mailboxes []MailboxInfo) []MailboxInfo {
	held := slices.Clone(mailboxes)
	for i := range held {
		if status := heldCounts(cache, held[i].Name()); status != nil {
			held[i].Unseen = int(*status.NumUnseen)
			held[i].Total = int(*status.NumMessages)
		}
	}
	return held
}

// cachedMailboxList returns the session's folder list, going to IMAP only when
// the cache has none, with the counts the session holds (withHeldCounts). The
// key is the one every mailbox verb already drops, so a list read straight
// after a create or a rename is the new tree.
func cachedMailboxList(ctx *alps.Context) ([]MailboxInfo, error) {
	const cacheKey = "mailboxes"
	cache := ctx.Session.Cache()
	if cached, ok := cache.Get(cacheKey); ok {
		return withHeldCounts(cache, cached.([]MailboxInfo)), nil
	}

	var mailboxes []MailboxInfo
	err := doRequestMail(ctx, func(p provider.MailProvider) error {
		var err error
		mailboxes, err = listMailboxesWithProvider(p)
		if err != nil {
			return err
		}
		cache.Set(cacheKey, mailboxes)
		// The counts the list carries are the newest the session has, and go
		// where the counts are held, as getBaseMailboxData's list puts them.
		// Else the older ones held from before, laid over this list and every
		// listing after it, would bring back what it had replaced.
		for _, mbox := range mailboxes {
			if mbox.Unseen >= 0 && mbox.Total >= 0 {
				cache.Set("status:"+mbox.Name(), mailboxInfoToStatus(mbox))
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return withHeldCounts(cache, mailboxes), nil
}

func getBaseMailboxData(ctx *alps.Context) (*BaseMailboxData, error) {

	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return nil, alps.NewHTTPError(http.StatusBadRequest, err)
	}

	if mboxName == allMailboxes {
		active := &MailboxStatus{
			StatusData: &imap.StatusData{
				Mailbox: allMailboxes,
			},
		}

		mailboxes, err := cachedMailboxList(ctx)
		if err != nil {
			return nil, err
		}

		return &BaseMailboxData{
			Mailboxes: mailboxes,
			Inbox:     nil,
			Mailbox:   active,
		}, nil
	}

	statuses := make(map[string]*MailboxStatus)
	var mailboxes []MailboxInfo
	var active, inbox *MailboxStatus
	needsIMAP := false

	// Try to get mailboxes from cache first
	cacheKey := "mailboxes"
	if cached, ok := ctx.Session.Cache().Get(cacheKey); ok {
		mailboxes = cached.([]MailboxInfo)
		ctx.Server.Logger().Debugf("Cache HIT for mailboxes list")
	} else {
		needsIMAP = true
	}

	// Try to get all needed statuses from cache
	allStatusesCached := true
	if len(mailboxes) > 0 {
		// Try to get statuses from cache
		statusesToCheck := []string{"INBOX"}
		if mboxName != "" && mboxName != "INBOX" {
			statusesToCheck = append(statusesToCheck, mboxName)
		}

		for _, name := range statusesToCheck {
			statusKey := "status:" + name
			if cached, ok := ctx.Session.Cache().Get(statusKey); ok {
				statuses[name] = cached.(*MailboxStatus)
				ctx.Server.Logger().Debugf("Cache HIT for status:%s", name)
			} else {
				allStatusesCached = false
				break
			}
		}

		if allStatusesCached {
			inbox = statuses["INBOX"]
			if mboxName != "" {
				active = statuses[mboxName]
			}
			ctx.Server.Logger().Debugf("All data served from cache, skipping IMAP call")
		} else {
			needsIMAP = true
		}
	}

	if !needsIMAP && allStatusesCached {
		// Everything is cached, skip provider call entirely
		err = nil
	} else {
		err = doRequestMail(ctx, func(p provider.MailProvider) error {
			var err error
			var needsMailboxListFetch = len(mailboxes) == 0

			// Collect which statuses we need to fetch
			statusesToFetch := make(map[string]bool)
			var missing []string
			if mboxName != "" {
				if _, ok := ctx.Session.Cache().Get("status:" + mboxName); !ok {
					statusesToFetch[mboxName] = true
					missing = append(missing, mboxName)
				}
			}
			if mboxName != "INBOX" {
				if _, ok := ctx.Session.Cache().Get("status:INBOX"); !ok {
					statusesToFetch["INBOX"] = true
					missing = append(missing, "INBOX")
				}
			}

			// With the folder list cached, the counts that are missing are
			// asked for on their own. Read with the list instead, one or two
			// missing counts cost a LIST-STATUS over every folder, or on a
			// server without it a LIST and a STATUS per subscribed folder.
			if !needsMailboxListFetch && len(missing) > 0 {
				if fetched, ok := statusesOfListed(p, mailboxes, missing); ok {
					for _, name := range missing {
						statuses[name] = fetched[name]
						ctx.Session.Cache().Set("status:"+name, fetched[name])
						ctx.Server.Logger().Debugf("Cache MISS for status:%s (via STATUS)", name)
					}
					statusesToFetch = nil
				} else {
					// The list the session holds may be what is out of date,
					// so the list read now replaces it.
					needsMailboxListFetch = true
				}
			}

			// If we need mailbox list or any statuses, fetch with LIST-STATUS
			if needsMailboxListFetch || len(statusesToFetch) > 0 {
				// Fetch mailboxes with status info (uses LIST-STATUS if server supports it)
				mailboxes, err = listMailboxesWithProvider(p)
				if err != nil {
					return err
				}

				if needsMailboxListFetch {
					// Cache the mailbox list
					ctx.Session.Cache().Set(cacheKey, mailboxes)
					ctx.Server.Logger().Debugf("Cache MISS for mailboxes list, cached for future requests")
				}

				// Cache ALL statuses from the list (not just the ones we need)
				// This way, subsequent requests will be fully cached
				var unlisted []string
				for _, mbox := range mailboxes {
					if mbox.Unseen >= 0 && mbox.Total >= 0 {
						// Status was included in LIST-STATUS - cache it
						status := mailboxInfoToStatus(mbox)
						ctx.Session.Cache().Set("status:"+mbox.Name(), status)

						// Also populate statuses map for folders we need now
						if statusesToFetch[mbox.Name()] || mbox.Subscribed {
							statuses[mbox.Name()] = status
							ctx.Server.Logger().Debugf("Cache MISS for status:%s (via LIST-STATUS)", mbox.Name())
						}
					} else if statusesToFetch[mbox.Name()] || mbox.Subscribed {
						// Non-selectable folders (e.g. Gmail's "[Gmail]"
						// container) never get a status via LIST-STATUS and
						// reject an explicit STATUS with NO [NONEXISTENT].
						if mbox.HasAttr(string(imap.MailboxAttrNoSelect)) ||
							mbox.HasAttr(string(imap.MailboxAttrNonExistent)) {
							continue
						}
						// Server doesn't support LIST-STATUS, need individual STATUS command
						unlisted = append(unlisted, mbox.Name())
					} else if mbox.Name() != mboxName && mbox.Name() != "INBOX" {
						// A folder whose counts are not read again here (an
						// unsubscribed one, on a server without LIST-STATUS)
						// forgets the ones the session held for it. A change
						// elsewhere no longer drops them, and kept, they would
						// go on vouching for its cached pages when it is
						// opened, whether mail reached it since or not. The
						// INBOX's and the open folder's stay: they are read
						// from the cache below.
						//
						// Its parts' validator goes with them, as nothing
						// checks it now (heldPartUIDValidity): a part of the
						// folder made again elsewhere was confirmed to the
						// browser with a 304, the old one for the new message,
						// even after a refresh. The next part read asks the
						// folder's UIDVALIDITY again.
						ctx.Session.Cache().Delete("status:" + mbox.Name())
						ctx.Session.Cache().Delete("uidvalidity:" + mbox.Name())
						// Conversations have no validity of their own. Without
						// these checks, a later normal open could list a recreated
						// folder yet answer with its old conversation by UID.
						dropConversationsHolding(ctx.Session.Cache(), mbox.Name())
					}
				}

				// Sent together, so that the listing waits for one round trip
				// rather than one per folder.
				fetched, errs := getMailboxStatusesWithProvider(p, unlisted)
				for i, name := range unlisted {
					if errs[i] != nil {
						if statusesToFetch[name] {
							return errs[i]
						}
						// A sidebar folder's STATUS failure must not take
						// down the whole mailbox view.
						ctx.Server.Logger().Errorf("Failed to get status for mailbox %q: %v", name, errs[i])
						continue
					}
					statuses[name] = fetched[i]
					ctx.Session.Cache().Set("status:"+name, fetched[i])
					ctx.Server.Logger().Debugf("Cache MISS for status:%s (via STATUS)", name)
				}
			}

			// Get statuses from cache for ones we already have
			if mboxName != "" {
				statusKey := "status:" + mboxName
				if cached, ok := ctx.Session.Cache().Get(statusKey); ok {
					active = cached.(*MailboxStatus)
					ctx.Server.Logger().Debugf("Cache HIT for status:%s", mboxName)
				} else {
					active = statuses[mboxName]
				}
			}

			if mboxName == "INBOX" {
				inbox = active
			} else {
				statusKey := "status:INBOX"
				if cached, ok := ctx.Session.Cache().Get(statusKey); ok {
					inbox = cached.(*MailboxStatus)
					ctx.Server.Logger().Debugf("Cache HIT for status:INBOX")
				} else {
					inbox = statuses["INBOX"]
				}
			}

			return nil
		})
	}
	if err != nil {
		return nil, err
	}

	if mboxName != "" {
		statuses[mboxName] = active
	}
	statuses["INBOX"] = inbox

	// The answer's own copy of the list, which the session's cache holds,
	// whether it was found there or read now and put there. Marked in place,
	// the list carried this request's active folder and counts into the next
	// answer read from it, and two requests of the session wrote it at once.
	mailboxes = slices.Clone(mailboxes)
	for i := range mailboxes {
		// Populate unseen & active states
		mailboxes[i].Active = false
		if active != nil && mailboxes[i].Name() == active.Mailbox {
			mailboxes[i].Active = true
		}
		status := statuses[mailboxes[i].Name()]
		if status == nil {
			// Every folder's counts the session holds, not only the INBOX's
			// and this folder's, as withHeldCounts lays them: a folder read,
			// or marked unread, and then left kept its old count in the
			// sidebar until the list was read again.
			status = heldCounts(ctx.Session.Cache(), mailboxes[i].Name())
		}
		if status != nil {
			mailboxes[i].Unseen = int(*status.NumUnseen)
			mailboxes[i].Total = int(*status.NumMessages)
		}
	}

	return &BaseMailboxData{
		Mailboxes: mailboxes,
		Inbox:     inbox,
		Mailbox:   active,
	}, nil
}

// statusesOfListed reads the status of each of names, folders the session's
// folder list holds, with a STATUS each. It reports false when one of them is
// not a folder of that list that a STATUS may be asked of, or when a STATUS
// fails: the folder list may be what is out of date, and is read again.
func statusesOfListed(p provider.MailProvider, mailboxes []MailboxInfo, names []string) (map[string]*MailboxStatus, bool) {
	for _, name := range names {
		i := slices.IndexFunc(mailboxes, func(mbox MailboxInfo) bool { return mbox.Name() == name })
		if i < 0 || mailboxes[i].HasAttr(string(imap.MailboxAttrNoSelect)) ||
			mailboxes[i].HasAttr(string(imap.MailboxAttrNonExistent)) {
			return nil, false
		}
	}
	got, errs := getMailboxStatusesWithProvider(p, names)
	fetched := make(map[string]*MailboxStatus, len(names))
	for i, name := range names {
		if errs[i] != nil || got[i] == nil {
			return nil, false
		}
		fetched[name] = got[i]
	}
	return fetched, true
}

// MailboxStatusResponse is the JSON response for the mailbox status polling endpoint.
type MailboxStatusResponse struct {
	Total  int `json:"total"`
	Unseen int `json:"unseen"`
	// UIDNext and UIDValidity are the ones read with the counts, 0 where
	// they are not known, as a listing's Mailbox and Inbox carry them. A
	// client that reads the listing again only when the folder changed can
	// tell from them what the counts do not show: a message that arrived as
	// another went, or a folder made again elsewhere.
	UIDNext     uint32 `json:"uidnext"`
	UIDValidity uint32 `json:"uidvalidity"`
	// HighestModSeq is the change number read with the counts where the mail
	// server numbers its changes, as the listing's Mailbox and Inbox carry
	// it, and is left out otherwise. A flag changed in another client, which
	// may leave every count as it was, moves it.
	HighestModSeq uint64 `json:"highestmodseq,omitempty,string"`
}

// handleMailboxStatus returns a lightweight JSON response with the current
// mailbox message count and unseen count. It asks the IMAP server, which picks
// up changes with a NOOP, rather than the status cache, and records the answer
// in the cache. When the counts differ from the ones the session held, it
// also drops the folder's cached pages and conversations, so the next full
// page fetch returns up-to-date data, and lays the new counts over the folder
// list (patchListedCounts).
//
// The list was dropped instead, so that the listing after it read every
// folder's counts again: mail that arrives here may have been filed into
// folders no check looks at. That cost a LIST-STATUS, or a STATUS per
// subscribed folder, for every arrival. A list patched keeps the expiry it was
// read with, so those folders' counts are read again within one cache
// lifetime of the last read all the same, which is as soon as a poll that
// sees no change reads the listing again past the cache.
//
// The other folders' counts are kept too. Dropped, as they were once, each
// other folder's next check found no earlier counts to compare with, and read
// as a change.
func handleMailboxStatus(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err)
	}
	// The folders `with` names are read in the same request, the poll's Inbox
	// beside the folder on screen, and the folders other tabs show: a request
	// each waited its turn on the connection, one after another.
	names := []string{mboxName}
	for _, name := range ctx.Request.URL.Query()["with"] {
		if name != "" && !slices.Contains(names, name) {
			names = append(names, name)
		}
	}

	cache := ctx.Session.Cache()
	prev := make([]mailboxCounts, len(names))
	held := make([][]uint32, len(names))
	var statuses []*MailboxStatus
	var errs []error
	err = ctx.Session.DoBackgroundMail(ctx.Request.Context(), func(p provider.MailProvider) error {
		// The counts held before are read under the lock, beside the STATUS:
		// a listing that ran while this request waited for it may have read
		// newer ones. They stay in the cache until the answer replaces them,
		// so that a listing meanwhile does not find them missing and read
		// every folder's counts again.
		for i, name := range names {
			if cached, ok := cache.Get("status:" + name); ok {
				prev[i] = countsOf(cached.(*MailboxStatus))
			}
			held[i] = heldUIDValidities(cache, name)
		}
		statuses, errs = getMailboxStatusesWithProvider(p, names)
		if errs[0] != nil {
			return errs[0]
		}
		for i, name := range names {
			if errs[i] == nil {
				cache.Set("status:"+name, statuses[i])
			}
		}
		return nil
	})
	if err != nil {
		return err
	}

	answer := func(counts mailboxCounts) MailboxStatusResponse {
		return MailboxStatusResponse{
			Total:         int(counts.Messages),
			Unseen:        int(counts.Unseen),
			UIDNext:       counts.UIDNext,
			UIDValidity:   counts.UIDValidity,
			HighestModSeq: counts.HighestModSeq,
		}
	}
	counts := countsOf(statuses[0])
	noteMailboxStatus(ctx, mboxName, prev[0], statuses[0], held[0])
	if len(names) == 1 {
		return ctx.JSON(http.StatusOK, answer(counts))
	}
	// A folder `with` names that could not be read, one deleted say, is left
	// out, and the asker reads it as a check that said nothing.
	with := make(map[string]MailboxStatusResponse, len(names)-1)
	for i, name := range names[1:] {
		if errs[i+1] != nil {
			continue
		}
		c := countsOf(statuses[i+1])
		noteMailboxStatus(ctx, name, prev[i+1], statuses[i+1], held[i+1])
		with[name] = answer(c)
	}
	return ctx.JSON(http.StatusOK, struct {
		MailboxStatusResponse
		With map[string]MailboxStatusResponse `json:"with"`
	}{answer(counts), with})
}

// noteMailboxStatus drops what a folder's new counts say is out of date: its
// pages, and with them the folder list, when the folder changed since the
// counts held before, prev, or since its pages were read.
func noteMailboxStatus(ctx *alps.Context, mboxName string, prev mailboxCounts, read *MailboxStatus, heldValidities []uint32) {
	cache := ctx.Session.Cache()
	counts := countsOf(read)
	// No earlier counts is not zero earlier counts: taken as zero, every first
	// check of a folder read as a change. Without them, the folder's cached
	// pages say whether it moved since they were read, as each holds the
	// counts it was read at.
	readAt, recounted := true, false
	if !prev.Known {
		readAt, recounted = pagesReadAt(cache, mboxName, counts)
	}

	renumbered := renumberedSince(heldValidities, counts.UIDValidity)
	// A message read or marked unread, where the folder holds the messages it
	// held and the change numbers say which flags changed (reflaggedOnly).
	// The pages stay, and each has the flags that changed laid over it when
	// it is next listed (reflaggedPage). The folder list stays as well: no
	// mail came, here or elsewhere, and it shows this folder's counts from
	// the status just kept (withHeldCounts).
	reflagged := prev.Known && prev.Unseen != counts.Unseen && reflaggedOnly(prev, counts) ||
		!prev.Known && readAt && pagesReadAtOtherUnseen(cache, mboxName, counts)
	switch {
	case renumbered || prev.Known && (prev.Messages != counts.Messages || prev.Unseen != counts.Unseen && !reflagged ||
		uidMoved(prev.UIDNext, counts.UIDNext)):
		if renumbered {
			dropRenumberedMailbox(cache, mboxName)
		} else {
			dropMailboxListings(cache, mboxName)
		}
		patchListedCounts(cache, []string{mboxName}, []*MailboxStatus{read})
		ctx.Server.Logger().Debugf("Mailbox %s status changed: total %d→%d, unseen %d→%d — caches invalidated",
			mboxName, prev.Messages, counts.Messages, prev.Unseen, counts.Unseen)
	case !readAt:
		// Pages that disagree, or none at all, mean the folder's listings
		// are dropped, all of them. A page read at another message count
		// says that mail came or went, as a change seen against earlier
		// counts does, and the new counts go into the folder list as they
		// do for one. One that differs only in its unread count says no
		// more than that a message was read or marked unread, which may
		// have been the session's own doing, and the list is left as it is.
		if renumbered {
			dropRenumberedMailbox(cache, mboxName)
		} else {
			dropMailboxListings(cache, mboxName)
		}
		if recounted || renumbered {
			patchListedCounts(cache, []string{mboxName}, []*MailboxStatus{read})
		}
		ctx.Server.Logger().Debugf("Mailbox %s status read with no earlier counts: its pages are not at %d, %d unseen — its listings dropped",
			mboxName, counts.Messages, counts.Unseen)
	case reflagged:
		// The conversations go, as they went with the pages: a member's
		// flags are kept with it, and a conversation is not read with a
		// listing.
		dropConversationsHolding(cache, mboxName)
		ctx.Server.Logger().Debugf("Mailbox %s flags changed: unseen %d→%d, change %d→%d — its pages kept, its conversations dropped",
			mboxName, prev.Unseen, counts.Unseen, prev.HighestModSeq, counts.HighestModSeq)
	}
}

// pagesReadAt reports whether the session holds pages of mailbox and every one
// of them was read at counts. With no page to say so, the folder may have
// changed under conversations assembled from it. recounted reports whether a
// page was read at another message count.
//
// A page whose folder holds the messages it held and says which flags changed
// since (reflaggedOnly) is read at counts too, as it is brought up to date
// when it is next listed (reflaggedPage).
func pagesReadAt(cache *alps.Cache, mailbox string, counts mailboxCounts) (readAt, recounted bool) {
	held, agree := false, true
	for _, key := range cache.GetKeysWithPrefix("messages:" + mailbox + ":") {
		cached, ok := cache.Get(key)
		if !ok {
			continue
		}
		page, ok := cached.(CachedMessages)
		// Another folder's pages were read at its own counts, and say
		// nothing of whether this one moved.
		if ok && page.Mailbox != mailbox {
			continue
		}
		held = true
		switch {
		case !ok:
			agree = false
		case page.Counts == counts, reflaggedOnly(page.Counts, counts):
		default:
			agree = false
		}
		if ok && page.Counts.Known && page.Counts.Messages != counts.Messages {
			recounted = true
		}
	}
	return held && agree, recounted
}

// pagesReadAtOtherUnseen reports whether a page the session holds of mailbox
// was read at another unread count than counts'.
func pagesReadAtOtherUnseen(cache *alps.Cache, mailbox string, counts mailboxCounts) bool {
	for _, key := range cache.GetKeysWithPrefix("messages:" + mailbox + ":") {
		cached, ok := cache.Get(key)
		if !ok {
			continue
		}
		if page, ok := cached.(CachedMessages); ok && page.Mailbox == mailbox && page.Counts.Unseen != counts.Unseen {
			return true
		}
	}
	return false
}

func handleGetMailbox(ctx *alps.Context) error {
	// The UIDVALIDITY values the session holds the folder at, taken before
	// anything below reads its status again, to compare with the status this
	// page is read beside. A refresh drops the folder's status and pages,
	// which are what a new UIDVALIDITY is seen against. And a folder with no
	// page held, opened when its counts have gone, has its status read for
	// this page and nothing to compare it with but these: a conversation, or
	// a message, read from it before it was made again elsewhere went on
	// answering for the new folder's message under the same UID.
	cache := ctx.Session.Cache()
	var heldValidities []uint32
	mboxName, nameErr := url.PathUnescape(ctx.Param("mbox"))
	if nameErr == nil {
		heldValidities = heldUIDValidities(cache, mboxName)
	}
	if refresh := ctx.QueryParam("refresh"); refresh == "1" || refresh == "true" {
		cache.Delete("mailboxes")
		for _, key := range cache.GetKeysWithPrefix("status:") {
			cache.Delete(key)
		}

		if nameErr == nil {
			dropMailboxListings(cache, mboxName)
		}
	}

	ibase, err := getBaseMailboxData(ctx)
	if err != nil {
		return err
	}

	mbox := ibase.Mailbox
	if mbox == nil {
		return alps.NewHTTPError(http.StatusNotFound, "Mailbox not found")
	}

	page := 0
	if pageStr := ctx.QueryParam("page"); pageStr != "" {
		// 32 bits, so that the place of its first message is a number too.
		index, err := strconv.ParseInt(pageStr, 10, 32)
		if err != nil || index < 0 {
			return alps.NewHTTPError(http.StatusBadRequest, "invalid page index")
		}
		page = int(index)
	}

	settings, err := readSettings(ctx)
	if err != nil {
		return err
	}
	messagesPerPage := settings.MessagesPerPage
	sortOrder := settings.SortOrder
	if sortOrder == "" {
		sortOrder = "desc"
	}

	query := ctx.QueryParam("query")

	var (
		msgs  []IMAPMessage
		total int
		// threaded says whether Total counts conversations or messages; a
		// server may refuse THREAD for one request and allow it for the next,
		// and the client has to notice rather than page on with an offset that
		// changed meaning underneath it.
		threaded bool
	)

	// Build cache key for messages
	enableThreading := false
	if settings.UI.EnableThreading != nil {
		enableThreading = *settings.UI.EnableThreading
	} else {
		if val, ok := ctx.Session.GetData("hasThreadCapability"); ok {
			if hasCap, ok := val.(bool); ok {
				enableThreading = hasCap
			}
		}
	}
	msgCacheKey := fmt.Sprintf("messages:%s:page%d:perpage%d:query%s:sort%s:criteria%s:thread%t", mbox.Name(), page, messagesPerPage, query, sortOrder, settings.MessageSortCriteria, enableThreading)

	// A search is never answered from the cache, and never stored in it.
	//
	// A cached page is dropped when the mailbox changes — a write here, or its
	// counts moving (handleMailboxStatus, CachedMessages.Counts). A search's
	// answer changes without either: a body word is matched through a
	// full-text index the server builds after delivery, so the message is
	// counted well before its body can be found. The first search for it was
	// empty, correctly, and that empty page was then the answer to every
	// search after it until something else in the mailbox moved. A search is
	// a question asked on purpose; it goes to the server each time.
	cacheable := query == ""

	// The counts this page is answered beside, taken before the listing is
	// read so that a page never claims counts newer than its rows. A cached
	// page is served only while they are still the ones it was read at.
	counts := countsOf(mbox)
	// A folder made again elsewhere, opened with a refresh or with no page
	// held, has no cached page to be turned down below, and what was read
	// from it before is dropped here instead.
	if renumberedSince(heldValidities, counts.UIDValidity) {
		dropRenumberedMailbox(ctx.Session.Cache(), mbox.Name())
	}

	// Try to get messages from cache
	cached, hit := ctx.Session.Cache().Get(msgCacheKey)
	if !cacheable {
		hit = false
	}
	if hit {
		cachedData, ok := cached.(CachedMessages)
		// A page whose folder holds the messages it held, and says which
		// flags changed since, has those flags read and laid over it rather
		// than being read again.
		if ok && cachedData.Counts != counts && cachedData.Counts.HighestModSeq < counts.HighestModSeq &&
			reflaggedOnly(cachedData.Counts, counts) {
			if patched, err := reflaggedPage(ctx, msgCacheKey, cachedData, counts); err == nil {
				cachedData = patched
			} else {
				if errors.Is(err, errReflaggedMailboxRenumbered) {
					// Reload status as well as rows: otherwise the fresh page
					// would be published under the old mailbox identity.
					var reloadErr error
					ibase, reloadErr = getBaseMailboxData(ctx)
					if reloadErr != nil {
						return reloadErr
					}
					mbox = ibase.Mailbox
					if mbox == nil {
						return alps.NewHTTPError(http.StatusNotFound, "Mailbox not found")
					}
					counts = countsOf(mbox)
					ok = false
				}
				ctx.Server.Logger().Debugf("The flags changed in %s since page %d was read could not be read, reading the page again: %v", mbox.Name(), page, err)
			}
		}
		if ok && cachedData.Counts == counts {
			total = cachedData.Total
			threaded = cachedData.Threaded

			// Convert cached provider messages to IMAP messages for display
			msgs = make([]IMAPMessage, len(cachedData.Messages))
			for i, msg := range cachedData.Messages {
				msgs[i] = providerMessageToIMAP(msg)
			}

			ctx.Server.Logger().Debugf("Cache HIT for messages in %s page %d (query: %q)", mbox.Name(), page, query)
		} else {
			hit = false
			// The folder's status can reach the session with the folder list,
			// without a check for new mail, and then this is where a new
			// UIDVALIDITY is seen.
			if ok && uidMoved(cachedData.Counts.UIDValidity, counts.UIDValidity) {
				dropRenumberedMailbox(ctx.Session.Cache(), mbox.Name())
			}
		}
	}
	if !hit {
		searches := query != "" || settings.MessageSortCriteria == "date"
		// A search of every folder can take as long as all of them together,
		// and selects each in turn. It runs on the session's background
		// connection, so that what the user opens meanwhile does not wait
		// behind it, and the folder on screen stays selected on the other. It
		// takes that connection for one step at a time: a draft saved or a
		// conversation opened meanwhile has its turn after the folder being
		// searched, not after all of them, and a search the browser has given
		// up on, or whose user has signed out, ends with that folder.
		var allFolders *provider.AllFolderSearch
		if searches && mbox.Name() == allMailboxes {
			allFolders = &provider.AllFolderSearch{Query: query, SortOrder: sortOrder, Page: page, PageSize: messagesPerPage}
			if err := allowAllFolderSearchTime(ctx); err != nil {
				return err
			}
		}
		var providerMsgs []provider.Message
		read := func(p provider.MailProvider) error {
			var err error
			var pageInfo provider.PageInfo
			if allFolders != nil {
				if err := provider.SearchAllFoldersStep(p, allFolders); err != nil || !allFolders.Done {
					return err
				}
				providerMsgs, pageInfo = allFolders.Messages, allFolders.Info
			} else if searches {
				providerMsgs, pageInfo, err = p.SearchMessages(mbox.Name(), query, sortOrder, page, messagesPerPage)
			} else {
				providerMsgs, pageInfo, err = p.ListMessages(mbox.Name(), sortOrder, page, messagesPerPage)
			}
			if err != nil {
				return err
			}
			total, threaded = pageInfo.Total, pageInfo.Threaded

			// Cache the message list using provider types
			if cacheable {
				ctx.Session.Cache().Set(msgCacheKey, CachedMessages{
					Mailbox:  mbox.Name(),
					Messages: providerMsgs,
					Total:    total,
					Threaded: threaded,
					Counts:   counts,
				})
			}

			// Also cache individual message metadata (without body) for faster individual access
			for i := range providerMsgs {
				msgKey := fmt.Sprintf("message:%s:%s:[]", mbox.Name(), providerMsgs[i].ID.String())
				// Check if we already have a full message cached (with body)
				if cached, ok := ctx.Session.Cache().Get(msgKey); ok {
					if cachedPart, ok := cached.(CachedMessagePart); ok && cachedPart.BodyData != nil {
						// Already have full message, don't overwrite
						continue
					}
				}
				// Cache just the metadata (no body)
				ctx.Session.Cache().Set(msgKey, CachedMessagePart{
					Message:     &providerMsgs[i],
					HeaderData:  nil, // No body data yet
					BodyData:    nil,
					Mailbox:     mbox.Name(),
					UIDValidity: counts.UIDValidity,
				})
			}
			return nil
		}
		if allFolders != nil {
			err = ctx.Session.DoBackgroundMailInSteps(ctx.Request.Context(), func(p provider.MailProvider) (bool, error) {
				err := read(p)
				return allFolders.Done, err
			})
		} else {
			err = ctx.Session.DoMailWithContext(ctx.Request.Context(), read)
		}
		// A sign-in the server refused at the account's connection limit is
		// a provider.LimitError too, but no search was refused. The session
		// has ended with it, and handleError says the mail server is
		// unavailable, as it does for every other request then.
		var limited *provider.LimitError
		if errors.As(err, &limited) && !errors.Is(err, alps.ErrMailProviderUnavailable) {
			return searchRateLimited(ctx, limited)
		}
		if err != nil {
			return respondMailboxError(ctx, "Search mailbox", err)
		}

		// Convert provider messages to IMAP messages for display
		msgs = make([]IMAPMessage, len(providerMsgs))
		for i, msg := range providerMsgs {
			msgs[i] = providerMessageToIMAP(msg)
		}

		ctx.Server.Logger().Debugf("Cache MISS for messages in %s page %d (query: %q), fetched and cached %d messages", mbox.Name(), page, query, len(msgs))
	}

	title := mbox.Name()
	if title == "INBOX" {
		title = "Inbox"
	} else if title == "*" {
		title = "Search All Mailboxes"
	}
	if mbox.NumUnseen != nil && *mbox.NumUnseen > 0 {
		title = fmt.Sprintf("(%d) %s", *mbox.NumUnseen, title)
	}

	answer := map[string]interface{}{
		"Title":           title,
		"Username":        ctx.Session.Username(),
		"Address":         ctx.Session.Address(),
		"Mailbox":         ibase.Mailbox,
		"Inbox":           ibase.Inbox,
		"Messages":        msgs,
		"Total":           total,
		"Threaded":        threaded,
		"Page":            page,
		"MessagesPerPage": messagesPerPage,
	}
	// The folder list, unless it is the one the browser says it holds: every
	// listing carried it, a poll's and a page turn's alike, and nearly always
	// it was the list the browser had.
	version := folderListVersion(ibase.Mailboxes)
	answer["MailboxesVersion"] = version
	if ctx.QueryParam("mailboxes") != version {
		withFolderList(answer, ibase.Mailboxes)
	}
	return ctx.JSON(http.StatusOK, answer)
}

// withFolderList puts the folder list into an answer, and, for a list short
// of folders the mail server would not list, MailboxesUnlisted: the prefixes
// of the namespaces it would not list. The browser then keeps the places in
// the folder order of the folders under them it does not hold, rather than
// take them for deleted or renamed.
func withFolderList(answer map[string]interface{}, mailboxes []MailboxInfo) {
	answer["Mailboxes"] = mailboxes
	if unlisted := unlistedNamespaces(mailboxes); len(unlisted) != 0 {
		answer["MailboxesUnlisted"] = unlisted
	}
}

// folderListVersion names a folder list by what it holds, counts and all, so
// that two answers with the same version carry the same list. A partial list
// is named by the namespaces it is short of too, apart from the same list
// whole or short of others, so that the browser, which holds
// MailboxesUnlisted with the list, holds what the list says now.
func folderListVersion(mailboxes []MailboxInfo) string {
	// Active belongs to this request, not the shared folder data. Its
	// decoration must not change the version across listings and /mailboxes.
	canonical := slices.Clone(mailboxes)
	for i := range canonical {
		canonical[i].Active = false
	}
	data, err := json.Marshal(canonical)
	if err != nil {
		return ""
	}
	if unlisted := unlistedNamespaces(mailboxes); len(unlisted) != 0 {
		named, err := json.Marshal(unlisted)
		if err != nil {
			return ""
		}
		data = append(append(data, " unlisted "...), named...)
	}
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:8])
}

// searchRateLimited answers a search the mail server refused for its rate
// limit (RFC 5530 [LIMIT]): 429, with the wait the server named as
// Retry-After when it named one, so that the page says the server asked to
// slow down instead of that the folder could not be loaded. It was a 500.
// Only a search with a query gets here: a listing without one is listed by
// number instead when the server refuses its SORT or SEARCH.
func searchRateLimited(ctx *alps.Context, limited *provider.LimitError) error {
	ctx.Server.Logger().Printf("Search refused for the mail server's rate limit: %v", limited)
	body := map[string]interface{}{"error": "search_rate_limited"}
	if limited.RetryAfter > 0 {
		seconds := int(math.Ceil(limited.RetryAfter.Seconds()))
		ctx.Response.Header().Set("Retry-After", strconv.Itoa(seconds))
		body["retry_after"] = seconds
	}
	return ctx.JSON(http.StatusTooManyRequests, body)
}

// handleListMailboxes answers with the folder list and nothing else.
//
// `GET /mailboxes/{mbox}` carries one too, but only alongside a page of that
// folder's mail — a THREAD/SORT and a FETCH. The verbs that change which
// folders exist rather than what is inside one (create, rename, subscribe)
// move no mail, so the folder list is the whole of what they need to re-read,
// and this is how the frontend asks for it. See `messageSync.syncLabels`.
func handleListMailboxes(ctx *alps.Context) error {
	mailboxes, err := cachedMailboxList(ctx)
	if err != nil {
		return err
	}

	// Keyed as `GET /mailboxes/{mbox}` keys it, so the one consumer on the
	// frontend reads either answer the same way.
	answer := map[string]interface{}{"MailboxesVersion": folderListVersion(mailboxes)}
	withFolderList(answer, mailboxes)
	return ctx.JSON(http.StatusOK, answer)
}

func handleNewMailbox(ctx *alps.Context) error {
	name := ctx.FormValue("name")
	if name == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Name is required"})
	}

	err := ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		defer invalidateMailboxTree(ctx)
		return createMailboxWithProvider(p, name)
	})

	if err != nil {
		return respondMailboxError(ctx, "create mailbox", err)
	}

	// A brand-new mailbox may be reusing the name of one that was deleted or
	// renamed while this session's cache still holds its pages.
	invalidateMailboxTree(ctx)
	return ctx.JSON(http.StatusOK, map[string]string{"ok": "true", "mailbox": name})
}

// A separate route keeps an older node from treating a conditional deletion
// as the unconditional DELETE. The sidebar has not asked for confirmation.
func handleDeleteMailboxIfEmpty(ctx *alps.Context) error {
	name, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid mailbox name"})
	}

	var deleted bool
	err = ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		d, ok := p.(provider.EmptyMailboxDeleter)
		if !ok {
			return nil
		}
		var err error
		deleted, err = d.DeleteMailboxIfEmpty(name)
		if err != nil || deleted {
			invalidateMailboxTree(ctx)
		}
		if deleted {
			_ = p.UnsubscribeMailbox(name)
		}
		return err
	})
	if err != nil {
		return respondMailboxError(ctx, "delete mailbox", err)
	}
	return ctx.JSON(http.StatusOK, map[string]bool{"deleted": deleted})
}

func handleDeleteMailbox(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid mailbox name"})
	}

	err = ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		defer invalidateMailboxTree(ctx)
		_ = unsubscribeMailboxWithProvider(p, mboxName)
		return deleteMailboxWithProvider(p, mboxName)
	})
	if err != nil {
		return respondMailboxError(ctx, "delete mailbox", err)
	}

	invalidateMailboxTree(ctx)
	return ctx.JSON(http.StatusOK, map[string]string{"ok": "true"})
}

func handleRenameMailbox(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid mailbox name"})
	}

	var req struct {
		NewName string `json:"new_name"`
	}
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	if req.NewName == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "New name is required"})
	}

	err = ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		defer invalidateMailboxTree(ctx)
		// Read fresh rather than from the session's cache: which folders are
		// subscribed is the point, and another client may have changed that.
		// A listing that fails leaves the rename to go ahead on the Trash
		// guess by name alone, as it always could.
		mailboxes, _ := p.ListMailboxes()
		plan := planRenameSubscriptions(mailboxes, mboxName, req.NewName)
		if plan.unsubscribeOld {
			_ = unsubscribeMailboxWithProvider(p, mboxName)
		}
		if err := renameMailboxWithProvider(p, mboxName, req.NewName); err != nil {
			return err
		}
		for _, name := range plan.subscribe {
			_ = subscribeMailboxWithProvider(p, name)
		}
		return nil
	})
	if err != nil {
		return respondMailboxError(ctx, "rename mailbox", err)
	}

	invalidateMailboxTree(ctx)
	return ctx.JSON(http.StatusOK, map[string]string{"ok": "true"})
}

func handleSubscribeMailbox(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid mailbox name"})
	}

	err = ctx.Session.DoMailWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		return subscribeMailboxWithProvider(p, mboxName)
	})
	if err != nil {
		return respondMailboxError(ctx, "subscribe mailbox", err)
	}

	invalidateMailboxCache(ctx)
	return ctx.JSON(http.StatusOK, map[string]string{"ok": "true"})
}

func handleUnsubscribeMailbox(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid mailbox name"})
	}

	err = ctx.Session.DoMailWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		return unsubscribeMailboxWithProvider(p, mboxName)
	})
	if err != nil {
		return respondMailboxError(ctx, "unsubscribe mailbox "+mboxName, err)
	}

	invalidateMailboxCache(ctx)
	return ctx.JSON(http.StatusOK, map[string]string{"ok": "true"})
}

func handleLogin(ctx *alps.Context) error {
	var username, password, remember string

	if strings.HasPrefix(ctx.Request.Header.Get("Content-Type"), "application/json") {
		var req struct {
			Username   string `json:"username"`
			Password   string `json:"password"`
			RememberMe string `json:"remember-me"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		username = req.Username
		password = req.Password
		remember = req.RememberMe
	} else {
		username = ctx.FormValue("username")
		password = ctx.FormValue("password")
		remember = ctx.FormValue("remember-me")
	}

	// "Keep me signed in": whether the session's cookies outlive the
	// browser. Only "on" ticks it.
	kept := remember == "on"

	// Check if we're restoring from a login token (session restoration)
	restoredFromToken := false
	if username == "" && password == "" {
		var tokenKept bool
		username, password, _, tokenKept = ctx.GetLoginToken()
		restoredFromToken = username != "" && password != ""
		// A sign-in from the token has no box of its own: the token keeps
		// the one ticked or not at the password.
		if restoredFromToken {
			kept = tokenKept
		}
	}

	// Whitespace around a name the user gives is dropped, so that the limits
	// kept under the name and the session are the account's. A login token's
	// name is used as the token holds it.
	if !restoredFromToken {
		username = alps.TrimLoginName(username)
	}

	if len(username) > alps.MaxLoginNameBytes {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Login name too long"})
	}

	// A name with whitespace in it is refused for the name, before the limits
	// kept under it and the mail server are asked (see alps.CheckLoginName).
	// The code is the sign-in page's, to say so in the user's language. A
	// login token's name is refused below, where its password would be, which
	// clears the token.
	if !restoredFromToken {
		if err := alps.CheckLoginName(username); err != nil {
			ctx.Server.Logger().Slog().Warn("sign-in failed",
				"user", username,
				"ip", ctx.ClientIP(),
				"reason", "invalid name")
			return ctx.JSON(http.StatusBadRequest, map[string]string{
				"error": "Login name must not contain whitespace",
				"code":  "invalid_login_name",
			})
		}
	}

	// Check rate limiting before attempting login
	if ctx.Server.RateLimiter != nil {
		allowed, reason, retryAfter := ctx.Server.RateLimiter.CheckLoginAllowed(ctx.Request, username)
		if !allowed {
			ctx.Server.Logger().Slog().Warn("sign-in failed",
				"user", username,
				"ip", ctx.ClientIP(),
				"reason", "rate limited",
				"detail", reason)

			seconds := ctx.RetryAfter(retryAfter)

			body := map[string]interface{}{
				"error":       reason,
				"retry_after": seconds,
			}
			// The reason is English, for the log and for other clients. The
			// sign-in page says what a refusal is in its own language, and
			// the global limit is no excess of this user's attempts.
			if reason == alps.ReasonServerBusy {
				body["code"] = "server_busy"
			}
			return ctx.JSON(http.StatusTooManyRequests, body)
		}
	}

	if username != "" && password != "" {
		// Create session to validate credentials and check 2FA status
		var s *alps.Session
		var err error
		if restoredFromToken {
			s, err = ctx.RestoreLoginSession()
		} else {
			s, err = ctx.Server.Sessions.Put(username, password)
		}
		var authErr provider.AuthError
		refused := errors.As(err, &authErr)

		// Record login attempt for rate limiting (must happen regardless of
		// success/failure). Only a refusal of the credentials is a failed
		// one: an error, such as a mail server that cannot be reached, is an
		// attempt and no more (see RecordLoginError).
		if ctx.Server.RateLimiter != nil {
			if err != nil && !refused {
				ctx.Server.RateLimiter.RecordLoginError(ctx.Request)
			} else {
				ctx.Server.RateLimiter.RecordLoginAttempt(ctx.Request, username, err == nil)
			}
		}

		if err != nil {
			if refused {
				// Explicit restoration owns the expired browser's cookies,
				// just as middleware does on a protected request.
				if restoredFromToken && ctx.Session == nil {
					ctx.SetSession(nil)
					ctx.SetLoginToken("", "", false, false)
				}
				ctx.Server.Logger().Slog().Warn("sign-in failed",
					"user", username,
					"ip", ctx.ClientIP(),
					"reason", "bad credentials",
					"error", err.Error(),
					"agent", ctx.Request.UserAgent())
				return ctx.JSON(http.StatusUnauthorized, map[string]interface{}{"error": "Failed to login"})
			}
			// The password checked out, but the account holds as many
			// connections as the mail server allows: the user's other mail
			// apps, and other alps sessions. Answered with a code of its own,
			// so the page does not send the user to retype a password that
			// is right.
			var limited *provider.LimitError
			if errors.As(err, &limited) {
				ctx.Server.Logger().Slog().Warn("sign-in failed",
					"user", username,
					"ip", ctx.ClientIP(),
					"reason", "connection limit",
					"error", err.Error())
				return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "connection_limit"})
			}
			ctx.Server.Logger().Slog().Warn("sign-in failed",
				"user", username,
				"ip", ctx.ClientIP(),
				"reason", "error",
				"error", err.Error())
			return ctx.JSON(http.StatusServiceUnavailable, map[string]string{
				"error": "Mail service temporarily unavailable",
				"code":  "service_unavailable",
			})
		}

		// The second factor is asked for when the account has one, unless the
		// token that restored the session says it was given.
		enabled := s.Requires2FA() && !s.IsAuthenticated2FA()
		if enabled {
			if restoredFromToken && ctx.Session == nil {
				// Further requests must use the pending challenge, without
				// starting a second restore from the expired session cookie.
				ctx.SetSession(nil)
			}
			// 2FA required - store temporary session token and redirect to WebAuthn verification
			ctx.SetCookie(&http.Cookie{
				Name:     "alps_2fa_pending",
				Value:    s.Token(),
				Path:     "/",
				HttpOnly: true,
				SameSite: http.SameSiteStrictMode,
				Secure:   ctx.IsEffectiveHTTPS(),
				MaxAge:   300, // 5 minutes
			})

			// The box crosses the key with the pending session itself, so
			// the session issued once the key is given follows this
			// sign-in's box and no other.
			s.SetData(keptSignedInData, kept)

			ctx.Server.Logger().Slog().Info("sign-in awaits second factor",
				"user", username,
				"ip", ctx.ClientIP(),
				"session", s.ID())
			return ctx.JSON(http.StatusOK, secondFactorAwaited(ctx, s))
		}

		// No 2FA - proceed with normal login
		// Always create encrypted login token to enable session restoration after server restart
		// The token says whether 2FA was done. It used to say yes here, and
		// restored a session past a second factor turned on later.
		ctx.SetSessionLoginToken(s, kept, nil)

		// Set session cookie: persistent if "remember me" checked, browser session otherwise
		ctx.SetSessionWithExpiry(s, kept)

		ctx.Server.Logger().Slog().Info("sign-in",
			"user", username,
			"ip", ctx.ClientIP(),
			"session", s.ID(),
			"2fa", s.IsAuthenticated2FA(),
			"remember", kept,
			"restored", restoredFromToken,
			"agent", ctx.Request.UserAgent())
		return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
	}

	return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Missing credentials"})
}

func handleLogout(ctx *alps.Context) error {
	if ctx.Session != nil {
		ctx.Session.CloseWithReason("sign-out")
	}
	// Explicit sign-out clears browser state even if no live session could
	// be recovered, for example while the mail server is unavailable.
	ctx.SetSession(nil)
	ctx.SetLoginToken("", "", false, false)
	return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
}

// A conversation, keyed by EVERY member that lives in this mailbox.
//
// Reading through a long conversation means opening one member after another,
// and each open asked for the conversation again from scratch: the same THREAD,
// the same search through Sent, the same envelopes. They are one answer, so it
// is stored once per member and any of them is served from it. Dropped wherever
// the mailbox's listings are (see dropMailboxListings), which is every write
// that changes what the mailbox holds, every count change and every explicit
// refresh, and by a reply to one of its messages, which adds a member in Sent
// (handleComposeNew). And served only while each folder it holds messages of
// is held at the UIDVALIDITY they were read under (renumberedConversation).
func threadCacheKey(mailbox, uid string) string {
	return "thread:" + mailbox + ":" + uid
}

func handleGetThread(ctx *alps.Context) error {
	mboxName, uidStr, err := parseMboxAndUidStr(ctx.Param("mbox"), ctx.Param("uid"))
	if err != nil {
		return err
	}

	cache := ctx.Session.Cache()
	if cached, ok := cache.Get(threadCacheKey(mboxName, uidStr)); ok {
		if msgs, ok := cached.([]IMAPMessage); ok && !renumberedConversation(cache, msgs) {
			return ctx.JSON(http.StatusOK, map[string]interface{}{"Messages": msgs})
		}
	}

	// The UIDVALIDITY of each folder the conversation holds messages of, as
	// they are read.
	validities := make(map[string]uint32)
	var thread []provider.Message
	err = ctx.Session.DoMailWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		uid, parseErr := p.ParseMessageID(uidStr)
		if parseErr != nil {
			return parseErr
		}
		var threadErr error
		thread, threadErr = messageThreadWithProvider(p, mboxName, uid, listedThreadUIDs(p, cache, mboxName, uidStr))
		if threadErr == nil {
			validities[mboxName] = partUIDValidity(ctx, p, mboxName, 0)
		}
		return threadErr
	})
	if err != nil {
		return err
	}

	// Threading sees one mailbox at a time, and the replies a user sends are
	// not in the mailbox of the messages they answer. They are looked for in
	// Sent on the session's background connection, which selects Sent to
	// search it: the session's own keeps this mailbox selected, and the next
	// request for the folder on screen does not select it again. A failed look
	// is logged, and the thread is answered as it is.
	var sent []provider.Message
	var lookErr error
	err = ctx.Session.DoBackgroundMail(ctx.Request.Context(), func(p provider.MailProvider) error {
		sent, lookErr = sentOfConversation(p, mboxName, thread, cachedSentMailbox(cache))
		for _, m := range sent {
			if _, read := validities[m.Mailbox]; !read && lookErr == nil {
				validities[m.Mailbox] = partUIDValidity(ctx, p, m.Mailbox, 0)
			}
		}
		return lookErr
	})
	// Not the look's own failure but the connection's, or a request given up
	// on, whose look may still be running: answered as any other.
	if err != nil && (ctx.Request.Context().Err() != nil || lookErr == nil) {
		return err
	}
	conversation := thread
	if lookErr != nil {
		ctx.Server.Logger().Printf("looking in Sent for the conversation of %s/%s: %v", mboxName, uidStr, lookErr)
	} else {
		conversation = mergeConversation(thread, sent)
	}
	msgs := make([]IMAPMessage, len(conversation))
	for i, m := range conversation {
		msgs[i] = providerMessageToIMAP(m)
		msgs[i].UIDValidity = validities[msgs[i].Mailbox]
	}

	// A conversation without the user's replies, as the failed look left it,
	// is answered and not kept: kept, it went on without them once Sent could
	// be read again, until it was dropped.
	if lookErr != nil {
		return ctx.JSON(http.StatusOK, map[string]interface{}{
			"Messages": msgs,
		})
	}

	// Under the message asked for, and under every member of the conversation
	// that lives in this mailbox: reading a long conversation means opening one
	// member after another, and they are all this one answer.
	cache.Set(threadCacheKey(mboxName, uidStr), msgs)
	for _, m := range msgs {
		// Members from Sent are keyed under their own mailbox by the read that
		// asks for them there, which is a different conversation to assemble.
		if m.AlpsUID == "" || m.Mailbox != mboxName {
			continue
		}
		cache.Set(threadCacheKey(mboxName, m.AlpsUID), msgs)
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{
		"Messages": msgs,
	})
}

// renumberedConversation reports whether a conversation the session keeps
// holds a message read under another UIDVALIDITY than one the session now
// holds of its folder, and drops what the session holds of such a folder.
//
// The conversation is kept by UID, and a folder deleted and made again
// elsewhere gives its UIDs to other messages. A check for new mail or a
// listing that sees the new UIDVALIDITY drops the conversations with the
// folder's pages (dropRenumberedMailbox), but the folder list reads every
// folder's counts again without looking at what the session holds of each, and
// the conversation was then served as it was read: the reader showed the old
// folder's message beside the new one's body, which is read by its UID under
// the new UIDVALIDITY (handleGetPart).
//
// Which of the two is the newer is not known here, so everything the session
// holds of the folder by UID goes, its pages among them: a page read under the
// old UIDVALIDITY would give the conversation read again its old members
// (listedThreadUIDs). A message whose UIDVALIDITY was not known is not asked.
func renumberedConversation(cache *alps.Cache, msgs []IMAPMessage) bool {
	// Asked once a folder: a conversation's messages are of one or two.
	asked := make(map[string]uint32)
	renumbered := false
	for _, m := range msgs {
		if m.UIDValidity == 0 || m.Mailbox == "" || asked[m.Mailbox] == m.UIDValidity {
			continue
		}
		asked[m.Mailbox] = m.UIDValidity
		if renumberedSince(heldUIDValidities(cache, m.Mailbox), m.UIDValidity) {
			dropRenumberedMailbox(cache, m.Mailbox)
			renumbered = true
		}
	}
	return renumbered
}

// listedThreadUIDs answers which UIDs the conversation holds in this mailbox,
// from the listing pages this session has already read.
//
// A threaded listing carries every row's whole thread (ListMessages), so for a
// message the user clicked on a page they are looking at — which is nearly
// every open — the membership is known and no THREAD command is needed. The
// answer is as fresh as that page: a reply that landed since is missed, but it
// is missed by the row the user clicked as well, so the reader is shown the
// conversation it already had, not an older one.
//
// Nothing is claimed when the message is not on a cached page, and the caller
// then threads for it as before.
func listedThreadUIDs(p provider.MailProvider, cache *alps.Cache, mailbox, uidStr string) []provider.MessageID {
	for _, key := range cache.GetKeysWithPrefix("messages:" + mailbox + ":") {
		cached, ok := cache.Get(key)
		if !ok {
			continue
		}
		// Another folder's rows name its own messages, and their
		// conversations are its own.
		listing, ok := cached.(CachedMessages)
		if !ok || listing.Mailbox != mailbox {
			continue
		}
		for _, row := range listing.Messages {
			if !rowHoldsUID(row, uidStr) {
				continue
			}
			if len(row.ThreadUIDs) == 0 {
				return nil
			}
			uids := make([]provider.MessageID, 0, len(row.ThreadUIDs))
			for _, u := range row.ThreadUIDs {
				id, err := p.ParseMessageID(u)
				if err != nil {
					return nil
				}
				uids = append(uids, id)
			}
			return uids
		}
	}
	return nil
}

// rowHoldsUID: the row itself, or one of the messages behind it.
func rowHoldsUID(row provider.Message, uidStr string) bool {
	if row.ID != nil && row.ID.String() == uidStr {
		return true
	}
	for _, u := range row.ThreadUIDs {
		if u == uidStr {
			return true
		}
	}
	return false
}

// cachedSentMailbox names Sent from the mailbox list the session holds, so a
// conversation read does not LIST for it every time. Empty when the list is not
// cached, which leaves the provider to ask.
func cachedSentMailbox(cache *alps.Cache) string {
	cached, ok := cache.Get("mailboxes")
	if !ok {
		return ""
	}
	mailboxes, ok := cached.([]MailboxInfo)
	if !ok {
		return ""
	}
	for _, mbox := range mailboxes {
		if mbox.HasAttr("\\Sent") {
			return mbox.Name()
		}
	}
	for _, mbox := range mailboxes {
		if strings.EqualFold(mbox.Name(), "Sent") {
			return mbox.Name()
		}
	}
	return ""
}

// backgroundRequestHeader marks a request the browser makes on its own, which
// nobody waits for, such as a body a conversation reads ahead of the user.
const backgroundRequestHeader = "X-Alps-Background"

// doRequestMail runs f for the request ctx: on the session's background
// connection when the browser marked the request as one nobody waits for (see
// backgroundRequestHeader), so that what the user opens meanwhile does not
// wait behind it, and on the session's own connection otherwise.
func doRequestMail(ctx *alps.Context, f func(provider.MailProvider) error) error {
	if ctx.Request.Header.Get(backgroundRequestHeader) != "" {
		return ctx.Session.DoBackgroundMail(ctx.Request.Context(), f)
	}
	return ctx.Session.DoMailWithContext(ctx.Request.Context(), f)
}

func handleGetPart(ctx *alps.Context, raw bool) error {
	err := getPart(ctx, raw, "")
	if errors.Is(err, provider.ErrPartTooLarge) {
		return respondMessageTooLarge(ctx, err)
	}
	return err
}

// getPart is handleGetPart. insteadView is the view to open the message in,
// "html" or "text", when the one the reader asked for turned out to have
// nothing in it; empty otherwise.
func getPart(ctx *alps.Context, raw bool, insteadView string) error {
	mboxName, uidStr, err := parseMboxAndUidStr(ctx.Param("mbox"), ctx.Param("uid"))
	if err != nil {
		return err
	}
	// Confirm a browser-held part before reading the page, settings or body.
	var validity uint32
	if raw {
		validity, err = mailboxUIDValidity(ctx, mboxName)
		if err != nil {
			return err
		}
		if etag := rawPartETag(ctx, validity); etag != "" && etagListed(ctx.Request.Header.Get("If-None-Match"), etag) {
			setRawPartCaching(ctx.Response.Header(), etag)
			return ctx.NoContent(http.StatusNotModified)
		}
	}
	mbox, err := partMailbox(ctx, mboxName)
	if err != nil {
		return err
	}

	settings, err := readSettings(ctx)
	if err != nil {
		return err
	}

	partPathParam := ctx.QueryParam("part")
	partPath, err := parsePartPath(partPathParam)
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err)
	}

	// The reader's request names no part: the part to show is chosen here,
	// and its text goes back with the answer.
	reading := partPathParam == "" && !raw
	cache := ctx.Session.Cache()

	// The session's cache names a message by its id as a listing gave it,
	// which is the id the client sends, so the cache is asked before the id
	// is parsed. Parsing it waits for the session's IMAP connection, and an
	// answer the cache holds needs nothing from that connection.
	var uid provider.MessageID
	parseUID := func(p provider.MailProvider) error {
		if uid != nil {
			return nil
		}
		var err error
		uid, err = p.ParseMessageID(uidStr)
		return err
	}

	// The message's metadata, when this request had to read it from the
	// server. It carries the verdict and References that a listing row does
	// not.
	var tempMsg *IMAPMessage
	// The parts the body is put together from: the first is the one at
	// partPath, and the others are read with it. See IMAPMessage.body.
	var bodyParts []bodyPart
	var otherView []bodyPart
	preferHTML := true
	// The images an HTML body shows, read with it: see bodyImagesToRead.
	var bodyImages [][]int

	if reading {
		// The part is chosen from the message's structure, which the session
		// holds for every message a listing listed and every message opened
		// before, and which never changes under a UID. It was read from the
		// server before every open all the same, before the cache was looked
		// in, even for a message whose body the cache held.
		structure := cachedMessageRow(cache, mbox.Name(), uidStr, mbox.UIDValidity)
		if structure == nil {
			err = doRequestMail(ctx, func(p provider.MailProvider) error {
				if err := parseUID(p); err != nil {
					return err
				}
				meta, err := p.GetMessageMetadata(mbox.Name(), uid)
				if err != nil {
					return err
				}
				cacheMessageRow(cache, mbox.Name(), meta, mbox.UIDValidity)
				imapMsg := providerMessageToIMAP(*meta)
				tempMsg = &imapMsg
				return nil
			})
			if err != nil {
				return err
			}
			structure = tempMsg
		}

		// Determine preference: user setting overrides system default (true for HTML)
		if settings.PreferredView != "" {
			preferHTML = (settings.PreferredView == "html")
		}

		viewParam := ctx.QueryParam("view")
		if viewParam == "html" {
			preferHTML = true
		} else if viewParam == "text" {
			preferHTML = false
		}
		if insteadView != "" {
			preferHTML = insteadView == "html"
		}

		// Every part of the preferred view. A message with none of the kind
		// has the same parts in both.
		body := structure.body()
		bodyParts, otherView = body.view(preferHTML), body.view(!preferHTML)
		if len(bodyParts) > 0 {
			partPath = bodyParts[0].path
			if hasHTMLPart(bodyParts) && (preferHTML || !hasPlainPart(bodyParts)) {
				held := func(path []int) bool {
					_, ok := cache.Get(rawPartCacheKey(mbox.Name(), uidStr, path))
					return ok
				}
				bodyImages = bodyImagesToRead(structure, held, ctx.Server.Options.CacheMaxPartBytes())
			}
		}
	}
	// The body's other parts, and what is read of each.
	var restPaths [][]int
	if len(bodyParts) > 1 {
		for _, p := range bodyParts[1:] {
			restPaths = append(restPaths, p.path)
		}
	}
	restHeaders, restBodies := make([][]byte, len(restPaths)), make([][]byte, len(restPaths))

	var msg *IMAPMessage
	var headerData, bodyData []byte
	var partValidity uint32

	limitStr := ctx.QueryParam("limit")
	var limit int64
	if raw && limitStr != "" {
		parsedLimit, err := strconv.ParseInt(limitStr, 10, 64)
		if err == nil && parsedLimit > 0 {
			limit = parsedLimit
		}
	}

	// Build cache key for individual message (without allow-remote-resources since it doesn't affect IMAP data)
	msgCacheKey := partCacheKey(mbox.Name(), uidStr, partPath, limit)

	// A part cached with its body is served from the cache. The reader is also
	// shown the verdict and References, which a part cached by another read of
	// it (/raw) does not carry, so for the reader such a part is read again
	// unless this request has just read them.
	var cachedPart *CachedMessagePart
	var prevReaderPart *CachedMessagePart
	if cached, ok := cache.Get(msgCacheKey); ok {
		if cp, ok := cached.(CachedMessagePart); ok && cp.Message != nil && cp.HeaderData != nil && cp.BodyData != nil {
			if cp.ReaderFields {
				prevReaderPart = &cp
			}
			if (!reading || cp.ReaderFields || tempMsg != nil) && (!raw || cp.UIDValidity == validity && !cp.BinaryText) {
				cachedPart = &cp
			}
		}
	}
	// A message read before the folder was made again elsewhere is the old
	// folder's message, under a UID that may now name another. It can be all
	// the session holds of the folder from before: a folder only searched, or
	// a message opened from a link, has no page, a page may expire before a
	// message read from it, a refresh of another folder or a check that finds
	// new mail drops every status, and the folder list reads the statuses
	// again without comparing them. The list then showed the new message, and
	// opening it showed the old one. Held at another UIDVALIDITY than the
	// folder has now, the message goes, with everything else read from the
	// folder, and is read again.
	if cachedPart != nil && uidMoved(cachedPart.UIDValidity, mbox.UIDValidity) {
		ctx.Server.Logger().Debugf("Mailbox %s uidvalidity %d→%d since message %s was read — messages read from it dropped",
			mbox.Name(), cachedPart.UIDValidity, mbox.UIDValidity, uidStr)
		dropRenumberedMailbox(ctx.Session.Cache(), mbox.Name())
		cachedPart = nil
	}
	// A body of several parts is served from the cache only whole, all of it
	// read under one UIDVALIDITY.
	for i, path := range restPaths {
		if cachedPart == nil {
			break
		}
		cached, _ := cache.Get(rawPartCacheKey(mbox.Name(), uidStr, path))
		cp, ok := cached.(CachedMessagePart)
		if !ok || cp.HeaderData == nil || cp.BodyData == nil || cp.UIDValidity != cachedPart.UIDValidity {
			cachedPart = nil
			break
		}
		restHeaders[i], restBodies[i] = cp.HeaderData, cp.BodyData
	}
	if cachedPart != nil {
		imapMsg := providerMessageToIMAP(*cachedPart.Message)
		if tempMsg != nil {
			// Read from the server just now, where the cached part has the
			// flags of the read that cached it.
			imapMsg.Flags = tempMsg.Flags
			imapMsg.HasBimiPotential = tempMsg.HasBimiPotential
			imapMsg.HasBimiFailed = tempMsg.HasBimiFailed
			if len(imapMsg.References) == 0 && len(tempMsg.References) > 0 {
				imapMsg.References = tempMsg.References
			}
		}
		msg = &imapMsg
		headerData = cachedPart.HeaderData
		bodyData = cachedPart.BodyData
		partValidity = cachedPart.UIDValidity

		ctx.Server.Logger().Debugf("Cache HIT for message %s/%s part %v", mbox.Name(), uidStr, partPath)
	} else {
		var providerMsg *provider.Message
		// Read with the part: the body's other parts, then its images.
		also := slices.Concat(restPaths, bodyImages)
		var alsoHeaders, alsoBodies [][]byte
		err = doRequestMail(ctx, func(p provider.MailProvider) error {
			if err := parseUID(p); err != nil {
				return err
			}
			var err error
			switch {
			case raw:
				// For raw mode, don't parse - just get bytes. When the cached
				// structure already shows a text/* part, read BODY.PEEK directly
				// instead of trying BINARY.PEEK first.
				stored := len(partPath) == 0
				if !stored {
					if row := cachedMessageRow(cache, mbox.Name(), uidStr, mbox.UIDValidity); row != nil {
						if part := row.PartByPath(partPath); part != nil && part.IsText() {
							stored = true
						}
					}
				}
				fetchLimit := limit
				if fetchLimit <= 0 || fetchLimit > provider.MaxPartBytes {
					fetchLimit = provider.MaxPartBytes + 1
				}
				providerMsg, headerData, bodyData, err = downloadPartWithProvider(p, mbox.Name(), uid, partPath, fetchLimit, stored)
				if int64(len(bodyData)) > provider.MaxPartBytes {
					return provider.ErrPartTooLarge
				}
			case reading && (tempMsg == nil || readsPartsWith(p, also)):
				// The structure came from the cache: the verdict and the
				// References are read with the part, in the same FETCH. So
				// are the body's other parts and the images it shows, where
				// the provider can.
				providerMsg, headerData, bodyData, alsoHeaders, alsoBodies, err = readerPartWithProvider(p, mbox.Name(), uid, partPath, also)
			default:
				// The bytes, as for /raw: the answer is built from them, and
				// reading the part decoded failed on a charset or a transfer
				// encoding alps does not know, for a decoding nothing here
				// used. The text is decoded below, where one that cannot be
				// is left out of the answer.
				providerMsg, headerData, bodyData, err = p.GetMessagePartRaw(mbox.Name(), uid, partPath, provider.MaxReaderBytes+1)
			}
			if err != nil {
				return err
			}
			if !raw && len(bodyData) > provider.MaxReaderBytes {
				bodyData = nil
			}
			if len(alsoHeaders) < len(also) && len(restPaths) > 0 {
				// The provider reads one part at a time.
				alsoHeaders, alsoBodies, err = messagePartsWithProvider(p, mbox.Name(), uid, restPaths, provider.MaxReaderBytes-int64(len(bodyData)), true)
				if err != nil {
					return err
				}
			}

			partValidity = partUIDValidity(ctx, p, mbox.Name(), mbox.UIDValidity)

			readerFields := reading || tempMsg != nil
			if tempMsg != nil {
				providerMsg.BimiPotential = tempMsg.HasBimiPotential
				providerMsg.BimiFailed = tempMsg.HasBimiFailed
				if len(providerMsg.References) == 0 && len(tempMsg.References) > 0 {
					providerMsg.References = tempMsg.References
				}
			} else if prevReaderPart != nil && prevReaderPart.UIDValidity == partValidity {
				providerMsg.BimiPotential = prevReaderPart.Message.BimiPotential
				providerMsg.BimiFailed = prevReaderPart.Message.BimiFailed
				if len(providerMsg.References) == 0 && len(prevReaderPart.Message.References) > 0 {
					providerMsg.References = prevReaderPart.Message.References
				}
				readerFields = true
			}

			// Cache the raw bytes using provider type so we can recreate fresh
			// readers, unless the part is above the session cache's limit.
			if bodyData != nil && int64(len(headerData)+len(bodyData)) <= ctx.Server.Options.CacheMaxPartBytes() {
				cache.Set(msgCacheKey, CachedMessagePart{
					Message:      providerMsg,
					HeaderData:   headerData,
					BodyData:     bodyData,
					Mailbox:      mbox.Name(),
					ReaderFields: readerFields,
					BinaryText:   !raw && binaryTextPart(headerData),
					UIDValidity:  partValidity,
				})
				ctx.Server.Logger().Debugf("Cache MISS for message %s/%s part %v, fetched and cached", mbox.Name(), uidStr, partPath)
			} else {
				ctx.Server.Logger().Debugf("Cache MISS for message %s/%s part %v, fetched, %d bytes, too large to cache", mbox.Name(), uidStr, partPath, len(headerData)+len(bodyData))
			}
			// The body's other parts and its images, kept where /raw looks
			// for them: the page asks for each image as soon as it shows
			// the body.
			for i := range alsoHeaders {
				if alsoHeaders[i] == nil || alsoBodies[i] == nil ||
					int64(len(alsoHeaders[i])+len(alsoBodies[i])) > ctx.Server.Options.CacheMaxPartBytes() {
					continue
				}
				cache.Set(rawPartCacheKey(mbox.Name(), uidStr, also[i]), CachedMessagePart{
					Message:     providerMsg,
					HeaderData:  alsoHeaders[i],
					BodyData:    alsoBodies[i],
					Mailbox:     mbox.Name(),
					BinaryText:  binaryTextPart(alsoHeaders[i]),
					UIDValidity: partValidity,
				})
			}
			copy(restHeaders, alsoHeaders)
			copy(restBodies, alsoBodies)
			return nil
		})
		if err != nil {
			return err
		}

		// Convert provider message to IMAP message for display
		imapMsg := providerMessageToIMAP(*providerMsg)
		msg = &imapMsg
	}

	// Note: We no longer need selected mailbox info from IMAP
	// The provider abstraction doesn't expose this, and we use standard flags below

	if raw {
		etag := rawPartETag(ctx, partValidity)
		// For raw mode, work directly with headerData and bodyData bytes
		// Parse the MIME header
		h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerData)))
		if err != nil {
			return fmt.Errorf("failed to read part header: %v", err)
		}

		if len(partPath) == 0 {
			// Full message download — serve as RFC822 (.eml)
			mimeType := "message/rfc822"
			if ctx.QueryParam("plain") == "1" {
				mimeType = "text/plain"
			}
			subject := msg.Envelope.Subject
			if subject == "" {
				subject = fmt.Sprintf("message_%s", msg.AlpsUID)
			}
			cleanSubject := strings.Map(func(r rune) rune {
				if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '_' || r == '-' || r == '.' {
					return r
				}
				return '_'
			}, subject)
			for strings.Contains(cleanSubject, "__") {
				cleanSubject = strings.ReplaceAll(cleanSubject, "__", "_")
			}
			cleanSubject = strings.Trim(cleanSubject, "_")
			if len(cleanSubject) > 100 {
				cleanSubject = cleanSubject[:100]
			}
			if cleanSubject == "" {
				cleanSubject = "message"
			}
			filename := cleanSubject + ".eml"

			ctx.Response.Header().Set("Content-Type", mimeType)
			ctx.Response.Header().Set("Content-Length", fmt.Sprintf("%d", len(headerData)+len(bodyData)))
			setRawPartCaching(ctx.Response.Header(), etag)

			dispParams := map[string]string{"filename": filename}
			ctx.Response.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", dispParams))

			ctx.Response.WriteHeader(http.StatusOK)
			if _, err := ctx.Response.Write(headerData); err != nil {
				return err
			}
			_, err := ctx.Response.Write(bodyData)
			return err
		}

		// Downloads undo only Content-Transfer-Encoding. Text consumers opt
		// into the server's MIME charset decoder: browser TextDecoder does
		// not support every mail charset or the same UTF-16 BOM semantics.
		msgHeader := message.Header{Header: h}
		mimeType, mimeParams, _ := msgHeader.ContentType()
		if mimeType == "" {
			mimeType = "application/octet-stream"
		}
		renderText := ctx.QueryParam("text") == "1" && strings.HasPrefix(mimeType, "text/")
		var transferOnly textproto.Header
		transferOnly.Set("Content-Transfer-Encoding", h.Get("Content-Transfer-Encoding"))
		if renderText {
			transferOnly.Set("Content-Type", h.Get("Content-Type"))
		}
		stored := bytes.NewReader(bodyData)
		entity, err := message.New(message.Header{Header: transferOnly}, stored)
		// Unknown charsets or transfer encodings leave the bytes as far as
		// they could be decoded, as for the reader's fallback.
		if err != nil && !message.IsUnknownEncoding(err) && !message.IsUnknownCharset(err) {
			return fmt.Errorf("failed to create message reader: %v", err)
		}
		charset := mimeParams["charset"]
		if renderText && !message.IsUnknownCharset(err) {
			charset = "utf-8"
		}

		// Check transformed files before committing a 200, then stream the
		// same decode to the client without keeping a second file in memory.
		length := int64(len(bodyData))
		if entity.Body != stored {
			length, err = io.Copy(io.Discard, entity.Body)
			if err != nil {
				return fmt.Errorf("failed to decode message body: %w", err)
			}
			entity, err = message.New(message.Header{Header: transferOnly}, bytes.NewReader(bodyData))
			if err != nil && !message.IsUnknownEncoding(err) && !message.IsUnknownCharset(err) {
				return err
			}
		}

		responseType := mimeType
		if charset != "" {
			responseType = mime.FormatMediaType(mimeType, map[string]string{"charset": charset})
		}
		ctx.Response.Header().Set("Content-Type", responseType)
		ctx.Response.Header().Set("Content-Length", strconv.FormatInt(length, 10))
		setRawPartCaching(ctx.Response.Header(), etag)

		// Get filename from Content-Disposition or Content-Type params
		disp, dispParams, _ := msgHeader.ContentDisposition()
		filename := dispParams["filename"]
		if filename == "" {
			_, ctParams, _ := msgHeader.ContentType()
			filename = ctParams["name"]
		}

		// Serve as attachment download (be careful not to serve text/html inline)
		if !strings.HasPrefix(strings.ToLower(mimeType), "text/plain") || strings.EqualFold(disp, "attachment") {
			attParams := make(map[string]string)
			if filename != "" {
				attParams["filename"] = filename
			}
			ctx.Response.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", attParams))
		}

		ctx.Response.WriteHeader(http.StatusOK)
		_, err = io.Copy(ctx.Response, entity.Body)
		return err
	}

	// Use standard IMAP flags
	standardFlags := []imap.Flag{
		imap.FlagSeen,
		imap.FlagAnswered,
		imap.FlagFlagged,
		imap.FlagDeleted,
		imap.FlagDraft,
	}
	flags := make(map[imap.Flag]bool)
	for _, f := range standardFlags {
		flags[f] = msg.HasFlag(f)
	}
	partNode := msg.PartByPath(partPath)
	if partNode != nil && !partNode.IsText() {
		partNode = nil
	}

	// The part's text, which the reader used to ask for again with /raw: a
	// second request, and a second wait for the session's IMAP connection,
	// for bytes this one already holds. A text that cannot be decoded is left
	// out, and the reader asks /raw for it as before.
	var body *string
	// Parts of the body that could not be read, by path. They are listed as
	// attachments.
	unread := map[string]bool{}
	switch {
	case partNode == nil:
	case len(bodyParts) > 1:
		segments := make([]bodySegment, 0, len(bodyParts))
		headers := append([][]byte{headerData}, restHeaders...)
		bodies := append([][]byte{bodyData}, restBodies...)
		remaining := int64(provider.MaxReaderBytes)
		for i, p := range bodyParts {
			text, ok := segmentText(headers[i], bodies[i], remaining)
			if !ok {
				ctx.Server.Logger().Debugf("Message %s/%s part %v left out of the body: it could not be read", mbox.Name(), uidStr, p.path)
				unread[formatPartPath(p.path)] = true
				continue
			}
			remaining -= int64(len(text))
			segments = append(segments, bodySegment{text: text, html: p.html})
		}
		text, isHTML := joinBody(segments, preferHTML)
		body = &text
		partNode.MIMEType = "text/plain"
		if isHTML {
			partNode.MIMEType = "text/html"
		}
	default:
		if text, err := partText(headerData, bodyData); err == nil {
			body = &text
		} else if errors.Is(err, provider.ErrPartTooLarge) {
			unread[formatPartPath(partPath)] = true
			body = new(string) // An omitted Body would ask /raw for the same text.
		} else {
			ctx.Server.Logger().Debugf("Message %s/%s part %v sent without its text: %v", mbox.Name(), uidStr, partPath, err)
		}
	}
	isHTML := partNode != nil && strings.EqualFold(partNode.MIMEType, "text/html")
	blank := body == nil || blankSegment(bodySegment{text: *body, html: isHTML})

	// Some programs send an empty version of a message beside the one with
	// its text. The reader is given the one that says something.
	if reading && insteadView == "" && body != nil && blank && !sameBodyParts(bodyParts, otherView) {
		if preferHTML {
			return getPart(ctx, raw, "text")
		}
		return getPart(ctx, raw, "html")
	}

	// A multipart whose boundary is not in it has a text and no part: it is
	// answered with none, or with one that is empty.
	hasText := hasPlainPart(msg.body().text)
	if reading && blank && partlessMultipart(msg.BodyStructure) {
		text, err := undividedText(ctx, mbox.Name(), uidStr)
		if err != nil {
			return err
		}
		if text != "" {
			body, isHTML = &text, false
			partNode = &IMAPPartNode{Path: []int{1}, MIMEType: "text/plain", Message: msg}
			hasText = true
		}
	}

	// An image marked as part of an HTML body that the body does not show is
	// listed: Apple Mail gives a photo between two texts a Content-ID that
	// neither of them names. The text view has the HTML one to show it in.
	var named func(id string) bool
	if reading && body != nil && (isHTML || insteadView != "") {
		named = idsNamedIn(bodySegment{text: *body, html: isHTML})
	}

	// The folder list is not sent: the listing sends it, and the reader
	// never read it here.
	answer := map[string]interface{}{
		"Message": msg,
		"Part":    partNode,

		"Flags":       flags,
		"Attachments": msg.attachments(unread, named),
		"HasHTML":     hasHTMLPart(msg.body().html),
		"HasText":     hasText,
	}
	if body != nil {
		answer["Body"] = *body
	}
	return ctx.JSON(http.StatusOK, answer)
}

// partlessMultipart reports whether a message is a multipart with no more
// than one part, and that one a text of nothing: what servers make of one
// whose boundary is not found in it. RFC 3501 has no way to write a multipart
// of no parts, so some answer an empty text for it.
func partlessMultipart(structure imap.BodyStructure) bool {
	root, ok := structure.(*imap.BodyStructureMultiPart)
	if !ok || len(root.Children) > 1 {
		return false
	}
	if len(root.Children) == 0 {
		return true
	}
	only, ok := root.Children[0].(*imap.BodyStructureSinglePart)
	return ok && strings.EqualFold(only.MediaType(), "text/plain") && shownInline(only.Disposition())
}

// undividedText is the text of a multipart whose boundary is not found in it,
// as it is stored. It is empty for one that has its boundary, and so a part,
// and for one too large to be a text somebody wrote.
func undividedText(ctx *alps.Context, mailbox, uid string) (string, error) {
	var headerData, bodyData []byte
	err := doRequestMail(ctx, func(p provider.MailProvider) error {
		id, err := p.ParseMessageID(uid)
		if err != nil {
			return err
		}
		_, headerData, bodyData, err = p.GetMessagePartRaw(mailbox, id, nil, maxUndividedText+1)
		return err
	})
	if err != nil {
		return "", err
	}
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerData)))
	if err != nil || len(bodyData) > maxUndividedText || blankText(string(bodyData)) {
		return "", nil
	}
	header := message.Header{Header: h}
	_, params, _ := header.ContentType()
	if boundary := params["boundary"]; boundary != "" && bytes.Contains(bodyData, []byte("--"+boundary)) {
		return "", nil
	}
	return strings.ToValidUTF8(string(bodyData), "\uFFFD"), nil
}

const maxUndividedText = 1 << 20

// partCacheKey is where the session cache keeps a part of a message as a
// request reads it: the reader's request for a body part and /raw's for the
// same part share one entry.
func partCacheKey(mailbox, uid string, partPath []int, limit int64) string {
	return fmt.Sprintf("message:%s:%s:%v:limit%d", mailbox, uid, partPath, limit)
}

// rawPartCacheKey is where /raw finds a part read whole.
func rawPartCacheKey(mailbox, uid string, partPath []int) string {
	return partCacheKey(mailbox, uid, partPath, 0)
}

// bodyImagesToRead are the images an HTML body may show by Content-ID, to
// read in the FETCH that reads the body. The page asks /raw for each as soon
// as it shows the body, and each was a request and a FETCH of its own, one
// after another on the session's connection, each asking again for the
// message's envelope and structure.
//
// What the body then waits for is bounded by limit, the part cache's: an
// image is read with it only while it, and those before it all told, come
// within the limit, which would not keep a larger one anyway. An image the
// cache already holds (held) is not read again; one left out is read when
// the page asks for it, as before.
func bodyImagesToRead(msg *IMAPMessage, held func(path []int) bool, limit int64) [][]int {
	if msg == nil || msg.BodyStructure == nil {
		return nil
	}
	var paths [][]int
	var total int64
	msg.BodyStructure.Walk(func(path []int, part imap.BodyStructure) bool {
		single, ok := part.(*imap.BodyStructureSinglePart)
		if !ok || single.ID == "" || !strings.EqualFold(single.Type, "image") {
			return true
		}
		if size := int64(single.Size); len(paths) < maxBodyParts && total+size <= limit && !held(path) {
			total += size
			paths = append(paths, append([]int(nil), path...))
		}
		return true
	})
	return paths
}

// partText is a part's body for the reader: the transfer encoding undone,
// and a text in a charset alps knows converted to UTF-8.
func partText(headerData, bodyData []byte) (string, error) {
	if bodyData == nil || len(bodyData) > provider.MaxReaderBytes {
		return "", provider.ErrPartTooLarge
	}
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerData)))
	if err != nil {
		return "", fmt.Errorf("failed to read part header: %v", err)
	}
	entity, err := message.New(message.Header{Header: h}, bytes.NewReader(bodyData))
	if err != nil {
		return "", fmt.Errorf("failed to create message reader: %v", err)
	}
	text, err := io.ReadAll(io.LimitReader(entity.Body, provider.MaxReaderBytes+1))
	if len(text) > provider.MaxReaderBytes {
		return "", provider.ErrPartTooLarge
	}
	if err != nil {
		return "", fmt.Errorf("failed to decode message body: %v", err)
	}
	return string(text), nil
}

// cachedMessageRow returns the message's own entry in the session cache,
// which a listing writes for each row it lists (handleGetMailbox), when it
// holds the message's structure to choose the part to show from.
func cachedMessageRow(cache *alps.Cache, mailbox, uid string, validity uint32) *IMAPMessage {
	cached, ok := cache.Get(fmt.Sprintf("message:%s:%s:[]", mailbox, uid))
	if !ok {
		return nil
	}
	row, ok := cached.(CachedMessagePart)
	if !ok || row.Message == nil {
		return nil
	}
	if uidMoved(row.UIDValidity, validity) {
		dropRenumberedMailbox(cache, mailbox)
		return nil
	}
	msg := providerMessageToIMAP(*row.Message)
	if msg.BodyStructure == nil {
		return nil
	}
	return &msg
}

// partMailbox is the mailbox a part is read from, for its name and the
// UIDVALIDITY the session's cache is asked under. Every record the session
// holds of it agreeing (its counts, its pages, the validator a read of a part
// left), the UIDVALIDITY is taken from them. It was asked of the server
// first, with the folder list, which cost a STATUS before a body the session
// held could be served once the counts had gone, as a check that finds new
// mail or a write drops them; and the counts were all it was read for. A
// mailbox the session holds nothing of, or two values of, is read as before.
func partMailbox(ctx *alps.Context, name string) (*MailboxStatus, error) {
	if name != allMailboxes {
		if validity := agreedUIDValidity(ctx.Session.Cache(), name); validity != 0 {
			return &MailboxStatus{StatusData: &imap.StatusData{Mailbox: name, UIDValidity: validity}}, nil
		}
	}
	ibase, err := getBaseMailboxData(ctx)
	if err != nil {
		return nil, err
	}
	if ibase.Mailbox == nil {
		return nil, alps.NewHTTPError(http.StatusNotFound, "Mailbox not found")
	}
	return ibase.Mailbox, nil
}

// agreedUIDValidity is the UIDVALIDITY every record the session holds of a
// mailbox agrees on (see heldUIDValidities), or 0 when it holds none or they
// disagree.
func agreedUIDValidity(cache *alps.Cache, mailbox string) uint32 {
	held := heldUIDValidities(cache, mailbox)
	if len(held) == 0 {
		return 0
	}
	for _, validity := range held[1:] {
		if validity != held[0] {
			return 0
		}
	}
	return held[0]
}

// cacheMessageRow keeps the metadata of a message opened without a listing
// in the entry a listing would have written, so that it opens from the cache
// next time as a listed one does. Flag changes keep that entry current
// (applyFlagsToCache).
func cacheMessageRow(cache *alps.Cache, mailbox string, msg *provider.Message, validity uint32) {
	if msg == nil || msg.ID == nil {
		return
	}
	cache.Set(fmt.Sprintf("message:%s:%s:[]", mailbox, msg.ID.String()), CachedMessagePart{Message: msg, Mailbox: mailbox, UIDValidity: validity})
}

type messagePath struct {
	Mailbox string
	Uid     string
}

// The largest body POST /messages will read. Attachments do not travel in it —
// they are uploaded separately to /attachments and referenced here by UUID — so
// this bounds message text, HTML and headers, where 32 MiB is already far more
// than any real message. An encrypted message is the exception: the images of
// its body are inside its text, at 1.9 times their size, so about 17 MiB of
// them fit. The number matches the one Context.FormParams passes to
// ParseMultipartForm, which is an in-MEMORY threshold rather than a limit: above
// it Go streams to a temp file and keeps going, so without this the intent
// expressed there was not actually enforced anywhere.
const maxComposeBodyBytes = 32 << 20

// errDraftMaybeStored answers a draft save whose draft may be in Drafts
// already: see storeOnce.
var errDraftMaybeStored = errors.New("the draft was stored, but the connection failed before the mail server said so: save it again")

// storeOnce runs store, the APPEND of the message whose Message-ID is
// messageID into the mailbox of type t, unless one has gone out before, as
// *tried says, on a connection that then failed. The server may have stored
// the message before the connection failed, and its answer was lost: stored
// again, the mailbox would hold it twice. So the mailbox is looked in first, by the
// Message-ID. A copy there, other than except, names its mailbox in held.
// An empty search cannot rule out the old APPEND still committing on another
// connection. Only a failure marked ErrAppendNotStarted permits another try.
func storeOnce(p provider.MailProvider, tried *bool, t provider.MailboxType, messageID string, except *messagePath, store func() error) (held string, err error) {
	if *tried {
		held, err := heldByMessageID(p, t, messageID, except)
		if err != nil || held != "" {
			return held, err
		}
		return "", fmt.Errorf("the previous APPEND may still complete: it is not stored again")
	}
	*tried = true
	err = store()
	if errors.Is(err, provider.ErrAppendNotStarted) {
		*tried = false
	}
	return "", err
}

// heldByMessageID answers the name of the mailbox of type t when it holds a
// message whose Message-ID is id, other than except, and "" when it does not.
// An absent mailbox holds nothing. A failed lookup cannot establish that.
func heldByMessageID(p provider.MailProvider, t provider.MailboxType, id string, except *messagePath) (string, error) {
	want := provider.MessageIDs(id)
	finder, ok := p.(provider.ReferenceFinder)
	if !ok || len(want) == 0 {
		// Nothing to look by: the copy may be there.
		return "", fmt.Errorf("the message may have been stored before the connection failed, and is not stored again")
	}
	mbox, err := p.FindMailboxByType(t)
	if err != nil {
		return "", fmt.Errorf("unable to verify the previous APPEND: %w", err)
	}
	if mbox == nil {
		return "", nil
	}
	found, err := finder.FindByReferences(mbox.Name, want)
	if err != nil {
		return "", err
	}
	for _, m := range found {
		if except != nil && except.Mailbox == mbox.Name && m.ID != nil && m.ID.String() == except.Uid {
			continue
		}
		if own := ownMessageIDs(m); len(own) > 0 && own[0] == want[0] {
			return mbox.Name, nil
		}
	}
	return "", nil
}

// deleteDraft removes the draft a save or a send replaces, when there is one.
// One already gone counts as removed.
func deleteDraft(p provider.MailProvider, draft *messagePath) error {
	if draft == nil {
		return nil
	}
	id, err := p.ParseMessageID(draft.Uid)
	if err != nil {
		return err
	}
	return deleteMessagesWithProvider(p, draft.Mailbox, []provider.MessageID{id})
}

// A mail callback may outlive its HTTP request. Forget its affected copies
// when it finishes too, including copies read after the request was canceled.
// This is cache-only: the callback still owns the mail connection, so it must
// not call invalidateMailboxCache and try to acquire that connection again.
func forgetAppendOutcome(cache *alps.Cache, mailbox string, attempted bool, draft *messagePath) {
	if mailbox != "" {
		dropMailboxListings(cache, mailbox)
	} else if attempted {
		cache.Clear()
	}
	if draft != nil {
		dropMailboxListings(cache, draft.Mailbox)
		forgetMessages(cache, draft.Mailbox, draft.Uid)
	}
}

// A new image has its own ID before the upload finishes, so the editor
// can insert it at the caret and keep that ID through saves and retries.
var inlineUploadID = regexp.MustCompile(`^[a-zA-Z0-9-]{1,64}@alps$`)

var inlineImageTypes = map[string]bool{
	"image/png":  true,
	"image/jpeg": true,
	"image/gif":  true,
	"image/webp": true,
	"image/avif": true,
	"image/bmp":  true,
}

// parseComposeForm reads the whole form of a message, multipart as the browser
// posts it or URL-encoded.
func parseComposeForm(r *http.Request) error {
	if err := r.ParseForm(); err != nil {
		return err
	}
	if err := r.ParseMultipartForm(maxComposeBodyBytes); err != nil && !errors.Is(err, http.ErrNotMultipart) {
		return err
	}
	return nil
}

// refuseComposeForm answers a message whose form did not arrive whole, with
// the statuses an upload is refused with (see handleComposeAttachment).
func refuseComposeForm(ctx *alps.Context, err error) error {
	if alps.ErrBodyTooLarge(err) || errors.Is(err, multipart.ErrMessageTooLarge) {
		return respondMessageTooLarge(ctx, err)
	}
	ctx.Logger().Errorf("message form: %v", err)
	var timeout net.Error
	if errors.As(err, &timeout) && timeout.Timeout() {
		return ctx.JSON(http.StatusRequestTimeout, map[string]string{"error": "The message took too long to upload. Try again.", "code": "upload_timed_out"})
	}
	return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid request", "code": "invalid_request"})
}

func handleComposeNew(ctx *alps.Context) error {
	// The composer belongs to a login, independently of its From address.
	// Check it before taking uploads, reading draft UIDs or doing mail work.
	account, err := url.PathUnescape(ctx.Request.Header.Get("X-Alps-Account"))
	if err != nil || account == "" || account != ctx.Session.Username() {
		return ctx.JSON(http.StatusConflict, map[string]string{
			"code": "account_changed", "error": "Account changed. Reopen the original account to continue.",
		})
	}

	ctx.Request.Body = ctx.MaxBytesReader(maxComposeBodyBytes)
	// Before the first FormValue, which parses the form too, and says nothing
	// when it cannot: every field then reads as empty, save_as_draft among
	// them, and the message went on to be sent, to nobody.
	if err := parseComposeForm(ctx.Request); err != nil {
		return refuseComposeForm(ctx, err)
	}
	defer func() {
		if ctx.Request.MultipartForm != nil {
			_ = ctx.Request.MultipartForm.RemoveAll()
		}
	}()

	saveAsDraft := ctx.FormValue("save_as_draft") != ""
	// A draft is saved as the user types, several megabytes of it with its
	// attachments, and what they open meanwhile does not wait for it: a save
	// does its mail work on the session's background connection.
	doMail := ctx.Session.DoMailWithContext
	if saveAsDraft {
		doMail = ctx.Session.DoBackgroundMail
	}

	// The composer names a bare address. The server writes the From header.
	fromAddr, alternateSender, err := senderFor(ctx, ctx.FormValue("from"))
	if errors.Is(err, errNoOwnAddress) && saveAsDraft {
		// Only a message that is sent needs a sender. The draft is stored
		// without one, rather than what the user wrote not at all.
		fromAddr, err = "", nil
	}
	if errors.Is(err, errSenderNotAllowed) || errors.Is(err, errNoOwnAddress) {
		return refuseSender(ctx, err)
	} else if err != nil {
		return err
	}

	// A field that does not read as addresses is refused here, for what it
	// is, rather than as a failure to send or to store the draft. A Bcc that
	// does not read so is refused only when the message is sent: a draft is
	// still saved, with each Bcc entry that does read. Saved without the
	// field, it lost every Bcc recipient over one that did not, the ones
	// written correctly too.
	recipients := map[string][]string{}
	for _, field := range []string{"to", "cc", "bcc"} {
		list, err := parseAddressList(ctx.FormValue(field))
		if err != nil && saveAsDraft && field == "bcc" {
			list, err = readableAddresses(ctx.FormValue(field)), nil
		}
		if err != nil {
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": fmt.Sprintf("invalid %s address: %v", field, err)})
		}
		recipients[field] = list
	}

	msg := &OutgoingMessage{
		From:       fromAddr,
		To:         recipients["to"],
		Cc:         recipients["cc"],
		Bcc:        recipients["bcc"],
		Subject:    ctx.FormValue("subject"),
		Text:       ctx.FormValue("text"),
		HTML:       ctx.FormValue("html"),
		InReplyTo:  ctx.FormValue("in_reply_to"),
		References: ctx.FormValue("references"),
		ReplyTo:    ctx.FormValue("reply_to"),
		MessageID:  ctx.FormValue("message_id"),
		PGPMIME:    ctx.FormValue("pgp_mime") != "",
	}

	if _, err := replyToAddress(msg.ReplyTo); err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	if msg.MessageID == "" {
		var hdr mail.Header
		hdr.GenerateMessageID()
		mid, _ := hdr.MessageID()
		msg.MessageID = "<" + mid + ">"
	}

	// Where each of msg.Attachments comes from, in the same order: the upload
	// or the earlier part the composer named it by. A draft save answers with
	// it, so the composer can tell which stored part each of its entries became.
	var sources []map[string]string
	attachmentBudget := ctx.Session.KnownAttachmentSizeLimit()
	if raw := ctx.FormValue("signature_images"); raw != "" {
		images, err := signatureImages(raw, msg.HTML)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
		for _, image := range images {
			attachmentBudget -= int64(len(image.Body))
			msg.Attachments = append(msg.Attachments, image)
			sources = append(sources, map[string]string{"signatureCID": image.CID})
		}
	}

	// Every id the session does not hold (it ended, or the attachment budget
	// let the upload go) is refused before anything is taken, all of them
	// named, so the composer can ask for those files again and save the rest.
	var ids, missing []string
	for _, uuid := range strings.Split(ctx.FormValue("attachment-uuids"), ",") {
		uuid = strings.TrimSpace(uuid)
		if uuid == "" {
			continue
		}
		if ctx.Session.GetAttachment(uuid) == nil {
			missing = append(missing, uuid)
			continue
		}
		ids = append(ids, uuid)
	}
	refuseMissing := func(missing []string) error {
		return ctx.JSON(http.StatusConflict, map[string]interface{}{
			"error":               "unable to retrieve message attachment " + strings.Join(missing, ", "),
			"missing_attachments": missing,
		})
	}
	if len(missing) > 0 {
		return refuseMissing(missing)
	}

	// Then the uploads are the request's: taken out of the session, so that
	// nothing else removes their files while the message is written (the
	// user's Remove, the session's end, room made for another upload). Once
	// the message holds them they are removed; otherwise they are given back,
	// for the next try. They used to be removed when the request ended,
	// whether the message was stored or not.
	type takenUpload struct {
		uuid       string
		attachment *alps.Attachment
	}
	var taken []takenUpload
	inMessage := false
	defer func() {
		for _, u := range taken {
			if inMessage {
				u.attachment.Remove()
			} else {
				ctx.Session.ReturnAttachment(u.uuid, u.attachment)
			}
		}
	}()
	for _, uuid := range ids {
		attachment := ctx.Session.PopAttachment(uuid)
		if attachment == nil {
			// Removed since the pass above.
			return refuseMissing([]string{uuid})
		}
		taken = append(taken, takenUpload{uuid, attachment})
		attachmentBudget -= attachment.File.Size
		part := &formAttachment{FileHeader: attachment.File, CID: ctx.FormValue("inline_upload_" + uuid)}
		if part.CID != "" {
			t, _ := part.MIMEType()
			if msg.HTML == "" || !inlineUploadID.MatchString(part.CID) || !inlineImageTypes[strings.ToLower(t)] {
				return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "invalid inline image"})
			}
		}
		msg.Attachments = append(msg.Attachments, part)
		sources = append(sources, map[string]string{"uuid": uuid})
	}

	var draftPath *messagePath
	if draftMbox := ctx.FormValue("draft_mailbox"); draftMbox != "" {
		if draftUidStr := ctx.FormValue("draft_uid"); draftUidStr != "" {
			draftPath = &messagePath{Mailbox: draftMbox, Uid: draftUidStr}
		}
	}

	var inReplyToPath *messagePath
	if replyMbox := ctx.FormValue("reply_mailbox"); replyMbox != "" {
		if replyUidStr := ctx.FormValue("reply_uid"); replyUidStr != "" {
			inReplyToPath = &messagePath{Mailbox: replyMbox, Uid: replyUidStr}
		}
	}

	// The message a reply or forward quotes, whose parts it carries. A forward
	// answers nothing, so without this its parts had nowhere to come from and
	// were dropped without a word: the chips on screen, the file not sent.
	var quotedPath *messagePath
	if sourceMbox := ctx.FormValue("source_mailbox"); sourceMbox != "" {
		if sourceUidStr := ctx.FormValue("source_uid"); sourceUidStr != "" {
			quotedPath = &messagePath{Mailbox: sourceMbox, Uid: sourceUidStr}
		}
	}

	if attachmentBudget < 0 {
		return respondMessageTooLarge(ctx, errMessageTooLarge)
	}
	// Count each path once, in first occurrence order, including alternate
	// spellings such as 02 and 2. Bound the size of the FETCH command too.
	var prevAttachments []string
	var partPaths [][]int
	seenParts := make(map[string]bool)
	for raw := range strings.SplitSeq(ctx.FormValue("prev_attachments"), ",") {
		raw = strings.TrimSpace(raw)
		if raw == "" {
			continue
		}
		if len(raw) > 256 {
			return alps.NewHTTPError(http.StatusBadRequest, "invalid part path")
		}
		path, err := parsePartPath(raw)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, "invalid part path")
		}
		key := formatPartPath(path)
		if seenParts[key] {
			continue
		}
		if len(partPaths) >= 256 {
			return respondMessageTooLarge(ctx, errMessageTooLarge)
		}
		seenParts[key] = true
		prevAttachments = append(prevAttachments, key)
		partPaths = append(partPaths, path)
	}

	// The parts among them the body shows, by Content-ID: the composer names
	// the ones its quote shows, whatever their disposition, as Outlook and
	// Apple Mail file their inline images as attachments.
	shownInline := map[string]bool{}
	for _, p := range strings.Split(ctx.FormValue("inline_attachments"), ",") {
		if p = strings.TrimSpace(p); p != "" {
			shownInline[p] = true
		}
	}

	if len(prevAttachments) > 0 {
		// A saved draft holds every part the composer carries, renumbered, so
		// once there is one the parts are read from it.
		var sourcePath *messagePath
		switch {
		case draftPath != nil:
			sourcePath = draftPath
		case quotedPath != nil:
			sourcePath = quotedPath
		case inReplyToPath != nil:
			sourcePath = inReplyToPath
		}
		if sourcePath == nil {
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "attachments name a message part, but no message to take it from"})
		}

		err := doMail(ctx.Request.Context(), func(p provider.MailProvider) error {
			// Added only after every part is read, so a retry never duplicates them.
			var parts []Attachment
			var partSources []map[string]string
			parsedUid, err := p.ParseMessageID(sourcePath.Uid)
			if err != nil {
				return fmt.Errorf("invalid UID: %v", err)
			}
			// Limit the stored representation before decoding. Allow for
			// transfer encoding, then charge the actual decoded sizes below.
			remaining := attachmentBudget
			storedLimit := min(remaining, provider.MaxPartBytes)*3 + (64 << 10)
			headers, bodies, err := messagePartsWithProvider(p, sourcePath.Mailbox, parsedUid, partPaths, storedLimit, false)
			if err != nil {
				return fmt.Errorf("failed to fetch attachments: %w", err)
			}
			for i, pathStr := range prevAttachments {
				partPath := partPaths[i]
				h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headers[i])))
				if err != nil {
					return fmt.Errorf("failed to read the header of attachment %s: %v", pathStr, err)
				}
				header := message.Header{Header: h}

				mimeType, params, _ := header.ContentType()
				disposition, dispParams, _ := header.ContentDisposition()
				filename := dispParams["filename"]
				if filename == "" {
					filename = params["name"]
				}
				if mimeType == "" {
					mimeType = "application/octet-stream"
				}
				contentID := strings.Trim(strings.TrimSpace(header.Get("Content-Id")), "<>")

				// The part keeps its Content-Type parameters, and a text
				// says the charset its bytes are now in. A text is read
				// converted to UTF-8, and the part was written with no
				// parameters at all, so a Latin-1 file went out as UTF-8
				// bytes labelled plain text with no charset, which a
				// recipient reads as US-ASCII. It cannot keep the charset it
				// was stored in, as the message writer writes a text in
				// UTF-8 or US-ASCII only. In a charset alps does not know,
				// the text cannot be converted, and goes as it is stored,
				// without a charset it could be written under.
				// Keep an unknown charset from masking an undecodable transfer encoding.
				entity, decodeErr := provider.DecodePart(header, bodies[i])
				if decodeErr != nil && !message.IsUnknownCharset(decodeErr) {
					return fmt.Errorf("failed to decode attachment %s: %v", pathStr, decodeErr)
				}
				body, err := io.ReadAll(io.LimitReader(entity.Body, remaining+1))
				remaining -= int64(len(body))
				if remaining < 0 {
					return provider.ErrPartTooLarge
				}
				if err != nil {
					return fmt.Errorf("failed to decode attachment %s: %v", pathStr, err)
				}
				if strings.HasPrefix(mimeType, "text/") && params["charset"] != "" {
					if decodeErr == nil {
						params["charset"] = "utf-8"
					} else {
						delete(params, "charset")
					}
				}

				node := &IMAPPartNode{
					Path:     partPath,
					MIMEType: mimeType,
					Params:   params,
					Filename: filename,
				}
				parts = append(parts, &imapAttachment{
					Mailbox: sourcePath.Mailbox,
					Uid:     sourcePath.Uid,
					Node:    node,
					Body:    body,
					CID:     contentID,
					// A part with a Content-ID belongs to the body when the
					// composer says the body shows it, or unless it says it is
					// an attachment; an image in multipart/related often gives
					// no disposition at all. Taken by its disposition alone, an
					// image filed as an attachment went out beside the body.
					Inline: contentID != "" && (shownInline[pathStr] || !strings.EqualFold(disposition, "attachment")),
				})
				partSources = append(partSources, map[string]string{"partPath": pathStr})
			}
			msg.Attachments = append(msg.Attachments, parts...)
			sources = append(sources, partSources...)
			return nil
		})
		if errors.Is(err, provider.ErrPartTooLarge) {
			return respondMessageTooLarge(ctx, err)
		}
		if err != nil {
			return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": "failed to fetch previous attachments: " + err.Error()})
		}
	}

	// A message marked as encrypted is sent, or stored as a draft, encrypted
	// or not at all: refused here, with its uploads given back, before
	// anything is written. The writer refuses it too.
	if msg.PGPMIME {
		if err := msg.checkPGPMIME(); err != nil {
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": err.Error()})
		}
	}

	// Check the complete encoded representation before APPEND or SMTP.
	// In particular, avoid delivering a message whose Sent copy cannot fit.
	// That copy names the Bcc the message delivered does not, and only the
	// mail store's own limit is about it.
	type sized struct {
		encoded provider.OutgoingMessageWriter
		maximum int64
	}
	checks := []sized{{msg, ctx.Session.KnownMessageSizeLimit()}}
	if saveAsDraft {
		checks = []sized{{msg.asStored(), ctx.Session.KnownMessageSizeLimit()}}
	} else if len(msg.Bcc) > 0 {
		checks = append(checks, sized{msg.asStored(), ctx.Session.KnownAppendSizeLimit()})
	}
	for _, check := range checks {
		if check.maximum < 0 {
			continue
		}
		size, sizeErr := check.encoded.WriteTo(io.Discard)
		if sizeErr != nil {
			return sizeErr
		}
		if size > check.maximum {
			return respondMessageTooLarge(ctx, errMessageTooLarge)
		}
	}

	if saveAsDraft {
		// The Bcc actually written, not the field the browser posted: a Bcc
		// entry that does not read is omitted from a draft. Name and Address
		// stay separate so the browser need not decode MIME display names.
		storedBcc, err := prepareAddressList(msg.Bcc)
		if err != nil {
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "invalid bcc address: " + err.Error()})
		}
		for _, addr := range storedBcc {
			// Keep quoting required by a local part such as "a;b", while
			// leaving the display name plain for the browser to format.
			addr.Address = mailboxAddress(addr)
		}
		var drafts *MailboxInfo
		var uid provider.MessageID
		var size uint32
		var respAttachments []map[string]interface{}
		// The new draft's structure, as a read of it gives one. A composer
		// editing a draft shows the quote's images from the draft by their
		// Content-IDs, and this save replaces it: without the new draft's
		// structure, its quote named the parts of a draft that is gone.
		var storedStructure imap.BodyStructure
		// Whether the answer says which stored part each upload became. Without
		// it the composer still names them by id, so they are kept for its next
		// save.
		partsNamed := false

		// The source of each attachment, by the part path WriteTo gives it
		// (see partPaths).
		sourceAt := make(map[string]map[string]string, len(sources))
		for i, path := range msg.partPaths() {
			sourceAt[path] = sources[i]
		}

		// After a network error the save is run again, on another connection
		// (see DoBackgroundMail): from where it was, without storing the
		// draft again once it is stored (see storeOnce).
		var tried bool
		var heldIn string // Drafts, when it holds a copy the save could not name
		err = doMail(ctx.Request.Context(), func(p provider.MailProvider) error {
			defer func() {
				mailbox := heldIn
				if drafts != nil {
					mailbox = drafts.Name()
				}
				forgetAppendOutcome(ctx.Session.Cache(), mailbox, tried, draftPath)
			}()
			if drafts == nil {
				held, err := storeOnce(p, &tried, provider.MailboxTypeDrafts, msg.MessageID, draftPath, func() error {
					var err error
					drafts, uid, size, err = appendMessageWithProvider(p, msg.asStored(), provider.MailboxTypeDrafts)
					return err
				})
				if err != nil {
					return err
				}
				if held != "" {
					// Stored, but the save cannot tell that copy from another
					// of the same draft, and so has no UID to answer.
					heldIn = held
					return errDraftMaybeStored
				}
			}

			// What a save run again reads back replaces what the one before
			// it read: added to it, the answer named every part twice.
			partsNamed = false
			respAttachments = nil
			storedStructure = nil

			// A server without UIDPLUS stores the draft without saying under
			// which UID: there is nothing to read it back by.
			if uid == nil {
				if draftPath != nil {
					// The composer still refers to the old draft and its parts.
					// Keep that source until a replacement can be identified.
					return errors.New("the replacement draft was stored but could not be identified; the previous draft was kept")
				}
				return nil
			}

			// Fetch the new attachments to get updated part paths BEFORE deleting the old draft!
			// This prevents IMAP EXPUNGE race conditions where the newly appended message might temporarily
			// be invisible to FETCH commands immediately following an EXPUNGE.
			newMsg, err := p.GetMessageMetadata(drafts.Name(), uid)
			if err != nil {
				ctx.Server.Logger().Errorf("Failed to fetch new attachments for draft %v: %v", uid, err)
			}
			var stored IMAPMessage
			if err == nil && newMsg != nil {
				stored = providerMessageToIMAP(*newMsg)
			}
			if stored.FetchMessageBuffer == nil || stored.BodyStructure == nil {
				// The draft is stored, but the server does not say what it
				// holds: its parts are where they were written. Answered
				// without them, the composer went on naming the parts of the
				// draft this one replaces, and its next save or send took
				// other files for them.
				structure, err := writtenStructure(msg.asStored())
				if err != nil {
					return fmt.Errorf("the draft was stored but its parts could not be read: %v", err)
				}
				stored = IMAPMessage{FetchMessageBuffer: &imapclient.FetchMessageBuffer{BodyStructure: structure}}
			}
			partsNamed = true
			storedStructure = stored.BodyStructure
			describe := func(a IMAPPartNode) map[string]interface{} {
				path := formatPartPath(a.Path)
				part := map[string]interface{}{
					"name":     a.Filename,
					"size":     a.Size,
					"type":     a.MIMEType,
					"partPath": path,
				}
				if source, ok := sourceAt[path]; ok {
					part["source"] = source
				}
				return part
			}
			for _, a := range stored.Attachments() {
				respAttachments = append(respAttachments, describe(a))
			}
			// The body's images too, marked inline, so that each inline
			// entry the save carried finds the part it is now stored as.
			// Left out, such an entry would keep a path the new draft does
			// not have.
			for _, a := range stored.EmbeddedParts() {
				part := describe(a)
				part["inline"] = true
				respAttachments = append(respAttachments, part)
			}

			return deleteDraft(p, draftPath)
		})
		if err != nil {
			// Cancellation can return before the callback does. Its state is
			// still worker-owned; the deferred invalidation covers a late write.
			ctx.Session.Cache().Clear()
			if messageSizeRefused(err) {
				return respondMessageTooLarge(ctx, err)
			}
			return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		inMessage = partsNamed

		mailboxesToInvalidate := []string{drafts.Name()}
		if draftPath != nil && draftPath.Mailbox != drafts.Name() {
			mailboxesToInvalidate = append(mailboxesToInvalidate, draftPath.Mailbox)
		}
		invalidateMailboxCache(ctx, mailboxesToInvalidate...)
		if draftPath != nil {
			forgetMessages(ctx.Session.Cache(), draftPath.Mailbox, draftPath.Uid)
		}

		draftUID := ""
		if uid != nil {
			draftUID = uid.String()
		}
		answer := map[string]interface{}{
			"ok":            true,
			"draft_uid":     draftUID,
			"draft_mailbox": drafts.Name(),
			"draft_size":    size,
			"draft_bcc":     storedBcc,
			"attachments":   respAttachments,
		}
		if storedStructure != nil {
			answer["draft_structure"] = storedStructure
		}
		return ctx.JSON(http.StatusOK, answer)
	}

	// A send the browser has given up on before the message goes is not
	// sent. The composer has already said that the send failed, and is open
	// again for the user to send the message once more: sent now as well, it
	// would go twice. Nothing has changed yet; the draft is where it was.
	if err := ctx.Request.Context().Err(); err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": "message not sent: " + err.Error()})
	}

	err = ctx.Session.DoSMTP(func(c *smtp.Client) error {
		// A temporary refusal may outlast the browser's wait. Each new
		// attempt checks again before MAIL, while nothing has been sent.
		if err := ctx.Request.Context().Err(); err != nil {
			return fmt.Errorf("message not sent: %v", err)
		}
		return sendMessage(c, msg)
	})
	if err != nil {
		if messageSizeRefused(err) {
			return respondMessageTooLarge(ctx, err)
		}
		var authErr provider.AuthError
		if errors.As(err, &authErr) {
			return ctx.JSON(http.StatusForbidden, map[string]string{"error": "Forbidden"})
		}
		// The mail server, not alps, decides which addresses a login may send
		// as, and one that refuses a sender says so in a way the composer
		// can put to the user: choose another From. A refusal of the account's
		// own address is some other trouble, and is said as it was.
		if alternateSender && senderRefused(err) {
			return refuseSender(ctx, fmt.Errorf("the mail server refused the sender: %v", err))
		}
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": "failed to send message: " + err.Error()})
	}
	// Sent. The copy in Sent below still reads them, and they are removed
	// when the request ends, whether that copy is written or not.
	inMessage = true

	// The message has gone. What is left of sending it, the mark on the
	// message it answers, the copy in Sent and the removal of its draft, is
	// done whether or not the browser still waits for the answer. A request
	// given up on does no mail work it has not begun (see DoMailWithContext),
	// but this is the end of work that has: see FinishMail.
	if inReplyToPath != nil {
		var answered provider.MessageID
		err := ctx.Session.FinishMail(ctx.Request.Context(), func(p provider.MailProvider) error {
			parsedReplyUid, err := p.ParseMessageID(inReplyToPath.Uid)
			if err != nil {
				return err
			}
			if err := markMessageAnsweredWithProvider(p, inReplyToPath.Mailbox, parsedReplyUid); err != nil {
				return err
			}
			answered = parsedReplyUid
			return nil
		})
		if err != nil {
			// The reply is sent; the mark is only a mark.
			ctx.Server.Logger().Printf("marking %s/%s answered failed: %v", inReplyToPath.Mailbox, inReplyToPath.Uid, err)
		} else {
			// The mark is patched into the pages the session holds, as a star
			// is. The answered message's folder used to be dropped for it, and
			// read again whole for one flag.
			updateCachedMessageFlags(ctx, inReplyToPath.Mailbox, answered, []imap.Flag{imap.FlagAnswered}, nil)
		}
	}

	// FinishMail runs the filing again after a network error, on another
	// connection: from where it was, without filing the copy again once it
	// is in Sent (see storeOnce).
	var sentName string
	var tried bool
	err = ctx.Session.FinishMail(ctx.Request.Context(), func(p provider.MailProvider) error {
		defer func() {
			forgetAppendOutcome(ctx.Session.Cache(), sentName, tried, draftPath)
		}()
		if sentName == "" {
			held, err := storeOnce(p, &tried, provider.MailboxTypeSent, msg.MessageID, nil, func() error {
				sent, _, _, err := appendMessageWithProvider(p, msg.asStored(), provider.MailboxTypeSent)
				if err == nil {
					sentName = sent.Name()
				}
				return err
			})
			if err != nil {
				return err
			}
			if held != "" {
				// The copy the lost answer was for.
				sentName = held
			}
		}
		return nil
	})
	filingErr := err
	// Remove the sent draft even when filing failed, so it cannot invite
	// another delivery. Each step keeps its own result.
	var draftErr error
	if draftPath != nil {
		draftErr = ctx.Session.FinishMail(ctx.Request.Context(), func(p provider.MailProvider) error {
			// This callback may finish after the canceled request has returned and
			// another request has cached the still-present draft. Forget that copy
			// after the delete completes too, just as filing does for its writes.
			defer forgetAppendOutcome(ctx.Session.Cache(), "", false, draftPath)
			return deleteDraft(p, draftPath)
		})
	}
	if filingErr != nil || draftErr != nil {
		// As above, an abandoned callback can still be finishing its write.
		ctx.Session.Cache().Clear()
		ctx.Server.Logger().Errorf("Sent message cleanup: filing=%v draft=%v", filingErr, draftErr)
		warning := "draft_not_removed"
		if filingErr != nil {
			warning = "not_filed_in_sent"
			if draftErr != nil {
				warning = "not_filed_in_sent_and_draft_not_removed"
			}
		}
		return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true, "warning": warning})
	}

	// The account's own Sent, which is not always named so, and the folder the
	// sent draft was taken from.
	mailboxesToInvalidate := []string{sentName}
	if draftPath != nil {
		mailboxesToInvalidate = append(mailboxesToInvalidate, draftPath.Mailbox)
	}
	invalidateMailboxCache(ctx, mailboxesToInvalidate...)
	if draftPath != nil {
		forgetMessages(ctx.Session.Cache(), draftPath.Mailbox, draftPath.Uid)
	}
	if inReplyToPath != nil {
		// The answered message's folder keeps its pages, with the mark patched
		// in above, but not its conversations: each was assembled with the
		// replies Sent held then, and reopened, it would not show this one.
		dropConversationsHolding(ctx.Session.Cache(), inReplyToPath.Mailbox)
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
}

// errSenderNotAllowed marks a sender the composer must ask the user to change.
var errSenderNotAllowed = errors.New("not an address this account sends from")

// errNoOwnAddress marks a message from an account whose address is not known:
// the user signed in with a bare user name, which nothing completes (see
// Session.Address). The user can send from another address.
var errNoOwnAddress = errors.New("the account has no email address to send from")

// senderFor returns the From header and whether the user chose a sender
// other than the account. An empty address selects the account.
//
// An identity's name is the one kept with it, or the account's display name
// when it has none. An address that is not an identity in the session's copy
// of the settings is looked for in the record as the server holds it now: it
// may have been added in another browser since this session read it.
func senderFor(ctx *alps.Context, address string) (from string, alternate bool, err error) {
	own := ctx.Session.Address()
	if address == "" || strings.EqualFold(address, own) {
		// The user's address, not the login: a login can be a bare user
		// name, which is no address to send from (see Session.Address).
		if _, err := mail.ParseAddress(own); err != nil {
			return "", false, fmt.Errorf("%q: %w", own, errNoOwnAddress)
		}
		if settings, err := readSettings(ctx); err == nil {
			return mailboxFrom(settings.From, own), false, nil
		}
		return own, false, nil
	}
	settings, err := readSettings(ctx)
	if err != nil {
		return "", false, fmt.Errorf("failed to load settings: %w", err)
	}
	found, ok := findIdentity(settings.Identities, address)
	if !ok {
		if settings, err = readFreshSettings(ctx); err != nil {
			return "", false, fmt.Errorf("failed to load settings: %w", err)
		}
		found, ok = findIdentity(settings.Identities, address)
	}
	if !ok {
		// A one-off sender uses the account's display name and never enters
		// the settings. As for saved identities, SMTP authorizes the sender.
		if !ctx.Server.Options.SMTP.AllowCustomFrom || !validSenderAddress(address) {
			return "", false, fmt.Errorf("%q: %w", address, errSenderNotAllowed)
		}
		return mailboxFrom(settings.From, address), true, nil
	}
	name := found.Name
	if strings.TrimSpace(name) == "" {
		name = settings.From
	}
	return mailboxFrom(name, found.Address), true, nil
}

// mailboxFrom is a From of name and address, or of the address alone when
// the name is blank. The display name is free text, so it is formatted as an
// address rather than pasted in front of one. Written bare, a comma in it
// ("Doe, Jane") read as two addresses, the first with none, and every send
// and draft save failed; quotes in it were lost.
func mailboxFrom(name, address string) string {
	if name = strings.TrimSpace(name); name == "" {
		return address
	}
	return (&mail.Address{Name: name, Address: address}).String()
}

// findIdentity is the identity whose address is address, in any case.
func findIdentity(identities []Identity, address string) (Identity, bool) {
	for _, id := range identities {
		if strings.EqualFold(id.Address, address) {
			return id, true
		}
	}
	return Identity{}, false
}

// refuseSender answers a send or a draft save from an address the account
// may not send from. The code is the composer's, to say so in the user's
// language; the error is for the log and for other clients.
func refuseSender(ctx *alps.Context, err error) error {
	return ctx.JSON(http.StatusForbidden, map[string]string{
		"error": err.Error(),
		"code":  "sender_not_allowed",
	})
}

func handleComposeAttachment(ctx *alps.Context) error {
	// Bound the REQUEST, not just what we keep.
	//
	// ReadForm's argument is the in-memory threshold, not a limit: everything
	// above 32 KiB streams to a temp file, with no ceiling. PutAttachment then
	// checks the per-composer, per-session and global budgets — but by then the
	// bytes are already on the server's disk, and only `form.RemoveAll()` takes
	// them off again. So an authenticated user could write an arbitrarily large
	// body into the temp directory before anything refused it, and several
	// concurrent uploads multiplied that: the limits this server advertises
	// governed retention and not intake.
	//
	// The cap is the per-composer budget plus a MiB of slack for multipart
	// framing and field names, since one request can legitimately carry several
	// files for a composer that is still empty. MaxBytesReader makes the read
	// itself fail once the body passes it.
	limit := ctx.Session.KnownAttachmentSizeLimit() + (1 << 20)
	ctx.Request.Body = ctx.MaxBytesReader(limit)

	reader, err := ctx.Request.MultipartReader()
	if err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{
			"error": "Invalid request",
		})
	}
	form, err := reader.ReadForm(32 << 10) // 32 KB - force attachments to temp dir on disk
	if err != nil {
		// A body over the cap lands here, as does a malformed one. The former is
		// the user's attachments being too large, which is what the client's own
		// over-budget message says, so answer with the size status rather than a
		// generic 400.
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return ctx.JSON(http.StatusRequestEntityTooLarge, map[string]string{
				"error": "Your attachments exceed the maximum file size. Remove some and try again.",
			})
		}
		ctx.Logger().Errorf("upload multipart: %v", err)
		var timeout net.Error
		if errors.As(err, &timeout) && timeout.Timeout() {
			return ctx.JSON(http.StatusRequestTimeout, map[string]string{"error": "Upload timed out. Try again.", "code": "upload_timed_out"})
		}
		var pathError *os.PathError
		if errors.As(err, &pathError) {
			return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": "The server could not store the upload. Try again later.", "code": "upload_storage_failed"})
		}
		return ctx.JSON(http.StatusBadRequest, map[string]string{
			"error": "Invalid request",
		})
	}

	composerID := ctx.QueryParam("composer_id")

	// One call for the request's files: they share one file on disk, which
	// the session removes when the last of them goes, and they are stored
	// whole or not at all. A refused request's files are removed by it.
	uuids, err := ctx.Session.PutAttachments(composerID, form)
	if errors.Is(err, alps.ErrAttachmentCacheSize) {
		return ctx.JSON(http.StatusBadRequest, map[string]string{
			"error": "Your attachments exceed the maximum file size. Remove some and try again.",
		})
	} else if errors.Is(err, alps.ErrSessionExpired) {
		return alps.NewHTTPError(http.StatusUnauthorized, "session expired")
	} else if err != nil {
		ctx.Logger().Printf("PutAttachments: %v\n", err)
		return ctx.JSON(http.StatusBadRequest, map[string]string{
			"error": "failed to store attachment",
		})
	}

	return ctx.JSON(http.StatusOK, &uuids)
}

func handleCancelAttachment(ctx *alps.Context) error {
	uuid := ctx.Param("uuid")
	a := ctx.Session.PopAttachment(uuid)
	if a != nil {
		a.Remove()
	}
	return ctx.JSON(http.StatusOK, nil)
}

// allFolderSearchTime is how long the answer to a search of every folder may
// take. The page waits a little less (ALL_MAILBOXES_TIMEOUT_MS in
// message-sync.ts).
const allFolderSearchTime = time.Minute

// allowAllFolderSearchTime gives the answer allFolderSearchTime, where
// write_timeout_sec is shorter. Cut off there, the browser would ask again,
// and have every folder searched again each time.
func allowAllFolderSearchTime(ctx *alps.Context) error {
	deadline := time.Now().Add(max(allFolderSearchTime, ctx.Server.Options.WriteTimeout))
	if err := http.NewResponseController(ctx.Response).SetWriteDeadline(deadline); err != nil && !errors.Is(err, http.ErrNotSupported) {
		return fmt.Errorf("failed to set the deadline of a search of all folders: %w", err)
	}
	return nil
}

// allMailboxes is the name a search across every folder is viewed under. It
// is not a folder.
const allMailboxes = "*"

// refuseAllMailboxes answers a write addressed to allMailboxes. The write names
// its messages by UID, and a UID means nothing outside its own folder. Passed
// on, it reached the mail server as SELECT "*": an error on most servers, and on
// one that allows a folder called "*", a write to that folder's messages that
// happen to carry the same UIDs. The frontend writes to each message's own
// folder instead.
func refuseAllMailboxes(ctx *alps.Context) error {
	return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "not_a_folder"})
}

// messageScope is how a write says which messages it is about: the UIDs the
// client listed, or — from the list's "select all in this folder" — every
// message the folder holds that the listing's own `query` matches, less the
// rows the user then unchecked.
//
// `all` is resolved here, against the mailbox, rather than by the client
// sending thousands of UIDs: the client holds one page of a listing, and what
// it holds goes stale while the user reads it.
type messageScope struct {
	Uids   []string `json:"uids"`
	All    bool     `json:"all"`
	Query  string   `json:"query"`
	Except []string `json:"except"`
}

// problem names what a write cannot be acted on for — one that names no
// messages, and one that names them two ways at once, where only the sender
// knows which it meant — or "" when the scope can be resolved.
func (scope messageScope) problem() string {
	if scope.All && len(scope.Uids) > 0 {
		return "uids_and_all"
	}
	if !scope.All && len(scope.Uids) == 0 {
		return "No messages selected."
	}
	return ""
}

// resolve answers the messages to act on, in the order the mailbox gives them.
func (scope messageScope) resolve(p provider.MailProvider, mboxName string) ([]provider.MessageID, error) {
	if !scope.All {
		ids := make([]provider.MessageID, len(scope.Uids))
		for i, uidStr := range scope.Uids {
			uid, err := p.ParseMessageID(uidStr)
			if err != nil {
				return nil, alps.NewHTTPError(http.StatusBadRequest, err)
			}
			ids[i] = uid
		}
		return ids, nil
	}

	found, err := p.SearchMessageIDs(mboxName, scope.Query)
	if err != nil {
		return nil, fmt.Errorf("failed to find the messages to act on: %w", err)
	}
	if len(scope.Except) == 0 {
		return found, nil
	}

	except := make(map[string]struct{}, len(scope.Except))
	for _, uid := range scope.Except {
		except[uid] = struct{}{}
	}
	kept := make([]provider.MessageID, 0, len(found))
	for _, id := range found {
		if _, skip := except[id.String()]; !skip {
			kept = append(kept, id)
		}
	}
	return kept, nil
}

// maxScopeBatch is how many messages one command carries. A whole folder can be
// any size, and both the mail server and this session are better served by
// several commands than by one of unbounded length.
const maxScopeBatch = 500

// maxReportedMapping is how many moved messages an answer carries the new UIDs
// for. The client offers Undo with them; past that the table is larger than the
// undo is worth, and the client says so instead.
const maxReportedMapping = 1000

// filedCount is how many messages of batch a move or a copy filed: those the
// provider names in its answer. A message gone since the page listed it is
// passed over by an IMAP server without an error, and was counted all the
// same. A nil answer, from a server that does not name its copies, says
// nothing either way, and the batch counts as asked; an empty one is a batch
// that had all gone (see provider.MailProvider).
func filedCount(mapping map[provider.MessageID]provider.MessageID, batch []provider.MessageID) int {
	if mapping == nil {
		return len(batch)
	}
	return len(mapping)
}

// inBatches runs fn over the ids, at most maxScopeBatch at a time.
func inBatches(ids []provider.MessageID, fn func([]provider.MessageID) error) error {
	for start := 0; start < len(ids); start += maxScopeBatch {
		end := start + maxScopeBatch
		if end > len(ids) {
			end = len(ids)
		}
		if err := fn(ids[start:end]); err != nil {
			return err
		}
	}
	return nil
}

func formOrQueryParam(ctx *alps.Context, k string) string {
	if v := ctx.FormValue(k); v != "" {
		return v
	}
	return ctx.QueryParam(k)
}

func handleMove(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err)
	}
	if mboxName == allMailboxes {
		return refuseAllMailboxes(ctx)
	}

	var scope messageScope
	var to string

	if strings.HasPrefix(ctx.Request.Header.Get("Content-Type"), "application/json") {
		var req struct {
			messageScope
			To string `json:"to"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		scope = req.messageScope
		to = req.To
	} else {
		formParams, err := ctx.FormParams()
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
		scope.Uids = formParams["uids"]
		to = formOrQueryParam(ctx, "to")
	}

	if problem := scope.problem(); problem != "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": problem})
	}

	if to == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "missing 'to' parameter")
	}

	moved := 0
	var movedIDs []provider.MessageID
	uidMapping := make(map[string]string)
	err = ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		alpsMsgIDs, err := scope.resolve(p, mboxName)
		if err != nil {
			return err
		}
		withMapping := len(alpsMsgIDs) <= maxReportedMapping
		return inBatches(alpsMsgIDs, func(batch []provider.MessageID) error {
			mapping, err := moveMessagesWithProvider(p, mboxName, to, batch)
			if err != nil {
				// What may have moved is forgotten below all the same: the
				// whole batch, as a delete forgets it. A MOVE whose reply was
				// lost has moved its messages and named none of them, and
				// they went on opening from the parts cached here.
				movedIDs = append(movedIDs, batch...)
				// Wrapped, here as for a copy and a delete, so that the kind
				// of failure the provider names is answered as such: a
				// message that is gone is a 404, as when it is read.
				return fmt.Errorf("failed to move messages: %w", err)
			}
			moved += filedCount(mapping, batch)
			movedIDs = append(movedIDs, batch...)
			if !withMapping {
				return nil
			}
			for k, v := range mapping {
				uidMapping[k.String()] = v.String()
			}
			return nil
		})
	})
	// The folders are read again after a move that failed too: it may have
	// moved some of the messages first, in an earlier batch, or one by one as
	// the maildir provider moves them. They went on listing what had left.
	invalidateMailboxCache(ctx, mboxName, to)
	forgetMessages(ctx.Session.Cache(), mboxName, idStrings(movedIDs)...)
	if err != nil {
		return err
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{
		"ok":         true,
		"count":      moved,
		"uidMapping": uidMapping,
	})
}

func handleCopy(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err)
	}
	if mboxName == allMailboxes {
		return refuseAllMailboxes(ctx)
	}

	var scope messageScope
	var to string

	if strings.HasPrefix(ctx.Request.Header.Get("Content-Type"), "application/json") {
		var req struct {
			messageScope
			To string `json:"to"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		scope = req.messageScope
		to = req.To
	} else {
		formParams, err := ctx.FormParams()
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
		scope.Uids = formParams["uids"]
		to = formOrQueryParam(ctx, "to")
	}

	if problem := scope.problem(); problem != "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": problem})
	}

	if to == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "missing 'to' parameter")
	}

	copied := 0
	uidMapping := make(map[string]string)
	err = ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		alpsMsgIDs, err := scope.resolve(p, mboxName)
		if err != nil {
			return err
		}
		withMapping := len(alpsMsgIDs) <= maxReportedMapping
		return inBatches(alpsMsgIDs, func(batch []provider.MessageID) error {
			mapping, err := copyMessagesWithProvider(p, mboxName, to, batch)
			if err != nil {
				return fmt.Errorf("failed to copy messages: %w", err)
			}
			copied += filedCount(mapping, batch)
			if !withMapping {
				return nil
			}
			for k, v := range mapping {
				uidMapping[k.String()] = v.String()
			}
			return nil
		})
	})
	// The destination is read again after a copy that failed too: it may hold
	// some of the copies (see handleMove).
	invalidateMailboxCache(ctx, to)
	if err != nil {
		return err
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{
		"ok":         true,
		"count":      copied,
		"uidMapping": uidMapping,
	})
}

func handleDelete(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err)
	}
	if mboxName == allMailboxes {
		return refuseAllMailboxes(ctx)
	}

	var scope messageScope

	if strings.HasPrefix(ctx.Request.Header.Get("Content-Type"), "application/json") {
		if err := ctx.BindJSON(&scope); err != nil {
			return ctx.RespondBindError(err)
		}
	} else {
		formParams, err := ctx.FormParams()
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
		scope.Uids = formParams["uids"]
	}

	if problem := scope.problem(); problem != "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": problem})
	}

	deleted := 0
	var deletedIDs []provider.MessageID
	err = ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		alpsMsgIDs, err := scope.resolve(p, mboxName)
		if err != nil {
			return err
		}
		return inBatches(alpsMsgIDs, func(batch []provider.MessageID) error {
			err := deleteMessagesWithProvider(p, mboxName, batch)
			// A batch that failed may have deleted some of its messages:
			// what the session holds of any of them is forgotten.
			deletedIDs = append(deletedIDs, batch...)
			if err != nil {
				return fmt.Errorf("failed to delete messages: %w", err)
			}
			deleted += len(batch)
			return nil
		})
	})

	// The folder is read again after a delete that failed too (see
	// handleMove).
	invalidateMailboxCache(ctx, mboxName)
	forgetMessages(ctx.Session.Cache(), mboxName, idStrings(deletedIDs)...)
	if err != nil {
		return err
	}

	return ctx.JSON(http.StatusOK, map[string]any{"ok": "true", "count": deleted})
}

// mayEmptyMailbox reports whether name is a Trash or Junk mailbox, the only two
// this endpoint empties, and emptying is permanent.
//
// By special-use attribute first. The name fallback is for servers that
// advertise no roles, so it applies only to a role no mailbox has claimed: it
// used to accept any mailbox called trash, junk, spam or deleted items, so on a
// server whose \Trash is "Deleted Items" a user's own folder named "Trash" could
// be emptied. The frontend has offered Empty by role only since c5e0f81; this is
// the check that holds for a request that did not come from that button.
func personalMailboxName(mb provider.Mailbox) (string, bool) {
	if mb.Namespace != "" {
		return "", false
	}
	for _, attr := range mb.Attributes {
		if strings.EqualFold(attr, string(imap.MailboxAttrNoSelect)) || strings.EqualFold(attr, string(imap.MailboxAttrNonExistent)) {
			return "", false
		}
	}
	return strings.TrimPrefix(mb.Name, mb.NamespacePrefix), true
}

func mayEmptyMailbox(name string, mailboxes []provider.Mailbox) bool {
	trashClaimed, junkClaimed := false, false
	fallbackName := ""
	for _, mb := range mailboxes {
		personalName, eligible := personalMailboxName(mb)
		if !eligible {
			continue
		}
		if mb.Name == name {
			fallbackName = personalName
		}
		for _, attr := range mb.Attributes {
			isTrash := strings.EqualFold(attr, string(imap.MailboxAttrTrash))
			isJunk := strings.EqualFold(attr, string(imap.MailboxAttrJunk))
			if mb.Name == name && (isTrash || isJunk) {
				return true
			}
			trashClaimed = trashClaimed || isTrash
			junkClaimed = junkClaimed || isJunk
		}
	}
	switch strings.ToLower(fallbackName) {
	case "trash", "deleted", "deleted items":
		return !trashClaimed
	case "junk", "spam":
		return !junkClaimed
	}
	return false
}

func handleEmptyMailbox(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err)
	}

	var discarded int
	err = ctx.Session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		// Security check: Only allow emptying Trash or Junk
		mailboxes, err := p.ListMailboxes()
		if err != nil {
			return fmt.Errorf("failed to list mailboxes for validation: %v", err)
		}

		if !mayEmptyMailbox(mboxName, mailboxes) {
			return errEmptyNotAllowed
		}

		discarded, err = p.EmptyMailbox(mboxName)
		return err
	})
	// Invalidate cache for the mailbox, and every message it held: after an
	// emptying that failed too, unless it was refused here. The server may
	// have expunged the messages before it failed, and the folder went on
	// listing them.
	if !errors.Is(err, errEmptyNotAllowed) {
		invalidateMailboxCache(ctx, mboxName)
		deleteFolderEntries(ctx.Session.Cache(), "message", mboxName)
	}
	if err != nil {
		// A refusal is the user asking for something this endpoint does not do,
		// not a server fault. It used to come back as a 500 whose body repeated
		// the internal message verbatim — the same shape the folder verbs were
		// corrected out of in 6cdf808.
		if errors.Is(err, errEmptyNotAllowed) {
			return ctx.JSON(http.StatusForbidden, map[string]string{"error": "not_discardable"})
		}
		return respondMailboxError(ctx, "empty mailbox", err)
	}

	// How many went, so the client can tell an emptied folder from one that had
	// nothing in it. The two are the same 200 otherwise, and "Mailbox emptied"
	// over a list that still shows mail is the report a user cannot act on: it
	// says the work was done when the only honest answer is that this request
	// found nothing to do.
	return ctx.JSON(http.StatusOK, map[string]any{"ok": "true", "discarded": discarded})
}

func handleGetSession(ctx *alps.Context) error {
	passwordChangeEnabled := false
	enabledPlugins := ctx.Server.LoadedPluginNames()

	for _, name := range enabledPlugins {
		if name == "password" {
			passwordChangeEnabled = true
		}
	}

	maxAttachmentMiB := float64(ctx.Session.AttachmentSizeLimit()) / (1 << 20)

	return ctx.JSON(http.StatusOK, map[string]interface{}{
		"Username":              ctx.Session.Username(),
		"Address":               ctx.Session.Address(),
		"PasswordChangeEnabled": passwordChangeEnabled,
		"EnabledPlugins":        enabledPlugins,
		"ActivePlugins":         activeSessionPlugins(ctx, enabledPlugins),
		"MaxAttachmentMiB":      maxAttachmentMiB,
	})
}

func handleSetFlags(ctx *alps.Context) error {
	mboxName, err := url.PathUnescape(ctx.Param("mbox"))
	if err != nil {
		return alps.NewHTTPError(http.StatusBadRequest, err)
	}
	if mboxName == allMailboxes {
		return refuseAllMailboxes(ctx)
	}

	var scope messageScope
	var flags []string
	var actionStr string

	if strings.HasPrefix(ctx.Request.Header.Get("Content-Type"), "application/json") {
		var req struct {
			messageScope
			Flags  []string `json:"flags"`
			Action string   `json:"action"`
		}
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}
		scope = req.messageScope
		flags = req.Flags
		actionStr = req.Action
	} else {
		formParams, err := ctx.FormParams()
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}

		scope.Uids = formParams["uids"]
		flags = formParams["flags"]
		if len(flags) == 0 {
			flagsStr := ctx.QueryParam("to")
			if flagsStr == "" {
				return alps.NewHTTPError(http.StatusBadRequest, "missing 'flags' parameter")
			}
			flags = strings.Fields(flagsStr)
		}

		actionStr = ctx.FormValue("action")
		if actionStr == "" {
			actionStr = ctx.QueryParam("action")
		}
	}

	if problem := scope.problem(); problem != "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": problem})
	}

	var op imap.StoreFlagsOp
	switch actionStr {
	case "", "set":
		op = imap.StoreFlagsSet
	case "add":
		op = imap.StoreFlagsAdd
	case "remove":
		op = imap.StoreFlagsDel
	default:
		return alps.NewHTTPError(http.StatusBadRequest, "invalid 'action' value")
	}

	// A whole folder is not sent as a list, so this bounds only what a client
	// listed itself; `all` is resolved here and written a batch at a time.
	if len(scope.Uids) > maxFlagUIDs {
		// One STORE per gesture is the point of this endpoint, but an unbounded
		// list is a request the IMAP session may not survive — and the client
		// has no way to learn that from a timeout. Refuse with a number it can
		// chunk by; the frontend splits at the same constant.
		return ctx.JSON(http.StatusRequestEntityTooLarge, map[string]any{
			"error": "too_many_messages",
			"max":   maxFlagUIDs,
		})
	}

	// The whitelist governs CREATION, not removal.
	//
	// That is what the original comment on the default branch said — "restrict
	// creation of unsupported labels" — but the filter ran for every action,
	// removal included. So a message carrying a keyword this list does not know
	// (`Junk`, `NotJunk`, `$Phishing` — what other clients and spam filters
	// leave behind) could never have it taken off: the UI's "remove all tags"
	// sends exactly those, gathered by getRemovableTags, and they were dropped
	// on the floor. A mixed list was worse than useless, since the recognised
	// half succeeded and reported success for the whole request.
	//
	// Removing a keyword cannot create anything, so on a delete every
	// syntactically valid keyword is accepted.
	var l []imap.Flag
	var rejected []string
	for _, s := range flags {
		lower := strings.ToLower(s)
		switch lower {
		case strings.ToLower(string(imap.FlagSeen)),
			strings.ToLower(string(imap.FlagFlagged)),
			strings.ToLower(string(imap.FlagDraft)),
			strings.ToLower(string(imap.FlagDeleted)),
			strings.ToLower(string(imap.FlagAnswered)):
			l = append(l, imap.Flag(s))
		case "$label1", "$label2", "$label3", "$label4", "$label5":
			l = append(l, imap.Flag(lower)) // enforce lowercase for Thunderbird labels
		default:
			if op == imap.StoreFlagsDel && isValidIMAPKeyword(s) {
				l = append(l, imap.Flag(s))
				continue
			}
			rejected = append(rejected, s)
		}
	}

	// All or nothing on the recognised ones too. Filtering silently meant
	// "add $label1 and Junk" applied half the request and answered 200, so the
	// client had no way to learn that half of what it asked for did not happen.
	if len(rejected) > 0 {
		return ctx.JSON(http.StatusBadRequest, map[string]any{
			"error":    "unsupported_flags",
			"rejected": rejected,
		})
	}

	// A request whose flags were ALL filtered out used to answer 200 OK.
	//
	// Nothing was written, and the client had just been told it succeeded — so
	// the UI kept whatever it painted optimistically until the next sync quietly
	// took it back, with no error anywhere in between. An unsupported keyword is
	// the caller's mistake and has to read as one.
	// Only reachable with an empty request now: anything unrecognised has
	// already been refused above.
	if len(l) == 0 {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "missing_flags"})
	}

	// Convert IMAP flag op to alps flag op
	var alpsOp provider.FlagOp
	switch op {
	case imap.StoreFlagsSet:
		alpsOp = provider.FlagOpSet
	case imap.StoreFlagsAdd:
		alpsOp = provider.FlagOpAdd
	case imap.StoreFlagsDel:
		alpsOp = provider.FlagOpRemove
	}

	// Convert IMAP flags to alps flags
	alpsFlags := make([]provider.Flag, len(l))
	for i, f := range l {
		alpsFlags[i] = provider.Flag(f)
	}

	var alpsMsgIDs []provider.MessageID
	err = ctx.Session.DoMailWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		alpsMsgIDs, err = scope.resolve(p, mboxName)
		if err != nil {
			return err
		}
		return inBatches(alpsMsgIDs, func(batch []provider.MessageID) error {
			return setMessageFlagsWithProvider(p, mboxName, batch, alpsOp, alpsFlags)
		})
	})
	if err != nil {
		// A change refused after its first batch has been made to that batch,
		// and one whose answer was lost may have been made: the copies the
		// session holds of the messages say nothing reliable now. They go, and
		// the folder is read again, as after a change to the whole folder.
		if len(alpsMsgIDs) > 0 {
			invalidateMailboxCache(ctx, mboxName)
			forgetMessages(ctx.Session.Cache(), mboxName, idStrings(alpsMsgIDs)...)
		}
		return respondMailboxError(ctx, "Set message flags", err)
	}

	// A whole folder's worth of messages is not patched into the cache one at a
	// time: the listing is dropped instead, and read again. So is a change
	// that replaces every flag (StoreFlagsSet), whose result is not worked out
	// here. The messages' cached copies carry their flags, and go with it.
	if scope.All || op == imap.StoreFlagsSet {
		invalidateMailboxCache(ctx, mboxName)
		deleteFolderEntries(ctx.Session.Cache(), "message", mboxName)
	} else {
		// Update cached message flags instead of full invalidation
		recount := false
		for _, uid := range alpsMsgIDs {
			if op == imap.StoreFlagsAdd {
				recount = updateCachedMessageFlags(ctx, mboxName, uid, l, nil) || recount
			} else {
				recount = updateCachedMessageFlags(ctx, mboxName, uid, nil, l) || recount
			}
		}
		// Once for the request, however many messages' earlier state was
		// unknown.
		if recount {
			rereadMailboxCounts(ctx, []string{mboxName})
		}
	}

	return ctx.JSON(http.StatusOK, map[string]any{"ok": "true", "count": len(alpsMsgIDs)})
}

// isValidIMAPKeyword reports whether s can be sent as an IMAP flag atom.
//
// Only consulted on removal, where the whitelist is deliberately not applied —
// but a keyword still travels into a STORE command, so anything carrying an
// atom-special or a control character is refused rather than escaped. RFC 3501
// ATOM-CHAR: printable ASCII minus (){ %*"\ and ].
// errEmptyNotAllowed marks the one refusal handleEmptyMailbox makes of its own
// accord, so the HTTP layer can answer 403 instead of relaying it as a 500.
var errEmptyNotAllowed = errors.New("emptying is only allowed for Trash and Junk mailboxes")

// renameSubscriptions is what a folder rename does to subscriptions, worked
// out before the RENAME from the listing as it stood.
type renameSubscriptions struct {
	// unsubscribeOld: the folder is going into Trash, and leaves the
	// subscriptions on its way, so that other clients stop showing a deleted
	// folder among the live ones.
	unsubscribeOld bool
	// subscribe: the names, after the rename, to subscribe to.
	subscribe []string
}

// planRenameSubscriptions keeps a renamed folder's subscriptions with it.
//
// IMAP does not say whether a subscription follows a RENAME, and a server is
// forbidden to drop one by itself (RFC 3501 §6.3.6), so on a server that does
// not carry them over the old name stays subscribed and the new one is not: a
// folder renamed here dropped out of every client that shows subscribed
// folders only. So every folder of the renamed subtree that was subscribed is
// subscribed again under its new name, which is harmless where the server
// has already done it.
//
// Two cases are Trash's. A folder deleted into Trash leaves the subscriptions,
// as it always has here. One taken back out of Trash — the deletion's Undo,
// or a rename by hand — is subscribed again, because it was this unsubscribe
// that took it out of them, and a restored folder would otherwise come back
// missing from those clients.
//
// "Is this rename a move into Trash?" is resolved by IMAP special-use, not by
// testing whether the new name starts with the English word "trash". The
// frontend already resolves the real Trash folder by attribute — see
// findMailboxNameByRole and the issue #4 comment it carries — so the two
// halves of one feature disagreed: on Gmail, where Trash is `[Gmail]/Trash`,
// the unsubscribe that is supposed to accompany the move never happened, and a
// user's own folder named "Trash notes" got it when it should not have.
func planRenameSubscriptions(mailboxes []provider.Mailbox, oldName, newName string) renameSubscriptions {
	if isInTrash(mailboxes, newName) {
		return renameSubscriptions{unsubscribeOld: true}
	}
	outOfTrash := isInTrash(mailboxes, oldName)
	var plan renameSubscriptions
	for _, mb := range mailboxes {
		rest, ok := strings.CutPrefix(mb.Name, oldName)
		if !ok || (rest != "" && (mb.Delimiter == 0 || !strings.HasPrefix(rest, string(mb.Delimiter)))) {
			continue
		}
		if mb.Subscribed || (rest == "" && outOfTrash) {
			plan.subscribe = append(plan.subscribe, newName+rest)
		}
	}
	return plan
}

// isInTrash reports whether `name` is the Trash mailbox or sits beneath it,
// with Trash identified by its \Trash special-use attribute and only falling
// back to the English name when the server advertises none — or when there is
// no listing to read, where unknown would be more honest, but the English name
// is the best guess available.
func isInTrash(mailboxes []provider.Mailbox, name string) bool {
	for _, mb := range mailboxes {
		if _, eligible := personalMailboxName(mb); !eligible {
			continue
		}
		for _, attr := range mb.Attributes {
			if strings.EqualFold(attr, string(imap.MailboxAttrTrash)) {
				return isAtOrUnderMailbox(name, mb.Name)
			}
		}
	}
	// No advertised Trash: recognize every personal fallback that the page can
	// move a folder into, using the same boundary check as attributed Trash.
	for _, mb := range mailboxes {
		personalName, eligible := personalMailboxName(mb)
		if !eligible {
			continue
		}
		switch strings.ToLower(personalName) {
		case "trash", "deleted", "deleted items":
			if isAtOrUnderMailbox(name, mb.Name) {
				return true
			}
		}
	}
	if len(mailboxes) == 0 {
		return isAtOrUnderMailbox(name, "Trash") || isAtOrUnderMailbox(name, "Deleted") || isAtOrUnderMailbox(name, "Deleted Items")
	}
	return false
}

// isAtOrUnderMailbox reports whether `name` IS `parent` or sits beneath it.
//
// The child test requires a SEPARATOR after the prefix, so `Trashcan` does not
// count as being under `Trash` — the same prefix bug fixed on the frontend in
// abdc8bb. The IMAP hierarchy delimiter is per-mailbox (`.`, `/`, `[Gmail]/`),
// so rather than hardcode one, any non-alphanumeric character counts.
func isAtOrUnderMailbox(name, parent string) bool {
	if parent == "" || name == "" {
		return false
	}
	if strings.EqualFold(name, parent) {
		return true
	}
	if len(name) <= len(parent) || !strings.EqualFold(name[:len(parent)], parent) {
		return false
	}
	next := name[len(parent)]
	isAlnum := (next >= '0' && next <= '9') || (next >= 'A' && next <= 'Z') || (next >= 'a' && next <= 'z')
	return !isAlnum
}

func isValidIMAPKeyword(s string) bool {
	if s == "" || len(s) > 255 {
		return false
	}
	for _, r := range s {
		if r < 0x21 || r > 0x7e {
			return false
		}
		switch r {
		case '(', ')', '{', '}', '%', '*', '"', '\\', ']':
			return false
		}
	}
	return true
}

const settingsKey = "base.settings"
const maxMessagesPerPage = 100

// The most folders UnsubscribedFolders holds, and the most bytes their names
// take together. The record is one METADATA entry, which servers cap (64 KiB
// on sora), and every other setting has to fit in it as well. The frontend
// keeps the newest names that fit.
const (
	maxUnsubscribedFolders      = 200
	maxUnsubscribedFoldersBytes = 16 << 10
	maxHiddenCalendars          = 200
	maxHiddenCalendarBytes      = 8 << 10
	maxCalendarOrder            = 200
	maxCalendarOrderBytes       = 8 << 10
	// The folder order holds the full names of the folders at each level the
	// user reordered, a subfolder's longer by its parents', and the frontend
	// keeps only the folders listed. Reserve room in the settings record
	// for both the encoded names and the array's quotes, commas and brackets.
	maxMailboxOrder            = 500
	maxMailboxOrderBytes       = 20 << 10
	maxStoredMailboxOrderBytes = maxMailboxOrderBytes + 3*maxMailboxOrder + 1
)

// The largest UID list a single flag/delete/move/copy request may carry. The
// frontend chunks at the same number, so an ordinary selection is still one
// round trip and only a select-everything gesture is split.
const maxFlagUIDs = 500

type UIPreferences struct {
	ThemeMode           string   `json:"themeMode,omitempty"`
	ColorFamily         string   `json:"colorFamily,omitempty"`
	LayoutMode          string   `json:"layoutMode,omitempty"`
	DensityMode         string   `json:"densityMode,omitempty"`
	EnableThreading     *bool    `json:"enableThreading,omitempty"`
	ThemeIframeContent  *bool    `json:"themeIframeContent,omitempty"`
	ShowSenderAvatars   *bool    `json:"showSenderAvatars,omitempty"`
	ShowMessagePreviews *bool    `json:"showMessagePreviews,omitempty"`
	KeyboardShortcuts   *bool    `json:"keyboardShortcuts,omitempty"`
	CustomMailboxOrder  []string `json:"customMailboxOrder,omitempty"`
	// CalendarOrder is ALPS's sidebar order when the CalDAV server cannot
	// store it. A server that can store it is the source of the order.
	CalendarOrder []string `json:"calendarOrder,omitempty"`

	// UnsubscribedFolders names the folders the user unsubscribed from in
	// alps, oldest first. The sidebar puts such a folder behind its More row
	// for as long as the server still lists it unsubscribed. The server's own
	// subscription list cannot answer that by itself: it also holds every
	// folder unsubscribed in another client, and every folder a server that
	// does not subscribe on CREATE was given unsubscribed.
	UnsubscribedFolders []string `json:"unsubscribedFolders,omitempty"`
	// HiddenCalendars holds the paths of the calendars hidden in alps, oldest first.
	HiddenCalendars []string `json:"hiddenCalendars,omitempty"`
}

type Settings struct {
	MessagesPerPage int    `json:"messages_per_page,omitempty"`
	Signature       string `json:"signature,omitempty"`
	SignatureHTML   string `json:"signature_html,omitempty"`
	// SignatureStored says the formatted signature is in an entry of its own,
	// being too large for this record: see storedSignature.
	SignatureStored bool          `json:"signature_stored,omitempty"`
	From            string        `json:"from,omitempty"`
	PreferredView   string        `json:"preferred_view,omitempty"` // "html" or "text", defaults to "html"
	UI              UIPreferences `json:"ui,omitempty"`

	// General
	CheckMailInterval    int    `json:"check_mail_interval,omitempty"`
	AutoLogout           *int   `json:"auto_logout,omitempty"`
	DesktopNotifications bool   `json:"desktop_notifications"`
	SoundNotifications   bool   `json:"sound_notifications"`
	SortOrder            string `json:"sort_order,omitempty"`
	MessageSortCriteria  string `json:"message_sort_criteria,omitempty"`

	// Identity
	ReplyTo   string `json:"reply_to,omitempty"`
	BccMyself bool   `json:"bcc_myself"`
	// ReplyFromReceived starts a reply from the address of the user's the
	// original was sent to even when Identities does not list it.
	ReplyFromReceived bool `json:"reply_from_received,omitempty"`
	// Identities are the other addresses the user sends from, beside the
	// account's own, in the order the composer offers them.
	Identities []Identity `json:"identities,omitempty"`

	// Reading & Composing
	MarkReadTimeout   int    `json:"mark_read_timeout,omitempty"`
	ShowRemoteContent string `json:"show_remote_content,omitempty"`
	ComposeFormat     string `json:"compose_format,omitempty"`
	// ComposeMaximized opens a new message window maximized on a screen wide
	// enough to have the choice.
	ComposeMaximized bool `json:"compose_maximized,omitempty"`
	UndoTimeout      int  `json:"undo_timeout,omitempty"`
	// AfterRemove is what the reader shows once the open message is deleted
	// or moved away: "next" (the row below it), "previous" (the row above it)
	// or "list" (nothing). Empty is "next".
	AfterRemove string `json:"after_remove,omitempty"`

	// Localization
	Language   string `json:"language,omitempty"`
	HourFormat string `json:"hour_format,omitempty"`
	DateFormat string `json:"date_format,omitempty"`
	WeekStart  *int   `json:"week_start,omitempty"`

	// Calendar preferences, with duration in whole minutes.
	CalendarEventDuration int    `json:"calendar_event_duration,omitempty"`
	CalendarDefaultView   string `json:"calendar_default_view,omitempty"`
	CalendarLastUsedView  string `json:"calendar_last_used_view,omitempty"`
	// The collection preferred for new calendar events. Empty selects automatically.
	DefaultEventCalendar string `json:"default_event_calendar,omitempty"`
	CalendarDisplayZone  string `json:"calendar_display_zone,omitempty"`
}

// Identity is another address the user sends from: an alias, or an address
// of their own elsewhere that their mail server lets them send as. alps does
// not decide that; the mail server does, when the message is submitted.
type Identity struct {
	// Name is the display name a message from Address goes out under. Empty
	// is the account's own display name.
	Name    string `json:"name,omitempty"`
	Address string `json:"address"`
}

// The longest name and address an identity may have, in characters. How many
// identities the settings hold is the server's to set (max_identities,
// Options.IdentityLimit): the record is one METADATA entry, which servers
// cap, and the composer lists every identity in its From menu.
const (
	maxIdentityNameRunes    = 256
	maxIdentityAddressRunes = 254
)

// Both a saved identity and a one-off sender must be one bare address.
// Only the server supplies the display name.
func validSenderAddress(address string) bool {
	if utf8.RuneCountInString(address) > maxIdentityAddressRunes {
		return false
	}
	addr, err := mail.ParseAddress(address)
	return err == nil && addr.Name == "" && addr.Address == address
}

// checkIdentities holds the identities to their caps, and to one bare address
// each, none of them twice. `limit` is how many there may be. `own` is the
// account's address, which is never an identity of its own; empty where it is
// not known, as when a record is read.
func checkIdentities(identities []Identity, limit int, own string) error {
	if len(identities) > limit {
		return fmt.Errorf("identities: at most %d, not %d", limit, len(identities))
	}
	seen := make(map[string]bool, len(identities))
	for _, id := range identities {
		if utf8.RuneCountInString(id.Name) > maxIdentityNameRunes {
			return fmt.Errorf("identities: a name must be %d characters or fewer", maxIdentityNameRunes)
		}
		if !validSenderAddress(id.Address) {
			return fmt.Errorf("identities: %q is not an email address", id.Address)
		}
		key := strings.ToLower(id.Address)
		if own != "" && key == strings.ToLower(own) {
			return fmt.Errorf("identities: %q is the account's own address", id.Address)
		}
		if seen[key] {
			return fmt.Errorf("identities: %q twice", id.Address)
		}
		seen[key] = true
	}
	return nil
}

// errUnreadableSettings marks a saved settings record that does not decode.
var errUnreadableSettings = errors.New("the saved settings do not decode")

// loadSettings reads the account's settings over the defaults.
//
// A value of a type this version does not expect, as another version of alps
// may have written, keeps its default: encoding/json reads the rest, and the
// next save writes back a record this version can read. A record that does not
// decode at all is errUnreadableSettings, which readSettings removes.
func loadSettings(s provider.Store) (*Settings, error) {
	return loadSettingsWith(s.Get)
}

func loadSettingsWith(get func(key string, out interface{}) error) (*Settings, error) {
	settings := &Settings{
		MessagesPerPage:    50,
		PreferredView:      "html", // Default to HTML view
		SoundNotifications: true,
	}
	err := get(settingsKey, settings)
	var typeErr *json.UnmarshalTypeError
	var syntaxErr *json.SyntaxError
	switch {
	case err == nil || errors.Is(err, provider.ErrNoStoreEntry):
	case errors.As(err, &typeErr) && typeErr.Field != "":
		// Read around the one value.
	case errors.As(err, &typeErr) || errors.As(err, &syntaxErr):
		return nil, fmt.Errorf("%w: %w", errUnreadableSettings, err)
	default:
		return nil, err
	}
	// Set default if empty
	if settings.PreferredView == "" {
		settings.PreferredView = "html"
	}
	if settings.ShowRemoteContent == "" {
		settings.ShowRemoteContent = "ask"
	}
	if settings.SortOrder == "" {
		settings.SortOrder = "desc"
	}
	if settings.MessageSortCriteria == "" {
		settings.MessageSortCriteria = "date"
	}
	if settings.UI.ThemeMode == "" {
		settings.UI.ThemeMode = "auto"
	}
	if settings.UI.ColorFamily == "" {
		settings.UI.ColorFamily = "default"
	}
	if settings.UI.LayoutMode == "" {
		settings.UI.LayoutMode = "vertical"
	}
	if settings.UI.DensityMode == "" {
		settings.UI.DensityMode = "compact"
	}
	if settings.UI.ThemeIframeContent == nil {
		falseVal := false
		settings.UI.ThemeIframeContent = &falseVal
	}
	if err := settings.check(); err != nil {
		return nil, err
	}
	return settings, nil
}

// readSettings is loadSettings for a request. A saved record that does not
// decode at all is removed, and the account starts again from the defaults:
// no version of alps can read it, and keeping it kept the account from ever
// saving its settings again.
func readSettings(ctx *alps.Context) (*Settings, error) {
	store := ctx.Session.Store()
	return settingsFrom(ctx, store, store.Get)
}

// readFreshSettings reads the record as the server holds it now. The settings
// page shows it, and saves a change by writing it back whole: from the
// session's copy, that showed a change made in another browser only once the
// session ended, and wrote the old values back over it.
func readFreshSettings(ctx *alps.Context) (*Settings, error) {
	store := ctx.Session.Store()
	return settingsFrom(ctx, store, func(key string, out interface{}) error {
		return provider.GetFresh(store, key, out)
	})
}

func settingsFrom(ctx *alps.Context, store provider.Store, get func(string, interface{}) error) (*Settings, error) {
	settings, err := loadSettingsWith(get)
	if !errors.Is(err, errUnreadableSettings) {
		return settings, err
	}
	if putErr := store.Put(settingsKey, nil); putErr != nil {
		return nil, fmt.Errorf("failed to remove unreadable settings: %w", putErr)
	}
	ctx.Server.Logger().Printf("Removed unreadable settings of %s: %v", ctx.Session.Username(), err)
	return loadSettings(noSettings{})
}

// noSettings is a store without a settings record, for the defaults.
type noSettings struct{}

func (noSettings) Get(string, interface{}) error { return provider.ErrNoStoreEntry }
func (noSettings) Put(string, interface{}) error { return errors.New("no store") }

const maxSignatureRunes = 2048

func (s *Settings) check() error {
	if s.MessagesPerPage <= 0 || s.MessagesPerPage > maxMessagesPerPage {
		return fmt.Errorf("messages per page out of bounds: %v", s.MessagesPerPage)
	}
	if utf8.RuneCountInString(s.Signature) > maxSignatureRunes {
		return fmt.Errorf("signature must be 2048 characters or fewer")
	}
	if len(s.SignatureHTML) > maxSignatureHTML {
		return fmt.Errorf("signature HTML in the settings record exceeds 16 KiB")
	}
	if len(s.From) > 512 {
		return fmt.Errorf("full name must be 512 characters or fewer")
	}
	if s.PreferredView != "" && s.PreferredView != "html" && s.PreferredView != "text" {
		return fmt.Errorf("preferred view must be 'html' or 'text'")
	}
	if s.WeekStart != nil && *s.WeekStart != 0 && *s.WeekStart != 1 {
		return fmt.Errorf("week_start must be 0 or 1")
	}
	if !validAfterRemove(s.AfterRemove) {
		return fmt.Errorf("after_remove must be 'next', 'previous' or 'list'")
	}
	if err := checkUnsubscribedFolders(s.UI.UnsubscribedFolders); err != nil {
		return err
	}
	if err := checkHiddenCalendars(s.UI.HiddenCalendars); err != nil {
		return err
	}
	// A record is held to the most the limit can be set to, not to what it
	// is set to now: one saved under a higher limit still reads, and still
	// takes a change to any other setting. The limit in force is checked
	// where the list is written (identityLimitFor).
	if err := checkIdentities(s.Identities, alps.MaxIdentitiesCeiling, ""); err != nil {
		return err
	}
	return nil
}

// identityLimitFor is how many identities a save may leave an account that
// has `kept` of them: the server's limit, or what the account already has
// where that is more, as after the limit was lowered. Such an account can
// still edit and remove its identities, and adds none until it is under the
// limit again.
func identityLimitFor(options *alps.Options, kept int) int {
	return max(options.IdentityLimit(), kept)
}

// validAfterRemove reports whether value is one of the after_remove choices,
// or empty for the default.
func validAfterRemove(value string) bool {
	switch value {
	case "", "next", "previous", "list":
		return true
	}
	return false
}

// checkUnsubscribedFolders holds the list to its caps, and to one entry per
// folder: a name is a folder's, and the list is a set kept in order.
func checkUnsubscribedFolders(names []string) error {
	if len(names) > maxUnsubscribedFolders {
		return fmt.Errorf("unsubscribed folders: at most %d, not %d", maxUnsubscribedFolders, len(names))
	}
	seen := make(map[string]bool, len(names))
	size := 0
	for _, name := range names {
		if name == "" {
			return fmt.Errorf("unsubscribed folders: a folder without a name")
		}
		if seen[name] {
			return fmt.Errorf("unsubscribed folders: %q twice", name)
		}
		seen[name] = true
		size += len(name)
	}
	if size > maxUnsubscribedFoldersBytes {
		return fmt.Errorf("unsubscribed folders: names take %d bytes, at most %d", size, maxUnsubscribedFoldersBytes)
	}
	return nil
}

func checkHiddenCalendars(paths []string) error {
	return checkCalendarPaths("hidden calendars", paths, maxHiddenCalendars, maxHiddenCalendarBytes)
}

// checkCalendarOrder holds the order the frontend keeps for a CalDAV server
// that cannot store it, every listed calendar's path, to its caps.
func checkCalendarOrder(paths []string) error {
	return checkCalendarPaths("calendar order", paths, maxCalendarOrder, maxCalendarOrderBytes)
}

// checkCalendarPaths holds a list of calendar paths to at most maxPaths
// nonempty and unique paths, taking at most maxBytes together.
func checkCalendarPaths(what string, paths []string, maxPaths, maxBytes int) error {
	return checkNames(what, "paths", paths, maxPaths, maxBytes)
}

// checkMailboxOrder bounds both the folder names and their stored JSON.
func checkMailboxOrder(names []string) error {
	if err := checkNames("folder order", "names", names, maxMailboxOrder, maxMailboxOrderBytes); err != nil {
		return err
	}
	encoded, err := json.Marshal(names)
	if err != nil {
		return err
	}
	if len(encoded) > maxStoredMailboxOrderBytes {
		return fmt.Errorf("folder order: encoded names take at most %d bytes including JSON delimiters", maxStoredMailboxOrderBytes)
	}
	return nil
}

// checkNames holds a list to at most maxNames nonempty and unique entries,
// taking at most maxBytes together. noun is what the entries are, for the
// error.
func checkNames(what, noun string, names []string, maxNames, maxBytes int) error {
	if len(names) > maxNames {
		return fmt.Errorf("%s: at most %d %s", what, maxNames, noun)
	}
	seen := make(map[string]bool, len(names))
	size := 0
	for _, name := range names {
		if name == "" || seen[name] {
			return fmt.Errorf("%s: %s must be nonempty and unique", what, noun)
		}
		seen[name] = true
		size += len(name)
	}
	if size > maxBytes {
		return fmt.Errorf("%s: %s take at most %d bytes", what, noun, maxBytes)
	}
	return nil
}

// listingSettings is everything about a listing that the settings decide: how
// many messages a page holds, the order they are in, and whether rows are
// conversations. A cached page is only wrong if one of these changed.
func listingSettings(s *Settings) [4]string {
	threading := "server"
	if s.UI.EnableThreading != nil {
		threading = strconv.FormatBool(*s.UI.EnableThreading)
	}
	return [4]string{strconv.Itoa(s.MessagesPerPage), s.SortOrder, s.MessageSortCriteria, threading}
}

func parseWeekStartOption(val interface{}) int {
	switch v := val.(type) {
	case int:
		if v == 0 || v == 1 {
			return v
		}
	case int64:
		if v == 0 || v == 1 {
			return int(v)
		}
	case float64:
		if v == 0 || v == 1 {
			return int(v)
		}
	case string:
		switch strings.ToLower(strings.TrimSpace(v)) {
		case "0", "sunday", "sun":
			return 0
		case "1", "monday", "mon":
			return 1
		}
	}
	return 1
}

// Only the settings API inherits domain preferences. Other reads, including
// those during sign-in, must not start a lookup before authentication ends.
//
// The map names the fields supplied by the domain. Even an empty map tells
// the browser to leave a missing record alone: auto-saving a language after
// a failed lookup would prevent the next session from trying again. A nil
// map means an existing record or a deployment without domain defaults.
func accountSettings(ctx *alps.Context, store provider.Store, get func(string, interface{}) error, defaults func() alps.DomainDefaults) (*Settings, map[string]bool, error) {
	missing := false
	settings, err := settingsFrom(ctx, store, func(key string, out interface{}) error {
		err := get(key, out)
		missing = errors.Is(err, provider.ErrNoStoreEntry)
		return err
	})
	if err != nil || !missing || defaults == nil {
		return settings, nil, err
	}
	inherited := make(map[string]bool)
	d := defaults()
	if d.Theme != "" {
		settings.UI.ColorFamily = d.Theme
		inherited["theme"] = true
	}
	if d.Mode != "" {
		settings.UI.ThemeMode = d.Mode
		inherited["mode"] = true
	}
	if d.Language != "" {
		settings.Language = d.Language
		inherited["language"] = true
	}
	if d.Signature != "" && utf8.RuneCountInString(d.Signature) <= maxSignatureRunes {
		settings.Signature = d.Signature
		inherited["signature"] = true
	}
	if d.AutoLogout != nil {
		v := *d.AutoLogout
		settings.AutoLogout = &v
		inherited["auto_logout"] = true
	}
	if d.HourFormat != "" {
		settings.HourFormat = d.HourFormat
		inherited["hour_format"] = true
	}
	if d.DateFormat != "" {
		settings.DateFormat = d.DateFormat
		inherited["date_format"] = true
	}
	if d.WeekStart != nil {
		v := *d.WeekStart
		settings.WeekStart = &v
		inherited["week_start"] = true
	}
	if d.CalendarDisplayZone != "" {
		settings.CalendarDisplayZone = d.CalendarDisplayZone
		inherited["calendar_display_zone"] = true
	}
	if d.ShowRemoteContent != "" {
		settings.ShowRemoteContent = d.ShowRemoteContent
		inherited["show_remote_content"] = true
	}
	if d.ComposeFormat != "" {
		settings.ComposeFormat = d.ComposeFormat
		inherited["compose_format"] = true
	}
	if d.PreferredView != "" {
		settings.PreferredView = d.PreferredView
		inherited["preferred_view"] = true
	}
	if d.Layout != "" {
		settings.UI.LayoutMode = d.Layout
		inherited["layout"] = true
	}
	if d.Density != "" {
		settings.UI.DensityMode = d.Density
		inherited["density"] = true
	}
	if d.EnableThreading != nil {
		v := *d.EnableThreading
		settings.UI.EnableThreading = &v
		inherited["enable_threading"] = true
	}
	if d.CalendarEventDuration != nil {
		settings.CalendarEventDuration = *d.CalendarEventDuration
		inherited["calendar_event_duration"] = true
	}
	return settings, inherited, nil
}

func handleSettings(ctx *alps.Context) error {
	store := ctx.Session.Store()
	opts := ctx.Server.Options.Domain
	var brandingCh chan alps.DomainBranding
	if ctx.Request.Method != http.MethodPut && opts.BrandingEndpoint != "" {
		brandingCh = make(chan alps.DomainBranding, 1)
		reqCtx := ctx.Request.Context()
		safego.Go("domain branding lookup", safego.Log(ctx.Server.Logger().Slog()), func() {
			var b alps.DomainBranding
			defer func() { brandingCh <- b }()
			b = ctx.Session.DomainBranding(reqCtx, opts)
		})
	}
	var defaults func() alps.DomainDefaults
	if opts.DefaultsEndpoint != "" {
		defaults = func() alps.DomainDefaults { return ctx.Session.DomainDefaults(ctx.Request.Context(), opts) }
	}
	settings, inherited, err := accountSettings(ctx, store, func(key string, out interface{}) error {
		return provider.GetFresh(store, key, out)
	}, defaults)
	if err != nil {
		return fmt.Errorf("failed to load settings: %w", err)
	}

	if inherited["auto_logout"] && settings.AutoLogout != nil && ctx.Server != nil && ctx.Server.Sessions != nil {
		dur := ctx.Server.Sessions.CalculateSessionDurationForVal(settings.AutoLogout)
		if *settings.AutoLogout == 0 {
			if capMin := int(dur / time.Minute); dur < 8760*time.Hour && capMin > 0 {
				settings.AutoLogout = &capMin
			}
		} else if capMin := int(dur / time.Minute); capMin < *settings.AutoLogout {
			settings.AutoLogout = &capMin
		}
		if ctx.Request.Method != http.MethodPut && ctx.Session != nil {
			ctx.Session.UpdateDuration(dur)
		}
	}

	if settings.SignatureStored && ctx.Request.Method != http.MethodPut {
		if err := settings.readStoredSignature(store); err != nil {
			return err
		}
	}

	if ctx.Request.Method == http.MethodPut {
		signatureWasStored := settings.SignatureStored
		// What a cached listing page was READ under, before this write changes
		// anything: see the invalidation below.
		listedAs := listingSettings(settings)

		if strings.HasPrefix(ctx.Request.Header.Get("Content-Type"), "application/json") {
			var req struct {
				MessagesPerPage *int           `json:"messages_per_page"`
				Signature       *string        `json:"signature"`
				SignatureHTML   *string        `json:"signature_html"`
				From            *string        `json:"from"`
				PreferredView   *string        `json:"preferred_view"`
				UI              *UIPreferences `json:"ui"`

				CheckMailInterval    *int  `json:"check_mail_interval"`
				AutoLogout           *int  `json:"auto_logout"`
				DesktopNotifications *bool `json:"desktop_notifications"`
				SoundNotifications   *bool `json:"sound_notifications"`

				ReplyTo           *string     `json:"reply_to"`
				BccMyself         *bool       `json:"bcc_myself"`
				ReplyFromReceived *bool       `json:"reply_from_received"`
				Identities        *[]Identity `json:"identities"`

				MarkReadTimeout   *int    `json:"mark_read_timeout"`
				ShowRemoteContent *string `json:"show_remote_content"`
				ComposeFormat     *string `json:"compose_format"`
				ComposeMaximized  *bool   `json:"compose_maximized"`
				UndoTimeout       *int    `json:"undo_timeout"`
				AfterRemove       *string `json:"after_remove"`

				Language            *string `json:"language"`
				HourFormat          *string `json:"hour_format"`
				DateFormat          *string `json:"date_format"`
				WeekStart           *int    `json:"week_start"`
				SortOrder           *string `json:"sort_order"`
				MessageSortCriteria *string `json:"message_sort_criteria"`

				CalendarEventDuration *int    `json:"calendar_event_duration"`
				CalendarDefaultView   *string `json:"calendar_default_view"`
				CalendarLastUsedView  *string `json:"calendar_last_used_view"`
				DefaultEventCalendar  *string `json:"default_event_calendar"`
				CalendarDisplayZone   *string `json:"calendar_display_zone"`
			}
			if err := ctx.BindJSON(&req); err != nil {
				return ctx.RespondBindError(err)
			}
			if req.MessagesPerPage != nil && *req.MessagesPerPage != 0 {
				settings.MessagesPerPage = *req.MessagesPerPage
			}
			if req.Signature != nil {
				// The text and its formatting change together. A plain edit
				// (including one from an older client) removes any old HTML.
				settings.Signature = *req.Signature
				settings.SignatureHTML = ""
				settings.SignatureStored = false
			}
			if req.SignatureHTML != nil {
				// The plain alternative of a logo alone is empty.
				if req.Signature == nil {
					return alps.NewHTTPError(http.StatusBadRequest, errors.New("formatted signatures require a text field"))
				}
				settings.SignatureHTML = *req.SignatureHTML
			}
			if req.From != nil {
				settings.From = *req.From
			}
			if req.PreferredView != nil {
				settings.PreferredView = *req.PreferredView
			}
			if req.UI != nil {
				if req.UI.ThemeMode != "" {
					settings.UI.ThemeMode = req.UI.ThemeMode
				}
				if req.UI.ColorFamily != "" {
					settings.UI.ColorFamily = req.UI.ColorFamily
				}
				if req.UI.LayoutMode != "" {
					settings.UI.LayoutMode = req.UI.LayoutMode
				}
				if req.UI.DensityMode != "" {
					settings.UI.DensityMode = req.UI.DensityMode
				}
				if req.UI.EnableThreading != nil {
					settings.UI.EnableThreading = req.UI.EnableThreading
				}
				if req.UI.ThemeIframeContent != nil {
					settings.UI.ThemeIframeContent = req.UI.ThemeIframeContent
				}
				if req.UI.ShowSenderAvatars != nil {
					settings.UI.ShowSenderAvatars = req.UI.ShowSenderAvatars
				}
				if req.UI.ShowMessagePreviews != nil {
					settings.UI.ShowMessagePreviews = req.UI.ShowMessagePreviews
				}
				if req.UI.KeyboardShortcuts != nil {
					settings.UI.KeyboardShortcuts = req.UI.KeyboardShortcuts
				}
				// The folder order and the calendar order are held to their
				// caps only when the list is written, so that a record saved
				// before them still loads and takes a change to any other
				// setting.
				if req.UI.CustomMailboxOrder != nil {
					if err := checkMailboxOrder(req.UI.CustomMailboxOrder); err != nil {
						return alps.NewHTTPError(http.StatusBadRequest, err)
					}
					settings.UI.CustomMailboxOrder = req.UI.CustomMailboxOrder
				}
				if req.UI.CalendarOrder != nil {
					if err := checkCalendarOrder(req.UI.CalendarOrder); err != nil {
						return alps.NewHTTPError(http.StatusBadRequest, err)
					}
					settings.UI.CalendarOrder = req.UI.CalendarOrder
				}
				// An empty list is a list: the last folder subscribed to again.
				if req.UI.UnsubscribedFolders != nil {
					settings.UI.UnsubscribedFolders = req.UI.UnsubscribedFolders
				}
				if req.UI.HiddenCalendars != nil {
					settings.UI.HiddenCalendars = req.UI.HiddenCalendars
				}
			}

			// Merge new fields
			if req.CheckMailInterval != nil {
				settings.CheckMailInterval = *req.CheckMailInterval
			}
			if req.AutoLogout != nil {
				settings.AutoLogout = req.AutoLogout
				if ctx.Session != nil {
					newDuration := ctx.Server.Sessions.CalculateSessionDurationForVal(settings.AutoLogout)
					ctx.Session.UpdateDuration(newDuration)
				}
			}
			if req.DesktopNotifications != nil {
				settings.DesktopNotifications = *req.DesktopNotifications
			}
			if req.SoundNotifications != nil {
				settings.SoundNotifications = *req.SoundNotifications
			}
			if req.ReplyTo != nil {
				if _, err := replyToAddress(*req.ReplyTo); err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, err.Error())
				}
				settings.ReplyTo = strings.TrimSpace(*req.ReplyTo)
			}
			if req.BccMyself != nil {
				settings.BccMyself = *req.BccMyself
			}
			if req.ReplyFromReceived != nil {
				settings.ReplyFromReceived = *req.ReplyFromReceived
			}
			// An empty list is a list: the last identity removed. The
			// account's own address is not one: the composer always offers
			// it. Held to that only when the list is written, so that a
			// record from before the account's address was known still takes
			// a change to any other setting.
			if req.Identities != nil {
				limit := identityLimitFor(ctx.Server.Options, len(settings.Identities))
				settings.Identities = *req.Identities
				if err := checkIdentities(settings.Identities, limit, ctx.Session.Address()); err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, err)
				}
			}
			if req.MarkReadTimeout != nil {
				settings.MarkReadTimeout = *req.MarkReadTimeout
			}
			if req.ShowRemoteContent != nil {
				settings.ShowRemoteContent = *req.ShowRemoteContent
			}
			if req.ComposeMaximized != nil {
				settings.ComposeMaximized = *req.ComposeMaximized
			}
			if req.ComposeFormat != nil {
				settings.ComposeFormat = *req.ComposeFormat
			}
			if req.UndoTimeout != nil {
				settings.UndoTimeout = *req.UndoTimeout
			}
			if req.AfterRemove != nil {
				if !validAfterRemove(*req.AfterRemove) {
					return alps.NewHTTPError(http.StatusBadRequest, "invalid after_remove: must be 'next', 'previous' or 'list'")
				}
				settings.AfterRemove = *req.AfterRemove
			}
			if req.Language != nil {
				settings.Language = *req.Language
			}
			if req.HourFormat != nil {
				settings.HourFormat = *req.HourFormat
			}
			if req.DateFormat != nil {
				settings.DateFormat = *req.DateFormat
			}
			if req.SortOrder != nil {
				settings.SortOrder = *req.SortOrder
			}
			if req.MessageSortCriteria != nil {
				settings.MessageSortCriteria = *req.MessageSortCriteria
			}
			if req.WeekStart != nil && (*req.WeekStart == 0 || *req.WeekStart == 1) {
				settings.WeekStart = req.WeekStart
			}
			if req.CalendarEventDuration != nil {
				duration := *req.CalendarEventDuration
				if duration < 1 || duration > 24*60 {
					return alps.NewHTTPError(http.StatusBadRequest, "calendar event duration must be between 1 and 1440 minutes")
				}
				settings.CalendarEventDuration = duration
			}
			if req.CalendarDisplayZone != nil {
				zone := *req.CalendarDisplayZone
				if len(zone) > 64 || zone == "Local" {
					return alps.NewHTTPError(http.StatusBadRequest, "invalid calendar display time zone")
				}
				if _, err := time.LoadLocation(zone); err != nil {
					return alps.NewHTTPError(http.StatusBadRequest, "invalid calendar display time zone")
				}
				settings.CalendarDisplayZone = zone
			}
			if req.CalendarDefaultView != nil {
				switch *req.CalendarDefaultView {
				case "day", "week", "month", "year", "last-used":
					settings.CalendarDefaultView = *req.CalendarDefaultView
				default:
					return alps.NewHTTPError(http.StatusBadRequest, "invalid default calendar view")
				}
			}
			if req.CalendarLastUsedView != nil {
				switch *req.CalendarLastUsedView {
				case "day", "week", "month", "year", "agenda":
					settings.CalendarLastUsedView = *req.CalendarLastUsedView
				default:
					return alps.NewHTTPError(http.StatusBadRequest, "invalid last-used calendar view")
				}
			}
			if req.DefaultEventCalendar != nil {
				// The path shares the account's bounded METADATA entry.
				if len(*req.DefaultEventCalendar) > 4096 {
					return alps.NewHTTPError(http.StatusBadRequest, "default event calendar path is too long")
				}
				settings.DefaultEventCalendar = *req.DefaultEventCalendar
			}
		} else {
			settings.MessagesPerPage, err = strconv.Atoi(ctx.FormValue("messages_per_page"))
			if err != nil {
				return alps.NewHTTPError(http.StatusBadRequest, "invalid messages per page: %v", err)
			}
			settings.Signature = ctx.FormValue("signature")
			settings.SignatureHTML = ""
			settings.SignatureStored = false
			settings.From = ctx.FormValue("from")
			settings.PreferredView = ctx.FormValue("preferred_view")
			if settings.PreferredView == "" {
				settings.PreferredView = "html"
			}
			if ws := ctx.FormValue("week_start"); ws != "" {
				if parsed, err := strconv.Atoi(ws); err == nil && (parsed == 0 || parsed == 1) {
					settings.WeekStart = &parsed
				}
			}
		}

		if settings.PreferredView == "" {
			settings.PreferredView = "html"
		}
		if settings.ShowRemoteContent == "" {
			settings.ShowRemoteContent = "ask"
		}

		signature, err := settings.splitSignature()
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
		if err := settings.check(); err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		}
		// Before the record that points to it: a failure between the two then
		// never leaves the record with the formatting of an earlier version.
		if signature != nil {
			if err := store.Put(signatureKey, signature); errors.Is(err, provider.ErrStoreRefused) {
				// A browser drops a refused signature. It would send one that
				// failed again, along with every setting changed after it.
				return alps.NewHTTPError(http.StatusBadRequest, err)
			} else if err != nil {
				return fmt.Errorf("failed to save signature: %w", err)
			}
		}
		if err := store.Put(settingsKey, settings); errors.Is(err, provider.ErrStoreRefused) {
			return alps.NewHTTPError(http.StatusBadRequest, err)
		} else if err != nil {
			return fmt.Errorf("failed to save settings: %w", err)
		}
		if signatureWasStored && !settings.SignatureStored {
			// Nothing points to it any more, so one that stays does no harm.
			if err := store.Put(signatureKey, nil); err != nil {
				ctx.Server.Logger().Printf("Failed to remove the previous signature of %s: %v", ctx.Session.Username(), err)
			}
		}

		// Only when this write changed what a listing IS.
		//
		// Every settings write dropped every cached page of every mailbox —
		// and the frontend writes settings for things that have nothing to do
		// with listings: the theme, the layout, the signature, and once per
		// sign-in the address it just learned. The page a reader is looking at
		// was thrown away seconds after it was read, every time, and with it
		// the conversations assembled from it (see listedThreadUIDs).
		if listedAs != listingSettings(settings) {
			cache := ctx.Session.Cache()
			for _, key := range cache.GetKeysWithPrefix("messages:") {
				cache.Delete(key)
			}
			for _, key := range cache.GetKeysWithPrefix("thread:") {
				cache.Delete(key)
			}
		}

		return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
	}

	var mailboxes []MailboxInfo
	hasThreadCapability := false
	canSearchAllFolders := false
	err = ctx.Session.DoMailWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		mailboxes, err = listMailboxesWithProvider(p)
		if err != nil {
			return err
		}
		type threadCapable interface {
			HasThreadCapability() bool
		}
		if tc, ok := p.(threadCapable); ok {
			hasThreadCapability = tc.HasThreadCapability()
		}
		type allFolderSearcher interface {
			CanSearchAllFolders() bool
		}
		if afs, ok := p.(allFolderSearcher); ok {
			canSearchAllFolders = afs.CanSearchAllFolders()
		}
		return nil
	})
	if err != nil {
		return err
	}

	if !hasThreadCapability {
		f := false
		settings.UI.EnableThreading = &f
	} else if settings.UI.EnableThreading == nil {
		settings.UI.EnableThreading = &hasThreadCapability
	}

	if settings.WeekStart == nil {
		weekStart := 1
		if caldavCfg, ok := ctx.Server.Options.Plugins["caldav"]; ok && caldavCfg.Options != nil {
			if v, exists := caldavCfg.Options["week_start"]; exists {
				weekStart = parseWeekStartOption(v)
			} else if v, exists := caldavCfg.Options["first_day_of_week"]; exists {
				weekStart = parseWeekStartOption(v)
			}
		}
		settings.WeekStart = &weekStart
	}

	if settings.AutoLogout == nil {
		minutes := int(ctx.Server.Sessions.CalculateSessionDurationForVal(nil) / time.Minute)
		if minutes < 0 {
			minutes = 0
		}
		settings.AutoLogout = &minutes
	}

	maxAttachmentMiB := float64(ctx.Session.AttachmentSizeLimit()) / (1 << 20)

	var branding alps.DomainBranding
	if brandingCh != nil {
		branding = <-brandingCh
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{
		"Settings":            settings,
		"DomainDefaults":      inherited,
		"Branding":            branding,
		"Mailboxes":           mailboxes,
		"AutoLogout":          settings.AutoLogout,
		"MaxAttachmentMiB":    maxAttachmentMiB,
		"MaxIdentities":       ctx.Server.Options.IdentityLimit(),
		"AllowCustomFrom":     ctx.Server.Options.SMTP.AllowCustomFrom,
		"HasThreadCapability": hasThreadCapability,
		"CanSearchAllFolders": canSearchAllFolders,
		// Whether the pages are to open the event stream (see handleEvents).
		"PushNewMail": ctx.Server.Sessions.PushNewMail(),
		// The release the server was built as, shown at the foot of the
		// Settings section list; empty when the build did not name one.
		"Version": ctx.Server.Options.Version,
	})
}

func handleSettingsAccounts(ctx *alps.Context) error {
	linkedAccounts, err := ctx.Session.GetLinkedAccounts()
	if err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": "failed to load linked accounts: " + err.Error()})
	}

	// Report the session's verification separately from the stored list.
	return ctx.JSON(http.StatusOK, map[string]any{
		"accounts":          linkedAccounts.Accounts,
		"link_requires_2fa": !ctx.Session.IsAuthenticated2FA(),
	})
}

func handleAddAccount(ctx *alps.Context) error {
	username := alps.TrimLoginName(ctx.FormValue("username"))
	password := ctx.FormValue("password")
	displayName := ctx.FormValue("display_name")

	if username == "" || password == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Username and password are required"})
	}

	// Linking signs in to the other account under this name, which is trimmed
	// and held to the rule as a name at the sign-in form is (see
	// alps.CheckLoginName).
	if alps.CheckLoginName(username) != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "invalid_login_name"})
	}

	if ctx.Server.Options.LoginKey == nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Account linking requires login key to be configured"})
	}

	if strings.EqualFold(username, ctx.Session.Username()) {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "You cannot link your own account"})
	}
	if !ctx.Session.IsAuthenticated2FA() {
		return respondTwoFactorRequired(ctx)
	}

	// Linking signs in to the other account with the password given: a
	// sign-in like one at the login form, which counts against the login
	// limits for that account and the address it comes from, and gets no
	// budget of its own.
	if allowed, reason, retryAfter := ctx.Server.RateLimiter.CheckLoginAllowed(ctx.Request, username); !allowed {
		ctx.Server.Logger().Printf("Linked accounts: linking %s rate limited", username)
		seconds := ctx.RetryAfter(retryAfter)
		return ctx.JSON(http.StatusTooManyRequests, map[string]interface{}{
			"error":       reason,
			"retry_after": seconds,
		})
	}

	// A failed confirmation counts against this account. A successful one
	// continues to the target sign-in, which records this request once.
	if ok, err := checkCurrentPassword(ctx, ctx.FormValue("current_password"), false); !ok {
		return err
	}
	err := ctx.Session.AddLinkedAccount(username, password, displayName)
	// A link refused before the password was tried records nothing. Only a
	// refusal while signing in to the target counts as a bad password. A
	// backend or metadata error still consumes the IP attempt budget without
	// changing the target account's failure history.
	if !errors.Is(err, alps.ErrCannotLinkSelf) && !errors.Is(err, alps.ErrLoginKeyRequired) {
		switch {
		case err == nil || errors.Is(err, alps.ErrAccountAlreadyLinked):
			ctx.Server.RateLimiter.RecordLoginAttempt(ctx.Request, username, true)
		case errors.Is(err, alps.ErrLinkedCredentialsRefused):
			ctx.Server.RateLimiter.RecordLoginAttempt(ctx.Request, username, false)
		default:
			ctx.Server.RateLimiter.RecordLoginError(ctx.Request)
		}
	}
	if errors.Is(err, alps.ErrLinkNeedsSecondFactor) {
		return ctx.JSON(http.StatusForbidden, map[string]string{"error": "linked_account_requires_2fa"})
	}
	if err != nil {
		errorMsg := fmt.Sprintf("Failed to add account: %v", err)
		if errors.Is(err, alps.ErrAccountAlreadyLinked) {
			errorMsg = "This account is already linked"
		} else if errors.Is(err, alps.ErrCannotLinkSelf) {
			errorMsg = "You cannot link your own account"
		} else if errors.Is(err, alps.ErrLinkedCredentialsRefused) {
			errorMsg = "Authentication failed. Please check your credentials."
		}

		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": errorMsg})
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
}

func handleRemoveAccount(ctx *alps.Context) error {
	username, err := url.PathUnescape(ctx.Param("id"))
	if err != nil || username == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "username required"})
	}

	err = ctx.Session.RemoveLinkedAccount(username)
	if errors.Is(err, alps.ErrReverseLinkNotCleared) {
		// The link IS gone from this account — reporting a failure would invite a
		// retry that cannot help. But this user's credential is still stored in
		// the other mailbox, and they are entitled to know that rather than be
		// told it all went fine.
		return ctx.JSON(http.StatusOK, map[string]interface{}{
			"ok":      true,
			"warning": "reverse_link_not_cleared",
		})
	}
	if err != nil {
		return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": fmt.Sprintf("Failed to remove account: %v", err)})
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
}

func handleSwitchAccount(ctx *alps.Context) error {
	if ctx.Request.Method != http.MethodPost {
		return alps.NewHTTPError(http.StatusMethodNotAllowed)
	}

	targetUsername := ctx.FormValue("username")
	if targetUsername == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "username required")
	}

	// Whether the session outlives the browser, as the box said at sign-in.
	// The login token holds it, and the new account's session and token are
	// issued the same way.
	origUsername, _, _, kept := ctx.GetLoginToken()

	// Switch to the linked account (creates new session)
	newSession, err := ctx.Server.Sessions.SwitchAccount(ctx.Session, targetUsername)
	if err != nil {
		return accountSwitchFailure(ctx, err)
	}

	// Check if the target account has 2FA enabled
	has2FA := newSession.Requires2FA()

	// Check if we should skip 2FA for trusted linked accounts
	skipTwoFA := false
	if has2FA {
		trustLinked, err := newSession.TrustsLinkedAccounts()
		if err != nil {
			ctx.Server.Logger().Printf("Failed to check trust_linked_accounts for %s: %v", targetUsername, err)
			trustLinked = false
		}

		// Skip 2FA if:
		// 1. Target account trusts linked accounts
		// 2. Current session was authenticated with 2FA
		if trustLinked && ctx.Session.IsAuthenticated2FA() {
			skipTwoFA = true
		}
	}

	if has2FA && !skipTwoFA {
		// 2FA required - set up pending session and redirect to WebAuthn verification
		ctx.SetCookie(&http.Cookie{
			Name:     "alps_2fa_pending",
			Value:    newSession.Token(),
			Path:     "/",
			HttpOnly: true,
			SameSite: http.SameSiteStrictMode,
			Secure:   ctx.IsEffectiveHTTPS(),
			MaxAge:   300, // 5 minutes
		})

		newSession.SetData(keptSignedInData, kept)

		ctx.Server.Logger().Slog().Info("account switch awaits second factor",
			"user", ctx.Session.Username(),
			"to", targetUsername,
			"ip", ctx.ClientIP(),
			"session", newSession.ID())

		// Worked out before the old session goes.
		awaited := secondFactorAwaited(ctx, newSession)

		// Close the old session
		ctx.Session.CloseWithReason("switched")

		// Clear the old session cookie so Auth middleware doesn't try to restore it
		ctx.SetSession(nil)

		// Don't set the session cookie yet - will be set after 2FA verification
		return ctx.JSON(http.StatusOK, awaited)
	}

	// No 2FA (or trusted linked account) - complete the switch immediately
	ctx.Server.Logger().Slog().Info("account switch",
		"user", ctx.Session.Username(),
		"to", targetUsername,
		"ip", ctx.ClientIP(),
		"session", newSession.ID(),
		"2fa_trusted", skipTwoFA)

	// Close the old session
	ctx.Session.CloseWithReason("switched")

	// If we skipped 2FA due to trust, mark new session as 2FA authenticated
	if skipTwoFA {
		newSession.SetAuthenticated2FA(true)
	}

	// Set new session cookie
	ctx.SetSessionWithExpiry(newSession, kept)

	// Update login token for new account, preserving persistence choice
	if origUsername != "" {
		ctx.SetSessionLoginToken(newSession, kept, nil)
	}

	return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
}

func handleProxy(ctx *alps.Context) error {
	urlStr := ctx.QueryParam("url")
	if urlStr == "" {
		return alps.NewHTTPError(http.StatusBadRequest, "missing url parameter")
	}

	u, err := url.Parse(urlStr)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return alps.NewHTTPError(http.StatusBadRequest, "invalid url")
	}

	// Fetch through the egress-safe client: attacker-influenced URL, so block
	// internal/metadata addresses, bound with timeouts, and cap redirects.
	client := newSafeHTTPClient(20 * time.Second)
	resp, err := client.Get(u.String())
	if err != nil {
		return alps.NewHTTPError(http.StatusBadGateway, "failed to fetch resource")
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return alps.NewHTTPError(http.StatusBadGateway, "failed to fetch resource")
	}

	mediaType, _, err := mime.ParseMediaType(resp.Header.Get("Content-Type"))
	if err != nil {
		mediaType = "application/octet-stream"
	}

	allowedPrefixes := []string{"image/", "font/", "text/css", "application/font", "application/x-font"}
	allowed := false
	for _, prefix := range allowedPrefixes {
		if strings.HasPrefix(mediaType, prefix) {
			allowed = true
			break
		}
	}
	if !allowed {
		return alps.NewHTTPError(http.StatusBadRequest, "invalid resource type")
	}

	maxSize := 5 * 1024 * 1024 // 5 MiB cap
	size, err := strconv.Atoi(resp.Header.Get("Content-Length"))
	if err == nil {
		if size > maxSize {
			return alps.NewHTTPError(http.StatusBadRequest, "resource too large")
		}
		ctx.Response.Header().Set("Content-Length", strconv.Itoa(size))
	}

	// The message frame and domain branding use these as subresources.
	// Keep the upstream body sandboxed even when opened as a document.
	ctx.Response.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	ctx.Response.Header().Set("X-Content-Type-Options", "nosniff")
	ctx.Response.Header().Set("Content-Disposition", "attachment")

	lr := io.LimitedReader{R: resp.Body, N: int64(maxSize)}
	return ctx.Stream(http.StatusOK, mediaType, &lr)
}

// A failed target sign-in must never sign out the account the user is still in.
func accountSwitchFailure(ctx *alps.Context, err error) error {
	ctx.Server.Logger().Errorf("Switching linked account: %v", err)
	status, code := http.StatusServiceUnavailable, "service_unavailable"
	switch {
	case errors.Is(err, alps.ErrAccountNotFound):
		status, code = http.StatusNotFound, "account_not_found"
	case errors.Is(err, alps.ErrRelinkRequired), errors.Is(err, alps.ErrLoginKeyRequired), errors.Is(err, alps.ErrLinkedCredentialsRefused):
		status, code = http.StatusConflict, "relink_required"
	case errors.Is(err, alps.ErrLinkedAccountUnavailable):
		// This failure belongs to the target, rather than the account whose
		// active session the browser still holds.
	default:
		return fmt.Errorf("failed to read the current account's linked accounts: %w", err)
	}
	return ctx.JSON(status, map[string]string{"error": code})
}
