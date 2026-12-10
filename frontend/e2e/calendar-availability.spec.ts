import { expect, login, resetDav, test } from "./fixtures";

test.afterEach(async () => {
  await resetDav();
});

test("guest availability without a scheduling outbox still lets the editor save", async ({ page }) => {
  const title = `Availability fallback ${Date.now()}`;
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  await expect(page.getByRole("checkbox", { name: "Calendar", exact: true })).toBeVisible();
  await page.locator("calendar-page alps-create-button").click();
  const modal = page.locator("calendar-page calendar-event-editor");
  await modal.getByLabel("Summary", { exact: true }).fill(title);
  await modal.getByLabel("All Day").check();
  await modal.getByLabel("Start Date").fill("2026-06-16");
  await modal.getByLabel("End Date").fill("2026-06-16");
  const guest = modal.locator("alps-address-input.guests input");
  await guest.fill("guest@example.test");
  await guest.press("Enter");
  await modal.getByRole("button", { name: "Check guest availability" }).click();
  await expect(modal.getByText("This calendar server does not support guest availability.")).toBeVisible();
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("calendar-month-view .event-chip", { hasText: title })).toBeVisible();
});
