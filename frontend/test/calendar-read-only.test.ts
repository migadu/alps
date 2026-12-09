import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-invitation-banner';
import '../../plugins/caldav/frontend/calendar-page';
import '../../plugins/caldav/frontend/tasks-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { invitationService, type InvitationView } from '../../plugins/caldav/frontend/invitation-service';
import { tasksService, type TaskData } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, mount, record, shadow, shadowAll, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;
const i18nStore = { t: (key: string) => key, getLanguage: () => 'en' };
const shared = { name: 'Shared', description: '', path: '/cal/shared/', readOnly: true };
const home = { name: 'Home', description: '', path: '/cal/home/' };
const work = { name: 'Work', description: '', path: '/cal/work/', readOnly: false };
const roTask: TaskData = {
    uid: 'work', title: 'Read these notes', description: 'The task can still be viewed.',
    allDay: true, status: 'needs-action', path: '/cal/shared/work.ics', calendarPath: shared.path,
    readOnly: true,
};

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.location.hash = '';
});

describe('read-only calendar actions', () => {
    it('offers only writable event destinations, including when a server omits the flag', async () => {
        const el = await mount<El>('calendar-event-modal', { i18nStore, open: true, calendars: [shared, home, work] });
        const picker = shadow<El>(el, 'alps-select');
        await picker.updateComplete;
        const select = picker.shadowRoot!.querySelector('select')!;
        expect(select.value).toBe(home.path);
        expect(Array.from(select.options, option => option.value)).toEqual([home.path, work.path]);
    });

    it('shows the event and the RSVP status without edit, delete or RSVP actions', async () => {
        const el = await mount<El>('calendar-event-preview', { i18nStore, event: {
            uid: 'meeting', summary: 'Shared meeting', start: '2099-09-16T08:00:00Z', end: '2099-09-16T09:00:00Z',
            calendarPath: shared.path, path: '/cal/shared/meeting.ics', role: 'attendee', status: 'accepted',
            organizer: { email: 'grace@example.test' }, readOnly: true,
        } });
        expect(shadow(el, '.title').textContent).toBe('Shared meeting');
        expect(shadowAll(el, '.edit-btn, .delete-btn, .answers')).toHaveLength(0);
        expect(shadow(el, '.answer-status').textContent).toBe('invitations.statuses.accepted');
    });

    it('keeps a read-only collection visible without calendar writes or Add Event', async () => {
        window.location.hash = '#/calendar/month/2026-09';
        vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [shared] });
        vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
        vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
        const el = await mount<El>('calendar-page', { i18nStore });
        await waitFor(() => !el.loading, 'the calendar listing');
        expect(shadow(el, '.calendar-item .calendar-control').getAttribute('aria-checked')).toBe('true');
        const actions = shadowAll<HTMLButtonElement>(el, '.calendar-item:not(.tasks-toggle) alps-popup .dropdown-item');
        expect(actions.map(button => button.textContent?.trim())).toEqual(['calendar.exportCalendar', 'calendar.storage.title']);
        expect(shadow<El>(el, 'alps-create-button').disabled).toBe(true);

        shadow(el, 'calendar-month-view').dispatchEvent(new CustomEvent('delete-event', {
            detail: {
                event: {
                    uid: 'meeting', summary: 'Shared meeting', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
                    calendarPath: shared.path, path: '/cal/shared/meeting.ics', readOnly: true,
                },
            },
        }));
        await el.updateComplete;
        expect(shadowAll(el, 'ui-confirm')).toHaveLength(0);
    });

    it('omits grid creation controls on read-only calendars while keeping compact month agenda links', async () => {
        const events = [{
            uid: 'ro-1', summary: 'Read-only event', start: '2026-09-16T09:00:00Z', end: '2026-09-16T10:00:00Z',
            calendarPath: shared.path, path: '/cal/shared/ro-1.ics', readOnly: true,
        }];
        const month = await mount<El>('calendar-month-view', {
            i18nStore, date: new Date(2026, 8, 16), events, createAllowed: false, compact: true,
        });
        await month.updateComplete;
        expect(shadowAll(month, 'button.date-number')).toHaveLength(0);
        expect(shadowAll(month, 'span.date-number').length).toBeGreaterThan(0);
        expect(shadowAll(month, 'button.day-count')).toHaveLength(1);

        const grid = await mount<El>('calendar-time-grid', {
            i18nStore, days: [new Date(2026, 8, 16)], events, createAllowed: false,
        });
        await grid.updateComplete;
        expect(shadowAll(grid, '.all-day-create')).toHaveLength(0);
        expect(shadowAll(grid, '.time-slot-grid')).toHaveLength(0);
    });
});

