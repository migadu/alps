import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserCalendarZone, loadCalendarZone, type CalendarZone } from '../src/utils/calendar-zone';
import { movedEventTimes, stopEventDrag, type RescheduleEvent } from '../../plugins/caldav/frontend/calendar-drag';
import { taskChips, type EventData } from '../../plugins/caldav/frontend/calendar-service';
import type { TaskData } from '../../plugins/caldav/frontend/tasks-service';
import { I18nStore } from '../src/store/i18n-store';
import { cleanup, mount, record, shadowAll } from './helpers/dom';
import '../../plugins/caldav/frontend/calendar-month-view';
import '../../plugins/caldav/frontend/calendar-time-grid';

const originalZone = process.env.TZ;

afterEach(() => {
    process.env.TZ = originalZone;
    cleanup();
});

/** What jsdom lacks: a DataTransfer that keeps what is set on it. */
class FakeDataTransfer {
    data: Record<string, string> = {};
    types: string[] = [];
    effectAllowed = 'none';
    dropEffect = 'none';
    setData(type: string, value: string) {
        this.data[type] = value;
        if (!this.types.includes(type)) this.types.push(type);
    }
    getData(type: string) {
        return this.data[type] ?? '';
    }
    dragImage?: { image: Element; x: number; y: number };
    setDragImage(image: Element, x: number, y: number) {
        this.dragImage = { image, x, y };
    }
}

/** A drag event at `clientY`, which jsdom cannot construct either. */
function dragEvent(type: string, dataTransfer: FakeDataTransfer, clientY = 0) {
    const e = new Event(type, { bubbles: true, cancelable: true, composed: true });
    Object.defineProperties(e, { dataTransfer: { value: dataTransfer }, clientY: { value: clientY } });
    return e as DragEvent;
}

/**
 * Drags `chip` onto `target` as a pointer would, and gives the times the
 * drop then saves. jsdom lays nothing out, so every box is at the top
 * of the page and `clientY` is the pointer's place in the box it is over.
 */
function dragAndDrop(view: HTMLElement, chip: Element, target: Element, zone: CalendarZone, grabY = 0, dropY = 0) {
    const proposed = record<CustomEvent<RescheduleEvent>>(view, 'reschedule-event');
    const data = new FakeDataTransfer();
    chip.dispatchEvent(dragEvent('dragstart', data, grabY));
    target.dispatchEvent(dragEvent('dragover', data, dropY));
    target.dispatchEvent(dragEvent('drop', data, dropY));
    expect(proposed).toHaveLength(1);
    const { event, move } = proposed[0].detail;
    return movedEventTimes(event, event, move, zone);
}

it('keeps floating wall-clock format without Z when dragging a floating event', async () => {
    const floating: EventData = {
        uid: 'float-drag',
        summary: 'Early opening',
        start: '2026-06-08T00:30:00',
        end: '2026-06-08T01:00:00',
        floating: true,
        path: '/cal/personal/float-drag.ics',
        calendarPath: '/cal/personal/',
        etag: 'v1',
    };
    const zone = await loadCalendarZone('Europe/Berlin');

    const timedMove = movedEventTimes(floating, floating, { date: new Date(2026, 5, 9), minutes: 3 * 60 + 15 }, zone);
    expect(timedMove).toEqual({
        start: '2026-06-09T03:15:00',
        end: '2026-06-09T03:45:00',
    });

    const dayMove = movedEventTimes(floating, floating, { date: new Date(2026, 5, 10) }, zone);
    expect(dayMove).toEqual({
        start: '2026-06-10T00:30:00',
        end: '2026-06-10T01:00:00',
    });
});

