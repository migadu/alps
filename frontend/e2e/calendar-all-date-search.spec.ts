import { expect, login, resetDav, seedCalendarObject, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('all-date search shows the archived event and opens the next occurrence of a series', async ({ page }) => {
  const run = Date.now();
  const query = `All dates ${run}`;
  const archive = `${query} archive`;
  const series = `${query} workshop`;
  const seriesUID = `all-date-series-${run}`;
  await seedEvent({
    uid: `all-date-archive-${run}`, summary: archive, dtstart: '20170914T090000Z', dtend: '20170914T100000Z',
  });
  await seedCalendarObject(seriesUID, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPS//e2e//EN', 'BEGIN:VEVENT',
    `UID:${seriesUID}`, `SUMMARY:${series}`, 'DTSTAMP:20260901T000000Z',
    'DTSTART:20990907T090000Z', 'DTEND:20990907T100000Z', 'RRULE:FREQ=WEEKLY;COUNT=3',
    'EXDATE:20990907T090000Z', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n'));

  await login(page);
  await page.goto(`/#/calendar/day/2026-11-30?q=${encodeURIComponent(query)}`);
  const results = page.locator('calendar-list-view');
  await expect(results.locator('.no-results')).toBeVisible();
  await page.getByRole('button', { name: 'All dates', exact: true }).click();
  await expect(page).toHaveURL(/&scope=all$/);
  await expect(results.locator('.event-title')).toHaveText([archive, series]);
  await page.reload();
  await expect(results.locator('.event-title')).toHaveText([archive, series]);
  const hit = results.getByRole('button', { name: new RegExp(series) });
  await expect(hit.locator('.date-day')).toHaveText('14');
  await hit.click();
  const panel = page.locator('calendar-page event-panel');
  await expect(panel.locator('.title')).toHaveText(series);
  // Back closes the event, then leaves the search of all dates.
  await page.goBack();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/&scope=all$/);
  await page.goBack();
  await expect(results.locator('.no-results')).toBeVisible();
});
