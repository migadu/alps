// Package itip applies the iCalendar Transport-Independent Interoperability
// Protocol (RFC 5546) to calendar objects: reading the scheduling message an
// invitation carries, answering it, and folding what an organizer or attendee
// sends back into the copy a calendar holds.
//
// It knows nothing about how a message travels. The same messages go by email
// (RFC 6047) when alps sends them itself, and are left to a server that
// schedules on its own (RFC 6638), in which case none of the message builders
// here are used.
package itip

import (
	"errors"
	"net/url"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-ical"
	"github.com/teambition/rrule-go"
)

// The methods alps reads and writes (RFC 5546 §1.4).
const (
	MethodPublish = "PUBLISH"
	MethodRequest = "REQUEST"
	MethodReply   = "REPLY"
	MethodCancel  = "CANCEL"
)

// Participation statuses (RFC 5545 §3.2.12). The last two are for tasks.
const (
	NeedsAction = "NEEDS-ACTION"
	Accepted    = "ACCEPTED"
	Tentative   = "TENTATIVE"
	Declined    = "DECLINED"
	Delegated   = "DELEGATED"
	Completed   = "COMPLETED"
	InProcess   = "IN-PROCESS"
)

var (
	// ErrNotInvited is an answer from, or on behalf of, an address the
	// calendar object does not list as an attendee.
	ErrNotInvited = errors.New("itip: not an attendee")
	// ErrOutdated is an answer to a version the organizer has since replaced.
	ErrOutdated = errors.New("itip: answers an earlier version")
)

// Address returns the email address a CAL-ADDRESS names, lower-cased for
// comparison, or "" when it is not a mailto: address.
func Address(value string) string {
	v := strings.TrimSpace(value)
	if len(v) < len("mailto:") || !strings.EqualFold(v[:len("mailto:")], "mailto:") {
		return ""
	}
	addr := strings.TrimSpace(v[len("mailto:"):])
	if unescaped, err := url.PathUnescape(addr); err == nil {
		addr = unescaped
	}
	if !strings.Contains(addr, "@") {
		return ""
	}
	return strings.ToLower(addr)
}

// Method returns a calendar's METHOD, upper-cased, or "" when it carries none.
func Method(cal *ical.Calendar) string {
	if prop := cal.Props.Get(ical.PropMethod); prop != nil {
		return strings.ToUpper(strings.TrimSpace(prop.Value))
	}
	return ""
}

func isItem(comp *ical.Component) bool {
	return comp.Name == ical.CompEvent || comp.Name == ical.CompToDo
}

// Items returns the events and tasks of a calendar: a series' master and the
// overrides of its occurrences.
func Items(cal *ical.Calendar) []*ical.Component {
	var items []*ical.Component
	for _, child := range cal.Children {
		if isItem(child) {
			items = append(items, child)
		}
	}
	return items
}

// Master returns the item a calendar object is about: the one without a
// RECURRENCE-ID, or the first when it holds only overrides.
func Master(cal *ical.Calendar) *ical.Component {
	items := Items(cal)
	for _, item := range items {
		if item.Props.Get(ical.PropRecurrenceID) == nil {
			return item
		}
	}
	if len(items) > 0 {
		return items[0]
	}
	return nil
}

// UID returns an item's UID.
func UID(comp *ical.Component) string {
	uid, _ := comp.Props.Text(ical.PropUID)
	return uid
}

// Sequence returns an item's revision number, 0 when it has none.
func Sequence(comp *ical.Component) int {
	if prop := comp.Props.Get(ical.PropSequence); prop != nil {
		if n, err := strconv.Atoi(strings.TrimSpace(prop.Value)); err == nil {
			return n
		}
	}
	return 0
}

// SetSequence writes an item's revision number.
func SetSequence(comp *ical.Component, n int) {
	prop := ical.NewProp(ical.PropSequence)
	prop.Value = strconv.Itoa(n)
	comp.Props.Set(prop)
}

// Newer reports whether a is a later revision of an item than b: a higher
// SEQUENCE, or the same one stamped later (RFC 5546 §2.1.5).
func Newer(a, b *ical.Component) bool {
	if sa, sb := Sequence(a), Sequence(b); sa != sb {
		return sa > sb
	}
	ta, errA := stamp(a)
	tb, errB := stamp(b)
	if errA != nil || errB != nil {
		return false
	}
	return ta.After(tb)
}

func stamp(comp *ical.Component) (time.Time, error) {
	prop := comp.Props.Get(ical.PropDateTimeStamp)
	if prop == nil {
		return time.Time{}, errors.New("itip: no DTSTAMP")
	}
	return prop.DateTime(time.UTC)
}

// Party is an organizer or attendee as a property describes them.
type Party struct {
	Address string
	Name    string
	// UserType is ROOM or RESOURCE for a bookable attendee.
	UserType string
	// SentBy is who acts for them (RFC 5545 §3.2.18), when someone does.
	SentBy string
	// Status is an attendee's participation status, upper-cased.
	Status string
	// Role is an attendee's role, upper-cased.
	Role string
	// RSVP reports whether the organizer asked for an answer. RFC 5545's
	// default is no, but the invitations people send ask as a matter of course
	// and say so; only an explicit FALSE is read as not asking.
	RSVP bool
}

// ResourceUserType recognizes the resource types selectable in the editor.
func ResourceUserType(value string) string {
	kind := strings.ToUpper(strings.TrimSpace(value))
	if kind == "ROOM" || kind == "RESOURCE" {
		return kind
	}
	return ""
}

// PartyOf reads an ORGANIZER or ATTENDEE property.
func PartyOf(prop *ical.Prop) Party {
	return partyOf(prop)
}

func partyOf(prop *ical.Prop) Party {
	p := Party{
		Address:  Address(prop.Value),
		Name:     prop.Params.Get(ical.ParamCommonName),
		UserType: ResourceUserType(prop.Params.Get(ical.ParamCalendarUserType)),
		SentBy:   Address(prop.Params.Get(ical.ParamSentBy)),
		Status:   strings.ToUpper(prop.Params.Get(ical.ParamParticipationStatus)),
		Role:     strings.ToUpper(prop.Params.Get(ical.ParamRole)),
		RSVP:     !strings.EqualFold(prop.Params.Get(ical.ParamRSVP), "FALSE"),
	}
	if prop.Name == ical.PropAttendee {
		if p.Status == "" {
			p.Status = NeedsAction
		}
		if p.Role == "" {
			p.Role = "REQ-PARTICIPANT"
		}
	}
	return p
}

// Organizer returns an item's organizer, or nil when it names none.
func Organizer(comp *ical.Component) *Party {
	prop := comp.Props.Get(ical.PropOrganizer)
	if prop == nil {
		return nil
	}
	p := partyOf(prop)
	if p.Address == "" {
		return nil
	}
	return &p
}

