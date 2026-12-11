import { expect, login, resetDav, seedCalendarObject, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('month, week and day event chips open the event beside the calendar from the keyboard', async ({ page }) => {
  const run = Date.now();
  const timed = `Timed plan ${run}`;
  const allDay = `Day off ${run}`;
  await seedEvent({
    uid: `keyboard-timed-${run}`, summary: timed,
    dtstart: '20260916T093000Z', dtend: '20260916T103000Z',
  });
  await seedCalendarObject(`keyboard-all-day-${run}`, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPS//Test//EN', 'BEGIN:VEVENT',
    `UID:keyboard-all-day-${run}`, 'DTSTAMP:20260901T000000Z',
    'DTSTART;VALUE=DATE:20260916', 'DTEND;VALUE=DATE:20260917', `SUMMARY:${allDay}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n'));

  await login(page);
  for (const [view, date] of [['month', '2026-09'], ['week', '2026-09-16'], ['day', '2026-09-16']]) {
    await page.goto(`/#/calendar/${view}/${date}`);
    for (const summary of [timed, allDay]) {
      const chip = page.getByRole('button', { name: summary });
      await expect(chip).toBeVisible();
      await chip.focus();
      await expect(chip).toBeFocused();
      await page.keyboard.press('Enter');
      const panel = page.getByRole('region', { name: summary });
      await expect(panel).toContainText(summary);
      await expect(page).toHaveURL(/[?&]eventPath=/);
      // The chip keeps the focus, and Escape closes the event.
      await expect(chip).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await expect(page).not.toHaveURL(/[?&]eventPath=/);
      await expect(chip).toBeFocused();
    }
  }
});
