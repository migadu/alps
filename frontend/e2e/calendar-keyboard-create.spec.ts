import { expect, login, readCalendarObject, resetDav, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('calendar creation targets can be reached and used without a pointer', async ({ page }) => {
  await login(page);
  const editor = page.locator('calendar-event-editor');
  await page.goto('/#/calendar/month/2026-09');
  const date = page.locator('calendar-month-view').getByRole('button', { name: 'Add event on Wednesday, September 16, 2026' });
  await expect(date).toBeVisible();
  await date.press('Enter');
  await expect(editor.getByLabel('Start Date')).toHaveValue('2026-09-16');
  await expect(editor.getByLabel('All Day')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);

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
  await expect(editor).toHaveCount(0);

  const allDay = page.locator('calendar-time-grid .all-day-row')
    .getByRole('button', { name: 'Add event on Wednesday, September 16, 2026' });
  await allDay.focus();
  await expect(allDay).toBeFocused();
  await page.keyboard.press('Space');
  await expect(editor.getByLabel('Start Date')).toHaveValue('2026-09-16');
  await expect(editor.getByLabel('All Day')).toBeChecked();
});

test('a month date can create a task, with confirmation before switching away from a draft', async ({ page }) => {
  const title = `Calendar task ${Date.now()}`;
  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  await page.locator('calendar-month-view').getByRole('button', { name: 'Add event on Wednesday, September 16, 2026' }).press('Enter');
  const event = page.locator('calendar-event-editor');
  await event.getByRole('radio', { name: 'Event', exact: true }).press('ArrowRight');
  const task = page.locator('calendar-page task-panel');
  await expect(task.getByRole('radio', { name: 'Task', exact: true })).toBeFocused();
  await task.getByRole('radio', { name: 'Task', exact: true }).press('ArrowLeft');
  await expect(event.getByRole('radio', { name: 'Event', exact: true })).toBeFocused();
  await event.getByRole('radio', { name: 'Event', exact: true }).press('ArrowRight');
  await expect(task.getByRole('radio', { name: 'Task', exact: true })).toBeFocused();
  await expect(task.locator('.due-date input')).toHaveValue('2026-09-16');
  await expect(task.locator('.due-time')).toHaveCount(0);
  await task.locator('.title-input input').fill(title);
  await task.getByRole('radio', { name: 'Event', exact: true }).click();
  await task.getByRole('button', { name: 'Keep editing' }).click();
  await expect(task.getByRole('radio', { name: 'Task', exact: true })).toBeChecked();
  await expect(task.locator('.title-input input')).toHaveValue(title);
  const created = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/calendar/tasks');
  await task.getByRole('button', { name: 'Save', exact: true }).click();
  const { uid } = await (await created).json();
  expect(await readCalendarObject(uid)).toContain('DUE;VALUE=DATE:20260916');
  await expect(page).toHaveURL(/\?task=/);
  await expect(page.locator('calendar-month-view .event-chip.task', { hasText: title })).toBeVisible();
  await expect(task.getByRole('heading', { name: title })).toBeVisible();
  await page.goBack();
  await expect(task).toHaveCount(0);
});

test('a clicked hour is kept when switching between event and task', async ({ page }) => {
  await login(page);
  await page.goto('/#/calendar/day/2026-09-16');
  await page.locator('calendar-time-grid .time-slot-button[data-slot="0-13"]').press('Enter');
  const event = page.locator('calendar-event-editor');
  await event.getByRole('radio', { name: 'Task', exact: true }).click();
  const task = page.locator('calendar-page task-panel');
  await expect(task.locator('.due-date input')).toHaveValue('2026-09-16');
  await expect(task.locator('.due-time input')).toHaveValue('13:00');
  await task.getByRole('radio', { name: 'Event', exact: true }).click();
  await expect(event.getByLabel('Start Time')).toHaveValue(/^(?:1:00 PM|13:00)$/i);
  await event.getByRole('radio', { name: 'Task', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(task).toHaveCount(0);
  await expect(event).toHaveCount(0);
});
