import { expect, login, resetDav, test } from "./fixtures";

test.afterEach(async () => {
  await resetDav();
});

test("guest availability, read by itself, without a scheduling outbox still lets the editor save", async ({ page }) => {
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
  const asked = page.waitForResponse((r) => new URL(r.url()).pathname === "/calendar/availability");
  const guest = modal.locator("alps-address-input.guests input");
  await guest.fill("guest@example.test");
  await guest.press("Enter");
  // Read by itself once there is a guest; without an outbox the pill says nothing more.
  expect((await (await asked).json()).status).toBe("unsupported");
  const pill = modal.locator("alps-address-input.guests .pill", { hasText: "guest@example.test" });
  await expect(pill).toBeVisible();
  await expect(pill.locator(".pill-note")).toHaveCount(0);
  await expect(modal.getByRole("button", { name: "Check guest availability" })).toHaveCount(0);
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("calendar-month-view .event-chip", { hasText: title })).toBeVisible();
});
