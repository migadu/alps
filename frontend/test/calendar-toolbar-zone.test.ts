/**
 * The display time zone chosen in the Calendar toolbar.
 *
 * The toolbar's menu names the zone in use and opens the zones, to search and
 * choose from. A zone chosen there changes the zone the calendar is drawn in
 * for this tab and leaves the saved preference alone, until the saved zone is
 * chosen again or Settings save a different one. While it is in use, a chip
 * beside the title names it and opens the zones as well.
 */
import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { invitationService } from '../../plugins/caldav/frontend/invitation-service';
import { loadCalendarZone } from '../src/utils/calendar-zone';
import { cleanup, mount, record, shadow, shadowAll, text, waitFor } from './helpers/dom';

vi.mock('../src/utils/calendar-zone', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/utils/calendar-zone')>();
  return { ...actual, loadCalendarZone: vi.fn(actual.loadCalendarZone) };
});

type El = HTMLElement & Record<string, any>;

const saved = 'America/New_York';
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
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
  const zone = store.state.calendarDisplayZone as string;
  await waitFor(() => !el.loading && (!zone || el.displayZone.name === zone), `the calendar drawn in ${zone || 'the browser zone'}`);
  await el.updateComplete;
  return el;
}

function menu(el: El) {
  return shadow<El>(el, '.toolbar-menu');
}

/** The zones, drawn beside the toolbar's menu once asked for there. */
function picker(el: El) {
  return shadow<El>(el, '.toolbar-menu calendar-zone-picker');
}

/** The popup beside the menu that holds the zones. */
function zoneSubmenu(el: El) {
  return shadow<El>(el, '.toolbar-menu .toolbar-submenu[data-submenu="zone"]');
}

/** The chip beside the title, while a zone chosen in the toolbar is in use. */
function chip(el: El) {
  return el.shadowRoot!.querySelector<El>('.toolbar-left .zone-chip');
}

function zones(el: El) {
  return shadowAll<HTMLElement>(picker(el), '[role="option"]');
}

function zoneNames(el: El) {
  return zones(el).map(option => option.querySelector('.name')!.textContent!.trim());
}

function search(el: El) {
  return shadow<HTMLInputElement>(picker(el), 'input[role="combobox"]');
}

function isOpen(el: El) {
  return menu(el).openState as boolean;
}

/** Opens the zones from the toolbar's menu, as a user does. */
async function openZones(el: El) {
  await el.updateComplete;
  if (!isOpen(el)) {
    shadow(el, '.toolbar-menu-btn').click();
    await waitFor(() => isOpen(el), 'the menu open');
  }
  shadow(el, '.toolbar-menu [data-view="zone"]').click();
  await waitFor(() => zoneSubmenu(el).openState, 'the zones open beside the menu');
  await waitFor(() => zones(el).length > 0, 'the zones listed');
  await waitFor(() => picker(el).shadowRoot!.activeElement === search(el), 'the focus in the search field');
}

async function type(el: El, value: string) {
  const input = search(el);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await picker(el).updateComplete;
}

async function press(el: El, key: string, init: KeyboardEventInit = {}) {
  search(el).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init }));
  await picker(el).updateComplete;
}

/** Chooses `zone` from the toolbar menu's list with a click, as a user does. */
async function choose(el: El, zone: string) {
  await openZones(el);
  const option = zones(el).find(option => option.querySelector('.name')!.textContent!.trim() === zone);
  expect(option, `${zone} listed`).toBeDefined();
  option!.click();
}

/** The zone the chip beside the title names, while one chosen in the toolbar is in use. */
async function chipZone(el: El) {
  const named = chip(el);
  if (!named) return undefined;
  await named.updateComplete;
  return shadow(named, 'alps-button.chip').textContent!.trim();
}

it('keeps the zone in the toolbar menu, and a chip beside the title naming a chosen one while it is in use', async () => {
  const el = await calendarPage();

  expect(text(el, '.toolbar-menu [data-view="zone"] .item-text')).toBe('calendar.menuTimeZone');
  expect(text(el, '.toolbar-menu [data-view="zone"] .item-detail')).toBe(saved);
  expect(chip(el)).toBeNull();
  expect(isOpen(el)).toBe(false);
  // Closed, the menu carries nothing named like the zone field Settings draws over the calendar.
  expect(el.shadowRoot!.querySelector('calendar-zone-picker')).toBeNull();

  await choose(el, 'Asia/Tokyo');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');
  await el.updateComplete;
  expect(isOpen(el)).toBe(false);
  expect(text(el, '.toolbar-menu [data-view="zone"] .item-detail')).toBe('Asia/Tokyo');
  // The zones are drawn again only when asked for.
  expect(el.shadowRoot!.querySelector('.toolbar-menu calendar-zone-picker')).toBeNull();

  const named = chip(el)!;
  await named.updateComplete;
  // The shared button, with the clock, naming the zone.
  const button = shadow<El>(named, 'alps-button.chip');
  await button.updateComplete;
  expect(button.textContent!.trim()).toBe('Asia/Tokyo');
  expect(button.getAttribute('icon')).toBe('clock');
  expect(shadow<HTMLButtonElement>(button, 'button').title).toBe(`calendar.displayZoneIs ${JSON.stringify({ zone: 'Asia/Tokyo' })}`);
});

it('names the browser default while no zone is saved or chosen', async () => {
  const store = settings();
  store.state = { ...store.state, calendarDisplayZone: '' };
  const el = await calendarPage(store);
  expect(text(el, '.toolbar-menu [data-view="zone"] .item-detail')).toBe('calendar.menuBrowserZone');
});

