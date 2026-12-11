import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService, type EventData } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { click, cleanup, mount, shadow, waitFor } from './helpers/dom';

type Page = HTMLElement & { loading: boolean };
type EventEditor = HTMLElement & { updateComplete: Promise<unknown> };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

for (const scheduling of ['server', 'email'] as const) {
  it(`saves an organizer's edited meeting using ${scheduling} scheduling`, async () => {
    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(10, 0, 0, 0);
    const event: EventData = {
      uid: 'review', summary: 'Review', start: start.toISOString(),
      end: new Date(+start + 3_600_000).toISOString(), path: '/cal/work/review.ics',
      calendarPath: '/cal/work/', etag: 'v1', role: 'organizer',
      attendees: [{ email: 'guest@example.test' }],
    };
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ name: 'Work', description: '', path: '/cal/work/' }], scheduling,
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [event] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    const save = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: event.path });
    window.location.hash = `#/calendar/month/${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`;
    const page = await mount<Page>('calendar-page', {
      i18nStore: { t: (key: string) => key, getLanguage: () => 'en' },
    });
    await waitFor(() => !page.loading, 'the calendar to load');

    shadow(page, 'calendar-month-view').dispatchEvent(new CustomEvent('open-event', { detail: { event }, bubbles: true, composed: true }));
    await waitFor(() => !!page.shadowRoot?.querySelector('event-panel')?.shadowRoot?.querySelector('.edit-btn'), 'the event panel');
    shadow(shadow(page, 'event-panel'), '.edit-btn').click();
    await waitFor(() => !!page.shadowRoot?.querySelector('calendar-event-editor'), 'the editor in the panel');
    const editor = shadow<EventEditor>(page, 'calendar-event-editor');
    await waitFor(() => !!editor.shadowRoot?.querySelector('alps-button[variant="primary"]'), 'the editor to open');
    await click(shadow(editor, 'alps-button[variant="primary"]'));

    if (scheduling === 'server') {
      expect(editor.shadowRoot?.querySelector('ui-confirm')).toBeNull();
      expect(save).toHaveBeenCalledExactlyOnceWith(event.path, expect.objectContaining({ notify: undefined }));
    } else {
      expect(save).not.toHaveBeenCalled();
      shadow(editor, 'ui-confirm').dispatchEvent(new CustomEvent('secondary'));
      expect(save).toHaveBeenCalledExactlyOnceWith(event.path, expect.objectContaining({ notify: false }));
    }
  });
}
