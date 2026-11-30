import { expect, login, resetDav, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('search finds events outside the default window after choosing dates', async ({ page }) => {
  const run = Date.now();
  const title = `Archived planning ${run}`;
  await seedEvent({
    uid: `old-search-${run}`, summary: title,
    dtstart: '20240914T233000Z', dtend: '20240915T003000Z',
  });
  await login(page);

  await page.goto(`/#/calendar/day/2026-11-30?q=${encodeURIComponent(title)}`);
  await expect(page.locator('calendar-list-view .no-results')).toBeVisible();
  const dates = page.getByRole('button', { name: 'Search dates', exact: true });
  await expect(dates).toBeVisible();
  await dates.click();
  const editor = page.locator('calendar-page ui-prompt');
  const start = editor.getByLabel('Start Date', { exact: true });
  const end = editor.getByLabel('End Date', { exact: true });
  await start.fill('2024-09-14');
  await end.fill('2024-09-14');
  await editor.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page).toHaveURL(/&from=2024-09-14&to=2024-09-14$/);
  const entries = page.locator('calendar-list-view .event-title');
  await expect(entries).toHaveText([title]);
  await page.reload();
  await expect(entries).toHaveText([title]);
  await page.goBack();
  await expect(page.locator('calendar-list-view .no-results')).toBeVisible();
});