// Attendees returns an item's attendees that have an email address.
func Attendees(comp *ical.Component) []Party {
	var out []Party
	for i := range comp.Props[ical.PropAttendee] {
		if p := partyOf(&comp.Props[ical.PropAttendee][i]); p.Address != "" {
			out = append(out, p)
		}
	}
	return out
}

// Attendee returns the ATTENDEE property naming addr, for changing in place,
// or nil.
func Attendee(comp *ical.Component, addr string) *ical.Prop {
	addr = strings.ToLower(addr)
	for i := range comp.Props[ical.PropAttendee] {
		if Address(comp.Props[ical.PropAttendee][i].Value) == addr {
			return &comp.Props[ical.PropAttendee][i]
		}
	}
	return nil
}

// Acts reports whether someone with address addr may speak for a party: the
// party themselves, or the one their SENT-BY names.
func (p Party) Acts(addr string) bool {
	addr = strings.ToLower(addr)
	return addr != "" && (addr == p.Address || addr == p.SentBy)
}

// Invite makes organizer the organizer of comp and attendees its attendees.
// An attendee already listed keeps what their property says (their answer
// above all) and has only their name refreshed; one added is asked to answer.
// With no attendees the item stops being a meeting: its organizer goes too.
//
// It returns the addresses added and removed.
func Invite(comp *ical.Component, organizer Party, attendees []Party) (added, removed []string) {
	previous := map[string]ical.Prop{}
	for _, prop := range comp.Props[ical.PropAttendee] {
		if addr := Address(prop.Value); addr != "" {
			previous[addr] = prop
		}
	}

	var props []ical.Prop
	kept := map[string]bool{}
	for _, a := range attendees {
		addr := strings.ToLower(strings.TrimSpace(a.Address))
		if addr == "" || kept[addr] {
			continue
		}
		kept[addr] = true
		prop, ok := previous[addr]
		if ok {
			prop.Params = cloneParams(prop.Params)
		} else {
			prop = *ical.NewProp(ical.PropAttendee)
			prop.Value = "mailto:" + addr
			kind := ResourceUserType(a.UserType)
			if kind == "" {
				kind = "INDIVIDUAL"
			}
			prop.Params.Set(ical.ParamCalendarUserType, kind)
			prop.Params.Set(ical.ParamRole, "REQ-PARTICIPANT")
			prop.Params.Set(ical.ParamParticipationStatus, NeedsAction)
			prop.Params.Set(ical.ParamRSVP, "TRUE")
			added = append(added, addr)
		}
		if a.Name != "" {
			prop.Params.Set(ical.ParamCommonName, a.Name)
		}
		props = append(props, prop)
	}
	for addr := range previous {
		if !kept[addr] {
			removed = append(removed, addr)
		}
	}
	sort.Strings(removed)

	// Properties with no email address are someone else's (a room booked by
	// another system, say), and stay as they were.
	for _, prop := range comp.Props[ical.PropAttendee] {
		if Address(prop.Value) == "" {
			props = append(props, prop)
		}
	}

	if len(props) == 0 {
		comp.Props.Del(ical.PropAttendee)
		comp.Props.Del(ical.PropOrganizer)
		return added, removed
	}
	comp.Props[ical.PropAttendee] = props

	prop := ical.NewProp(ical.PropOrganizer)
	if existing := comp.Props.Get(ical.PropOrganizer); existing != nil && Address(existing.Value) == strings.ToLower(organizer.Address) {
		prop.Params = cloneParams(existing.Params)
	}
	prop.Value = "mailto:" + strings.ToLower(organizer.Address)
	if organizer.Name != "" {
		prop.Params.Set(ical.ParamCommonName, organizer.Name)
	}
	comp.Props.Set(prop)
	return added, removed
}

// AskAgain sets every attendee but those at the given addresses back to
// needing to answer, as an organizer does when a meeting moves (RFC 5546
// §2.1.4): an acceptance of one time is not one of another.
func AskAgain(comp *ical.Component, except ...string) {
	skip := map[string]bool{}
	for _, addr := range except {
		skip[strings.ToLower(addr)] = true
	}
	for i := range comp.Props[ical.PropAttendee] {
		prop := &comp.Props[ical.PropAttendee][i]
		if skip[Address(prop.Value)] {
			continue
		}
		prop.Params.Set(ical.ParamParticipationStatus, NeedsAction)
		prop.Params.Set(ical.ParamRSVP, "TRUE")
	}
}

// The properties that say when an item happens.
var whenProps = []string{
	ical.PropDateTimeStart, ical.PropDateTimeEnd, ical.PropDuration, ical.PropDue,
	ical.PropRecurrenceRule, ical.PropRecurrenceDates, ical.PropExceptionDates,
}

// And those that say what it is.
var whatProps = []string{ical.PropSummary, ical.PropLocation, ical.PropDescription, ical.PropStatus, ical.PropConference}

// Rescheduled reports whether b happens at another time than a.
func Rescheduled(a, b *ical.Component) bool {
	return fingerprint(a, whenProps) != fingerprint(b, whenProps)
}

// Revised reports whether b differs from a in anything its attendees are
// told: when it is, what it is, where, or whether it is still on.
func Revised(a, b *ical.Component) bool {
	return Rescheduled(a, b) || fingerprint(a, whatProps) != fingerprint(b, whatProps)
}

func fingerprint(comp *ical.Component, names []string) string {
	var b strings.Builder
	for _, name := range names {
		var values []string
		for _, prop := range comp.Props[name] {
			values = append(values, prop.Params.Get(ical.ParamValue)+";"+prop.Params.Get(ical.ParamTimezoneID)+":"+prop.Value)
		}
		sort.Strings(values)
		b.WriteString(name)
		b.WriteString("=")
		b.WriteString(strings.Join(values, ","))
		b.WriteString("\n")
	}
	return b.String()
}

// Clone returns a deep copy of a calendar.
func Clone(cal *ical.Calendar) *ical.Calendar {
	return &ical.Calendar{Component: CloneComponent(cal.Component)}
}

// CloneComponent returns a deep copy of a component, including its alarms.
func CloneComponent(comp *ical.Component) *ical.Component {
	out := &ical.Component{Name: comp.Name, Props: make(ical.Props, len(comp.Props))}
	for name, props := range comp.Props {
		copied := make([]ical.Prop, len(props))
		for i, prop := range props {
			copied[i] = ical.Prop{Name: prop.Name, Value: prop.Value, Params: cloneParams(prop.Params)}
		}
		out.Props[name] = copied
	}
	for _, child := range comp.Children {
		out.Children = append(out.Children, CloneComponent(child))
	}
	return out
}

