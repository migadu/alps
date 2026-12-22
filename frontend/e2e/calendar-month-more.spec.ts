import { expect, hasFocus, login, resetDav, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

async function seedBusyDay(run: number, day: string): Promise<string[]> {
  const titles = Array.from({ length: 6 }, (_, i) => `Review ${run} ${day} ${i + 1}`);
  for (const [i, summary] of titles.entries()) {
    const hour = String(i + 9).padStart(2, '0');
    await seedEvent({
      uid: `month-more-${run}-${day}-${i}`, summary,
      dtstart: `${day}T${hour}0000Z`, dtend: `${day}T${hour}3000Z`,
    });
  }
  return titles;
}

test('month overflow lists the whole day in place', async ({ page }) => {
  const titles = await seedBusyDay(Date.now(), '20260916');

  await login(page);
  await page.goto('/#/calendar/month/2026-09');
  const button = page.getByRole('button', { name: '+2 more', exact: true });
  const list = page.getByRole('dialog', { name: 'Wednesday, September 16, 2026' });
  await expect(button).toBeVisible();
  await expect(list).toHaveCount(0);

  // From the keyboard: the list opens over the month, and Escape gives the
  // focus back to where it was opened from.
  await button.press('Enter');
  await expect(list).toBeVisible();
  await expect(list.locator('.event-chip-title')).toHaveText(titles);
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09$/);
  await expect(page.locator('calendar-month-view')).toBeVisible();
  await expect(page.locator('calendar-page calendar-event-editor')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect.poll(() => hasFocus(button)).toBe(true);
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09$/);

  // The close button, and a click elsewhere on the page.
  await button.click();
  await expect(list).toBeVisible();
  await list.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(list).toHaveCount(0);
  await button.click();
  await expect(list).toBeVisible();
  await page.locator('calendar-month-view .month-header').click();
  await expect(list).toHaveCount(0);
  await expect(page.locator('calendar-page calendar-event-editor')).toHaveCount(0);

  // The date at the head of the list is the way on to Agenda at that day.
  await button.click();
  await list.getByRole('button', { name: 'Show events for Wednesday, September 16, 2026' }).click();
  await expect(page).toHaveURL(/#\/calendar\/agenda\/2026-09-16$/);
  await expect(page.locator('calendar-list-view .event-title')).toHaveText(titles);
  await page.goBack();
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09$/);
  await expect(button).toBeVisible();
  await expect(list).toHaveCount(0);

  // An entry the cell had no room for opens beside the month.
  await button.click();
  await list.getByRole('button', { name: titles[5] }).click();
  await expect(list).toHaveCount(0);
  await expect(page.locator('calendar-page event-panel')).toContainText(titles[5]);
  await expect(page).toHaveURL(/#\/calendar\/month\/2026-09\?.*eventUID=/);
  await expect(page.locator('calendar-month-view')).toBeVisible();
});

for (const dir of ['ltr', 'rtl'] as const) {
  test(`a day's list at the edge of the month stays on screen (${dir})`, async ({ page }) => {
    // The last cell of the grid: Saturday, October 3, in the week of September 27.
    await seedBusyDay(Date.now(), '20261003');
    await login(page);
    await page.goto('/#/calendar/month/2026-09');
    await page.evaluate(direction => { document.documentElement.dir = direction; }, dir);
    await page.getByRole('button', { name: '+2 more', exact: true }).click();
    const list = page.getByRole('dialog', { name: 'Saturday, October 3, 2026' });
    await expect(list).toBeVisible();
    await expect(list.locator('.event-chip')).toHaveCount(6);
    await expect(list).toBeInViewport({ ratio: 1 });
    for (const entry of await list.locator('.event-chip').all()) await expect(entry).toBeInViewport({ ratio: 1 });
  });
}
