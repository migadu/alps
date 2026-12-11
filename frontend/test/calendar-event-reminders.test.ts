import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-editor';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { cleanup, mount, shadow } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

async function choose(editor: El, selector: string, value: string) {
    const picker = shadow<El>(editor, selector);
    await picker.updateComplete;
    const select = shadow<HTMLSelectElement>(picker, 'select');
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await editor.updateComplete;
}

it('adds a preset and edits a custom reminder without losing existing alarms', async () => {
    const path = '/cal/work/review.ics';
    const original = { index: 0, amount: 15, when: 'before-start', unit: 'minute' };
    const save = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path });
    const modal = await mount<El>('calendar-event-editor', {
        i18nStore: { t: (key: string) => key },
        event: {
            uid: 'review', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
            path, calendarPath: '/cal/work/', reminders: [original], otherReminders: true,
        },
    });
    await modal.updateComplete;
    const editor = shadow<El>(modal, 'calendar-reminder-editor');
    expect(shadow(editor, '.other-reminders').textContent).toContain('calendar.reminders.otherKept');

    await choose(editor, '.add-reminder', '30-minute');
    await modal.updateComplete;
    await choose(editor, '.add-reminder', 'custom');
    await modal.updateComplete;

    const row = '.reminder-row:nth-of-type(3)';
    const amountField = shadow<El>(editor, `${row} alps-input`);
    await amountField.updateComplete;
    const amount = shadow<HTMLInputElement>(amountField, 'input');
    amount.value = '2';
    amount.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await modal.updateComplete;
    await choose(editor, `${row} .reminder-unit`, 'day');
    await modal.updateComplete;
    await choose(editor, `${row} .reminder-when`, 'after-end');
    await modal.updateComplete;
    await modal.handleSave();

    expect(save).toHaveBeenCalledWith(path, expect.objectContaining({
        reminders: [original, { amount: 30, unit: 'minute', when: 'before-start' }, { amount: 2, unit: 'day', when: 'after-end' }],
    }));
});
