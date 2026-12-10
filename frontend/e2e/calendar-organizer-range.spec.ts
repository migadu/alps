import { expect, login, readCalendarObject, resetDav, seedEvent, test, USER } from './fixtures';

test.afterEach(async () => { await resetDav(); });

test('an organizer edits the selected and future meeting occurrences', async ({ page }) => {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const compact = month.replace('-', '');
  const uid = `e2e-organizer-range-${Date.now()}`;
  const original = `Workshop ${uid}`;
  const changed = `Revised course ${uid}`;
  await seedEvent({
    uid,
    summary: original,
    organizer: USER.address,
    attendees: ['range-guest@far.example'],
    dtstart: `${compact}07T120000Z`,
    dtend: `${compact}07T130000Z`,
    rrule: 'FREQ=WEEKLY;COUNT=3',
  });
  await login(page);
  await page.goto(`/#/calendar/month/${month}`);
  const monthView = page.locator('calendar-month-view');
  const originalChips = monthView.locator('.event-chip', { hasText: original });
  await expect(originalChips).toHaveCount(3);
  await originalChips.nth(1).click();
  await page.locator('calendar-page event-panel alps-icon-btn.edit-btn').filter({ visible: true }).click();

  await page.locator('calendar-page event-panel').getByRole('button', { name: 'Edit this and following occurrences', exact: true }).click();
  const editor = page.locator('calendar-event-editor');
  await expect(editor.getByRole('heading', { name: 'Edit this and following occurrences' })).toBeVisible();
  await editor.getByLabel('Summary', { exact: true }).fill(changed);
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor.getByRole('dialog', { name: 'Send updates to the guests?' })).toBeVisible();
  await editor.getByRole('button', { name: 'Send', exact: true }).click();

  await expect(originalChips).toHaveCount(1);
  await expect(monthView.locator('.event-chip', { hasText: changed })).toHaveCount(2);
  expect(await readCalendarObject(uid)).toContain(`RECURRENCE-ID;RANGE=THISANDFUTURE:${compact}14T120000Z`);
});
