import { expect, login, test } from './fixtures';

test('consecutive calendar shortcuts in the same turn use the newest date', async ({ page }) => {
  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  await expect(page.locator('calendar-month-view')).toBeVisible();
  await page.evaluate(() => {
    // Dispatch before the browser can deliver the queued hashchange events.
    for (const key of ['w', 'ArrowRight', 'a']) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    }
  });
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-08$/);
  await expect(page.locator('calendar-list-view')).toBeVisible();
});

test('calendar shortcuts control the view and respect focused fields, dialogs and the preference', async ({ page }) => {
  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  await expect(page.locator('calendar-month-view')).toBeVisible();
  await page.keyboard.press('w');
  await expect(page).toHaveURL(/#\/calendar\/week\/2026-09-01$/);
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#\/calendar\/week\/2026-09-08$/);
  await page.keyboard.press('a');
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-08$/);

  // `c`, like Add Event, does nothing until the calendar list has loaded.
  // Waited for here, so that the `c` typed into the search below opens
  // nothing because the field has the focus, not because nothing could open
  // yet, and the `c` after it opens the editor.
  await expect(page.locator('calendar-page').getByRole('button', { name: 'Add Event', exact: true })).toBeEnabled();
  const query = page.getByRole('textbox', { name: 'Calendar' });
  await page.keyboard.press('/');
  await expect(query).toBeFocused();
  await page.keyboard.press('c');
  await expect(query).toHaveValue('c');
  const editor = page.locator('calendar-page calendar-event-editor');
  await expect(editor).toHaveCount(0);
  await query.blur();
  await page.keyboard.press('c');
  await expect(editor.getByRole('heading', { name: 'New Event' })).toBeVisible();
  // The editor's title has the focus, and the keys are its own.
  await expect(editor.getByLabel('Summary', { exact: true })).toBeFocused();
  await page.keyboard.press('m');
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-08$/);
  // What was typed is asked about before Escape discards it.
  await page.keyboard.press('Escape');
  await editor.locator('ui-confirm.discard').getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(editor).toHaveCount(0);

  await page.keyboard.press('?');
  const help = page.locator('keyboard-shortcuts-dialog');
  await expect(help.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible();
  await expect(help.locator('kbd').filter({ hasText: /^a$/ })).toBeVisible();
  const enabled = help.getByRole('checkbox', { name: 'Enable character shortcuts' });
  await enabled.uncheck();
  try {
    await page.keyboard.press('Escape');
    await expect(help).toHaveCount(0);
    await page.keyboard.press('m');
    await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-08$/);
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-15$/);
  } finally {
    await page.getByRole('button', { name: 'Profile options' }).click();
    await page.getByText('Keyboard shortcuts', { exact: true }).click();
    await enabled.check();
    await page.keyboard.press('Escape');
  }
});
