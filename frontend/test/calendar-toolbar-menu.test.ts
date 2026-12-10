/**
 * The Calendar toolbar: the title, which opens Go to date; the invitations
 * waiting for an answer, beside it; and on the other side the days, Refresh
 * and one menu, which holds the display time zone, live updates and the
 * invitations, counted.
 */
import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { invitationService, type InvitationInboxItem } from '../../plugins/caldav/frontend/invitation-service';
import { cleanup, mount, shadow, shadowAll, text, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = {
  t: (key: string, params?: Record<string, unknown>) => params ? `${key} ${JSON.stringify(params)}` : key,
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
};

const pending = (uid: string) => ({ mailbox: 'INBOX', uid, canRespond: true }) as unknown as InvitationInboxItem;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
  localStorage.removeItem('alps_active_user');
});

async function calendarPage(invitations: InvitationInboxItem[] = []) {
  vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars: [{ name: 'Work', description: '', path: '/cal/work/' }] });
  vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
  vi.spyOn(calendarService, 'fetchShareInvitations').mockResolvedValue([]);
  vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
  const inbox = vi.spyOn(invitationService, 'fetchInbox').mockResolvedValue({ items: invitations });
  // The invitations are counted for the account signed in.
  localStorage.setItem('alps_active_user', 'ada@example.com');
  window.location.hash = '#/calendar/month/2026-06';
  const el = await mount<El>('calendar-page', { i18nStore });
  await waitFor(() => !el.loading && el.invitationCount !== undefined, 'the calendar and its invitations');
  await el.updateComplete;
  return { el, inbox };
}

const menu = (el: El) => shadow<El>(el, '.toolbar-menu');
const menuItems = (el: El) => shadowAll(el, '.toolbar-menu > .dropdown-item').map(item => item.getAttribute('data-view') ?? item.className);

async function openMenu(el: El) {
  shadow(el, '.toolbar-menu-btn').click();
  await waitFor(() => menu(el).openState, 'the menu open');
}

it('opens Go to date from the title, which stays the heading, and keeps the days, Refresh and the menu on the other side', async () => {
  const { el } = await calendarPage();
  const button = shadow<HTMLButtonElement>(el, 'h2.title .title-button');
  expect(button.querySelector('.title-text')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('calendar.months.5 2026');
  expect([button.title, button.getAttribute('aria-haspopup')]).toEqual(['calendar.jumpToDate', 'dialog']);
  expect(shadowAll(el, '.toolbar-right > *').map(node => node.localName + (node.getAttribute('icon') ? `[${node.getAttribute('icon')}]` : '')))
    .toEqual(['alps-nav-buttons', 'alps-icon-btn[arrowsClockwise]', 'alps-popup']);

  button.click();
  await waitFor(() => shadow<El>(el, '.jump-date-popup').openState, 'Go to date open');
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(shadow(el, '.jump-date-form').getAttribute('aria-label')).toBe('calendar.jumpToDate');
});

it('shows the invitations waiting for an answer beside the title, and counts them in the menu too', async () => {
  const { el } = await calendarPage([pending('1'), pending('2')]);
  const pill = shadow<HTMLButtonElement>(el, '.toolbar-left .invitations-pill');
  expect(pill.getAttribute('aria-label')).toBe('invitations.inboxPending {"count":2}');
  expect([pill.title, pill.querySelector('.invitation-count')!.textContent]).toEqual(['invitations.inboxTitle', '2']);
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-text')).toBe('calendar.menuInvitations');
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-count')).toBe('2');
});

it('keeps the pill while its invitations are open, the last one answered, and gives the focus to the menu once it goes', async () => {
  const { el, inbox } = await calendarPage([pending('1')]);
  const pill = shadow<HTMLButtonElement>(el, '.invitations-pill');
  pill.focus();
  pill.click();
  await waitFor(() => shadow<El>(el, '.invitations-popup').openState, 'the invitations open');

  inbox.mockResolvedValue({ items: [] });
  shadow(el, '.invitations-popup calendar-invitations-page').dispatchEvent(new CustomEvent('invitations-updated', { bubbles: true, composed: true }));
  await waitFor(() => el.invitationCount === 0, 'none left');
  await el.updateComplete;
  expect(el.shadowRoot!.querySelector('.invitations-pill')).not.toBeNull();

  shadow<El>(el, '.invitations-popup').close();
  await waitFor(() => !el.shadowRoot!.querySelector('.invitations-pill'), 'the pill gone');
  await waitFor(() => el.shadowRoot!.activeElement === shadow(el, '.toolbar-menu-btn'), 'the focus on the menu');
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
});

it('opens the invitations in the menu while none wait, with a way back to its items', async () => {
  const { el } = await calendarPage();
  expect(el.shadowRoot!.querySelector('.invitations-pill')).toBeNull();
  await openMenu(el);
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
  expect(text(el, '.toolbar-menu [data-view="zone"]')).toBe('calendar.menuTimeZone');
  expect(text(el, '.toolbar-menu [data-view="invitations"]')).toBe('calendar.menuInvitations');

  const refresh = vi.spyOn(customElements.get('calendar-invitations-page')!.prototype, 'refresh');
  shadow(el, '.toolbar-menu [data-view="invitations"]').click();
  await waitFor(() => !!el.shadowRoot!.querySelector('.toolbar-menu calendar-invitations-page'), 'the invitations in the menu');
  expect(refresh).toHaveBeenCalled();
  expect(menuItems(el)).toEqual(['dropdown-item menu-back']);
  await waitFor(() => el.shadowRoot!.activeElement === shadow(el, '.toolbar-menu .menu-back'), 'the focus on Back');
  expect(menu(el).openState).toBe(true);

  shadow(el, '.toolbar-menu .menu-back').click();
  await waitFor(() => !el.shadowRoot!.querySelector('.toolbar-menu calendar-invitations-page'), 'the items again');
  await waitFor(() => el.shadowRoot!.activeElement === shadow(el, '.toolbar-menu [data-view="invitations"]'), 'the focus where it was');

  // Closed in a view of its own, the menu opens on its items again.
  shadow(el, '.toolbar-menu [data-view="invitations"]').click();
  await waitFor(() => !!el.shadowRoot!.querySelector('.toolbar-menu calendar-invitations-page'), 'the invitations again');
  menu(el).close();
  await el.updateComplete;
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
});
