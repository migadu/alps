import { expect, login, readCalendarObject, resetDav, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'America/Los_Angeles' });
test.afterEach(async () => { await resetDav(); });

test('calendar keeps the floating hour and original slot when editing one occurrence', async ({ page }) => {
  const run = Date.now();
  const uid = `floating-opening-${run}`;
  const summary = `Early opening ${run}`;
  await seedEvent({ uid, summary, dtstart: '20260601T003000', dtend: '20260601T010000', rrule: 'FREQ=WEEKLY;COUNT=4' });
  await login(page);
  await page.goto('/#/calendar/day/2026-06-08');

  const opening = page.getByRole('button', { name: new RegExp(summary) });
  await expect(opening).toBeVisible();
  await opening.click();
  await page.locator('calendar-event-preview').filter({ visible: true }).getByRole('button', { name: 'Edit Event' }).click();
  await page.getByRole('button', { name: 'Edit this occurrence', exact: true }).click();
  const modal = page.locator('calendar-event-modal');
  const start = modal.getByLabel('Start Time', { exact: true });
  const end = modal.getByLabel('End Time', { exact: true });
  await expect(start).toHaveValue(/^(?:00:30|12:30\s*AM)$/i);
  await expect(end).toHaveValue(/^0?1:00(?:\s*AM)?$/i);
  await start.fill('1:05 AM');
  await start.press('Tab');
  await expect(end).toHaveValue(/^0?1:05(?:\s*AM)?$/i);
  await end.fill('1:45 AM');
  await modal.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(modal.locator('dialog')).toHaveCount(0);

  const stored = await readCalendarObject(uid);
  expect(stored).toMatch(/DTSTART:20260608T010500\r?\n/);
  expect(stored).toMatch(/RECURRENCE-ID:20260608T003000\r?\n/);
  expect(stored).toMatch(/DTSTART:20260601T003000\r?\n/);
});
