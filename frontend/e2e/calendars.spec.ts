// Calendars made, renamed and deleted from the Calendar page, through the real
// stack.
//
// The unit tests drive the sidebar against a stubbed calendar service. Here the
// caldav plugin sends what it sends a real server, an MKCALENDAR, a PROPPATCH
// of the display name and a DELETE of the collection, and the sidebar shows
// what the CalDAV server lists afterwards. So the prompt, the plugin's routes,
// the server's answers and the read after each agree, or this fails.

import type { Locator, Page } from "@playwright/test";
import { apiHeaders, allowConsoleErrors, expect, login, readCalendarObject, resetDav, resetSettings, seedCalendarObject, seedEvent, test } from "./fixtures";

const run = Date.now();

test.afterEach(async () => {
  // Drops the calendars made here along with their events: every other spec
  // expects the one calendar an account starts with.
  await resetDav();
});

/** The sidebar's row for the calendar named `name`. */
function calendarRow(page: Page, name: string): Locator {
  return page.locator("calendar-page .calendars-list .calendar-item:not(.tasks-toggle)")
    .filter({ has: page.getByRole("checkbox", { name, exact: true }) });
}

/** Opens a calendar's menu in the sidebar and picks `entry` from it. */
async function fromMenu(row: Locator, entry: string): Promise<void> {
  // The menu is display: none until its row is hovered.
  await row.hover();
  await row.getByRole("button", { name: "More options" }).click();
  await row.locator("button.dropdown-item").filter({ hasText: entry }).click();
}

async function withCalendarSettingsCleanup(page: Page, row: Locator, check: () => Promise<void>): Promise<void> {
  const calendarURL = page.url();
  try {
    await check();
  } finally {
    await resetSettings();
  }
  await page.context().clearCookies();
  await login(page);
  await page.goto(calendarURL);
  await page.reload();
  await expect(row.getByRole("checkbox")).toBeChecked();
}

