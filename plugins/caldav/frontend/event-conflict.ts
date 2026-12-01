import { browserCalendarZone, type CalendarZone } from '../../../frontend/src/utils/calendar-zone';
import { addressOfPerson, isAllDayEvent, type EventData, type EventEditField, type EventInput, type EventResolution, type Reminder, type RepeatRule } from './calendar-service';

export interface EventDifference {
    key: EventEditField;
    label: string;
    draft: string;
    latest: string;
}

/** The dates, and times in the display zone as the editor shows them. */
function daySpan(event: Pick<EventInput, 'start' | 'end' | 'allDay'>, floating: boolean, zone: CalendarZone, locale?: string): string {
    const allDay = isAllDayEvent(event);
    const date = new Intl.DateTimeFormat(locale, allDay
        ? { dateStyle: 'medium', timeZone: 'UTC' }
        : { dateStyle: 'medium', timeStyle: 'medium', timeZone: zone.name });
    const start = allDay ? new Date(event.start) : zone.parseEventTime(event.start, floating);
    const end = allDay ? new Date(event.end) : zone.parseEventTime(event.end, floating);
    if (allDay && end > start) end.setUTCDate(end.getUTCDate() - 1);
    const first = date.format(start);
    const last = date.format(end);
    return first === last ? first : `${first} – ${last}`;
}

function sameRepeatRule(left?: RepeatRule, right?: RepeatRule): boolean {
    return !!left && !!right
        && left.frequency === right.frequency
        && left.interval === right.interval
        && left.count === right.count
        && left.untilDate === right.untilDate
        && (left.weekdays ?? []).join(',') === (right.weekdays ?? []).join(',');
}

function formatRepeatRule(rule?: RepeatRule): string {
    if (!rule) return '';
    const parts = [`FREQ=${rule.frequency}`];
    if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
    if (rule.weekdays?.length) parts.push(`BYDAY=${rule.weekdays.join(',')}`);
    if (rule.count) parts.push(`COUNT=${rule.count}`);
    if (rule.untilDate) parts.push(`UNTIL=${rule.untilDate.replaceAll('-', '')}`);
    return parts.join(';');
}

function formatReminders(reminders?: Reminder[]): string {
    return (reminders ?? []).map(r => `${r.amount} ${r.unit} (${r.when})`).join(', ');
}

export function eventDifferences(draft: EventInput, latest: EventData, locale?: string, allDayLabel?: string,
    zone: CalendarZone = browserCalendarZone): EventDifference[] {
    const fields: EventDifference[] = [];
    const add = (key: EventEditField, label: string, left = '', right = '') => {
        if (left !== right) fields.push({ key, label, draft: left, latest: right });
    };
    const isOrganizerOrPersonal = latest.role !== 'attendee' && (!latest.organizer || latest.role === 'organizer');
    add('summary', 'calendar.summary', draft.summary, latest.summary);
    if (Date.parse(draft.start) !== Date.parse(latest.start) || Date.parse(draft.end) !== Date.parse(latest.end)
        || isAllDayEvent(draft) !== isAllDayEvent(latest)) {
        const describe = (event: typeof draft | typeof latest) => {
            // An edit keeps an event floating or not; the draft does not say.
            const span = daySpan(event, !!latest.floating, zone, locale);
            return isAllDayEvent(event) && allDayLabel ? `${allDayLabel} · ${span}` : span;
        };
        const local = describe(draft);
        const remote = describe(latest);
        fields.push({
            key: 'time',
            label: 'calendar.conflict.dateTime',
            // During a repeated clock hour, different instants can have the
            // same local date and time. Show the offset-bearing values then.
            draft: local === remote ? `${draft.start} – ${draft.end}` : local,
            latest: local === remote ? `${latest.start} – ${latest.end}` : remote,
        });
    }
    add('location', 'calendar.location', draft.location, latest.location);
    if (draft.conferenceLink !== undefined && isOrganizerOrPersonal) {
        add('conferenceLink', 'calendar.meetingLink', draft.conferenceLink, latest.conferenceLink);
    }
    if (draft.classification !== undefined) {
        add('classification', 'calendar.classification', draft.classification, latest.classification);
    }
    if (draft.reminders !== undefined) {
        add('reminders', 'calendar.reminders.title', formatReminders(draft.reminders), formatReminders(latest.reminders));
    }
    add('description', 'calendar.description', draft.description, latest.description);
    if (draft.replaceRepeat) {
        const series = latest.seriesMaster ?? latest;
        fields.push({
            key: 'rrule',
            label: 'calendar.repeat',
            draft: formatRepeatRule(draft.repeatDraft),
            latest: series.rrule || formatRepeatRule(series.repeat),
        });
    } else if (!draft.recurrenceId) {
        if (draft.repeatDraft) {
            if (!sameRepeatRule(draft.repeatDraft, latest.repeat)) {
                fields.push({
                    key: 'rrule',
                    label: 'calendar.repeat',
                    draft: formatRepeatRule(draft.repeatDraft),
                    latest: latest.rrule || formatRepeatRule(latest.repeat),
                });
            }
        } else {
            add('rrule', 'calendar.repeat', draft.rrule, latest.rrule);
        }
    }
    if (draft.attendees && isOrganizerOrPersonal) {
        const addresses = (people: EventData['attendees']) => (people ?? []).map(addressOfPerson).sort().join(', ');
        add('attendees', 'invitations.guests', addresses(draft.attendees), addresses(latest.attendees));
    }
    return fields;
}

export function guardedResolution(draft: EventInput, etag: string, fields: EventEditField[]): EventResolution {
    const resolution: EventResolution = {
        etag,
        resolveFields: fields,
        recurrenceId: draft.recurrenceId,
        following: draft.following,
        notify: draft.notify,
        lang: draft.lang,
    };
    for (const field of fields) {
        switch (field) {
            case 'time':
                Object.assign(resolution, { start: draft.start, end: draft.end, allDay: draft.allDay, timeZone: draft.timeZone });
                break;
            case 'rrule':
                Object.assign(resolution, { rrule: draft.rrule, repeatDraft: draft.repeatDraft, replaceRepeat: draft.replaceRepeat });
                break;
            case 'reminders':
                // Alarm indices belong to the version the editor opened, not the
                // reviewed revision; strip them so the draft replaces editable alarms cleanly.
                resolution.reminders = draft.reminders?.map(({ amount, unit, when }) => ({ amount, unit, when }));
                break;
            case 'attendees':
                resolution.attendees = draft.attendees;
                break;
            case 'conferenceLink':
                resolution.conferenceLink = draft.conferenceLink;
                break;
            case 'classification':
                resolution.classification = draft.classification;
                break;
            default:
                resolution[field] = draft[field];
        }
    }
    return resolution;
}
