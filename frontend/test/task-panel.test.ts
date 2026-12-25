/**
 * A task opened beside its list: read first, with the bin, the pen and the
 * box that ticks it off, then edited in a form that Save or Cancel ends, and
 * that asks before unsaved changes are let go. The Tasks page keeps which task
 * the panel holds.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/task-panel';
import '../../plugins/caldav/frontend/tasks-page';
import { tasksService, type TaskData } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, installDialogSupport, mount, record, shadow, shadowAll, waitFor } from './helpers/dom';
import { anyEditKept } from '../src/utils/kept-edits';

type El = HTMLElement & Record<string, any>;

const i18nStore = {
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
    getLanguage: () => 'en',
    getIntlLanguage: () => 'en',
};
const lists = [
    { name: 'Work', description: '', path: '/cal/work/', color: '#16a34a' },
    { name: 'Home', description: '', path: '/cal/home/' },
];
const task = (title: string, fields: Partial<TaskData> = {}): TaskData => ({
    uid: title, title, allDay: true, status: 'needs-action', path: `/cal/work/${title}.ics`, calendarPath: '/cal/work/', etag: `${title}-v1`, ...fields,
});
const report = task('report', {
    due: '2026-10-01T00:00:00Z', priority: 1, rrule: 'FREQ=WEEKLY', status: 'in-process', percentComplete: 40,
    description: 'Figures first\nthen the summary', reminders: [{ index: 0, amount: 1, unit: 'day', when: 'before-end' }],
});

const panel = (props: Record<string, unknown> = {}) => mount<El>('task-panel', { i18nStore, lists, task: report, ...props });

/** The buttons the panel puts in its frame's toolbar and foot, by slot. */
const slotted = (el: El) => [...shadow<El>(el, 'alps-detail-panel').children]
    .filter(node => node.getAttribute('slot'))
    .map(node => [node.getAttribute('slot'), node.getAttribute('icon') ?? node.className]);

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

describe('the task panel, reading', () => {
    it('shows the task with its list and each detail it has, the bin, the pen and close', async () => {
        const el = await panel();
        expect(slotted(el)).toEqual([['actions', 'trash'], ['end', 'pen'], ['end', 'x']]);
        expect(shadowAll(el, 'alps-input, textarea')).toEqual([]);

        const details = shadow<El>(el, 'task-details');
        await details.updateComplete;
        expect(shadow(details, 'h2').textContent?.trim()).toBe('report');
        expect(shadow(details, '.list').textContent?.trim()).toBe('Work');
        const groups = shadowAll(details, '.detail-group').map(group => [
            group.querySelector('.group-label')?.textContent, group.querySelector('.group-value')?.textContent?.trim(),
        ]);
        expect(groups).toEqual([
            ['tasks.due', new Date(2026, 9, 1).toLocaleDateString('en', { dateStyle: 'full' })],
            ['tasks.repeat', 'calendar.repeatWeekly'],
            ['tasks.priority', 'tasks.priorities.high'],
            ['tasks.status', 'tasks.statuses.inProcess · 40%'],
            ['calendar.reminders.title', 'calendar.reminders.presetBeforeDue {"duration":"1 day"}'],
            ['tasks.notes', 'Figures first\nthen the summary'],
        ]);
    });

    it('leaves out what a task does not have, and flags one overdue', async () => {
        const el = await panel({ task: task('bare') });
        const details = shadow<El>(el, 'task-details');
        await details.updateComplete;
        expect(shadowAll(details, '.detail-group')).toEqual([]);

        details.task = task('late', { due: '2026-09-01T00:00:00Z' });
        details.now = new Date(2026, 8, 14);
        await details.updateComplete;
        expect(shadowAll(details, '.group-value.overdue')).toHaveLength(1);
    });

    it('is a region named for the task, or New Task', async () => {
        const el = await panel();
        expect([el.getAttribute('role'), el.getAttribute('aria-label')]).toEqual(['region', 'report']);
        el.task = undefined;
        el.editing = true;
        await el.updateComplete;
        expect(el.getAttribute('aria-label')).toBe('tasks.newTask');
    });

    it('sends edit from the pen, close from close, and delete from the bin', async () => {
        const el = await panel();
        const edits = record(el, 'edit');
        const closes = record(el, 'close');
        const deletes = record<CustomEvent>(el, 'delete');
        shadow<El>(el, '.edit-btn').click();
        shadow<El>(el, '.close-btn').click();
        shadow<El>(el, '.delete-btn').click();
        await waitFor(() => closes.length === 1, 'the close');
        expect([edits.length, deletes.map(e => e.detail.task.title)]).toEqual([1, ['report']]);
    });

    it('ticks the task off from its box, which waits while a tick is on its way', async () => {
        const el = await panel();
        const ticks = record<CustomEvent>(el, 'toggle-complete');
        const details = shadow<El>(el, 'task-details');
        await details.updateComplete;
        shadow<HTMLButtonElement>(details, '.check').click();
        expect(ticks.map(e => [e.detail.task.title, e.detail.done])).toEqual([['report', true]]);

        el.pending = true;
        await el.updateComplete;
        await details.updateComplete;
        expect(shadow<HTMLButtonElement>(details, '.check').disabled).toBe(true);
    });

    it('offers nothing to change a read-only task, not even when asked to edit it', async () => {
        const el = await panel({ task: { ...report, readOnly: true }, editing: true });
        expect(slotted(el)).toEqual([['end', 'x']]);
        const details = shadow<El>(el, 'task-details');
        await details.updateComplete;
        expect(shadow<HTMLButtonElement>(details, '.check').disabled).toBe(true);
        expect(shadowAll(details, '.read-only')).toHaveLength(1);
    });
});