func cloneParams(params ical.Params) ical.Params {
	out := make(ical.Params, len(params))
	for name, values := range params {
		out[name] = append([]string(nil), values...)
	}
	return out
}

// Stored returns a scheduling message as a calendar collection holds it: a
// copy without METHOD, which a stored object must not carry (RFC 4791 §4.1).
func Stored(msg *ical.Calendar) *ical.Calendar {
	cal := Clone(msg)
	cal.Props.Del(ical.PropMethod)
	return cal
}

// Answer sets attendee's participation status throughout cal, and reports
// whether any item lists them.
func Answer(cal *ical.Calendar, attendee, status string) bool {
	found := false
	for _, item := range Items(cal) {
		if prop := Attendee(item, attendee); prop != nil {
			prop.Params.Set(ical.ParamParticipationStatus, status)
			found = true
		}
	}
	return found
}

// Message returns cal as a scheduling message of the given method: a copy
// with METHOD set and every item stamped now. Alarms are left out, being
// reminders their owner set for themselves.
func Message(cal *ical.Calendar, method string, now time.Time) *ical.Calendar {
	msg := Clone(cal)
	msg.Props.SetText(ical.PropMethod, method)
	for _, item := range Items(msg) {
		dropAlarms(item)
		item.Props.SetDateTime(ical.PropDateTimeStamp, now.UTC())
	}
	return msg
}

func dropAlarms(comp *ical.Component) {
	children := comp.Children[:0]
	for _, child := range comp.Children {
		if child.Name != ical.CompAlarm {
			children = append(children, child)
		}
	}
	comp.Children = children
}

// Reply returns the REPLY an attendee sends: the items of cal that list them,
// each listing them alone, at the status cal holds for them (RFC 5546
// §3.2.3).
func Reply(cal *ical.Calendar, attendee string, now time.Time) (*ical.Calendar, error) {
	msg := Message(cal, MethodReply, now)
	var children []*ical.Component
	for _, child := range msg.Children {
		if !isItem(child) {
			children = append(children, child)
			continue
		}
		prop := Attendee(child, attendee)
		if prop == nil {
			continue
		}
		child.Props[ical.PropAttendee] = []ical.Prop{*prop}
		children = append(children, child)
	}
	msg.Children = children
	if len(Items(msg)) == 0 {
		return nil, ErrNotInvited
	}
	return msg, nil
}

// Cancel returns the CANCEL of a whole meeting or task (RFC 5546 §3.2.5).
// Sent to everyone, it moves the revision on, as the cancellation is one.
// Given addresses, it names only those attendees: the ones removed from
// something that goes on, whose revision the save that removed them has
// already moved.
func Cancel(cal *ical.Calendar, attendees []string, now time.Time) *ical.Calendar {
	msg := Message(cal, MethodCancel, now)
	master := Master(msg)
	var children []*ical.Component
	for _, child := range msg.Children {
		if !isItem(child) || child == master {
			children = append(children, child)
		}
	}
	msg.Children = children
	if master == nil {
		return msg
	}
	master.Props.SetText(ical.PropStatus, "CANCELLED")
	if attendees == nil {
		SetSequence(master, Sequence(master)+1)
		return msg
	}
	named := map[string]bool{}
	for _, addr := range attendees {
		named[strings.ToLower(addr)] = true
	}
	var props []ical.Prop
	for _, prop := range master.Props[ical.PropAttendee] {
		if named[Address(prop.Value)] {
			props = append(props, prop)
		}
	}
	master.Props[ical.PropAttendee] = props
	return msg
}

// recurrenceNames names occurrences by day in an all-day series, by clock
// time in a floating one, and by instant otherwise. For a copy without a
// master, the known days are the original slots of its detached occurrences.
type recurrenceNames struct {
	byDay        bool
	byClock      bool
	series       *seriesDays
	detachedDays map[time.Time]bool
}

func recurrenceNamesFor(stored *ical.Calendar) recurrenceNames {
	if master := Master(stored); master != nil {
		if start := master.Props.Get(ical.PropDateTimeStart); start != nil {
			if _, allDay, err := Time(stored, start); err == nil && allDay {
				if id := master.Props.Get(ical.PropRecurrenceID); id != nil {
					items := Items(stored)
					names := detachedRecurrenceNames(items)
					if len(items) == 1 {
						// A standalone copy has only this original slot. An
						// update can use it to interpret a UTC ID that falls
						// between two possible local midnights.
						if day, err := names.day(stored, id); err == nil {
							names.detachedDays[day] = true
						}
					}
					return names
				}
				return recurrenceNames{byDay: true, series: newSeriesDays(master)}
			}
			if floating(start) {
				return recurrenceNames{byClock: true}
			}
		}
	}
	return recurrenceNames{}
}

// detachedRecurrenceNames knows the original days of items, the detached
// occurrences of an all-day series, from each RECURRENCE-ID that states its
// day: a date, and a zoned or floating time, which an app writes at the day's
// midnight. A UTC time can name either of two days, and is read against these.
func detachedRecurrenceNames(items []*ical.Component) recurrenceNames {
	names := recurrenceNames{byDay: true, detachedDays: make(map[time.Time]bool)}
	for _, item := range items {
		id := item.Props.Get(ical.PropRecurrenceID)
		if id == nil || strings.HasSuffix(strings.TrimSpace(id.Value), "Z") {
			continue
		}
		if day, err := names.day(nil, id); err == nil {
			names.detachedDays[day] = true
		}
	}
	return names
}

