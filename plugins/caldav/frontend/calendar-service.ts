import { browserCalendarZone, type CalendarZone } from '../../../frontend/src/utils/calendar-zone';
import { davReadError } from './dav-state';
import { encodePathParam, fetchWithTimeout, HttpStatusError } from '../../../frontend/src/utils/fetch-utils';
import { parseWrittenAddress } from '../../../frontend/src/utils/address-display';
import { getTagTextColor } from '../../../frontend/src/utils/flags';
import { dueOf, type TaskData } from './tasks-service';
import { invitationService, type CalendarResourceType, type InvitationPerson, type SavedInvitation } from './invitation-service';
import type { EventLink } from './event-links';

export interface DirectorySuggestion {
    name: string;
    address: string;
    userType?: CalendarResourceType;
}

export interface CalendarQuota {
    usedBytes?: number;
    availableBytes?: number;
}

export interface CalendarStorageResult {
    items: Array<{ path: string; uid: string; summary: string; calendar: string; bytes: number }>;
    partial: boolean;
}

export interface CalendarImportCounts {
    imported: number;
    skipped: number;
    failed: number;
}

export interface CalendarImportProgress extends CalendarImportCounts {
    processed: number;
    total: number;
}

export interface CalendarImportResult extends CalendarImportCounts {
    issues: Array<{ title: string; reason: 'invalid' | 'unsupported' | 'duplicate' | 'saveFailed' }>;
}

export type CalendarShareAccess = 'read' | 'read-write';

export interface CalendarSharee {
    href: string;
    name?: string;
    access: CalendarShareAccess;
    status?: 'accepted' | 'declined' | 'pending' | 'invalid';
}

export interface CalendarSharing {
    available: boolean;
    sharees: CalendarSharee[];
}

export interface CalendarShareChange {
    email?: string;
    href?: string;
    access: CalendarShareAccess | 'no-access';
}

export interface CalendarData {
    name: string;
    description: string;
    path: string;
    /** The colour the server holds for the calendar, as #rrggbb; none when it holds none. */
    color?: string;
    /** The components the calendar takes, as its server states them; none stated means all. */
    components?: string[];
    quota?: CalendarQuota;
    includeInFreeBusy?: boolean;
    readOnly?: boolean;
    /** The server granted access to this calendar through a proxy role. */
    delegated?: boolean;
}

export type CalendarShareAction = 'accept' | 'decline' | 'dismiss';

export interface CalendarShareInvitation {
    path: string;
    name: string;
    owner: string;
    access: 'read' | 'read-write';
}

/**
 * The server's refusal to send an update to the entire series: some guests
 * attend only part of it, and the update would give them dates they do not
 * have. Saved without sending, it changes only the organizer's copy.
 */
export const SERIES_NOTIFY_UNAVAILABLE = 'calendar_series_notify_unavailable';

/**
 * A split of a series (moving or changing the repeat of this and following
 * occurrences) whose new event was changed elsewhere before the server could
 * confirm it. The original series and the new event both remain.
 */
export const SPLIT_COPY_CHANGED = 'calendar_split_copy_changed';

/**
 * Whether a calendar takes events.
 *
 * A server can keep tasks in calendars of their own (Apple's Reminders lists
 * are such calendars). Listed on the calendar page they showed no events, and
 * an event saved into one was refused.
 */
export function holdsEvents(calendar: Pick<CalendarData, 'components'>): boolean {
    return !calendar.components?.length || calendar.components.some(component => component.toUpperCase() === 'VEVENT');
}

export function holdsTasks(calendar: Pick<CalendarData, 'components'>): boolean {
    return !calendar.components?.length || calendar.components.some(component => component.toUpperCase() === 'VTODO');
}

/** What an empty date or hour can open, given the writable collections. */
export type CalendarCreation = false | 'event' | 'task' | 'both';

/** The collection protected by the delete route. */
export function isDefaultCalendarPath(path: string): boolean {
    return /(?:^|\/)default\/?$/.test(path);
}

