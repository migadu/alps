// Acting on several messages when the list fills the view.
//
// The bulk actions are the reading pane's toolbar. With no reading pane beside
// the list they are in the toolbar above it, in place of the list's own tools,
// for as long as rows are checked.

import type { Locator, Page } from "@playwright/test";
import { deliver, expect, login, tabTo, test, toast } from "./fixtures";

const list = (page: Page) => page.locator("alps-message-list");
const toolbar = (page: Page) => list(page).locator(".list-header");
/** The bulk actions are the page's, shown in the list's toolbar. */
const actions = (page: Page) => list(page).locator('[slot="bulk-actions"]');

function row(page: Page, subject: string) {
  return list(page).locator(".message-item").filter({ hasText: subject });
}

async function check(page: Page, ...subjects: string[]) {
  for (const subject of subjects) await row(page, subject).locator("input.message-checkbox").check();
}

/** Preferences for this browser, without changing the shared account. */
async function preferences(page: Page, ui: Record<string, unknown>, language = "en") {
  await page.route("**/settings", async route => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const data = await response.json();
    const settings = data.Settings ?? {};
    await route.fulfill({ response, json: { ...data, Settings: { ...settings, language, ui: { ...settings.ui, ...ui } } } });
  });
}

async function inbox(page: Page, label: string, count = 3): Promise<string[]> {
  const stamp = Date.now();
  const subjects = Array.from({ length: count }, (_, i) => `${label} ${"ABCDE"[i]} ${stamp}`);
  for (const [i, subject] of subjects.entries()) {
    await deliver({ subject, body: subject, date: new Date(stamp - i * 1000).toUTCString() });
  }
  await login(page);
  for (const subject of subjects) await expect(row(page, subject)).toBeVisible();
  return subjects;
}

const moveRequest = (url: string) => new URL(url).pathname === "/mailboxes/INBOX/messages/move";

/** Every control of the toolbar, with its box, as the user sees them. */
async function boxes(controls: Locator) {
  const all = [];
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    if (box) all.push({ name: await control.getAttribute("title"), ...box });
  }
  return all;
}

test("checked rows are archived from the toolbar above a full-width list", async ({ page }) => {
  await preferences(page, { layoutMode: "full" });
  const [a, b, c] = await inbox(page, "Full width archive");
  await expect(page.locator("alps-message-reader")).toBeHidden();
  await expect(actions(page)).toHaveCount(0);
  const sort = toolbar(page).locator('alps-icon-btn[icon="sortDescending"], alps-icon-btn[icon="sortAscending"]');
  await expect(sort).toBeVisible();

  await check(page, a!, c!);
  await expect(actions(page)).toContainText("2 messages selected");
  await expect(sort).toBeHidden();

  const moved = page.waitForRequest(request => moveRequest(request.url()));
  await actions(page).getByRole("button", { name: "Archive", exact: true }).click();
  expect((await moved).postDataJSON().uids).toHaveLength(2);

  await expect(toast(page, "2 messages moved to Archive")).toBeVisible();
  await expect(row(page, a!)).toHaveCount(0);
  await expect(row(page, c!)).toHaveCount(0);
  await expect(row(page, b!)).toBeVisible();
  await expect(actions(page)).toHaveCount(0);
  await expect(sort).toBeVisible();
  await expect(list(page).locator(".list-content")).toBeFocused();
});

test("a flag leaves the rows checked, and clearing them puts the list's tools back", async ({ page }) => {
  await preferences(page, { layoutMode: "full" });
  const [a, b] = await inbox(page, "Full width flags", 2);
  await check(page, a!, b!);

  await actions(page).getByRole("button", { name: "Star", exact: true }).click();
  await expect(row(page, a!)).toHaveClass(/starred/);
  await expect(row(page, b!)).toHaveClass(/starred/);
  await expect(actions(page)).toContainText("2 messages selected");

  await actions(page).getByRole("button", { name: "Tags", exact: true }).click();
  const important = actions(page).locator(".tags-popup .dropdown-item").first();
  await expect(important).toBeVisible();
  await important.click();
  await expect(important).toBeHidden();
  await expect(row(page, a!).locator("alps-tag")).toHaveCount(1);
  await expect(row(page, b!).locator("alps-tag")).toHaveCount(1);

  for (const subject of [a!, b!]) await row(page, subject).locator("input.message-checkbox").uncheck();
  await expect(actions(page)).toHaveCount(0);
  await expect(toolbar(page).locator('alps-icon-btn[icon="arrowsClockwise"]')).toBeVisible();
});

