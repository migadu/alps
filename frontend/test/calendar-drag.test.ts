import { afterEach, expect, it } from 'vitest';
import { browserCalendarZone, loadCalendarZone, type CalendarZone } from '../src/utils/calendar-zone';
import { movedEventTimes, type RescheduleEvent } from '../../plugins/caldav/frontend/calendar-drag';
import type { EventData } from '../../plugins/caldav/frontend/calendar-service';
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
}

/** A drag event at `clientY`, which jsdom cannot construct either. */
function dragEvent(type: string, dataTransfer: FakeDataTransfer, clientY = 0) {
    const e = new Event(type, { bubbles: true, cancelable: true, composed: true });
    Object.defineProperties(e, { dataTransfer: { value: dataTransfer }, clientY: { value: clientY } });
    return e as DragEvent;
}

/**
 * Drags `chip` onto `target` as a pointer would, and gives the times the
 * editor is then offered. jsdom lays nothing out, so every box is at the top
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
