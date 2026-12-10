import { expect, login, resetDav, seedCalendarObject, seedEvent, test, USER } from "./fixtures";

test.afterEach(async () => {
  await resetDav();
});

test("Calendar and Tasks still open read-only items without offering writes", async ({ page }) => {
  const run = Date.now();
  const meeting = `E2E Shared meeting ${run}`;
  const task = `E2E Shared task ${run}`;
  await seedEvent({
    uid: `e2e-shared-event-${run}`, summary: meeting, dtstart: "20990616T090000Z", dtend: "20990616T100000Z",
    organizer: "grace@example.test", attendees: [USER.address],
  });
  const taskUID = `e2e-shared-task-${run}`;
  await seedCalendarObject(taskUID, [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//alps//e2e//EN", "BEGIN:VTODO", `UID:${taskUID}`,
    "DTSTAMP:20260101T000000Z", "DUE;VALUE=DATE:20990616", `SUMMARY:${task}`,
    "DESCRIPTION:View the task details", "END:VTODO", "END:VCALENDAR", "",
  ].join("\r\n"));

  // The Go harness covers how these flags are read from CalDAV. Here the
  // browser receives the flags on actual listings from the test stack.
  await page.route(/\/calendar\/(calendars|events|tasks)(\?|$)/, async route => {
    const response = await route.fetch();
    const listing = await response.json();
    for (const key of ["calendars", "events", "tasks"]) {
      for (const item of listing[key] ?? []) item.readOnly = true;
    }
    await route.fulfill({ response, json: listing });
  });
  await login(page);
  await page.goto("/#/calendar/month/2099-06");

  const calendar = page.locator("calendar-page");
  const row = calendar.locator(".calendar-item").filter({ hasText: "Calendar" });
  await expect(row.getByRole("checkbox")).toBeChecked({ timeout: 15_000 });
  await expect(row.getByRole("img", { name: "Read-only" })).toBeVisible();
  await row.hover();
  await row.getByRole("button", { name: "More options" }).click();
  await expect(row.getByRole("button", { name: "Include in free/busy" })).toHaveCount(0);
  await expect(row.locator("button.dropdown-item")).toHaveText(["Export calendar", "Calendar storage"]);
  await page.keyboard.press("Escape");
  await expect(calendar.getByRole("button", { name: "Add Event", exact: true })).toBeDisabled();
  await expect(calendar.getByRole("button", { name: /^Add event (?:on|at) /i })).toHaveCount(0);
  const month = calendar.locator("calendar-month-view");
  // An event's chip opens it beside the calendar, with nothing to change.
  await month.locator(".event-chip", { hasText: meeting }).click();
  const eventPanel = calendar.getByRole("region", { name: meeting });
  await expect(eventPanel.locator(".title")).toHaveText(meeting);
  await expect(eventPanel.getByText("Read-only", { exact: true })).toBeVisible();
  await expect(eventPanel.locator(".edit-btn, .delete-btn, .move-btn, .answers")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(eventPanel).toHaveCount(0);
  // A task's chip opens the task beside the calendar, to be read only.
  await month.locator(".event-chip", { hasText: task }).click();
  const taskPanel = calendar.getByRole("region", { name: task });
  await expect(taskPanel.locator("task-details h2")).toHaveText(task);
  await expect(taskPanel.getByRole("checkbox", { name: "Mark as done" })).toBeDisabled();
  await expect(taskPanel.locator(".edit-btn, .delete-btn")).toHaveCount(0);
  await taskPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(taskPanel).toHaveCount(0);

  for (const view of ["day", "week"]) {
    await page.goto(`/#/calendar/${view}/2099-06-16`);
    await expect(calendar.locator(`calendar-${view}-view`)).toBeVisible();
    await expect(calendar.locator(".calendar-item").filter({ hasText: "Calendar" })
      .getByRole("img", { name: "Read-only" })).toBeVisible();
    await expect(calendar.getByRole("button", { name: /^Add event (?:on|at) /i })).toHaveCount(0);
  }

  await page.goto("/#/tasks/all");
  const tasks = page.locator("tasks-page");
  const taskRow = tasks.locator("tasks-list .row").filter({ hasText: task });
  await expect(taskRow.getByRole("checkbox")).toBeDisabled({ timeout: 15_000 });
  await expect(tasks.getByRole("button", { name: "Add Task" })).toBeDisabled();
  await taskRow.locator(".title").click();
  const panel = tasks.getByRole("region", { name: task });
  await expect(panel.locator("task-details h2")).toHaveText(task);
  await expect(panel.locator("task-details .notes")).toHaveText("View the task details");
  await expect(panel.locator("task-details .read-only")).toHaveText("Read-only");
  await expect(panel.locator(".edit-btn, .delete-btn, alps-input, textarea")).toHaveCount(0);
  await expect(tasks.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await expect(tasks.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
});
