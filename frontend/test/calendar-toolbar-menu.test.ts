/**
 * The Calendar toolbar: the title, which opens Go to date; the invitations
 * waiting for an answer, beside it; and on the other side Refresh, one menu,
 * which holds the display time zone, live updates and the invitations,
 * counted, and last the days.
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

const pending = (uid: string, more: Partial<InvitationInboxItem> = {}) => ({
  summary: `Meeting ${uid}`, kind: 'event', method: 'request', state: 'new', source: 'email', messageUid: uid,
  person: { name: 'Ada', email: 'ada@example.org' }, canRespond: true, ...more,
}) as InvitationInboxItem;
const answered = (uid: string) => pending(uid, { canRespond: false, method: 'reply' });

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
const menuItems = (el: El) => shadowAll(el, '.toolbar-menu > .dropdown-item, .toolbar-menu > .toolbar-submenu > .dropdown-item[slot="trigger"]')
  .map(item => item.getAttribute('data-view') ?? item.className);
const invitationsSubmenu = (el: El) => shadow<El>(el, '.toolbar-menu .toolbar-submenu[data-submenu="invitations"]');

async function openMenu(el: El) {
  shadow(el, '.toolbar-menu-btn').click();
  await waitFor(() => menu(el).openState, 'the menu open');
}

it('opens Go to date from the title, which stays the heading, and keeps Refresh, the menu and the days, last, on the other side', async () => {
  const { el } = await calendarPage();
  // The shared button, with the caret of one that opens a popup.
  const button = shadow<El>(el, 'h2.title alps-button.title-button');
  await button.updateComplete;
  const inner = shadow<HTMLButtonElement>(button, 'button');
  expect(button.querySelector('.title-text')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('calendar.months.5 2026');
  expect([button.title, inner.getAttribute('aria-haspopup'), button.getAttribute('variant')]).toEqual(['calendar.jumpToDate', 'dialog', 'text']);
  expect(button.shadowRoot!.querySelector('.caret')).not.toBeNull();
  expect(shadowAll(el, '.toolbar-right > *').map(node => node.localName + (node.getAttribute('icon') ? `[${node.getAttribute('icon')}]` : '')))
    .toEqual(['alps-icon-btn[arrowsClockwise]', 'alps-popup', 'alps-nav-buttons']);

  button.click();
  await waitFor(() => shadow<El>(el, '.jump-date-popup').openState, 'Go to date open');
  await button.updateComplete;
  expect(inner.getAttribute('aria-expanded')).toBe('true');
  expect(shadow(el, '.jump-date-form').getAttribute('aria-label')).toBe('calendar.jumpToDate');
});

it('shows the invitations waiting for an answer beside the title, and counts them in the menu too', async () => {
  const { el } = await calendarPage([pending('1'), pending('2')]);
  const pill = shadow<El>(el, '.toolbar-left alps-button.invitations-pill');
  await pill.updateComplete;
  // The shared button, named for the count, its text the number alone.
  const button = shadow<HTMLButtonElement>(pill, 'button');
  expect([button.getAttribute('aria-label'), button.title]).toEqual(['invitations.inboxPending {"count":2}', 'calendar.menuInvitations']);
  expect(pill.querySelector('.invitation-count')!.textContent).toBe('2');
  expect(pill.getAttribute('icon')).toBe('tray');
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-text')).toBe('calendar.menuInvitations');
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-count')).toBe('2');
});

it('lists the invitations waiting for an answer from the pill, each a link to where it is answered', async () => {
  const { el, inbox } = await calendarPage([pending('1'), answered('2'), pending('3', { source: 'server', messageUid: undefined, state: 'update' })]);
  let read!: (view: { items: InvitationInboxItem[] }) => void;
  inbox.mockImplementation(() => new Promise(resolve => { read = resolve; }));
  shadow(el, '.invitations-pill').click();
  await waitFor(() => shadow<El>(el, '.invitations-popup').openState, 'the invitations open');
  await el.updateComplete;
  // Read again: those already read stay, and it says it is updating.
  expect(text(el, '.invitations-popup .menu-status')).toBe('calendar.menuUpdating');
  expect(shadowAll(el, '.invitations-popup .invitation-item')).toHaveLength(2);

  read({ items: [pending('1'), answered('2'), pending('3', { source: 'server', messageUid: undefined, state: 'update' })] });
  await waitFor(() => shadow(el, '.invitations-popup .menu-status').hidden === true, 'read');
  const links = shadowAll<HTMLAnchorElement>(el, '.invitations-popup a.invitation-item.dropdown-item');
  expect(links.map(link => [link.querySelector('.invitation-title')!.textContent, link.getAttribute('href')])).toEqual([
    ['Meeting 1', '#/mailbox/INBOX?uid=1'],
    ['Meeting 3', '#/calendar/invitations'],
  ]);
  expect(links.map(link => link.querySelector('.invitation-meta')!.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
    expect.stringMatching(/^invitations\.kinds\.invitation · .*Ada/),
    expect.stringMatching(/^invitations\.kinds\.updated · .*Ada/),
  ]);
});

it('keeps the pill while its list is open with none left, and gives the focus to the menu once it goes', async () => {
  const { el, inbox } = await calendarPage([pending('1')]);
  inbox.mockResolvedValue({ items: [] });
  const pill = shadow<El>(el, '.invitations-pill');
  await pill.updateComplete;
  pill.focus();
  expect(pill.shadowRoot!.activeElement).toBe(shadow(pill, 'button'));
  pill.click();
  await waitFor(() => shadow(pill, 'button').getAttribute('aria-expanded') === 'true', 'the pill marked open');
  await waitFor(() => el.invitationCount === 0, 'none left, answered elsewhere');
  await el.updateComplete;
  expect(el.shadowRoot!.querySelector('.invitations-pill')).not.toBeNull();
  expect(text(el, '.invitations-popup .menu-status')).toBe('invitations.inboxEmpty');

  shadow<El>(el, '.invitations-popup').close();
  await waitFor(() => !el.shadowRoot!.querySelector('.invitations-pill'), 'the pill gone');
  await waitFor(() => el.shadowRoot!.activeElement === shadow(el, '.toolbar-menu-btn'), 'the focus on the menu');
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
  // None waits: the menu says so on the item.
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-detail')).toBe('calendar.menuNone');
  expect(el.shadowRoot!.querySelector('.toolbar-menu [data-view="invitations"] .item-count')).toBeNull();
});

it('lets the pill go with the last invitation, answered after leaving the page from its open list', async () => {
  const { el, inbox } = await calendarPage([pending('1')]);
  shadow(el, '.invitations-pill').click();
  await waitFor(() => shadow<El>(el, '.invitations-popup').openState, 'the list open');

  // Off to the message from its link: the page is kept, and taken out.
  el.remove();
  inbox.mockResolvedValue({ items: [] });
  document.body.appendChild(el);
  await waitFor(() => el.invitationCount === 0, 'none left, answered in the message');
  await el.updateComplete;
  expect(el.shadowRoot!.querySelector('.invitations-pill')).toBeNull();
});

it('dims Invitations when none waits, which opens nothing and keeps its place in the keys\' order', async () => {
  const { el, inbox } = await calendarPage([answered('1')]);
  await openMenu(el);
  const item = shadow<HTMLButtonElement>(el, '.toolbar-menu [data-view="invitations"]');
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-detail')).toBe('calendar.menuNone');
  expect([item.getAttribute('aria-disabled'), item.disabled]).toEqual(['true', false]);

  const reads = inbox.mock.calls.length;
  item.click();
  await el.updateComplete;
  expect(invitationsSubmenu(el).openState).toBe(false);
  expect(inbox.mock.calls.length).toBe(reads);
  expect(menu(el).openState).toBe(true);

  // Read again with one waiting: it opens again.
  inbox.mockResolvedValue({ items: [pending('2')] });
  shadow(el, '.toolbar-right alps-icon-btn[icon="arrowsClockwise"]').click();
  await waitFor(() => el.invitationCount === 1, 'one waiting');
  await el.updateComplete;
  expect(item.hasAttribute('aria-disabled')).toBe(false);
  item.click();
  await waitFor(() => invitationsSubmenu(el).openState, 'the invitations open');
});

it('says when the invitations cannot be read', async () => {
  const { el, inbox } = await calendarPage([pending('1')]);
  inbox.mockRejectedValue(new Error('offline'));
  shadow(el, '.invitations-pill').click();
  await waitFor(() => el.invitationCount === undefined, 'the read failed');
  await el.updateComplete;
  expect(text(el, '.invitations-popup .menu-status')).toBe('invitations.inboxFailed');
  expect(shadowAll(el, '.invitations-popup .invitation-item')).toHaveLength(0);
});

it('opens the invitations beside the menu, which stays open under them', async () => {
  const { el, inbox } = await calendarPage([pending('1')]);
  await openMenu(el);
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
  expect(text(el, '.toolbar-menu [data-view="zone"] .item-text')).toBe('calendar.menuTimeZone');
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-text')).toBe('calendar.menuInvitations');
  // How many wait, and the caret of an item that opens a submenu; Live updates, switched in place, has none.
  expect(text(el, '.toolbar-menu [data-view="invitations"] .item-count')).toBe('1');
  expect(shadowAll(el, '.toolbar-menu [data-view] .submenu-caret use').map(use => use.getAttribute('href')!.split('#')[1])).toEqual(['caretRight', 'caretRight']);
  expect(el.shadowRoot!.querySelector('.toolbar-menu .invitation-item')).toBeNull();

  const reads = inbox.mock.calls.length;
  const item = shadow<HTMLButtonElement>(el, '.toolbar-menu [data-view="invitations"]');
  item.click();
  await waitFor(() => invitationsSubmenu(el).openState, 'the invitations open');
  expect(inbox.mock.calls.length).toBe(reads + 1);
  await waitFor(() => shadow(el, '.toolbar-menu .menu-status').hidden === true, 'read');
  expect(shadowAll(el, '.toolbar-menu .invitation-item').map(link => link.getAttribute('href'))).toEqual(['#/mailbox/INBOX?uid=1']);
  expect(item.getAttribute('aria-expanded')).toBe('true');
  expect(menu(el).openState).toBe(true);
  expect(menuItems(el)).toEqual(['zone', 'invitations']);
  // On a narrow window, as jsdom's, there is no room beside the menu: below the item.
  expect([invitationsSubmenu(el).position, invitationsSubmenu(el).align]).toEqual(['bottom', 'end']);

  // Escape closes the invitations alone, and the focus goes back to their item.
  shadow(el, '.toolbar-menu .invitation-item').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
  await waitFor(() => !invitationsSubmenu(el).openState, 'the invitations closed');
  await el.updateComplete;
  expect(el.shadowRoot!.querySelector('.toolbar-menu .invitation-item')).toBeNull();
  expect(menu(el).openState).toBe(true);
  await waitFor(() => el.shadowRoot!.activeElement === item, 'the focus on Invitations');

  // Closing the menu closes them too.
  item.click();
  await waitFor(() => invitationsSubmenu(el).openState, 'the invitations open again');
  menu(el).close();
  await waitFor(() => !invitationsSubmenu(el).openState, 'the invitations closed with the menu');
});
