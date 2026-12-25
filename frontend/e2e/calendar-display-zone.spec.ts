import { apiHeaders, allowConsoleErrors, expect, login, readCalendarObject, removeCalendarObject, seedEvent, test, toast } from './fixtures';

test.use({ timezoneId: 'America/New_York' });

test('a saved display zone places events on its own days and keeps all-day dates', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(globalThis, 'Temporal', { value: undefined }); });
  await login(page);
  const before = await page.request.get('/settings');
  expect(before.ok()).toBe(true);
  const original = (await before.json()).Settings.calendar_display_zone ?? '';
  const suffix = Date.now();
  const summer = { uid: `e2e-display-zone-summer-${suffix}`, summary: `Display hour ${suffix}` };
  const midnight = { uid: `e2e-display-zone-midnight-${suffix}`, summary: `Across midnight ${suffix}` };
  const allDay = { uid: `e2e-display-zone-date-${suffix}`, summary: `Date only ${suffix}` };
  await seedEvent({ ...summer, dtstart: '20261024T120000Z', dtend: '20261024T130000Z', rrule: 'FREQ=DAILY;COUNT=2' });
  await seedEvent({ ...midnight, dtstart: '20261024T213000Z', dtend: '20261024T223000Z' });
  await seedEvent({ ...allDay, dtstart: '20261025', dtend: '20261026' });
  const originalCalendar = await readCalendarObject(midnight.uid);

  try {
    await page.goto('/#/calendar/day/2026-10-25');
    await page.goto('/#/settings/caldav');
    const picker = page.getByLabel('Calendar display time zone', { exact: true });
    await expect(picker).toBeVisible();
    const saved = page.waitForResponse(res => res.request().method() === 'PUT'
      && new URL(res.url()).pathname === '/settings'
      && res.request().postDataJSON()?.calendar_display_zone === 'Europe/Berlin');
    await picker.selectOption('Europe/Berlin');
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await expect(picker).toHaveValue('Europe/Berlin');

    await page.goto('/#/calendar/day/2026-10-25');
    const grid = page.locator('calendar-time-grid');
    const timed = (summary: string) => grid.locator('.time-event-place').filter({ hasText: summary });
    await expect(timed(midnight.summary)).toHaveCSS('top', '0px');
    await expect(timed(summer.summary)).toHaveCSS('top', '624px');
    await expect(grid.locator('.all-day-cell .event-chip').filter({ hasText: allDay.summary })).toBeVisible();
    await expect(page).toHaveURL(/#\/calendar\/day\/2026-10-25$/);

    await page.goto('/#/calendar/day/2026-10-24');
    await expect(timed(summer.summary)).toHaveCSS('top', '672px');
    await expect(timed(midnight.summary)).toHaveCSS('top', '1128px');
    await expect(grid.locator('.all-day-cell .event-chip').filter({ hasText: allDay.summary })).toHaveCount(0);
    expect(await readCalendarObject(midnight.uid)).toBe(originalCalendar);
  } finally {
    const restored = await page.request.put('/settings', { headers: apiHeaders, data: { calendar_display_zone: original } });
    expect(restored.ok()).toBe(true);
    for (const event of [summer, midnight, allDay]) await removeCalendarObject(event.uid);
  }
});

