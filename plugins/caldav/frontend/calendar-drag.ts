import { css } from 'lit';
import type { CalendarZone } from '../../../frontend/src/utils/calendar-zone';
import { isAllDayEvent, localDateKey, type EventData } from './calendar-service';

type DropKind = 'day' | 'all-day' | 'timed';

export interface CalendarMove {
    date: Date;
    minutes?: number;
    /**
     * The day of the chip the event was picked up by. An event that spans
     * days has a chip on each, and one on a later day stands for the event
     * from the start of that day. None means the chip on its first day.
     */
    from?: Date;
}

export interface RescheduleEvent {
    event: EventData;
    move: CalendarMove;
}

export interface EventTimes {
    start: string;
    end: string;
}

const eventType = 'application/x-alps-calendar-event';
let dragged: { event: EventData; day: Date; minuteOffset: number } | undefined;
let destination: HTMLElement | undefined;

export const calendarDragStyles = css`
    button[draggable="true"] {
        cursor: grab;
        -webkit-user-select: none;
        user-select: none;
    }
    [data-event-drop] {
        outline: 2px solid var(--accent-color, #2563eb);
        outline-offset: -2px;
    }
    @media (forced-colors: active) {
        [data-event-drop] { outline-color: Highlight; }
    }
`;

export function canDragEvent(event: EventData): boolean {
    return !!event.path && !!event.etag && !event.etag.startsWith('W/') && !event.readOnly && !event.task &&
        event.role !== 'attendee' && (!event.organizer || event.role === 'organizer');
}

/**
 * Picks up the chip of `event` drawn on `day`. In a day's column,
 * `minuteOffset` is where the pointer is below the top of the chip.
 */
export function startEventDrag(input: DragEvent, event: EventData, day: Date, minuteOffset = 0) {
    if (!input.dataTransfer || !canDragEvent(event)) {
        input.preventDefault();
        return;
    }
    dragged = { event, day, minuteOffset };
    // The event and its opened version stay in this document.
    input.dataTransfer.setData(eventType, '1');
    input.dataTransfer.effectAllowed = 'move';
}

function setDestination(target?: HTMLElement) {
    if (destination === target) return;
    destination?.removeAttribute('data-event-drop');
    destination = target;
    destination?.setAttribute('data-event-drop', '');
}

export function stopEventDrag() {
    dragged = undefined;
    setDestination(undefined);
}

function acceptsDrop(input: DragEvent, kind: DropKind) {
    return dragged && input.dataTransfer?.types.includes(eventType) &&
        (kind === 'day' || (kind === 'all-day') === isAllDayEvent(dragged.event));
}

export function enterEventDrop(input: DragEvent, kind: DropKind) {
    if (!acceptsDrop(input, kind)) return;
    input.preventDefault();
    input.dataTransfer!.dropEffect = 'move';
    setDestination(input.currentTarget as HTMLElement);
}

export function leaveEventDrop(input: DragEvent) {
    if (input.currentTarget !== destination) return;
    if (input.relatedTarget instanceof Node && destination?.contains(input.relatedTarget)) return;
    setDestination(undefined);
}

export function dropEvent(input: DragEvent, date: Date, kind: DropKind, pointerMinutes?: number) {
    if (!dragged || !acceptsDrop(input, kind) || input.dataTransfer?.getData(eventType) !== '1') return;
    input.preventDefault();
    input.stopPropagation();
    const { event, day, minuteOffset } = dragged;
    const minutes = pointerMinutes === undefined ? undefined
        : Math.max(0, Math.min(23 * 60 + 45, Math.round((pointerMinutes - minuteOffset) / 15) * 15));
    const target = input.currentTarget as HTMLElement;
    stopEventDrag();
    target.dispatchEvent(new CustomEvent<RescheduleEvent>('reschedule-event', {
        detail: { event, move: { date, minutes, from: day } }, bubbles: true, composed: true,
    }));
}

function civilMidnight(date: Date) {
    return Date.parse(`${localDateKey(date)}T00:00:00Z`);
}

function wallClockMs(value: string) {
    const wall = value.slice(0, 19);
    return Date.parse(`${wall}Z`);
}

/**
 * Where the chip that was picked up begins, as a day (in civilMidnight's
 * terms) and a clock time on it, in milliseconds. On the day the event
 * starts, that is the event's start; on a later day the chip continues the
 * event from the top of that day.
 */
function pickedUpAt(startDay: number, startClock: number, from?: Date) {
    const day = from ? civilMidnight(from) : startDay;
    return day > startDay ? { day, clock: 0 } : { day: startDay, clock: startClock };
}

/**
 * A series edit moves its anchor by the change proposed for the occurrence.
 * Use calendar days and clock positions for the displacement, and elapsed
 * time for the event's duration. The displacement is from the chip that was
 * picked up to where it was put down, so that an event spanning days moves
 * by as much whichever of its chips is dragged.
 */
export function movedEventTimes(edited: EventData, selected: EventData, move: CalendarMove, zone: CalendarZone): EventTimes | undefined {
    const targetDay = civilMidnight(move.date);
    if (edited.floating && !isAllDayEvent(edited)) {
        const source = wallClockMs(selected.start);
        const start = wallClockMs(edited.start);
        const end = wallClockMs(edited.end);
        if (![source, start, end].every(Number.isFinite) || end < start) return undefined;
        const sourceDay = Date.parse(`${selected.start.slice(0, 10)}T00:00:00Z`);
        const grabbed = pickedUpAt(sourceDay, source - sourceDay, move.from);
        const days = targetDay - grabbed.day;
        const clock = move.minutes === undefined ? 0 : move.minutes * 60_000 - grabbed.clock;
        if (days === 0 && clock === 0) return undefined;
        const next = start + days + clock;
        if (next === start) return undefined;
        return {
            start: new Date(next).toISOString().slice(0, 19),
            end: new Date(next + (end - start)).toISOString().slice(0, 19),
        };
    }

    const source = new Date(selected.start);
    const start = new Date(edited.start);
    const end = new Date(edited.end);
    if (![source, start, end].every(date => Number.isFinite(+date)) || end < start) return undefined;

    let next: Date;
    if (isAllDayEvent(edited)) {
        next = new Date(+start + targetDay - pickedUpAt(+source, 0, move.from).day);
    } else {
        const grabbed = pickedUpAt(civilMidnight(zone.date(source)), zone.clockMilliseconds(source), move.from);
        const days = targetDay - grabbed.day;
        const clock = move.minutes === undefined ? 0 : move.minutes * 60_000 - grabbed.clock;
        if (days === 0 && clock === 0) return undefined;
        const moved = new Date(civilMidnight(zone.date(start)) + days + zone.clockMilliseconds(start) + clock);
        const date = new Date(`${moved.toISOString().slice(0, 10)}T00:00:00`);
        next = zone.atTime(date, moved.getUTCHours(), moved.getUTCMinutes(), moved.getUTCSeconds(), moved.getUTCMilliseconds());
    }
    if (+next === +start) return undefined;
    return { start: next.toISOString(), end: new Date(+next + (+end - +start)).toISOString() };
}