// Update returns the copy an organizer's newer REQUEST makes of the one
// stored: the request itself, keeping from the stored copy what is the
// attendee's own. That is their answer, unless the item has been moved in time
// since they gave it, and the alarms they set. An unchanged recurrence also
// keeps newer range revisions delivered separately.
func Update(stored, request *ical.Calendar, attendee string) *ical.Calendar {
	updated := Stored(request)
	names := recurrenceNamesFor(stored)
	incomingNames := names
	if master := Master(updated); master != nil && master.Props.Get(ical.PropRecurrenceID) == nil {
		incomingNames = recurrenceNames{byDay: names.byDay, byClock: names.byClock, series: newSeriesDays(master)}
	}
	type occurrenceScope struct{ name, scope string }
	keyFor := func(names recurrenceNames, cal *ical.Calendar, item *ical.Component) occurrenceScope {
		key := occurrenceScope{name: names.key(cal, item)}
		if id := item.Props.Get(ical.PropRecurrenceID); id != nil {
			key.scope = strings.ToUpper(id.Params.Get(ical.ParamRange))
		}
		return key
	}
	previous := map[occurrenceScope]*ical.Component{}
	storedItems := Items(stored)
	standalone := len(storedItems) == 1 && storedItems[0].Props.Get(ical.PropRecurrenceID) != nil
	for _, item := range storedItems {
		previous[keyFor(names, stored, item)] = item
	}
	for _, item := range Items(updated) {
		key := keyFor(incomingNames, updated, item)
		old, ok := previous[key]
		if !ok {
			continue
		}
		if names.byDay {
			keepDateID(stored, old, item)
			if standalone {
				keepStandaloneDateID(updated, item, key.name)
			}
		}
		if !Rescheduled(old, item) {
			if was, now := Attendee(old, attendee), Attendee(item, attendee); was != nil && now != nil {
				now.Params.Set(ical.ParamParticipationStatus, partyOf(was).Status)
			}
		}
		if !hasAlarm(item) {
			for _, child := range old.Children {
				if child.Name == ical.CompAlarm {
					item.Children = append(item.Children, CloneComponent(child))
				}
			}
		}
	}
	preserveRangeRevisions(stored, updated, names)
	return updated
}

// keepDateID keeps the copy's name of an all-day occurrence: when the copy
// names it by a date and the update with a time, the updated item takes the
// copy's date, so that a later message finds it in either form.
func keepDateID(stored *ical.Calendar, old, item *ical.Component) {
	was, now, start := old.Props.Get(ical.PropRecurrenceID), item.Props.Get(ical.PropRecurrenceID), item.Props.Get(ical.PropDateTimeStart)
	if was == nil || now == nil || start == nil {
		return
	}
	_, wasDate, err := Time(stored, was)
	if err != nil || !wasDate {
		return
	}
	if _, nowDate, err := Time(nil, now); err == nil && nowDate {
		return
	}
	if _, allDay, err := Time(nil, start); err != nil || !allDay {
		return
	}
	setDateID(item, now, strings.TrimSpace(was.Value))
}

// keepStandaloneDateID preserves the original date when a UTC recurrence
// ID needed the stored occurrence to disambiguate its day. Once the update
// replaces the stored ID, future messages would otherwise lose that context.
func keepStandaloneDateID(cal *ical.Calendar, item *ical.Component, matchedDay string) {
	id, start := item.Props.Get(ical.PropRecurrenceID), item.Props.Get(ical.PropDateTimeStart)
	if id == nil || start == nil {
		return
	}
	if _, allDay, err := Time(cal, start); err != nil || !allDay {
		return
	}
	unanchored, err := (recurrenceNames{byDay: true}).name(cal, item)
	if err == nil && unanchored != matchedDay {
		setDateID(item, id, matchedDay)
	}
}

func setDateID(item *ical.Component, current *ical.Prop, day string) {
	id := ical.NewProp(ical.PropRecurrenceID)
	id.Value = day
	id.Params.Set(ical.ParamValue, string(ical.ValueDate))
	if scope := current.Params.Get(ical.ParamRange); scope != "" {
		id.Params.Set(ical.ParamRange, scope)
	}
	item.Props.Set(id)
}

func rangeID(item *ical.Component) *ical.Prop {
	id := item.Props.Get(ical.PropRecurrenceID)
	if item.Name == ical.CompEvent && id != nil && strings.EqualFold(id.Params.Get(ical.ParamRange), "THISANDFUTURE") {
		return id
	}
	return nil
}

// names are the stored copy's, read once for the whole update.
func preserveRangeRevisions(stored, updated *ical.Calendar, names recurrenceNames) {
	before, after := Master(stored), Master(updated)
	if before == nil || after == nil || before.Name != ical.CompEvent || after.Name != ical.CompEvent ||
		before.Props.Get(ical.PropRecurrenceID) != nil || after.Props.Get(ical.PropRecurrenceID) != nil ||
		UID(before) != UID(after) || Rescheduled(before, after) {
		return
	}
	incoming := make(map[string]*ical.Component)
	// The changes from a day on by the series' own names, which in an
	// all-day series find a change the update names in the other form. A
	// single occurrence is never taken for one that way.
	ranges := make(map[string]*ical.Component)
	hasRange := false
	for _, item := range Items(updated) {
		if item.Name == ical.CompEvent && UID(item) == UID(after) && item.Props.Get(ical.PropRecurrenceID) != nil {
			incoming[recurrenceKey(updated, item)] = item
			hasRange = hasRange || rangeID(item) != nil
			if rangeID(item) != nil {
				ranges[names.key(updated, item)] = item
			}
		}
	}
	if !hasRange {
		return
	}

	masterStamp, masterStampErr := stamp(after)
	var keep []*ical.Component
	remove := make(map[*ical.Component]bool)
	for _, item := range Items(stored) {
		id := rangeID(item)
		if id == nil || UID(item) != UID(before) {
			continue
		}
		replacement := incoming[recurrenceKey(stored, item)]
		if replacement == nil {
			replacement = ranges[names.key(stored, item)]
		}
		if replacement != nil {
			if !Newer(item, replacement) {
				continue
			}
			remove[replacement] = true
		} else {
			// An omitted range may have arrived after the master was sent.
			// Its sequence is independent of the master's sequence.
			rangeStamp, err := stamp(item)
			if err != nil || masterStampErr != nil || !rangeStamp.After(masterStamp) {
				continue
			}
		}
		keep = append(keep, item)
		if status, _ := item.Props.Text(ical.PropStatus); strings.EqualFold(status, "CANCELLED") {
			for _, replacement := range incoming {
				if from, _ := fromCutoff(names, updated, replacement.Props.Get(ical.PropRecurrenceID), stored, id); from && !Newer(replacement, item) {
					remove[replacement] = true
				}
			}
		}
	}
	updated.Children = slices.DeleteFunc(updated.Children, func(item *ical.Component) bool { return remove[item] })
	for _, item := range keep {
		updated.Children = append(updated.Children, CloneComponent(item))
		for _, name := range []string{ical.PropRecurrenceID, ical.PropDateTimeStart, ical.PropDateTimeEnd} {
			prop := item.Props.Get(name)
			if prop == nil {
				continue
			}
			if tzid := prop.Params.Get(ical.ParamTimezoneID); tzid != "" && calendarZone(updated, tzid) == nil {
				if zone := calendarZone(stored, tzid); zone != nil {
					updated.Children = append(updated.Children, CloneComponent(zone))
				}
			}
		}
	}
}

func hasAlarm(comp *ical.Component) bool {
	for _, child := range comp.Children {
		if child.Name == ical.CompAlarm {
			return true
		}
	}
	return false
}

