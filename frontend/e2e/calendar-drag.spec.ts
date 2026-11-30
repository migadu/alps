import type { Page } from '@playwright/test';
import { allowConsoleErrors, expect, login, readCalendarObject, removeCalendarObject, seedEvent, test, USER } from './fixtures';

test.use({ timezoneId: 'UTC' });

function monthCell(page: Page, date: string) {
  const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date));
  return page.locator('calendar-month-view .month-cell:not(.other-month)').filter({
    has: page.getByRole('button', { name: `Add event on ${day}`, exact: true }),
  });
}


test('dragging through Day, Week, and Month stages the move and preserves duration', async ({ page }) => {
  const uid = `e2e-drag-timed-${Date.now()}`;
  const summary = `Drag timed ${uid}`;
  await seedEvent({ uid, summary, dtstart: '20260601T010000Z', dtend: '20260601T014530Z' });
  await login(page);
  const editor = page.locator('calendar-event-modal');
  const grid = page.locator('calendar-time-grid');
  const save = async (start: string, end: string) => {
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(editor.getByRole('dialog')).toHaveCount(0);
    const saved = await readCalendarObject(uid);
    expect(saved).toContain(`DTSTART:${start}`);
    expect(saved).toContain(`DTEND:${end}`);
  };
  try {
    await page.goto('/#/calendar/day/2026-06-01');
    const block = grid.locator('.time-event').filter({ hasText: summary });
    await expect(block).toHaveAttribute('draggable', 'true');
    await block.dragTo(grid.locator('.time-column'), {
      sourcePosition: { x: 20, y: 8 }, targetPosition: { x: 24, y: 164 },
    });
    await expect(editor.getByLabel('Start Time', { exact: true })).toHaveValue(/^0?3:15(?:\s*AM)?$/i);
    await save('20260601T031500Z', '20260601T040030Z');

    await page.goto('/#/calendar/week/2026-06-01');
    await block.dragTo(grid.locator('.time-column').nth(1), {
      sourcePosition: { x: 20, y: 8 }, targetPosition: { x: 25, y: 164 },
    });
    await expect(editor.getByLabel('Start Date', { exact: true })).toHaveValue('2026-06-02');
    await save('20260602T031500Z', '20260602T040030Z');

    await page.goto('/#/calendar/month/2026-06');
    const month = page.locator('calendar-month-view');
    const target = monthCell(page, '2026-06-03');
    await month.locator('.event-chip').filter({ hasText: summary }).dragTo(target);
    await expect(editor.getByLabel('Start Date', { exact: true })).toHaveValue('2026-06-03');
    await save('20260603T031500Z', '20260603T040030Z');

    const thursday = monthCell(page, '2026-06-04');
    await month.locator('.event-chip').filter({ hasText: summary }).dragTo(thursday);
    await expect(editor.getByLabel('Start Date', { exact: true })).toHaveValue('2026-06-04');
    await seedEvent({ uid, summary: 'An edit from another device', dtstart: '20260603T031500Z', dtend: '20260603T050000Z' });
    allowConsoleErrors(page, /status of 412/);
    const conflict = page.waitForResponse(response =>
      response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/edit'));
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await conflict).status()).toBe(412);
    expect(await readCalendarObject(uid)).toContain('DTEND:20260603T050000Z');
  } finally {
    await removeCalendarObject(uid);
  }
});

