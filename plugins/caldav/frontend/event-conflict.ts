import type { I18nStore } from '../../../frontend/src/store/i18n-store';
import { browserCalendarZone, type CalendarZone } from '../../../frontend/src/utils/calendar-zone';
import { addressOfPerson, isAllDayEvent, type EventData, type EventEditField, type EventInput, type EventResolution, type Reminder, type RepeatRule } from './calendar-service';
import { reminderLabel } from './calendar-reminder-editor';

export interface EventDifference {
    key: EventEditField;
    label: string;
    draft: string;
    latest: string;
}

/** The display zone and wording the editor uses for the review. */
export interface ReviewWording {
    zone?: CalendarZone;
    i18nStore?: Pick<I18nStore, 't' | 'getIntlLanguage'>;
    /** The event the editor opened: a draft that keeps its repeat rule sends only the rule's text. */
    opened?: Pick<EventData, 'rrule' | 'repeat'>;
}

const FREQUENCY_LABELS: Record<RepeatRule['frequency'], string> = {
    DAILY: 'calendar.repeatDaily',
    WEEKLY: 'calendar.repeatWeekly',
    MONTHLY: 'calendar.repeatMonthly',
    YEARLY: 'calendar.repeatYearly',
};
// calendar.days counts from Sunday.
const WEEKDAY_NUMBERS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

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

/** Tells two lists of reminders apart, whatever their words. */
function remindersKey(reminders?: Reminder[]): string {
    return (reminders ?? []).map(r => `${r.amount} ${r.unit} (${r.when})`).join(', ');
}

function describeReminders(reminders: Reminder[] | undefined, wording: ReviewWording): string {
    const labels = (reminders ?? []).map(reminder => reminderLabel(reminder, wording.i18nStore));
    return new Intl.ListFormat(wording.i18nStore?.getIntlLanguage?.(), { type: 'unit', style: 'short' }).format(labels);
}

/**
 * A repeat in the words of the editor's repeat controls, or undefined for a
 * rule they cannot show, which the editor calls Custom.
 */
function describeRepeat(rule: RepeatRule | undefined, rrule: string | undefined, wording: ReviewWording): string | undefined {
    const store = wording.i18nStore;
    const t = (key: string, params?: Record<string, unknown>) => store?.t(key, params) ?? key;
    const locale = store?.getIntlLanguage?.();
    const preset = (Object.keys(FREQUENCY_LABELS) as RepeatRule['frequency'][]).find(frequency => rrule === `FREQ=${frequency}`);
    rule ??= preset && { frequency: preset, interval: 1 };
    if (!rule) return rrule ? undefined : t('calendar.repeatNone');
    const parts = [rule.interval > 1
        ? t(`calendar.repeatEvery.${rule.frequency}`, { count: rule.interval })
        : t(FREQUENCY_LABELS[rule.frequency])];
    if (rule.weekdays?.length) {
        parts.push(new Intl.ListFormat(locale, { type: 'conjunction' })
            .format(rule.weekdays.map(day => t(`calendar.days.${WEEKDAY_NUMBERS[day]}`))));
    }
    if (rule.count) parts.push(t('calendar.repeatEndsAfter', { count: rule.count }));
    if (rule.untilDate) {
        const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${rule.untilDate}T00:00:00Z`));
        parts.push(t('calendar.repeatEndsOn', { date }));
    }
    return parts.join(' · ');
}

export function eventDifferences(draft: EventInput, latest: EventData, locale?: string, allDayLabel?: string,
    wording: ReviewWording = {}): EventDifference[] {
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
            const span = daySpan(event, !!latest.floating, wording.zone ?? browserCalendarZone, locale);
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
    if (draft.reminders !== undefined && remindersKey(draft.reminders) !== remindersKey(latest.reminders)) {
        fields.push({
            key: 'reminders',
            label: 'calendar.reminders.title',
            draft: describeReminders(draft.reminders, wording),
            latest: describeReminders(latest.reminders, wording),
        });
    }
    add('description', 'calendar.description', draft.description, latest.description);
    const repeat = (draftRule: RepeatRule | undefined, draftText: string | undefined, saved: EventData) => {
        const mine = describeRepeat(draftRule, draftText, wording);
        const theirs = describeRepeat(saved.repeat, saved.rrule, wording);
        const custom = wording.i18nStore?.t('calendar.repeatCustom') ?? 'calendar.repeatCustom';
        // Two different rules the controls cannot show would both read
        // Custom: tell them apart by the rules themselves, as the dates do
        // in a repeated hour.
        fields.push(mine === undefined && theirs === undefined
            ? { key: 'rrule', label: 'calendar.repeat', draft: draftText ?? '', latest: saved.rrule ?? '' }
            : { key: 'rrule', label: 'calendar.repeat', draft: mine ?? custom, latest: theirs ?? custom });
    };
    if (draft.replaceRepeat) {
        repeat(draft.repeatDraft, undefined, latest.seriesMaster ?? latest);
    } else if (!draft.recurrenceId) {
        if (draft.repeatDraft) {
            if (!sameRepeatRule(draft.repeatDraft, latest.repeat)) repeat(draft.repeatDraft, undefined, latest);
        } else if ((draft.rrule ?? '') !== (latest.rrule ?? '')) {
            const kept = draft.rrule && draft.rrule === wording.opened?.rrule ? wording.opened.repeat : undefined;
            repeat(kept, draft.rrule, latest);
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
