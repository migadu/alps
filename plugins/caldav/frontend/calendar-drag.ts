import { css } from 'lit';
import type { CalendarZone } from '../../../frontend/src/utils/calendar-zone';
import { isAllDayEvent, localDateKey, type EventData } from './calendar-service';
import { dueOf, type TaskData } from './tasks-service';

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
let dragged: { event: EventData; day: Date; minuteOffset: number; source?: HTMLElement } | undefined;
let destination: HTMLElement | undefined;

/** How far the chip in hand leans, in degrees, toward the end of the line. */
const DRAG_TILT = 3;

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
    /* The chip in hand leaves a faded copy where it was. */
    [draggable="true"][data-event-dragged] {
        opacity: 0.4;
    }
    .event-drag-image {
        position: fixed;
        inset-block-start: -10000px;
        inset-inline-start: 0;
        padding: 12px;
        pointer-events: none;
    }
    @media (forced-colors: active) {
        [data-event-drop] { outline-color: Highlight; }
    }
`;

/** Whether a chip can be moved: an event's, or that of the task it stands for. */
export function canDragEvent(event: EventData): boolean {
    const { path, etag, readOnly, role, organizer } = event.task ?? event;
    return !!path && !!etag && !etag.startsWith('W/') && !readOnly &&
        role !== 'attendee' && (!organizer || role === 'organizer');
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
    const source = input.currentTarget instanceof HTMLElement ? input.currentTarget : undefined;
    dragged = { event, day, minuteOffset, source };
    // The event and its opened version stay in this document.
    input.dataTransfer.setData(eventType, '1');
    input.dataTransfer.effectAllowed = 'move';
    if (source) {
        tiltDragImage(input, source);
        source.setAttribute('data-event-dragged', '');
    }
}

/**
 * The chip in hand leans a little, as a card lifted off the page does. The
 * browser draws the drag image from an element once dragstart returns, and
 * draws a transform only within that element, so a tilted copy goes in a
 * holder beside the chip, where the same styles reach it, and away again
 * straight after.
 */
function tiltDragImage(input: DragEvent, source: HTMLElement) {
    const root = source.getRootNode();
    if (typeof input.dataTransfer?.setDragImage !== 'function' || !(root instanceof ShadowRoot || root instanceof Document)) return;
    const box = source.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const holder = document.createElement('div');
    holder.className = 'event-drag-image';
    holder.setAttribute('aria-hidden', 'true');
    const copy = source.cloneNode(true) as HTMLElement;
    copy.removeAttribute('id');
    copy.style.inlineSize = `${box.width}px`;
    copy.style.blockSize = `${box.height}px`;
    const rtl = getComputedStyle(source).direction === 'rtl';
    copy.style.transform = `rotate(${rtl ? -DRAG_TILT : DRAG_TILT}deg)`;
    copy.style.margin = '0';
    copy.style.boxShadow = '0 6px 16px rgba(0, 0, 0, 0.25)';
    holder.append(copy);
    (root instanceof Document ? root.body : root).append(holder);
    const padding = 12;
    input.dataTransfer.setDragImage(holder, input.clientX - box.left + padding, input.clientY - box.top + padding);
    setTimeout(() => holder.remove());
}

function setDestination(target?: HTMLElement) {
    if (destination === target) return;
    destination?.removeAttribute('data-event-drop');
    destination = target;
    destination?.setAttribute('data-event-drop', '');
}

export function stopEventDrag() {
    dragged?.source?.removeAttribute('data-event-dragged');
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

/**
 * When a task is due once its chip is dropped on `move.date`, as the server
 * takes it, or undefined when it was put down on the day it is due already.
 * Timed chips follow the calendar's display zone. Keep the wall time there
 * when moving the deadline, including across a change of UTC offset.
 */
export function movedTaskDue(task: TaskData, move: CalendarMove, zone: CalendarZone): string | undefined {
    const due = dueOf(task);
    if (!due) return undefined;
    const day = task.allDay ? due : zone.date(due);
    if (localDateKey(day) === localDateKey(move.date)) return undefined;
    if (task.allDay) return `${localDateKey(move.date)}T00:00:00Z`;
    const minutes = zone.minutes(due);
    return zone.atTime(move.date, Math.floor(minutes / 60), minutes % 60, due.getSeconds(), due.getMilliseconds()).toISOString();
}
