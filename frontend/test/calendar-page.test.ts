/**
 * The calendar page's navigation: reading a link, stepping by a period, and
 * which day a view switch lands on.
 *
 * The methods are called on an element that is never connected, so nothing is
 * fetched; navigation is observed through the hash it writes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService, type EventData } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { I18nStore } from '../src/store/i18n-store';
import { HttpStatusError } from '../src/utils/fetch-utils';
import { cleanup, mount, record, shadow, shadowAll, waitFor } from './helpers/dom';

type Page = HTMLElement & { currentDate: Date; viewMode: string; searchQuery: string };

function page(date: Date, mode = 'month'): Page {
  const el = document.createElement('calendar-page') as Page;
  el.currentDate = date;
  el.viewMode = mode;
  return el;
}

const call = (el: Page, method: string, ...args: unknown[]) => (el as any)[method](...args);
const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

afterEach(() => {
  window.location.hash = '';
  vi.useRealTimers();
});

describe('CalDAV storage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  const reports = {
    calendars: [
      { name: 'Work', description: '', path: '/calendar/work/', quota: { usedBytes: 4096, availableBytes: 2048 } },
      { name: 'Personal', description: '', path: '/calendar/personal/', quota: { availableBytes: 512 } },
      { name: 'Unknown', description: '', path: '/calendar/unknown/' },
      { name: 'Shared Team', description: '', path: '/calendar/delegated/', delegated: true, readOnly: true },
    ],
    quota: { usedBytes: 1048576, availableBytes: 0 },
  };

  async function mountPage(
    listing: { calendars: typeof reports.calendars; quota?: typeof reports.quota } = reports,
    storageItems: () => Promise<{ items: Array<{ path: string; uid: string; summary: string; calendar: string; bytes: number }>; partial: boolean }> =
      async () => ({ items: [], partial: false }),
  ) {
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue(listing);
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    const fetchStorage = vi.spyOn(calendarService, 'fetchStorageItems').mockImplementation(storageItems);
    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.calendars.length === listing.calendars.length, 'to finish loading');
    await el.updateComplete;
    return { el, fetchStorage };
  }

  async function openStorageFromMenu(el: any, calendarPath: string) {
    const row = Array.from(el.shadowRoot.querySelectorAll('.calendar-item') as NodeListOf<HTMLElement>)
      .find(item => item.querySelector(`.calendar-control[data-calendar-path="${calendarPath}"]`));
    expect(row).toBeTruthy();
    const button = Array.from(row!.querySelectorAll<HTMLButtonElement>('.calendar-actions .dropdown-item'))
      .find(item => item.textContent?.includes('Calendar storage'));
    expect(button).toBeTruthy();
    button!.click();
    await el.updateComplete;
    const dialog = el.shadowRoot.querySelector('calendar-storage-dialog') as any;
    expect(dialog).toBeTruthy();
    await dialog.updateComplete;
    return dialog;
  }

  it('does not show a storage section in the Calendar sidebar', async () => {
    const { el } = await mountPage();
    expect(el.shadowRoot.querySelector('details.calendar-storage')).toBeNull();
  });

  it('opens a calendar storage dialog from the calendar kebab menu with that calendar scope, home quota, and largest events', async () => {
    const { el, fetchStorage } = await mountPage(reports, async () => ({
      items: [
        { path: '/calendar/work/big.ics', uid: 'big-1', summary: 'Quarterly deck', calendar: 'Work', bytes: 16384 },
        { path: '/calendar/work/small.ics', uid: 'small-1', summary: 'Quick sync', calendar: 'Work', bytes: 512 },
      ],
      partial: false,
    }));

    const dialog = await openStorageFromMenu(el, '/calendar/work/');
    expect(fetchStorage).toHaveBeenCalledWith(expect.any(AbortSignal), '/calendar/work/');
    await waitFor(() => dialog.shadowRoot.querySelectorAll('ol li').length === 2, 'largest events to load');

    const scopes = Array.from(dialog.shadowRoot.querySelectorAll('ul.storage-scopes li') as NodeListOf<HTMLElement>, item => ({
      scope: item.querySelector('bdi')?.textContent,
      amounts: Array.from(item.querySelectorAll('dd'), dd => dd.textContent?.trim()),
    }));
    expect(scopes).toEqual([
      { scope: 'Work', amounts: ['4 KB', '2 KB'] },
      { scope: 'Calendar home', amounts: ['1 MB', '0 B'] },
    ]);

    const items = Array.from(dialog.shadowRoot.querySelectorAll('ol li') as NodeListOf<HTMLElement>, item => ({
      summary: item.querySelector('a')?.textContent?.trim(),
      size: item.querySelector('.storage-size')?.textContent?.trim(),
      href: item.querySelector('a')?.getAttribute('href'),
    }));
    expect(items).toEqual([
      { summary: 'Quarterly deck', size: '16 KB', href: expect.stringContaining('eventUID=big-1') },
      { summary: 'Quick sync', size: '512 B', href: expect.stringContaining('eventUID=small-1') },
    ]);

    // Clicking an event link closes the storage dialog so Event details opens cleanly.
    dialog.shadowRoot.querySelector('ol li a')!.click();
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('calendar-storage-dialog')).toBeNull();
  });

  it('shows only reported quota figures for the chosen calendar and omits missing quotas', async () => {
    const { el } = await mountPage();
    const personal = await openStorageFromMenu(el, '/calendar/personal/');
    const scopes = Array.from(personal.shadowRoot.querySelectorAll('ul.storage-scopes li') as NodeListOf<HTMLElement>, item => ({
      scope: item.querySelector('bdi')?.textContent,
      amounts: Array.from(item.querySelectorAll('dd'), dd => dd.textContent?.trim()),
    }));
    expect(scopes).toEqual([
      { scope: 'Personal', amounts: ['512 B'] },
      { scope: 'Calendar home', amounts: ['1 MB', '0 B'] },
    ]);
    cleanup();

    const noQuotaListing = { calendars: reports.calendars.map(({ quota, ...calendar }) => calendar), quota: undefined };
    const { el: elNoQuota } = await mountPage(noQuotaListing);
    const unknown = await openStorageFromMenu(elNoQuota, '/calendar/unknown/');
    await waitFor(() => unknown.shadowRoot.querySelector('[role=status]')?.textContent?.includes('did not report any event sizes'), 'empty status');
    expect(unknown.shadowRoot.querySelector('dl')).toBeNull();
  });

  it('omits Calendar home quota for delegated calendars while loading that calendar’s event sizes', async () => {
    const { el, fetchStorage } = await mountPage(reports, async () => ({
      items: [{ path: '/calendar/delegated/a.ics', uid: 'del-1', summary: 'Team offsite', calendar: 'Shared Team', bytes: 8192 }],
      partial: false,
    }));
    const dialog = await openStorageFromMenu(el, '/calendar/delegated/');
    expect(fetchStorage).toHaveBeenCalledWith(expect.any(AbortSignal), '/calendar/delegated/');
    await waitFor(() => dialog.shadowRoot.querySelectorAll('ol li').length === 1, 'delegated item to load');
    expect(dialog.shadowRoot.querySelector('dl')).toBeNull();
    expect(dialog.shadowRoot.textContent).not.toContain('Calendar home');
  });

  it('never shows one calendar\'s events under another calendar', async () => {
    vi.spyOn(calendarService, 'fetchStorageItems').mockImplementation(async (_signal, path) => ({
      items: [{ path: `${path}big.ics`, uid: 'big', summary: 'Big', calendar: '', bytes: 4096 }],
      partial: false,
    }));
    const dialog = await mount<any>('calendar-storage-dialog', {
      i18nStore: new I18nStore(),
      calendar: { name: 'Work', description: '', path: '/calendar/work/' },
    });
    await waitFor(() => dialog.shadowRoot.querySelectorAll('ol li').length === 1, 'Work sizes to load');

    const rendered: string[][] = [];
    const render = dialog.render.bind(dialog);
    vi.spyOn(dialog, 'render').mockImplementation(() => {
      rendered.push((dialog.items?.items ?? []).map((item: { path: string }) => item.path));
      return render();
    });
    dialog.calendar = { name: 'Personal', description: '', path: '/calendar/personal/' };
    await waitFor(() => dialog.shadowRoot.querySelector('ol li a')?.getAttribute('href')?.includes('personal'), 'Personal sizes to load');
    expect(rendered.flat().filter(path => !path.startsWith('/calendar/personal/'))).toEqual([]);
  });

  it('reports partial or failed scans and aborts an in-flight read when closed', async () => {
    let signalSeen: AbortSignal | undefined;
    let rejectPending: (err: Error) => void = () => {};
    const { el } = await mountPage(reports, () => new Promise((_, reject) => {
      rejectPending = reject;
    }));
    vi.spyOn(calendarService, 'fetchStorageItems').mockImplementation((signal) => {
      signalSeen = signal;
      return new Promise((_, reject) => { rejectPending = reject; });
    });

    const dialog = await openStorageFromMenu(el, '/calendar/work/');
    // Inside the dialog's own status region, which stays to announce what the
    // read finds, so the loader is not a second one.
    const loader = dialog.shadowRoot.querySelector('[role=status] alps-loader');
    expect(loader?.text).toContain('Loading event sizes');
    expect(loader?.getAttribute('role')).toBe('none');
    expect(signalSeen?.aborted).toBe(false);

    expect(dialog.shadowRoot.querySelector('button.btn-cancel')).toBeNull();
    const closeButton = dialog.shadowRoot.querySelector('alps-button[slot="actions"]') as (HTMLElement & { variant?: string; updateComplete?: Promise<unknown> }) | null;
    expect(closeButton?.variant).toBe('normal');
    expect(closeButton?.textContent?.trim()).toBe('Close');
    await waitFor(() => closeButton?.shadowRoot?.activeElement?.tagName === 'BUTTON', 'Close button to receive initial focus');
    closeButton!.click();
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('calendar-storage-dialog')).toBeNull();
    expect(signalSeen?.aborted).toBe(true);
    rejectPending(new Error('aborted'));

    vi.spyOn(calendarService, 'fetchStorageItems').mockResolvedValue({
      items: [{ path: '/calendar/work/part.ics', uid: 'part-1', summary: 'Large agenda', calendar: 'Work', bytes: 2048 }],
      partial: true,
    });
    const partialDialog = await openStorageFromMenu(el, '/calendar/work/');
    await waitFor(() => partialDialog.shadowRoot.querySelector('[role=status]')?.textContent?.includes('Only part of this calendar'), 'partial notice');
    (partialDialog.shadowRoot.querySelector('alps-button[slot="actions"]') as HTMLElement)!.click();
    await el.updateComplete;

    vi.spyOn(calendarService, 'fetchStorageItems').mockRejectedValue(new Error('server error'));
    const failedDialog = await openStorageFromMenu(el, '/calendar/work/');
    await waitFor(() => failedDialog.shadowRoot.querySelector('[role=status]')?.textContent?.includes('could not be loaded'), 'failure notice');
  });
});

describe('calendar kebab menu sections', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  function menuLayout(row: Element) {
    const popup = row.querySelector('.calendar-actions alps-popup')!;
    return Array.from(popup.children)
      .filter(child => child.getAttribute('slot') !== 'trigger')
      .map(child => child.tagName === 'HR' && child.classList.contains('dropdown-divider')
        ? '—'
        : child.textContent?.trim() ?? '');
  }

  it('separates logical sections with hr dividers without leading, trailing, or adjacent dividers', async () => {
    const store = Object.assign(new EventTarget(), {
      getState: () => ({ defaultEventCalendar: '', calendarOrder: [] }),
      updateSettings: vi.fn(),
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [
        { path: '/dav/default/', name: 'Default', description: '', color: '#2563eb' },
        { path: '/dav/work/', name: 'Work', description: '', color: '#16a34a', includeInFreeBusy: true },
        { path: '/dav/readonly/', name: 'Holidays', description: '', color: '#d97706', readOnly: true },
        { path: '/dav/writer/', name: 'Team', description: '', color: '#9333ea', delegated: true },
      ],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
    vi.spyOn(calendarService, 'fetchCalendarSharing').mockResolvedValue({ available: true, sharees: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    await waitFor(() => el.calendars.length === 4, 'calendars to load');
    await el.updateComplete;

    const rows = Array.from(el.shadowRoot.querySelectorAll('.calendar-item:not(.tasks-toggle)')) as HTMLElement[];
    const [defaultRow, workRow, readOnlyRow, delegatedWriterRow] = rows;

    workRow.querySelector('.calendar-actions alps-popup')!.dispatchEvent(new CustomEvent('popup-open'));
    await waitFor(() => menuLayout(workRow).includes('Share…'), 'sharing action to appear');

    expect(menuLayout(workRow)).toEqual([
      'Set as default for new events', 'Rename', 'Description', 'Color',
      '—',
      'Import events', 'Export calendar', 'Calendar storage',
      '—',
      'Move Up', 'Move Down',
      '—',
      'Include in free/busy', 'Share…',
      '—',
      'Delete',
    ]);
    expect(menuLayout(defaultRow)).toEqual([
      'Set as default for new events', 'Rename', 'Description', 'Color',
      '—',
      'Import events', 'Export calendar', 'Calendar storage',
      '—',
      'Move Up', 'Move Down',
    ]);
    expect(menuLayout(readOnlyRow)).toEqual([
      'Export calendar', 'Calendar storage',
      '—',
      'Move Up', 'Move Down',
    ]);
    expect(menuLayout(delegatedWriterRow)).toEqual([
      'Set as default for new events',
      '—',
      'Import events', 'Export calendar', 'Calendar storage',
      '—',
      'Move Up', 'Move Down',
    ]);
  });

  it('keeps the focused Delete action when the sharing section appears', async () => {
    type Sharing = Awaited<ReturnType<typeof calendarService.fetchCalendarSharing>>;
    let resolveSharing!: (value: Sharing) => void;
    const availability = new Promise<Sharing>(resolve => { resolveSharing = resolve; });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [
        { path: '/dav/default/', name: 'Default', description: '', color: '#2563eb' },
        { path: '/dav/work/', name: 'Work', description: '', color: '#16a34a' },
      ],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
    vi.spyOn(calendarService, 'fetchCalendarSharing').mockReturnValue(availability);
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.calendars.length === 2, 'calendars to load');
    await el.updateComplete;

    const [, workRow] = Array.from(el.shadowRoot.querySelectorAll('.calendar-item:not(.tasks-toggle)')) as HTMLElement[];
    const popup = workRow.querySelector('.calendar-actions alps-popup') as HTMLElement & { openState: boolean; updateComplete: Promise<unknown> };
    const trigger = popup.querySelector('[slot="trigger"]')!.shadowRoot!.querySelector('button')!;
    trigger.focus();
    trigger.click();
    await popup.updateComplete;
    expect(popup.openState).toBe(true);
    const remove = popup.querySelector<HTMLButtonElement>('.text-danger')!;
    const items = Array.from(popup.querySelectorAll('button.dropdown-item:not([disabled])'));
    let focused = trigger;
    for (const _ of items.slice(0, items.indexOf(remove) + 1)) {
      focused.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }));
      focused = el.shadowRoot.activeElement;
    }
    expect(el.shadowRoot.activeElement).toBe(remove);

    resolveSharing({ available: true, sharees: [] });
    await waitFor(() => Array.from(popup.querySelectorAll('button')).some(item => item.textContent?.includes('Share…')), 'sharing action to appear');
    expect(el.shadowRoot.activeElement).toBe(remove);

    remove.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, composed: true }));
    expect(el.shadowRoot.activeElement?.textContent?.trim()).toBe('Share…');
  });

  it('omits separators when a calendar menu only has a single section', async () => {
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ path: '/dav/readonly/', name: 'Holidays', description: '', color: '#d97706', readOnly: true }],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.calendars.length === 1, 'calendar to load');
    await el.updateComplete;

    const row = el.shadowRoot.querySelector('.calendar-item:not(.tasks-toggle)') as HTMLElement;
    expect(menuLayout(row)).toEqual(['Export calendar', 'Calendar storage']);
  });
});

describe('calendar sharing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  async function openCalendarMenu(available: boolean, readOnly = false) {
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ name: 'Work', description: '', path: '/calendar/work/', readOnly }],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    const lookup = vi.spyOn(globalThis, 'fetch').mockImplementation(async href =>
      String(href).endsWith('/sharing') ? Response.json({ available, sharees: [] }) : Response.json({ invitations: [] }));
    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.calendars.length === 1, 'the calendars to load');
    const menu = shadow(el, '.calendar-actions alps-popup');
    menu.dispatchEvent(new CustomEvent('popup-open'));
    if (!readOnly) {
      await waitFor(() => lookup.mock.calls.some(([href]) => String(href).endsWith('/sharing')), 'the sharing capability check');
    }
    await el.updateComplete;
    return { menu, lookup };
  }

  it('offers Share for a calendar whose server confirms that access can be managed', async () => {
    const { menu } = await openCalendarMenu(true);
    await waitFor(() => menu.textContent?.includes('Share…'), 'the Share action');
  });

  it('keeps the action out of the menu when sharing is unavailable', async () => {
    const { menu } = await openCalendarMenu(false);
    expect(menu.textContent).not.toContain('Share…');
  });

  it('skips the sharing probe on read-only calendars', async () => {
    const { menu, lookup } = await openCalendarMenu(true, true);
    expect(lookup.mock.calls.some(([href]) => String(href).endsWith('/sharing'))).toBe(false);
    expect(menu.textContent).not.toContain('Share…');
  });

  it('shows confirmed access and restores the selection if a write is refused', async () => {
    const sharee = { href: 'mailto:teammate@example.com', access: 'read-write', status: 'accepted' };
    const request = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ available: true, sharees: [{ ...sharee, access: 'read' }] }))
      .mockResolvedValueOnce(Response.json({ error: 'refused' }, { status: 403 }));
    const el = await mount<any>('calendar-share-dialog', {
      calendar: { name: 'Work', description: '', path: '/calendar/work/' },
      sharees: [sharee],
      i18nStore: new I18nStore(),
    });
    const field = shadow<HTMLElement & { updateComplete: Promise<boolean> }>(el, 'li alps-select');
    await field.updateComplete;
    const access = shadow<HTMLSelectElement>(field, 'select[aria-label]');
    expect(access.value).toBe('read-write');
    access.value = 'read';
    access.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => shadow(el, '[role=status]').textContent?.includes('Sharing updated.'), 'confirmed access');
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ href: sharee.href, access: 'read' });
    expect(access.value).toBe('read');

    access.value = 'read-write';
    access.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => shadow(el, '[role=alert]').textContent?.includes('refused this change'), 'the server refusal');
    expect(access.value).toBe('read');
  });
});

describe('stepping by a period', () => {
  const step = (date: Date, mode: string, offset: number) => {
    window.location.hash = '';
    call(page(date, mode), 'changeDate', offset);
    return window.location.hash;
  };

  it('moves a month without skipping one from the end of a long month', () => {
    expect(step(new Date(2024, 0, 31), 'month', 1)).toBe('#/calendar/month/2024-02');
    expect(step(new Date(2024, 2, 31), 'month', -1)).toBe('#/calendar/month/2024-02');
    expect(step(new Date(2024, 11, 15), 'month', 1)).toBe('#/calendar/month/2025-01');
  });

  it('moves a year from the 29th of February', () => {
    expect(step(new Date(2024, 1, 29), 'year', 1)).toBe('#/calendar/year/2025');
  });

  it('moves a week or a day across month and year ends', () => {
    expect(step(new Date(2024, 8, 29), 'week', 1)).toBe('#/calendar/week/2024-10-06');
    expect(step(new Date(2024, 11, 31), 'day', 1)).toBe('#/calendar/day/2025-01-01');
  });
});

describe('reading a link', () => {
  const read = (el: Page, hash: string) => {
    window.location.hash = hash;
    return call(el, 'parseHash');
  };

  it('opens the month linked to, from the last day of a longer month', () => {
    const el = page(new Date(2024, 0, 31));
    expect(read(el, '#/calendar/month/2024-04')).toBe(true);
    expect(ymd(el.currentDate)).toEqual([2024, 4, 1]);
  });

  it('opens the day linked to, from the 31st', () => {
    const el = page(new Date(2024, 0, 31), 'month');
    expect(read(el, '#/calendar/day/2024-02-15')).toBe(true);
    expect(el.viewMode).toBe('day');
    expect(ymd(el.currentDate)).toEqual([2024, 2, 15]);
  });

  it('reads a year and a search query', () => {
    const el = page(new Date(2024, 5, 10));
    expect(read(el, '#/calendar/year/2030?q=team%20sync')).toBe(true);
    expect(el.viewMode).toBe('year');
    expect(el.currentDate.getFullYear()).toBe(2030);
    expect(el.searchQuery).toBe('team sync');
  });

  it('reports no change for a link to what is already shown, or one that is not the calendar\'s', () => {
    const el = page(new Date(2024, 0, 1));
    expect(read(el, '#/calendar/month/2024-01')).toBe(false);
    expect(read(el, '#/mailbox/INBOX')).toBe(false);
  });

  it('ignores a view it does not have', () => {
    const el = page(new Date(2024, 0, 1));
    read(el, '#/calendar/decade/2024-01');
    expect(el.viewMode).toBe('month');
  });

  it('completes a bare calendar link to the current view and date, in place', () => {
    const el = page(new Date(2024, 6, 4), 'week');
    window.location.hash = '#/calendar';
    const before = history.length;
    // Nothing on screen changes, so there is nothing to fetch.
    expect(call(el, 'parseHash')).toBe(false);
    expect(window.location.hash).toBe('#/calendar/week/2024-07-04');
    // The tab's link is the entry; the completion is not a second one.
    expect(history.length).toBe(before);
  });

  it('asks for a fetch when completing a bare link ends a search', () => {
    // replaceState fires no hashchange, so the answer is the only thing that
    // makes the caller load what the completed address shows.
    const el = page(new Date(2024, 6, 4), 'week');
    el.searchQuery = 'standup';
    expect(read(el, '#/calendar')).toBe(true);
    expect(window.location.hash).toBe('#/calendar/week/2024-07-04');
  });
});

describe('switching view', () => {
  const switchTo = (el: Page, mode: string) => {
    window.location.hash = '';
    call(el, 'setViewMode', mode);
    return window.location.hash;
  };

  it('lands on today when the period being left contains it', () => {
    vi.useFakeTimers({ now: new Date(2024, 8, 20, 9) });
    // A month hash anchors the date to the 1st, which is not a day anyone chose.
    expect(switchTo(page(new Date(2024, 8, 1), 'month'), 'day')).toBe('#/calendar/day/2024-09-20');
    expect(switchTo(page(new Date(2024, 8, 18), 'week'), 'day')).toBe('#/calendar/day/2024-09-20');
    expect(switchTo(page(new Date(2024, 0, 1), 'year'), 'week')).toBe('#/calendar/week/2024-09-20');
  });

  it('keeps the anchor for a period the user navigated to', () => {
    vi.useFakeTimers({ now: new Date(2024, 8, 20, 9) });
    expect(switchTo(page(new Date(2024, 2, 1), 'month'), 'day')).toBe('#/calendar/day/2024-03-01');
    expect(switchTo(page(new Date(2024, 2, 1), 'month'), 'year')).toBe('#/calendar/year/2024');
  });

  it('opens a picked date in day view', () => {
    const el = page(new Date(2024, 8, 1), 'month');
    window.location.hash = '';
    call(el, 'handleDateSelected', new Date(2024, 8, 17));
    expect(window.location.hash).toBe('#/calendar/day/2024-09-17');
  });
});

describe('the Today button', () => {
  it.each([
    ['month', '2026-09'],
    ['year', '2026'],
    ['week', '2026-09-14'],
    ['agenda', '2026-09-14'],
    ['day', '2026-09-14'],
  ])('returns to today without leaving %s view', (mode, date) => {
    vi.useFakeTimers({ now: new Date(2026, 8, 14, 10) });
    call(page(new Date(2025, 3, 1), mode), 'goToToday');
    expect(window.location.hash).toBe(`#/calendar/${mode}/${date}`);
  });
});

describe('week start dynamic change', () => {
  it('refetches data when weekStart changes while on week view', () => {
    const el = page(new Date(2024, 8, 18), 'week') as any;
    let fetched = 0;
    el.fetchData = () => { fetched++; return Promise.resolve(); };
    let weekStartVal = 1;
    el.settingsStore = {
      getState: () => ({ weekStart: weekStartVal }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    if (typeof el.connectedCallback === 'function') {
      // simulate connection or initialize lastWeekStart
      el._lastWeekStart = 1;
    }
    call(el, '_handleSettingsChange');
    expect(fetched).toBe(0);

    // weekStart changed from 1 (Monday) to 0 (Sunday)
    weekStartVal = 0;
    call(el, '_handleSettingsChange');
    expect(fetched).toBe(1);
  });

  it('does not refetch data when weekStart changes while on month or day view', () => {
    const el = page(new Date(2024, 8, 18), 'month') as any;
    let fetched = 0;
    el.fetchData = () => { fetched++; return Promise.resolve(); };
    let weekStartVal = 1;
    el.settingsStore = {
      getState: () => ({ weekStart: weekStartVal }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    el._lastWeekStart = 1;
    weekStartVal = 0;
    call(el, '_handleSettingsChange');
    expect(fetched).toBe(0);
  });
});

/**
 * The delete confirmations speak the user's language. Their messages were
 * English literals in the page template, under a title and buttons that were
 * already translated.
 */
