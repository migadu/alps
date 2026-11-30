import { expect, login, test } from './fixtures';

test.use({ timezoneId: 'UTC' });

test('the time grid starts near now and lets the user keep a different scroll position', async ({ page }) => {
  const now = new Date();
  now.setUTCHours(15, 30, 0, 0);
  await page.clock.setFixedTime(now);
  const today = now.toISOString().slice(0, 10);
  const prior = new Date(now);
  prior.setUTCDate(prior.getUTCDate() - 7);
  const previousWeek = prior.toISOString().slice(0, 10);
  await login(page);

  for (const view of ['day', 'week']) {
    await page.goto(`/#/calendar/${view}/${today}`);
    const grid = page.locator('calendar-time-grid .time-grid-scroll');
    const nowLine = page.locator('calendar-time-grid .now-line');
    await expect(nowLine).toBeInViewport();
    expect(await grid.evaluate(el => el.scrollTop)).toBeGreaterThan(0);

    await grid.evaluate(el => { el.scrollTop = 50; });
    const calendar = page.getByRole('checkbox', { name: 'Calendar', exact: true });
    const wasChecked = await calendar.isChecked();
    await calendar.click();
    await expect(calendar).toBeChecked({ checked: !wasChecked });
    expect(await grid.evaluate(el => el.scrollTop)).toBe(50);

    const refreshed = page.waitForResponse(res => new URL(res.url()).pathname === '/calendar/events');
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    expect((await refreshed).ok()).toBe(true);
    await expect.poll(() => grid.evaluate(el => el.scrollTop)).toBe(50);

    await page.goto(`/#/calendar/${view}/${previousWeek}`);
    await expect(nowLine).toHaveCount(0);
    await expect.poll(() => grid.evaluate(el => el.scrollTop)).toBe(0);
  }
});
