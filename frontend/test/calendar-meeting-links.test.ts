import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-modal';
import '../../plugins/caldav/frontend/calendar-event-preview';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { cleanup, mount, shadow } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key };
const conferenceLink = 'https://meet.example.com/room?guest=yes';
const eventUrl = 'https://example.com/event-details';
const event = {
    uid: 'review', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
    path: '/cal/work/review.ics', calendarPath: '/cal/work/', role: 'organizer',
};

afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
});

describe('calendar meeting links', () => {
    it('offers a Join action and a separate event details link', async () => {
        const preview = await mount('calendar-event-preview', { i18nStore, event: { ...event, conferenceLink, eventUrl } });

        const join = shadow<HTMLAnchorElement>(preview, 'a.conference-link');
        expect(join.href).toBe(conferenceLink);
        expect(join.textContent?.trim()).toBe('calendar.joinMeeting');
        expect(join.target).toBe('_blank');
        expect(join.relList.contains('noreferrer')).toBe(true);
        const details = shadow<HTMLAnchorElement>(preview, 'a.event-link');
        expect(details.href).toBe(eventUrl);
        expect(details.textContent?.trim()).toBe('calendar.eventLink');
    });

    it('lets the organizer edit a conference link already on the event', async () => {
        const save = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: event.path });
        const dialog = await mount<El>('calendar-event-modal', { i18nStore, event: { ...event, conferenceLink, eventUrl }, open: true });
        await dialog.updateComplete;

        const input = shadow<El>(dialog, '#event-conference-link');
        expect(input.value).toBe(conferenceLink);
        input.value = 'https://meet.example.com/backup';
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await dialog.handleSave();

        expect(save).toHaveBeenCalledWith(event.path, expect.objectContaining({ conferenceLink: 'https://meet.example.com/backup' }));
        expect(save.mock.calls[0][1]).not.toHaveProperty('eventUrl');
    });
});