test("free/busy follows the server across reload without hiding the calendar's events", async ({ page }) => {
  const summary = `E2E Busy ${run}`;
  await seedEvent({ uid: `e2e-busy-${run}`, summary, dtstart: "20260616T090000Z", dtend: "20260616T100000Z" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  const row = calendarRow(page, "Calendar");
  const menu = row.getByRole("button", { name: "More options" });
  const freeBusy = row.getByRole("button", { name: "Include in free/busy" });
  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chip).toBeVisible();
  await row.hover();
  await menu.click();
  await expect(freeBusy).toHaveAttribute("aria-pressed", "true");
  const save = page.waitForResponse((res) => res.request().method() === "PUT" && new URL(res.url()).pathname.endsWith("/free-busy"));
  await freeBusy.click();
  expect((await save).status()).toBe(200);
  await expect(row.getByRole("checkbox")).toBeChecked();
  await expect(chip).toBeVisible();

  await page.reload();
  await expect(chip).toBeVisible();
  await row.hover();
  await menu.click();
  await expect(freeBusy).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await withCalendarSettingsCleanup(page, row, async () => {
    await row.getByRole("checkbox").click();
    await expect(chip).toHaveCount(0);
    await row.hover();
    await menu.click();
    await expect(freeBusy).toHaveAttribute("aria-pressed", "false");
  });
});

test("the order on a server without calendar-order survives reload and can be changed with the keyboard", async ({ page }) => {
  const name = `E2E Order ${run}`;
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  const rows = page.locator("calendar-page .calendars-list .calendar-item:not(.tasks-toggle) .calendar-control");
  await expect(rows).toHaveText(["Calendar"]);

  await page.locator('calendar-page alps-icon-btn[title="Add Calendar"]').click();
  const prompt = page.locator("calendar-page ui-prompt");
  await prompt.locator("input").fill(name);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await expect(rows).toHaveText(["Calendar", name]);

  try {
    const row = calendarRow(page, name);
    const trigger = row.getByRole("button", { name: "More options" });
    await row.getByRole("checkbox").press("Tab");
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    const moveUp = row.getByRole("button", { name: "Move Up" });
    await expect(moveUp).toBeEnabled();
    const saved = page.waitForResponse(
      (res) => res.request().method() === "PUT" && new URL(res.url()).pathname === "/settings" &&
        Array.isArray(res.request().postDataJSON()?.ui?.calendarOrder),
    );
    await moveUp.press("Enter");
    expect((await saved).status()).toBe(200);
    await expect(rows).toHaveText([name, "Calendar"]);
    await expect(trigger).toBeFocused();

    await page.reload();
    await expect(rows).toHaveText([name, "Calendar"]);
    const savedAgain = page.waitForResponse(
      (res) => res.request().method() === "PUT" && new URL(res.url()).pathname === "/settings" &&
        Array.isArray(res.request().postDataJSON()?.ui?.calendarOrder),
    );
    await fromMenu(row, "Move Down");
    expect((await savedAgain).status()).toBe(200);
    await expect(rows).toHaveText(["Calendar", name]);
  } finally {
    await resetSettings();
  }
});

test("a calendar made in the sidebar takes events, and is renamed and deleted", async ({ page }) => {
  const name = `E2E Trips ${run}`;
  const renamed = `E2E Journeys ${run}`;
  const summary = `E2E Flight ${run}`;
  await login(page);
  // The event below is dated in June 2026, so the month on screen is that one.
  await page.goto("/#/calendar/month/2026-06");
  // The account's own calendar, listed by the first read.
  await expect(calendarRow(page, "Calendar")).toBeVisible({ timeout: 15_000 });

  await page.locator('calendar-page alps-icon-btn[title="Add Calendar"]').click();
  const prompt = page.locator("calendar-page ui-prompt");
  await prompt.locator("input").fill(name);
  const made = page.waitForResponse(
    (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/calendar/calendars",
  );
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  expect((await made).status(), "the server made the calendar").toBe(200);
  const row = calendarRow(page, name);
  await expect(row).toBeVisible();
  // Checked as it is made, so that the events added to it show.
  await expect(row.getByRole("checkbox")).toBeChecked();

  await page.locator("calendar-page alps-create-button").click();
  const modal = page.locator("calendar-page calendar-event-editor");
  await modal.getByLabel("Summary", { exact: true }).fill(summary);
  // Offered beside the account's own calendar, now that there are two.
  await modal.getByLabel("Calendar", { exact: true }).selectOption({ label: name });
  await modal.getByLabel("All Day").check();
  await modal.getByLabel("Start Date").fill("2026-06-16");
  await modal.getByLabel("End Date").fill("2026-06-16");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chip).toBeVisible();
  // Filed in the new calendar: its box hides the event across a reload and
  // shows it again when checked.
  const stored = page.waitForResponse(
    (res) => res.request().method() === "PUT" && new URL(res.url()).pathname === "/settings"
      && Array.isArray(res.request().postDataJSON()?.ui?.hiddenCalendars),
  );
  await row.getByRole("checkbox").click();
  await expect(chip).toHaveCount(0);
  expect((await stored).ok()).toBe(true);
  await page.reload();
  await expect(row.getByRole("checkbox")).not.toBeChecked();
  await expect(chip).toHaveCount(0);
  await row.getByRole("checkbox").click();
  await expect(chip).toBeVisible();

  await fromMenu(row, "Rename");
  await expect(prompt.locator("input")).toHaveValue(name);
  await prompt.locator("input").fill(renamed);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  const renamedRow = calendarRow(page, renamed);
  await expect(renamedRow).toBeVisible();
  await expect(calendarRow(page, name)).toHaveCount(0);
  // A rename changes the name, not the calendar: its box and its event stay.
  await expect(renamedRow.getByRole("checkbox")).toBeChecked();
  await expect(chip).toBeVisible();

  await fromMenu(renamedRow, "Delete");
  const confirm = page.locator("calendar-page ui-confirm");
  await expect(confirm).toContainText(renamed);
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(calendarRow(page, renamed)).toHaveCount(0);
  await expect(chip).toHaveCount(0);

  // Gone from the server, not only from the page.
  await page.reload();
  await expect(calendarRow(page, "Calendar")).toBeVisible({ timeout: 15_000 });
  await expect(calendarRow(page, renamed)).toHaveCount(0);
  await expect(chip).toHaveCount(0);
});

test("an existing event stays in its calendar, and the editor does not offer another", async ({ page }) => {
  const uid = `e2e-kept-${run}`;
  const summary = `E2E Kept ${run}`;
  const other = `E2E Elsewhere ${run}`;
  await seedEvent({ uid, summary, dtstart: "20260616T090000Z", dtend: "20260616T100000Z" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  await expect(calendarRow(page, "Calendar")).toBeVisible({ timeout: 15_000 });

  // A second calendar, so that the editor shows its calendar picker.
  await page.locator('calendar-page alps-icon-btn[title="Add Calendar"]').click();
  const prompt = page.locator("calendar-page ui-prompt");
  await prompt.locator("input").fill(other);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await expect(calendarRow(page, other)).toBeVisible();

  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await chip.click();
  await page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true }).first().click();
  const modal = page.locator("calendar-page calendar-event-editor");
  const picker = modal.getByLabel("Calendar", { exact: true });
  // The server keeps an event in its calendar when it is saved. The picker
  // could be changed all the same, and the change was ignored, unannounced.
  await expect(picker).toBeDisabled();
  await expect(picker.locator("option:checked")).toHaveText("Calendar");

  await modal.getByLabel("Location", { exact: true }).fill("Room 4");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect(modal).toHaveCount(0);
  // Saved where it was, and shown with the other calendar hidden.
  expect(await readCalendarObject(uid)).toContain("LOCATION:Room 4");
  await calendarRow(page, other).getByRole("checkbox").click();
  await expect(chip).toBeVisible();
});

test("an imported meeting link can be opened and edited", async ({ page }) => {
  const uid = `e2e-meeting-link-${run}`;
  const summary = `E2E Meeting Link ${run}`;
  const original = "https://meet.example.com/old";
  const edited = "https://meet.example.com/new";
  const details = "https://example.com/event-details";
  await seedCalendarObject(uid, [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//alps//e2e//EN", "BEGIN:VEVENT",
    `UID:${uid}`, `SUMMARY:${summary}`, "DTSTAMP:20260101T000000Z",
    "DTSTART:20260616T090000Z", "DTEND:20260616T100000Z",
    `CONFERENCE;VALUE=URI:${original}`, `URL:${details}`, "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n"));
  await login(page);
  await page.goto("/#/calendar/month/2026-06");

  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await chip.click();
  const preview = page.locator("calendar-page event-panel");
  await expect(preview.getByRole("link", { name: "Join meeting" })).toHaveAttribute("href", original);
  // The address names the event open, as a link to it.
  await expect(page).toHaveURL(/[?&]eventPath=/);
  const eventLink = preview.getByRole("link", { name: "Event link", exact: true });
  await expect(eventLink).toHaveCount(1);
  await expect(eventLink).toHaveAttribute("href", details);
  await preview.locator("alps-icon-btn.edit-btn").click();

  const modal = page.locator("calendar-page calendar-event-editor");
  const link = modal.getByLabel("Meeting link", { exact: true });
  const save = modal.getByRole("button", { name: "Save", exact: true });
  await expect(link).toHaveValue(original);

  await link.fill("tel:+15550100");
  await save.click();
  await expect(link).toHaveJSProperty("validationMessage", "Enter a meeting link starting with http:// or https://.");

  await link.fill(edited);
  await save.click();
  await expect(modal).toHaveCount(0);
  expect(await readCalendarObject(uid)).toContain(`CONFERENCE;VALUE=URI:${edited}`);
  expect(await readCalendarObject(uid)).toContain(`URL:${details}`);
});

test("a calendar description can be edited and cleared without renaming it", async ({ page }) => {
  const summary = "Trips & visits\nFirst half of the year";
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  const row = calendarRow(page, "Calendar");
  await expect(row).toBeVisible({ timeout: 15_000 });

  await fromMenu(row, "Description");
  const prompt = page.locator("calendar-page ui-prompt");
  const description = prompt.getByRole("textbox", { name: "Description", exact: true });
  await description.fill("Trips & visits");
  await description.press("Enter");
  await expect(description).toHaveValue("Trips & visits\n");
  await description.fill(summary);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row.locator(".calendar-description")).toHaveText(/Trips & visits/);

  await page.reload();
  await expect(row.getByRole("checkbox", { name: "Calendar", exact: true })).toBeChecked({ timeout: 15_000 });
  await fromMenu(row, "Description");
  await expect(description).toHaveValue(summary);
  await description.clear();
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row.locator(".calendar-description")).toHaveCount(0);
  await expect(row.getByRole("checkbox", { name: "Calendar", exact: true })).toBeChecked();
});

