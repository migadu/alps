import { apiHeaders, expect, login, resetDav, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async ({ page }) => {
  await page.request.put('/settings', { headers: apiHeaders, data: { hour_format: 'auto' } });
  await resetDav();
});

test('event times accept shorthand and validate against the selected clock before saving', async ({ page }) => {
  await login(page);
  for (const clock of ['12', '24']) {
    await page.goto('/#/settings/localization');
    const savedFormat = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/settings' && response.request().method() === 'PUT');
    await page.locator('alps-setting-group[label="Time Format"] select').selectOption(clock);
    expect((await savedFormat).ok()).toBe(true);
    await page.goto('/#/calendar/day/2026-09-14');
    await expect(page.locator('calendar-time-grid .time-label').nth(14)).toHaveText(clock === '12' ? '02:00 PM' : '14:00');
    await page.getByRole('button', { name: 'Add Event', exact: true }).click();
    const editor = page.locator('calendar-event-editor');
    const start = editor.getByLabel('Start Time', { exact: true });
    const end = editor.getByLabel('End Time', { exact: true });
    await expect(start).toBeVisible();
    await editor.getByLabel('Summary', { exact: true }).fill(`Clock entry ${clock}`);
    await editor.getByLabel('Start Date', { exact: true }).fill('2026-09-14');
    await editor.getByLabel('End Date', { exact: true }).fill('2026-09-14');

    await start.fill(clock === '12' ? '130p' : '9.15');
    await start.press('Tab');
    await expect(start).toHaveValue(clock === '12' ? /^0?1:30\s*PM$/i : '09:15');

    await end.fill(clock === '12' ? '230' : '99:75');
    await expect(end).not.toHaveAttribute('aria-invalid', 'true');
    await end.press('Tab');
    await expect(end).toHaveAttribute('aria-invalid', 'true');
    await expect(end).toHaveAccessibleDescription(/enter a time/i);
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(end).toBeFocused();
    await end.fill(clock === '12' ? '230p' : '1015');
    await expect(end).not.toHaveAttribute('aria-invalid', 'true');

    const saved = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/calendar/events' && response.request().method() === 'POST');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    const response = await saved;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON()).toMatchObject({
      start: clock === '12' ? '2026-09-14T13:30' : '2026-09-14T09:15',
      end: clock === '12' ? '2026-09-14T14:30' : '2026-09-14T10:15',
      timeZone: 'UTC',
    });
    // Saved, the panel reads the new event in the editor's place.
    await expect(editor).toHaveCount(0);
  }
});