test('new timed events start in the saved calendar zone and let the author choose another zone', async ({ page }) => {
  await login(page);
  const settings = await page.request.get('/settings');
  expect(settings.ok()).toBe(true);
  const original = (await settings.json()).Settings.calendar_display_zone ?? '';
  const savedObjects: string[] = [];
  const save = async () => {
    const sent = page.waitForResponse(res => res.request().method() === 'POST' && new URL(res.url()).pathname === '/calendar/events');
    await page.locator('calendar-event-editor').getByRole('button', { name: 'Save', exact: true }).click();
    const response = await sent;
    expect(response.ok()).toBe(true);
    const { path } = await response.json() as { path: string };
    const uid = path.split('/').at(-1)!.replace(/\.ics$/, '');
    savedObjects.push(uid);
    return readCalendarObject(uid);
  };
  try {
    const changed = await page.request.put('/settings', { headers: apiHeaders, data: { calendar_display_zone: 'Europe/Berlin' } });
    expect(changed.ok()).toBe(true);
    await page.goto('/#/calendar/month/2026-10');
    await page.reload();
    const add = page.locator('calendar-page').getByRole('button', { name: 'Add Event', exact: true });
    const editor = page.locator('calendar-event-editor');
    const zone = editor.getByRole('combobox', { name: 'Event time zone', exact: true });
    for (const repeating of [false, true]) {
      await add.click();
      await editor.getByLabel('Summary', { exact: true }).fill(`Zone authoring ${Date.now()} ${repeating}`);
      if (repeating) await editor.getByRole('combobox', { name: 'Repeat', exact: true }).selectOption('WEEKLY');
      await expect(zone).toHaveValue('Europe/Berlin');
      if (repeating) await zone.selectOption('Asia/Tokyo');
      await editor.getByLabel('Start Date', { exact: true }).fill('2026-10-25');
      await editor.getByLabel('Start Time', { exact: true }).fill('9:00 AM');
      await editor.getByLabel('End Date', { exact: true }).fill('2026-10-25');
      await editor.getByLabel('End Time', { exact: true }).fill('10:00 AM');
      const object = await save();
      const selected = repeating ? 'Asia/Tokyo' : 'Europe/Berlin';
      expect(object).toContain(`DTSTART;TZID=${selected}:20261025T090000`);
      expect(object).toContain(`DTEND;TZID=${selected}:20261025T100000`);
      expect(object).toContain(`TZID:${selected}`);
      await expect(editor).toHaveCount(0);
    }

    await page.goto('/#/calendar/day/2026-03-29');
    await page.locator('calendar-time-grid button.time-slot-button[data-slot="0-2"]').press('Enter');
    await expect(zone).toHaveValue('Europe/Berlin');
    const start = editor.getByLabel('Start Time', { exact: true });
    await expect(start).toHaveValue('2:00 AM');
    await editor.getByLabel('Summary', { exact: true }).fill('Skipped Berlin hour');
    allowConsoleErrors(page, /Failed to load resource:.*400/);
    const rejected = page.waitForResponse(res => res.request().method() === 'POST' && new URL(res.url()).pathname === '/calendar/events');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await rejected).status()).toBe(400);
    await expect(toast(page, 'Choose start and end times that occur once in the selected time zone.')).toBeVisible();
    await expect(start).toHaveValue('2:00 AM');
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    // The title typed is asked about first.
    await editor.locator('ui-confirm.discard').getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(editor).toHaveCount(0);

    await page.locator('calendar-time-grid button.all-day-create').press('Enter');
    await editor.getByLabel('Summary', { exact: true }).fill('Berlin all-day appointment');
    await expect(zone).toHaveCount(0);
    const allDay = await save();
    expect(allDay).toContain('DTSTART;VALUE=DATE:20260329');
    expect(allDay).toContain('DTEND;VALUE=DATE:20260330');
  } finally {
    const restored = await page.request.put('/settings', { headers: apiHeaders, data: { calendar_display_zone: original } });
    expect(restored.ok()).toBe(true);
    for (const uid of savedObjects) await removeCalendarObject(uid);
  }
});

test('the editor shows and saves an existing timed event in the saved calendar zone', async ({ page }) => {
  await login(page);
  const settings = await page.request.get('/settings');
  expect(settings.ok()).toBe(true);
  const original = (await settings.json()).Settings.calendar_display_zone ?? '';
  const suffix = Date.now();
  const event = { uid: `e2e-display-zone-edit-${suffix}`, summary: `Zoned edit ${suffix}` };
  // 09:00 in Berlin, the display zone; 03:00 in this New York browser.
  await seedEvent({ ...event, dtstart: '20261210T080000Z', dtend: '20261210T090000Z' });
  try {
    const changed = await page.request.put('/settings', { headers: apiHeaders, data: { calendar_display_zone: 'Europe/Berlin' } });
    expect(changed.ok()).toBe(true);
    await page.goto('/#/calendar/day/2026-12-10');
    await page.reload();
    await page.getByRole('button', { name: new RegExp(event.summary) }).click();
    await page.locator('calendar-page event-panel').getByRole('button', { name: 'Edit Event' }).click();
    const editor = page.locator('calendar-event-editor');
    const start = editor.getByLabel('Start Time', { exact: true });
    const end = editor.getByLabel('End Time', { exact: true });
    await expect(start).toHaveValue('9:00 AM');
    await expect(end).toHaveValue('10:00 AM');
    await expect(editor.getByText('Start and end times are in Europe/Berlin.')).toBeVisible();

    await start.fill('9:30 AM');
    await start.press('Tab');
    await end.fill('10:30 AM');
    await end.press('Tab');
    const saved = page.waitForResponse(res => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/edit'));
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await saved).ok()).toBe(true);
    await expect(editor).toHaveCount(0);
    const stored = await readCalendarObject(event.uid);
    expect(stored).toMatch(/DTSTART:20261210T083000Z\r?\n/);
    expect(stored).toMatch(/DTEND:20261210T093000Z\r?\n/);
  } finally {
    const restored = await page.request.put('/settings', { headers: apiHeaders, data: { calendar_display_zone: original } });
    expect(restored.ok()).toBe(true);
    await removeCalendarObject(event.uid);
  }
});
