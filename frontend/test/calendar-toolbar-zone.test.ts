/**
 * The display time zone chosen in the Calendar toolbar.
 *
 * It changes the zone the calendar is drawn in for this tab and leaves the
 * saved preference alone, until the saved zone is chosen again or Settings
 * save a different one.
 */
import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { invitationService } from '../../plugins/caldav/frontend/invitation-service';
import { loadCalendarZone } from '../src/utils/calendar-zone';
import { cleanup, mount, record, shadow, waitFor } from './helpers/dom';

vi.mock('../src/utils/calendar-zone', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/utils/calendar-zone')>();
  return { ...actual, loadCalendarZone: vi.fn(actual.loadCalendarZone) };
});

type El = HTMLElement & Record<string, any>;

const saved = 'America/New_York';
const i18nStore = {
  t: (key: string, params?: Record<string, string>) => params ? `${key} ${JSON.stringify(params)}` : key,
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

/** The account's settings, read, with `saved` as the display zone. */
function settings() {
  const store = new EventTarget() as EventTarget & Record<string, any>;
  store.recordRead = true;
  store.state = {
    sidebarCollapsed: false, hiddenCalendars: [] as string[], calendarDisplayZone: saved, weekStart: 1,
    checkMailInterval: 0, calendarOrder: [], calendarDefaultView: 'month', keyboardShortcuts: true,
  };
  store.getState = () => store.state;
  store.updateSettings = vi.fn(async () => {});
  /** Another browser, or the Settings window, saving `changes`. */
  store.save = (changes: Record<string, unknown>) => {
    store.state = { ...store.state, ...changes };
    store.dispatchEvent(new Event('change'));
  };
  return store;
}

async function calendarPage(store = settings()): Promise<El> {
  vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [{ name: 'Work', description: '', path: '/cal/work/' }] });
  vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
  vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
  vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
  vi.spyOn(invitationService, 'fetchInbox').mockResolvedValue({ items: [] });
  window.location.hash = '#/calendar/week/2026-06-08';
  const el = await mount<El>('calendar-page', { i18nStore, settingsStore: store });
  await waitFor(() => el.displayZone.name === saved, `the calendar drawn in ${saved}`);
  return el;
}

/** Chooses `zone` in the toolbar's zone list, as a user does. */
async function choose(el: El, zone: string, selector = '.toolbar-zone-select') {
  const picker = shadow<El>(el, `alps-select${selector}`);
  await picker.updateComplete;
  const select = shadow<HTMLSelectElement>(picker, 'select');
  select.value = zone;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function toolbarValue(el: El, selector = '.toolbar-zone-select') {
  return shadow<El>(el, `alps-select${selector}`).value;
}

it('draws a zone chosen in the toolbar without saving it', async () => {
  const store = settings();
  const el = await calendarPage(store);
  expect(toolbarValue(el)).toBe(saved);

  await choose(el, 'Asia/Tokyo');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');
  await el.updateComplete;

  expect(toolbarValue(el)).toBe('Asia/Tokyo');
  expect(store.updateSettings).not.toHaveBeenCalled();
});

it('keeps the toolbar zone through other settings changes, and drops it when Settings save a different zone', async () => {
  const store = settings();
  const el = await calendarPage(store);
  await choose(el, 'Asia/Tokyo');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');

  store.save({ hiddenCalendars: ['/cal/work/'] });
  await el.updateComplete;
  expect(el.displayZone.name).toBe('Asia/Tokyo');

  store.save({ calendarDisplayZone: 'Europe/Paris' });
  await waitFor(() => el.displayZone.name === 'Europe/Paris', 'the calendar drawn in the newly saved Europe/Paris');
  await el.updateComplete;
  expect(toolbarValue(el)).toBe('Europe/Paris');

  store.save({ hiddenCalendars: [] });
  await el.updateComplete;
  expect(el.displayZone.name).toBe('Europe/Paris');
});

it('returns to the saved preference when the saved zone is chosen again', async () => {
  const store = settings();
  const el = await calendarPage(store);
  await choose(el, 'Asia/Tokyo');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');

  await choose(el, saved);
  await waitFor(() => el.displayZone.name === saved, `the calendar drawn in ${saved} again`);

  // A later save of another zone in Settings now applies as it always did.
  store.save({ calendarDisplayZone: 'Europe/Paris' });
  await waitFor(() => el.displayZone.name === 'Europe/Paris', 'the calendar drawn in Europe/Paris');
  expect(store.updateSettings).not.toHaveBeenCalled();
});

it('keeps the zone it was showing when the chosen zone cannot be loaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const toasts = record<CustomEvent>(window, 'show-toast');
  const el = await calendarPage();
  vi.mocked(loadCalendarZone).mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'));

  await choose(el, 'Asia/Tokyo');
  await waitFor(() => toasts.length > 0, 'the failure to be said');
  await el.updateComplete;

  expect(toasts.map(toast => toast.detail.message)).toEqual(['calendar.loadFailed']);
  expect(el.displayZone.name).toBe(saved);
  expect(toolbarValue(el)).toBe(saved);
});

it('names the zone in use on the narrow-screen globe button through one dictionary key', async () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 });
  const el = await calendarPage();
  await el.updateComplete;

  const globe = shadow<El>(el, '.mobile-zone-popup alps-icon-btn[slot="trigger"]');
  expect(globe.getAttribute('icon')).toBe('globe');
  expect(globe.title).toBe(`calendar.displayZoneIs ${JSON.stringify({ zone: saved })}`);
  expect(el.shadowRoot!.querySelector('.toolbar-zone-select')).toBeNull();

  await choose(el, 'Asia/Tokyo', '.mobile-zone-select');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');
  await el.updateComplete;
  expect(globe.title).toBe(`calendar.displayZoneIs ${JSON.stringify({ zone: 'Asia/Tokyo' })}`);
});
