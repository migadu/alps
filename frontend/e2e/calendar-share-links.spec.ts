import { expect, login, test } from './fixtures';

test('a calendar link focuses the named collection after navigation and reload', async ({ page }) => {
  await login(page);
  const response = await page.request.get('/calendar/calendars');
  expect(response.ok()).toBe(true);
  const { calendars } = await response.json() as { calendars: { name: string; path: string }[] };
  const calendar = calendars.find(item => item.name === 'Calendar');
  expect(calendar).toBeDefined();

  const query = new URLSearchParams({ cal: calendar!.path });
  await page.goto(`/#/calendar?${query}`);
  const selected = page.getByRole('checkbox', { name: calendar!.name, exact: true });
  await expect(selected).toBeFocused();
  await expect(page).toHaveURL(/#\/calendar\/(?:day|week|month|agenda|year)\/.+\?cal=/);
  await page.reload();
  await expect(selected).toBeFocused();
});
