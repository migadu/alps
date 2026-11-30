import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-modal';
import '../../plugins/caldav/frontend/calendar-event-preview';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { cleanup, mount, shadow, shadowAll } from './helpers/dom';

type El = HTMLElement & Record<string, any>;
const i18nStore = { t: (key: string) => key };
const event = {
    uid: 'review', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
    path: '/cal/work/review.ics', calendarPath: '/cal/work/', role: 'organizer',
};

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('scheduling status', () => {
    it('lists each reported scheduling code separately from the guest answer', async () => {
        const preview = await mount('calendar-event-preview', { i18nStore, event: {
            ...event,
            attendees: [
                { email: 'grace@example.org', status: 'accepted', schedulingStatuses: ['1.1', '5.1'] },
                { email: 'alan@example.org', status: 'needs-action' },
            ],
        } });
        expect(shadow(preview, '.people .status').textContent).toContain('invitations.statuses.accepted');
        const statuses = shadowAll(preview, '.scheduling-status');
        expect(statuses).toHaveLength(1);
        expect(statuses[0].textContent).toContain('invitations.schedulingStatus');
        expect(statuses[0].textContent).toContain('invitations.scheduleSent');
        expect(statuses[0].textContent).toContain('invitations.scheduleError');
        expect(statuses[0].textContent).toContain('5.1');
    });

    it.each([
        [true, false, 'invitations.mailSubmissionAccepted', 'info'],
        [false, true, 'invitations.mailSubmissionUnconfirmed', 'error'],
        [true, true, 'invitations.mailSubmissionPartial', 'error'],
        [false, false, undefined, undefined],
    ])('reports actual SMTP submission state for sent=%s and sendFailed=%s', async (sent, sendFailed, message, type) => {
        vi.spyOn(calendarService, 'createEvent').mockResolvedValue({ ok: 'true', path: event.path, sent, sendFailed });
        const dialog = await mount<El>('calendar-event-modal', {
            i18nStore, calendars: [{ path: event.calendarPath, name: 'Work', description: '' }],
            initialDate: new Date(2026, 8, 16, 8), open: true,
        });
        dialog.summary = event.summary;
        const toast = vi.fn();
        window.addEventListener('show-toast', toast);
        try {
            await dialog.handleSave();
        } finally {
            window.removeEventListener('show-toast', toast);
        }
        if (message) {
            expect(toast).toHaveBeenCalledWith(expect.objectContaining({ detail: expect.objectContaining({ message, type }) }));
        } else {
            expect(toast).not.toHaveBeenCalled();
        }
    });
});
