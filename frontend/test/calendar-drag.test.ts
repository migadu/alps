import { expect, it } from 'vitest';
import { loadCalendarZone } from '../src/utils/calendar-zone';
import { movedEventTimes } from '../../plugins/caldav/frontend/calendar-drag';
import type { EventData } from '../../plugins/caldav/frontend/calendar-service';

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
