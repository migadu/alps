import { expect, login, test } from './fixtures';

test.use({ timezoneId: 'America/Anchorage' });

test('go to date opens a distant local day and supports back navigation', async ({ page }) => {
  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  const go = page.getByRole('button', { name: 'Go to date', exact: true });
  await expect(go).toBeVisible();
  await go.focus();
  await page.keyboard.press('Enter');

  const prompt = page.locator('calendar-page ui-prompt');
  await expect(prompt.getByRole('dialog', { name: 'Go to date' })).toBeVisible();
  const date = prompt.getByLabel('Date', { exact: true });
  await expect(date).toHaveValue('2026-09-01');
  await date.fill('');
  await prompt.getByRole('button', { name: 'Go to date' }).click();
  await expect(prompt.getByRole('alert').filter({ hasText: 'Enter a valid date.' })).toBeVisible();
  await date.fill('2030-02-16');
  await prompt.getByRole('button', { name: 'Go to date' }).click();
  await expect(page).toHaveURL(/#\/calendar\/day\/2030-02-16$/);
  await expect(page.locator('calendar-day-view .time-grid-day-number')).toHaveText('16');

  await page.goBack();
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09$/);
  await expect(page.locator('calendar-month-view')).toBeVisible();
});
