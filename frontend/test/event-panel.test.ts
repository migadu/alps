/**
 * An event in the panel beside the calendar: the panel itself, and the
 * Calendar page opening it, naming it in the address, and closing it.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/event-panel';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService, type EventData } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService, type TaskData } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, installDialogSupport, mount, record, shadow, shadowAll, text, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;
const i18nStore = { t: (key: string) => key, getLanguage: () => 'en' };

const work = { name: 'Work', description: '', path: '/cal/work/' };
const home = { name: 'Home', description: '', path: '/cal/home/' };
const review: EventData = {
    uid: 'review', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
    path: '/cal/work/review.ics', calendarPath: work.path, etag: 'v1', canMove: true,
};
const lunch: EventData = {
    uid: 'lunch', summary: 'Lunch', start: '2026-09-17T11:00:00Z', end: '2026-09-17T12:00:00Z',
    path: '/cal/work/lunch.ics', calendarPath: work.path, etag: 'v1',
};
const rent: TaskData = {
    uid: 'rent', title: 'rent', description: '', due: '2026-09-15T00:00:00Z', allDay: true,
    status: 'needs-action', path: '/cal/work/rent.ics', calendarPath: work.path,
};

/** The buttons the panel puts in its frame's toolbar, by slot. */
const slotted = (el: El) => [...shadow<El>(el, 'alps-detail-panel').children]
    .filter(node => node.getAttribute('slot'))
    .map(node => [node.getAttribute('slot'), node.getAttribute('icon')]);

beforeAll(() => {
    installDialogSupport();
});

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
});

describe('the event panel', () => {
    it('reads the event, with the bin, the folder, the pen and the close button', async () => {
        const el = await mount<El>('event-panel', { i18nStore, event: review });
        expect(slotted(el)).toEqual([['actions', 'trash'], ['actions', 'folder'], ['end', 'pen'], ['end', 'x']]);
        expect(shadow<El>(el, 'calendar-event-preview').event).toBe(review);
        expect([el.getAttribute('role'), el.getAttribute('aria-label')]).toEqual(['region', 'Review']);

        const sent = (['edit', 'delete', 'move', 'close'] as const).map(type => record<CustomEvent>(el, type));
        for (const button of ['.edit-btn', '.delete-btn', '.move-btn', '.close-btn']) shadow(el, button).click();
        expect(sent.map(events => events.map(e => e.detail.event))).toEqual([[review], [review], [review], [review]]);
    });

    it('offers nothing to change in an event the user cannot change, and says so', async () => {
        const el = await mount<El>('event-panel', { i18nStore, event: { ...review, readOnly: true } });
        expect(slotted(el)).toEqual([['end', 'x']]);
        expect(text(el, '.read-only')).toBe('calendar.readOnly');
    });

    it('has no folder for an event that cannot move', async () => {
        const el = await mount<El>('event-panel', { i18nStore, event: lunch });
        expect(slotted(el)).toEqual([['actions', 'trash'], ['end', 'pen'], ['end', 'x']]);
    });

    it('has a back arrow on a phone in place of the close button, and closes from it', async () => {
        const el = await mount<El>('event-panel', { i18nStore, event: review, back: true });
        expect(slotted(el)).toEqual([['actions', 'trash'], ['actions', 'folder'], ['end', 'pen']]);
        const closes = record(el, 'close');
        const frame = shadow<El>(el, 'alps-detail-panel');
        await frame.updateComplete;
        shadow(frame, '.back-btn').click();
        expect(closes).toHaveLength(1);
    });

    it('closes on Escape', async () => {
        const el = await mount<El>('event-panel', { i18nStore, event: review });
        const closes = record(el, 'close');
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(closes).toHaveLength(1);
    });

    it('says it is opening the event, and when it cannot', async () => {
        const el = await mount<El>('event-panel', { i18nStore });
        expect(slotted(el)).toEqual([['end', 'x']]);
        expect(text(el, '[role="status"]')).toBe('calendar.loadingEventLink');
        expect(el.getAttribute('aria-label')).toBe('calendar.loadingEventLink');

        el.failed = true;
        await el.updateComplete;
        expect(text(el, '[role="alert"]')).toBe('calendar.eventLinkUnavailable');
    });
});

