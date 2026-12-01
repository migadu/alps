/**
 * Applying the display time zone chosen in Settings.
 *
 * Without a native Temporal, the page loads the zone's code before it can
 * draw the calendar in that zone, and the load can outlast the page or fail.
 * Either way the page had already noted the zone as asked for, so asking
 * again did nothing: the calendar stayed in the browser's zone for the rest
 * of the session.
 */
import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { invitationService } from '../../plugins/caldav/frontend/invitation-service';
import { loadCalendarZone, type CalendarZone } from '../src/utils/calendar-zone';
import { cleanup, flush, mount, record, waitFor } from './helpers/dom';

vi.mock('../src/utils/calendar-zone', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/utils/calendar-zone')>();
  return { ...actual, loadCalendarZone: vi.fn(actual.loadCalendarZone) };
});

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key, getLanguage: () => 'en', getIntlLanguage: () => 'en' };
const zone = 'America/New_York';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

/** The account's settings, read, with `zone` as the display zone. */
function settingsWithZone() {
  const store = new EventTarget() as EventTarget & Record<string, any>;
  store.recordRead = true;
  store.getState = () => ({
    sidebarCollapsed: false, hiddenCalendars: [], calendarDisplayZone: zone, weekStart: 1,
    checkMailInterval: 0, calendarOrder: [], calendarDefaultView: 'month', keyboardShortcuts: true,
  });
  store.updateSettings = async () => {};
  return store;
}

async function calendarPage(): Promise<El> {
  vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [{ name: 'Work', description: '', path: '/cal/work/' }] });
  vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
  vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
  vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
  vi.spyOn(invitationService, 'fetchInbox').mockResolvedValue({ items: [] });
  window.location.hash = '#/calendar/week/2026-06-08';
  return mount<El>('calendar-page', { i18nStore, settingsStore: settingsWithZone() });
}

it('applies a zone still loading when the page was left once the page is back', async () => {
  let loaded!: (zone: CalendarZone) => void;
  const actual = (await vi.importActual<typeof import('../src/utils/calendar-zone')>('../src/utils/calendar-zone')).loadCalendarZone;
  vi.mocked(loadCalendarZone).mockImplementationOnce(() => new Promise(resolve => { loaded = resolve; }));
  const el = await calendarPage();

  el.remove();
  loaded(await actual(zone));
  await flush();
  document.body.appendChild(el);

  await waitFor(() => el.displayZone.name === zone, `the calendar drawn in ${zone}`);
});

it('says so when a zone cannot be loaded, and applies it when asked again', async () => {
  const failed = vi.spyOn(console, 'error').mockImplementation(() => {});
  const toasts = record<CustomEvent>(window, 'show-toast');
  vi.mocked(loadCalendarZone).mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'));
  const el = await calendarPage();

  await waitFor(() => toasts.length > 0, 'the failure to be said');
  expect(toasts.map(toast => toast.detail.message)).toEqual(['calendar.loadFailed']);
  expect(failed).toHaveBeenCalled();
  expect(el.displayZone.name).toBeUndefined();

  // Any change to the settings, as when they are read again, asks again.
  el.settingsStore.dispatchEvent(new Event('change'));
  await waitFor(() => el.displayZone.name === zone, `the calendar drawn in ${zone}`);
});
