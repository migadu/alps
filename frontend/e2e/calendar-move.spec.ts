import { expect, login, readCalendarObject, resetDav, seedEvent, test } from "./fixtures";

test.afterEach(async () => {
  await resetDav();
});

test("the event preview can move a saved event to another calendar", async ({ page }) => {
  const suffix = Date.now();
  const uid = `e2e-calendar-move-${suffix}`;
  const summary = `E2E Move ${suffix}`;
  const destination = `E2E Destination ${suffix}`;
  await seedEvent({ uid, summary, dtstart: "20260616T090000Z", dtend: "20260616T100000Z" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  await page.locator('calendar-page alps-icon-btn[title="Add Calendar"]').click();
  const prompt = page.locator("calendar-page ui-prompt");
  await prompt.locator("input").fill(destination);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  const target = page.getByRole("checkbox", { name: destination, exact: true });
  await expect(target).toBeVisible();

  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await chip.click();
  await page.locator("calendar-event-preview").getByRole("button", { name: "Move event", exact: true }).click();
  const move = page.locator("calendar-page ui-modal.move-event-modal");
  await expect(move.getByRole("dialog", { name: "Move event" })).toBeVisible();
  await move.getByLabel("Calendar", { exact: true }).selectOption({ label: destination });
  await move.getByRole("button", { name: "Move", exact: true }).click();
  await expect(move).toHaveCount(0);
  expect(await readCalendarObject(uid)).toBeNull();

  await page.reload();
  await expect(chip).toBeVisible();
  await target.click();
  await expect(chip).toHaveCount(0);
});

test("a personal series can move only this and following occurrences", async ({ page }) => {
  const suffix = Date.now();
  const uid = `e2e-calendar-following-move-${suffix}`;
  const summary = `E2E Series move ${suffix}`;
  const destination = `E2E Series destination ${suffix}`;
  await seedEvent({ uid, summary, dtstart: "20260601T090000Z", dtend: "20260601T100000Z", rrule: "FREQ=WEEKLY;COUNT=4" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  await page.locator('calendar-page alps-icon-btn[title="Add Calendar"]').click();
  const prompt = page.locator("calendar-page ui-prompt");
  await prompt.locator("input").fill(destination);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  const target = page.getByRole("checkbox", { name: destination, exact: true });
  await expect(target).toBeVisible();

  const chips = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chips).toHaveCount(4);
  await chips.nth(1).click();
  const preview = page.locator("calendar-event-preview").filter({ visible: true });
  await preview.getByRole("button", { name: /^Move (event|entire series)$/ }).click();
  const move = page.locator("calendar-page ui-modal.move-event-modal");
  const scope = move.getByLabel("Choose which occurrences this action applies to.", { exact: true });
  await expect(scope).toBeVisible();
  await scope.selectOption({ label: "Move this and following occurrences" });
  await move.getByLabel("Calendar", { exact: true }).selectOption({ label: destination });
  await move.getByRole("button", { name: "Move", exact: true }).click();
  await expect(move).toHaveCount(0);
  expect(await readCalendarObject(uid)).toContain("RRULE:FREQ=WEEKLY;COUNT=1");

  await page.reload();
  await expect(chips).toHaveCount(4);
  await target.click();
  await expect(chips).toHaveCount(1);
});
