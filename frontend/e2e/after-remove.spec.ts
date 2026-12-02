// What the reader shows once the message it shows is deleted.
//
// It goes on to the row below, as Settings > Reading > After Deleting or Moving
// has it by default, and the list's focused row goes with it, so the next key
// carries on from there. The unit tests cover the setting's other choices.

import type { Page } from "@playwright/test";
import { deliver, expect, login, test, toast } from "./fixtures";

function rows(page: Page) {
  return page.locator("alps-message-list .message-item");
}

/** A row in the message list, never the copy of the subject the reader shows. */
function row(page: Page, subject: string) {
  return rows(page).filter({ hasText: subject });
}

function readerSubject(page: Page, subject: string) {
  return page.locator("alps-message-reader .reader-subject").getByText(subject);
}

test("deleting the open message opens the one below it, and the list's cursor follows", async ({ page }) => {
  const stamp = Date.now();
  // Delivered oldest first, so listed newest first in this order reversed.
  for (const subject of [`After remove C ${stamp}`, `After remove B ${stamp}`, `After remove A ${stamp}`]) {
    await deliver({ subject, body: subject });
  }
  await login(page);

  const open = `After remove B ${stamp}`;
  await row(page, open).locator(".message-subject").first().click();
  await expect(readerSubject(page, open)).toBeVisible();

  // The row under the open one, as the list shows it: the account holds other
  // tests' mail, and messages delivered within the same second may list in
  // either order.
  const listed = (await rows(page).locator(".message-subject").allTextContents()).map((s) => s.trim());
  const at = listed.findIndex((s) => s.includes(open));
  expect(at).toBeGreaterThanOrEqual(0);
  const below = listed[at + 1];
  expect(below, "a row below the open one").toBeTruthy();

  await page.locator('alps-message-reader alps-icon-btn[title="Delete"]').click();
  await expect(toast(page, "Message moved to Trash")).toBeVisible();
  await expect(row(page, open)).toHaveCount(0);

  await expect(readerSubject(page, below)).toBeVisible();
  await expect(page).toHaveURL(/[?&]uid=/);
  await expect(row(page, below)).toHaveClass(/\bactive\b/);
  await expect(row(page, below)).toHaveClass(/\bfocused\b/);
});
