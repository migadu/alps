import { expect, login, resetDav, seedCalendarObject, test } from "./fixtures";

test.afterEach(async () => {
  await resetDav();
});

test("an occurrence link opens the exact event and editor across reload and Back", async ({ page }) => {
  const uid = `e2e-event-link-${Date.now()}`;
  const chosen = `Linked occurrence ${uid}`;
  const calendarView = "#/calendar/month/2026-07";
  const link = `${calendarView}?${new URLSearchParams({
    eventPath: `/caldav/alice@example.test/calendars/default/${uid}.ics`,
    eventUID: uid,
    occurrence: "2026-06-23T09:00:00Z",
  })}`;
  await seedCalendarObject(uid, [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//alps//e2e//EN",
    "BEGIN:VEVENT", `UID:${uid}`, "DTSTAMP:20260101T000000Z",
    "DTSTART:20260616T090000Z", "DTEND:20260616T100000Z", "RRULE:FREQ=WEEKLY;COUNT=2",
    "SUMMARY:Series master", "END:VEVENT",
    "BEGIN:VEVENT", `UID:${uid}`, "DTSTAMP:20260101T000000Z",
    "RECURRENCE-ID:20260623T090000Z", "DTSTART:20260801T110000Z", "DTEND:20260801T120000Z",
    `SUMMARY:${chosen}`, "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n"));
  await login(page);
  await page.goto("/#/calendar/month/2026-08");
  await page.locator("calendar-month-view .event-chip", { hasText: chosen }).click();
  const anchor = page.locator("calendar-event-preview").getByRole("link", { name: "Open event link" });
  await expect(anchor).toHaveAttribute("href", /occurrence=2026-06-23T09%3A00%3A00Z/);

  await page.goto(`/${calendarView}`);
  await expect(page.locator("calendar-month-view")).toBeVisible();
  await page.evaluate(hash => { window.location.hash = hash; }, link);

  const details = page.locator("calendar-page ui-modal.event-link-modal");
  await expect(details.getByRole("heading", { name: chosen, exact: true })).toBeVisible();
  await page.reload();
  await expect(details.getByRole("heading", { name: chosen, exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Edit Event", exact: true }).click();
  const editor = page.locator("calendar-page calendar-event-modal");
  await expect(editor.getByLabel("Summary", { exact: true })).toHaveValue(chosen);
  await expect(editor.getByLabel("Start Date", { exact: true })).toHaveValue("2026-08-01");
  await page.reload();
  await expect(editor.getByLabel("Summary", { exact: true })).toHaveValue(chosen);
  await page.goBack();
  await expect(details.getByRole("heading", { name: chosen, exact: true })).toBeVisible();
  await page.goBack();
  await expect(details).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${calendarView}$`));
});