// cancellationNames uses the calendar's clock-time identity for floating
// occurrences, as listing does for an exclusion.
func cancellationNames(stored *ical.Calendar, master *ical.Component) recurrenceNames {
	names := recurrenceNamesFor(stored)
	if !names.byDay {
		names.byClock = floating(master.Props.Get(ical.PropDateTimeStart))
	}
	return names
}

// ApplyCancel removes from a stored copy what a CANCEL cancels, and reports
// whether nothing is left of it, in which case the object is to be deleted.
// A cancelled occurrence is excluded from its series, and its override, if
// the copy has one, goes. A change from that day on (RANGE=THISANDFUTURE)
// stays, to govern the later occurrences. A range cancellation keeps its own
// revision.
func ApplyCancel(stored, cancel *ical.Calendar) (gone bool) {
	master := Master(stored)
	if master == nil {
		return true
	}
	// The series is read once for all the items, and so is what it excludes.
	names := cancellationNames(stored, master)
	var excluded map[string]bool
	for _, item := range Items(cancel) {
		if item.Name != master.Name || UID(item) != UID(master) {
			continue
		}
		rid := item.Props.Get(ical.PropRecurrenceID)
		if rid == nil {
			return true
		}
		if rangeID(item) != nil {
			rangeNames := names
			if current := Master(stored); names.detachedDays != nil && current != nil {
				// A copy of detached occurrences knows its days by the ones
				// it holds, which an earlier item may have removed. They
				// are few, and read again as the copy is now, as Cancelled
				// reads the copy once this is applied.
				rangeNames = cancellationNames(stored, current)
			}
			applyRangeCancel(rangeNames, stored, cancel, item, rid)
			continue
		}
		key := names.key(cancel, item)
		var children []*ical.Component
		for _, child := range stored.Children {
			if isItem(child) && child.Props.Get(ical.PropRecurrenceID) != nil && rangeID(child) == nil && names.key(stored, child) == key {
				continue
			}
			children = append(children, child)
		}
		stored.Children = children
		if master := Master(stored); master != nil && master.Props.Get(ical.PropRecurrenceID) == nil {
			exdate := ical.Prop{Name: ical.PropExceptionDates, Value: rid.Value, Params: cloneParams(rid.Params)}
			exdate.Params.Del(ical.ParamRange)
			if names.byDay && len(key) == len("20060102") {
				// In the series' own form, however the cancellation names the day.
				exdate = ical.Prop{Name: ical.PropExceptionDates, Value: key, Params: ical.Params{}}
				exdate.Params.Set(ical.ParamValue, string(ical.ValueDate))
			}
			// A cancellation opened or applied again excludes the occurrence
			// once, however each names it.
			if excluded == nil {
				excluded = names.exclusions(stored, master)
			}
			if !excluded[key] {
				master.Props.Add(&exdate)
				excluded[key] = true
			}
		}
	}
	return len(Items(stored)) == 0
}

// exclusions names the occurrences the EXDATEs of master exclude.
func (names recurrenceNames) exclusions(cal *ical.Calendar, master *ical.Component) map[string]bool {
	excluded := make(map[string]bool)
	for _, property := range master.Props[ical.PropExceptionDates] {
		for _, value := range strings.Split(property.Value, ",") {
			point := property
			point.Value = strings.TrimSpace(value)
			name, _ := names.of(cal, &point)
			excluded[name] = true
		}
	}
	return excluded
}

// Cancelled reports whether a stored copy already reflects what a CANCEL of
// occurrences cancels, so that ApplyCancel has nothing left to do. A
// cancelled occurrence is excluded from its series, or gone from a copy
// without one, and no override of it is left that ApplyCancel would remove,
// unless that override is cancelled itself: another app can cancel an
// occurrence so. A change from a day on (RANGE=THISANDFUTURE) is reflected
// by the cancelled change from that day on that ApplyCancel would store, of
// the same revision, with nothing older left from that day on. A
// cancellation of the whole item is never reflected in a copy that is still
// there.
func Cancelled(stored, cancel *ical.Calendar) bool {
	master := Master(stored)
	if master == nil {
		return true
	}
	// The series is read once for all the items, and so is what it excludes.
	names := cancellationNames(stored, master)
	var excluded map[string]bool
	for _, item := range Items(cancel) {
		if item.Name != master.Name || UID(item) != UID(master) {
			continue
		}
		rid := item.Props.Get(ical.PropRecurrenceID)
		if rid == nil {
			return false
		}
		if rangeID(item) != nil {
			if !rangeCancelled(names, stored, cancel, item, rid) {
				return false
			}
			continue
		}
		key := names.key(cancel, item)
		hidden := false
		for _, child := range Items(stored) {
			if child.Props.Get(ical.PropRecurrenceID) == nil || rangeID(child) != nil || names.key(stored, child) != key {
				continue
			}
			if !statusCancelled(child) {
				return false
			}
			hidden = true
		}
		if !hidden && master.Props.Get(ical.PropRecurrenceID) == nil {
			if excluded == nil {
				excluded = names.exclusions(stored, master)
			}
			if !excluded[key] {
				return false
			}
		}
	}
	return true
}

// rangeCancelled reports whether applyRangeCancel would leave the stored copy
// as it is, but for putting back the cancelled change it removes. names are
// the stored copy's, read once for the whole cancellation.
func rangeCancelled(names recurrenceNames, stored, cancel *ical.Calendar, item *ical.Component, rid *ical.Prop) bool {
	if _, _, err := Time(cancel, rid); err != nil {
		// applyRangeCancel changes nothing either, but nothing was cancelled.
		return false
	}
	master := Master(stored)
	var keepCutoff, marked bool
	for _, child := range Items(stored) {
		original := child.Props.Get(ical.PropRecurrenceID)
		if child.Name != item.Name || original == nil {
			continue
		}
		from, at := fromCutoff(names, stored, original, cancel, rid)
		switch {
		case !from:
		case Newer(child, item):
			keepCutoff = keepCutoff || at
		case at && rangeID(child) != nil && statusCancelled(child) && !Newer(item, child):
			marked = true
		default:
			return false
		}
	}
	return marked || keepCutoff || master.Props.Get(ical.PropRecurrenceID) != nil
}

func statusCancelled(comp *ical.Component) bool {
	status, _ := comp.Props.Text(ical.PropStatus)
	return strings.EqualFold(status, "CANCELLED")
}

