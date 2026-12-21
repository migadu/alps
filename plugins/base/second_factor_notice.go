package alpsbase

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"mime"
	"net/mail"
	"strings"
	"sync"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// Whoever reaches the second step has given the account's password. When the
// codes entered there are then refused, the owner is told: a message is placed
// in the account's INBOX, unread, saying when and from where, and that the
// password should be changed if it was not them. The second factor guards the
// webmail only, so a password someone else knows still opens the mail over
// IMAP, and the owner is the one who can end that.
//
// The message is stored over the connection the pending sign-in already
// holds. Nothing is sent: it needs no SMTP server, and it reaches every mail
// program the account is read with.
//
// It is written after secondFactorNoticeAfter refused codes for the mailbox
// within secondFactorNoticeWindow, on this node, whether they came in one
// sign-in or in several, and when a code is turned away because the mailbox's
// refused codes reached their limit. An account gets one in
// secondFactorNoticeEvery at most: the time of the last is kept in the
// account's store, for every node, and in this node's memory, for a store
// that forgets.
const (
	secondFactorNoticeAfter  = 3
	secondFactorNoticeWindow = time.Hour
	secondFactorNoticeEvery  = 24 * time.Hour

	// secondFactorNoticeKey is the store entry that keeps when the account
	// was last told.
	secondFactorNoticeKey = "second_factor_notice"
)

// secondFactorNoticeNow is the clock, for a test to set.
var secondFactorNoticeNow = time.Now

type secondFactorNoticeRecord struct {
	At time.Time `json:"at"`
}

// refusedCodes counts each mailbox's refused codes on this node, and
// remembers when each mailbox was last told.
var refusedCodes = struct {
	sync.Mutex
	counts map[refusedCodesOf]refusedCodeCount
	told   map[refusedCodesOf]time.Time
}{counts: map[refusedCodesOf]refusedCodeCount{}, told: map[refusedCodesOf]time.Time{}}

// refusedCodesOf names a mailbox of a server. A process runs one server;
// tests run many, each with mailboxes of the same names.
type refusedCodesOf struct {
	server  *alps.Server
	mailbox string
}

func refusedCodesKey(ctx *alps.Context, session *alps.Session) refusedCodesOf {
	return refusedCodesOf{ctx.Server, strings.ToLower(session.Address())}
}

type refusedCodeCount struct {
	since time.Time
	n     int
}

// forgetOldRefusals keeps the two maps from growing without end. Called with
// the lock held.
func forgetOldRefusals(now time.Time) {
	if len(refusedCodes.counts)+len(refusedCodes.told) < 4096 {
		return
	}
	for who, c := range refusedCodes.counts {
		if now.Sub(c.since) > secondFactorNoticeWindow {
			delete(refusedCodes.counts, who)
		}
	}
	for who, at := range refusedCodes.told {
		if now.Sub(at) > secondFactorNoticeEvery {
			delete(refusedCodes.told, who)
		}
	}
}

// secondFactorGiven ends the mailbox's count of refused codes: the owner
// mistyped, and then signed in.
func secondFactorGiven(ctx *alps.Context, session *alps.Session) {
	refusedCodes.Lock()
	delete(refusedCodes.counts, refusedCodesKey(ctx, session))
	refusedCodes.Unlock()
}

// codeRefused counts a code refused for the pending sign-in's mailbox, and
// tells the owner once there have been enough. limited says the code was
// turned away by a rate limit, unread. That is reason enough by itself when
// the limit is the one on the mailbox's refused codes, which the nodes count
// together, and none when other sign-ins reached it: the code may have been
// right. It never fails: the answer to the code is the same whether or not
// the owner could be told.
func codeRefused(ctx *alps.Context, session *alps.Session, limited bool) {
	who := refusedCodesKey(ctx, session)
	now := secondFactorNoticeNow()
	enough := limited && ctx.Server.RateLimiter.SecondFactorCodesLimited(session)

	refusedCodes.Lock()
	forgetOldRefusals(now)
	count := refusedCodes.counts[who]
	if count.n == 0 || now.Sub(count.since) > secondFactorNoticeWindow {
		count = refusedCodeCount{since: now}
	}
	if !limited {
		count.n++
	}
	refusedCodes.counts[who] = count
	told, wasTold := refusedCodes.told[who]
	due := (enough || count.n >= secondFactorNoticeAfter) && !(wasTold && now.Sub(told) < secondFactorNoticeEvery)
	if due {
		// Taken before the message is written, so that two codes refused at
		// once write one. Put right below if this one writes none.
		refusedCodes.told[who] = now
	}
	refusedCodes.Unlock()
	if !due {
		return
	}

	toldAt, err := tellOwnerOfRefusedCodes(ctx, session, now)
	if err != nil {
		// Not told: the next refused code tries again.
		refusedCodes.Lock()
		if wasTold {
			refusedCodes.told[who] = told
		} else {
			delete(refusedCodes.told, who)
		}
		refusedCodes.Unlock()
		ctx.Server.Logger().Errorf("second factor: the notice of refused codes could not be stored for %s: %v", session.Username(), err)
		return
	}
	if !toldAt.Equal(now) {
		// Another node told the owner. The day runs from then.
		refusedCodes.Lock()
		refusedCodes.told[who] = toldAt
		refusedCodes.Unlock()
		return
	}
	ctx.Server.Logger().Slog().Info("refused codes notice stored",
		"user", session.Username(),
		"ip", ctx.ClientIP(),
		"session", session.ID())
}

