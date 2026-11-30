import { expect, login, readCalendarObject, resetDav, seedEvent, test, USER, waitForSent } from './fixtures';

test.afterEach(async () => { await resetDav(); });

test('an organizer can invite a guest to one occurrence', async ({ page }) => {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const compactMonth = month.replace('-', '');
  const uid = `scoped-guests-${Date.now()}`;
  const summary = `Planning ${uid}`;
  const added = 'new-guest@far.example';
  await seedEvent({ uid, summary, organizer: USER.address, attendees: ['original-guest@far.example'],
    dtstart: `${compactMonth}07T120000Z`, dtend: `${compactMonth}07T130000Z`, rrule: 'FREQ=WEEKLY;COUNT=3' });
  await login(page);
  await page.goto(`/#/calendar/month/${month}`);

  const grid = page.locator('calendar-month-view');
  const chips = grid.locator('.event-chip', { hasText: summary });
  await expect(chips).toHaveCount(3);
  await chips.nth(1).click();
  await grid.locator('calendar-event-preview').filter({ visible: true }).getByRole('button', { name: 'Edit Event' }).click();
  await page.getByRole('button', { name: 'Edit this occurrence', exact: true }).click();
  const editor = page.locator('calendar-event-modal');
  const guests = editor.locator('alps-address-input.guests input');
  await expect(guests).toBeVisible();
  await guests.fill(added);
  await guests.press('Enter');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await editor.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(editor.locator('dialog')).toHaveCount(0);

  const stored = await readCalendarObject(uid);
  if (!stored) throw new Error('The calendar object is missing after the scoped save');
  const [series, edited] = stored.split('BEGIN:VEVENT').slice(1);
  expect(series).toContain('RRULE:FREQ=WEEKLY;COUNT=3');
  expect(series).not.toContain(added);
  expect(edited).toContain(`RECURRENCE-ID:${compactMonth}14T120000Z`);
  expect(edited).toContain(added);
  const sent = await waitForSent((message) => message.recipients.includes(added));
  expect(sent.recipients).toEqual([added]);
});
