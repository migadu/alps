import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-modal';
import { cleanup, mount, shadow, waitFor } from './helpers/dom';

type Modal = HTMLElement & Record<string, any>;

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it('reports each guest’s availability and clears results after the event time changes', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
        status: 'ok',
        guests: [
            { email: 'grace@example.org', status: 'busy', busy: [{ start: '2026-09-21T09:00:00Z', end: '2026-09-21T09:20:00Z' }] },
            { email: 'private@example.org', status: 'restricted' },
        ],
    }));
    vi.stubGlobal('fetch', fetch);
    const modal = await mount<Modal>('calendar-event-modal', {
        i18nStore: { t: (key: string) => key },
        calendars: [{ name: 'Work', path: '/work/', description: '' }],
        initialDate: new Date(2026, 8, 21, 9),
        open: true,
    });
    modal.summary = 'Meeting';
    modal.attendees = ['grace@example.org', 'private@example.org'];
    await modal.updateComplete;
    shadow(modal, '.check-availability').click();
    await waitFor(() => !!modal.shadowRoot?.querySelector('.availability-guests'), 'reported guest availability');
    expect(fetch).toHaveBeenCalledWith('/calendar/availability', expect.objectContaining({ method: 'POST' }));
    const result = shadow(modal, '.availability-guests');
    expect(result.textContent).toContain('grace@example.org');
    expect(result.textContent).toContain('calendar.availability.busy');
    expect(result.textContent).toContain('calendar.availability.restricted');
    modal.endTime = '11:00';
    await waitFor(() => !modal.shadowRoot?.querySelector('.availability-guests'), 'old results cleared');
    expect(shadow<Modal>(modal, 'alps-button[variant="primary"]').disabled).toBe(false);
});

it('sends the chosen event time zone for new timed events and clears results when the zone changes', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
        status: 'ok',
        guests: [{ email: 'grace@example.org', status: 'free' }],
    }));
    vi.stubGlobal('fetch', fetch);
    const modal = await mount<Modal>('calendar-event-modal', {
        i18nStore: { t: (key: string) => key },
        calendars: [{ name: 'Work', path: '/work/', description: '' }],
        initialDate: new Date(2026, 8, 21, 9),
        open: true,
    });
    modal.attendees = ['grace@example.org'];
    await modal.updateComplete;
    const zone = shadow<Modal>(modal, '#event-time-zone');
    zone.value = 'Europe/Berlin';
    zone.dispatchEvent(new Event('change', { bubbles: true }));
    await modal.updateComplete;
    shadow(modal, '.check-availability').click();
    await waitFor(() => !!modal.shadowRoot?.querySelector('.availability-guests'), 'reported guest availability');
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body).toEqual({
        start: '2026-09-21T09:00',
        end: '2026-09-21T10:00',
        timeZone: 'Europe/Berlin',
        attendees: [{ email: 'grace@example.org' }],
    });
    zone.value = 'UTC';
    zone.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => !modal.shadowRoot?.querySelector('.availability-guests'), 'stale results cleared on zone change');
});
