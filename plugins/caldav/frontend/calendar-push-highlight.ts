import { css } from 'lit';
import type { EventData } from './calendar-service';

export const pushHighlightStyles = css`
    [data-push-updated] {
        box-shadow: inset 0 0 0 2px currentColor;
    }
    @media (forced-colors: active) {
        [data-push-updated]:not(:focus-visible) {
            outline: 2px solid Highlight;
            outline-offset: -2px;
        }
    }
`;

export function pushEventKey(event: EventData): string {
    return `${event.path}\0${event.recurrenceId ?? ''}`;
}

// Compare fields people see in the calendar and event preview. A series
// version is shared by every occurrence, including unchanged siblings.
function eventPresentation(event: EventData): string {
    return JSON.stringify([
        event.summary, event.start, event.end, event.allDay, event.eventState, event.status,
        event.location, event.description, event.conferenceLink, event.eventUrl, event.classification,
        event.organizer, event.attendees, event.reminders, event.otherReminders,
    ]);
}

export function changedPushEvents(before: EventData[], after: EventData[], paths: ReadonlySet<string>): Set<string> {
    const previous = new Map(before.filter(event => !event.task && paths.has(event.calendarPath))
        .map(event => [pushEventKey(event), eventPresentation(event)]));
    const changed = new Set<string>();
    for (const event of after) {
        if (event.task || !paths.has(event.calendarPath)) continue;
        const key = pushEventKey(event);
        if (previous.get(key) !== eventPresentation(event)) changed.add(key);
    }
    return changed;
}