describe('the delete confirmations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  async function germanPage() {
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [{ name: 'Arbeit', description: '', path: '/cal/work/' }], scheduling: 'email' });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 } as any);
    const i18nStore = new I18nStore();
    await i18nStore.setLanguage('de');
    const el = await mount<any>('calendar-page', { i18nStore });
    await waitFor(() => el.calendars.length === 1, 'the calendars to load');
    return el;
  }

  /** What the dialog shows: its message is the fallback content of its slot. */
  async function shown(el: any) {
    const confirm = shadow<any>(el, 'ui-confirm');
    await confirm.updateComplete;
    return { heading: confirm.heading, message: confirm.shadowRoot.querySelector('slot:not([name])').textContent.trim() };
  }

  it('asks before deleting a calendar, naming it exactly as typed', async () => {
    const el = await germanPage();
    call(el, 'handleDeleteCalendar', { name: 'Q&A <team> "x"', path: '/cal/work/' });
    await el.updateComplete;
    expect(await shown(el)).toEqual({
      heading: 'Kalender löschen',
      message: 'Möchten Sie den Kalender "Q&A <team> "x"" wirklich löschen?',
    });
  });

  it('asks before deleting an event, or a task from the calendar, each by its own name', async () => {
    const el = await germanPage();
    el.eventToDelete = { uid: 'e', summary: 'Review', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z', path: '/cal/work/e.ics' };
    await el.updateComplete;
    expect(await shown(el)).toEqual({ heading: 'Ereignis löschen', message: 'Möchten Sie dieses Ereignis wirklich löschen?' });

    const task = { uid: 't', summary: 'Report', path: '/cal/work/t.ics' };
    el.eventToDelete = { ...task, task };
    await el.updateComplete;
    expect(await shown(el)).toEqual({ heading: 'Aufgabe löschen', message: 'Möchten Sie diese Aufgabe wirklich löschen?' });
  });
});