describe('read-only task actions', () => {
    it('does not offer a read-only list as a destination, even when it is selected in Tasks', async () => {
        const el = await mount<El>('task-panel', {
            i18nStore, editing: true, lists: [shared, home, work], defaultList: shared.path,
        });
        const picker = shadow<El>(el, 'alps-select.list-select');
        await picker.updateComplete;
        const select = picker.shadowRoot!.querySelector('select')!;
        expect(select.value).toBe(home.path);
        expect(Array.from(select.options, option => option.value)).toEqual([home.path, work.path]);
    });

    it('allows viewing a read-only task but blocks completion, edit and delete', async () => {
        const completion = vi.spyOn(tasksService, 'completeTask');
        const edit = vi.spyOn(tasksService, 'updateTask');
        const remove = vi.spyOn(tasksService, 'deleteTask');
        vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [roTask], calendars: [shared], failedCalendars: 0 });
        window.location.hash = '#/tasks/all';
        const page = await mount<El>('tasks-page', { i18nStore });
        await waitFor(() => !page.loading, 'the task listing');
        const list = shadow<El>(page, 'tasks-list');
        await list.updateComplete;
        expect(shadow<HTMLButtonElement>(list, '.check').disabled).toBe(true);
        const ticks = record<CustomEvent>(list, 'toggle-complete');
        const scroll = shadow(list, '.scroll');
        scroll.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        scroll.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        expect(ticks).toHaveLength(0);
        expect(completion).not.toHaveBeenCalled();

        shadow(list, '.row .title').click();
        await waitFor(() => !!page.shadowRoot?.querySelector('task-panel'), 'the task panel');
        const panel = shadow<El>(page, 'task-panel');
        await panel.updateComplete;
        const details = shadow<El>(panel, 'task-details');
        await details.updateComplete;
        expect(shadow(details, 'h2').textContent?.trim()).toBe(roTask.title);
        expect(shadow(details, '.notes').textContent).toBe(roTask.description);
        expect(shadowAll(details, '.read-only')).toHaveLength(1);
        expect(shadow<HTMLButtonElement>(details, '.check').disabled).toBe(true);
        expect(shadowAll(panel, '.edit-btn, .delete-btn')).toHaveLength(0);

        // Even when asked to, the panel offers no form for it.
        panel.editing = true;
        await panel.updateComplete;
        expect(shadowAll(panel, 'alps-input, textarea, .save, .delete')).toHaveLength(0);
        expect(edit).not.toHaveBeenCalled();
        expect(remove).not.toHaveBeenCalled();
    });
});

it('does not answer or auto-apply a mailed invitation with a read-only copy', async () => {
    const apply = vi.spyOn(invitationService, 'apply').mockResolvedValue({ sent: false });
    const view: InvitationView = {
        method: 'request', kind: 'event', uid: 'meeting', summary: 'A meeting in Shared', allDay: false,
        attendees: [], me: 'ada@example.test', copy: { path: '/cal/shared/meeting.ics', calendarPath: shared.path },
        state: 'update', autoApply: true, senderVerified: true, ended: false, scheduling: 'email', clashes: [], calendars: [shared, home],
    };
    vi.spyOn(invitationService, 'fetchInvitation').mockResolvedValue(view);
    const el = await mount<El>('calendar-invitation-banner', { i18nStore, mailbox: 'INBOX', uid: '42' });
    await waitFor(() => !!el.view, 'the invitation');
    await el.updateComplete;
    expect(shadow(el, '.title').textContent).toBe('A meeting in Shared');
    expect(shadowAll(el, '.answer-accepted, .answer-tentative, .answer-declined, .apply')).toHaveLength(0);
    expect(apply).not.toHaveBeenCalled();
});
