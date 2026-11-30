import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-modal';
import '../../plugins/caldav/frontend/calendar-event-preview';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { cleanup, mount, shadow } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key };
const event = {
    uid: 'review', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
    path: '/cal/work/review.ics', calendarPath: '/cal/work/',
};

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('event classification', () => {
    it('shows the stored classification in the preview', async () => {
        const preview = await mount('calendar-event-preview', { i18nStore, event: { ...event, classification: 'PRIVATE' } });
        const card = shadow(preview, '.classification');
        expect(card.textContent).toContain('calendar.classification');
        expect(card.textContent).toContain('calendar.classificationOptions.private');
    });

    it('offers the imported classification and can clear it', async () => {
        const save = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: event.path });
        const dialog = await mount<El>('calendar-event-modal', { i18nStore, event: { ...event, classification: 'X-ORGANIZATION' }, open: true });
        await dialog.updateComplete;
        const picker = shadow<El>(dialog, '#event-classification');
        await picker.updateComplete;
        const select = shadow<HTMLSelectElement>(picker, 'select');
        expect(select.value).toBe('X-ORGANIZATION');
        expect(Array.from(select.options, option => option.value)).toEqual(['', 'PUBLIC', 'PRIVATE', 'CONFIDENTIAL', 'X-ORGANIZATION']);

        select.value = '';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await dialog.handleSave();

        expect(save).toHaveBeenCalledWith(event.path, expect.objectContaining({ classification: '' }));
    });
});
