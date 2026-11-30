import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/task-modal';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, mount, shadow } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it('adds a task reminder only after a due date is chosen', async () => {
    const list = { path: '/cal/work/', name: 'Work', description: '' };
    const create = vi.spyOn(tasksService, 'createTask').mockResolvedValue({
        uid: 'review', title: 'Review notes', status: 'needs-action', allDay: true, calendarPath: list.path, path: `${list.path}review.ics`,
    });
    const modal = await mount<El>('task-modal', { i18nStore: { t: (key: string) => key }, lists: [list], open: true });
    const editor = shadow<El>(modal, 'calendar-reminder-editor');
    const picker = shadow<El>(editor, '.add-reminder');
    await picker.updateComplete;
    const select = shadow<HTMLSelectElement>(picker, 'select');
    expect(select.disabled).toBe(true);

    const due = shadow<El>(modal, '#task-due');
    due.value = '2026-10-01';
    due.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await modal.updateComplete;
    await editor.updateComplete;
    await picker.updateComplete;
    expect(select.disabled).toBe(false);

    select.value = '15-minute';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await modal.updateComplete;
    modal.title = 'Review notes';
    await modal.handleSave();

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
        due: '2026-10-01T00:00:00Z', reminders: [{ amount: 15, unit: 'minute', when: 'before-end' }],
    }));
});

it('disables reminder controls on a read-only task without showing the missing-due hint', async () => {
    const list = { path: '/cal/shared/', name: 'Shared', description: '', readOnly: true };
    const modal = await mount<El>('task-modal', {
        i18nStore: { t: (key: string) => key },
        lists: [list],
        task: {
            uid: 'ro',
            title: 'Read only task',
            status: 'needs-action',
            due: '2026-10-01T00:00:00Z',
            allDay: true,
            calendarPath: list.path,
            path: `${list.path}ro.ics`,
            readOnly: true,
            reminders: [{ index: 0, amount: 15, unit: 'minute', when: 'before-end' }],
        },
        open: true,
    });
    const editor = shadow<El>(modal, 'calendar-reminder-editor');
    await editor.updateComplete;
    const amount = shadow<HTMLInputElement>(editor, '#reminder-amount-0');
    const picker = shadow<El>(editor, '.add-reminder');
    await picker.updateComplete;
    expect(amount.disabled).toBe(true);
    expect(shadow<HTMLSelectElement>(picker, 'select').disabled).toBe(true);
    expect(editor.shadowRoot?.querySelector('alps-icon-btn[icon="trash"]')).toBeNull();
    expect(editor.shadowRoot?.textContent).not.toContain('calendar.reminders.taskNeedsDue');
});
