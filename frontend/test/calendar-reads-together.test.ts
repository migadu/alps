/**
 * The calendar asks for its list of calendars and its events together.
 *
 * The events were asked for only once the list had answered, so the first
 * view of the calendar waited two round trips, and the page sat empty through
 * the second. The events do not need the list. The list is still taken first:
 * a list that fails is what the page says, whatever the events do.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, mount, record, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key, getLanguage: () => 'en' };
const WORK = { name: 'Work', description: '', path: '/cal/work/' };
const MEETING = {
  uid: 'meeting', summary: 'Meeting', start: '2026-09-10T09:00:00Z', end: '2026-09-10T10:00:00Z',
  path: '/cal/work/meeting.ics', calendarPath: '/cal/work/',
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState(null, '', '#/');
});

/** The calendar page, its list of calendars held open and its events answered by `events`. */
async function calendarPage(events: () => Promise<unknown> = async () => ({ events: [MEETING] })) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // What the page reads beside its view: the storage meter, invitations.
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
  const lists: Array<{ resolve: (value: any) => void; reject: (error: Error) => void }> = [];
  vi.spyOn(calendarService, 'fetchCalendars').mockImplementation(() => new Promise((resolve, reject) => {
    lists.push({ resolve, reject });
  }));
  const fetchEvents = vi.spyOn(calendarService, 'fetchEvents').mockImplementation(events as any);
  vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
  history.replaceState(null, '', '#/calendar/month/2026-09');
  const el = await mount<El>('calendar-page', { i18nStore });
  await waitFor(() => lists.length === 1, 'the read of the calendars');
  return { el, list: lists[0], fetchEvents };
}

describe('the calendar\'s read', () => {
  it('asks for the events while the list of calendars is still on its way', async () => {
    const { el, list, fetchEvents: events } = await calendarPage();

    expect(events).toHaveBeenCalledTimes(1);
    expect(el.loading).toBe(true);
    expect(el.events).toEqual([]);

    list.resolve({ calendars: [WORK] });
    await waitFor(() => !el.loading, 'the first view');
    expect(el.events.map((event: any) => event.uid)).toEqual([MEETING.uid]);
    expect(events).toHaveBeenCalledTimes(1);
  });

  it('says once that it failed when the list and the events both fail', async () => {
    const { el, list } = await calendarPage(async () => { throw new Error('offline'); });
    const toasts = record<CustomEvent>(window, 'show-toast');

    list.reject(new Error('offline'));
    await waitFor(() => !el.loading, 'the failed read');
    await el.updateComplete;

    expect(toasts.map(toast => toast.detail.message)).toEqual(['calendar.loadFailed']);
    expect(el.events).toEqual([]);
  });
});