describe('the task panel, editing', () => {
    it('holds the form, Cancel and Save alone at its foot in place of the close button, and starts in the title', async () => {
        const el = await panel({ editing: true });
        expect(slotted(el)).toEqual([['actions', 'heading'], ['footer', 'actions']]);
        expect(shadowAll(el, '.close-btn')).toEqual([]);
        expect(shadow(el, '.heading').textContent).toBe('tasks.editTask');
        // The bin deletes a task while it is read; the editor has no Delete.
        expect(shadowAll(el, '.actions alps-button').map(button => button.className)).toEqual(['cancel', 'save']);
        await waitFor(() => el.shadowRoot?.activeElement?.id === 'task-title', 'the title focused');
    });

    it('says beside the title why a task without one is not saved', async () => {
        const create = vi.spyOn(tasksService, 'createTask');
        const el = await panel({ task: undefined, editing: true });
        const title = shadow<El>(el, '#task-title');
        expect([shadow<El>(el, '.save').disabled, title.required, title.errorMessage]).toEqual([false, true, undefined]);

        shadow<El>(el, '.save').click();
        await el.updateComplete;
        expect([create.mock.calls.length, title.errorMessage]).toEqual([0, 'tasks.titleRequired']);
        expect(el.shadowRoot?.activeElement?.id).toBe('task-title');

        const input = shadow<HTMLInputElement>(title, 'input');
        input.value = 'Milk';
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await el.updateComplete;
        expect([el.title, title.errorMessage]).toEqual(['Milk', undefined]);
        create.mockRestore();
    });

    it('keeps the focus on Save while it saves, and takes no second press', async () => {
        let finish!: (task: TaskData) => void;
        const update = vi.spyOn(tasksService, 'updateTask').mockReturnValue(new Promise(resolve => { finish = resolve; }));
        const el = await panel({ editing: true });
        el.title = 'Quarterly report';
        await el.updateComplete;
        const save = shadow<El>(el, '.save');
        await save.updateComplete;
        const button = shadow<HTMLButtonElement>(save, 'button');
        button.focus();
        save.click();
        await el.updateComplete;
        await save.updateComplete;
        expect([el.saving, save.busy, button.disabled, button.getAttribute('aria-disabled')]).toEqual([true, true, false, 'true']);
        expect(save.shadowRoot!.activeElement).toBe(button);
        save.click();
        expect(update).toHaveBeenCalledTimes(1);

        finish({ ...report, title: 'Quarterly report' });
        await waitFor(() => !el.saving, 'the save');
        update.mockRestore();
    });

    it('leaves an unchanged edit at once', async () => {
        const el = await panel({ editing: true });
        const cancels = record(el, 'cancel-edit');
        shadow<El>(el, '.cancel').click();
        await waitFor(() => cancels.length === 1, 'the cancel');
        expect(shadowAll(el, 'ui-confirm')).toEqual([]);
    });

    it('asks before discarding a change, and keeps editing when told to', async () => {
        const el = await panel({ editing: true });
        const cancels = record(el, 'cancel-edit');
        el.title = 'Quarterly report';
        await el.updateComplete;
        expect(el.dirty).toBe(true);

        shadow<El>(el, '.cancel').click();
        await el.updateComplete;
        const ask = shadow<El>(el, 'ui-confirm.discard');
        expect([ask.getAttribute('heading'), ask.confirmText, ask.cancelText]).toEqual(['tasks.discardTitle', 'tasks.discard', 'tasks.keepEditing']);
        ask.dispatchEvent(new CustomEvent('cancel'));
        await el.updateComplete;
        expect([cancels.length, shadowAll(el, 'ui-confirm').length, el.title]).toEqual([0, 0, 'Quarterly report']);

        shadow<El>(el, '.cancel').click();
        await el.updateComplete;
        shadow<El>(el, 'ui-confirm.discard').dispatchEvent(new CustomEvent('confirm'));
        await waitFor(() => cancels.length === 1, 'the cancel');
    });

    it('asks the page the same before it leaves the task', async () => {
        const el = await panel({ editing: true });
        expect(await el.confirmLeave()).toBe(true);
        el.description = 'More';
        await el.updateComplete;

        const kept = el.confirmLeave();
        await el.updateComplete;
        shadow<El>(el, 'ui-confirm.discard').dispatchEvent(new CustomEvent('cancel'));
        expect(await kept).toBe(false);

        const leaving = el.confirmLeave();
        await el.updateComplete;
        shadow<El>(el, 'ui-confirm.discard').dispatchEvent(new CustomEvent('confirm'));
        expect(await leaving).toBe(true);
    });

    it('steps back on Escape: out of the edit, as Cancel does, then out of the panel', async () => {
        const el = await panel({ editing: true });
        const cancels = record(el, 'cancel-edit');
        const closes = record(el, 'close');
        const escape = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        escape();
        await waitFor(() => cancels.length === 1, 'the edit left');
        el.editing = false;
        await el.updateComplete;
        escape();
        await waitFor(() => closes.length === 1, 'the close');

        // Unsaved changes are asked about first.
        el.editing = true;
        await el.updateComplete;
        el.description = 'More';
        await el.updateComplete;
        escape();
        await waitFor(() => !!el.shadowRoot?.querySelector('ui-confirm.discard'), 'the question');
        expect(cancels).toHaveLength(1);
        shadow<El>(el, 'ui-confirm.discard').dispatchEvent(new CustomEvent('confirm'));
        await waitFor(() => cancels.length === 2, 'the edit left');
        expect(closes).toHaveLength(1);
    });

    it('holds automatic reloads back, and has the browser ask before the tab goes, while an edit is unsaved', async () => {
        const unload = () => {
            const event = new Event('beforeunload', { cancelable: true });
            window.dispatchEvent(event);
            return event.defaultPrevented;
        };
        const el = await panel({ editing: true });
        expect([anyEditKept(), unload()]).toEqual([false, false]);
        el.title = 'Quarterly report';
        await el.updateComplete;
        expect([anyEditKept(), unload()]).toEqual([true, true]);
        shadow<El>(el, '.cancel').click();
        await el.updateComplete;
        shadow<El>(el, 'ui-confirm.discard').dispatchEvent(new CustomEvent('confirm'));
        await waitFor(() => !el.askDiscard, 'the answer');
        el.editing = false;
        await el.updateComplete;
        expect([anyEditKept(), unload()]).toEqual([false, false]);

        // The session's end takes its edits with it.
        el.editing = true;
        await el.updateComplete;
        el.title = 'Quarterly report';
        await el.updateComplete;
        expect(anyEditKept()).toBe(true);
        window.dispatchEvent(new Event('session-cleared'));
        expect([anyEditKept(), unload()]).toEqual([false, false]);
    });

    it('hands the focus to the pen when the edit ends with the focus in it, and leaves it alone elsewhere', async () => {
        const el = await panel({ editing: true });
        await waitFor(() => el.shadowRoot?.activeElement?.id === 'task-title', 'the title focused');
        // As the page does on Cancel or a save.
        el.editing = false;
        await el.updateComplete;
        const pen = shadow<El>(el, '.edit-btn');
        await waitFor(() => pen.shadowRoot?.activeElement?.localName === 'button', 'the pen focused');

        el.editing = true;
        await el.updateComplete;
        await waitFor(() => el.shadowRoot?.activeElement?.id === 'task-title', 'the title focused');
        const list = document.body.appendChild(document.createElement('button'));
        list.focus();
        el.editing = false;
        await el.updateComplete;
        await new Promise(resolve => setTimeout(resolve));
        expect(document.activeElement).toBe(list);
        list.remove();
    });

    it('keeps what was typed when the page reads the task again, and starts afresh for another', async () => {
        const el = await panel({ editing: true });
        el.title = 'Typed';
        el.task = { ...report, etag: 'report-v2' };
        await el.updateComplete;
        expect(el.title).toBe('Typed');

        el.task = task('other');
        await el.updateComplete;
        expect([el.title, el.dirty]).toEqual(['other', false]);
    });

    it('adopts a late default list until the user picks one, and falls back if that list turns read-only', async () => {
        const el = await panel({ task: undefined, editing: true, defaultList: '' });
        expect([el.calendarPath, el.dirty]).toEqual(['/cal/work/', false]);

        el.defaultList = '/cal/home/';
        await el.updateComplete;
        expect([el.calendarPath, el.dirty]).toEqual(['/cal/home/', false]);

        const picker = shadow<El>(el, '#task-list');
        await picker.updateComplete;
        const select = picker.shadowRoot!.querySelector('select')!;
        select.value = '/cal/work/';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;
        expect(el.calendarPath).toBe('/cal/work/');

        el.defaultList = '/cal/home/';
        el.lists = [...lists];
        await el.updateComplete;
        expect(el.calendarPath).toBe('/cal/work/');

        el.lists = [{ ...lists[0], readOnly: true }, lists[1]];
        await el.updateComplete;
        expect(el.calendarPath).toBe('/cal/home/');
    });

    it('on a phone starts a new task in its title, not on the back arrow', async () => {
        const el = await panel({ task: undefined, editing: true, back: true });
        await waitFor(() => el.shadowRoot?.activeElement?.id === 'task-title', 'the title focused');
        await shadow<El>(shadow<El>(el, 'alps-detail-panel'), '.back-btn').updateComplete;
        await new Promise(resolve => setTimeout(resolve));
        expect(el.shadowRoot?.activeElement?.id).toBe('task-title');
    });

    it('on a phone has a back arrow for close: out of the edit, then out of the panel', async () => {
        const el = await panel({ editing: true, back: true });
        expect(shadowAll(el, '.close-btn')).toEqual([]);
        const frame = shadow<El>(el, 'alps-detail-panel');
        expect([frame.back, frame.backLabel]).toEqual([true, 'tasks.back']);
        const cancels = record(el, 'cancel-edit');
        const closes = record(el, 'close');

        frame.dispatchEvent(new CustomEvent('panel-back'));
        await waitFor(() => cancels.length === 1, 'the cancel');
        el.editing = false;
        await el.updateComplete;
        frame.dispatchEvent(new CustomEvent('panel-back'));
        await waitFor(() => closes.length === 1, 'the close');
    });
});