test("the actions are reached from the keyboard, from the box that selects all", async ({ page }) => {
  await preferences(page, { layoutMode: "full" });
  const [a, b] = await inbox(page, "Full width keyboard", 2);
  const all = list(page).locator("input.select-all-checkbox");

  // The box that was pressed keeps focus while the toolbar changes beside it.
  await all.focus();
  await page.keyboard.press("Space");
  await expect(actions(page)).toBeVisible();
  await expect(all).toBeFocused();
  await page.keyboard.press("Space");
  await expect(actions(page)).toHaveCount(0);
  await expect(all).toBeFocused();

  await check(page, a!, b!);
  await all.focus();
  await tabTo(page, actions(page).getByRole("button", { name: "Delete", exact: true }), "Delete", 4);
  await page.keyboard.press("Enter");
  await expect(toast(page, "2 messages moved to Trash")).toBeVisible();
  await expect(row(page, a!)).toHaveCount(0);
  await expect(list(page).locator(".list-content")).toBeFocused();
});

for (const { language, dir } of [{ language: "en", dir: "ltr" }, { language: "de", dir: "ltr" }, { language: "ar", dir: "rtl" }]) {
  test(`every action fits beside the pages in a narrow window (${language})`, async ({ page }) => {
    await page.setViewportSize({ width: 780, height: 700 });
    await preferences(page, { layoutMode: "full" }, language);
    const [a, b] = await inbox(page, "Full width narrow", 2);
    await expect(page.locator("html")).toHaveAttribute("dir", dir);
    await check(page, a!, b!);
    await expect(actions(page)).toBeVisible();

    // The default sidebar, then one dragged wider, with a range as long as a
    // large folder's.
    for (const sidebarWidth of [250, 350]) {
      await page.evaluate(width => {
        const shell = document.querySelector("app-root")!.shadowRoot!;
        Object.assign(shell.querySelector("mailbox-page")!, { sidebarWidth: width, totalMessages: 123456 });
      }, sidebarWidth);
      await expect.poll(async () => Math.round((await toolbar(page).boundingBox())!.width)).toBe(780 - sidebarWidth);

      const bar = (await toolbar(page).boundingBox())!;
      const buttons = await boxes(toolbar(page).locator("alps-pagination alps-icon-btn").or(actions(page).locator("alps-icon-btn")));
      expect(buttons).toHaveLength(9);
      // In reading order, whichever way that runs, and none over another.
      const placed = buttons
        .map(box => ({ name: box.name, start: dir === "rtl" ? bar.x + bar.width - box.x - box.width : box.x - bar.x, width: box.width }));
      let end = 0;
      for (const { name, start, width } of placed) {
        expect(start, `${name} after the one before it`).toBeGreaterThanOrEqual(end);
        end = start + width;
      }
      expect(end, "the last of them inside the toolbar").toBeLessThanOrEqual(bar.width);
    }
  });
}

test("a phone keeps its own bar below the list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await preferences(page, { layoutMode: "full" });
  const [a, b] = await inbox(page, "Full width phone", 2);
  await check(page, a!, b!);
  await expect(actions(page)).toHaveCount(0);
  await expect(list(page).locator('[slot="mobile-bulk-actions"]')).toBeVisible();
});

test("beside a reading pane the list keeps its tools and the pane has the actions", async ({ page }) => {
  await preferences(page, { layoutMode: "vertical" });
  const [a, b] = await inbox(page, "Split bulk", 2);
  await check(page, a!, b!);
  await expect(actions(page)).toHaveCount(0);
  await expect(toolbar(page).locator('alps-icon-btn[icon="arrowsClockwise"]')).toBeVisible();
  await expect(page.locator("alps-message-reader").getByRole("button", { name: "Archive", exact: true })).toBeVisible();
});