test("a calendar color changes its event chips and survives reload with its other properties", async ({ page }) => {
  const summary = `E2E Color ${run}`;
  const note = "Existing calendar description";
  const rgb = "rgb(18, 52, 86)";
  await seedEvent({ uid: `e2e-color-${run}`, summary, dtstart: "20260616T090000Z", dtend: "20260616T100000Z" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  const row = calendarRow(page, "Calendar");
  await expect(row).toBeVisible({ timeout: 15_000 });

  const prompt = page.locator("calendar-page ui-prompt");
  await fromMenu(row, "Description");
  await prompt.getByRole("textbox", { name: "Description" }).fill(note);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row.locator(".calendar-description")).toHaveText(note);

  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chip).toBeVisible();
  await expect(chip).not.toHaveCSS("background-color", rgb);

  await fromMenu(row, "Color");
  const picker = prompt.locator('input[type="color"]');
  await picker.fill("#123456");
  const saved = page.waitForResponse(res => res.request().method() === "PATCH" && new URL(res.url()).pathname.startsWith("/calendar/calendars/"));
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  expect((await saved).status()).toBe(200);
  await expect(chip).toHaveCSS("background-color", rgb);
  await expect(row.locator(".calendar-checkbox")).toHaveCSS("background-color", rgb);

  await page.reload();
  await expect(row.getByRole("checkbox", { name: "Calendar", exact: true })).toBeChecked({ timeout: 15_000 });
  await expect(row.locator(".calendar-description")).toHaveText(note);
  await expect(chip).toHaveCSS("background-color", rgb);
  await expect(row.locator(".calendar-checkbox")).toHaveCSS("background-color", rgb);
});

