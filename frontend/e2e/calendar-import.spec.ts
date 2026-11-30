import { expect, login, resetDav, test } from "./fixtures";

test.afterEach(async () => {
  await resetDav();
});

test("a calendar import continues after closing and keeps its final outcomes after browsing", async ({ page }) => {
  const file = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ALPS test//EN",
    "BEGIN:VEVENT",
    "UID:calendar-import-one",
    "DTSTAMP:20260601T000000Z",
    "DTSTART:20260616T090000Z",
    "SUMMARY:Imported event one",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:calendar-import-two",
    "DTSTAMP:20260601T000000Z",
    "DTSTART:20260617T090000Z",
    "SUMMARY:Imported event two",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTAMP:20260601T000000Z",
    "DTSTART:20260617T110000Z",
    "SUMMARY:Event without an ID",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  const calendar = page.locator("calendar-page .calendars-list .calendar-item:not(.tasks-toggle)", { hasText: "Calendar" });
  await expect(calendar.getByRole("checkbox")).toBeChecked();
  await calendar.hover();
  await calendar.getByRole("button", { name: "More options" }).click();
  await calendar.getByRole("button", { name: "Import events" }).click({ timeout: 5_000 });

  const importer = page.locator("calendar-import-modal");
  await expect(importer.getByRole("dialog", { name: "Import events" })).toBeVisible();
  await expect(importer).toContainText("Import into Calendar");
  await importer.getByLabel("iCalendar file").setInputFiles({
    name: "events.ics",
    mimeType: "text/calendar",
    buffer: Buffer.from(file),
  });
  let releaseUpload = () => {};
  const uploadGate = new Promise<void>(resolve => { releaseUpload = resolve; });
  await page.route("**/calendar/calendars/*/import", async route => {
    await uploadGate;
    await route.continue();
  });
  try {
    await importer.getByRole("button", { name: "Import", exact: true }).click();
    await expect(importer.getByRole("progressbar", { name: "Calendar import" })).toBeVisible();
    await importer.getByRole("button", { name: "Close", exact: true }).click();
    await expect(importer).toHaveCount(0);

    await page.goto("/#/mailbox/INBOX");
    await expect(page.locator("mailbox-page")).toBeVisible();
  } finally {
    releaseUpload();
  }

  await page.goto("/#/calendar/month/2026-06");
  await page.getByRole("button", { name: "Calendar import", exact: true }).click();
  await expect(importer).toContainText("2 events imported");
  await expect(importer).toContainText("Skipped 0 · Failed 1");
  await expect(importer).toContainText("Event without an ID");
  await expect(importer).toContainText("Invalid event or series");
  await importer.getByRole("button", { name: "Close", exact: true }).click();

  const chips = page.locator("calendar-month-view .event-chip");
  await expect(chips.filter({ hasText: "Imported event one" })).toBeVisible();
  await expect(chips.filter({ hasText: "Imported event two" })).toBeVisible();
  await expect(chips.filter({ hasText: "Event without an ID" })).toHaveCount(0);
});
