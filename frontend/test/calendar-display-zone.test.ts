import { afterEach, expect, it, vi } from 'vitest';
import { loadCalendarZone } from '../src/utils/calendar-zone';
import { calendarRangeFilter, calendarService, type EventData } from '../../plugins/caldav/frontend/calendar-service';

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('keeps floating events at their wall clock in a named display zone', async () => {
    const event: EventData = {
        uid: 'float-1',
        summary: 'Early opening',
        start: '2026-06-08T00:30:00',
        end: '2026-06-08T01:00:00',
        floating: true,
        path: '/cal/personal/float-1.ics',
        calendarPath: '/cal/personal/',
    };
    const day = new Date(2026, 5, 8);
    const next = new Date(2026, 5, 9);
    for (const zoneName of ['Pacific/Auckland', 'Pacific/Honolulu', 'Europe/Berlin']) {
        const zone = await loadCalendarZone(zoneName);
        const instant = zone.parseEventTime(event.start, event.floating);
        expect(zone.date(instant).getDate()).toBe(8);
        expect(zone.minutes(instant)).toBe(30);
        expect(calendarRangeFilter(day, next, zone)(event)).toBe(true);
    }
});

it('sends civil display dates as wall_start and wall_end when display zone shifts midnight', async () => {
    const zone = await loadCalendarZone('Pacific/Kiritimati');
    const day = new Date(2026, 5, 8);
    const next = new Date(2026, 5, 9);
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ events: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await calendarService.fetchEvents(zone.startOfDay(day), zone.startOfDay(next), '', { wallWindow: { start: day, end: next } });
    const url = new URL(fetchMock.mock.calls[0][0], 'http://localhost');
    expect(url.searchParams.get('wall_start')).toBe('2026-06-08T00:00:00');
    expect(url.searchParams.get('wall_end')).toBe('2026-06-09T00:00:00');
});
