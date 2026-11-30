import type { EventData } from './calendar-service';

export interface EventLink {
    path: string;
    uid: string;
    occurrence?: string;
    edit: boolean;
}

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

export function linkToEvent(event: EventData, edit = false): EventLink {
    return { path: event.path, uid: event.uid, occurrence: event.recurrenceId, edit };
}
