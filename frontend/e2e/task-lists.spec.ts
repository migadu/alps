import type { Locator, Page } from "@playwright/test";
import { expect, login, resetDav, test } from "./fixtures";

const run = Date.now();

test.afterEach(async () => {
  await resetDav();
});

function listButton(page: Page, name: string): Locator {
  return page.locator("tasks-page .calendar-lists").getByRole("button", { name, exact: true });
}

async function openListMenu(page: Page, name: string): Promise<Locator> {
  const row = page.locator("tasks-page .task-list-row", { has: page.getByRole("button", { name, exact: true }) });
  await row.getByRole("button", { name: "More options", exact: true }).click();
  return row;
}

test("a task list is renamed and deleted from Tasks", async ({ page }) => {
  const name = `E2E Errands ${run}`;
  const renamed = `E2E Groceries ${run}`;
  const taskTitle = `E2E Buy milk ${run}`;
  await login(page);
  await page.goto("/#/tasks/all");
  await expect(listButton(page, "Calendar")).toBeVisible({ timeout: 15_000 });
  const prompt = page.locator("tasks-page ui-prompt");

  await page.getByRole("button", { name: "New List", exact: true }).click();
  await prompt.getByRole("textbox", { name: "List Name" }).fill(name);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await listButton(page, name).click();
  await expect(page).toHaveURL(/#\/tasks\/all\?list=/);

  await page.locator("tasks-page alps-create-button").click();
  const taskEditor = page.locator("tasks-page task-panel");
  await taskEditor.locator("alps-input.title-input input").fill(taskTitle);
  await taskEditor.getByRole("button", { name: "Save", exact: true }).click();
  const taskRow = page.locator("tasks-page tasks-list .row", { hasText: taskTitle });
  await expect(taskRow).toBeVisible();

  await (await openListMenu(page, name)).getByRole("button", { name: "Rename", exact: true }).click();
  const nameField = prompt.getByRole("textbox", { name: "List Name" });
  await expect(nameField).toHaveValue(name);
  await nameField.fill(renamed);
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  await expect(listButton(page, renamed)).toHaveAttribute("aria-current", "true");

  await page.reload();
  await expect(listButton(page, renamed)).toHaveAttribute("aria-current", "true", { timeout: 15_000 });
  await (await openListMenu(page, renamed)).getByRole("button", { name: "Delete", exact: true }).click();
  const confirm = page.locator("tasks-page ui-confirm");
  await expect(confirm).toContainText(renamed);
  await expect(confirm).not.toContainText("calendar events");
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(listButton(page, renamed)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/tasks\/all$/);
  await expect(taskRow).toHaveCount(0);

  const defaultList = await openListMenu(page, "Calendar");
  await expect(defaultList.getByRole("button", { name: "Rename", exact: true })).toBeVisible();
  await expect(defaultList.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
});

test("deleting a list that also holds events warns before it removes the collection", async ({ page }) => {
  const name = `E2E Mixed ${run}`;
  await login(page);
  const status = await page.evaluate(async (name) => {
    const response = await fetch("/calendar/calendars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, components: ["VEVENT", "VTODO"] }),
    });
    return response.status;
  }, name);
  expect(status).toBe(200);

  await page.goto("/#/tasks/all");
  await expect(listButton(page, name)).toBeVisible({ timeout: 15_000 });
  await (await openListMenu(page, name)).getByRole("button", { name: "Delete", exact: true }).click();
  const confirm = page.locator("tasks-page ui-confirm");
  await expect(confirm).toContainText("calendar events");
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(listButton(page, name)).toBeVisible();
});
