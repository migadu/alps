// What the reader shows once the message it shows is deleted.
//
// It goes on to the row below by default, with the gesture: the row leaves and
// the next message opens before the server has answered, and both come back if
// it refuses. Focus follows to the list when it is visible, or stays with the
// visible reader when it fills the view. Focus the user moves before the write
// finishes stays where they put it.

import type { Page } from "@playwright/test";
import { allowConsoleErrors, deliver, expect, login, test, toast } from "./fixtures";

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

const moveRequest = (url: URL) => url.pathname === "/mailboxes/INBOX/messages/move";

function deleteButton(page: Page) {
  return page.locator('alps-message-reader alps-icon-btn[title="Delete"]');
}

/** Set preferences for this browser without changing the shared account. */
async function readingSettings(page: Page, layoutMode: "vertical" | "full", afterRemove: "next" | "list") {
  await page.route("**/settings", async route => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const data = await response.json();
    const settings = data.Settings ?? {};
    await route.fulfill({ response, json: {
      ...data,
      Settings: { ...settings, after_remove: afterRemove, ui: { ...settings.ui, layoutMode } },
    } });
  });
}

async function openWithNeighbor(page: Page, label: string) {
  const stamp = Date.now();
  const open = `${label} ${stamp}`;
  await deliver({ subject: `${label} neighbor ${stamp}`, date: new Date(stamp - 1000).toUTCString() });
  await deliver({ subject: open, date: new Date(stamp).toUTCString() });
  await login(page);

  const subject = row(page, open).locator(".message-subject");
  await expect(subject).toBeVisible();
  const listed = (await rows(page).locator(".message-subject").allTextContents()).map(text => text.trim());
  const at = listed.indexOf(open);
  expect(at).toBeGreaterThanOrEqual(0);
  const below = listed[at + 1];
  expect(below, "a row below the open one").toBeTruthy();
  await subject.click();
  await expect(readerSubject(page, open)).toBeVisible();
  return { open, below };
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

  await deleteButton(page).click();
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

  // Clicking the subject in a split reader leaves the arrows with the list.
  await readerSubject(page, below).click();
  await page.keyboard.press("ArrowUp");
  await expect(row(page, below)).toHaveClass(/\bfocused\b/);
});

for (const mobile of [false, true]) {
  test(`Space leaves the next message alone after deletion in the ${mobile ? "mobile" : "full-width"} reader`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await readingSettings(page, mobile ? "vertical" : "full", "next");
    const { below } = await openWithNeighbor(page, mobile ? "Delete in mobile reader" : "Delete in full-width reader");
    const list = page.locator("alps-message-list .list-content");
    const reader = page.locator("alps-message-reader");
    await expect(list).toBeHidden();

    await deleteButton(page).click();
    await expect(readerSubject(page, below)).toBeVisible();
    await expect(reader).toBeFocused();
    await expect(deleteButton(page).locator("button")).not.toBeFocused();
    await expect(list).toBeHidden();

    await page.keyboard.press("Space");
    await expect(readerSubject(page, below)).toBeVisible();
    await reader.getByRole("button", { name: "Back", exact: true }).click();
    await expect(row(page, below)).toBeVisible();
  });
}

test("moving a message with the keyboard hands focus to the full-width reader", async ({ page }) => {
  await readingSettings(page, "full", "next");
  const { below } = await openWithNeighbor(page, "Move in full-width reader");
  const reader = page.locator("alps-message-reader");
  const picker = reader.locator("alps-folder-selector-popup:visible");
  const trigger = picker.getByRole("button", { name: "Copy/Move to...", exact: true });
  const archive = picker.getByRole("button", { name: "Archive", exact: true });

  await trigger.press("Enter");
  await expect(archive).toBeVisible();
  await archive.press("Enter");

  await expect(readerSubject(page, below)).toBeVisible();
  await expect(reader).toBeFocused();
  await expect(trigger).not.toBeFocused();
});

