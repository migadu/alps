import { expect, login, resetDav, seedContact, test } from './fixtures';

test.afterEach(async () => { await resetDav(); });

test('Calendar offers a directory guest while a slower directory leaves contacts usable', async ({ page }) => {
  await seedContact({ uid: 'directory-contact', name: 'Directory Contact', email: 'contact-directory@example.test' });
  let finishDirectory!: () => void;
  const pendingDirectory = new Promise<void>(resolve => { finishDirectory = resolve; });
  await page.route(url => url.pathname === '/calendar/directory' && url.searchParams.get('query') === 'Directory', async route => {
    await pendingDirectory;
    await route.fulfill({ json: { people: [
      { name: 'Directory Contact', address: 'CONTACT-DIRECTORY@example.test' },
      { name: 'Directory Only', address: 'only-directory@example.test' },
    ] } });
  });

  try {
    await login(page);
    await page.goto('/#/calendar/month/2026-09');
    await page.getByRole('button', { name: 'Add Event', exact: true }).click();
    const field = page.locator('calendar-event-editor alps-address-input.guests');
    const guests = field.getByRole('textbox', { name: 'Guests', exact: true });
    await guests.fill('Directory');
    await expect(field.getByRole('button', { name: /Directory Contact/i })).toBeVisible();
    finishDirectory();
    await expect(field.getByRole('button', { name: /Directory Only/i })).toBeVisible();
    await expect(field.getByRole('button', { name: /Directory Contact/i })).toHaveCount(1);
    await field.getByRole('button', { name: /Directory Only/i }).click();
    await expect(field.locator('.pill-addr')).toHaveText(['Directory Only']);
  } finally {
    finishDirectory();
  }
});
