/**
 * The guests' availability in the event editor: read by itself a moment after
 * the guests or the times change, and said on each guest's pill.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-editor';
import { cleanup, mount, shadow, shadowAll, waitFor } from './helpers/dom';

type Modal = HTMLElement & Record<string, any>;

const editorClass = () => customElements.get('calendar-event-editor') as unknown as { availabilityDelay: number };
let delay = 0;

beforeEach(() => {
    delay = editorClass().availabilityDelay;
    editorClass().availabilityDelay = 0;
});

afterEach(() => {
    editorClass().availabilityDelay = delay;
    cleanup();
    vi.unstubAllGlobals();
});

async function editor() {
    return mount<Modal>('calendar-event-editor', {
        i18nStore: { t: (key: string) => key },
        calendars: [{ name: 'Work', path: '/work/', description: '' }],
        initialDate: new Date(2026, 8, 21, 9),
    });
}

/** What each guest's pill says beside the address. */
async function pillNotes(modal: Modal) {
    const field = shadow<Modal>(modal, 'alps-address-input.guests');
    await field.updateComplete;
    return shadowAll(field, '.pill').map(pill => pill.querySelector('.pill-note')?.textContent ?? '');
}

it('draws the guests in a field box, as the other fields are, with no button to check them', async () => {
    const modal = await editor();
    expect(shadow(modal, 'alps-address-input.guests').hasAttribute('outlined')).toBe(true);
    expect(modal.shadowRoot!.querySelector('.check-availability')).toBeNull();
});

it('says on each pill whether its guest is free or busy, and drops it once the time changes', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
        status: 'ok',
        guests: [
            { email: 'grace@example.org', status: 'busy', busy: [{ start: '2026-09-21T09:00:00Z', end: '2026-09-21T09:20:00Z' }] },
            { email: 'ada@example.org', status: 'free' },
            { email: 'private@example.org', status: 'restricted' },
        ],
    }));
    vi.stubGlobal('fetch', fetch);
    const modal = await editor();
    modal.summary = 'Meeting';
    modal.attendees = ['grace@example.org', 'ada@example.org', 'private@example.org'];
    await modal.updateComplete;

    await waitFor(() => fetch.mock.calls.length === 1, 'availability read by itself');
    expect(fetch).toHaveBeenCalledWith('/calendar/availability', expect.objectContaining({ method: 'POST' }));
    await waitFor(() => !!modal.availability, 'the answer');
    expect(await pillNotes(modal)).toEqual(['calendar.availability.busy', 'calendar.availability.free', '']);

    modal.endTime = '11:00';
    await modal.updateComplete;
    // The old answer goes at once; a new one is read for the new time.
    expect(modal.availability).toBeUndefined();
    await modal.updateComplete;
    expect(await pillNotes(modal)).toEqual(['', '', '']);
    await waitFor(() => fetch.mock.calls.length === 2, 'read again for the new time');
    expect(shadow<Modal>(modal, 'alps-button[variant="primary"]').disabled).toBe(false);
});

it('shows nothing on the pills where the server gives no availability', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ status: 'unsupported' }));
    vi.stubGlobal('fetch', fetch);
    const modal = await editor();
    modal.attendees = ['grace@example.org'];
    await modal.updateComplete;
    await waitFor(() => !!modal.availability, 'the answer');
    expect(await pillNotes(modal)).toEqual(['']);
});

it('asks nothing without guests, and once for guests and times that have not changed', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ status: 'ok', guests: [{ email: 'grace@example.org', status: 'free' }] }));
    vi.stubGlobal('fetch', fetch);
    const modal = await editor();
    modal.summary = 'No guests yet';
    await modal.updateComplete;
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(fetch).not.toHaveBeenCalled();

    modal.attendees = ['grace@example.org'];
    await modal.updateComplete;
    await waitFor(() => !!modal.availability, 'the answer');
    modal.summary = 'Renamed';
    await modal.updateComplete;
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(fetch).toHaveBeenCalledTimes(1);
});

it('sends the chosen event time zone for new timed events, and reads again when the zone changes', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
        status: 'ok',
        guests: [{ email: 'grace@example.org', status: 'free' }],
    }));
    vi.stubGlobal('fetch', fetch);
    const modal = await editor();
    const zone = shadow<Modal>(modal, '#event-time-zone');
    zone.value = 'Europe/Berlin';
    zone.dispatchEvent(new Event('change', { bubbles: true }));
    await modal.updateComplete;
    modal.attendees = ['grace@example.org'];
    await modal.updateComplete;
    await waitFor(() => fetch.mock.calls.length === 1, 'availability read');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
        start: '2026-09-21T09:00',
        end: '2026-09-21T10:00',
        timeZone: 'Europe/Berlin',
        attendees: [{ email: 'grace@example.org' }],
    });
    await waitFor(() => !!modal.availability, 'the answer');
    zone.value = 'UTC';
    zone.dispatchEvent(new Event('change', { bubbles: true }));
    await modal.updateComplete;
    expect(modal.availability).toBeUndefined();
    await waitFor(() => fetch.mock.calls.length === 2, 'read again in the new zone');
    expect(JSON.parse(fetch.mock.calls[1][1].body).timeZone).toBe('UTC');
});
