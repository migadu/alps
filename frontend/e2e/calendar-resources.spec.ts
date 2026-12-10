import { expect, login, test } from './fixtures';

test('Calendar identifies a room suggestion and saves it with its room user type', async ({ page }) => {
  await page.route('**/calendar/directory?*', route => route.fulfill({ json: {
    people: [{ name: 'Atlas Hall', address: 'atlas-room@example.test', userType: 'ROOM' }],
  } }));
  await page.route('**/calendar/events', route => {
    if (route.request().method() !== 'POST') return route.fallback();
    return route.fulfill({ json: { ok: 'true', path: '/calendar/atlas-test.ics' } });
  });
  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  await page.getByRole('button', { name: 'Add Event', exact: true }).click();
  const editor = page.locator('calendar-event-editor');
  await editor.getByLabel('Summary', { exact: true }).fill('Planning in Atlas Hall');
  const field = editor.locator('alps-address-input.guests');
  const guests = field.getByRole('textbox', { name: 'Guests', exact: true });
  await guests.fill('colleague@example.test');
  await guests.press('Enter');
  const search = page.waitForRequest(request => {
    const url = new URL(request.url());
    return url.pathname === '/calendar/directory' && url.searchParams.get('query') === 'Atlas';
  });
  await guests.fill('Atlas');
  const room = field.getByRole('button', { name: /Atlas Hall.*>\s*·\s*Room$/i });
  await expect(room).toBeVisible();
  expect(new URL((await search).url()).searchParams.get('resources')).toBe('1');
  await room.click();
  await expect(field.locator('.pill-addr')).toHaveText(['colleague@example.test', 'Atlas Hall']);
  await expect(field.locator('.pill-note')).toHaveText('Room');

  const saved = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/calendar/events' && request.method() === 'POST');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await saved).postDataJSON().attendees).toEqual([
    { email: 'colleague@example.test' },
    { email: 'atlas-room@example.test', name: 'Atlas Hall', userType: 'ROOM' },
  ]);
});