test("an event's classification is saved and shown after a reload", async ({ page }) => {
  const uid = `e2e-classification-${run}`;
  const summary = `E2E Classification ${run}`;
  await seedEvent({ uid, summary, dtstart: "20260616T090000Z", dtend: "20260616T100000Z" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");

  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await chip.click();
  const preview = page.locator("calendar-page event-panel");
  await preview.locator("alps-icon-btn.edit-btn").click();

  const modal = page.locator("calendar-page calendar-event-editor");
  const picker = modal.getByLabel("Event classification", { exact: true });
  await expect(picker).toHaveValue("");
  await picker.selectOption({ label: "Private" });
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect(modal).toHaveCount(0);
  expect(await readCalendarObject(uid)).toContain("CLASS:PRIVATE");

  await page.reload();
  await chip.click();
  await expect(preview.getByText("Private", { exact: true })).toBeVisible();
});

test("the account's default duration applies to a new timed event", async ({ page }) => {
  await login(page);
  const before = await page.request.get("/settings");
  expect(before.ok()).toBe(true);
  const original = (await before.json()).Settings.calendar_event_duration ?? 60;
  try {
    await page.goto("/#/settings/caldav");
    const picker = page.getByLabel("Default event duration", { exact: true });
    const updated = page.waitForResponse(res => res.request().method() === "PUT" && new URL(res.url()).pathname === "/settings"
      && res.request().postDataJSON()?.calendar_event_duration === 45);
    await picker.selectOption("45");
    expect((await updated).ok()).toBe(true);
    await page.reload();
    await expect(picker).toHaveValue("45");

    const morning = await page.evaluate(() => new Date(2026, 5, 16, 8, 5).getTime());
    await page.clock.setFixedTime(morning);
    await page.goto("/#/calendar/day/2026-06-16");
    await page.getByRole("button", { name: "Add Event", exact: true }).click();
    const modal = page.locator("calendar-page calendar-event-editor");
    await expect(modal.getByLabel("Start Time", { exact: true })).toHaveValue(/^0?9:00(?:\s*AM)?$/i);
    await expect(modal.getByLabel("End Time", { exact: true })).toHaveValue(/^0?9:45(?:\s*AM)?$/i);
  } finally {
    const restored = await page.request.put("/settings", { headers: apiHeaders, data: { calendar_event_duration: original } });
    expect(restored.ok()).toBe(true);
  }
});

test("editing a display reminder preserves an absolute alarm", async ({ page }) => {
  const uid = `e2e-reminder-${run}`;
  const summary = `E2E Reminder ${run}`;
  await seedCalendarObject(uid, [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//alps//e2e//EN", "BEGIN:VEVENT",
    `UID:${uid}`, `SUMMARY:${summary}`, "DTSTAMP:20260101T000000Z",
    "DTSTART:20260616T090000Z", "DTEND:20260616T100000Z",
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", "DESCRIPTION:Bring notes", "END:VALARM",
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER;VALUE=DATE-TIME:20260616T073000Z", "DESCRIPTION:Check in", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n"));
  await login(page);
  await page.goto("/#/calendar/month/2026-06");

  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await chip.click();
  await page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true }).click();
  const modal = page.locator("calendar-page calendar-event-editor");
  const editor = modal.locator("calendar-reminder-editor");
  await expect(editor.getByText("Other reminders are kept on this event.")).toBeVisible();
  const row = editor.locator(".reminder-row").first();
  const amount = row.getByLabel("Amount", { exact: true });
  await expect(amount).toHaveValue("15");
  await amount.fill("5");
  await row.getByLabel("When", { exact: true }).selectOption("before-end");
  await editor.getByLabel("Add reminder", { exact: true }).selectOption("30-minute");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect(modal).toHaveCount(0);

  const stored = await readCalendarObject(uid);
  expect(stored).toContain("TRIGGER;RELATED=END:-PT5M");
  expect(stored).toContain("TRIGGER:-PT30M");
  expect(stored).toContain("TRIGGER;VALUE=DATE-TIME:20260616T073000Z");
});

