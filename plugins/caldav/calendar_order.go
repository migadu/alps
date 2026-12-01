package alpscaldav

import (
	"context"
	"encoding/xml"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav"
	"github.com/migadu/go-webdav/caldav"
)

var calendarOrderName = xml.Name{Space: "http://apple.com/ns/ical/", Local: "calendar-order"}

// accountLocks holds one lock per DAV account, by connection key, for as long
// as a request holds it or waits for it. An account's requests wait only for
// each other, never for another account's, whose server may be slow.
type accountLocks struct {
	mu    sync.Mutex
	locks map[string]*accountLock
}

type accountLock struct {
	// held has room for one: the request that put a value in it holds the lock.
	held chan struct{}
	// users counts the requests holding or waiting for the lock, which is
	// dropped once none is left.
	users int
}

// lock waits for the account's lock until ctx ends, so that a request given
// up on stops waiting. Once it is held, the caller calls release.
func (l *accountLocks) lock(ctx context.Context, key string) (release func(), err error) {
	l.mu.Lock()
	entry := l.locks[key]
	if entry == nil {
		if l.locks == nil {
			l.locks = make(map[string]*accountLock)
		}
		entry = &accountLock{held: make(chan struct{}, 1)}
		l.locks[key] = entry
	}
	entry.users++
	l.mu.Unlock()

	select {
	case entry.held <- struct{}{}:
		return func() {
			<-entry.held
			l.leave(key, entry)
		}, nil
	case <-ctx.Done():
		l.leave(key, entry)
		return nil, ctx.Err()
	}
}

func (l *accountLocks) leave(key string, entry *accountLock) {
	l.mu.Lock()
	defer l.mu.Unlock()
	entry.users--
	if entry.users == 0 {
		delete(l.locks, key)
	}
}

func orderListedCalendars(calendars []caldav.Calendar, ranks map[string]string) {
	orders := make(map[string]int)
	for path, value := range ranks {
		if rank, err := strconv.Atoi(strings.TrimSpace(value)); err == nil {
			orders[path] = rank
		}
	}
	slices.SortStableFunc(calendars, func(a, b caldav.Calendar) int {
		aRank, aRanked := orders[normalizeDAVPath(a.Path)]
		bRank, bRanked := orders[normalizeDAVPath(b.Path)]
		switch {
		case !aRanked && bRanked, aRanked && bRanked && aRank > bRank:
			return 1
		case aRanked && !bRanked, aRanked && bRanked && aRank < bRank:
			return -1
		default:
			return 0
		}
	})
}

func (p *plugin) calendarOrder(ctx *alps.Context) error {
	var req struct {
		Paths []string `json:"paths"`
	}
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	_, home, calendars, err := p.clientWithHomeSet(ctx.Request.Context(), ctx.Session)
	if err != nil {
		return err
	}
	// The Calendar tab orders event calendars, including collections that
	// accept both types. Each submitted path must be one of those returned
	// by the DAV server. Send the trusted collection href in every write.
	eventCalendars := make(map[string]caldav.Calendar)
	for _, calendar := range calendars {
		components := calendar.SupportedComponentSet
		if len(components) == 0 || slices.ContainsFunc(components, func(component string) bool {
			return strings.EqualFold(component, "VEVENT")
		}) {
			eventCalendars[normalizeDAVPath(calendar.Path)] = calendar
		}
	}
	if len(req.Paths) < 2 || len(req.Paths) != len(eventCalendars) {
		return alps.NewHTTPError(http.StatusConflict, "calendar list changed")
	}
	ordered := make([]caldav.Calendar, 0, len(req.Paths))
	for _, requested := range req.Paths {
		path := normalizeDAVPath(requested)
		calendar, found := eventCalendars[path]
		if !found {
			return alps.NewHTTPError(http.StatusConflict, "calendar list changed")
		}
		ordered = append(ordered, calendar)
		delete(eventCalendars, path)
	}

	conn := p.requestConnection(ctx)
	return ctx.JSON(http.StatusOK, map[string]bool{
		"persisted": p.writeCalendarOrder(ctx.Request.Context(), conn, home, ordered),
	})
}

func (p *plugin) writeCalendarOrder(ctx context.Context, conn *requestConnection, home string, ordered []caldav.Calendar) bool {
	release, err := p.calendarOrderLocks.lock(ctx, conn.cacheKey)
	if err != nil {
		return false
	}
	defer release()

	oldProperties, err := readCalendarProperties(ctx, conn, home)
	if err != nil {
		return false
	}
	oldRanks := oldProperties.ranks
	client, err := webdav.NewClient(conn.client, conn.url.String())
	if err != nil {
		return false
	}
	for i, calendar := range ordered {
		if calendar.ReadOnly && oldRanks[normalizeDAVPath(calendar.Path)] != strconv.Itoa(i) {
			return false
		}
	}
	type change struct {
		path  string
		value string
	}
	var changed []change
	for i, calendar := range ordered {
		rank := strconv.Itoa(i)
		if oldRanks[normalizeDAVPath(calendar.Path)] == rank {
			continue
		}
		changed = append(changed, change{calendar.Path, rank})
		if err := patchCalendarRank(ctx, client, calendar.Path, rank, false); err != nil {
			// A connection error can arrive after the server applied the write.
			// Read it back before deciding whether that rank needs restoration.
			break
		}
	}
	finalProperties, err := readCalendarProperties(ctx, conn, home)
	finalRanks := finalProperties.ranks
	if err == nil {
		persisted := true
		for i, calendar := range ordered {
			if finalRanks[normalizeDAVPath(calendar.Path)] != strconv.Itoa(i) {
				persisted = false
				break
			}
		}
		if persisted {
			return true
		}
	}

	// A property write is atomic for one collection. If subsequent writes
	// failed, restore earlier changes before handing the order to settings.
	rollback, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
	defer cancel()
	for i := len(changed) - 1; i >= 0; i-- {
		path, rank := changed[i].path, changed[i].value
		key := normalizeDAVPath(path)
		// If we've observed another client's value, leave it in place.
		if err == nil && finalRanks[key] != rank {
			continue
		}
		old, present := oldRanks[key]
		_ = patchCalendarRank(rollback, client, path, old, !present)
	}
	return false
}

func patchCalendarRank(ctx context.Context, client *webdav.Client, path, value string, remove bool) error {
	return client.PatchDeadProperties(ctx, path, []webdav.DeadPropertyPatch{{
		Remove: remove,
		Property: webdav.DeadProperty{
			XMLName:  calendarOrderName,
			InnerXML: []byte(xmlEscape(value)),
		},
	}})
}