describe('rendering a recurring event', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  async function laterOccurrencePage(masterFields: Partial<EventData> = {}, occurrenceFields: Partial<EventData> = {}) {
    const calendar = { name: 'Work', description: '', path: '/cal/work/' };
    const master: EventData = {
      uid: 'review', summary: 'Review', path: '/cal/work/review.ics', calendarPath: calendar.path,
      start: '2026-09-14T09:00:00Z', end: '2026-09-14T10:00:00Z', rrule: 'FREQ=WEEKLY', etag: 'v2',
      ...masterFields,
    };
    const moved = {
      ...master, summary: 'Moved review', start: '2026-09-23T14:00:00Z', end: '2026-09-23T15:00:00Z',
      rrule: undefined, recurrenceId: '2026-09-21T09:00:00Z',
      ...occurrenceFields,
    };
    const listing = { events: [moved], series: { [master.path]: master } };
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [calendar] });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue(listing);
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    window.location.hash = '#/calendar/month/2026-09';
    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.events.length === 1, 'the occurrence to load');
    await el.updateComplete;
    const month = shadow<HTMLElement & { events: EventData[] }>(el, 'calendar-month-view');
    return { el, month, master, moved };
  }

  /** Opens the occurrence in the panel beside the calendar and presses its pen or its bin. */
  async function press(el: any, month: HTMLElement & { events: EventData[] }, button: '.edit-btn' | '.delete-btn') {
    month.dispatchEvent(new CustomEvent('open-event', { detail: { event: month.events[0] }, bubbles: true, composed: true }));
    await waitFor(() => !!el.shadowRoot.querySelector('event-panel'), 'the event panel');
    const panel = shadow<any>(el, 'event-panel');
    await panel.updateComplete;
    shadow(panel, button).click();
    await el.updateComplete;
  }

  /** The editor open in the panel, in the page's language. */
  async function editorOf(el: any) {
    await waitFor(() => !!el.shadowRoot.querySelector('calendar-event-editor'), 'the editor');
    const editor = shadow<any>(el, 'calendar-event-editor');
    editor.i18nStore = el.i18nStore;
    editor.requestUpdate();
    await editor.updateComplete;
    return editor;
  }

  it('shows the moved occurrence and edits from the original series anchor', async () => {
    const { el, month, master, moved } = await laterOccurrencePage();
    expect(month.events[0]).toMatchObject(moved);

    await press(el, month, '.edit-btn');
    await el.updateComplete;
    expect(shadow<HTMLElement & { event: EventData }>(el, 'calendar-event-editor').event).toEqual(master);
  });

  it('names the series in the editor and preserves its start when renaming from a later occurrence', async () => {
    const { el, month, master } = await laterOccurrencePage();
    const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ path: master.path, ok: 'true' });

    await press(el, month, '.edit-btn');
    const modal = await editorOf(el);
    expect(shadow(modal, '.heading').textContent).toBe('Edit entire series');

    modal.summary = 'Weekly review';
    await modal.handleSave();
    expect(update).toHaveBeenCalledWith(master.path, expect.objectContaining({
      summary: 'Weekly review', rrule: master.rrule, etag: master.etag,
      start: new Date(master.start).toISOString(), end: new Date(master.end).toISOString(),
    }));
  });

  it('spells out that deleting a later occurrence removes every occurrence and waits for confirmation', async () => {
    const { el, month, master } = await laterOccurrencePage();
    const remove = vi.spyOn(calendarService, 'deleteEvent').mockResolvedValue({ ok: 'true' });
    const chooseDelete = () => press(el, month, '.delete-btn');

    await chooseDelete();
    await el.updateComplete;
    const confirm = shadow<any>(el, 'ui-confirm');
    expect(confirm.heading).toBe('Delete entire series');
    expect(confirm.message).toBe('Delete every occurrence of this recurring event?');
    expect(remove).not.toHaveBeenCalled();

    await confirm.updateComplete;
    shadow(confirm, 'alps-button[variant="text"]').click();
    await el.updateComplete;
    expect(remove).not.toHaveBeenCalled();

    await chooseDelete();
    await el.updateComplete;
    const apply = shadow<any>(el, 'ui-confirm');
    await apply.updateComplete;
    shadow(apply, 'alps-button[variant="danger"]').click();
    expect(remove).toHaveBeenCalledWith(master.path, expect.objectContaining({ notify: true }));
  });

  it('bases the whole-series delete prompt on the series guest list', async () => {
    const { el, month } = await laterOccurrencePage({
      role: 'organizer', attendees: [{ email: 'guest@example.test' }],
    }, { role: undefined, attendees: [] });
    await press(el, month, '.delete-btn');
    await el.updateComplete;
    expect(shadow(el, 'ui-confirm.delete-meeting').getAttribute('heading')).toBe('Delete entire series');
  });

  it('saves just the later occurrence with its original slot and the listed version', async () => {
    const editable = { etag: 'v2', canEditOccurrence: true };
    const { el, month, master, moved } = await laterOccurrencePage({}, editable);
    const save = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ path: master.path, ok: 'true' });

    // The pen asks what to edit in its menu, not in a dialog.
    await press(el, month, '.edit-btn');
    const panel = shadow<any>(el, 'event-panel');
    const choices = shadowAll(panel, '.edit-menu .dropdown-item');
    expect(choices.map(choice => choice.dataset.scope)).toEqual(['occurrence', 'series']);
    expect(el.shadowRoot.querySelector('ui-confirm')).toBeNull();
    choices[0].click();
    const modal = await editorOf(el);
    expect(shadow(modal, '.heading').textContent).toBe('Edit this occurrence');
    expect(modal.event).toMatchObject(moved);
    expect(modal.shadowRoot.querySelector('#event-repeat')).toBeNull();

    modal.summary = 'Just this review';
    await modal.handleSave();
    expect(save).toHaveBeenCalledWith(master.path, expect.objectContaining({
      summary: 'Just this review',
      start: new Date(moved.start).toISOString(),
      recurrenceId: moved.recurrenceId,
      etag: editable.etag,
      rrule: undefined,
    }));
  });

  describe('dragging an occurrence of a meeting series that keeps its times', () => {
    // The server marks a meeting series the user organizes with occurrences
    // edited on their own seriesDetailsOnly: an entire-series save keeps its
    // times as scheduled.
    const keptSeries = {
      role: 'organizer' as const, organizer: { email: 'me@example.test' },
      attendees: [{ email: 'guest@example.test' }], seriesDetailsOnly: true,
    };
    const drag = (month: HTMLElement, event: EventData) => month.dispatchEvent(new CustomEvent('reschedule-event', {
      detail: { event, move: { date: new Date(2026, 8, 24) } }, bubbles: true, composed: true,
    }));

    it('offers only the occurrence scopes, which can move it, and saves the times alone', async () => {
      const { el, month, moved } = await laterOccurrencePage(keptSeries, {
        seriesDetailsOnly: undefined, canEditOccurrence: true, canEditFollowing: true,
      });
      const update = vi.spyOn(calendarService, 'updateEvent').mockResolvedValue({ ok: 'true', path: moved.path });
      drag(month, month.events[0]);
      await waitFor(() => !!el.shadowRoot.querySelector('ui-confirm'), 'the scope');
      const scope = shadow<any>(el, 'ui-confirm');
      expect(scope.confirmText).toBe('Edit this occurrence');
      expect(scope.secondaryText).toBeUndefined();
      expect(scope.message).toBe('Some occurrences of this series were changed on their own, so the entire series cannot be moved.');
      await scope.updateComplete;
      expect(scope.querySelector('[slot="extra-action"]')?.textContent?.trim()).toBe('Edit this and following occurrences');
      expect(el.shadowRoot.querySelector('calendar-event-editor')).toBeNull();

      scope.dispatchEvent(new CustomEvent('confirm'));
      // The organizer is asked about the guests, as the editor asks.
      await waitFor(() => !!el.shadowRoot.querySelector('ui-confirm.move-notify'), 'the guests question');
      expect(update).not.toHaveBeenCalled();
      shadow(el, 'ui-confirm.move-notify').dispatchEvent(new CustomEvent('confirm'));
      await waitFor(() => update.mock.calls.length > 0, 'the save');
      expect(update).toHaveBeenCalledWith(moved.path, {
        etag: 'v2', resolveFields: ['time'], start: '2026-09-24T14:00:00.000Z', end: '2026-09-24T15:00:00.000Z',
        allDay: false, recurrenceId: moved.recurrenceId, following: undefined, notify: true, lang: 'en',
      });
      await waitFor(() => !!el.shadowRoot.querySelector('event-panel'), 'the occurrence read');
      expect(el.shadowRoot.querySelector('calendar-event-editor')).toBeNull();
    });

    it('refuses the drop, saying why, when no scope can move it', async () => {
      const { el, month } = await laterOccurrencePage(keptSeries, {
        seriesDetailsOnly: undefined, canEditOccurrence: false, canEditFollowing: false,
      });
      const toasts = record<CustomEvent>(window, 'show-toast');

      drag(month, month.events[0]);
      await waitFor(() => toasts.length > 0, 'the refusal');
      await el.updateComplete;
      expect(el.shadowRoot.querySelector('calendar-event-editor')).toBeNull();
      expect(el.shadowRoot.querySelector('ui-confirm')).toBeNull();
      expect(toasts.map(toast => toast.detail.message)).toEqual([
        'Some occurrences of this series were changed on their own, so the entire series cannot be moved.',
      ]);
    });
  });

  it('offers a scoped delete and waits for another confirmation before deleting the entire series', async () => {
    const editable = { etag: 'v2', canEditOccurrence: true };
    const { el, month, master, moved } = await laterOccurrencePage({}, editable);
    const remove = vi.spyOn(calendarService, 'deleteEvent').mockResolvedValue({ ok: 'true' });
    const choose = () => press(el, month, '.delete-btn');

    await choose();
    await el.updateComplete;
    let scope = shadow<any>(el, 'ui-confirm');
    expect(scope.confirmText).toBe('Delete this occurrence');
    scope.dispatchEvent(new CustomEvent('secondary'));
    await el.updateComplete;
    expect(shadow<any>(el, 'ui-confirm').heading).toBe('Delete entire series');
    expect(remove).not.toHaveBeenCalled();
    shadow(el, 'ui-confirm').dispatchEvent(new CustomEvent('cancel'));
    await el.updateComplete;

    await choose();
    await el.updateComplete;
    scope = shadow<any>(el, 'ui-confirm');
    scope.dispatchEvent(new CustomEvent('confirm'));
    expect(remove).toHaveBeenCalledWith(master.path, expect.objectContaining({
      recurrenceId: moved.recurrenceId, etag: editable.etag,
    }));
  });
});

