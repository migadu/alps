import type { EventData } from './calendar-service';

export interface EventLink {
    path: string;
    uid: string;
    occurrence?: string;
    edit: boolean;
}

/** What the panel beside the calendar holds, as the address names it: an event, or a task by its path. */
export type CalendarItem = { event: EventLink } | { task: string };

export function eventLinkFrom(params: URLSearchParams): EventLink | undefined {
    const path = params.get('eventPath');
    const uid = params.get('eventUID');
    if (!path || !uid) return undefined;
    return { path, uid, occurrence: params.get('occurrence') || undefined, edit: params.get('edit') === '1' };
}

export function eventLinkHash(base: string, link: EventLink): string {
    const [path, query] = base.split('?');
    const params = new URLSearchParams(query);
    params.set('eventPath', link.path);
    params.set('eventUID', link.uid);
    if (link.occurrence) params.set('occurrence', link.occurrence);
    else params.delete('occurrence');
    if (link.edit) params.set('edit', '1');
    else params.delete('edit');
    return `${path}?${params}`;
}

/** The address of a view, `base`, with the item open beside it. */
export function calendarItemHash(base: string, item?: CalendarItem): string {
    if (!item) return base;
    if ('event' in item) return eventLinkHash(base, item.event);
    const [path, query] = base.split('?');
    const params = new URLSearchParams(query);
    params.set('task', item.task);
    return `${path}?${params}`;
}

export function linkToEvent(event: EventData, edit = false): EventLink {
    return { path: event.path, uid: event.uid, occurrence: event.recurrenceId || undefined, edit };
}

/** Whether `event` is the one, or the occurrence, `link` names. */
export function linksTo(link: EventLink, event: EventData): boolean {
    return !event.task && event.path === link.path && event.uid === link.uid
        && (event.recurrenceId || undefined) === link.occurrence;
}
