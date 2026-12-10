import { expect, login, readCalendarObject, resetDav, seedEvent, test } from './fixtures';

test.afterEach(async () => { await resetDav(); });

test('a personal series can edit this and following occurrences', async ({ page }) => {
  const run = Date.now();
  const uid = `range-edit-${run}`;
  const original = `Workshop ${run}`;
  const changed = `Revised course ${run}`;
  await seedEvent({ uid, summary: original, dtstart: '20260601', dtend: '20260602', rrule: 'FREQ=WEEKLY;COUNT=4' });
  await login(page);
  await page.goto('/#/calendar/month/2026-06');

  const month = page.locator('calendar-month-view');
  const chips = month.locator('.event-chip');
  const originalChips = chips.filter({ hasText: original });
  await expect(originalChips).toHaveCount(4);
  await originalChips.nth(1).click();
  await page.locator('calendar-page event-panel').getByRole('button', { name: 'Edit Event' }).click();
  await page.locator('calendar-page event-panel').getByRole('button', { name: 'Edit this and following occurrences', exact: true }).click();
  const editor = page.locator('calendar-event-editor');
  const dialog = editor.getByRole('heading', { name: 'Edit this and following occurrences', exact: true });
  await expect(dialog).toBeVisible();
  await editor.getByLabel('Summary', { exact: true }).fill(changed);
  await editor.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(dialog).not.toBeVisible();
  await expect(originalChips).toHaveCount(1);
  await expect(chips.filter({ hasText: changed })).toHaveCount(3);
  const stored = await readCalendarObject(uid);
  expect(stored).toMatch(/RECURRENCE-ID;[^:\r\n]*RANGE=THISANDFUTURE[^:\r\n]*:20260608/);
  expect(stored).toContain('RRULE:FREQ=WEEKLY;COUNT=4');
});

test('a personal series can change its repeat pattern from this occurrence forward', async ({ page }) => {
  const run = Date.now();
  const uid = `range-repeat-${run}`;
  const original = `Weekly workshop ${run}`;
  const changed = `Daily session ${run}`;
  await seedEvent({ uid, summary: original, dtstart: '20260601', dtend: '20260602', rrule: 'FREQ=WEEKLY;COUNT=4' });
  await login(page);
  await page.goto('/#/calendar/month/2026-06');

  const month = page.locator('calendar-month-view');
  const chips = month.locator('.event-chip');
  const originalChips = chips.filter({ hasText: original });
  await expect(originalChips).toHaveCount(4);
  await originalChips.nth(1).click();
  await page.locator('calendar-page event-panel').getByRole('button', { name: 'Edit Event' }).click();
  await page.locator('calendar-page event-panel').getByRole('button', { name: 'Edit this and following occurrences', exact: true }).click();
  const editor = page.locator('calendar-event-editor');
  const repeat = editor.getByRole('combobox', { name: 'Repeat', exact: true });
  await repeat.selectOption('DAILY');
  await editor.getByLabel('After a number of occurrences', { exact: true }).check();
  await editor.getByLabel('Number of occurrences', { exact: true }).fill('2');
  await editor.getByLabel('Summary', { exact: true }).fill(changed);
  await editor.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(chips.filter({ hasText: changed })).toHaveCount(2);
  await expect(originalChips).toHaveCount(1);
  const stored = await readCalendarObject(uid);
  expect(stored).toContain('RRULE:FREQ=WEEKLY;COUNT=1');
  expect(stored).toContain(`UID:${uid}`);
});
