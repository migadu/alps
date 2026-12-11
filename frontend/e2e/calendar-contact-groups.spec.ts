import { randomUUID } from 'node:crypto';
import { expect, login, resetDav, seedContact, test } from './fixtures';

test.afterEach(async () => { await resetDav(); });

test('calendar guest suggestions expand nested contact groups into distinct attendee pills', async ({ page }) => {
  const grace = randomUUID();
  const team = randomUUID();
  const nested = randomUUID();
  const groupName = `Project calendar group ${Date.now()}`;
  await seedContact({ uid: grace, name: 'Grace Test', email: 'grace-group@example.test' });
  await seedContact({
    uid: nested, name: 'Nested contacts', email: '',
    lines: ['X-ADDRESSBOOKSERVER-KIND:group', `X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:${grace}`, 'X-ADDRESSBOOKSERVER-MEMBER:mailto:neil-group@example.test'],
  });
  await seedContact({
    uid: team, name: groupName, email: '',
    lines: ['X-ADDRESSBOOKSERVER-KIND:group', `X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:${nested}`, 'X-ADDRESSBOOKSERVER-MEMBER:mailto:ada-group@example.test'],
  });

  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  await page.getByRole('button', { name: 'Add Event', exact: true }).click();
  const field = page.locator('calendar-event-editor alps-address-input.guests');
  const guests = field.getByRole('textbox', { name: 'Guests', exact: true });
  await guests.fill('ADA-GROUP@example.test');
  await guests.press('Enter');
  await guests.fill(groupName);
  await expect(field.getByRole('button', { name: new RegExp(groupName) })).toBeVisible();
  await guests.press('ArrowDown');
  await guests.press('Enter');
  await expect(field.locator('.pill-addr')).toHaveText(['ADA-GROUP@example.test', 'Grace Test', 'neil-group@example.test']);
  await expect(guests).toBeFocused();
});