it('keeps display-zone wall clock across DST when moving between Month days', async () => {
    const event: EventData = {
        uid: 'zoned-drag',
        summary: 'Morning standup',
        start: '2026-10-18T07:00:00Z',
        end: '2026-10-18T08:00:00Z',
        path: '/cal/personal/zoned-drag.ics',
        calendarPath: '/cal/personal/',
        etag: 'v1',
    };
    const zone = await loadCalendarZone('Europe/Berlin');
    const moved = movedEventTimes(event, event, { date: new Date(2026, 9, 25) }, zone);
    expect(moved).toEqual({
        start: '2026-10-25T08:00:00.000Z',
        end: '2026-10-25T09:00:00.000Z',
    });
});

it('moves a multi-day all-day event by the distance from the day of the chip it was picked up by', async () => {
    const trip: EventData = {
        uid: 'trip', summary: 'Trip', start: '2026-06-08T00:00:00Z', end: '2026-06-11T00:00:00Z', allDay: true,
        path: '/cal/personal/trip.ics', calendarPath: '/cal/personal/', etag: 'v1',
    };
    const month = await mount('calendar-month-view', { date: new Date(2026, 5, 1), events: [trip], i18nStore: new I18nStore() });
    const day = (date: number) => shadowAll(month, '.month-cell:not(.other-month)')
        .find(cell => cell.querySelector('.date-number')?.textContent?.trim() === String(date))!;

    // The trip is drawn on 8, 9 and 10 June. Its last chip goes one day on.
    const chip = day(10).querySelector('.event-chip')!;
    expect(dragAndDrop(month, chip, day(11), browserCalendarZone)).toEqual({
        start: '2026-06-09T00:00:00.000Z',
        end: '2026-06-12T00:00:00.000Z',
    });
});

it('moves an overnight event by the distance from the segment it was picked up by', async () => {
    process.env.TZ = 'Europe/Berlin';
    const zone = await loadCalendarZone('Europe/Berlin');
    // 22:00 on 8 June to 06:00 on 9 June in Berlin.
    const night: EventData = {
        uid: 'night', summary: 'Night shift', start: '2026-06-08T20:00:00Z', end: '2026-06-09T04:00:00Z',
        path: '/cal/personal/night.ics', calendarPath: '/cal/personal/', etag: 'v1',
    };
    const grid = await mount('calendar-time-grid', {
        days: [new Date(2026, 5, 8), new Date(2026, 5, 9)], events: [night], i18nStore: new I18nStore(), displayZone: zone,
    });
    const [, secondDay] = shadowAll(grid, '.time-column');
    const segment = secondDay.querySelector('.time-event')!;

    // The 9 June segment begins at the top of its column. Picked up by its
    // top and put down an hour (48 pixels) lower, the event starts an hour
    // later.
    expect(dragAndDrop(grid, segment, secondDay, zone, 0, 48)).toEqual({
        start: '2026-06-08T21:00:00.000Z',
        end: '2026-06-09T05:00:00.000Z',
    });
    // Put down where it was, it does not move.
    expect(dragAndDrop(grid, segment, secondDay, zone, 0, 0)).toBeUndefined();
});

it('lifts the chip in hand as a tilted copy, and fades the one left behind until the drag ends', async () => {
    vi.useFakeTimers();
    try {
        const lunch: EventData = {
            uid: 'lunch', summary: 'Lunch', start: '2026-06-08T11:00:00Z', end: '2026-06-08T12:00:00Z',
            path: '/cal/personal/lunch.ics', calendarPath: '/cal/personal/', etag: 'v1',
        };
        const month = await mount('calendar-month-view', {
            date: new Date(2026, 5, 1), events: [lunch], i18nStore: new I18nStore(),
        });
        const chip = shadowAll(month, '.event-chip').find(node => node.textContent?.includes('Lunch'))!;
        // jsdom lays nothing out: the chip is given its box.
        chip.getBoundingClientRect = () => ({ left: 100, top: 40, width: 120, height: 18 }) as DOMRect;
        const data = new FakeDataTransfer();
        const start = dragEvent('dragstart', data, 50);
        Object.defineProperty(start, 'clientX', { value: 130 });
        chip.dispatchEvent(start);

        // The image is a copy of the chip, leaning, offset by its holder's padding.
        const holder = data.dragImage!.image as HTMLElement;
        expect(holder.className).toBe('event-drag-image');
        expect(holder.parentNode).toBe(month.shadowRoot);
        const copy = holder.firstElementChild as HTMLElement;
        expect(copy.textContent).toBe(chip.textContent);
        expect([copy.style.transform, copy.style.inlineSize]).toEqual(['rotate(3deg)', '120px']);
        expect([data.dragImage!.x, data.dragImage!.y]).toEqual([42, 22]);
        expect(chip.hasAttribute('data-event-dragged')).toBe(true);
        expect(copy.hasAttribute('data-event-dragged')).toBe(false);

        // Drawn, the copy goes; the chip stays faded while it is in hand.
        vi.runAllTimers();
        expect(holder.isConnected).toBe(false);
        expect(chip.hasAttribute('data-event-dragged')).toBe(true);
        stopEventDrag();
        expect(chip.hasAttribute('data-event-dragged')).toBe(false);
    } finally {
        vi.useRealTimers();
    }
});

