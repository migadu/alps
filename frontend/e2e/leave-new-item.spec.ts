import { expect, login, test } from "./fixtures";

for (const { tab, add, field } of [
  { tab: "Tasks", add: "Add Task", field: "task-panel #task-title input" },
  { tab: "Calendar", add: "Add Event", field: "calendar-event-editor #event-summary input" },
  { tab: "Contacts", add: "Add Contact", field: 'alps-contact-view input[placeholder="Name"]' },
]) {
  test(`${tab} closes a new form on leaving and asks before discarding changes`, async ({ page }) => {
    await login(page);
    const choose = (name: string) => page.getByRole("navigation", { name: "Apps" })
      .getByRole("link", { name, exact: true }).click();
    const create = page.getByRole("button", { name: add, exact: true });
    const input = page.locator(field);
    const question = page.locator("ui-confirm.discard");

    await choose(tab);
    await create.click();
    await expect(input).toBeVisible();
    await choose("Messages");
    await expect(page.locator("mailbox-page")).toBeVisible();
    await choose(tab);
    await expect(create).toBeVisible();
    await expect(input).toHaveCount(0);

    await create.click();
    await input.fill("Keep this text");
    const address = page.url();
    await choose("Messages");
    await question.getByRole("button", { name: "Keep editing" }).click();
    await expect(page).toHaveURL(address);
    await expect(input).toHaveValue("Keep this text");

    const other = tab === "Calendar" ? "Tasks" : "Calendar";
    await choose(other);
    await question.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(page.getByRole("link", { name: other, exact: true })).toHaveAttribute("aria-current", "page");
    await choose(tab);
    await expect(create).toBeVisible();
    await expect(input).toHaveCount(0);
  });
}

test("leaving Calendar by a link asks about a new task created from a date", async ({ page }) => {
  await login(page);
  await page.goto("/#/calendar/month/2026-09");
  await page.locator("calendar-month-view")
    .getByRole("button", { name: "Add event on Wednesday, September 16, 2026" }).press("Enter");
  await page.locator("calendar-event-editor").getByRole("radio", { name: "Task", exact: true }).click();
  const field = page.locator("task-panel #task-title input");
  await field.fill("Calendar task");
  const from = page.url();
  await page.goto("/#/tasks/all");
  const question = page.locator("ui-confirm.discard");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(from);
  await expect(field).toHaveValue("Calendar task");
  await page.goto("/#/tasks/all");
  await question.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.locator("tasks-page")).toBeVisible();
  await page.goBack();
  await expect(page.locator("calendar-month-view")).toBeVisible();
  await expect(field).toHaveCount(0);
});

test("keeping a new contact on Back preserves the destination for the next Back", async ({ page }) => {
  await login(page);
  const inbox = page.url();
  await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Contacts" }).click();
  await page.getByRole("button", { name: "Add Contact", exact: true }).click();
  const field = page.locator('alps-contact-view input[placeholder="Name"]');
  await field.fill("New contact");
  const from = page.url();
  await page.goBack();
  const question = page.locator("ui-confirm.discard");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(from);
  await expect(field).toHaveValue("New contact");
  await page.goBack();
  await question.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page).toHaveURL(inbox);
  await expect(page.locator("mailbox-page")).toBeVisible();
});
