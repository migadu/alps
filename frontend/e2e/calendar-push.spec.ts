import { expect, login, resetDav, seedEvent, test } from './fixtures';

const scope = 'active-caldav-account';
const vapidKey = 'BLrdbwES1QaCHDmeqbdfhoWaBmijXdK5zicKNZBH2OYJRVsQKBJt_tqX8uRySSNNy-kmFTLfqY6_6H2t__53LfQ';
const topic = 'work-calendar';

function payload(name: string) {
  return `<push-message xmlns="https://bitfire.at/webdav-push"><topic>${name}</topic><content-update/></push-message>`;
}

test.afterEach(async () => resetDav());

test('Web Push opts in and refreshes Calendar only for registered topics in this account', async ({ page }) => {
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
      await route.fulfill({ json: { scope, collections: [{ path: '/work/', topic, vapidKey }] } });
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

  await login(page);
  await page.goto('/#/calendar/month/2026-06');
  const calendar = page.locator('calendar-page');
  const enable = calendar.getByRole('button', { name: 'Enable live calendar updates' });
  await expect(enable).toBeVisible();
  await expect(page.locator('calendar-month-view')).toBeVisible();
  expect(registrations).toBe(0);
  await enable.click();
  await expect.poll(() => registrations).toBe(1);
  await expect(calendar.getByRole('button', { name: 'Disable live calendar updates' })).toBeEnabled();
  expect(await page.evaluate(() => sessionStorage.getItem('test-vapid'))).toBe(vapidKey);
  const registration = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations())[0].scope);
  expect(registration).toContain(`/calendar-push/${scope}/`);
  const worker = await page.request.get('/calendar-push-worker.js');
  expect(worker.ok()).toBe(true);
  expect(await worker.text()).toContain(`self.addEventListener('push'`);

  const summary = 'Outside CalDAV edit seen by Web Push';
  await seedEvent({ uid: 'e2e-calendar-push-external', summary, dtstart: '20260615T090000Z', dtend: '20260615T100000Z' });
  const before = reads;
  await page.evaluate(messages => {
    for (const [scope, payload] of messages) {
      navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'alps-calendar-push', scope, payload } }));
    }
  }, [[`${registration}different`, payload(topic)], [registration, payload('other')], [registration, payload(topic)]]);
  await expect(page.locator('calendar-month-view .event-chip', { hasText: summary })).toBeVisible();
  expect(reads).toBe(before + 1);

  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => registrations).toBe(2);
  await page.goto('/#/tasks');
  await expect(page.locator('tasks-page').getByRole('button', { name: 'Disable live calendar updates' })).toBeVisible();
});