describe('a task on the calendar', () => {
    const rent: TaskData = {
        uid: 'rent', title: 'Pay rent', due: '2026-06-08T00:00:00Z', allDay: true, status: 'needs-action',
        path: '/cal/personal/rent.ics', calendarPath: '/cal/personal/', etag: 'v1',
    };
    const chipsOf = async (tasks: TaskData[]) => {
        const i18nStore = new I18nStore();
        const month = await mount('calendar-month-view', { date: new Date(2026, 5, 1), events: taskChips(tasks), i18nStore });
        const grid = await mount('calendar-time-grid', {
            days: [new Date(2026, 5, 8), new Date(2026, 5, 9)], events: taskChips(tasks), i18nStore, displayZone: browserCalendarZone,
        });
        return { month, grid };
    };
    const draggable = (view: HTMLElement) => shadowAll(view, '.event-chip.task').map(chip => chip.getAttribute('draggable'));

    it('is dragged to another day in Month, and in the all-day row of Day and Week', async () => {
        const { month, grid } = await chipsOf([rent]);
        for (const [view, target] of [
            [month, shadowAll(month, '.month-cell:not(.other-month)')[8]],
            [grid, shadowAll(grid, '.all-day-cell')[1]],
        ] as const) {
            expect(draggable(view)).toEqual(['true']);
            const proposed = record<CustomEvent<RescheduleEvent>>(view, 'reschedule-event');
            const data = new FakeDataTransfer();
            shadowAll(view, '.event-chip.task')[0].dispatchEvent(dragEvent('dragstart', data));
            target.dispatchEvent(dragEvent('dragover', data));
            target.dispatchEvent(dragEvent('drop', data));
            expect(proposed.map(({ detail }) => [detail.event.task?.uid, detail.move.date])).toEqual([['rent', new Date(2026, 5, 9)]]);
        }
    });

    it('is not dropped among the hours: its chip has none', async () => {
        const { grid } = await chipsOf([rent]);
        const proposed = record(grid, 'reschedule-event');
        const data = new FakeDataTransfer();
        shadowAll(grid, '.event-chip.task')[0].dispatchEvent(dragEvent('dragstart', data));
        const column = shadowAll(grid, '.time-column')[1];
        column.dispatchEvent(dragEvent('dragover', data, 48));
        column.dispatchEvent(dragEvent('drop', data, 48));
        stopEventDrag();
        expect(proposed).toEqual([]);
    });

    it('stays put when the user cannot change it, or someone else assigned it', async () => {
        const boss = { email: 'boss@example.test' };
        const { month, grid } = await chipsOf([
            { ...rent, readOnly: true },
            { ...rent, role: 'attendee', organizer: boss },
            { ...rent, etag: undefined },
        ]);
        expect(draggable(month)).toEqual(['false', 'false', 'false']);
        expect(draggable(grid)).toEqual(['false', 'false', 'false']);
    });
});