describe('default calendar view', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
  });

  it('applies the account default view once settings finish loading for a bare #/calendar route', async () => {
    const store = Object.assign(new EventTarget(), {
      recordRead: false,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month' },
      updateSettings: vi.fn().mockResolvedValue(undefined),
      getState() { return this.state; },
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [] });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    expect(el.viewMode).toBe('month');

    store.state = { ...store.state, calendarDefaultView: 'week' };
    store.recordRead = true;
    store.dispatchEvent(new Event('change'));
    await el.updateComplete;

    expect(el.viewMode).toBe('week');
    expect(window.location.hash).toMatch(/^#\/calendar\/week\/\d{4}-\d{2}-\d{2}$/);
  });

  it('keeps an explicit view route even after settings load a different default', async () => {
    const store = Object.assign(new EventTarget(), {
      recordRead: false,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month' },
      updateSettings: vi.fn().mockResolvedValue(undefined),
      getState() { return this.state; },
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [] });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar/day/2026-09-16');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    store.state = { ...store.state, calendarDefaultView: 'week' };
    store.recordRead = true;
    store.dispatchEvent(new Event('change'));
    await el.updateComplete;

    expect(el.viewMode).toBe('day');
    expect(window.location.hash).toBe('#/calendar/day/2026-09-16');
  });

  function lastUsedStore(calendarDefaultView: string) {
    const updateSettings = vi.fn(async (updates: Record<string, unknown>) => {
      store.state = { ...store.state, ...updates };
    });
    const store = Object.assign(new EventTarget(), {
      recordRead: true,
      state: {
        sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0,
        calendarDefaultView, calendarLastUsedView: 'week',
      } as Record<string, unknown>,
      getState() { return this.state; },
      updateSettings,
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [] });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    return { store, updateSettings };
  }

  it('opens a bare #/calendar on the last used view and remembers the view the user moves to', async () => {
    const { store, updateSettings } = lastUsedStore('last-used');
    history.replaceState(null, '', '#/calendar');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    expect(el.viewMode).toBe('week');
    expect(updateSettings).not.toHaveBeenCalled();

    window.location.hash = '#/calendar/agenda/2026-09-16';
    await waitFor(() => el.viewMode === 'agenda', 'agenda view');
    expect(updateSettings).toHaveBeenCalledTimes(1);
    expect(updateSettings).toHaveBeenCalledWith({ calendarLastUsedView: 'agenda' });
  });

  it('saves no view while the default is a fixed view', async () => {
    const { store, updateSettings } = lastUsedStore('month');
    history.replaceState(null, '', '#/calendar');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    expect(el.viewMode).toBe('month');

    window.location.hash = '#/calendar/day/2026-09-16';
    await waitFor(() => el.viewMode === 'day', 'day view');
    store.dispatchEvent(new Event('change'));
    await el.updateComplete;
    expect(updateSettings).not.toHaveBeenCalled();
  });
});

