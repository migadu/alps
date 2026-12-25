import type { Page } from '@playwright/test';
import { apiHeaders, allowConsoleErrors, expect, login, readCalendarObject, removeCalendarObject, seedCalendarObject, seedEvent, test, toast, USER } from './fixtures';

test.use({ timezoneId: 'UTC' });

function monthCell(page: Page, date: string) {
  const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date));
  return page.locator('calendar-month-view .month-cell:not(.other-month)').filter({
    has: page.getByRole('button', { name: `Add event on ${day}`, exact: true }),
  });
}


test('dragging through Day, Week, and Month moves the event at once and preserves duration', async ({ page }) => {
  const uid = `e2e-drag-timed-${Date.now()}`;
  const summary = `Drag timed ${uid}`;
  await seedEvent({ uid, summary, dtstart: '20260601T010000Z', dtend: '20260601T014530Z' });
  await login(page);
  const grid = page.locator('calendar-time-grid');
  // A drop saves the move, with no editor, and the panel reads the event moved.
  const moved = async (start: string, end: string) => {
    await expect.poll(() => readCalendarObject(uid)).toContain(`DTSTART:${start}`);
    expect(await readCalendarObject(uid)).toContain(`DTEND:${end}`);
    await expect(page.locator('calendar-page event-panel')).toContainText(summary);
    await expect(page.locator('calendar-event-editor')).toHaveCount(0);
  };
  try {
    await page.goto('/#/calendar/day/2026-06-01');
    const block = grid.locator('.time-event').filter({ hasText: summary });
    await expect(block).toHaveAttribute('draggable', 'true');
    await block.dragTo(grid.locator('.time-column'), {
      sourcePosition: { x: 20, y: 8 }, targetPosition: { x: 24, y: 164 },
    });
    await moved('20260601T031500Z', '20260601T040030Z');

    await page.goto('/#/calendar/week/2026-06-01');
    await block.dragTo(grid.locator('.time-column').nth(1), {
      sourcePosition: { x: 20, y: 8 }, targetPosition: { x: 25, y: 164 },
    });
    await moved('20260602T031500Z', '20260602T040030Z');

    await page.goto('/#/calendar/month/2026-06');
    const month = page.locator('calendar-month-view');
    await month.locator('.event-chip').filter({ hasText: summary }).dragTo(monthCell(page, '2026-06-03'));
    await moved('20260603T031500Z', '20260603T040030Z');

    // Changed on another device since the calendar read it, the event stays.
    await seedEvent({ uid, summary: 'An edit from another device', dtstart: '20260603T031500Z', dtend: '20260603T050000Z' });
    allowConsoleErrors(page, /status of 412/);
    const conflict = page.waitForResponse(response =>
      response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/edit'));
    await month.locator('.event-chip').filter({ hasText: summary }).dragTo(monthCell(page, '2026-06-04'));
    expect((await conflict).status()).toBe(412);
    await expect(toast(page, 'This event was changed on another device, so it was not moved.')).toBeVisible();
    const kept = await readCalendarObject(uid);
    expect(kept).toContain('DTSTART:20260603T031500Z');
    expect(kept).toContain('DTEND:20260603T050000Z');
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
    await expect.poll(() => readCalendarObject(uid)).toContain('DTSTART;VALUE=DATE:20260611');
    const saved = await readCalendarObject(uid);
    expect(saved).toContain('RRULE:FREQ=WEEKLY;COUNT=3');
    expect(saved).toMatch(/RECURRENCE-ID;[^:\r\n]*VALUE=DATE[^:\r\n]*:20260608/);
    expect(saved).toContain('DTEND;VALUE=DATE:20260613');
    await expect(page.locator('calendar-page event-panel')).toContainText(summary);
    await expect(page.locator('calendar-event-editor')).toHaveCount(0);
  } finally {
    await removeCalendarObject(uid);
  }
});

test('dragging a task through Month and Week moves its due date and keeps its time', async ({ page }) => {
  const uid = `e2e-drag-task-${Date.now()}`;
  const summary = `Drag task ${uid}`;
  await seedCalendarObject(uid, [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//alps//e2e//EN', 'BEGIN:VTODO', `UID:${uid}`, 'DTSTAMP:20260101T000000Z',
    'DUE:20260602T143000Z', `SUMMARY:${summary}`, 'CATEGORIES:Errands', 'PRIORITY:1', 'END:VTODO', 'END:VCALENDAR', '',
  ].join('\r\n'));
  await login(page);
  const panel = page.locator('calendar-page task-panel');
  try {
    await page.goto('/#/calendar/month/2026-06');
    const inMonth = page.locator('calendar-month-view .event-chip.task').filter({ hasText: summary });
    await expect(inMonth).toHaveAttribute('draggable', 'true');
    await inMonth.dragTo(monthCell(page, '2026-06-04'));
    await expect.poll(() => readCalendarObject(uid)).toContain('DUE:20260604T143000Z');
    await expect(monthCell(page, '2026-06-04').locator('.event-chip.task').filter({ hasText: summary })).toBeVisible();
    await expect(panel).toContainText(summary);

    await page.goto('/#/calendar/week/2026-06-04');
    const grid = page.locator('calendar-time-grid');
    await grid.locator('.event-chip.task').filter({ hasText: summary }).dragTo(grid.locator('.all-day-cell').first());
    await expect.poll(() => readCalendarObject(uid)).toContain('DUE:20260601T143000Z');
    const stored = await readCalendarObject(uid);
    expect(stored).toContain('CATEGORIES:Errands');
    expect(stored).toContain('PRIORITY:1');
  } finally {
    await removeCalendarObject(uid);
  }
});

test('a meeting dragged to another day asks its organizer about the guests first', async ({ page }) => {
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
    const chip = view.locator('.event-chip').filter({ hasText: summary });
    const notify = page.locator('calendar-page ui-confirm.move-notify');
    await chip.dragTo(monthCell(page, `${month}-08`));
    await expect(notify.getByRole('dialog', { name: 'Send updates to the guests?' })).toBeVisible();
    await notify.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(notify).toHaveCount(0);
    expect(await readCalendarObject(uid)).toContain(`DTSTART:${dt}07T090000Z`);

    await chip.dragTo(monthCell(page, `${month}-08`));
    await notify.getByRole('button', { name: "Don't send", exact: true }).click();
    await expect.poll(() => readCalendarObject(uid)).toContain(`DTSTART:${dt}08T090000Z`);
    expect(await readCalendarObject(uid)).toContain('ATTENDEE');
    await expect(page.locator('calendar-event-editor')).toHaveCount(0);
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
    expect((await page.request.put('/settings', { headers: apiHeaders, data: { calendar_display_zone: 'Europe/Berlin' } })).ok()).toBe(true);
    await page.reload();
    const listed = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === '/calendar/events' && url.searchParams.get('start')?.endsWith('T22:00:00.000Z') === true;
    });
    await page.goto('/#/calendar/month/2026-10');
    expect((await listed).ok()).toBe(true);
    const month = page.locator('calendar-month-view');
    await month.locator('.event-chip').filter({ hasText: summary }).dragTo(monthCell(page, '2026-10-25'));
    await expect.poll(() => readCalendarObject(uid)).toContain('DTSTART:20261025T080000Z');
    const object = await readCalendarObject(uid);
    expect(object).toContain('DTEND:20261025T090000Z');
  } finally {
    expect((await page.request.put('/settings', { headers: apiHeaders, data: { calendar_display_zone: original } })).ok()).toBe(true);
    await removeCalendarObject(uid);
  }
});
