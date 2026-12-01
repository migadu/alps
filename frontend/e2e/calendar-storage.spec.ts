import { expect, login, resetDav, seedCalendarObject, seedEvent, test } from './fixtures';

test.afterEach(async () => {
    await resetDav();
});

test('calendar storage opens the largest event by its reported DAV resource size', async ({ page }) => {
    const uid = `storage-large-${Date.now()}`;
    const summary = 'Large calendar item';
    await seedEvent({ uid: `${uid}-small`, summary: 'Small calendar item', dtstart: '20260615T090000Z' });
    await seedCalendarObject(uid, [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//alps//e2e//EN',
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `SUMMARY:${summary}`,
        'DTSTAMP:20260101T000000Z',
        'DTSTART:20250101T090000Z',
        `DESCRIPTION:${'Description '.repeat(300)}`,
        'END:VEVENT',
        'END:VCALENDAR',
        '',
    ].join('\r\n'));
    await login(page);
    await page.goto('/#/calendar/month/2026-06');

    const row = page.locator('calendar-page .calendar-item:not(.tasks-toggle)').filter({ hasText: 'Calendar' });
    await expect(row.getByRole('checkbox')).toBeChecked({ timeout: 15_000 });
    await row.hover();
    await row.getByRole('button', { name: 'More options' }).click();
    await row.getByRole('button', { name: 'Calendar storage', exact: true }).click();

    const dialog = page.locator('calendar-storage-dialog');
    await expect(dialog.getByRole('dialog', { name: 'Calendar storage' })).toBeVisible();
    const items = dialog.locator('ol li');
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText(summary);
    await expect(items.nth(1)).toContainText('Small calendar item');
    await items.first().getByRole('link', { name: summary }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Event details' })).toBeVisible();
    await expect(page.getByRole('heading', { name: summary })).toBeVisible();
});