describe('the calendar page, with an event open beside it', () => {
    /** Back, stood in for: jsdom's would land in the next test. */
    let back: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
        back = vi.spyOn(history, 'back').mockImplementation(() => {});
    });

    async function calendarPage(events: EventData[] = [review, lunch], tasks: TaskData[] = []) {
        vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [work, home] });
        const fetchEvents = vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events });
        vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks, calendars: [], failedCalendars: 0 });
        const linked = vi.spyOn(calendarService, 'fetchLinkedEvent');
        window.location.hash = '#/calendar/month/2026-09';
        const el = await mount<El>('calendar-page', { i18nStore });
        await waitFor(() => !el.loading, 'the calendar');
        await el.updateComplete;
        return { el, fetchEvents, linked };
    }

    /** The month's address naming `event` as the one open. */
    const named = (event: EventData, view = '#/calendar/month/2026-09') =>
        `${view}?${new URLSearchParams({ eventPath: event.path, eventUID: event.uid })}`;

    async function openChip(el: El, summary: string): Promise<El> {
        const month = shadow<El>(el, 'calendar-month-view');
        await month.updateComplete;
        shadowAll(month, '.event-chip').find(chip => chip.textContent?.includes(summary))!.click();
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.summary === summary, `${summary} open`);
        return shadow<El>(el, 'event-panel');
    }

    it('opens a chip beside the calendar and names the event in the address, Back closing it', async () => {
        const { el, linked } = await calendarPage();
        const before = history.length;
        const panel = await openChip(el, 'Review');
        expect([panel.event.uid, panel.event.color, panel.back]).toEqual(['review', expect.any(String), false]);
        expect(shadowAll(el, '.layout.panel-open')).toHaveLength(1);
        // Beside the calendar's column, toolbar and all, not under its toolbar: the two toolbars in line.
        expect(panel.parentElement?.classList.contains('layout')).toBe(true);
        expect(panel.previousElementSibling?.classList.contains('main-content')).toBe(true);
        expect(window.location.hash).toBe(named(review));
        // The calendar had the event: nothing is read for it.
        expect(linked).not.toHaveBeenCalled();

        // Another event read takes the same entry.
        await openChip(el, 'Lunch');
        expect(window.location.hash).toBe(named(lunch));
        expect(history.length).toBe(before + 1);

        await shadow<El>(el, 'event-panel').updateComplete;
        shadow(shadow<El>(el, 'event-panel'), '.close-btn').click();
        await waitFor(() => !el.shadowRoot?.querySelector('event-panel'), 'the panel closed');
        expect(back).toHaveBeenCalledTimes(1);
    });

    it('closes on Back to the calendar, and opens the event a link names', async () => {
        const { el } = await calendarPage();
        await openChip(el, 'Review');
        window.location.hash = '#/calendar/month/2026-09';
        await waitFor(() => !el.shadowRoot?.querySelector('event-panel'), 'the panel closed');

        window.location.hash = named(lunch);
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.uid === 'lunch', 'lunch open');
    });

    it('reads an event the calendar does not show, and says when it cannot', async () => {
        const { el, linked } = await calendarPage();
        const later = { ...review, uid: 'later', summary: 'Later', path: '/cal/work/later.ics', start: '2026-11-02T08:00:00Z', end: '2026-11-02T09:00:00Z' };
        linked.mockResolvedValueOnce(later);
        window.location.hash = named(later);
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event === later, 'the event read');
        expect(linked).toHaveBeenCalledWith(expect.objectContaining({ path: later.path, uid: later.uid }), expect.any(AbortSignal));

        linked.mockRejectedValueOnce(Object.assign(new Error('gone'), { status: 404 }));
        window.location.hash = named({ ...later, uid: 'gone', path: '/cal/work/gone.ics' });
        await waitFor(() => !!el.shadowRoot?.querySelector<El>('event-panel')?.failed, 'the link failed');
    });

    it('stays open as the calendar goes to another month, and on the Calendar tab', async () => {
        const { el, linked } = await calendarPage();
        linked.mockResolvedValue(review);
        await openChip(el, 'Review');
        el.changeDate(1);
        await waitFor(() => window.location.hash === named(review, '#/calendar/month/2026-10'), 'October, with the event');
        await waitFor(() => !el.loading, 'October read');
        expect(shadow<El>(el, 'event-panel').event).toMatchObject(review);

        window.location.hash = '#/calendar';
        await waitFor(() => window.location.hash.includes('eventUID=review'), 'the address completed with the event');
        expect(shadowAll(el, 'event-panel')).toHaveLength(1);
    });

    it('closes once the open event is deleted from its bin', async () => {
        const { el } = await calendarPage();
        const remove = vi.spyOn(calendarService, 'deleteEvent').mockResolvedValue({ ok: 'true' });
        const panel = await openChip(el, 'Review');
        await panel.updateComplete;
        shadow(panel, '.delete-btn').click();
        await el.updateComplete;
        const confirm = shadow<El>(el, 'ui-confirm');
        confirm.dispatchEvent(new CustomEvent('confirm'));
        await waitFor(() => !el.shadowRoot?.querySelector('event-panel'), 'the panel closed');
        expect(remove).toHaveBeenCalledWith(review.path, expect.anything());
        expect(window.location.hash).toBe('#/calendar/month/2026-09');
        expect(back).not.toHaveBeenCalled();
    });

    it('follows an event moved to another calendar', async () => {
        const { el, fetchEvents, linked } = await calendarPage();
        await openChip(el, 'Review');
        const moved = { ...review, path: '/cal/home/review.ics', calendarPath: home.path };
        fetchEvents.mockResolvedValue({ events: [lunch] });
        linked.mockResolvedValue(moved);
        await el.fetchData();
        await waitFor(() => window.location.hash === named(moved), 'the address on its new calendar');
        expect(shadow<El>(el, 'event-panel').event).toEqual(moved);
    });

    it('opens a task in the one panel, named in the address, and an event in its place', async () => {
        const { el } = await calendarPage([review], [rent]);
        await openChip(el, 'Review');
        const month = shadow<El>(el, 'calendar-month-view');
        shadowAll(month, '.event-chip.task')[0].click();
        await waitFor(() => !!el.shadowRoot?.querySelector('task-panel'), 'the task open');
        expect(shadowAll(el, 'event-panel')).toHaveLength(0);
        expect(shadow(el, 'task-panel').previousElementSibling?.classList.contains('main-content')).toBe(true);
        expect(window.location.hash).toBe(`#/calendar/month/2026-09?${new URLSearchParams({ task: rent.path })}`);

        await openChip(el, 'Review');
        expect(shadowAll(el, 'task-panel')).toHaveLength(0);
        expect(window.location.hash).toBe(named(review));

        // And from a link.
        window.location.hash = `#/calendar/month/2026-09?${new URLSearchParams({ task: rent.path })}`;
        await waitFor(() => el.shadowRoot?.querySelector<El>('task-panel')?.task?.path === rent.path, 'the task a link names');
        expect(shadowAll(el, 'event-panel')).toHaveLength(0);
    });
});
