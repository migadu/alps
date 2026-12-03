// What the reader shows once the message it shows is deleted.
//
// It goes on to the row below, as Settings > Reading > After Deleting or Moving
// has it by default, and the list's focused row goes with it, and the focus
// with it, so the next key carries on from there. The unit tests cover the
// setting's other choices.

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

test("deleting the open message opens the one below it, and the list's cursor and the keys follow", async ({ page }) => {
  const stamp = Date.now();
  // Distinct dates keep B above C and D even on a fresh account.
  for (const [index, letter] of ["D", "C", "B", "A"].entries()) {
    const subject = `After remove ${letter} ${stamp}`;
    const date = new Date(stamp - (3 - index) * 1000).toUTCString();
    await deliver({ subject, body: subject, date });
  }
  await login(page);

  const open = `After remove B ${stamp}`;
  await row(page, open).locator(".message-subject").first().click();
  await expect(readerSubject(page, open)).toBeVisible();

  // The account can hold other tests' mail. Use the row the user sees below B.
  const listed = (await rows(page).locator(".message-subject").allTextContents()).map((s) => s.trim());
  const at = listed.findIndex((s) => s.includes(open));
  expect(at).toBeGreaterThanOrEqual(0);
  const below = listed[at + 1];
  const further = listed[at + 2];
  expect(below, "a row below the open one").toBeTruthy();
  expect(further, "a second row below the open one").toBeTruthy();

  await page.locator('alps-message-reader alps-icon-btn[title="Delete"]').click();
  await expect(toast(page, "Message moved to Trash")).toBeVisible();
  await expect(row(page, open)).toHaveCount(0);

  await expect(readerSubject(page, below)).toBeVisible();
  await expect(page).toHaveURL(/[?&]uid=/);
  await expect(row(page, below)).toHaveClass(/\bactive\b/);
  await expect(row(page, below)).toHaveClass(/\bfocused\b/);

  // The focus left the reader's Delete button for the list: the arrow moves
  // the list's cursor on, where it did nothing before.
  await page.keyboard.press("ArrowDown");
  await expect(row(page, further)).toHaveClass(/\bfocused\b/);
  await expect(readerSubject(page, below)).toBeVisible();
});

test("a move finishing while a new filter loads leaves the reader closed", async ({ page }) => {
  const stamp = Date.now();
  const open = `Move before filtering ${stamp}`;
  const next = `Move before filtering neighbor ${stamp}`;
  await deliver({ subject: next, date: new Date(stamp - 1000).toUTCString() });
  await deliver({ subject: open, date: new Date(stamp).toUTCString() });
  await login(page);

  await expect(row(page, next)).toBeVisible();
  await row(page, open).locator(".message-subject").click();
  await expect(readerSubject(page, open)).toBeVisible();

  const moveRequest = (url: URL) => url.pathname === "/mailboxes/INBOX/messages/move";
  const starredListing = (url: URL) =>
    url.pathname === "/mailboxes/INBOX" && url.searchParams.get("query") === "is:starred";
  let finishMove!: () => void;
  let finishListing!: () => void;
  const moving = new Promise<void>(resolve => { finishMove = resolve; });
  const listing = new Promise<void>(resolve => { finishListing = resolve; });
  await page.route(moveRequest, async route => {
    await moving;
    await route.continue();
  });
  await page.route(starredListing, async route => {
    await listing;
    await route.continue();
  });

  try {
    const moveStarted = page.waitForRequest(request => moveRequest(new URL(request.url())));
    await page.locator('alps-message-reader alps-icon-btn[title="Delete"]').click();
    await moveStarted;

    // The filter clears the UID in the address while the old listing loads.
    const filterStarted = page.waitForRequest(request => starredListing(new URL(request.url())));
    await page.locator("alps-message-list").getByRole("button", { name: "Filter by starred", exact: true }).click();
    await filterStarted;

    const filteredRoute = /#\/mailbox\/INBOX\?q=is%3Astarred$/;
    await expect(page).toHaveURL(filteredRoute);
    finishMove();
    await expect(toast(page, "Message moved to Trash")).toBeVisible();
    await expect(page).toHaveURL(filteredRoute);
  } finally {
    finishMove();
    finishListing();
  }

  await expect(row(page, next)).toHaveCount(0);
  await expect(readerSubject(page, next)).toHaveCount(0);
});
