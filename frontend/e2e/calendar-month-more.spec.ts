import { expect, login, resetDav, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('month overflow opens the full list for that day', async ({ page }) => {
  const run = Date.now();
  const titles = Array.from({ length: 6 }, (_, i) => `Review ${run} ${i + 1}`);
  for (const [i, summary] of titles.entries()) {
    const hour = String(i + 9).padStart(2, '0');
    await seedEvent({
      uid: `month-more-${run}-${i}`, summary,
      dtstart: `20260916T${hour}0000Z`, dtend: `20260916T${hour}3000Z`,
    });
  }

  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  const button = page.getByRole('button', { name: '+2 more', exact: true });
  await expect(button).toBeVisible();
  await button.press('Enter');
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-16$/);
  await expect(page.locator('calendar-page calendar-event-editor')).toHaveCount(0);
  await expect(page.locator('calendar-list-view .event-title')).toHaveText(titles);

  await page.goBack();
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09$/);
  await button.click();
  await expect(page.locator('calendar-list-view .event-title')).toHaveText(titles);
});
