import { expect, login, readCalendarObject, resetDav, seedCalendarObject, test } from "./fixtures";

test.afterEach(async () => {
  await resetDav();
});

test("a task reminder follows the due date and survives a reload", async ({ page }) => {
  const summary = `E2E Task Reminder ${Date.now()}`;
  await login(page);
  await page.goto("/#/tasks/all");
  // Add Task stays disabled until the task lists have loaded, and a click
  // before then opens nothing. The click on its host element does not wait
  // for that, so the button inside is waited for.
  const addTask = page.locator("tasks-page").getByRole("button", { name: "Add Task", exact: true });
  await expect(addTask).toBeEnabled();
  await addTask.click();

  const modal = page.locator("tasks-page task-modal");
  const editor = modal.locator("calendar-reminder-editor");
  const add = editor.getByLabel("Add reminder", { exact: true });
  const save = modal.getByRole("button", { name: "Save", exact: true });
  await modal.locator("#task-title input").fill(summary);
  await expect(add).toBeDisabled();
  await modal.locator("#task-due input").fill("2027-09-16");
  await expect(add).toBeEnabled();
  await add.selectOption("15-minute");
  const created = page.waitForResponse(res => res.request().method() === "POST" && new URL(res.url()).pathname === "/calendar/tasks");
  await save.click();
  const response = await created;
  expect(response.ok()).toBe(true);
  const { uid } = await response.json();
  const stored = await readCalendarObject(uid);
  expect(stored).toContain("TRIGGER;RELATED=END:-PT15M");

  // Another client added an absolute alarm before this editor reopened.
  const absolute = "TRIGGER;VALUE=DATE-TIME:20270916T073000Z";
  const alarm = ["BEGIN:VALARM", "ACTION:DISPLAY", absolute, "DESCRIPTION:Check in", "END:VALARM", ""].join("\r\n");
  await seedCalendarObject(uid, stored!.replace("END:VTODO", `${alarm}END:VTODO`));

  const task = page.locator("tasks-list").getByText(summary, { exact: true });
  await page.reload();
  await task.click();
  const amount = editor.getByLabel("Amount", { exact: true });
  await expect(amount).toHaveValue("15");
  await expect(editor.getByText("Other reminders are kept on this task.")).toBeVisible();
  await amount.fill("20");
  await editor.getByLabel("When", { exact: true }).selectOption("after-end");
  await save.click();
  await expect(modal.locator("dialog")).toHaveCount(0);

  const edited = await readCalendarObject(uid);
  expect(edited).toContain("TRIGGER;RELATED=END:PT20M");
  expect(edited).toContain(absolute);

  await page.reload();
  await task.click();
  await expect(amount).toHaveValue("20");
  await expect(editor.getByLabel("When", { exact: true })).toHaveValue("after-end");
});