it('has the same menu on a narrow screen', async () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 });
  const el = await calendarPage();
  await el.updateComplete;

  await choose(el, 'Asia/Tokyo');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');
});

it("lists the browser's choice with the zone it stands for, then UTC, the browser's and the saved zone, then the rest", async () => {
  const el = await calendarPage();
  await openZones(el);

  const first = [...new Set(['UTC', browserZone, saved])];
  expect(zoneNames(el).slice(0, 1 + first.length)).toEqual(['calendar.browserZone', ...first]);
  expect(text(picker(el), '[role="option"] .detail')).toBe(browserZone);
  const rest = zoneNames(el).slice(1 + first.length);
  expect(rest).toEqual([...rest].sort());
  expect(rest).toContain('Asia/Tokyo');
  expect(rest).not.toContain(saved);

  // The zone in use is marked, and the arrow keys start from it.
  const selected = zones(el).filter(option => option.getAttribute('aria-selected') === 'true');
  expect(selected.map(option => option.querySelector('.name')!.textContent!.trim())).toEqual([saved]);
  expect(search(el).getAttribute('aria-activedescendant')).toBe(selected[0].id);
  expect(search(el).placeholder).toBe(saved);
});

it('finds zones by any part of their name, spaces standing for underscores, and chooses one with the keyboard', async () => {
  const store = settings();
  const el = await calendarPage(store);
  await openZones(el);

  await type(el, 'tokyo');
  expect(zoneNames(el)).toEqual(['Asia/Tokyo']);

  await type(el, 'los angeles');
  expect(zoneNames(el)).toContain('America/Los_Angeles');

  await type(el, 'america/');
  const found = zoneNames(el);
  expect(found).toContain(saved);
  expect(search(el).getAttribute('aria-activedescendant')).toBe(zones(el)[0].id);
  await press(el, 'ArrowDown');
  expect(search(el).getAttribute('aria-activedescendant')).toBe(zones(el)[1].id);
  await press(el, 'ArrowUp');
  await press(el, 'ArrowUp');
  expect(search(el).getAttribute('aria-activedescendant')).toBe(zones(el)[0].id);
  await press(el, 'ArrowDown');
  await press(el, 'Enter');

  await waitFor(() => el.displayZone.name === found[1], `the calendar drawn in ${found[1]}`);
  expect(isOpen(el)).toBe(false);
  expect(store.updateSettings).not.toHaveBeenCalled();
});

it('says so when no zone matches, and Enter then chooses nothing', async () => {
  const el = await calendarPage();
  await openZones(el);

  await type(el, 'nowhere at all');
  expect(zones(el)).toEqual([]);
  expect(text(picker(el), '.empty')).toBe('calendar.noZones');
  expect(search(el).hasAttribute('aria-activedescendant')).toBe(false);

  await press(el, 'Enter');
  expect(isOpen(el)).toBe(true);
  expect(el.displayZone.name).toBe(saved);
});

it('leaves the Enter that picks an IME candidate to the IME', async () => {
  const el = await calendarPage();
  await openZones(el);
  await type(el, 'tokyo');

  await press(el, 'Enter', { isComposing: true });
  await press(el, 'Enter', { keyCode: 229 });
  expect(isOpen(el)).toBe(true);
  expect(el.displayZone.name).toBe(saved);

  await press(el, 'Enter');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');
});

it('starts a new search each time it opens', async () => {
  const el = await calendarPage();
  await openZones(el);
  await type(el, 'tokyo');
  await press(el, 'Escape');
  await waitFor(() => !zoneSubmenu(el).openState, 'the zones closed');
  await el.updateComplete;
  expect(el.shadowRoot!.querySelector('calendar-zone-picker')).toBeNull();
  // Escape closes the zones alone, and the focus goes back to their item.
  expect(isOpen(el)).toBe(true);
  await waitFor(() => el.shadowRoot!.activeElement === shadow(el, '.toolbar-menu [data-view="zone"]'), 'the focus on Time zone');

  await openZones(el);
  expect(search(el).value).toBe('');
  expect(zones(el).length).toBeGreaterThan(1);
});

it('draws a zone chosen in the toolbar without saving it', async () => {
  const store = settings();
  const el = await calendarPage(store);
  expect(await chipZone(el)).toBeUndefined();

  await choose(el, 'Asia/Tokyo');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');
  await el.updateComplete;

  expect(await chipZone(el)).toBe('Asia/Tokyo');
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
  // The newly saved zone is in use, and the chip goes with the chosen one.
  expect(await chipZone(el)).toBeUndefined();

  store.save({ hiddenCalendars: [] });
  await el.updateComplete;
  expect(el.displayZone.name).toBe('Europe/Paris');
});

it('returns to the saved preference when the saved zone is chosen again, from the chip, which then goes', async () => {
  const store = settings();
  const el = await calendarPage(store);
  await choose(el, 'Asia/Tokyo');
  await waitFor(() => el.displayZone.name === 'Asia/Tokyo', 'the calendar drawn in Asia/Tokyo');

  await waitFor(() => !!chip(el), 'the chip');
  const named = chip(el)!;
  await named.updateComplete;
  shadow(named, 'alps-button.chip').click();
  await waitFor(() => shadowAll(named, '[role="option"]').length > 0, 'the chip\'s zones');
  shadowAll(named, '[role="option"]').find(option => option.querySelector('.name')!.textContent!.trim() === saved)!.click();
  await waitFor(() => el.displayZone.name === saved, `the calendar drawn in ${saved} again`);
  await waitFor(() => !chip(el), 'the chip gone');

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
  expect(await chipZone(el)).toBeUndefined();
});