test('a dragged all-day repeat still asks which occurrence to move', async ({ page }) => {
  const uid = `e2e-drag-date-${Date.now()}`;
  const summary = `Drag all-day ${uid}`;
  await seedEvent({ uid, summary, dtstart: '20260601', dtend: '20260603', rrule: 'FREQ=WEEKLY;COUNT=3' });
  await login(page);
  try {
    await page.goto('/#/calendar/month/2026-06');
    await monthCell(page, '2026-06-08').locator('.event-chip').filter({ hasText: summary })
      .dragTo(monthCell(page, '2026-06-11'));
    await page.locator('calendar-page ui-confirm').getByRole('button', { name: 'Edit this occurrence', exact: true }).click();
    const editor = page.locator('calendar-event-modal');
    await expect(editor.getByLabel('All Day', { exact: true })).toBeChecked();
    await expect(editor.getByLabel('Start Date', { exact: true })).toHaveValue('2026-06-11');
    await expect(editor.getByLabel('End Date', { exact: true })).toHaveValue('2026-06-12');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(editor.getByRole('dialog')).toHaveCount(0);
    const saved = await readCalendarObject(uid);
    expect(saved).toContain('RRULE:FREQ=WEEKLY;COUNT=3');
    expect(saved).toMatch(/RECURRENCE-ID;[^:\r\n]*VALUE=DATE[^:\r\n]*:20260608/);
    expect(saved).toContain('DTSTART;VALUE=DATE:20260611');
    expect(saved).toContain('DTEND;VALUE=DATE:20260613');
  } finally {
    await removeCalendarObject(uid);
  }
});

test('a meeting dragged to another day keeps the normal organizer confirmation', async ({ page }) => {
  const suffix = Date.now();
  const uid = `e2e-drag-meeting-${suffix}`;
  const summary = `Drag meeting ${suffix}`;
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const dt = month.replace('-', '');
  await seedEvent({
    uid, summary, dtstart: `${dt}07T090000Z`, dtend: `${dt}07T100000Z`,
    organizer: USER.address, attendees: ['guest@example.test'],
  });
  await login(page);
  try {
    await page.goto(`/#/calendar/month/${month}`);
    const view = page.locator('calendar-month-view');
    await view.locator('.event-chip').filter({ hasText: summary }).dragTo(monthCell(page, `${month}-08`));
    const editor = page.locator('calendar-event-modal');
    await expect(editor.getByLabel('Start Date', { exact: true })).toHaveValue(`${month}-08`);
    expect(await readCalendarObject(uid)).toContain(`DTSTART:${dt}07T090000Z`);
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    const notify = editor.locator('ui-confirm');
    await expect(notify.getByRole('dialog', { name: 'Send updates to the guests?' })).toBeVisible();
    await notify.getByRole('button', { name: 'Cancel', exact: true }).click();
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    expect(await readCalendarObject(uid)).toContain(`DTSTART:${dt}07T090000Z`);
  } finally {
    await removeCalendarObject(uid);
  }
});

test('moving between Month days keeps the clock time of the display zone across DST', async ({ page }) => {
  const uid = `e2e-drag-zoned-${Date.now()}`;
  const summary = `Drag in Berlin ${uid}`;
  await seedEvent({ uid, summary, dtstart: '20261018T070000Z', dtend: '20261018T080000Z' });
  await login(page);
  const original = (await (await page.request.get('/settings')).json()).Settings.calendar_display_zone ?? '';
  try {
    expect((await page.request.put('/settings', { data: { calendar_display_zone: 'Europe/Berlin' } })).ok()).toBe(true);
    await page.reload();
    const listed = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === '/calendar/events' && url.searchParams.get('start')?.endsWith('T22:00:00.000Z') === true;
    });
    await page.goto('/#/calendar/month/2026-10');
    expect((await listed).ok()).toBe(true);
    const month = page.locator('calendar-month-view');
    await month.locator('.event-chip').filter({ hasText: summary }).dragTo(monthCell(page, '2026-10-25'));
    const editor = page.locator('calendar-event-modal');
    await expect(editor.getByLabel('Start Time', { exact: true })).toHaveValue(/^0?9:00(?:\s*AM)?$/i);
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(editor.getByRole('dialog')).toHaveCount(0);
    const object = await readCalendarObject(uid);
    expect(object).toContain('DTSTART:20261025T080000Z');
    expect(object).toContain('DTEND:20261025T090000Z');
  } finally {
    expect((await page.request.put('/settings', { data: { calendar_display_zone: original } })).ok()).toBe(true);
    await removeCalendarObject(uid);
  }
});