describe('jump to date', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
  });

  it('opens the date popover, rejects invalid dates, and jumps to the chosen day', async () => {
    const store = Object.assign(new EventTarget(), {
      recordRead: true,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month' },
      updateSettings: vi.fn().mockResolvedValue(undefined),
      getState() { return this.state; },
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [] });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar/month/2026-09');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    const jumpBtn = el.shadowRoot.querySelector('.title-button');
    expect(jumpBtn).not.toBeNull();
    jumpBtn.click();
    await el.updateComplete;

    const form = el.shadowRoot.querySelector('.jump-date-form') as HTMLFormElement;
    const input = form.querySelector('alps-input') as any;
    input.value = '2026-02-30';
    await input.updateComplete;
    expect(input.checkValidity()).toBe(false);
    input.value = '2030-02-16';
    await input.updateComplete;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(window.location.hash).toBe('#/calendar/day/2030-02-16');
    await waitFor(() => el.viewMode === 'day', 'day view after jump');
    expect(el.viewMode).toBe('day');
  });
});

describe('agenda view', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
  });

  it('opens a 7-day agenda view, filters its events, and steps by 7 days', async () => {
    const store = Object.assign(new EventTarget(), {
      recordRead: true,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month' },
      updateSettings: vi.fn().mockResolvedValue(undefined),
      getState() { return this.state; },
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ path: '/dav/work/', name: 'Work', description: '', color: '#2563eb' }],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({
      events: [
        { uid: 'in', path: '/dav/work/in.ics', calendarPath: '/dav/work/', summary: 'In Agenda', start: '2026-09-16T10:00:00Z', end: '2026-09-16T11:00:00Z' },
        { uid: 'out', path: '/dav/work/out.ics', calendarPath: '/dav/work/', summary: 'Later Month', start: '2026-09-25T10:00:00Z', end: '2026-09-25T11:00:00Z' },
      ],
    });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar/agenda/2026-09-14');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    expect(el.viewMode).toBe('agenda');
    await waitFor(() => el.events.length === 2, 'events to load');
    await el.updateComplete;

    const list = shadow<any>(el, 'calendar-list-view');
    expect(list.events.map((e: any) => e.summary)).toEqual(['In Agenda']);

    el.changeDate(1);
    expect(window.location.hash).toBe('#/calendar/agenda/2026-09-21');
  });
});