describe('the tasks page and its panel', () => {
    const milk = task('milk');
    const bread = task('bread');

    async function tasksPage(tasks: TaskData[] = [milk, bread], props: Record<string, unknown> = {}) {
        const fetchTasks = vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks, calendars: lists, failedCalendars: 0 });
        window.location.hash = '#/tasks/all';
        const el = await mount<El>('tasks-page', { i18nStore, ...props });
        await waitFor(() => !el.loading, 'the tasks');
        await el.updateComplete;
        return { el, fetchTasks };
    }

    /** Back, stood in for: jsdom's would land in the next test. */
    let back: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
        back = vi.spyOn(history, 'back').mockImplementation(() => {});
    });

    /** The view's address naming `path` as the open task. */
    const named = (path: string, list = 'all') => `#/tasks/${list}?${new URLSearchParams({ task: path })}`;

    async function openRow(el: El, title: string): Promise<El> {
        const list = shadow<El>(el, 'tasks-list');
        await list.updateComplete;
        shadowAll(list, '.row').find(row => row.textContent?.includes(title))!.click();
        await waitFor(() => el.openTask?.title === title, `${title} open`);
        await el.updateComplete;
        return shadow<El>(el, 'task-panel');
    }

    it('opens a row beside the list, to be read, and marks the row', async () => {
        const { el } = await tasksPage();
        expect(shadowAll(el, 'task-panel')).toEqual([]);

        const opened = await openRow(el, 'milk');
        expect([opened.task.path, opened.editing, opened.back]).toEqual([milk.path, false, false]);
        expect(shadowAll(el, '.layout.panel-open')).toHaveLength(1);
        const list = shadow<El>(el, 'tasks-list');
        await list.updateComplete;
        expect(shadowAll(list, '.row.open').map(row => row.textContent?.includes('milk'))).toEqual([true]);

        opened.dispatchEvent(new CustomEvent('close'));
        await el.updateComplete;
        expect(shadowAll(el, 'task-panel')).toEqual([]);
    });

    it('closes the panel on Escape', async () => {
        const { el } = await tasksPage();
        await openRow(el, 'milk');
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await waitFor(() => !el.shadowRoot?.querySelector('task-panel'), 'the panel closed');
        expect(el.openTask).toBeUndefined();
    });

    it.each([
        ['no list is open', '', '/cal/home/'],
        ['another list is open', '/cal/work/', '/cal/work/'],
        ['a read-only list is open', '/cal/shared/', '/cal/home/'],
    ])('starts a new task in the default calendar unless a list that takes it is open: %s', async (_, selectedCalendar, expected) => {
        const settingsStore = Object.assign(new EventTarget(), { getState: () => ({ defaultEventCalendar: '/cal/home/' }) });
        const { el } = await tasksPage([], { settingsStore });
        el.lists = [...lists, { name: 'Shared', description: '', path: '/cal/shared/', readOnly: true }];
        el.selectedCalendar = selectedCalendar;
        await el.openCreate();
        await el.updateComplete;
        expect(shadow<El>(el, 'task-panel').calendarPath).toBe(expected);
    });

    it('updates a new task panel when settings load the default calendar', async () => {
        const state = { defaultEventCalendar: '' };
        const settingsStore = Object.assign(new EventTarget(), { getState: () => state });
        const { el } = await tasksPage([], { settingsStore });
        await el.openCreate();
        await el.updateComplete;
        const opened = shadow<El>(el, 'task-panel');
        await opened.updateComplete;
        expect([opened.calendarPath, opened.dirty]).toEqual(['/cal/work/', false]);

        state.defaultEventCalendar = '/cal/home/';
        settingsStore.dispatchEvent(new Event('change'));
        await el.updateComplete;
        await opened.updateComplete;
        expect([opened.calendarPath, opened.dirty]).toEqual(['/cal/home/', false]);
    });

    it('opens Add Task in the form, and closes a new task on Cancel', async () => {
        const { el } = await tasksPage();
        shadow<El>(el, 'alps-create-button').click();
        await waitFor(() => !!el.shadowRoot?.querySelector('task-panel'), 'the panel');
        const opened = shadow<El>(el, 'task-panel');
        expect([opened.task, opened.editing]).toEqual([undefined, true]);

        opened.dispatchEvent(new CustomEvent('cancel-edit'));
        await el.updateComplete;
        expect(shadowAll(el, 'task-panel')).toEqual([]);
    });

    it('closes a new task on Escape, which has no task to go back to', async () => {
        const { el } = await tasksPage();
        shadow<El>(el, 'alps-create-button').click();
        await waitFor(() => !!el.shadowRoot?.querySelector('task-panel'), 'the panel');
        await shadow<El>(el, 'task-panel').updateComplete;
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await waitFor(() => !el.shadowRoot?.querySelector('task-panel'), 'the panel closed');
    });

    it('goes back from an edit to the task on Escape, and closes from its close button there', async () => {
        const { el } = await tasksPage();
        const opened = await openRow(el, 'milk');
        shadow<El>(opened, '.edit-btn').click();
        await waitFor(() => el.panelEditing === true, 'the edit');
        await opened.updateComplete;
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await waitFor(() => el.panelEditing === false, 'the edit left');
        expect(el.openTask?.path).toBe(milk.path);

        await opened.updateComplete;
        shadow<El>(opened, '.close-btn').click();
        await waitFor(() => !el.shadowRoot?.querySelector('task-panel'), 'the panel closed');
    });

    it('keeps an unsaved edit held while the page is away, and lets it go once the page takes the panel away', async () => {
        const { el } = await tasksPage();
        const opened = await openRow(el, 'milk');
        shadow<El>(opened, '.edit-btn').click();
        await waitFor(() => el.panelEditing === true, 'the edit');
        await opened.updateComplete;
        opened.title = 'Oat milk';
        await opened.updateComplete;
        expect(anyEditKept()).toBe(true);

        // Another page in its place: the page keeps the edit for its next visit.
        const parent = el.parentNode!;
        el.remove();
        expect(anyEditKept()).toBe(true);
        parent.appendChild(el);
        await el.updateComplete;
        expect([el.panelEditing, shadow<El>(el, 'task-panel').title, anyEditKept()]).toEqual([true, 'Oat milk', true]);

        // As when the open task is deleted.
        opened.dispatchEvent(new CustomEvent('close'));
        await el.updateComplete;
        expect([shadowAll(el, 'task-panel').length, anyEditKept()]).toEqual([0, false]);
    });

    it('puts the focus back in the list when the close button closes the panel', async () => {
        const { el } = await tasksPage();
        const list = shadow<El>(el, 'tasks-list');
        await list.updateComplete;
        const rows = shadow<HTMLElement>(list, '.scroll');
        rows.focus();
        const opened = await openRow(el, 'milk');
        const close = shadow<El>(opened, '.close-btn');
        await close.updateComplete;
        close.focus();
        expect(close.shadowRoot!.activeElement?.localName).toBe('button');
        close.click();
        await waitFor(() => !el.shadowRoot?.querySelector('task-panel'), 'the panel closed');
        expect(list.shadowRoot!.activeElement).toBe(rows);
    });

    it('names the open task in the address, and goes Back to the list when it is closed', async () => {
        const { el } = await tasksPage();
        const opened = await openRow(el, 'milk');
        expect(window.location.hash).toBe(named(milk.path));
        // Another task read takes the same entry.
        await openRow(el, 'bread');
        expect(window.location.hash).toBe(named(bread.path));

        await waitFor(() => !!shadow<El>(el, 'task-panel').shadowRoot?.querySelector('.close-btn'), 'the close button');
        shadow<El>(shadow<El>(el, 'task-panel'), '.close-btn').click();
        await waitFor(() => !el.shadowRoot?.querySelector('task-panel'), 'the panel closed');
        expect(back).toHaveBeenCalledTimes(1);
        expect(opened.isConnected).toBe(false);
    });

    it('closes the panel on Back to the list, and opens the task a link names', async () => {
        const { el } = await tasksPage();
        await openRow(el, 'milk');
        window.location.hash = '#/tasks/all';
        await waitFor(() => !el.panelOpen, 'the panel closed');

        window.location.hash = named(bread.path);
        await waitFor(() => el.openTask?.path === bread.path, 'bread open');
        expect([el.panelOpen, el.panelEditing]).toEqual([true, false]);

        // A task the list does not have leaves the address to the one open,
        // or to none.
        window.location.hash = named('/cal/work/gone.ics');
        await waitFor(() => window.location.hash === named(bread.path), 'the address back on bread');
        window.location.hash = '#/tasks/all';
        await waitFor(() => !el.panelOpen, 'the panel closed');
        window.location.hash = named('/cal/work/gone.ics');
        await waitFor(() => window.location.hash === '#/tasks/all', 'the address without it');
        expect(el.panelOpen).toBe(false);
    });

    it('asks before Back leaves an unsaved edit, and kept, the address names its task again', async () => {
        const { el } = await tasksPage();
        const opened = await openRow(el, 'milk');
        el.panelEditing = true;
        await el.updateComplete;
        await opened.updateComplete;
        opened.title = 'Oat milk';
        await opened.updateComplete;

        window.location.hash = '#/tasks/all';
        await waitFor(() => !!opened.shadowRoot?.querySelector('ui-confirm.discard'), 'the question');
        shadow<El>(opened, 'ui-confirm.discard').dispatchEvent(new CustomEvent('cancel'));
        await waitFor(() => window.location.hash === named(milk.path), 'the address back');
        expect([el.panelEditing, opened.title]).toEqual([true, 'Oat milk']);
    });

    it('keeps the open task in the address on another list, and on the Tasks tab', async () => {
        const { el } = await tasksPage();
        await openRow(el, 'milk');
        el.navigate('today');
        await waitFor(() => window.location.hash === named(milk.path, 'today'), 'Today, with the task');
        expect(el.openTask?.path).toBe(milk.path);

        window.location.hash = '#/tasks';
        await waitFor(() => window.location.hash === named(milk.path), 'All, with the task');
        expect(el.openTask?.path).toBe(milk.path);
    });

    it('reads a saved task as stored, back out of the form, and closes on its deletion', async () => {
        const { el } = await tasksPage();
        const opened = await openRow(el, 'milk');
        opened.dispatchEvent(new CustomEvent('edit'));
        await el.updateComplete;
        expect(opened.editing).toBe(true);

        const stored = { ...milk, title: 'Oat milk', etag: 'milk-v2' };
        opened.dispatchEvent(new CustomEvent('saved', { detail: { task: stored, created: false } }));
        await el.updateComplete;
        expect([opened.task.title, opened.editing, el.tasks[0].title]).toEqual(['Oat milk', false, 'Oat milk']);

        vi.spyOn(tasksService, 'deleteTask').mockResolvedValue({});
        opened.dispatchEvent(new CustomEvent('delete', { detail: { task: stored } }));
        await el.confirmDelete();
        await el.updateComplete;
        expect(shadowAll(el, 'task-panel')).toEqual([]);
    });

    it('follows a new reading of the open task, but not while it is edited', async () => {
        const { el, fetchTasks } = await tasksPage();
        const opened = await openRow(el, 'milk');

        fetchTasks.mockResolvedValue({ tasks: [{ ...milk, title: 'Milk, two', etag: 'milk-v2' }, bread], calendars: lists, failedCalendars: 0 });
        await el.fetchTasks();
        expect(el.openTask.etag).toBe('milk-v2');

        opened.dispatchEvent(new CustomEvent('edit'));
        fetchTasks.mockResolvedValue({ tasks: [{ ...milk, etag: 'milk-v3' }, bread], calendars: lists, failedCalendars: 0 });
        await el.fetchTasks();
        // The edit is saved against the version it began from.
        expect(el.openTask.etag).toBe('milk-v2');

        opened.dispatchEvent(new CustomEvent('cancel-edit'));
        expect(el.openTask.etag).toBe('milk-v3');
    });

    it('asks before leaving an edit for another row, and stays when told to', async () => {
        const { el } = await tasksPage();
        const opened = await openRow(el, 'milk');
        opened.dispatchEvent(new CustomEvent('edit'));
        await el.updateComplete;
        opened.title = 'Changed';
        await opened.updateComplete;

        const list = shadow<El>(el, 'tasks-list');
        shadowAll(list, '.row').find(row => row.textContent?.includes('bread'))!.click();
        await waitFor(() => !!opened.shadowRoot?.querySelector('ui-confirm.discard'), 'the question');
        shadow<El>(opened, 'ui-confirm.discard').dispatchEvent(new CustomEvent('cancel'));
        await opened.updateComplete;
        expect([el.openTask.title, el.panelEditing, opened.title]).toEqual(['milk', true, 'Changed']);

        shadowAll(list, '.row').find(row => row.textContent?.includes('bread'))!.click();
        await waitFor(() => !!opened.shadowRoot?.querySelector('ui-confirm.discard'), 'the question');
        shadow<El>(opened, 'ui-confirm.discard').dispatchEvent(new CustomEvent('confirm'));
        await waitFor(() => el.openTask?.title === 'bread', 'bread open');
        expect(el.panelEditing).toBe(false);
    });

    it('on a phone puts the panel in the list\'s place, with a back arrow', async () => {
        const { el } = await tasksPage();
        el.isMobile = true;
        const opened = await openRow(el, 'milk');
        expect(shadowAll(el, '.layout.mobile.panel-open')).toHaveLength(1);
        expect(opened.back).toBe(true);
    });
});
