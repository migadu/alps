import { apiHeaders, expect, login, test } from './fixtures';

test('a saved default applies to the bare Calendar address while direct links keep their view', async ({ page }) => {
  await login(page);
  const before = await page.request.get('/settings');
  expect(before.ok()).toBe(true);
  const original = (await before.json()).Settings.calendar_default_view ?? 'month';
  try {
    await page.goto('/#/settings/caldav');
    const picker = page.getByLabel('Default calendar view', { exact: true });
    await expect(picker).toBeVisible();
    const saved = page.waitForResponse(res => res.request().method() === 'PUT'
      && new URL(res.url()).pathname === '/settings' && res.request().postDataJSON()?.calendar_default_view === 'week');
    await picker.selectOption('week');
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await expect(picker).toHaveValue('week');

    await page.goto('/#/calendar');
    await expect(page).toHaveURL(/#\/calendar\/week\/\d{4}-\d{2}-\d{2}$/);
    await expect(page.getByRole('radio', { name: 'Week', exact: true })).toBeChecked();

    await page.goto('/#/calendar/day/2026-09-16');
    await page.reload();
    await expect(page).toHaveURL(/#\/calendar\/day\/2026-09-16$/);
    await expect(page.getByRole('radio', { name: 'Day', exact: true })).toBeChecked();
  } finally {
    const restored = await page.request.put('/settings', { headers: apiHeaders, data: { calendar_default_view: original } });
    expect(restored.ok()).toBe(true);
  }
});
