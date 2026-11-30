import { readFile } from 'node:fs/promises';
import { expect, login, readCalendarObject, resetDav, seedEvent, test } from './fixtures';

test.afterEach(async () => { await resetDav(); });

test('a calendar can be downloaded as iCalendar without changing its events', async ({ page }) => {
  const run = Date.now();
  const uid = `export-old-${run}`;
  const summary = `An older meeting ${run}`;
  await seedEvent({ uid, summary, dtstart: '20240914T100000Z', dtend: '20240914T110000Z' });
  const before = await readCalendarObject(uid);
  await login(page);
  await page.goto('/#/calendar/month/2026-09');

  const row = page.locator('calendar-page .calendar-item:not(.tasks-toggle)').filter({ hasText: 'Calendar' });
  await row.hover();
  await row.getByRole('button', { name: 'More options' }).click();
  const action = row.getByRole('button', { name: 'Export calendar', exact: true });
  await expect(action).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await action.click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe('Calendar.ics');
  const contents = await readFile(await file.path(), 'utf8');
  expect(contents).toContain('BEGIN:VCALENDAR');
  expect(contents).toContain(`UID:${uid}`);
  expect(contents).toContain(`SUMMARY:${summary}`);
  expect(await readCalendarObject(uid)).toBe(before);
});