describe('month overflow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
  });

  it('keeps the month when +N more is clicked, and reaches agenda from the day\'s list', async () => {
    const store = Object.assign(new EventTarget(), {
      recordRead: true,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month' },
      getState() { return this.state; },
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ path: '/dav/work/', name: 'Work', description: '', color: '#2563eb' }],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({
      events: Array.from({ length: 5 }, (_, i) => ({
        uid: `e${i}`,
        path: `/dav/work/e${i}.ics`,
        calendarPath: '/dav/work/',
        summary: `Event ${i + 1}`,
        start: `2026-09-16T0${i + 1}:00:00Z`,
        end: `2026-09-16T0${i + 2}:00:00Z`,
      })),
    });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar/month/2026-09');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    await waitFor(() => el.events.length === 5, 'events to load');
    await el.updateComplete;

    const month = shadow<any>(el, 'calendar-month-view');
    await month.updateComplete;
    const more = month.shadowRoot.querySelector('button.more-events') as HTMLButtonElement | null;
    expect(more).not.toBeNull();
    more!.click();
    await month.updateComplete;
    expect(window.location.hash).toBe('#/calendar/month/2026-09');
    expect(month.shadowRoot.querySelectorAll('.day-popover .event-chip')).toHaveLength(5);

    (month.shadowRoot.querySelector('.day-popover-date') as HTMLButtonElement).click();
    expect(window.location.hash).toBe('#/calendar/agenda/2026-09-16');
  });
});

describe('calendar keyboard shortcuts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
  });

  it('switches views, steps periods, creates events, and respects the character shortcut preference', async () => {
    const store = Object.assign(new EventTarget(), {
      recordRead: true,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month', keyboardShortcuts: true },
      updateSettings: vi.fn().mockResolvedValue(undefined),
      getState() { return this.state; },
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ path: '/dav/work/', name: 'Work', description: '', color: '#2563eb' }],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar/month/2026-09');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    await waitFor(() => el.calendars.length === 1, 'calendars to load');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }));
    expect(window.location.hash).toBe('#/calendar/agenda/2026-09-01');
    await waitFor(() => el.viewMode === 'agenda', 'agenda view');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(window.location.hash).toBe('#/calendar/agenda/2026-09-08');
    await waitFor(() => el.currentDate.getDate() === 8, 'agenda advanced');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true }));
    await waitFor(() => !!el.shadowRoot.querySelector('calendar-event-editor'), 'a new event in the editor');
    expect(shadow<any>(el, 'calendar-event-editor').event).toBeUndefined();
    shadow(el, 'calendar-event-editor').dispatchEvent(new CustomEvent('cancel-edit'));
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('calendar-event-editor')).toBeNull();

    store.state = { ...store.state, keyboardShortcuts: false };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true, cancelable: true }));
    expect(window.location.hash).toBe('#/calendar/agenda/2026-09-08');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(window.location.hash).toBe('#/calendar/agenda/2026-09-15');
  });
});