// applyRangeCancel applies a cancellation from a day on. names are the stored
// copy's as the cancellation found it, read once for all its items.
func applyRangeCancel(names recurrenceNames, stored, cancel *ical.Calendar, item *ical.Component, rid *ical.Prop) {
	if _, _, err := Time(cancel, rid); err != nil {
		return
	}
	master := Master(stored)
	if master == nil || master.Name != item.Name {
		return
	}
	var keepCutoff bool
	children := stored.Children[:0]
	for _, child := range stored.Children {
		if child.Name == item.Name {
			if original := child.Props.Get(ical.PropRecurrenceID); original != nil {
				if from, at := fromCutoff(names, stored, original, cancel, rid); from {
					if !Newer(child, item) {
						continue
					}
					keepCutoff = keepCutoff || at
				}
			}
		}
		children = append(children, child)
	}
	stored.Children = children
	if master.Props.Get(ical.PropRecurrenceID) != nil || keepCutoff {
		return
	}
	marker := CloneComponent(item)
	marker.Props.Del(ical.PropRecurrenceRule)
	marker.Props.Del(ical.PropRecurrenceDates)
	marker.Props.Del(ical.PropExceptionDates)
	marker.Props.Del(ical.PropDateTimeEnd)
	marker.Props.Del(ical.PropDuration)
	marker.Props.SetText(ical.PropStatus, "CANCELLED")
	if day := names.key(cancel, item); names.byDay && len(day) == len("20060102") {
		// In the series' own form, however the cancellation names the day.
		id := ical.NewProp(ical.PropRecurrenceID)
		id.Value = day
		id.Params.Set(ical.ParamValue, string(ical.ValueDate))
		id.Params.Set(ical.ParamRange, "THISANDFUTURE")
		marker.Props.Set(id)
	}
	start := *marker.Props.Get(ical.PropRecurrenceID)
	start.Name = ical.PropDateTimeStart
	start.Params = cloneParams(start.Params)
	start.Params.Del(ical.ParamRange)
	marker.Props.Set(&start)
	if tzid := start.Params.Get(ical.ParamTimezoneID); tzid != "" && calendarZone(stored, tzid) == nil {
		if zone := calendarZone(cancel, tzid); zone != nil {
			stored.Children = append(stored.Children, CloneComponent(zone))
		}
	}
	stored.Children = append(stored.Children, marker)
}

// fromCutoff reports whether the occurrence prop of cal names is at or after
// the one cutoff of from names, and whether it is that one. In an all-day
// series both are read as days, whichever form each is written in, and in a
// floating series as their written dates and clock times, whatever zone
// either names: the occurrences are at the same clock time in every zone.
func fromCutoff(names recurrenceNames, cal *ical.Calendar, prop *ical.Prop, from *ical.Calendar, cutoff *ical.Prop) (after, at bool) {
	if names.byDay {
		day, err := names.day(cal, prop)
		first, firstErr := names.day(from, cutoff)
		if err != nil || firstErr != nil {
			return false, false
		}
		return !day.Before(first), day.Equal(first)
	}
	read := func(cal *ical.Calendar, prop *ical.Prop) (time.Time, bool, error) { return Time(cal, prop) }
	if names.byClock {
		read = func(_ *ical.Calendar, prop *ical.Prop) (time.Time, bool, error) { return FloatingOccurrenceTime(prop) }
	}
	when, date, err := read(cal, prop)
	limit, isDate, limitErr := read(from, cutoff)
	if err != nil || limitErr != nil || date != isDate {
		return false, false
	}
	return !when.Before(limit), when.Equal(limit)
}

// ApplyReply records in the organizer's stored copy the status an attendee's
// REPLY reports, and reports whether that changed anything. An answer from
// someone the copy does not list is refused, as is one to a revision the
// organizer has since replaced: it accepted a time that no longer stands.
func ApplyReply(stored, reply *ical.Calendar) (changed bool, err error) {
	answered := replyTargets(stored)
	for _, item := range Items(reply) {
		target, ok := answered(reply, item)
		if !ok {
			// An answer for a single occurrence the copy has no override for.
			// Recording it would mean inventing that override; it is left.
			continue
		}
		if Sequence(item) < Sequence(target) {
			return false, ErrOutdated
		}
		for _, answer := range Attendees(item) {
			prop := Attendee(target, answer.Address)
			if prop == nil {
				return false, ErrNotInvited
			}
			if partyOf(prop).Status != answer.Status {
				prop.Params.Set(ical.ParamParticipationStatus, answer.Status)
				changed = true
			}
		}
	}
	return changed, nil
}

// HoldsReply reports whether the stored copy has the component each item of
// a reply answers. ApplyReply leaves an item without one unrecorded; both
// match items through replyTargets, so they cannot disagree.
func HoldsReply(stored, reply *ical.Calendar) bool {
	answered := replyTargets(stored)
	for _, item := range Items(reply) {
		if _, ok := answered(reply, item); !ok {
			return false
		}
	}
	return true
}

// replyTargets finds the component of the stored copy that an item of a
// reply answers.
func replyTargets(stored *ical.Calendar) func(reply *ical.Calendar, item *ical.Component) (*ical.Component, bool) {
	// A guest's app can name an occurrence of an all-day series with a time,
	// or one of a floating series in its own zone. The series names it by
	// its day or its clock time, as Update and ApplyCancel do.
	names := recurrenceNamesFor(stored)
	byKey := map[string]*ical.Component{}
	for _, item := range Items(stored) {
		if name, err := names.name(stored, item); err == nil {
			byKey[name] = item
		}
	}
	return func(reply *ical.Calendar, item *ical.Component) (*ical.Component, bool) {
		name, err := names.name(reply, item)
		if err != nil {
			return nil, false
		}
		target := byKey[name]
		if target == nil {
			return nil, false
		}
		// An answer for a single occurrence cannot update the component
		// that supplies the response for a whole range.
		if id := target.Props.Get(ical.PropRecurrenceID); id != nil && id.Params.Get(ical.ParamRange) != "" {
			replyID := item.Props.Get(ical.PropRecurrenceID)
			if replyID == nil || !strings.EqualFold(id.Params.Get(ical.ParamRange), replyID.Params.Get(ical.ParamRange)) {
				return nil, false
			}
		}
		return target, true
	}
}

// recurrenceKey names which occurrence an item is: "" for a master, or the
// instant its RECURRENCE-ID names, so that the same occurrence matches
// however each side wrote its time.
func recurrenceKey(cal *ical.Calendar, comp *ical.Component) string {
	return (recurrenceNames{}).key(cal, comp)
}

func (names recurrenceNames) key(cal *ical.Calendar, comp *ical.Component) string {
	name, _ := names.name(cal, comp)
	return name
}

// name reserves the empty name for a master. Report an error for
// an invalid ID and retain its raw value for callers that match older copies.
func (names recurrenceNames) name(cal *ical.Calendar, comp *ical.Component) (string, error) {
	prop := comp.Props.Get(ical.PropRecurrenceID)
	if prop == nil {
		return "", nil
	}
	return names.of(cal, prop)
}

