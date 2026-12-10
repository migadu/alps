import { expect, login, resetDav, seedCalendarObject, seedEvent, test, USER } from './fixtures';

const scope = 'active-caldav-account';
const vapidKey = 'BLrdbwES1QaCHDmeqbdfhoWaBmijXdK5zicKNZBH2OYJRVsQKBJt_tqX8uRySSNNy-kmFTLfqY6_6H2t__53LfQ';
const topic = 'work-calendar';

function payload(name: string) {
  return `<push-message xmlns="https://bitfire.at/webdav-push"><topic>${name}</topic><content-update/></push-message>`;
}

test.afterEach(async () => resetDav());

test('Web Push opts in and refreshes Calendar only for registered topics in this account', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    let permission = 'default';
    let subscribed = false;
    const container = new EventTarget();
    const registrations: { scope: string }[] = [];
    Object.defineProperty(window.Notification, 'permission', { get: () => permission });
    Object.defineProperty(window.Notification, 'requestPermission', { value: async () => { permission = 'granted'; return permission; } });
    const subscription = {
      expirationTime: null,
      endpoint: 'https://push.example.test/subscription',
      toJSON: () => ({ keys: { p256dh: 'browser-key', auth: 'browser-auth' } }),
      unsubscribe: async () => { subscribed = false; return true; },
    };
    Object.defineProperty(navigator, 'serviceWorker', { value: Object.assign(container, {
      getRegistrations: async () => registrations,
      register: async (_url: string, options: {scope: string}) => {
        const registration = {
          scope: new URL(options.scope, location.href).href,
          active: { state: 'activated' },
          pushManager: {
            getSubscription: async () => subscribed ? subscription : null,
            subscribe: async (options: PushSubscriptionOptionsInit) => {
              if (permission !== 'granted' || !options.userVisibleOnly || typeof options.applicationServerKey !== 'string') {
                throw new Error('Push requires permission and the calendar server key');
              }
              window.sessionStorage.setItem('test-vapid', options.applicationServerKey);
              subscribed = true;
              return subscription;
            },
          },
          unregister: async () => true,
        };
        registrations.push(registration);
        return registration;
      },
    }) });
  });
  let registrations = 0;
  await page.route('**/calendar/push', async route => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { scope, collections: [{ path: `/caldav/${USER.address}/calendars/default/`, topic, vapidKey }] } });
    } else {
      registrations++;
      expect(route.request().postDataJSON()).toEqual({ scope, vapidKey, endpoint: 'https://push.example.test/subscription', p256dh: 'browser-key', auth: 'browser-auth' });
      await route.fulfill({ json: { topics: [topic], expires: new Date(Date.now() + 1_800_000).toISOString() } });
    }
  });
  let reads = 0;
  await page.route('**/calendar/events?**', async route => {
    reads++;
    await route.continue();
  });

  const seriesUID = 'e2e-calendar-push-series';
  const series = 'Weekly event from another calendar client';
  await seedEvent({ uid: seriesUID, summary: series, dtstart: '20260601T090000Z', dtend: '20260601T100000Z', rrule: 'FREQ=WEEKLY;COUNT=3' });
  await login(page);
  await page.goto('/#/calendar/month/2026-06');
  const calendar = page.locator('calendar-page');
  const more = calendar.locator('.toolbar-menu-btn');
  await expect(more).toHaveAccessibleName('More options');
  await more.click();
  const live = calendar.getByRole('button', { name: 'Live updates', exact: true });
  await expect(live).toHaveAttribute('aria-pressed', 'false');
  await expect(live).toContainText('Off');
  const monthView = page.locator('calendar-month-view');
  await expect(monthView.locator('.event-chip', { hasText: series })).toHaveCount(3);
  expect(registrations).toBe(0);
  await live.click();
  await expect.poll(() => registrations).toBe(1);
  // It takes effect at once, and the menu stays open on it.
  await expect(live).toHaveAttribute('aria-pressed', 'true');
  await expect(live).toContainText('On');
  await expect(live).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(live).toBeHidden();
  expect(await page.evaluate(() => sessionStorage.getItem('test-vapid'))).toBe(vapidKey);
  const registration = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations())[0].scope);
  expect(registration).toContain(`/calendar-push/${scope}/`);
  const worker = await page.request.get('/calendar-push-worker.js');
  expect(worker.ok()).toBe(true);
  expect(await worker.text()).toContain(`self.addEventListener('push'`);

  const summary = 'Outside CalDAV edit seen by Web Push';
  await seedEvent({ uid: 'e2e-calendar-push-external', summary, dtstart: '20260615T090000Z', dtend: '20260615T100000Z' });
  const revised = 'Second occurrence updated remotely';
  await seedCalendarObject(seriesUID, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//alps//e2e//EN',
    'BEGIN:VEVENT', `UID:${seriesUID}`, 'DTSTAMP:20260101T000000Z',
    'DTSTART:20260601T090000Z', 'DTEND:20260601T100000Z', `SUMMARY:${series}`,
    'RRULE:FREQ=WEEKLY;COUNT=3', 'END:VEVENT',
    'BEGIN:VEVENT', `UID:${seriesUID}`, 'DTSTAMP:20260102T000000Z',
    'RECURRENCE-ID:20260608T090000Z', 'DTSTART:20260608T090000Z', 'DTEND:20260608T100000Z',
    `SUMMARY:${revised}`, 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n'));
  const before = reads;
  const push = (messages: [string, string][]) => page.evaluate(messages => {
    for (const [scope, payload] of messages) {
      navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'alps-calendar-push', scope, payload } }));
    }
  }, messages);
  await push([[`${registration}different`, payload(topic)], [registration, payload('other')]]);
  await page.clock.runFor(150);
  expect(reads).toBe(before);
  await expect(monthView.locator('[data-push-updated]')).toHaveCount(0);

  await push([[registration, payload(topic)]]);
  const changed = monthView.locator('.event-chip[data-push-updated]');
  await expect(changed).toHaveCount(2);
  await expect(changed.filter({ hasText: revised })).toHaveCSS('box-shadow', /inset/);
  await expect(changed.filter({ hasText: revised })).toHaveCSS('animation-name', 'none');
  await expect(changed.filter({ hasText: summary })).toHaveCount(1);
  await expect(changed.filter({ hasText: series })).toHaveCount(0);
  expect(reads).toBe(before + 1);

  await page.clock.fastForward(2000);
  await expect(changed).toHaveCount(0);
  const polled = 'Ordinary CalDAV poll sees this event';
  await seedEvent({ uid: 'e2e-calendar-poll-external', summary: polled, dtstart: '20260616T090000Z', dtend: '20260616T100000Z' });
  await page.clock.fastForward(300_000);
  await expect(monthView.locator('.event-chip', { hasText: polled })).toBeVisible();
  await expect(changed).toHaveCount(0);

  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => registrations).toBe(2);
  await page.goto('/#/tasks');
  await expect(page.locator('tasks-page').getByRole('button', { name: 'Disable live calendar updates' })).toBeVisible();
});
