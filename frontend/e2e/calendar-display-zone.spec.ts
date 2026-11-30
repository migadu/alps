import { expect, login, readCalendarObject, removeCalendarObject, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'America/New_York' });

test('a saved display zone places events on its own days and keeps all-day dates', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(globalThis, 'Temporal', { value: undefined }); });
  await login(page);
  const before = await page.request.get('/settings');
  expect(before.ok()).toBe(true);
  const original = (await before.json()).Settings.calendar_display_zone ?? '';
  const suffix = Date.now();
  const summer = { uid: `e2e-display-zone-summer-${suffix}`, summary: `Display hour ${suffix}` };
  const midnight = { uid: `e2e-display-zone-midnight-${suffix}`, summary: `Across midnight ${suffix}` };
  const allDay = { uid: `e2e-display-zone-date-${suffix}`, summary: `Date only ${suffix}` };
  await seedEvent({ ...summer, dtstart: '20261024T120000Z', dtend: '20261024T130000Z', rrule: 'FREQ=DAILY;COUNT=2' });
  await seedEvent({ ...midnight, dtstart: '20261024T213000Z', dtend: '20261024T223000Z' });
  await seedEvent({ ...allDay, dtstart: '20261025', dtend: '20261026' });
  const originalCalendar = await readCalendarObject(midnight.uid);

  try {
    await page.goto('/#/calendar/day/2026-10-25');
    await page.goto('/#/settings/caldav');
    const picker = page.getByLabel('Calendar display time zone', { exact: true });
    await expect(picker).toBeVisible();
    const saved = page.waitForResponse(res => res.request().method() === 'PUT'
      && new URL(res.url()).pathname === '/settings'
      && res.request().postDataJSON()?.calendar_display_zone === 'Europe/Berlin');
    await picker.selectOption('Europe/Berlin');
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await expect(picker).toHaveValue('Europe/Berlin');

    await page.goto('/#/calendar/day/2026-10-25');
    const grid = page.locator('calendar-time-grid');
    const timed = (summary: string) => grid.locator('.time-event-popup').filter({ hasText: summary });
    await expect(timed(midnight.summary)).toHaveCSS('top', '0px');
    await expect(timed(summer.summary)).toHaveCSS('top', '624px');
    await expect(grid.locator('.all-day-cell .event-chip').filter({ hasText: allDay.summary })).toBeVisible();
    await expect(page).toHaveURL(/#\/calendar\/day\/2026-10-25$/);

    await page.goto('/#/calendar/day/2026-10-24');
    await expect(timed(summer.summary)).toHaveCSS('top', '672px');
    await expect(timed(midnight.summary)).toHaveCSS('top', '1128px');
    await expect(grid.locator('.all-day-cell .event-chip').filter({ hasText: allDay.summary })).toHaveCount(0);
    expect(await readCalendarObject(midnight.uid)).toBe(originalCalendar);
  } finally {
    const restored = await page.request.put('/settings', { data: { calendar_display_zone: original } });
    expect(restored.ok()).toBe(true);
    for (const event of [summer, midnight, allDay]) await removeCalendarObject(event.uid);
  }
});
