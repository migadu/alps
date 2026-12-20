/**
 * An event in the panel beside the calendar: the panel itself, and the
 * Calendar page opening it, naming it in the address, editing it there, and
 * closing it.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/event-panel';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService, type EventData } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService, type TaskData } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, installDialogSupport, mount, record, shadow, shadowAll, text, waitFor } from './helpers/dom';
import { loadCalendarZone } from '../src/utils/calendar-zone';
import { hasFocusWithin } from '../src/utils/active-element';
import { HttpStatusError } from '../src/utils/fetch-utils';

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

    it('asks what to edit of an occurrence of a series from the pen, in a menu', async () => {
        const occurrence = {
            ...review, recurrenceId: '2026-09-16T08:00:00Z', canEditOccurrence: true, canEditFollowing: true,
        };
        const el = await mount<El>('event-panel', { i18nStore, event: occurrence });
        const menu = shadow<El>(el, 'alps-popup.edit-menu');
        expect(menu.getAttribute('slot')).toBe('end');
        expect(menu.querySelector('[slot="trigger"]')?.getAttribute('icon')).toBe('pen');
        const choices = shadowAll(el, '.edit-menu .dropdown-item');
        expect(choices.map(choice => [choice.dataset.scope, choice.textContent?.trim()])).toEqual([
            ['occurrence', 'calendar.editOccurrence'],
            ['following', 'calendar.editFollowing'],
            ['series', 'calendar.editSeries'],
        ]);

        const edits = record<CustomEvent>(el, 'edit');
        menu.open();
        await menu.updateComplete;
        expect(menu.openState).toBe(true);
        choices[1].click();
        expect(edits.map(e => [e.detail.event, e.detail.scope])).toEqual([[occurrence, 'following']]);
        expect(menu.openState).toBe(false);
    });

    it('has a plain pen for an occurrence that can be edited only as a whole series', async () => {
        const el = await mount<El>('event-panel', { i18nStore, event: { ...review, recurrenceId: '2026-09-16T08:00:00Z' } });
        expect(el.shadowRoot?.querySelector('.edit-menu')).toBeNull();
        expect(slotted(el)).toEqual([['actions', 'trash'], ['actions', 'folder'], ['end', 'pen'], ['end', 'x']]);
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
        const loader = shadow<HTMLElement & { text: string }>(el, 'alps-loader');
        expect(loader.getAttribute('role')).toBe('status');
        expect(loader.text).toBe('calendar.loadingEventLink');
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

    it('closes the event of a calendar deleted, and reads nothing for it', async () => {
        const { el, fetchEvents, linked } = await calendarPage([review]);
        vi.spyOn(calendarService, 'deleteCalendar').mockResolvedValue({ ok: 'ok' });
        linked.mockRejectedValue(new HttpStatusError(404, 'gone'));
        await openChip(el, 'Review');

        // Another calendar deleted: the event stays open.
        el.handleDeleteCalendar(home);
        await el._executeDeleteCalendar();
        await el.updateComplete;
        expect(shadow<El>(el, 'event-panel').event.uid).toBe('review');
        expect(window.location.hash).toBe(named(review));

        // Its own: the panel goes, and the address lets go of the event.
        vi.mocked(calendarService.fetchCalendars).mockResolvedValue({ calendars: [home] });
        fetchEvents.mockResolvedValue({ events: [] });
        el.handleDeleteCalendar(work);
        await el._executeDeleteCalendar();
        await el.updateComplete;
        expect(shadowAll(el, 'event-panel')).toHaveLength(0);
        expect(window.location.hash).toBe('#/calendar/month/2026-09');
        expect(linked).not.toHaveBeenCalled();
    });

    it('closes the task of a calendar deleted', async () => {
        const { el } = await calendarPage([review], [rent]);
        vi.spyOn(calendarService, 'deleteCalendar').mockResolvedValue({ ok: 'ok' });
        const month = shadow<El>(el, 'calendar-month-view');
        await month.updateComplete;
        shadowAll(month, '.event-chip.task')[0].click();
        await waitFor(() => !!el.shadowRoot?.querySelector('task-panel'), 'the task open');

        vi.mocked(calendarService.fetchCalendars).mockResolvedValue({ calendars: [home] });
        vi.mocked(tasksService.fetchTasks).mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
        el.handleDeleteCalendar(work);
        await el._executeDeleteCalendar();
        await el.updateComplete;
        expect(shadowAll(el, 'task-panel')).toHaveLength(0);
        expect(window.location.hash).toBe('#/calendar/month/2026-09');
    });

    /** The editor in the panel, once it is drawn. */
    async function editorIn(el: El): Promise<El> {
        await waitFor(() => !!el.shadowRoot?.querySelector('calendar-event-editor'), 'the editor');
        const editor = shadow<El>(el, 'calendar-event-editor');
        await editor.updateComplete;
        return editor;
    }

    async function editChip(el: El, summary: string): Promise<El> {
        const panel = await openChip(el, summary);
        await panel.updateComplete;
        shadow(panel, '.edit-btn').click();
        return editorIn(el);
    }

    const chip = (el: El, summary: string) => shadowAll(shadow<El>(el, 'calendar-month-view'), '.event-chip')
        .find(node => node.textContent?.includes(summary))!;

    it('edits an event in the panel from its pen, and reads it again on Cancel, the focus on the pen', async () => {
        const { el } = await calendarPage();
        const editor = await editChip(el, 'Review');
        expect(shadowAll(el, 'event-panel')).toHaveLength(0);
        expect(editor.event.uid).toBe('review');
        expect(editor.previousElementSibling?.classList.contains('main-content')).toBe(true);
        // The toolbar names the edit, with no close button; Save and Cancel end it at the foot.
        expect(shadow(editor, '.heading').getAttribute('slot')).toBe('actions');
        expect(editor.shadowRoot?.querySelector('.close-btn')).toBeNull();
        expect(shadowAll(editor, '[slot="footer"] alps-button').map(button => button.className)).toEqual(['cancel', 'save']);
        // The address names the event, as it did while it was read.
        expect(window.location.hash).toBe(named(review));

        shadow(editor, 'alps-button.cancel').click();
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.uid === 'review', 'the event read again');
        const pen = shadow(shadow<El>(el, 'event-panel'), '.edit-btn');
        await waitFor(() => hasFocusWithin(pen), 'the focus on the pen');
        expect(window.location.hash).toBe(named(review));
        expect(back).not.toHaveBeenCalled();
    });

    it('opens a new event in the panel, in no address, which Escape closes', async () => {
        const { el } = await calendarPage();
        await openChip(el, 'Review');
        shadow(el, 'alps-sidebar alps-create-button').click();
        const editor = await editorIn(el);
        expect(editor.event).toBeUndefined();
        expect(shadowAll(el, 'event-panel')).toHaveLength(0);
        // The event read before goes Back out of the address.
        expect(back).toHaveBeenCalledTimes(1);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await waitFor(() => !el.shadowRoot?.querySelector('calendar-event-editor'), 'the editor closed');
        expect(shadowAll(el, '.layout.panel-open')).toHaveLength(0);
    });

    it('reads a new event, once saved, in the panel, and names it in the address', async () => {
        const { el, fetchEvents } = await calendarPage();
        const plan = { ...lunch, uid: 'plan', summary: 'Plan', path: '/cal/work/plan.ics' };
        const create = vi.spyOn(calendarService, 'createEvent').mockResolvedValue({ ok: 'true', path: plan.path });
        shadow(el, 'alps-sidebar alps-create-button').click();
        const editor = await editorIn(el);
        fetchEvents.mockResolvedValue({ events: [review, lunch, plan] });
        editor.summary = 'Plan';
        await editor.handleSave();
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.uid === 'plan', 'the event as stored');
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Plan', calendarPath: work.path }));
        expect(el.shadowRoot?.querySelector('calendar-event-editor')).toBeNull();
        expect(window.location.hash).toBe(named(plan));
    });

    it('reads an event saved in place as the calendar has it again', async () => {
        const { el, fetchEvents } = await calendarPage();
        const editor = await editChip(el, 'Review');
        const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: review.path });
        fetchEvents.mockResolvedValue({ events: [{ ...review, summary: 'Quarterly review', etag: 'v2' }, lunch] });
        editor.summary = 'Quarterly review';
        await editor.handleSave();
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.summary === 'Quarterly review', 'the event as stored');
        expect(update).toHaveBeenCalledWith(review.path, expect.objectContaining({ summary: 'Quarterly review', etag: 'v1' }));
        expect(window.location.hash).toBe(named(review));
    });

    it('follows occurrences saved as a series of their own to where they are stored', async () => {
        const { el, fetchEvents } = await calendarPage();
        const editor = await editChip(el, 'Review');
        const split = { ...review, uid: 'review-on', path: '/cal/work/review-on.ics' };
        vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: split.path });
        fetchEvents.mockResolvedValue({ events: [lunch, split] });
        await editor.handleSave();
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.uid === 'review-on', 'the new series');
        expect(window.location.hash).toBe(named(split));
    });

    it('asks before an edit with changes is left, and keeps it, address and all, when asked to', async () => {
        const { el } = await calendarPage();
        const editor = await editChip(el, 'Review');
        editor.summary = 'Quarterly review';
        await editor.updateComplete;
        const answer = async (reply: 'confirm' | 'cancel') => {
            await waitFor(() => !!editor.shadowRoot?.querySelector('ui-confirm.discard'), 'the question');
            shadow(editor, 'ui-confirm.discard').dispatchEvent(new CustomEvent(reply));
            await el.updateComplete;
        };

        chip(el, 'Lunch').click();
        await answer('cancel');
        expect(shadow(el, 'calendar-event-editor')).toBe(editor);
        expect(editor.summary).toBe('Quarterly review');

        // Back, too; kept, the address names the event edited again.
        window.location.hash = '#/calendar/month/2026-09';
        await answer('cancel');
        await waitFor(() => window.location.hash === named(review), 'the address back on the event');
        expect(shadow(el, 'calendar-event-editor')).toBe(editor);

        // Discarded, the event the chip names opens.
        chip(el, 'Lunch').click();
        await answer('confirm');
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.uid === 'lunch', 'lunch open');
    });

    /** Drops `event` on 24 September, as the month view does at the end of a drag. */
    const drop = (el: El, event: EventData) => shadow(el, 'calendar-month-view').dispatchEvent(new CustomEvent('reschedule-event', {
        detail: { event, move: { date: new Date(2026, 8, 24) } }, bubbles: true, composed: true,
    }));
    const onThe24th = { start: '2026-09-24T08:00:00.000Z', end: '2026-09-24T09:00:00.000Z' };

    it('moves a dropped event at once, its times alone, and reads it in the panel where it went', async () => {
        const { el, fetchEvents } = await calendarPage();
        let stored!: () => void;
        const update = vi.spyOn(calendarService, 'updateEvent')
            .mockImplementation(() => new Promise(resolve => { stored = () => resolve({ ok: 'true', path: review.path }); }));
        drop(el, review);
        await waitFor(() => update.mock.calls.length > 0, 'the save');
        expect(update).toHaveBeenCalledWith(review.path, {
            etag: 'v1', resolveFields: ['time'], ...onThe24th, allDay: false,
            recurrenceId: undefined, following: undefined, notify: undefined, lang: 'en',
        });
        // The chip is where it was put down before the save is done, with no editor.
        expect(el.events.find((e: EventData) => e.uid === 'review').start).toBe(onThe24th.start);
        expect(el.shadowRoot?.querySelector('calendar-event-editor')).toBeNull();
        expect(el.shadowRoot?.querySelector('ui-confirm')).toBeNull();

        fetchEvents.mockResolvedValue({ events: [{ ...review, ...onThe24th, etag: 'v2' }, lunch] });
        stored();
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.etag === 'v2', 'the event as stored');
        expect(shadow<El>(el, 'event-panel').event.start).toBe(onThe24th.start);
        expect(window.location.hash).toBe(named(review));
    });

    it('asks a meeting\'s organizer about the guests before a drop moves it', async () => {
        const meeting = { ...review, role: 'organizer' as const, organizer: { email: 'me@example.test' }, attendees: [{ email: 'guest@example.test' }] };
        const { el } = await calendarPage([meeting, lunch]);
        const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: review.path });
        drop(el, meeting);
        await waitFor(() => !!el.shadowRoot?.querySelector('ui-confirm.move-notify'), 'the question');
        expect(shadow(el, 'ui-confirm.move-notify').getAttribute('heading')).toBe('invitations.notifyTitle');
        shadow(el, 'ui-confirm.move-notify').dispatchEvent(new CustomEvent('cancel'));
        await el.updateComplete;
        expect(update).not.toHaveBeenCalled();
        expect(el.events.find((e: EventData) => e.uid === 'review').start).toBe(review.start);

        drop(el, meeting);
        await waitFor(() => !!el.shadowRoot?.querySelector('ui-confirm.move-notify'), 'the question again');
        shadow(el, 'ui-confirm.move-notify').dispatchEvent(new CustomEvent('secondary'));
        await waitFor(() => update.mock.calls.length > 0, 'the save');
        expect(update).toHaveBeenCalledWith(review.path, expect.objectContaining({ resolveFields: ['time'], notify: false }));
    });

    it('says a move was refused for a change made elsewhere, and shows the calendar as stored', async () => {
        const { el, fetchEvents } = await calendarPage();
        const toasts = record<CustomEvent>(window, 'show-toast');
        const update = vi.spyOn(calendarService, 'updateEvent').mockRejectedValue(new HttpStatusError(412, 'changed elsewhere since it was opened'));
        const reads = fetchEvents.mock.calls.length;
        drop(el, review);
        await waitFor(() => toasts.length > 0, 'the refusal');
        expect(update).toHaveBeenCalledTimes(1);
        expect(toasts.map(toast => toast.detail.message)).toEqual(['calendar.moveChangedElsewhere']);
        await waitFor(() => fetchEvents.mock.calls.length > reads, 'the calendar read again');
        await waitFor(() => el.events.find((e: EventData) => e.uid === 'review')?.start === review.start, 'the chip back');
        expect(el.shadowRoot?.querySelector('event-panel')).toBeNull();
    });

    it('leaves an edit with changes before a drop, only once the user agrees', async () => {
        const { el } = await calendarPage();
        const editor = await editChip(el, 'Lunch');
        editor.summary = 'Long lunch';
        await editor.updateComplete;
        const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: review.path });
        const answer = async (reply: 'confirm' | 'cancel') => {
            await waitFor(() => !!editor.shadowRoot?.querySelector('ui-confirm.discard'), 'the question');
            shadow(editor, 'ui-confirm.discard').dispatchEvent(new CustomEvent(reply));
            await el.updateComplete;
        };

        drop(el, review);
        await answer('cancel');
        expect(update).not.toHaveBeenCalled();
        expect(shadow(el, 'calendar-event-editor')).toBe(editor);

        drop(el, review);
        await answer('confirm');
        await waitFor(() => update.mock.calls.length > 0, 'the save');
        await waitFor(() => el.shadowRoot?.querySelector<El>('event-panel')?.event?.uid === 'review', 'the moved event read');
        expect(el.shadowRoot?.querySelector('calendar-event-editor')).toBeNull();
    });

    /** Drops a task's chip on 24 September. */
    const dropTask = (el: El, path: string) => drop(el, el.events.find((e: EventData) => e.task?.path === path));
    const dueRent: TaskData = { ...rent, etag: 'v1', priority: 1, rrule: 'FREQ=MONTHLY', description: 'By transfer' };

    it('moves a dropped task\'s due date at once, the rest of it as read, and reads it in the panel', async () => {
        const { el } = await calendarPage([lunch], [dueRent]);
        let stored!: () => void;
        const saved = { ...dueRent, due: '2026-09-24T00:00:00Z', etag: 'v2' };
        const update = vi.spyOn(tasksService, 'updateTask').mockImplementation(() => new Promise(resolve => { stored = () => resolve(saved); }));
        const updateEvent = vi.spyOn(calendarService, 'updateEvent');
        dropTask(el, rent.path);
        await waitFor(() => update.mock.calls.length > 0, 'the save');
        expect(update).toHaveBeenCalledWith(rent.path, {
            title: 'rent', description: 'By transfer', due: '2026-09-24T00:00:00Z', allDay: true, status: 'needs-action',
            percentComplete: 0, priority: 1, rrule: 'FREQ=MONTHLY', calendarPath: work.path, etag: 'v1', notify: undefined, lang: 'en',
        });
        expect(updateEvent).not.toHaveBeenCalled();
        // The chip is where it was put down before the save is done.
        expect(el.events.find((e: EventData) => e.task)?.start).toBe('2026-09-24T00:00:00Z');

        vi.mocked(tasksService.fetchTasks).mockResolvedValue({ tasks: [saved], calendars: [], failedCalendars: 0 });
        stored();
        await waitFor(() => el.shadowRoot?.querySelector<El>('task-panel')?.task?.etag === 'v2', 'the task as stored');
        expect(shadow<El>(el, 'task-panel').editing).toBe(false);
    });

    it('drops a timed task on the selected calendar day when the device is a day behind', async () => {
        const device = process.env.TZ;
        process.env.TZ = 'UTC';
        try {
            const call = { ...dueRent, due: '2026-09-15T15:30:12Z', allDay: false };
            const { el } = await calendarPage([lunch], [call]);
            el.displayZone = await loadCalendarZone('Asia/Tokyo');
            await el.fetchData();
            const chip = () => el.events.find((e: EventData) => e.task);
            expect(chip().start).toBe('2026-09-16T00:00:00Z');
            const saved = { ...call, due: '2026-09-23T15:30:12.000Z', etag: 'v2' };
            let finish!: () => void;
            const update = vi.spyOn(tasksService, 'updateTask').mockImplementation(() => new Promise(resolve => { finish = () => resolve(saved); }));
            dropTask(el, call.path);
            await waitFor(() => update.mock.calls.length > 0, 'the save');
            expect(update.mock.calls[0][1].due).toBe(saved.due);
            expect(chip().start).toBe('2026-09-24T00:00:00Z');
            vi.mocked(tasksService.fetchTasks).mockResolvedValue({ tasks: [saved], calendars: [], failedCalendars: 0 });
            finish();
            await waitFor(() => el.openTask?.etag === 'v2', 'the saved task');
            expect(chip().start).toBe('2026-09-24T00:00:00Z');
        } finally {
            process.env.TZ = device;
        }
    });

    it('keeps the time a dropped task is due at, across a change of the clocks', async () => {
        const zone = process.env.TZ;
        process.env.TZ = 'Europe/Berlin';
        try {
            // 09:30 in Berlin on 23 October, in summer time, dropped after the clocks went back.
            const call = { ...dueRent, due: '2026-10-23T07:30:00Z', allDay: false };
            const { el } = await calendarPage([lunch], [call]);
            const update = vi.spyOn(tasksService, 'updateTask').mockResolvedValue(call);
            const chip = el.events.find((e: EventData) => e.task);
            shadow(el, 'calendar-month-view').dispatchEvent(new CustomEvent('reschedule-event', {
                detail: { event: chip, move: { date: new Date(2026, 9, 27) } }, bubbles: true, composed: true,
            }));
            await waitFor(() => update.mock.calls.length > 0, 'the save');
            expect(update).toHaveBeenCalledWith(call.path, expect.objectContaining({ due: '2026-10-27T08:30:00.000Z', allDay: false }));
        } finally {
            process.env.TZ = zone;
        }
    });

    it('asks about the people a task is assigned to before a drop moves it', async () => {
        const assigned = { ...dueRent, role: 'organizer' as const, organizer: { email: 'me@example.test' }, attendees: [{ email: 'ada@example.test' }] };
        const { el } = await calendarPage([lunch], [assigned]);
        const update = vi.spyOn(tasksService, 'updateTask').mockResolvedValue(assigned);
        dropTask(el, rent.path);
        await waitFor(() => !!el.shadowRoot?.querySelector('ui-confirm.move-notify'), 'the question');
        expect(shadow(el, 'ui-confirm.move-notify').getAttribute('message')).toBe('tasks.notifyChanges');
        shadow(el, 'ui-confirm.move-notify').dispatchEvent(new CustomEvent('cancel'));
        await el.updateComplete;
        expect(update).not.toHaveBeenCalled();

        dropTask(el, rent.path);
        await waitFor(() => !!el.shadowRoot?.querySelector('ui-confirm.move-notify'), 'the question again');
        shadow(el, 'ui-confirm.move-notify').dispatchEvent(new CustomEvent('secondary'));
        await waitFor(() => update.mock.calls.length > 0, 'the save');
        expect(update).toHaveBeenCalledWith(rent.path, expect.objectContaining({ due: '2026-09-24T00:00:00Z', notify: false }));
    });

    it('says a task\'s move was refused for a change made elsewhere, and puts its chip back', async () => {
        const { el } = await calendarPage([lunch], [dueRent]);
        const toasts = record<CustomEvent>(window, 'show-toast');
        vi.spyOn(tasksService, 'updateTask').mockRejectedValue(new HttpStatusError(412, 'changed elsewhere since it was opened'));
        dropTask(el, rent.path);
        await waitFor(() => toasts.length > 0, 'the refusal');
        expect(toasts.map(toast => toast.detail.message)).toEqual(['tasks.moveChangedElsewhere']);
        await waitFor(() => el.events.find((e: EventData) => e.task)?.start === rent.due, 'the chip back');
        expect(el.shadowRoot?.querySelector('task-panel')).toBeNull();
    });

    it('opens the editor from a link with edit=1, and leaves it as Back drops it', async () => {
        const { el } = await calendarPage();
        window.location.hash = named(review);
        await waitFor(() => !!el.shadowRoot?.querySelector('event-panel'), 'the event');
        window.location.hash = `${named(review)}&edit=1`;
        const editor = await editorIn(el);
        expect(editor.event.uid).toBe('review');

        window.location.hash = named(review);
        await waitFor(() => !el.shadowRoot?.querySelector('calendar-event-editor'), 'the editor left');
        expect(shadow<El>(el, 'event-panel').event.uid).toBe('review');
    });
});