test("closing the full-width reader after deletion focuses the list once it is visible", async ({ page }) => {
  await readingSettings(page, "full", "list");
  const { open, below } = await openWithNeighbor(page, "Close full-width reader after delete");
  const list = page.locator("alps-message-list .list-content");
  await expect(list).toBeHidden();

  await deleteButton(page).click();
  await expect(page).toHaveURL(/#\/mailbox\/INBOX$/);
  await expect(row(page, open)).toHaveCount(0);
  await expect(row(page, below)).toBeVisible();
  await expect(list).toBeFocused();
});

test("deleting the open message keeps focus on the list's Select all control if the user moved there", async ({ page }) => {
  await readingSettings(page, "vertical", "next");
  const { below } = await openWithNeighbor(page, "Delete while focus moves to the list");
  const selectAll = page.locator("alps-message-list input.select-all-checkbox");
  let finishMove!: () => void;
  const moving = new Promise<void>(resolve => { finishMove = resolve; });
  await page.route(moveRequest, async route => {
    await moving;
    await route.continue();
  });

  try {
    const moveStarted = page.waitForRequest(request => moveRequest(new URL(request.url())));
    await deleteButton(page).click();
    await moveStarted;

    await selectAll.focus();
    await expect(selectAll).toBeFocused();
    finishMove();

    await expect(readerSubject(page, below)).toBeVisible();
    await expect(selectAll).toBeFocused();
  } finally {
    finishMove();
  }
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
    await deleteButton(page).click();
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

test("the open message leaves the list, and the next one opens, before the server answers", async ({ page }) => {
  const { open, below } = await openWithNeighbor(page, "Delete before the answer");
  let finishMove!: () => void;
  const moving = new Promise<void>(resolve => { finishMove = resolve; });
  await page.route(moveRequest, async route => {
    await moving;
    await route.continue();
  });

  try {
    const moveStarted = page.waitForRequest(request => moveRequest(new URL(request.url())));
    await deleteButton(page).click();
    await moveStarted;

    // The move is still held here.
    await expect(row(page, open)).toHaveCount(0);
    await expect(readerSubject(page, below)).toBeVisible();
    await expect(toast(page, "Message moved to Trash")).toHaveCount(0);
    finishMove();
    await expect(toast(page, "Message moved to Trash")).toBeVisible();
    await expect(readerSubject(page, below)).toBeVisible();
    await expect(row(page, open)).toHaveCount(0);
  } finally {
    finishMove();
  }
});

test("a refused delete puts the row back and opens the message again", async ({ page }) => {
  const { open, below } = await openWithNeighbor(page, "Delete refused");
  let refuse!: () => void;
  const refusing = new Promise<void>(resolve => { refuse = resolve; });
  await page.route(moveRequest, async route => {
    await refusing;
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "refused" }) });
  });
  allowConsoleErrors(page, /status of 500/, /Failed to move messages/);

  try {
    const moveStarted = page.waitForRequest(request => moveRequest(new URL(request.url())));
    await deleteButton(page).click();
    await moveStarted;
    await expect(readerSubject(page, below)).toBeVisible();
    await expect(row(page, open)).toHaveCount(0);
    refuse();

    await expect(toast(page, "Could not move that")).toBeVisible();
    await expect(row(page, open)).toBeVisible();
    await expect(readerSubject(page, open)).toBeVisible();
    await expect(row(page, open)).toHaveClass(/\bactive\b/);
    // Not checked: it was the message being read, not a selection.
    await expect(row(page, open).locator('input[type="checkbox"]')).not.toBeChecked();
  } finally {
    refuse();
  }
});

test("z on the open row in the list archives it and opens the next one before the server answers", async ({ page }) => {
  const { open, below } = await openWithNeighbor(page, "Archive with z before the answer");
  let finishMove!: () => void;
  const moving = new Promise<void>(resolve => { finishMove = resolve; });
  await page.route(moveRequest, async route => {
    await moving;
    await route.continue();
  });

  try {
    // The click that opened the row left the keys with the list.
    await expect(page.locator("alps-message-list .list-content")).toBeFocused();
    const moveStarted = page.waitForRequest(request => moveRequest(new URL(request.url())));
    await page.keyboard.press("z");
    await moveStarted;

    // The move is still held here.
    await expect(row(page, open)).toHaveCount(0);
    await expect(readerSubject(page, below)).toBeVisible();
    finishMove();
    await expect(toast(page, /Archive/)).toBeVisible();
    await expect(row(page, open)).toHaveCount(0);
    await expect(readerSubject(page, below)).toBeVisible();
  } finally {
    finishMove();
  }
});
