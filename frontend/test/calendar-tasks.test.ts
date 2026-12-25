/**
 * Tasks on the calendar: which tasks become chips and where, when they are
 * drawn, and what a chip does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import '../../plugins/caldav/frontend/calendar-month-view';
import '../../plugins/caldav/frontend/calendar-time-grid';
import '../../plugins/caldav/frontend/calendar-list-view';
import { calendarService, taskChips } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService, type TaskData } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, mount, record, shadow, shadowAll } from './helpers/dom';
import { paintOf } from './helpers/styles';

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key, getLanguage: () => 'en' };

const task = (title: string, fields: Partial<TaskData> = {}): TaskData => ({
    uid: title, title, allDay: false, status: 'needs-action', path: `/cal/work/${title}.ics`, calendarPath: '/cal/work/', ...fields,
});

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.clear();
});

afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
    localStorage.clear();
});

describe('task chips', () => {
    it('puts each open task that has a due date on that date, in the all-day row', () => {
        const chips = taskChips([
            task('rent', { due: '2026-10-31T00:00:00Z', allDay: true }),
            task('call', { due: new Date(2026, 8, 30, 23, 30).toISOString() }),
            task('whenever'),
            task('done', { due: '2026-10-01T00:00:00Z', allDay: true, status: 'completed' }),
            task('dropped', { due: '2026-10-01T00:00:00Z', allDay: true, status: 'cancelled' }),
        ]);
        expect(chips.map(chip => [chip.summary, chip.start, chip.end, chip.allDay, chip.task?.title])).toEqual([
            ['rent', '2026-10-31T00:00:00Z', '2026-11-01T00:00:00Z', true, 'rent'],
            ['call', '2026-09-30T00:00:00Z', '2026-10-01T00:00:00Z', true, 'call'],
        ]);
    });
});

describe('the calendar page', () => {
    const calendars = [
        { name: 'Work', description: '', path: '/cal/work/', components: ['VEVENT', 'VTODO'] },
        { name: 'Reminders', description: '', path: '/cal/reminders/', components: ['VTODO'] },
        { name: 'Meetings', description: '', path: '/cal/meetings/', components: ['VEVENT'] },
    ];
    const rent = task('rent', { due: '2026-09-15T00:00:00Z', allDay: true });
    const passport = task('passport', {
        due: '2026-09-16T00:00:00Z', allDay: true, calendarPath: '/cal/reminders/', path: '/cal/reminders/passport.ics',
    });

    async function calendarPage(tasks: TaskData[] = [rent, passport], props: Record<string, unknown> = {}) {
        vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars });
        const events = vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
        const fetchTasks = vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks, calendars: [], failedCalendars: 0 });
        window.location.hash = '#/calendar/month/2026-09';
        const el = await mount<El>('calendar-page', { i18nStore, ...props });
        await vi.waitFor(() => expect(el.loading).toBe(false));
        return { el, events, fetchTasks };
    }

    const shown = (el: El) => el.events.filter((event: any) => el.isShown(event)).map((event: any) => event.summary);

    it('warns when some event calendars could not be read', async () => {
        const { el, events } = await calendarPage();
        events.mockResolvedValueOnce({ events: [], failedCalendars: 1 });
        const toasts = record<CustomEvent>(window, 'show-toast');
        await el.fetchData();
        expect(toasts.map(t => t.detail.message)).toContain('calendar.someCalendarsFailed');
    });

    it('draws the open tasks, and asks only for open ones', async () => {
        const { el, fetchTasks } = await calendarPage();
        expect(fetchTasks).toHaveBeenCalledWith('active');
        expect(shown(el)).toEqual(['rent', 'passport']);
    });

    it('includes only dated, completed tasks alongside open work when enabled, and remembers the choice', async () => {
        const done = { ...rent, status: 'completed' as const };
        const tasks = [done, passport, task('cancelled', { due: rent.due, status: 'cancelled' }), task('undated', { status: 'completed' })];
        const { el, fetchTasks } = await calendarPage(tasks);
        expect(shown(el)).toEqual(['passport']);

        const group = shadow(el, '[role="group"]');
        expect(group.getAttribute('aria-label')).toBe('tasks.title');
        const completed = shadow<HTMLInputElement>(el, '.completed-toggle input[type=checkbox]');
        expect(completed.checked).toBe(false);
        expect(paintOf(shadow(el, '.tasks-toggle .calendar-checkbox'), 'flex')).toBe('0 0 auto');
        completed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(shown(el)).toEqual(['rent', 'passport']));
        expect(completed.checked).toBe(true);
        expect(fetchTasks).toHaveBeenLastCalledWith(undefined);
        el.toggleCalendar('/cal/work/');
        expect(shown(el)).toEqual(['passport']);

        cleanup();
        const again = await calendarPage(tasks);
        expect(shown(again.el)).toEqual(['rent', 'passport']);
        const againCompleted = shadow<HTMLInputElement>(again.el, '.completed-toggle input[type=checkbox]');
        expect(againCompleted.checked).toBe(true);
        againCompleted.click();
        expect(shown(again.el)).toEqual(['passport']);
        await vi.waitFor(() => expect(again.fetchTasks).toHaveBeenLastCalledWith('active'));
    });

    it('hides a task with its calendar, while a task-only list follows the Tasks switch alone', async () => {
        const { el } = await calendarPage();
        el.toggleCalendar('/cal/work/');
        expect(shown(el)).toEqual(['passport']);
    });

    it('neither draws nor loads tasks once switched off, and remembers that', async () => {
        const { el, fetchTasks } = await calendarPage();
        fetchTasks.mockClear();

        shadow(el, '.tasks-toggle').click();
        // At once, not only when the calendar has been read again.
        expect(shown(el)).toEqual([]);
        await vi.waitFor(() => expect(el.loading).toBe(false));

        expect(shown(el)).toEqual([]);
        expect(fetchTasks).not.toHaveBeenCalled();
        expect(localStorage.getItem('alps.calendar.showTasks')).toBe('false');

        cleanup();
        const again = await calendarPage();
        expect(again.fetchTasks).not.toHaveBeenCalled();
    });

    it('keeps the events on screen when the tasks fail to load, and says it was the tasks', async () => {
        vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars });
        vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({
            events: [{ uid: 'standup', summary: 'Standup', start: '2026-09-14T09:00:00Z', end: '2026-09-14T10:00:00Z', path: '/cal/work/standup.ics', calendarPath: '/cal/work/' }],
        });
        vi.spyOn(tasksService, 'fetchTasks').mockRejectedValue(new Error('offline'));
        const toasts = record<CustomEvent>(window, 'show-toast');
        window.location.hash = '#/calendar/month/2026-09';

        const el = await mount<El>('calendar-page', { i18nStore });
        await vi.waitFor(() => expect(el.loading).toBe(false));

        expect(shown(el)).toEqual(['Standup']);
        expect(toasts.map(toast => toast.detail.message)).toEqual(['tasks.loadFailed']);
    });

    async function openChip(el: El, title: string): Promise<El> {
        const chip = el.events.find((event: any) => event.task?.title === title);
        shadow(el, '.calendar-body').dispatchEvent(new CustomEvent('open-task', { detail: { task: chip.task }, bubbles: true, composed: true }));
        await vi.waitFor(() => expect(el.openTask?.title).toBe(title));
        await el.updateComplete;
        return shadow<El>(el, 'task-panel');
    }

    it('opens a chip in the task panel to be read, in its list colour, and deletes it from there as a task', async () => {
        const { el } = await calendarPage();
        const panel = await openChip(el, 'rent');
        expect([panel.task.path, panel.editing, !!el.shadowRoot?.querySelector('calendar-event-editor'), panel.task.color]).toEqual([rent.path, false, false, el.events.find((e: any) => e.task?.title === 'rent').color]);
        expect(panel.lists.map((list: { path: string }) => list.path)).toEqual(['/cal/work/', '/cal/reminders/']);
        expect(shadowAll(el, '.layout.panel-open')).toHaveLength(1);

        panel.dispatchEvent(new CustomEvent('delete', { detail: { task: rent } }));
        expect(el.eventToDelete.task).toEqual(rent);

        const deleteTask = vi.spyOn(tasksService, 'deleteTask').mockResolvedValue({});
        const deleteEvent = vi.spyOn(calendarService, 'deleteEvent');
        await el._executeDeleteEvent();
        expect(deleteTask).toHaveBeenCalledWith(rent.path, { notify: true, lang: 'en' });
        expect(deleteEvent).not.toHaveBeenCalled();
        expect(el.openTask).toBeUndefined();
    });

    it('edits from the pen, back to reading on Cancel, and reads the calendar again once saved', async () => {
        const { el, events, fetchTasks } = await calendarPage();
        const panel = await openChip(el, 'rent');

        panel.dispatchEvent(new CustomEvent('edit'));
        await el.updateComplete;
        expect(panel.editing).toBe(true);
        panel.dispatchEvent(new CustomEvent('cancel-edit'));
        await el.updateComplete;
        expect([el.openTask?.title, panel.editing]).toEqual(['rent', false]);

        panel.dispatchEvent(new CustomEvent('edit'));
        const before = events.mock.calls.length;
        const stored = { ...rent, title: 'Pay the rent', etag: 'v2' };
        fetchTasks.mockResolvedValue({ tasks: [stored, passport], calendars: [], failedCalendars: 0 });
        panel.dispatchEvent(new CustomEvent('saved', { detail: { task: stored, created: false } }));
        await vi.waitFor(() => expect(events.mock.calls.length).toBe(before + 1));
        expect([el.openTask?.title, el.taskPanelEditing]).toEqual(['Pay the rent', false]);

        panel.dispatchEvent(new CustomEvent('close'));
        expect(el.openTask).toBeUndefined();
    });

    it.each([
        ['/cal/reminders/', '/cal/reminders/'],
        ['/cal/meetings/', '/cal/work/'],
        ['', '/cal/work/'],
    ])('starts a new task in the default calendar, or in the first list when that takes no tasks: %s', async (preferred, expected) => {
        const settingsStore = Object.assign(new EventTarget(), {
            getState: () => ({ defaultEventCalendar: preferred, calendarOrder: [] }), updateSettings: vi.fn(),
        });
        const { el } = await calendarPage([], { settingsStore });
        await el.openNewItem({ date: new Date(2026, 8, 16), allDay: true }, 'task');
        await el.updateComplete;
        expect(shadow<El>(el, 'task-panel').calendarPath).toBe(expected);
    });

    it('completes a task from Agenda without opening the panel and refreshes the list', async () => {
        const { el, fetchTasks } = await calendarPage([rent]);
        const complete = vi.spyOn(tasksService, 'completeTask').mockResolvedValue({ ...rent, status: 'completed' });
        el.viewMode = 'agenda';
        el.currentDate = new Date(2026, 8, 15);
        await el.updateComplete;
        const list = shadow<El>(el, 'calendar-list-view');
        await list.updateComplete;
        fetchTasks.mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
        shadow(list, 'alps-round-checkbox').click();
        await vi.waitFor(() => expect(list.events).toHaveLength(0));
        expect(complete).toHaveBeenCalledWith(rent.path, true, 'en');
        expect(el.openTask).toBeUndefined();
    });

    it('ticks off a task from its panel, shows it done there, then reads the calendar again', async () => {
        const { el, events, fetchTasks } = await calendarPage();
        const complete = vi.spyOn(tasksService, 'completeTask').mockResolvedValue({ ...rent, status: 'completed' });
        const panel = await openChip(el, 'rent');
        fetchTasks.mockResolvedValue({ tasks: [passport], calendars: [], failedCalendars: 0 });
        const before = events.mock.calls.length;

        panel.dispatchEvent(new CustomEvent('toggle-complete', { detail: { task: rent, done: true } }));

        await vi.waitFor(() => expect(events.mock.calls.length).toBe(before + 1));
        expect(complete).toHaveBeenCalledWith(rent.path, true, 'en');
        // Done, its chip is gone, and the panel keeps the task as stored.
        expect(el.events.some((e: any) => e.task?.title === 'rent')).toBe(false);
        expect(el.openTask?.status).toBe('completed');
    });
});

describe('a task chip', () => {
    const [chip] = taskChips([task('rent', { due: '2026-09-15T00:00:00Z', allDay: true, description: 'The standing order failed' })]);

    it('opens the task, and an event, in the page\'s panel from the month, the grids and the list', async () => {
        const offsite = {
            uid: 'offsite', summary: 'Offsite', start: '2026-09-15T00:00:00Z', end: '2026-09-16T00:00:00Z', allDay: true,
            path: '/cal/work/offsite.ics', calendarPath: '/cal/work/', color: '#2563eb',
        };
        const events = [offsite, { ...chip, color: '#16a34a' }];
        const views = [
            await mount<El>('calendar-month-view', { i18nStore, date: new Date(2026, 8, 1), events }),
            await mount<El>('calendar-time-grid', { i18nStore, days: [new Date(2026, 8, 15)], events }),
            await mount<El>('calendar-list-view', { i18nStore, events }),
        ];
        for (const view of views) {
            const opened = record<CustomEvent>(view, 'open-task');
            const openedEvents = record<CustomEvent>(view, 'open-event');
            const creates = record(view, 'create-event');
            const items = shadowAll(view, '.event-chip, .event-item');
            items.find(button => button.textContent?.includes('rent'))!.click();
            expect(opened.map(e => e.detail.task.description)).toEqual(['The standing order failed']);
            expect(openedEvents).toHaveLength(0);
            items.find(button => button.textContent?.includes('Offsite'))!.click();
            expect(openedEvents.map(e => e.detail.event.uid)).toEqual(['offsite']);
            expect(opened).toHaveLength(1);
            expect(creates).toHaveLength(0);
        }
    });

    it('is drawn apart from an all-day event, in the month and in the day and week grids', async () => {
        const offsite = {
            uid: 'offsite', summary: 'Offsite', start: '2026-09-15T00:00:00Z', end: '2026-09-16T00:00:00Z', allDay: true,
            path: '/cal/work/offsite.ics', calendarPath: '/cal/work/', color: '#2563eb',
        };
        const events = [offsite, { ...chip, color: '#16a34a' }];
        const month = await mount<El>('calendar-month-view', { i18nStore, date: new Date(2026, 8, 1), events });
        const grid = await mount<El>('calendar-time-grid', { i18nStore, days: [new Date(2026, 8, 15)], events });

        for (const el of [month, grid]) {
            const chips = shadowAll(el, '.event-chip');
            const tasks = chips.filter(c => c.classList.contains('task'));
            expect(chips).toHaveLength(2);
            expect(tasks).toHaveLength(1);
            expect(tasks[0].querySelector('svg') ?? tasks[0].querySelector('calendar-event-state')?.shadowRoot?.querySelector('svg')).toBeTruthy();
            // Outlined in its list's colour, on the page's background.
            expect(paintOf(tasks[0], 'border')).toBe('1px solid #16a34a');
            expect(paintOf(tasks[0], 'background-color')).toBe('#ffffff');
        }
    });

    const [doneChip] = taskChips([task('done', { due: chip.start, allDay: true, status: 'completed' })], { includeCompleted: true });

    it('uses the same SVG check for open and completed tasks in Month and the time grids', async () => {
        const events = [chip, doneChip];
        const month = await mount<El>('calendar-month-view', { i18nStore, date: new Date(2026, 8, 1), events });
        const grid = await mount<El>('calendar-time-grid', { i18nStore, days: [new Date(2026, 8, 15)], events });

        for (const view of [month, grid]) {
            const checks = shadowAll(view, '.event-chip.task').map(item => {
                const use = item.querySelector('svg use') ?? item.querySelector('calendar-event-state')?.shadowRoot?.querySelector('svg use');
                return use?.getAttribute('href')?.split('#').pop();
            });
            expect(checks).toEqual(['check', 'check']);
            expect(shadowAll(view, '.event-chip.task.completed')).toHaveLength(1);
        }
    });

    it('offers a separate checkbox to complete or reopen each writable task in Agenda', async () => {
        const locked = { ...chip, task: { ...chip.task!, readOnly: true } };
        const list = await mount<El>('calendar-list-view', { i18nStore, events: [chip, doneChip, locked] });
        const opened = record(list, 'open-task');
        const toggles = record<CustomEvent>(list, 'toggle-complete');
        const boxes = shadowAll<El>(list, 'alps-round-checkbox');
        expect(boxes.map(box => box.checked)).toEqual([false, true, false]);
        expect(shadowAll(list, '.event-item.completed')).toHaveLength(1);
        for (const box of boxes) {
            expect(box.closest('button')).toBeNull();
            shadow(box, 'button').click();
        }
        expect(toggles.map(e => e.detail)).toEqual([{ task: chip.task, done: true }, { task: doneChip.task, done: false }]);
        expect(opened).toHaveLength(0);
    });
});
