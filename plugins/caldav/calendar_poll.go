package alpscaldav

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"path"
	"strings"
	"sync"
	"time"

	"github.com/emersion/go-ical"
	"github.com/migadu/go-webdav/caldav"
)

const (
	calendarReportTTL       = 20 * time.Minute
	maxCalendarPollAccounts = 256
	maxCalendarsInPoll      = 256
	maxCalendarReports      = 512
	maxCalendarReportBytes  = 2 << 20
	calendarReportBudget    = 32 << 20
)

// Calendar and Tasks read whole objects, then derive their own display
// fields. Keep only the unfiltered REPORT contents, bound by connection, DAV
// collection revision and the exact query. Finished events, search matches
// and active/closed tasks are computed afresh.
type calendarReportCache struct {
	mu       sync.Mutex
	accounts map[string]*calendarPollAccount
	entries  map[calendarReportKey]calendarReport
	sequence uint64
	bytes    int
}

type calendarPollAccount struct {
	epoch, observed uint64
	revisions       map[[32]byte]calendarRevision
}

type calendarPoll struct {
	connection      string
	epoch, sequence uint64
}

type calendarRevision struct {
	token    [32]byte
	readOnly bool
}

func revisionOf(calendar caldav.Calendar) calendarRevision {
	revision := calendarRevision{readOnly: calendar.ReadOnly}
	syncToken := strings.TrimSpace(calendar.SyncToken)
	ctag := strings.TrimSpace(calendar.CTag)
	if syncToken != "" || ctag != "" {
		revision.token = sha256.Sum256([]byte(syncToken + "\x00" + ctag))
	}
	return revision
}

func calendarPathKey(href string) [32]byte {
	return sha256.Sum256([]byte(normalizeDAVPath(href)))
}

type calendarReportFilter struct {
	component  string
	start, end time.Time
}

type calendarReportKey struct {
	connection, component string
	path                  [32]byte
	start, end            int64
}

type calendarReport struct {
	revision calendarRevision
	objects  []calendarReportObject
	stored   time.Time
	bytes    int
}

type calendarReportObject struct {
	metadata caldav.CalendarObject
	ical     []byte
}

// Begin a poll before the calendar listing. A write while discovery or a
// REPORT is in flight must also invalidate what that request could save.
func (c *calendarReportCache) begin(connection string) calendarPoll {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.sequence++
	account := c.accounts[connection]
	if account == nil {
		if len(c.accounts) >= maxCalendarPollAccounts {
			clear(c.accounts)
			clear(c.entries)
			c.bytes = 0
		}
		if c.accounts == nil {
			c.accounts = make(map[string]*calendarPollAccount)
			c.entries = make(map[calendarReportKey]calendarReport)
		}
		account = &calendarPollAccount{epoch: c.sequence}
		c.accounts[connection] = account
	}
	return calendarPoll{connection, account.epoch, c.sequence}
}

func (c *calendarReportCache) observe(poll calendarPoll, calendars []caldav.Calendar) {
	c.mu.Lock()
	defer c.mu.Unlock()
	account := c.accounts[poll.connection]
	if account == nil || account.epoch != poll.epoch || account.observed >= poll.sequence {
		return
	}
	account.observed = poll.sequence
	account.revisions = nil
	if len(calendars) <= maxCalendarsInPoll {
		account.revisions = make(map[[32]byte]calendarRevision, len(calendars))
		for _, calendar := range calendars {
			account.revisions[calendarPathKey(calendar.Path)] = revisionOf(calendar)
		}
	}
	for key, entry := range c.entries {
		if time.Since(entry.stored) >= calendarReportTTL ||
			(key.connection == poll.connection && account.revisions[key.path] != entry.revision) {
			c.remove(key)
		}
	}
}

func (c *calendarReportCache) invalidate(connection, href string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if account := c.accounts[connection]; account != nil {
		c.sequence++
		account.epoch = c.sequence
	}
	changed := normalizeDAVPath(href)
	affected := calendarPathKey(changed)
	parent := calendarPathKey(path.Dir(changed))
	for key := range c.entries {
		if key.connection == connection && (key.path == affected || key.path == parent) {
			c.remove(key)
		}
	}
}

