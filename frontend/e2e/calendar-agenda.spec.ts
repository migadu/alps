import { expect, login, resetDav, seedCalendarObject, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('Agenda lists a week from the selected day and pages through dates', async ({ page }) => {
  const run = Date.now();
  await seedEvent({
    uid: `agenda-later-${run}`, summary: `Planning ${run}`,
    dtstart: '20260919T143000Z', dtend: '20260919T153000Z',
  });
  await seedCalendarObject(`agenda-holiday-${run}`, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPS//Test//EN', 'BEGIN:VEVENT',
    `UID:agenda-holiday-${run}`, 'DTSTAMP:20260901T000000Z',
    'DTSTART;VALUE=DATE:20260916', 'DTEND;VALUE=DATE:20260917', `SUMMARY:Day off ${run}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n'));
  await seedEvent({
    uid: `agenda-next-${run}`, summary: `Next week ${run}`,
    dtstart: '20260923T000000Z', dtend: '20260923T010000Z',
  });
  await seedCalendarObject(`agenda-old-task-${run}`, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPS//Test//EN', 'BEGIN:VTODO',
    `UID:agenda-old-task-${run}`, 'DTSTAMP:20260901T000000Z',
    'DUE:20260915T090000Z', `SUMMARY:Old task ${run}`, 'END:VTODO', 'END:VCALENDAR', '',
  ].join('\r\n'));

  await login(page);
  await page.goto('/#/calendar/day/2026-09-16');
  await page.getByRole('radio', { name: 'Agenda' }).click();
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-16$/);
  const entries = page.locator('calendar-list-view .event-title');
  await expect(entries).toHaveText([`Day off ${run}`, `Planning ${run}`]);
  const planning = page.getByRole('button', { name: new RegExp(`Planning ${run}`) });
  await planning.focus();
  await page.keyboard.press('Enter');
  const panel = page.locator('calendar-page event-panel');
  await expect(panel).toContainText(`Planning ${run}`);
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-16\?eventPath=/);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-16$/);
  await expect(planning).toBeFocused();

  await page.locator('alps-nav-buttons').getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-23$/);
  await expect(entries).toHaveText([`Next week ${run}`]);
  await page.reload();
  await expect(entries).toHaveText([`Next week ${run}`]);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('radio', { name: 'Agenda' })).toBeChecked();
  await expect(entries).toHaveText([`Next week ${run}`]);
});
