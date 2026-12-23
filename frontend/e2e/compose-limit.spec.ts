// A fourth message window.
//
// Three windows fit on a wide screen, and a click that would open one more did
// nothing: the sidebar's Compose was dimmed without a reason, and Reply, a
// contact's address and the `c` key did not even show that much. Now the
// window used last comes forward and a toast says why. What only a browser
// shows is where the next keystroke goes, so that is what these tests type.

import type { Page } from "@playwright/test";
import { deliver, expect, login, test, toast } from "./fixtures";

const windowsOf = (page: Page) => page.locator("alps-floating-composer");
const composeButton = (page: Page) =>
  page.locator("alps-folder-list alps-create-button").getByRole("button", { name: "Compose" });
const limitToast = (page: Page) => toast(page, "You can have three messages open at once");

/** Whether the next keystroke goes into a message window. */
const typesIntoWindow = (page: Page) =>
  page.evaluate(() => {
    for (let active = document.activeElement; active; active = active.shadowRoot?.activeElement ?? null) {
      if (active.localName === "alps-floating-composer") return true;
    }
    return false;
  });

/** Opens three windows, and minimizes the last one. */
async function threeOpen(page: Page) {
  const windows = windowsOf(page);
  for (let open = 1; open <= 3; open++) {
    await composeButton(page).click();
    await expect(windows).toHaveCount(open);
    await expect(windows.nth(open - 1).locator(".ProseMirror")).toBeFocused();
  }
  const last = windows.nth(2);
  await last.locator(".minimize-btn").click();
  await expect(last).toHaveAttribute("minimized");
  return { windows, last };
}

test("Compose goes to the window used last once three are open", async ({ page }) => {
  await login(page);
  const { windows, last } = await threeOpen(page);

  await expect(composeButton(page)).toBeEnabled();
  await composeButton(page).click();

  await expect(limitToast(page)).toBeVisible();
  await expect(windows).toHaveCount(3);
  await expect(last).not.toHaveAttribute("minimized");
  await expect(last.locator(".ProseMirror")).toBeFocused();
  expect(await typesIntoWindow(page)).toBe(true);
  await page.keyboard.type("Typed after Compose");
  await expect(last.locator(".ProseMirror")).toContainText("Typed after Compose");

  await last.locator(".send-actions").getByRole("button", { name: "Discard", exact: true }).click();
  await last.locator("ui-confirm").getByRole("button", { name: "Discard", exact: true }).click();
  await expect(windows).toHaveCount(2);

  // A place is free again.
  await composeButton(page).click();
  await expect(windows).toHaveCount(3);
});

test("Reply says why it cannot open, and types into no other message", async ({ page }) => {
  const subject = `A fourth window ${Date.now()}`;
  await deliver({ subject, body: "Will you answer?" });
  await login(page);
  await page.locator("alps-message-list").getByText(subject).first().click();
  const reader = page.locator("alps-message-reader");
  await expect(reader.getByText("Will you answer?")).toBeVisible();
  const { windows, last } = await threeOpen(page);

  // The key works from the page, not from a window: the caret leaves it first,
  // as it does on a click in the reader.
  await page.evaluate(() => {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    (active as HTMLElement | null)?.blur();
  });
  expect(await typesIntoWindow(page)).toBe(false);
  await page.keyboard.press("r");

  await expect(limitToast(page)).toBeVisible();
  await expect(windows).toHaveCount(3);
  await expect(last).not.toHaveAttribute("minimized");
  expect(await typesIntoWindow(page)).toBe(false);
});