/** Missing privilege information leaves the server to decide on a write. */
export function writableCalendars<T extends { readOnly?: boolean }>(calendars: readonly T[]): T[] {
    return calendars.filter(calendar => !calendar.readOnly);
}

export interface RepeatRule {
    frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
    interval: number;
    weekdays?: string[];
    count?: number;
    untilDate?: string;
}

export function eventMoveTargets(source: EventData, calendars: readonly CalendarData[]): CalendarData[] {
    return writableCalendars(calendars).filter(calendar => calendar.path !== source.calendarPath && holdsEvents(calendar));
}

export interface EventData {
    uid: string;
    summary: string;
    description?: string;
    start: string;
    end: string;
    path: string;
    calendarPath: string;
    readOnly?: boolean;
    /** UI affordance derived from the currently listed calendars. */
    canMove?: boolean;
    color?: string;
    location?: string;
    conferenceLink?: string;
    eventUrl?: string;
    classification?: string;
    rrule?: string;
    repeat?: RepeatRule;
    /** The stored time zone for the repeat rule. An omitted zone uses UTC for timed saves. */
    repeatZone?: string;
    utcRepeat?: boolean;
    /** VEVENT status, distinct from the attendee's answer. */
    eventState?: 'confirmed' | 'tentative' | 'cancelled';
    /** The original date or instant of an occurrence, even when moved. */
    recurrenceId?: string;
    /** Whether the server can change this occurrence independently. */
    canEditOccurrence?: boolean;
    canEditFollowing?: boolean;
    /** Whether this occurrence and later ones can move between calendars. */
    canMoveFollowing?: boolean;
    /** Whether the organizer can cancel this meeting occurrence. */
    canCancelOccurrence?: boolean;
    canCancelFollowing?: boolean;
    /** Whether the attendee can answer this occurrence independently. */
    canRespondOccurrence?: boolean;
    /** This series edit keeps its schedule and attendee list. */
    seriesDetailsOnly?: boolean;
    /** Brief view emphasis after this event changes on a live refresh. */
    pushUpdated?: boolean;
    /** The master read with this occurrence. The editor opens the series. */
    seriesMaster?: EventData;
    /** Editable display alarms and whether the event also holds another kind. */
    reminders?: Reminder[];
    otherReminders?: boolean;
    /** Stated by the server from the event's own DTSTART; see isAllDayEvent. */
    allDay?: boolean;
    floating?: boolean;
    /** The version the event was read at. Sent back with an edit, which the
     * server refuses (412) if the event was saved elsewhere since. */
    etag?: string;
    /** Set when this is not an event but a task drawn on the calendar; see taskChips. */
    task?: TaskData;
    /** Who a meeting involves. */
    organizer?: InvitationPerson;
    attendees?: InvitationPerson[];
    /** The user's part in a meeting: 'organizer', 'attendee', or none for an event of their own. */
    role?: 'organizer' | 'attendee' | '';
    /** The user's answer, when they are an attendee. */
    status?: string;
    /** The event is over (a repeating one, its last occurrence): nobody is told of a change to it, or asked to answer it. */
    ended?: boolean;
}

/** Calendar dates are local on the display, while timed values are instants. */
export function eventDisplayDate(value: string, allDay: boolean): Date {
    return new Date(allDay ? `${value.slice(0, 10)}T00:00:00` : value);
}

export type ReminderUnit = 'minute' | 'hour' | 'day' | 'week';
export type ReminderWhen = 'before-start' | 'after-start' | 'before-end' | 'after-end';

export interface Reminder {
    /** Position in the calendar object at the version this editor opened. */
    index?: number;
    amount: number;
    unit: ReminderUnit;
    when: ReminderWhen;
}

/** What a save answers: where the event is, and the version now stored. */
export interface SavedEvent {
    ok: string;
    path: string;
    etag?: string;
    /** The SMTP submission server accepted at least one message. */
    sent?: boolean;
    /** Saved, with at least one email submission unconfirmed. */
    sendFailed?: boolean;
}

export interface AvailabilityInput {
    start: string;
    end: string;
    timeZone?: string;
    attendees: { email: string }[];
}