describe('calendar sidebar ordering', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
  });

  it('reorders a read-only calendar alongside writable calendars without exposing write actions', async () => {
    const updateSettings = vi.fn().mockResolvedValue(undefined);
    const store = Object.assign(new EventTarget(), {
      recordRead: true,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month', calendarOrder: [] as string[] },
      getState() { return this.state; },
      updateSettings,
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [
        { path: '/dav/work/', name: 'Work', description: '', color: '#2563eb' },
        { path: '/dav/holidays/', name: 'Holidays', description: '', color: '#16a34a', readOnly: true },
      ],
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    const saveOrder = vi.spyOn(calendarService as any, 'reorderCalendars').mockResolvedValue({ persisted: false });
    history.replaceState(null, '', '#/calendar/month/2026-09');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    await waitFor(() => el.calendars.length === 2, 'calendars to load');
    await el.updateComplete;

    const rows = Array.from(el.shadowRoot.querySelectorAll('.calendar-item:not(.tasks-toggle)')) as HTMLElement[];
    expect(rows).toHaveLength(2);
    const readOnlyRow = rows[1];
    const buttons = Array.from(readOnlyRow.querySelectorAll('button.dropdown-item')) as HTMLButtonElement[];
    expect(buttons.map(b => b.textContent?.trim())).toEqual(['Export calendar', 'Calendar storage', 'Move Up', 'Move Down']);

    buttons.find(b => b.textContent?.trim() === 'Move Up')!.click();
    await waitFor(() => updateSettings.mock.calls.length === 1, 'calendarOrder fallback saved');
    expect(saveOrder).toHaveBeenCalledWith(['/dav/holidays/', '/dav/work/']);
    expect(updateSettings).toHaveBeenCalledWith({ calendarOrder: ['/dav/holidays/', '/dav/work/'] });
  });

  it('asks whether to notify guests when deleting this and following occurrences from a past meeting instance of an ongoing series', async () => {
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ path: '/dav/work/', name: 'Work', description: '', color: '#2563eb' }],
      scheduling: 'email',
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar/month/2026-10');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.calendars.length === 1, 'calendars to load');

    call(el, 'askDeleteEvent', {
      uid: 'meeting-edit',
      path: '/dav/work/meeting-edit.ics',
      etag: '"v1"',
      recurrenceId: '2026-10-18T07:00:00Z',
      summary: 'Weekly meeting',
      start: '2026-10-18T07:00:00Z',
      end: '2026-10-18T08:00:00Z',
      ended: true,
      role: 'organizer',
      canEditOccurrence: true,
      canCancelOccurrence: true,
      canCancelFollowing: true,
      canEditFollowing: false,
      seriesMaster: { uid: 'meeting-edit', path: '/dav/work/meeting-edit.ics', summary: 'Weekly meeting', start: '2026-10-18T07:00:00Z', end: '2026-10-18T08:00:00Z', ended: false },
    });
    await el.updateComplete;

    const scopeConfirm = shadow<any>(el, 'ui-confirm');
    await scopeConfirm.updateComplete;
    const followingBtn = scopeConfirm.querySelector('[slot="extra-action"]') as HTMLElement | null;
    expect(followingBtn?.textContent?.trim()).toBe('Delete this and following occurrences');
    followingBtn!.click();
    await el.updateComplete;

    const deleteMeeting = shadow<any>(el, 'ui-confirm.delete-meeting');
    expect(deleteMeeting).not.toBeNull();
    await deleteMeeting.updateComplete;
    expect(deleteMeeting.heading).toBe('Delete this and following occurrences');
  });

  it('skips occurrence delete scope on an organizer meeting range anchor when range cancel is unavailable', async () => {
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: [{ path: '/dav/work/', name: 'Work', description: '', color: '#2563eb' }],
      scheduling: 'email',
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    history.replaceState(null, '', '#/calendar/month/2026-10');

    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.calendars.length === 1, 'calendars to load');

    call(el, 'askDeleteEvent', {
      uid: 'meeting-range',
      path: '/dav/work/meeting-range.ics',
      etag: '"v1"',
      recurrenceId: '2026-10-25T07:00:00Z',
      summary: 'Revised weekly meeting',
      start: '2026-10-25T09:00:00Z',
      end: '2026-10-25T10:00:00Z',
      role: 'organizer',
      attendees: [{ email: 'grace@example.org' }],
      canEditOccurrence: false,
      canEditFollowing: true,
      canCancelOccurrence: false,
      canCancelFollowing: false,
      seriesMaster: { uid: 'meeting-range', path: '/dav/work/meeting-range.ics', summary: 'Weekly meeting', start: '2026-10-18T07:00:00Z', end: '2026-10-18T08:00:00Z', role: 'organizer', attendees: [{ email: 'grace@example.org' }] },
    });
    await el.updateComplete;

    const confirm = shadow<any>(el, 'ui-confirm.delete-meeting');
    expect(confirm).not.toBeNull();
    await confirm.updateComplete;
    expect(confirm.heading).toBe('Delete entire series');
  });
});

