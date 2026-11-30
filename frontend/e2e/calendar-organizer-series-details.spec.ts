import { expect, login, readCalendarObject, resetDav, seedCalendarObject, test, USER } from './fixtures';

test.afterEach(async () => { await resetDav(); });

test('the organizer can change the whole series title without moving the master or detached meetings', async ({ page }) => {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const compact = month.replace('-', '');
  const uid = `organizer-master-details-${Date.now()}`;
  const original = `Town hall ${uid}`;
  const revised = `Monthly briefing ${uid}`;
  await seedCalendarObject(uid, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPS fixtures//EN',
    'BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${original}`, 'DTSTAMP:20260901T000000Z',
    `DTSTART:${compact}07T120007Z`, `DTEND:${compact}07T130007Z`, 'RRULE:FREQ=WEEKLY;COUNT=3',
    `ORGANIZER:mailto:${USER.address}`, 'ATTENDEE;PARTSTAT=ACCEPTED:mailto:first-guest@far.example', 'END:VEVENT',
    'BEGIN:VEVENT', `UID:${uid}`, 'SUMMARY:Detached workshop', 'DTSTAMP:20260901T000000Z',
    `RECURRENCE-ID:${compact}14T120007Z`, `DTSTART:${compact}15T120007Z`, `DTEND:${compact}15T130007Z`,
    `ORGANIZER:mailto:${USER.address}`, 'ATTENDEE;PARTSTAT=TENTATIVE:mailto:workshop-guest@far.example', 'END:VEVENT',
    'END:VCALENDAR', '',
  ].join('\r\n'));
  await login(page);
  await page.goto(`/#/calendar/month/${month}`);

  const calendar = page.locator('calendar-page');
  const monthView = calendar.locator('calendar-month-view');
  const chips = monthView.locator('.event-chip');
  const originalChips = chips.filter({ hasText: original });
  await expect(originalChips).toHaveCount(2);
  await originalChips.last().click();
  await monthView.locator('calendar-event-preview').filter({ visible: true }).getByRole('button', { name: 'Edit Event', exact: true }).click();
  await calendar.locator('ui-confirm').getByRole('button', { name: 'Edit entire series', exact: true }).click();
  const editor = calendar.locator('calendar-event-modal');
  const dialog = editor.getByRole('dialog', { name: 'Edit entire series', exact: true });
  await expect(dialog).toBeVisible();
  await editor.getByLabel('Summary', { exact: true }).fill(revised);
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await editor.getByRole('button', { name: "Don't send", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(chips.filter({ hasText: revised })).toHaveCount(2);
  await expect(chips.filter({ hasText: 'Detached workshop' })).toHaveCount(1);

  const updated = await readCalendarObject(uid);
  expect(updated).toContain(`DTSTART:${compact}07T120007Z`);
  expect(updated).toContain(`RECURRENCE-ID:${compact}14T120007Z`);
  expect(updated).toContain(`DTSTART:${compact}15T120007Z`);
});