test("the preferred event calendar survives reload and can be overridden", async ({ page }) => {
  const preferred = `E2E Preferred ${run}`;
  const title = `E2E Calendar Override ${run}`;
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  const defaultRow = calendarRow(page, "Calendar");
  await expect(defaultRow).toBeVisible({ timeout: 15_000 });
  await page.locator('calendar-page alps-icon-btn[title="Add Calendar"]').click();
  const prompt = page.locator("calendar-page ui-prompt");
  await prompt.locator("input").fill(preferred);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  const preferredRow = calendarRow(page, preferred);
  await expect(preferredRow).toBeVisible();
  const settingSaved = page.waitForResponse(res =>
    res.request().method() === "PUT" && new URL(res.url()).pathname === "/settings"
    && res.request().postDataJSON().default_event_calendar,
  );
  await fromMenu(preferredRow, "Set as default for new events");
  expect((await settingSaved).ok()).toBe(true);
  await page.reload();
  await expect(preferredRow.getByRole("img", { name: "Default for new events" })).toBeVisible();

  // A task made from a date starts in it too, and so does one made in Tasks.
  await page.locator("calendar-month-view").getByRole("button", { name: "Add event on Tuesday, June 16, 2026" }).press("Enter");
  await page.locator("calendar-page calendar-event-editor").getByRole("radio", { name: "Event", exact: true }).press("ArrowRight");
  const task = page.locator("calendar-page task-panel");
  await expect(task.locator("#task-list option:checked")).toHaveText(preferred);
  await task.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(task).toHaveCount(0);
  await page.goto("/#/tasks/all");
  await page.locator("tasks-page alps-create-button").click();
  await expect(page.locator("tasks-page task-panel #task-list option:checked")).toHaveText(preferred);
  await page.locator("tasks-page task-panel").getByRole("button", { name: "Cancel", exact: true }).click();
  await page.goto("/#/calendar/month/2026-06");
  await expect(preferredRow).toBeVisible();

  await page.locator("calendar-page alps-create-button").click();
  const modal = page.locator("calendar-page calendar-event-editor");
  const picker = modal.getByLabel("Calendar", { exact: true });
  await expect(picker.locator("option:checked")).toHaveText(preferred);
  await picker.selectOption({ label: "Calendar" });
  await modal.getByLabel("Summary", { exact: true }).fill(title);
  await modal.getByLabel("All Day").check();
  await modal.getByLabel("Start Date").fill("2026-06-16");
  await modal.getByLabel("End Date").fill("2026-06-16");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  const chip = page.locator("calendar-month-view .event-chip", { hasText: title });
  await expect(chip).toBeVisible();
  await expect(defaultRow.getByRole("checkbox")).toHaveCount(1);
  await withCalendarSettingsCleanup(page, defaultRow, async () => {
    await defaultRow.getByRole("checkbox").click();
    await expect(chip).toHaveCount(0);

    const settingCleared = page.waitForResponse(res =>
      res.request().method() === "PUT" && new URL(res.url()).pathname === "/settings"
      && res.request().postDataJSON().default_event_calendar === "",
    );
    await fromMenu(preferredRow, "Clear default for new events");
    expect((await settingCleared).ok()).toBe(true);
    await expect(preferredRow.getByRole("img", { name: "Default for new events" })).toHaveCount(0);
  });
});