describe('delegated calendars', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    window.location.hash = '';
  });

  it('identifies both proxy grants and keeps collection management on owned calendars', async () => {
    const updateSettings = vi.fn().mockResolvedValue(undefined);
    const store = Object.assign(new EventTarget(), {
      recordRead: true,
      state: { sidebarCollapsed: false, hiddenCalendars: [], weekStart: 1, checkMailInterval: 0 },
      getState() { return this.state; },
      updateSettings,
    });
    const calendars = [
      { path: '/dav/own/', name: 'Work', description: '', color: '#2563eb' },
      { path: '/dav/reader/', name: 'Team', description: '', color: '#11440a', delegated: true, readOnly: true },
      { path: '/dav/writer/', name: 'Project', description: '', color: '#640a44', delegated: true },
    ];
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    const saveOrder = vi.spyOn(calendarService, 'reorderCalendars').mockResolvedValue({ persisted: true });
    history.replaceState(null, '', '#/calendar/month/2026-09');

    const el = await mount<Page>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    const rows = () => Array.from(el.shadowRoot!.querySelectorAll('.calendar-item:not(.tasks-toggle)'));
    await waitFor(() => rows().length === 3, 'owned and delegated calendars to load');
    const [owned, reader, writer] = rows();
    expect(owned.querySelector('.calendar-actions')).not.toBeNull();
    expect(owned.querySelector('.text-danger')).toBeNull();
    for (const row of [reader, writer]) {
      const statusID = row.querySelector('[role="checkbox"]')!.getAttribute('aria-describedby');
      expect(row.querySelector(`[id="${statusID}"]`)?.textContent ?? '').toContain('Delegated calendar');
      const actions = Array.from(row.querySelectorAll('.dropdown-item'), button => button.textContent?.trim());
      expect(actions).toEqual([
        ...(row === writer ? ['Set as default for new events', 'Import events'] : []),
        'Export calendar', 'Calendar storage', 'Move Up', 'Move Down',
      ]);
    }
    expect(reader.querySelector('[aria-label="Read-only"]')).not.toBeNull();
    expect(writer.querySelector('[aria-label="Read-only"]')).toBeNull();

    const sharingProbe = vi.spyOn(calendarService, 'fetchCalendarSharing').mockResolvedValue({ available: true, sharees: [] });
    writer.querySelector('.calendar-actions alps-popup')!.dispatchEvent(new CustomEvent('popup-open'));
    await (el as any).updateComplete;
    expect(sharingProbe).not.toHaveBeenCalled();
    expect(writer.textContent).not.toContain('Share…');

    const writerButtons = Array.from(writer.querySelectorAll<HTMLButtonElement>('.dropdown-item'));
    writerButtons.find(button => button.textContent?.trim() === 'Set as default for new events')!.click();
    expect(updateSettings).toHaveBeenLastCalledWith({ defaultEventCalendar: '/dav/writer/' });
    updateSettings.mockClear();

    writerButtons.find(button => button.textContent?.trim() === 'Move Up')!.click();
    await waitFor(() => updateSettings.mock.calls.length === 1, 'the local sidebar order to save');
    expect(updateSettings).toHaveBeenCalledWith({ calendarOrder: ['/dav/own/', '/dav/writer/', '/dav/reader/'] });
    expect(saveOrder).not.toHaveBeenCalled();
  });

  /** A sidebar listed with some delegated calendars missing, whose order the
   * account's settings keep, and a calendar's menu button by its label. */
  async function partialSidebar(calendarOrder: string[], calendars: Array<{ path: string; name: string; delegated?: boolean }>, recordRead = true) {
    const updateSettings = vi.fn().mockResolvedValue(undefined);
    const store = Object.assign(new EventTarget(), {
      recordRead,
      state: { sidebarCollapsed: false, hiddenCalendars: [] as string[], weekStart: 1, checkMailInterval: 0, calendarDefaultView: 'month', calendarOrder },
      getState() { return this.state; },
      updateSettings,
    });
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({
      calendars: calendars.map(calendar => ({ description: '', color: '#2563eb', ...calendar })),
      partial: true,
    });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    const saveOrder = vi.spyOn(calendarService, 'reorderCalendars').mockResolvedValue({ persisted: true });
    history.replaceState(null, '', '#/calendar/month/2026-09');

    const el = await mount<Page>('calendar-page', { i18nStore: new I18nStore(), settingsStore: store });
    const rows = () => Array.from(el.shadowRoot!.querySelectorAll('.calendar-item:not(.tasks-toggle)'));
    await waitFor(() => rows().length === calendars.length, 'the listed calendars to load');
    const button = (path: string, label: string) => Array.from(rows()
      .find(row => row.querySelector(`[data-calendar-path="${path}"]`))!
      .querySelectorAll<HTMLButtonElement>('.dropdown-item'))
      .find(item => item.textContent?.trim() === label)!;
    return { updateSettings, saveOrder, button, store, el };
  }

  it('keeps the place of a delegated calendar that a partial listing leaves out', async () => {
    const { updateSettings, saveOrder, button } = await partialSidebar(
      ['/dav/work/', '/dav/boss/', '/dav/home/'],
      [{ path: '/dav/work/', name: 'Work' }, { path: '/dav/home/', name: 'Home' }],
    );

    button('/dav/home/', 'Move Up').click();
    await waitFor(() => updateSettings.mock.calls.length === 1, 'the sidebar order to save');
    // Only Home moves: Boss's calendar, not listed this time, stays after Work.
    expect(updateSettings).toHaveBeenCalledWith({ calendarOrder: ['/dav/home/', '/dav/work/', '/dav/boss/'] });
    // The listing cannot show whether the account has delegated calendars,
    // whose order only its settings can keep.
    expect(saveOrder).not.toHaveBeenCalled();
  });

  it('keeps the places of unlisted delegated calendars beside listed ones', async () => {
    const { updateSettings, saveOrder, button } = await partialSidebar(
      ['/dav/team/', '/dav/own/', '/dav/boss/', '/dav/project/', '/dav/home/'],
      [
        { path: '/dav/own/', name: 'Work' },
        { path: '/dav/home/', name: 'Home' },
        { path: '/dav/project/', name: 'Project', delegated: true },
        { path: '/dav/new/', name: 'New' },
      ],
    );

    button('/dav/project/', 'Move Down').click();
    await waitFor(() => updateSettings.mock.calls.length === 1, 'the sidebar order to save');
    expect(updateSettings).toHaveBeenCalledWith({
      calendarOrder: ['/dav/team/', '/dav/own/', '/dav/boss/', '/dav/home/', '/dav/project/', '/dav/new/'],
    });
    expect(saveOrder).not.toHaveBeenCalled();
  });

  it('waits for the account settings before reordering a partial listing', async () => {
    const { updateSettings, saveOrder, button, store } = await partialSidebar(
      [],
      [{ path: '/dav/work/', name: 'Work' }, { path: '/dav/home/', name: 'Home' }],
      false,
    );

    expect(button('/dav/home/', 'Move Up').disabled).toBe(true);
    button('/dav/home/', 'Move Up').click();
    expect(updateSettings).not.toHaveBeenCalled();
    expect(saveOrder).not.toHaveBeenCalled();

    store.state.calendarOrder = ['/dav/work/', '/dav/boss/', '/dav/home/'];
    store.recordRead = true;
    store.dispatchEvent(new Event('change'));
    await waitFor(() => !button('/dav/home/', 'Move Up').disabled, 'the saved order to load');
    button('/dav/home/', 'Move Up').click();
    expect(updateSettings).toHaveBeenCalledWith({ calendarOrder: ['/dav/home/', '/dav/work/', '/dav/boss/'] });
    expect(saveOrder).not.toHaveBeenCalled();
  });

  // Past the order's 200-path cap, the sidebar draws 201 calendars, each with
  // its menu. jsdom takes about 3 s for that alone, and up to 5 s on a busy
  // machine, which is the default test timeout.
  it.each([
    { name: 'too many paths', count: 201, padding: 0 },
    { name: 'too many path bytes', count: 5, padding: 1800 },
  ])('uses calendar order on the server when an owned listing has $name and there is no saved order', { timeout: 20_000 }, async ({ count, padding }) => {
    const calendars = Array.from({ length: count }, (_, i) => ({ path: `/dav/${i}${'x'.repeat(padding)}/`, name: `Calendar ${i}` }));
    const { updateSettings, saveOrder, button, el } = await partialSidebar([], calendars);

    button(calendars[1].path, 'Move Up').click();
    await waitFor(() => saveOrder.mock.calls.length === 1, 'the server order to save');
    expect(saveOrder).toHaveBeenCalledWith([calendars[1], calendars[0], ...calendars.slice(2)].map(calendar => calendar.path));
    await waitFor(() => el.shadowRoot!.querySelector('.calendar-order-status')?.textContent?.includes('Calendar 1, 1 /') === true,
      'the sidebar order to finish saving');
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('leaves out the last unlisted calendars when the kept order would not fit the settings record', async () => {
    const unlisted = Array.from({ length: 199 }, (_, i) => `/dav/delegated-${i}/`);
    const { updateSettings, button } = await partialSidebar(
      ['/dav/work/', ...unlisted],
      [{ path: '/dav/work/', name: 'Work' }, { path: '/dav/home/', name: 'Home' }],
    );

    button('/dav/home/', 'Move Up').click();
    await waitFor(() => updateSettings.mock.calls.length === 1, 'the sidebar order to save');
    // At most 200 paths: both listed calendars, and the first 198 of the others.
    expect(updateSettings).toHaveBeenCalledWith({ calendarOrder: ['/dav/home/', '/dav/work/', ...unlisted.slice(0, 198)] });
  });
});

describe('Calendar import', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('says that another import for the account is still running when the server refuses one', async () => {
    const calendars = [{ path: '/dav/work/', name: 'Work', description: '' }];
    vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars });
    vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
    vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
    vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
    vi.spyOn(calendarService, 'importCalendar').mockRejectedValue(new HttpStatusError(429, 'Calendar import failed'));
    const el = await mount<any>('calendar-page', { i18nStore: new I18nStore() });
    await waitFor(() => el.calendars.length === 1, 'to finish loading');

    el.importTarget = el.calendars[0];
    await el.updateComplete;
    const file = new File(['BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'], 'events.ics', { type: 'text/calendar' });
    el.shadowRoot.querySelector('calendar-import-modal')!
      .dispatchEvent(new CustomEvent('start-import', { detail: file, bubbles: true, composed: true }));
    await waitFor(() => !!el.importJob?.errorKey, 'the import to be refused');
    await el.updateComplete;

    const status = el.shadowRoot.querySelector('alps-banner [role="status"]')?.textContent?.trim();
    expect(status).toBe('Another calendar import is still running for this account. Try again when it has finished.');
  });
});
