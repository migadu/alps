import { expect, login, resetDav, seedEvent, test } from './fixtures';

test.use({ timezoneId: 'UTC' });
test.afterEach(async () => { await resetDav(); });

test('overlapping events can each be seen and opened in day and week', async ({ page }) => {
  const run = Date.now();
  const events = [
    { summary: `Planning ${run}`, dtstart: '20260916T090000Z', dtend: '20260916T103000Z' },
    { summary: `Review ${run}`, dtstart: '20260916T093000Z', dtend: '20260916T103000Z' },
    { summary: `Coffee ${run}`, dtstart: '20260916T103000Z', dtend: '20260916T110000Z' },
  ];
  for (const [index, event] of events.entries()) {
    await seedEvent({ ...event, uid: `overlap-${run}-${index}` });
  }
  await login(page);

  for (const view of ['day', 'week']) {
    await page.goto(`/#/calendar/${view}/2026-09-16`);
    const eventsInView = page.locator('calendar-time-grid .time-event');
    const [planning, review, coffee] = events.map(({ summary }) => eventsInView.filter({ hasText: summary }));
    await expect(planning).toBeVisible();
    await expect(review).toBeVisible();
    await expect(coffee).toBeVisible();
    const first = (await planning.boundingBox())!;
    const second = (await review.boundingBox())!;
    const separate = (await coffee.boundingBox())!;
    expect(first.x + first.width).toBeLessThanOrEqual(second.x);
    expect(first.y + first.height).toBeGreaterThan(second.y);
    expect(separate.width).toBeGreaterThan(Math.max(first.width, second.width));

    for (const [index, chip] of [planning, review].entries()) {
      await chip.click();
      await expect(page.locator('calendar-event-preview').filter({ visible: true })).toContainText(events[index].summary);
      await page.keyboard.press('Escape');
    }
  }
});
