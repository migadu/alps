import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { CalendarPushController } from '../../plugins/caldav/frontend/calendar-push';

const scope = 'ada';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.removeItem(`alps.calendarPush.${scope}`);
  document.body.replaceChildren();
});

/** The Calendar menu's Live updates item, for an account whose server offers them. */
function menuItem(permission: NotificationPermission) {
  vi.stubGlobal('Notification', { permission });
  const host = { addController: () => {}, removeController: () => {}, requestUpdate: () => {}, updateComplete: Promise.resolve(true) };
  const push = new CalendarPushController(host, () => {}, key => key);
  (push as unknown as { discovery: unknown }).discovery = { scope, collections: [{ path: '/cal/work/', topic: 't', vapidKey: 'k' }] };
  const root = document.createElement('div');
  document.body.append(root);
  render(push.renderMenuItem(), root);
  return root.querySelector<HTMLButtonElement>('button.calendar-push');
}

it('names Live updates alone, with no tick while they are off', () => {
  const item = menuItem('default')!;
  expect(item.querySelector('.item-text')!.textContent).toBe('calendar.menuLiveUpdates');
  expect(item.getAttribute('aria-pressed')).toBe('false');
  expect(item.querySelector('.item-check')).toBeNull();
});

it('ticks Live updates while they are on', () => {
  localStorage.setItem(`alps.calendarPush.${scope}`, 'enabled');
  const item = menuItem('granted')!;
  expect(item.querySelector('.item-text')!.textContent).toBe('calendar.menuLiveUpdates');
  expect(item.getAttribute('aria-pressed')).toBe('true');
  expect(item.querySelector('.item-check use')!.getAttribute('href')).toMatch(/#check$/);
});

it('leaves the item out where notifications are refused', () => {
  expect(menuItem('denied')).toBeNull();
});
