import { expect, login, test } from './fixtures';

test.use({ timezoneId: 'UTC' });

test('calendar creation targets can be reached and used without a pointer', async ({ page }) => {
  await login(page);
  const editor = page.locator('calendar-event-modal');
  await page.goto('/#/calendar/month/2026-09');
  const date = page.locator('calendar-month-view').getByRole('button', { name: 'Add event on Wednesday, September 16, 2026' });
  await expect(date).toBeVisible();
  await date.press('Enter');
  await expect(editor.getByLabel('Start Date')).toHaveValue('2026-09-16');
  await expect(editor.getByLabel('All Day')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(editor.getByRole('dialog', { name: 'New Event' })).toHaveCount(0);

  await page.goto('/#/calendar/week/2026-09-16');
  const slots = page.getByRole('grid', { name: 'Add Event' });
  const tabStop = slots.locator('button[tabindex="0"]');
  await expect(tabStop).toHaveCount(1);
  await tabStop.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(tabStop).toHaveAccessibleName('Add event on Tuesday, September 15, 2026 at 01:00 AM');
  await expect(tabStop).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(editor.getByLabel('Start Date')).toHaveValue('2026-09-15');
  await expect(editor.getByLabel('Start Time')).toHaveValue(/^0?1:00(?:\s*AM)?$/i);
  await expect(editor.getByLabel('All Day')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(editor.getByRole('dialog', { name: 'New Event' })).toHaveCount(0);

  const allDay = page.locator('calendar-time-grid .all-day-row')
    .getByRole('button', { name: 'Add event on Wednesday, September 16, 2026' });
  await allDay.focus();
  await expect(allDay).toBeFocused();
  await page.keyboard.press('Space');
  await expect(editor.getByLabel('Start Date')).toHaveValue('2026-09-16');
  await expect(editor.getByLabel('All Day')).toBeChecked();
});
