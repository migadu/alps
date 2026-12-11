import { expect, login, test } from './fixtures';

test.use({ timezoneId: 'America/Anchorage' });

test('go to date opens a distant local day and supports back navigation', async ({ page }) => {
  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  // The title is an alps-button. Its name, its description and the focus are
  // those of the button inside it; the host only carries the title attribute.
  const title = page.locator('calendar-page .title-button');
  const go = title.locator('button');
  await expect(go).toHaveAccessibleName(/September 2026/);
  await expect(go).toHaveAccessibleDescription('Go to date');
  // The whole title fits: no ellipsis eats into it.
  expect(await title.locator('.title-text').evaluate(text => text.scrollWidth - text.clientWidth)).toBe(0);
  await go.focus();
  await page.keyboard.press('Enter');

  const dialog = page.locator('calendar-page .jump-date-popup').getByRole('dialog', { name: 'Go to date' });
  await expect(dialog).toBeVisible();
  const date = dialog.getByLabel('Date', { exact: true });
  await expect(date).toBeFocused();
  await expect(date).toHaveValue('2026-09-01');
  await date.fill('');
  await dialog.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect.poll(() => date.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09$/);
  await date.fill('2030-02-16');
  await dialog.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/#\/calendar\/day\/2030-02-16$/);
  await expect(page.locator('calendar-day-view .time-grid-day-number')).toHaveText('16');

  await page.goBack();
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09$/);
  await expect(page.locator('calendar-month-view')).toBeVisible();
});