// matches is called with mu held. Newer listings can safely share an
// unchanged result. A listing for an older revision or a vanished collection
// cannot publish its results after newer discovery.
func (c *calendarReportCache) matches(poll calendarPoll, key calendarReportKey, revision calendarRevision) bool {
	account := c.accounts[poll.connection]
	return account != nil && account.epoch == poll.epoch && account.revisions[key.path] == revision
}

func (c *calendarReportCache) get(poll calendarPoll, key calendarReportKey, revision calendarRevision) (calendarReport, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	report, exists := c.entries[key]
	if exists && time.Since(report.stored) >= calendarReportTTL {
		c.remove(key)
		return calendarReport{}, false
	}
	return report, exists && report.revision == revision && c.matches(poll, key, revision)
}

func (c *calendarReportCache) remove(key calendarReportKey) {
	c.bytes -= c.entries[key].bytes
	delete(c.entries, key)
}

func (c *calendarReportCache) set(poll calendarPoll, key calendarReportKey, report calendarReport) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.matches(poll, key, report.revision) {
		return
	}
	c.remove(key)
	for len(c.entries) >= maxCalendarReports || c.bytes+report.bytes > calendarReportBudget {
		var oldest calendarReportKey
		var stored time.Time
		for k, entry := range c.entries {
			if stored.IsZero() || entry.stored.Before(stored) {
				oldest, stored = k, entry.stored
			}
		}
		c.remove(oldest)
	}
	c.entries[key] = report
	c.bytes += report.bytes
}

func (c *calendarReportCache) query(ctx context.Context, client *caldav.Client, poll calendarPoll, calendar caldav.Calendar, filter calendarReportFilter) ([]caldav.CalendarObject, error) {
	key := calendarReportKey{poll.connection, filter.component, calendarPathKey(calendar.Path), filter.start.Unix(), filter.end.Unix()}
	revision := revisionOf(calendar)
	cacheable := revision.token != [32]byte{}
	if cacheable {
		if report, hit := c.get(poll, key, revision); hit {
			if objects, err := report.decode(); err == nil {
				return objects, nil
			}
		}
	}
	query := caldav.CalendarQuery{
		// Whole objects retain time zones, recurrence overrides, and the
		// properties needed for display and scheduling.
		CompRequest: caldav.CalendarCompRequest{Name: "VCALENDAR", AllProps: true, AllComps: true},
		CompFilter: caldav.CompFilter{
			Name:  "VCALENDAR",
			Comps: []caldav.CompFilter{{Name: filter.component, Start: filter.start, End: filter.end}},
		},
	}
	objects, err := client.QueryCalendar(ctx, calendar.Path, &query)
	if err == nil && cacheable && ctx.Err() == nil {
		if report, ok := encodeCalendarReport(revision, objects); ok {
			c.set(poll, key, report)
		}
	}
	return objects, err
}

type reportBuffer struct {
	data  bytes.Buffer
	limit int
}

func (b *reportBuffer) Write(p []byte) (int, error) {
	if len(p) > b.limit-b.data.Len() {
		return 0, errors.New("calendar report cache entry is too large")
	}
	return b.data.Write(p)
}

// Serialize immutable bytes rather than sharing the mutable Go iCalendar
// objects between requests. The cap is on bytes kept, plus room for records.
func encodeCalendarReport(revision calendarRevision, objects []caldav.CalendarObject) (calendarReport, bool) {
	report := calendarReport{revision: revision, stored: time.Now()}
	for _, object := range objects {
		report.bytes += 128 + len(object.Path) + len(object.ETag)
		buf := reportBuffer{limit: maxCalendarReportBytes - report.bytes}
		if buf.limit <= 0 || object.Data == nil {
			return calendarReport{}, false
		}
		if err := ical.NewEncoder(&buf).Encode(object.Data); err != nil {
			return calendarReport{}, false
		}
		object.Data = nil
		report.objects = append(report.objects, calendarReportObject{object, buf.data.Bytes()})
		report.bytes += buf.data.Len()
	}
	return report, true
}

func (r calendarReport) decode() ([]caldav.CalendarObject, error) {
	objects := make([]caldav.CalendarObject, 0, len(r.objects))
	for _, entry := range r.objects {
		cal, err := ical.NewDecoder(bytes.NewReader(entry.ical)).Decode()
		if err != nil {
			return nil, err
		}
		object := entry.metadata
		object.Data = cal
		objects = append(objects, object)
	}
	return objects, nil
}
