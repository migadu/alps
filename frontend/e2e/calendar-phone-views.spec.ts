import { expect, login, resetDav, seedCalendarObject, seedEvent, test } from './fixtures';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('a phone can read a week as a list and the same date stays selected on a wide screen', async ({ page }) => {
  const run = Date.now();
  const summary = `Customer project planning and review ${run}`;
  await seedEvent({
    uid: `phone-week-${run}`, summary,
    dtstart: '20260914T130000Z', dtend: '20260914T140000Z',
  });
  await seedCalendarObject(`phone-old-task-${run}`, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPS//Test//EN', 'BEGIN:VTODO',
    `UID:phone-old-task-${run}`, 'DTSTAMP:20260901T000000Z',
    'DUE:20260911T090000Z', `SUMMARY:Earlier task ${run}`, 'END:VTODO', 'END:VCALENDAR', '',
  ].join('\r\n'));

  await login(page);
  const url = /#\/calendar\/week\/2026-09-16$/;
  await page.goto('/#/calendar/week/2026-09-16');
  const list = page.locator('calendar-list-view');
  const row = list.getByRole('button', { name: new RegExp(summary) });
  await expect(row).toBeVisible();
  await expect(list).not.toContainText(`Earlier task ${run}`);
  await expect(page.locator('calendar-week-view')).toHaveCount(0);
  await row.tap();
  // The event takes the screen, the list hidden beneath it.
  const panel = page.locator('calendar-page event-panel');
  await expect(panel).toContainText(summary);
  await expect(list).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(row).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('calendar-week-view')).toBeVisible();
  await expect(list).toHaveCount(0);
  await expect(page).toHaveURL(url);
});

test('a phone shows compact day counts in Month and opens the selected day’s events', async ({ page }) => {
  const run = Date.now();
  const summary = `Month phone review ${run}`;
  await seedEvent({
    uid: `phone-month-${run}`, summary,
    dtstart: '20260916T110000Z', dtend: '20260916T120000Z',
  });

  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  const month = page.locator('calendar-month-view');
  const day = month.getByRole('button', { name: /show events for wednesday, september 16/i });
  await expect(day).toHaveText('1');
  await expect(day).toHaveAccessibleDescription('1');
  await expect(month.locator('.event-chip')).toHaveCount(0);
  await day.tap();
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-16$/);
  await expect(page.locator('calendar-list-view .event-title')).toHaveText([summary]);
});

test('a phone can switch a month date to a new task and return to the month', async ({ page }) => {
  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  const month = page.locator('calendar-month-view');
  await month.getByRole('button', { name: 'Add event on Wednesday, September 16, 2026' }).tap();
  const switcher = page.locator('calendar-page alps-toggle[slot="creation"]');
  const centred = () => switcher.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return Math.abs(rect.x + rect.width / 2 - window.innerWidth / 2) < 1;
  });
  await expect.poll(centred).toBe(true);
  await switcher.getByRole('radio', { name: 'Task', exact: true }).tap();
  const task = page.locator('calendar-page task-panel');
  await expect(month).toBeHidden();
  await expect(task.locator('.due-date input')).toHaveValue('2026-09-16');
  await expect.poll(centred).toBe(true);
  await page.setViewportSize({ width: 320, height: 844 });
  const clearsBack = () => page.evaluate(() => {
    const cal = document.querySelector('calendar-page')?.shadowRoot;
    const panel = cal?.querySelector('task-panel')?.shadowRoot?.querySelector('alps-detail-panel')?.shadowRoot;
    const back = panel?.querySelector('.back-btn');
    const toggle = cal?.querySelector('alps-toggle[slot="creation"]');
    if (!back || !toggle) return false;
    return toggle.getBoundingClientRect().left >= back.getBoundingClientRect().right;
  });
  await expect.poll(clearsBack).toBe(true);
  await task.getByRole('button', { name: 'Cancel', exact: true }).tap();
  await expect(task).toHaveCount(0);
  await expect(month).toBeVisible();
});