// of names the occurrence prop names, a RECURRENCE-ID or one EXDATE value.
func (names recurrenceNames) of(cal *ical.Calendar, prop *ical.Prop) (string, error) {
	if names.byDay {
		day, err := names.day(cal, prop)
		if err != nil {
			return prop.Value, err
		}
		return day.Format("20060102"), nil
	}
	if names.byClock {
		return floatingOccurrenceName(prop)
	}
	t, isDate, err := Time(cal, prop)
	if err != nil {
		return prop.Value, err
	}
	if isDate {
		return t.Format("20060102"), nil
	}
	return t.UTC().Format("20060102T150405Z"), nil
}

// OccurrenceDay reads prop, a RECURRENCE-ID or EXDATE value of cal that names
// a day of the all-day series master, as that day at midnight UTC. A date,
// a floating or zoned time, and exact UTC midnight keep their own date.
// Other UTC times can represent midnight in the app's zone (the Berlin 23rd
// is 20260922T220000Z). Local midnight west of UTC, down to -12:00, falls on
// the same UTC date by 12:00, and east of UTC, up to +14:00, on the UTC
// evening before from 10:00, so a time before 10:00 names its UTC date and
// one after 12:00 the next day. Between the two, either is possible: prefer
// the day the series has, or the nearer midnight when it has both or
// neither.
func OccurrenceDay(cal *ical.Calendar, prop *ical.Prop, master *ical.Component) (time.Time, error) {
	return OccurrenceDays(master)(cal, prop)
}

// OccurrenceDays reads values of the series master as OccurrenceDay does. It
// keeps what it learns of the series' days from one value to the next, so
// reading every EXDATE or RECURRENCE-ID of a series costs about the same per
// value. It is for one goroutine, and does not see changes made to master
// once it has read it.
func OccurrenceDays(master *ical.Component) func(cal *ical.Calendar, prop *ical.Prop) (time.Time, error) {
	names := recurrenceNames{series: newSeriesDays(master)}
	if master != nil && master.Props.Get(ical.PropRecurrenceID) != nil {
		names = detachedRecurrenceNames([]*ical.Component{master})
	}
	return names.day
}

// RecurrenceDateDay reads prop, an RDATE value of an all-day series, as the
// day it adds, at midnight UTC, the way OccurrenceDay reads an EXDATE or
// RECURRENCE-ID. Between 10:00 and 12:00 UTC, where OccurrenceDay asks which
// of the two days the series has, the nearer midnight decides: the extra
// date is itself one of the days the series would answer with. A period
// adds the day of its start.
func RecurrenceDateDay(cal *ical.Calendar, prop *ical.Prop) (time.Time, error) {
	if start, _, period := strings.Cut(prop.Value, "/"); period {
		point := *prop
		point.Value = start
		point.Params = cloneParams(prop.Params)
		point.Params.Del(ical.ParamValue)
		return recurrenceNames{}.day(cal, &point)
	}
	return recurrenceNames{}.day(cal, prop)
}

func (names recurrenceNames) day(cal *ical.Calendar, prop *ical.Prop) (time.Time, error) {
	t, _, err := Time(cal, prop)
	if err != nil {
		return t, err
	}
	day := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
	if !strings.HasSuffix(strings.TrimSpace(prop.Value), "Z") || t.Equal(day) {
		return day, nil
	}
	next := day.AddDate(0, 0, 1)
	switch clock := t.Sub(day); {
	case clock < 10*time.Hour:
		return day, nil
	case clock > 12*time.Hour:
		return next, nil
	}
	if has, hasNext := names.hasDay(day), names.hasDay(next); has != hasNext {
		if hasNext {
			return next, nil
		}
		return day, nil
	}
	if t.Hour() >= 12 {
		return next, nil
	}
	return day, nil
}

func (names recurrenceNames) hasDay(day time.Time) bool {
	if names.series != nil {
		return names.series.has(day)
	}
	return names.detachedDays[day]
}

// Time reads a DATE or DATE-TIME property of an item in cal, and whether it
// is a date.
//
// A TZID is the zone of that name when this system has one, and otherwise
// the VTIMEZONE cal defines under it (RFC 5545 §3.6.5): Outlook names its
// zones the Windows way ("W. Europe Standard Time"), which no zone database
// knows, and a time read as UTC instead is hours out. A zone neither resolves,
// and a floating time, are read as UTC.
func Time(cal *ical.Calendar, prop *ical.Prop) (time.Time, bool, error) {
	value := strings.TrimSpace(prop.Value)
	// The VALUE parameter itself, not ValueType, which answers DATE-TIME for a
	// DTSTART that states no VALUE even when what it holds is a date.
	valueType := strings.ToUpper(prop.Params.Get(ical.ParamValue))
	if valueType == string(ical.ValueDate) || (valueType == "" && len(value) == len("20060102")) {
		t, err := time.ParseInLocation("20060102", value, time.UTC)
		return t, true, err
	}
	if strings.HasSuffix(value, "Z") {
		t, err := time.ParseInLocation("20060102T150405Z", value, time.UTC)
		return t, false, err
	}
	wall, err := time.ParseInLocation("20060102T150405", value, time.UTC)
	if err != nil {
		return wall, false, err
	}
	tzid := prop.Params.Get(ical.ParamTimezoneID)
	if tzid == "" {
		return wall, false, nil
	}
	if loc, ok := loadLocation(tzid); ok {
		t, _ := ResolveWallTime(wall, loc)
		return t, false, nil
	}
	if zone := calendarZone(cal, tzid); zone != nil {
		if offset, ok := zoneOffset(zone, wall, false); ok {
			return wall.Add(-offset).In(time.FixedZone(tzid, int(offset/time.Second))), false, nil
		}
	}
	return wall, false, nil
}

// ZonedTime finds the local time of an instant in a TZID ALPS can resolve.
func ZonedTime(cal *ical.Calendar, instant time.Time, tzid string) (time.Time, bool) {
	if loc, ok := loadLocation(tzid); ok {
		return instant.In(loc), true
	}
	if zone := calendarZone(cal, tzid); zone != nil {
		if offset, ok := zoneOffset(zone, instant.UTC(), true); ok {
			return instant.In(time.FixedZone(tzid, int(offset/time.Second))), true
		}
	}
	return time.Time{}, false
}

func calendarZone(cal *ical.Calendar, tzid string) *ical.Component {
	if cal != nil {
		for _, child := range cal.Children {
			if child.Name == ical.CompTimezone {
				if id, _ := child.Props.Text(ical.PropTimezoneID); id == tzid {
					return child
				}
			}
		}
	}
	return nil
}

