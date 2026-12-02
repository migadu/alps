/**
 * The event editor's calendar picker, and its start and end.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-modal';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { I18nStore } from '../src/store/i18n-store';
import { browserCalendarZone, loadCalendarZone, type CalendarZone } from '../src/utils/calendar-zone';
import { HttpStatusError } from '../src/utils/fetch-utils';
import { cleanup, mount, record, shadow, shadowAll, text, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
});

describe('the event editor', () => {
    it.each([
        ['/cal/personal/', '/cal/personal/'],
        ['/cal/shared/', '/cal/work/'],
        ['/cal/tasks/', '/cal/work/'],
        ['/cal/deleted/', '/cal/work/'],
    ])('selects the default event calendar or an eligible fallback for %s', async (preferred, expected) => {
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            calendars: [
                { name: 'Shared', description: '', path: '/cal/shared/', readOnly: true },
                { name: 'Tasks', description: '', path: '/cal/tasks/', components: ['VTODO'] },
                { name: 'Work', description: '', path: '/cal/work/' },
                { name: 'Personal', description: '', path: '/cal/personal/' },
            ],
            defaultEventCalendar: preferred,
            open: true,
        });
        const picker = shadow<El>(el, '#event-calendar');
        await picker.updateComplete;
        const select = picker.shadowRoot!.querySelector('select')!;
        expect(select.value).toBe(expected);
        expect([...select.options].map(option => option.value)).toEqual(['/cal/work/', '/cal/personal/']);
    });

    it('creates an event in the calendar picked for it', async () => {
        const create = vi.spyOn(calendarService, 'createEvent').mockResolvedValue({ ok: 'true', path: '/cal/home/dentist.ics' });
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            calendars: [
                { name: 'Work', description: '', path: '/cal/work/' },
                { name: 'Home', description: '', path: '/cal/home/' },
            ],
            initialDate: new Date(2026, 8, 14, 10, 0),
            open: true,
        });
        const picker = shadow<El>(el, 'alps-select');
        await picker.updateComplete;
        const select = picker.shadowRoot!.querySelector('select')!;

        expect(select.disabled).toBe(false);
        // Settings can arrive while the editor is open.
        el.defaultEventCalendar = '/cal/home/';
        await waitFor(() => select.value === '/cal/home/', 'the loaded default event calendar');

        select.value = '/cal/work/';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        // A calendar refresh must respect the person's manual choice.
        el.calendars = [...el.calendars];
        await el.updateComplete;
        await el.updateComplete;
        await picker.updateComplete;
        expect(select.value).toBe('/cal/work/');

        select.value = '/cal/home/';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        el.summary = 'Dentist';
        await el.handleSave();

        expect(create).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Dentist', calendarPath: '/cal/home/' }));
    });

    it('shows an existing event\'s calendar, and does not offer another', async () => {
        // The server keeps an event in its calendar when it is updated. The
        // picker could be changed all the same, and the save then ignored
        // the calendar picked and said nothing.
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            calendars: [
                { name: 'Work', description: '', path: '/cal/work/' },
                { name: 'Home', description: '', path: '/cal/home/' },
            ],
            defaultEventCalendar: '/cal/work/',
            event: {
                uid: 'review', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
                path: '/cal/home/review.ics', calendarPath: '/cal/home/', etag: 'v1',
            },
            open: true,
        });
        const picker = shadow<El>(el, 'alps-select');
        await picker.updateComplete;
        const select = picker.shadowRoot!.querySelector('select')!;

        expect(select.value).toBe('/cal/home/');
        expect(select.disabled).toBe(true);
    });

    it('shows each saved guest’s answer next to their name while editing', async () => {
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            event: {
                uid: 'review', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
                path: '/cal/work/review.ics', calendarPath: '/cal/work/', role: 'organizer',
                attendees: [
                    { email: 'ada@example.com', name: 'Ada', status: 'accepted' },
                    { email: 'grace@example.com', name: 'Grace', status: 'tentative' },
                    { email: 'katherine@example.com', name: 'Katherine', status: 'declined' },
                    { email: 'dorothy@example.com', name: 'Dorothy', status: 'needs-action' },
                ],
            },
            open: true,
        });
        const guests = shadow<El>(el, '#event-guests');
        await el.updateComplete;
        await guests.updateComplete;

        const answers = () => shadowAll(guests, '.pill').map(pill => [
            pill.querySelector('.pill-addr')?.textContent?.trim(),
            pill.querySelector('.pill-note')?.textContent?.trim(),
        ]);
        expect(answers()).toEqual([
            ['Ada', 'invitations.statuses.accepted'],
            ['Grace', 'invitations.statuses.tentative'],
            ['Katherine', 'invitations.statuses.declined'],
            ['Dorothy', 'invitations.statuses.needsAction'],
        ]);

        shadow(guests, '.pill-remove').click();
        await guests.updateComplete;
        const input = shadow<HTMLInputElement>(guests, 'input');
        input.value = 'helen@example.com';
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
        await el.updateComplete;
        await guests.updateComplete;

        expect(answers()).toEqual([
            ['Grace', 'invitations.statuses.tentative'],
            ['Katherine', 'invitations.statuses.declined'],
            ['Dorothy', 'invitations.statuses.needsAction'],
            ['helen@example.com', undefined],
        ]);
    });

    /** Types into one of the form's date or time fields, as the user does. */
    async function type(el: El, row: 'start' | 'end', kind: 'date' | 'time', value: string) {
        await el.updateComplete;
        const field = shadow<El>(el, `#event-${row}-${kind}`);
        await field.updateComplete;
        const input = shadow<HTMLInputElement>(field, 'input');
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;
    }

    it('takes the end along when the start moves past it', async () => {
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            initialDate: new Date(2026, 8, 14, 10, 0),
            open: true,
        });
        expect([el.startDate, el.startTime, el.endDate, el.endTime]).toEqual(['2026-09-14', '10:00', '2026-09-14', '11:00']);

        await type(el, 'start', 'time', '12:30 PM');
        expect([el.endDate, el.endTime]).toEqual(['2026-09-14', '12:30']);

        await type(el, 'start', 'date', '2026-09-20');
        expect([el.endDate, el.endTime]).toEqual(['2026-09-20', '12:30']);

        // A start moved earlier leaves the end where it was.
        await type(el, 'start', 'date', '2026-09-18');
        expect(el.endDate).toBe('2026-09-20');
    });

    it('refuses to save an event that ends before it starts, and says so', async () => {
        const create = vi.spyOn(calendarService, 'createEvent').mockResolvedValue({ ok: 'true', path: '/cal/work/x.ics' });
        const toasts = record<CustomEvent>(window, 'show-toast');
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            initialDate: new Date(2026, 8, 14, 10, 0),
            open: true,
        });
        el.summary = 'Review';
        await type(el, 'end', 'time', '9:00 AM');
        await el.handleSave();

        el.isAllDay = true;
        await type(el, 'end', 'date', '2026-09-13');
        await el.handleSave();

        expect(create).not.toHaveBeenCalled();
        expect(toasts.map(t => t.detail.message)).toEqual(['calendar.endBeforeStart', 'calendar.endBeforeStart']);
        expect(el.open).toBe(true);
    });

    describe('in a display time zone other than the browser\'s', () => {
        // The grid, the preview and a new event's editor show timed events in
        // the saved display zone; the editor of an existing event agrees.
        const browserZone = process.env.TZ;
        const path = '/cal/work/standup.ics';
        const inNewYork = (instant: string) => new Intl.DateTimeFormat('en-US', {
            dateStyle: 'medium', timeStyle: 'medium', timeZone: 'America/New_York',
        }).format(new Date(instant));

        afterEach(() => {
            process.env.TZ = browserZone;
        });

        async function editor(event: Record<string, unknown>, options: { i18nStore?: unknown; zone?: CalendarZone } = {}) {
            process.env.TZ = 'Europe/Berlin';
            return mount<El>('calendar-event-modal', {
                i18nStore: options.i18nStore ?? { t: (key: string) => key, getIntlLanguage: () => 'en-US' },
                displayZone: options.zone ?? await loadCalendarZone('America/New_York'),
                calendars: [{ name: 'Work', description: '', path: '/cal/work/' }],
                event: { uid: 'standup', summary: 'Standup', path, calendarPath: '/cal/work/', etag: '"v1"', ...event },
                open: true,
            });
        }

        async function moveTo(el: El, zone: CalendarZone) {
            el.displayZone = zone;
            await el.updateComplete;
            await el.updateComplete;
        }

        async function setAllDay(el: El, allDay: boolean) {
            const box = shadow<HTMLInputElement>(el, '#allday-checkbox');
            box.checked = allDay;
            box.dispatchEvent(new Event('change', { bubbles: true }));
            await el.updateComplete;
            await el.updateComplete;
        }

        it('opens a timed event at its display-zone time and saves a change typed there', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const el = await editor({ start: '2026-12-10T14:00:00Z', end: '2026-12-10T15:00:00Z' });
            expect([el.startDate, el.startTime, el.endDate, el.endTime]).toEqual(['2026-12-10', '09:00', '2026-12-10', '10:00']);

            await type(el, 'start', 'time', '9:30 AM');
            await type(el, 'end', 'time', '10:30 AM');
            await el.handleSave();
            expect(update).toHaveBeenCalledWith(path, expect.objectContaining({
                start: '2026-12-10T14:30:00.000Z', end: '2026-12-10T15:30:00.000Z',
            }));
        });

        it('saves an unchanged event at exactly its stored times, also in a repeated hour', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            // 01:30 the second time round, the night New York's clocks go back.
            const el = await editor({ start: '2026-11-01T06:30:00Z', end: '2026-11-01T07:00:00Z' });
            expect([el.startDate, el.startTime, el.endTime]).toEqual(['2026-11-01', '01:30', '02:00']);

            el.summary = 'Late standup';
            await el.handleSave();
            expect(update).toHaveBeenCalledWith(path, expect.objectContaining({
                summary: 'Late standup', start: '2026-11-01T06:30:00.000Z', end: '2026-11-01T07:00:00.000Z',
            }));
        });

        it('keeps a time entered before the display zone loads', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const el = await editor({ start: '2026-12-10T14:00:00Z', end: '2026-12-10T15:00:00Z' }, { zone: browserCalendarZone });
            expect([el.startTime, el.endTime]).toEqual(['15:00', '16:00']);

            await type(el, 'end', 'time', '4:30 PM');
            // The polyfill can finish loading after time is entered.
            el.displayZone = await loadCalendarZone('America/New_York');
            await el.updateComplete;
            expect([el.startTime, el.endTime]).toEqual(['09:00', '10:30']);
            await el.handleSave();
            expect(update).toHaveBeenCalledWith(path, expect.objectContaining({
                start: '2026-12-10T14:00:00.000Z', end: '2026-12-10T15:30:00.000Z',
            }));
        });

        it('keeps the second occurrence of an unchanged start when only the end changes', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const el = await editor({ start: '2026-11-01T06:30:00Z', end: '2026-11-01T07:00:00Z' });
            expect([el.startTime, el.endTime]).toEqual(['01:30', '02:00']);

            await type(el, 'end', 'time', '2:30 AM');
            await el.handleSave();
            expect(update).toHaveBeenCalledWith(path, expect.objectContaining({
                start: '2026-11-01T06:30:00.000Z', end: '2026-11-01T07:30:00.000Z',
            }));
        });

        it('leaves floating and all-day events at their own clock and dates', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const floating = await editor({ start: '2026-12-10T09:00:00', end: '2026-12-10T10:00:00', floating: true });
            expect([floating.startDate, floating.startTime, floating.endTime]).toEqual(['2026-12-10', '09:00', '10:00']);
            await floating.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-12-10T09:00:00', end: '2026-12-10T10:00:00',
            }));
            cleanup();

            const allDay = await editor({ start: '2026-12-10T00:00:00Z', end: '2026-12-11T00:00:00Z', allDay: true });
            expect([allDay.startDate, allDay.endDate]).toEqual(['2026-12-10', '2026-12-10']);
            await allDay.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-12-10T00:00:00.000Z', end: '2026-12-11T00:00:00.000Z', allDay: true,
            }));
        });

        it('names the zone its timed fields are in, and none for floating or all-day events', async () => {
            const i18nStore = new I18nStore();
            const timed = { start: '2026-12-10T14:00:00Z', end: '2026-12-10T15:00:00Z' };
            expect(text(await editor(timed, { i18nStore }))).toContain('Start and end times are in America/New_York.');
            cleanup();
            expect(text(await editor(timed, { i18nStore, zone: browserCalendarZone }))).toContain('Start and end times are in Europe/Berlin.');
            cleanup();

            for (const event of [
                { start: '2026-12-10T09:00:00', end: '2026-12-10T10:00:00', floating: true },
                { start: '2026-12-10T00:00:00Z', end: '2026-12-11T00:00:00Z', allDay: true },
            ]) {
                expect(text(await editor(event, { i18nStore }))).not.toContain('Start and end times are in');
                cleanup();
            }
        });

        it('redraws its times in a display zone that changes while it is open, keeping the instants meant', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const berlin = await loadCalendarZone('Europe/Berlin');
            const timed = { start: '2026-12-10T14:00:00Z', end: '2026-12-10T15:00:00Z' };

            // The zone loads after an editor opened from a link.
            const untouched = await editor(timed, { i18nStore: new I18nStore() });
            await moveTo(untouched, berlin);
            expect([untouched.startDate, untouched.startTime, untouched.endTime]).toEqual(['2026-12-10', '15:00', '16:00']);
            expect(text(untouched)).toContain('Start and end times are in Europe/Berlin.');
            await untouched.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-12-10T14:00:00.000Z', end: '2026-12-10T15:00:00.000Z',
            }));
            cleanup();

            // Times typed while New York was named stay the times meant.
            const typed = await editor(timed);
            await type(typed, 'start', 'time', '9:30 AM');
            await type(typed, 'end', 'time', '10:30 AM');
            await moveTo(typed, berlin);
            expect([typed.startTime, typed.endTime]).toEqual(['15:30', '16:30']);
            await typed.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-12-10T14:30:00.000Z', end: '2026-12-10T15:30:00.000Z',
            }));
        });

        it('offers the same times for an all-day event made timed after the display zone changed', async () => {
            const allDay = { start: '2026-12-10T00:00:00Z', end: '2026-12-11T00:00:00Z', allDay: true };
            const tokyo = await loadCalendarZone('Asia/Tokyo');

            // The zone loads after an editor opened from a link.
            const el = await editor(allDay, { i18nStore: new I18nStore() });
            await moveTo(el, tokyo);
            expect([el.startDate, el.endDate]).toEqual(['2026-12-10', '2026-12-10']);
            await setAllDay(el, false);
            const times = [el.startDate, el.startTime, el.endDate, el.endTime];
            expect(text(el)).toContain('Start and end times are in Asia/Tokyo.');
            cleanup();

            const openedInTokyo = await editor(allDay, { zone: tokyo });
            await setAllDay(openedInTokyo, false);
            expect(times).toEqual([openedInTokyo.startDate, openedInTokyo.startTime, openedInTokyo.endDate, openedInTokyo.endTime]);
            expect(times).toEqual(['2026-12-10', '00:00', '2026-12-10', '00:00']);
        });

        it('keeps the instants of a timed event made all-day and timed again across a zone change', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const el = await editor({ start: '2026-12-10T14:00:17Z', end: '2026-12-10T15:00:00Z' });
            await setAllDay(el, true);
            await moveTo(el, await loadCalendarZone('Asia/Tokyo'));
            expect([el.startDate, el.endDate]).toEqual(['2026-12-10', '2026-12-10']);

            await setAllDay(el, false);
            expect([el.startDate, el.startTime, el.endDate, el.endTime]).toEqual(['2026-12-10', '23:00', '2026-12-11', '00:00']);
            await el.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-12-10T14:00:17.000Z', end: '2026-12-10T15:00:00.000Z',
            }));
        });

        it('keeps entered times when an originally all-day event is toggled again across a zone change', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const el = await editor({ start: '2026-12-10T00:00:00Z', end: '2026-12-11T00:00:00Z', allDay: true });
            await setAllDay(el, false);
            await type(el, 'start', 'time', '9:30 AM');
            await type(el, 'end', 'time', '10:30 AM');
            await setAllDay(el, true);
            await moveTo(el, await loadCalendarZone('Asia/Tokyo'));
            await setAllDay(el, false);
            expect([el.startDate, el.startTime, el.endDate, el.endTime]).toEqual(['2026-12-10', '23:30', '2026-12-11', '00:30']);
            await el.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-12-10T14:30:00.000Z', end: '2026-12-10T15:30:00.000Z',
            }));
        });

        it('keeps an untouched repeated-hour start when only end is edited before a zone change', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const el = await editor({ start: '2026-11-01T06:30:17Z', end: '2026-11-01T07:00:00Z' });
            await type(el, 'end', 'time', '2:30 AM');
            el.displayZone = await loadCalendarZone('Europe/Berlin');
            await el.updateComplete;
            await el.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-11-01T06:30:17.000Z', end: '2026-11-01T07:30:00.000Z',
            }));
        });

        it('preserves the time a pending edit meant before a zone change', async () => {
            const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
            const el = await editor({ start: '2026-12-10T14:00:00Z', end: '2026-12-10T15:00:00Z' }, { i18nStore: new I18nStore() });
            const field = shadow<El>(el, '#event-end-time');
            await field.updateComplete;
            const input = shadow<HTMLInputElement>(field, 'input');
            input.value = '8:30 PM';
            input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            expect(el.timeDrafts.end).toBe('8:30 PM');
            el.displayZone = await loadCalendarZone('Europe/Berlin');
            await el.updateComplete;
            await field.updateComplete;
            expect(input.value).toBe('8:30 PM');
            expect(text(el)).toContain('Start and end times are in America/New_York.');
            input.dispatchEvent(new Event('change', { bubbles: true }));
            await el.updateComplete;
            expect(text(el)).toContain('Start and end times are in Europe/Berlin.');
            await el.handleSave();
            expect(update).toHaveBeenLastCalledWith(path, expect.objectContaining({
                start: '2026-12-10T14:00:00.000Z', end: '2026-12-11T01:30:00.000Z',
            }));
        });

        it('compares the times of a conflicting change in the display zone', async () => {
            vi.spyOn(calendarService, 'updateEvent').mockRejectedValueOnce(new HttpStatusError(412, 'Changed elsewhere'));
            const el = await editor({ start: '2026-12-10T14:00:00Z', end: '2026-12-10T15:00:00Z' });
            vi.spyOn(calendarService, 'fetchEvent').mockResolvedValue({
                ...el.event, start: '2026-12-10T16:00:00Z', end: '2026-12-10T17:00:00Z', etag: '"v2"',
            });
            await type(el, 'start', 'time', '9:30 AM');
            await type(el, 'end', 'time', '10:30 AM');
            await el.handleSave();
            await el.updateComplete;
            shadow(el, '.review-latest').click();
            await waitFor(() => !!el.shadowRoot?.querySelector('.conflict-save'), 'the comparison of draft and latest');

            const times = shadowAll(el, '.conflict-field dd').map(value => value.textContent);
            expect(times).toEqual([
                `${inNewYork('2026-12-10T14:30:00Z')} – ${inNewYork('2026-12-10T15:30:00Z')}`,
                `${inNewYork('2026-12-10T16:00:00Z')} – ${inNewYork('2026-12-10T17:00:00Z')}`,
            ]);
        });
    });

    it('opens an all-day event written with no length as its one day', async () => {
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            event: { uid: 'u', summary: 'Holiday', start: '2026-09-14T00:00:00Z', end: '2026-09-14T00:00:00Z', allDay: true, path: '/cal/work/u.ics', calendarPath: '/cal/work/' },
            open: true,
        });
        expect([el.startDate, el.endDate]).toEqual(['2026-09-14', '2026-09-14']);
    });

    it('uses the saved duration for new timed events through midnight', async () => {
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            settingsStore: { getState: () => ({ calendarEventDuration: 45 }) },
            initialDate: new Date(2026, 8, 14, 23, 45),
            initialAllDay: false,
            open: true,
        });

        expect([el.startDate, el.startTime, el.endDate, el.endTime]).toEqual(['2026-09-14', '23:45', '2026-09-15', '00:30']);
    });

    it('authors a weekly interval and selected weekdays with a count', async () => {
        const create = vi.spyOn(calendarService, 'createEvent').mockResolvedValue({ ok: 'true', path: '/cal/work/plan.ics' });
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key },
            calendars: [{ name: 'Work', description: '', path: '/cal/work/' }],
            initialDate: new Date(2026, 8, 14, 9),
            open: true,
        });
        el.summary = 'Planning';
        const select = shadow<El>(el, '#event-repeat');
        select.value = 'WEEKLY';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;
        const entered = async (selector: string, value: string) => {
            const field = shadow<HTMLInputElement>(el, selector);
            field.value = value;
            field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            await el.updateComplete;
        };
        await entered('#event-repeat-interval', '2');
        shadow<HTMLInputElement>(el, '#event-repeat-MO').click();
        shadow<HTMLInputElement>(el, '#event-repeat-WE').click();
        shadow<HTMLInputElement>(el, '#event-repeat-end-count').click();
        await el.updateComplete;
        await entered('#event-repeat-count', '0');
        await el.handleSave();
        expect(create).not.toHaveBeenCalled();
        await entered('#event-repeat-count', '5');
        await el.handleSave();
        expect(create).toHaveBeenCalledWith(expect.objectContaining({
            repeatDraft: { frequency: 'WEEKLY', interval: 2, weekdays: ['MO', 'WE'], count: 5 },
        }));
    });

    it('opens a supported imported end date and can change just that date', async () => {
        const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: '/cal/work/study.ics' });
        const event = {
            uid: 'study', summary: 'Study', start: '2026-09-14T09:00:00Z', end: '2026-09-14T10:00:00Z',
            path: '/cal/work/study.ics', calendarPath: '/cal/work/', etag: 'v2',
            rrule: 'FREQ=DAILY;INTERVAL=2;UNTIL=20260923T080000Z',
            repeat: { frequency: 'DAILY', interval: 2, untilDate: '2026-09-23' },
            repeatZone: 'Europe/Berlin',
        };
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key }, event, open: true,
        });
        const field = shadow<HTMLInputElement>(el, '#event-repeat-until');
        expect(field.value).toBe('2026-09-23');
        field.value = '2026-09-24';
        field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await el.handleSave();
        expect(update).toHaveBeenCalledWith(event.path, expect.objectContaining({
            repeatDraft: { frequency: 'DAILY', interval: 2, untilDate: '2026-09-24' }, etag: event.etag,
        }));
    });

    it('retains the exact text of an unsupported rule when changing the title', async () => {
        const event = {
            uid: 'custom', summary: 'Custom', start: '2026-09-14T09:00:00Z', end: '2026-09-14T10:00:00Z',
            path: '/cal/work/custom.ics', calendarPath: '/cal/work/',
            rrule: 'BYDAY=-1MO;FREQ=MONTHLY;BYSETPOS=1',
        };
        const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: event.path });
        const el = await mount<El>('calendar-event-modal', { i18nStore: { t: (key: string) => key }, event, open: true });
        expect(shadow<El>(el, '#event-repeat').value).toBe('CUSTOM');
        expect(el.shadowRoot!.querySelector('#event-repeat-interval')).toBeNull();
        el.summary = 'New title';
        await el.handleSave();
        expect(update).toHaveBeenCalledWith(event.path, expect.objectContaining({ rrule: event.rrule }));
    });

    it('sends new weekly wall times in the browser zone or an explicit UTC zone', async () => {
        const detected = Intl.DateTimeFormat().resolvedOptions();
        vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
            ...detected, timeZone: 'Europe/Berlin',
        });
        const create = vi.spyOn(calendarService, 'createEvent').mockResolvedValue({ ok: 'true', path: '/cal/work/weekly.ics' });
        for (const zone of ['Europe/Berlin', 'UTC']) {
            const el = await mount<El>('calendar-event-modal', {
                i18nStore: { t: (key: string) => key },
                calendars: [{ name: 'Work', description: '', path: '/cal/work/' }],
            initialDate: new Date(2026, 9, 18, 9),
                open: true,
            });
            el.summary = 'Weekly meeting';
            const repeat = shadow<El>(el, '#event-repeat');
            repeat.value = 'WEEKLY';
            repeat.dispatchEvent(new Event('change', { bubbles: true }));
            await el.updateComplete;
            const input = shadow<El>(el, '#event-time-zone');
            expect(input.value).toBe('Europe/Berlin');
            input.value = zone;
            input.dispatchEvent(new Event('change', { bubbles: true }));
            await el.handleSave();
            expect(create).toHaveBeenLastCalledWith(expect.objectContaining({
                start: '2026-10-18T09:00', end: '2026-10-18T10:00', timeZone: zone,
            }));
        }
    });

    it('accepts shorthand times and replaces a stale end draft when start moves past it', async () => {
        const el = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key, getIntlLanguage: () => 'en-US' },
            calendars: [{ name: 'Work', description: '', path: '/cal/work/' }],
            initialDate: new Date(2026, 8, 14, 10, 0),
            open: true,
        });
        await el.updateComplete;
        const endField = shadow<El>(el, '#event-end-time');
        await endField.updateComplete;
        const endInput = shadow<HTMLInputElement>(endField, 'input');
        endInput.value = 'not-a-time';
        endInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        endInput.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;

        const startField = shadow<El>(el, '#event-start-time');
        await startField.updateComplete;
        const startInput = shadow<HTMLInputElement>(startField, 'input');
        startInput.value = '130p';
        startInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        startInput.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;
        await endField.updateComplete;

        expect(el.startTime).toBe('13:30');
        expect(el.endTime).toBe('13:30');
        expect(endInput.value).toMatch(/^13:30|1:30\s*PM$/i);
    });

    it('enables guest editing for a single organizer occurrence but not for range or details-only edits', async () => {
        const meeting = {
            uid: 'm1',
            path: '/cal/work/m1.ics',
            calendarPath: '/cal/work/',
            etag: '"v1"',
            recurrenceId: '2026-10-25T07:00:00Z',
            summary: 'Weekly meeting',
            start: '2026-10-25T07:00:00Z',
            end: '2026-10-25T08:00:00Z',
            role: 'organizer' as const,
            organizer: { email: 'ada@example.com' },
            attendees: [{ email: 'grace@example.org', status: 'accepted' }],
        };
        const single = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key, getIntlLanguage: () => 'en-US' },
            calendars: [{ name: 'Work', description: '', path: '/cal/work/' }],
            event: meeting,
            editingOccurrence: true,
            editingFollowing: false,
            open: true,
        });
        await single.updateComplete;
        const singleGuests = single.shadowRoot?.querySelector('#event-guests') as El | null;
        expect(singleGuests).not.toBeNull();
        expect(singleGuests?.disabled).toBeFalsy();
        cleanup();

        const range = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key, getIntlLanguage: () => 'en-US' },
            calendars: [{ name: 'Work', description: '', path: '/cal/work/' }],
            event: meeting,
            editingOccurrence: true,
            editingFollowing: true,
            open: true,
        });
        await range.updateComplete;
        expect(range.shadowRoot?.querySelector('#event-guests')).toBeNull();
        cleanup();

        const series = await mount<El>('calendar-event-modal', {
            i18nStore: { t: (key: string) => key, getIntlLanguage: () => 'en-US' },
            calendars: [{ name: 'Work', description: '', path: '/cal/work/' }],
            event: { ...meeting, recurrenceId: undefined, seriesDetailsOnly: true },
            editingSeries: true,
            editingOccurrence: false,
            open: true,
        });
        await series.updateComplete;
        const seriesGuests = series.shadowRoot?.querySelector('#event-guests') as El | null;
        expect(seriesGuests).not.toBeNull();
        expect(seriesGuests?.disabled).toBe(true);
    });
});