// tellOwnerOfRefusedCodes stores the message in the account's INBOX, unless
// the account's store says it was told within the day, on any node. It
// returns when the owner was told: now, or the time in the store.
func tellOwnerOfRefusedCodes(ctx *alps.Context, session *alps.Session, now time.Time) (time.Time, error) {
	store := session.Store()
	var last secondFactorNoticeRecord
	if err := provider.GetFresh(store, secondFactorNoticeKey, &last); err == nil && !last.At.IsZero() && now.Sub(last.At) < secondFactorNoticeEvery {
		return last.At, nil
	}

	lang := ""
	if settings, err := loadSettings(store); err == nil && settings != nil {
		lang = settings.Language
	}
	message := refusedCodesMessage(noticeWordsFor(lang), refusedCodesFacts{
		address: session.Address(),
		site:    totpIssuer(ctx),
		at:      now,
		ip:      ctx.ClientIP(),
		agent:   ctx.Request.UserAgent(),
	})
	// Once: a message whose answer was lost may be in the mailbox already.
	err := session.DoMailOnceWithContext(ctx.Request.Context(), func(p provider.MailProvider) error {
		_, _, _, err := p.AppendMessage("INBOX", bytes.NewReader(message), 0)
		return err
	})
	if err != nil {
		return time.Time{}, err
	}
	// The message is in the mailbox. A time that cannot be kept costs at
	// most another message from another node.
	if err := store.Put(secondFactorNoticeKey, secondFactorNoticeRecord{At: now.UTC()}); err != nil {
		ctx.Server.Logger().Errorf("second factor: the time of the notice could not be kept for %s: %v", session.Username(), err)
	}
	return now, nil
}

type refusedCodesFacts struct {
	address, site string
	at            time.Time
	ip, agent     string
}

// refusedCodesMessage is the message as the mailbox stores it. It is from the
// account's own address, under the installation's name: alps has no address
// of its own, and a reply to this one goes nowhere else.
func refusedCodesMessage(words noticeWords, facts refusedCodesFacts) []byte {
	// What the browser said of itself is the visitor's to choose: kept to
	// one line of ordinary length, and to whole characters.
	agent := strings.Join(strings.Fields(facts.agent), " ")
	if len(agent) > 200 {
		agent = agent[:200]
	}
	agent = strings.ToValidUTF8(agent, "")

	var text strings.Builder
	fmt.Fprintf(&text, words.lead+"\r\n\r\n", facts.address)
	fmt.Fprintf(&text, "%s: %s\r\n", words.when, facts.at.UTC().Format("2006-01-02 15:04 UTC"))
	fmt.Fprintf(&text, "%s: %s\r\n", words.from, facts.ip)
	if agent != "" {
		fmt.Fprintf(&text, "%s: %s\r\n", words.browser, agent)
	}
	fmt.Fprintf(&text, "\r\n%s\r\n\r\n%s\r\n\r\n%s\r\n", words.wasYou, words.wasNotYou, fmt.Sprintf(words.footer, facts.site))

	own := mail.Address{Name: facts.site, Address: facts.address}
	to := mail.Address{Address: facts.address}
	domain := "alps.invalid"
	if i := strings.LastIndexByte(facts.address, '@'); i >= 0 && i < len(facts.address)-1 {
		domain = facts.address[i+1:]
	}
	var id [12]byte
	rand.Read(id[:])

	var out bytes.Buffer
	fmt.Fprintf(&out, "From: %s\r\n", own.String())
	fmt.Fprintf(&out, "To: %s\r\n", to.String())
	fmt.Fprintf(&out, "Subject: %s\r\n", mime.QEncoding.Encode("utf-8", words.subject))
	fmt.Fprintf(&out, "Date: %s\r\n", facts.at.UTC().Format(time.RFC1123Z))
	fmt.Fprintf(&out, "Message-ID: <%s.second-factor@%s>\r\n", hex.EncodeToString(id[:]), domain)
	out.WriteString("Auto-Submitted: auto-generated\r\n")
	out.WriteString("MIME-Version: 1.0\r\n")
	out.WriteString("Content-Type: text/plain; charset=utf-8\r\n")
	out.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
	encoded := base64.StdEncoding.EncodeToString([]byte(text.String()))
	for len(encoded) > 76 {
		out.WriteString(encoded[:76] + "\r\n")
		encoded = encoded[76:]
	}
	out.WriteString(encoded + "\r\n")
	return out.Bytes()
}