for (const height of [700, 420]) {
  test(`a conflicting event edit keeps the draft and saves only the reviewed choices at ${height}px`, async ({ page }) => {
    await page.setViewportSize({ width: 1000, height });
    allowConsoleErrors(page, /^Failed to load resource: the server responded with a status of 412\b/);
    const uid = `e2e-calendar-conflict-${run}-${height}`;
    const summary = `E2E Conflict ${run}-${height}`;
    const draft = `${summary} from the editor`;
    await seedEvent({ uid, summary, dtstart: "20260616T090000Z", dtend: "20260616T100000Z" });
    await login(page);
    await page.goto("/#/calendar/month/2026-06");
    await page.locator("calendar-month-view .event-chip", { hasText: summary }).click();
    await page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true }).first().click();
    const modal = page.locator("calendar-page calendar-event-editor");
    await modal.getByLabel("Summary", { exact: true }).fill(draft);

    const original = await readCalendarObject(uid);
    expect(original).not.toBeNull();
    const changeRoom = async (room: string) => {
      await seedCalendarObject(uid, original!.replace("END:VEVENT", `LOCATION:${room}\r\nEND:VEVENT`));
    };
    await changeRoom("Room B");
    await modal.getByRole("button", { name: "Save", exact: true }).click();

    const review = modal.locator(".conflict-review");
    const save = modal.getByRole("button", { name: "Save selected changes" });
    const compare = async (room: string) => {
      const load = review.getByRole("button", { name: "Review latest version" });
      await expect(load).toBeInViewport();
      await expect(modal.locator("#event-summary")).toBeHidden();
      const conflictHeading = review.getByRole("heading", { name: "Event changed elsewhere" });
      await expect(conflictHeading).toBeFocused();
      await load.click();
      await expect(review.getByText(draft, { exact: true })).toBeVisible();
      await expect(review.getByText(room, { exact: true })).toBeVisible();
      await expect(conflictHeading).toBeFocused();
      await expect(save).toBeDisabled();
      await review.getByLabel("Summary", { exact: true }).selectOption({ label: "Use my draft" });
      await review.getByLabel("Location", { exact: true }).selectOption({ label: "Use latest" });
    };
    await compare("Room B");
    await changeRoom("Room C");
    await save.click();
    await compare("Room C");
    await save.click();
    await expect(modal).toHaveCount(0);
    const stored = await readCalendarObject(uid);
    expect(stored).toContain(`SUMMARY:${draft}`);
    expect(stored).toContain("LOCATION:Room C");
  });
}