export interface AvailabilityResult {
    status: 'ok' | 'unsupported' | 'restricted' | 'unavailable';
    guests?: {
        email: string;
        status: 'free' | 'busy' | 'restricted' | 'unavailable';
        busy?: { start: string; end: string }[];
    }[];
}

/** What the event editor sends. */
export type EventInput = Omit<EventData, 'uid' | 'path' | 'pushUpdated' | 'canEditOccurrence' | 'canEditFollowing' | 'canMoveFollowing' | 'canCancelOccurrence' | 'canCancelFollowing' | 'canRespondOccurrence' | 'seriesDetailsOnly' | 'utcRepeat' | 'seriesMaster' | 'eventUrl' | 'otherReminders' | 'repeat' | 'repeatZone' | 'canMove'> & {
    following?: boolean;
    replaceRepeat?: boolean;
    repeatDraft?: RepeatRule;
    /** New timed events send local start/end fields in this named zone. */
    timeZone?: string;
    /** Whether to tell the guests about the change; unsaid is yes. */
    notify?: boolean;
    /** The language to write those messages in. */
    lang?: string;
};

/** A meeting action only opens an absolute HTTP(S) URL without credentials. */
export function meetingWebHref(value?: string): string | undefined {
    if (!value || !/^https?:\/\//i.test(value)) return undefined;
    try {
        const url = new URL(value);
        return url.hostname && !url.username && !url.password ? url.href : undefined;
    } catch {
        return undefined;
    }
}

export const EVENT_CLASSIFICATIONS: ReadonlyMap<string, string> = new Map([
    ['', 'calendar.classificationOptions.default'],
    ['PUBLIC', 'calendar.classificationOptions.public'],
    ['PRIVATE', 'calendar.classificationOptions.private'],
    ['CONFIDENTIAL', 'calendar.classificationOptions.confidential'],
]);

export class EventWallTimeError extends HttpStatusError {}
export class SeriesZoneUnsupported extends HttpStatusError {}

export interface SeriesZoneInput {
    etag: string;
    timeZone: string;
    wallTime: string;
    lang?: string;
}

export interface SeriesZoneOccurrence { start: string; end: string }

export interface SeriesZonePreview {
    timeZone: string;
    wallTime: string;
    before: SeriesZoneOccurrence[];
    after: SeriesZoneOccurrence[];
}

export type EventEditField = 'summary' | 'description' | 'location' | 'conferenceLink' | 'classification' | 'reminders' | 'time' | 'rrule' | 'attendees';

export type EventResolution = Partial<EventInput> & { etag: string; resolveFields: EventEditField[] };

export interface CalendarListing {
    calendars: CalendarData[];
    /** Quota reported for the calendar home, independently of its collections. */
    quota?: CalendarQuota;
    /** Who sends invitations and replies: the calendar server, or alps by email. */
    scheduling?: 'server' | 'email';
    /**
     * Set when the delegated calendars could not all be looked up, so that
     * some calendars may be missing from `calendars` although they still exist.
     */
    partial?: boolean;
}

/**
 * A guest as the address field spells one: `"Name" <address>` or a bare
 * address. The name is read as the pill reads it, a quoted one unescaped: a
 * guest picked from the suggestions has a quote or a backslash in the name
 * escaped, and the escapes were saved into the invitation.
 */
export function personFromAddress(address: string): InvitationPerson | null {
    const trimmed = address.trim();
    const angled = /^(.*)<([^<>\s]+@[^<>\s]+)>$/.exec(trimmed);
    if (angled) {
        const { name } = parseWrittenAddress(trimmed);
        return name ? { email: angled[2], name } : { email: angled[2] };
    }
    return /^[^\s@<>]+@[^\s@<>]+$/.test(trimmed) ? { email: trimmed } : null;
}

/**
 * The address field's spelling of a guest. A backslash in the name is
 * escaped, as a quoted name is read back with its escapes undone.
 */
export function addressOfPerson(person: InvitationPerson): string {
    const name = person.name?.replace(/"/g, '').trim();
    return name ? `"${name.replace(/\\/g, '\\\\')}" <${person.email}>` : person.email;
}

/** Whether saving or removing a task emails anyone; see tellsSomeone. */
export function taskTellsSomeone(task: Pick<TaskData, 'role' | 'attendees' | 'answer'> | undefined | null, scheduling: string | undefined): boolean {
    return !!task && tellsSomeone({ role: task.role, attendees: task.attendees, status: task.answer }, scheduling);
}

/**
 * Whether saving or removing an event emails anyone, which alps does itself
 * only when the server does not schedule: a meeting the user organizes, or an
 * invitation they have not declined, and neither once it is over.
 */
export function tellsSomeone(event: Pick<EventData, 'role' | 'attendees' | 'status' | 'ended'> | undefined, scheduling: string | undefined): boolean {
    if (!event || scheduling === 'server' || event.ended) return false;
    if (event.role === 'organizer') return (event.attendees?.length ?? 0) > 0;
    return event.role === 'attendee' && event.status !== 'declined';
}

const CALENDAR_COLORS = [
    '#2563eb', // blue
    '#16a34a', // green
    '#d97706', // amber
    '#dc2626', // red
    '#9333ea', // purple
    '#0891b2', // cyan
    '#db2777', // pink
    '#ea580c', // orange
];

export function getCalendarColor(identifier: string): string {
    let hash = 0;
    for (let i = 0; i < identifier.length; i++) {
        hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % CALENDAR_COLORS.length;
    return CALENDAR_COLORS[index];
}

/**
 * The colour each calendar is drawn in, by the calendar's path: the one its
 * server holds, where every other client reads it too, and one worked out
 * from the path for a calendar that has none.
 */
export function calendarColors(calendars: Pick<CalendarData, 'path' | 'color'>[]): (path: string) => string {
    const held = new Map<string, string>();
    for (const calendar of calendars) {
        if (calendar.color) held.set(calendar.path, calendar.color);
    }
    return path => held.get(path) ?? getCalendarColor(path);
}

/**
 * The colour to write in on a calendar's colour: black or white, whichever
 * contrasts more, as a tag's name is written on its colour. White alone
 * suited the colours worked out here; one from the server can be anything,
 * and a title in white on a pale one could not be read.
 */
export function textOnCalendarColor(color: string | undefined): string {
    return getTagTextColor(color ?? '');
}

/**
 * Whether an event is all-day, as the SERVER says.
 *
 * This used to be guessed from the strings: both ends at UTC midnight meant
 * all-day. For the guess to hold, the editor saved all-day events as UTC-midnight
 * date-times, which every other CalDAV client shows as a timed event starting at
 * midnight UTC (the evening before, anywhere west of it). The backend now writes
 * DATE values and reports `allDay` from the property itself, still recognising
 * the UTC-midnight events saved before.
 */
export function isAllDayEvent(event: Pick<EventData, 'allDay'>): boolean {
    return event.allDay === true;
}

class CalendarService {
    async fetchLinkedEvent(link: EventLink, signal: AbortSignal): Promise<EventData> {
        const params = new URLSearchParams({ path: link.path, uid: link.uid });
        if (link.occurrence) params.set('occurrence', link.occurrence);
        const response = await fetchWithTimeout(`/calendar/linked-event?${params}`, { signal, cache: 'no-store' });
        if (!response.ok) throw new HttpStatusError(response.status, 'Failed to open the event link');
        const { event, seriesMaster }: { event: EventData; seriesMaster?: EventData } = await response.json();
        return { ...event, seriesMaster };
    }

    async checkAvailability(input: AvailabilityInput, signal: AbortSignal): Promise<AvailabilityResult> {
        const response = await fetchWithTimeout('/calendar/availability', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
            signal,
        });
        if (!response.ok) throw new HttpStatusError(response.status, 'Failed to check guest availability');
        return response.json();
    }

    async directorySuggestions(query: string): Promise<DirectorySuggestion[]> {
        const response = await fetchWithTimeout(`/calendar/directory?query=${encodeURIComponent(query)}&resources=1`, {}, 25000, { background: true });
        if (!response.ok) return [];
        const { people } = await response.json();
        return Array.isArray(people) ? people : [];
    }

    async fetchCalendarSharing(path: string): Promise<CalendarSharing> {
        const response = await fetchWithTimeout(`/calendar/calendars/${encodePathParam(path)}/sharing`,
            { cache: 'no-store' }, undefined, { background: true });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Calendar sharing is unavailable');
        }
        return response.json();
    }

    async changeCalendarSharing(path: string, change: CalendarShareChange): Promise<CalendarSharing> {
        const response = await fetchWithTimeout(`/calendar/calendars/${encodePathParam(path)}/sharing`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(change)
        });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Calendar sharing change failed');
        }
        return response.json();
    }

    async fetchCalendars(): Promise<CalendarListing> {
        const response = await fetchWithTimeout('/calendar/calendars');
        if (!response.ok) {
            throw await davReadError(response, 'calendars_unavailable');
        }
        return response.json();
    }

    async fetchStorageItems(signal: AbortSignal, calendarPath?: string): Promise<CalendarStorageResult> {
        const query = calendarPath ? `?${new URLSearchParams({ calendar: calendarPath })}` : '';
        const response = await fetchWithTimeout(`/calendar/storage/items${query}`, { signal, cache: 'no-store' });
        if (!response.ok) throw new HttpStatusError(response.status, 'Failed to read calendar storage');
        return response.json();
    }

    async exportCalendar(path: string): Promise<Blob> {
        const response = await fetchWithTimeout(`/calendar/calendars/${encodePathParam(path)}/export`);
        if (!response.ok) throw await davReadError(response, 'calendar_export_failed');
        return response.blob();
    }

    async importCalendar(
        path: string,
        file: File,
        onProgress: (progress: CalendarImportProgress) => void,
    ): Promise<CalendarImportResult> {
        const streamType = 'application/x-ndjson';
        const response = await fetchWithTimeout(`/calendar/calendars/${encodePathParam(path)}/import`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/calendar', Accept: streamType },
            body: file,
        }, 135_000, { background: true });
        if (!response.ok) throw new HttpStatusError(response.status, 'Calendar import failed');

        // A rolling deployment can still answer with the original JSON result.
        if (!response.headers.get('Content-Type')?.startsWith(streamType)) {
            const result: CalendarImportResult = await response.json();
            const skipped = result.issues.filter(issue => issue.reason === 'duplicate' || issue.reason === 'unsupported').length;
            return { ...result, skipped: result.skipped ?? skipped, failed: result.failed ?? result.issues.length - skipped };
        }
        if (!response.body) throw new Error('Missing calendar import response');
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffered = '';
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                buffered += value;
                const lines = buffered.split('\n');
                buffered = lines.pop() ?? '';
                for (const line of lines) {
                    const frame: CalendarImportProgress & { result?: CalendarImportResult } = JSON.parse(line);
                    if (frame.result) return frame.result;
                    onProgress(frame);
                }
            }
        } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
        }
        throw new Error('Calendar import ended without a result');
    }

    async fetchShareInvitations(signal?: AbortSignal): Promise<CalendarShareInvitation[]> {
        const controller = new AbortController();
        const onAbort = () => controller.abort();
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) controller.abort();
        const timer = setTimeout(() => controller.abort(), 25_000);
        try {
            const response = await fetch('/calendar/share-invitations', {
                cache: 'no-store',
                headers: { 'X-Alps-Background': '1' },
                signal: controller.signal,
            });
            if (!response.ok) throw await davReadError(response, 'calendar_share_invitations_unavailable');
            const body = await response.json();
            return Array.isArray(body?.invitations) ? body.invitations : [];
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
        }
    }

    async respondToShare(path: string, action: CalendarShareAction): Promise<{ calendarPath: string }> {
        const response = await fetchWithTimeout(`/calendar/share-invitations/${encodePathParam(path)}/respond`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action }),
        });
        if (!response.ok) throw await davReadError(response, 'calendar_share_response_failed');
        return response.json();
    }

    async fetchEvents(
        start: Date,
        end: Date,
        query?: string,
        options?: {
            searchWindow?: { start: Date; end: Date };
            wallWindow?: { start: Date; end: Date };
            allDatesZone?: string;
        },
    ): Promise<{ events: EventData[]; series?: Record<string, EventData>; failedCalendars?: number }> {
        const { searchWindow, wallWindow, allDatesZone } = options ?? {};
        const params = new URLSearchParams();
        params.append('start', start.toISOString());
        params.append('end', end.toISOString());
        params.append('instances', '1');
        if (query) {
            params.append('query', query);
            if (allDatesZone) {
                params.append('search_all', '1');
                params.append('search_tz', allDatesZone);
            } else if (searchWindow) {
                params.append('search_start', searchWindow.start.toISOString());
                params.append('search_end', searchWindow.end.toISOString());
            }
        }
        const wallRange = allDatesZone ? undefined : wallWindow ?? (query ? searchWindow : { start, end });
        if (wallRange) {
            params.append('wall_start', `${localDateKey(wallRange.start)}T00:00:00`);
            params.append('wall_end', `${localDateKey(wallRange.end)}T00:00:00`);
        }
        const response = await fetchWithTimeout(`/calendar/events?${params.toString()}`);
        if (!response.ok) {
            throw await davReadError(response, 'events_unavailable');
        }
        return response.json();
    }

    /**
     * Makes a collection. `components` restricts what it takes: a task list
     * is made for VTODO alone, so it stays off the Calendar tab. Without it,
     * the server decides, which usually means events and tasks both.
     */
    async createCalendar(name: string, components?: Array<'VEVENT' | 'VTODO'>): Promise<{ ok: string, path: string }> {
        const response = await fetchWithTimeout('/calendar/calendars', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(components ? { name, components } : { name })
        });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Failed to create calendar');
        }
        return response.json();
    }

    async renameCalendar(path: string, name: string): Promise<{ ok: string }> {
        return this.updateCalendar(path, { name });
    }

    async updateCalendar(path: string, changes: Partial<Pick<CalendarData, 'name' | 'description' | 'color'>>): Promise<{ ok: string }> {
        const encodedPath = encodePathParam(path);
        const response = await fetchWithTimeout(`/calendar/calendars/${encodedPath}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(changes)
        });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Failed to update calendar');
        }
        return response.json();
    }

    async reorderCalendars(paths: string[]): Promise<{ persisted: boolean }> {
        const response = await fetchWithTimeout('/calendar/calendars/order', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths })
        });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Failed to reorder calendars');
        }
        return response.json();
    }

    async setCalendarFreeBusy(path: string, includeInFreeBusy: boolean): Promise<{ includeInFreeBusy: boolean }> {
        const response = await fetchWithTimeout(`/calendar/calendars/${encodePathParam(path)}/free-busy`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ includeInFreeBusy })
        });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Failed to save calendar free/busy');
        }
        return response.json();
    }

    async deleteCalendar(path: string): Promise<{ ok: string }> {
        const encodedPath = encodePathParam(path);
        const response = await fetchWithTimeout(`/calendar/calendars/${encodedPath}`, {
            method: 'DELETE'
        });
        if (!response.ok) {
            throw new Error('Failed to delete calendar');
        }
        return response.json();
    }

    async createEvent(event: EventInput): Promise<SavedEvent> {
        const response = await fetchWithTimeout('/calendar/events', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(event)
        });
        if (!response.ok) {
            if (event.timeZone && response.status === 400) {
                const rejected = await response.json().catch(() => null);
                if (rejected?.error === 'calendar_invalid_repeat_wall_time') {
                    throw new EventWallTimeError(response.status, rejected.error);
                }
            }
            throw new HttpStatusError(response.status, 'Failed to create event');
        }
        return response.json();
    }

    async fetchEvent(path: string, recurrenceId?: string): Promise<EventData> {
        const params = recurrenceId ? `?${new URLSearchParams({ recurrenceId })}` : '';
        const response = await fetchWithTimeout(`/calendar/events/${encodePathParam(path)}${params}`, { cache: 'no-store' });
        if (!response.ok) throw new HttpStatusError(response.status, 'Failed to read the event');
        return response.json();
    }

    async updateEvent(path: string, event: EventInput | EventResolution): Promise<SavedEvent> {
        const encodedPath = encodePathParam(path);
        const response = await fetchWithTimeout(`/calendar/events/${encodedPath}/edit`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(event)
        });
        if (!response.ok) {
            const body = response.status === 409 ? await response.json().catch(() => null) : null;
            const reason = event.replaceRepeat && body?.error === 'calendar_repeat_unconfirmed'
                || body?.error === SERIES_NOTIFY_UNAVAILABLE || body?.error === SPLIT_COPY_CHANGED ? body.error : 'Failed to update event';
            throw new HttpStatusError(response.status, reason);
        }
        return response.json();
    }

    convertSeriesZone(path: string, input: SeriesZoneInput, apply: false): Promise<SeriesZonePreview>;
    convertSeriesZone(path: string, input: SeriesZoneInput, apply: true): Promise<SavedEvent>;
    async convertSeriesZone(path: string, input: SeriesZoneInput, apply: boolean): Promise<SavedEvent | SeriesZonePreview> {
        const response = await fetchWithTimeout(`/calendar/events/${encodePathParam(path)}/convert-time-zone`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...input, apply }),
        });
        if (!response.ok) {
            const rejected = await response.json().catch(() => null);
            if (rejected?.error === 'calendar_invalid_repeat_wall_time') throw new EventWallTimeError(response.status, rejected.error);
            if (rejected?.error === 'calendar_repeat_zone_unsupported') throw new SeriesZoneUnsupported(response.status, rejected.error);
            throw new HttpStatusError(response.status, 'Failed to convert the series time zone');
        }
        return response.json();
    }

    async moveEvent(path: string, calendarPath: string, etag: string, recurrenceId?: string): Promise<void> {
        const response = await fetchWithTimeout(`/calendar/events/${encodePathParam(path)}/move`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ calendarPath, etag, recurrenceId }),
        });
        if (!response.ok) {
            const body = response.status === 409 ? await response.json().catch(() => null) : null;
            throw new HttpStatusError(response.status, body?.error === 'calendar_move_unconfirmed' || body?.error === SPLIT_COPY_CHANGED
                ? body.error : 'Failed to move the event');
        }
    }

    /** Answers, from the calendar, an invitation it holds; the server mails the organizer unless the calendar server does. */
    async respondToEvent(event: Pick<EventData, 'path' | 'etag'> & { task?: Pick<TaskData, 'path'> }, status: string, lang?: string, recurrenceId?: string): Promise<SavedInvitation> {
        const kind = event.task ? 'tasks' : 'events';
        const response = await fetchWithTimeout(`/calendar/${kind}/${encodePathParam(event.path)}/respond`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status, etag: event.etag, lang, recurrenceId }),
        });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Failed to answer the invitation');
        }
        invitationService.invalidateInbox();
        return response.json();
    }

    async resendInvitation(path: string, etag: string, recipient: string): Promise<void> {
        const response = await fetchWithTimeout(`/calendar/events/${encodePathParam(path)}/resend`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipient, etag }),
        });
        if (!response.ok) throw new HttpStatusError(response.status, 'Failed to request an invitation resend');
    }

    async deleteEvent(path: string, options: { notify?: boolean; lang?: string; recurrenceId?: string; etag?: string; following?: boolean } = {}): Promise<{ ok: string; sent?: boolean; sendFailed?: boolean }> {
        const encodedPath = encodePathParam(path);
        const params = new URLSearchParams();
        if (options.following) params.set('following', '1');
        if (options.notify === false) params.set('notify', '0');
        if (options.lang) params.set('lang', options.lang);
        if (options.recurrenceId !== undefined) params.set('recurrenceId', options.recurrenceId);
        if (options.following) params.set('following', '1');
        if (options.etag) params.set('etag', options.etag);
        const query = params.toString() ? `?${params.toString()}` : '';
        const response = await fetchWithTimeout(`/calendar/events/${encodedPath}${query}`, {
            method: 'DELETE'
        });
        if (!response.ok) {
            throw new HttpStatusError(response.status, 'Failed to delete event');
        }
        return response.json();
    }
}

export function localDateKey(date: Date): string {
    const year = String(date.getFullYear()).padStart(4, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Opens what a chip stands for, an event or a task, in the panel beside the
 * calendar. Sent from the view, which the page listens on. The click goes no
 * further: the day or the hour under the chip would add an event.
 */
export function openChip(view: HTMLElement, chip: EventData, click: Event) {
    click.stopPropagation();
    const [type, detail] = chip.task ? ['open-task', { task: chip.task }] : ['open-event', { event: chip }];
    view.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}

/**
 * The tasks that have a due date, as chips for the calendar.
 *
 * A chip sits in the all-day row of its due date whether or not the task has
 * a due time: a deadline is a moment, not a span to draw across the hours. A
 * repeating task shows once, on the date it is due now; ticked off, it moves
 * to its next.
 */
export function taskChips(tasks: TaskData[], options: { zone?: CalendarZone; includeCompleted?: boolean } = {}): EventData[] {
    const { zone = browserCalendarZone, includeCompleted = false } = options;
    const chips: EventData[] = [];
    for (const task of tasks) {
        const due = dueOf(task);
        if (!due || task.status === 'cancelled' || (task.status === 'completed' && !includeCompleted)) continue;
        const day = task.allDay ? due : zone.date(due);
        const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
        chips.push({
            uid: task.uid,
            summary: task.title,
            // The views read an all-day start's date part as a date here.
            start: `${localDateKey(day)}T00:00:00Z`,
            end: `${localDateKey(next)}T00:00:00Z`,
            allDay: true,
            path: task.path,
            calendarPath: task.calendarPath,
            readOnly: task.readOnly,
            task,
        });
    }
    return chips;
}

/**
 * The day that begins `date`'s week (default: Monday / 1), at midnight.
 *
 * Shared because the page and the week view must agree on it: the week view
 * draws seven days from here, and the page fetches the events for that window.
 * The window begins at midnight (00:00:00) so earlier hours are not excluded.
 */
export function calendarRangeFilter(start: Date, end: Date, zone: CalendarZone) {
    const timedStart = zone.startOfDay(start);
    const timedEnd = zone.startOfDay(end);
    const dateStart = browserCalendarZone.startOfDay(start);
    const dateEnd = browserCalendarZone.startOfDay(end);
    return (event: EventData) => {
        const allDay = isAllDayEvent(event);
        const from = allDay ? dateStart : timedStart;
        const until = allDay ? dateEnd : timedEnd;
        const begins = allDay ? eventDisplayDate(event.start, true) : zone.parseEventTime(event.start, event.floating);
        const finishes = allDay ? eventDisplayDate(event.end, true) : zone.parseEventTime(event.end, event.floating);
        return begins < until && (finishes > from || (begins >= from && +begins === +finishes));
    };
}

export function weekStart(date: Date, firstDayOfWeek: number = 1): Date {
    const start = new Date(date);
    const diff = (start.getDay() - firstDayOfWeek + 7) % 7;
    start.setDate(start.getDate() - diff);
    start.setHours(0, 0, 0, 0);
    return start;
}

/** The ISO week that owns the Thursday in this displayed seven-day row.
 * Use UTC for date arithmetic so a local clock change cannot shorten a week. */
export function weekNumber(firstDay: Date): number {
    const thursday = new Date(0);
    thursday.setUTCFullYear(firstDay.getFullYear(), firstDay.getMonth(),
        firstDay.getDate() + (4 - firstDay.getDay() + 7) % 7);
    const firstOfYear = new Date(0);
    firstOfYear.setUTCFullYear(thursday.getUTCFullYear(), 0, 1);
    return Math.floor((thursday.getTime() - firstOfYear.getTime()) / (7 * 86_400_000)) + 1;
}

export const calendarService = new CalendarService();
