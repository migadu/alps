import { expect, login, resetDav, seedCalendarObject, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('the calendar marks a cancelled event and names its state in the preview', async ({ page }) => {
  const uid = `cancelled-${Date.now()}`;
  await seedCalendarObject(uid, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPS//Test//EN', 'BEGIN:VEVENT',
    `UID:${uid}`, 'DTSTAMP:20261001T000000Z', 'DTSTART:20261020T100000Z', 'DTEND:20261020T110000Z',
    'SUMMARY:Workshop cancelled', 'STATUS:CANCELLED', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n'));
  await login(page);
  await page.goto('/#/calendar/day/2026-10-20');
  const event = page.locator('calendar-time-grid .time-event').filter({ hasText: 'Workshop cancelled' });
  await expect(event.getByRole('img', { name: 'Cancelled', exact: true })).toBeVisible();
  await event.click();
  const preview = page.locator('calendar-event-preview').filter({ visible: true });
  await expect(preview.getByText('Cancelled', { exact: true })).toBeVisible();
});