// ResolveWallTime reads wall's UTC fields as a clock time in loc. The boolean
// says whether that clock time occurs exactly once. For imported iCalendar
// data RFC 5545 §3.3.5 uses the pre-transition offset for gaps and overlaps.
func ResolveWallTime(wall time.Time, loc *time.Location) (time.Time, bool) {
	t := time.Date(wall.Year(), wall.Month(), wall.Day(), wall.Hour(), wall.Minute(), wall.Second(), wall.Nanosecond(), loc)
	start, end := t.ZoneBounds()
	for _, transition := range []time.Time{start, end} {
		if transition.IsZero() {
			continue
		}
		_, before := transition.Add(-time.Second).In(loc).Zone()
		_, after := transition.In(loc).Zone()
		first := transition.Add(time.Duration(min(before, after)) * time.Second)
		last := transition.Add(time.Duration(max(before, after)) * time.Second)
		if !wall.Before(first) && wall.Before(last) {
			return wall.Add(-time.Duration(before) * time.Second).In(loc), false
		}
	}
	return t, true
}

// zoneOffset finds the most recent VTIMEZONE observance at a wall time or
// UTC instant. The observances express onsets in the wall clock before the
// transition, so their previous offsets convert those onsets to UTC.
func zoneOffset(tz *ical.Component, at time.Time, instant bool) (time.Duration, bool) {
	var (
		best       time.Time
		bestOffset time.Duration
		found      bool
		// Before the first onset, the zone was at the offset that onset left.
		earliest     time.Time
		earliestFrom time.Duration
		haveEarliest bool
	)
	for _, obs := range tz.Children {
		if obs.Name != ical.CompTimezoneStandard && obs.Name != ical.CompTimezoneDaylight {
			continue
		}
		to, okTo := parseOffset(obs.Props.Get(ical.PropTimezoneOffsetTo))
		from, okFrom := parseOffset(obs.Props.Get(ical.PropTimezoneOffsetFrom))
		startProp := obs.Props.Get(ical.PropDateTimeStart)
		if !okTo || startProp == nil {
			continue
		}
		start, err := time.ParseInLocation("20060102T150405", strings.TrimSpace(startProp.Value), time.UTC)
		if err != nil {
			continue
		}
		if !okFrom {
			from = to
		}
		// At a forward clock change, a skipped wall time uses the previous
		// offset. For a repeated wall time the onset already comes after
		// the repeated range, giving it the earlier offset as well.
		shift := max(to-from, 0)
		if instant {
			shift = -from
		}
		through := at.Add(-shift)
		if first := start.Add(shift); !haveEarliest || first.Before(earliest) {
			earliest, earliestFrom, haveEarliest = first, from, true
		}

		onsets := []time.Time{}
		if !start.After(through) {
			onsets = append(onsets, start)
		}
		if rule := obs.Props.Get(ical.PropRecurrenceRule); rule != nil {
			if t, ok := ruleOnset(rule.Value, start, through); ok && !t.IsZero() {
				onsets = append(onsets, t)
			}
		}
		for _, rdate := range obs.Props[ical.PropRecurrenceDates] {
			for _, v := range strings.Split(rdate.Value, ",") {
				if t, err := time.ParseInLocation("20060102T150405", strings.TrimSpace(v), time.UTC); err == nil && !t.After(through) {
					onsets = append(onsets, t)
				}
			}
		}
		for _, t := range onsets {
			t = t.Add(shift)
			if !found || t.After(best) {
				best, bestOffset, found = t, to, true
			}
		}
	}
	if found {
		return bestOffset, true
	}
	if haveEarliest {
		return earliestFrom, true
	}
	return 0, false
}

// lastOnset finds an observance rule's last onset at or before through, or
// the zero time.
func lastOnset(opt rrule.ROption, through time.Time) time.Time {
	before := func(opt rrule.ROption) time.Time {
		r, err := NewRule(opt)
		if err != nil {
			return time.Time{}
		}
		return r.Before(through, true)
	}
	if opt.Freq != rrule.YEARLY {
		if opt.Freq <= rrule.DAILY {
			return frequentOnset(opt, through)
		}
		return before(opt)
	}
	// The library otherwise stops an unbounded rule about 290 years after
	// DTSTART.
	if opt.Until.IsZero() {
		opt.Until = through
	}
	interval := max(opt.Interval, 1)
	// A rule with a COUNT counts every onset from DTSTART, for its first
	// maxCountedObservanceSteps intervals, and a time past them reads its
	// last onset within them.
	if opt.Count != 0 {
		if last := opt.Dtstart.AddDate(min(maxCountedObservanceSteps*interval, endOfCalendar.Year()), 0, 0); last.Before(opt.Until) {
			opt.Until = last.Add(-time.Second)
		}
		return before(opt)
	}
	// Zones are defined from long ago (Outlook's start in 1601), and walking
	// every year since is slow. Without a COUNT, the rule started on the same
	// month, day and time of a later year its interval reaches gives the same
	// onsets from then on. It starts early enough that the next year it
	// reaches is over before the year it is read up to. February 29 moves to
	// March 1 in a common year, so a rule from February 29 starts in the
	// latest of the next few years back that is a leap year. A rule that skips
	// years may have no onset since; it is then read from DTSTART.
	end := through
	if opt.Until.Before(end) {
		end = opt.Until
	}
	for years, tries := (end.Year()-1-interval-opt.Dtstart.Year())/interval*interval, 0; years > 0 && tries < 8; years, tries = years-interval, tries+1 {
		later := opt
		later.Dtstart = opt.Dtstart.AddDate(years, 0, 0)
		if later.Dtstart.Month() != opt.Dtstart.Month() {
			continue
		}
		if t := before(later); !t.IsZero() {
			return t
		}
		break
	}
	return before(opt)
}

// parseOffset reads a UTC-OFFSET value: +HHMM or +HHMMSS.
func parseOffset(prop *ical.Prop) (time.Duration, bool) {
	if prop == nil {
		return 0, false
	}
	v := strings.TrimSpace(prop.Value)
	if len(v) != 5 && len(v) != 7 {
		return 0, false
	}
	sign := time.Duration(1)
	switch v[0] {
	case '-':
		sign = -1
	case '+':
	default:
		return 0, false
	}
	h, err1 := strconv.Atoi(v[1:3])
	m, err2 := strconv.Atoi(v[3:5])
	s := 0
	var err3 error
	if len(v) == 7 {
		s, err3 = strconv.Atoi(v[5:7])
	}
	if err1 != nil || err2 != nil || err3 != nil {
		return 0, false
	}
	return sign * (time.Duration(h)*time.Hour + time.Duration(m)*time.Minute + time.Duration(s)*time.Second), true
}
