// A message window closed while one of its files is still uploading.
//
// Close hides the window at once, and the message is stored in Drafts when the
// upload ends. Until then the hidden window went on taking a place among the
// open ones. On a phone, which has one place, Compose and Reply did nothing
// for as long as the upload took. On a wide screen it was one of the three,
// and the others kept a gap where it had been.

import type { Locator, Page } from "@playwright/test";
import { allowConsoleErrors, expect, login, test, toast } from "./fixtures";

const windowsOf = (page: Page) => page.locator("alps-floating-composer");
const withSubject = (page: Page, subject: string) =>
  windowsOf(page).filter({ has: page.locator(".header-title").getByText(subject, { exact: true }) });
const composeButton = (page: Page) =>
  page.locator("alps-folder-list alps-create-button").getByRole("button", { name: "Compose" });
/** Presses Compose in the phone's drawer. */
async function composeOnPhone(page: Page): Promise<void> {
  await page.locator('app-header alps-icon-btn[title="Menu"]').click();
  await composeButton(page).click();
}
const draftRow = (page: Page, subject: string) =>
  page.locator("alps-message-list .message-item").filter({ hasText: subject }).first();

/** Holds every upload until the function it gives back is called. */
async function holdUploads(page: Page): Promise<() => void> {
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/attachments\?composer_id=/, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

/** Attaches a file, whose upload is held, and closes the window over it. */
async function closeWhileUploading(page: Page, composer: Locator): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await composer.locator('alps-icon-btn[icon="paperclip"]').click();
  await (await chooser).setFiles({ name: "ledger.txt", mimeType: "text/plain", buffer: Buffer.alloc(2048, 120) });
  await expect(composer.locator("alps-attachment-pill .progress-bar")).toHaveCount(1);
  await composer.locator('alps-icon-btn[title="Save & close"]').click();
  await expect(composer).toBeHidden();
}

test("on a phone, a new message opens while a closed one is still uploading", async ({ page }) => {
  const subject = `Closed on a phone ${Date.now()}`;
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  const release = await holdUploads(page);
  await composeOnPhone(page);
  await windowsOf(page).getByPlaceholder("Subject").fill(subject);
  const closed = withSubject(page, subject);
  await closeWhileUploading(page, closed);

  await composeOnPhone(page);
  const fresh = withSubject(page, "New Message");
  await expect(fresh.locator(".ProseMirror")).toBeFocused();
  await page.keyboard.type("The next message");

  // The closed one is stored and goes. The new one is left as it is.
  release();
  await expect(closed).toHaveCount(0);
  await expect(fresh.locator(".ProseMirror")).toContainText("The next message");
  await expect(fresh.locator(".ProseMirror")).toBeFocused();
  await fresh.locator(".send-actions").getByRole("button", { name: "Discard", exact: true }).click();
  await fresh.locator("ui-confirm").getByRole("button", { name: "Discard", exact: true }).click();
  await page.goto("/#/mailbox/Drafts");
  await expect(draftRow(page, subject)).toBeVisible();
});

test("on a phone, a closed message that cannot be stored waits under the new one", async ({ page }) => {
  allowConsoleErrors(page, /500|draft/i);
  const subject = `Refused on a phone ${Date.now()}`;
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  const release = await holdUploads(page);
  await composeOnPhone(page);
  await windowsOf(page).getByPlaceholder("Subject").fill(subject);
  const closed = withSubject(page, subject);
  await closeWhileUploading(page, closed);
  await composeOnPhone(page);
  const fresh = withSubject(page, "New Message");
  await expect(fresh.locator(".ProseMirror")).toBeFocused();

  await page.route(/\/messages$/, (route) => route.fulfill({ status: 500, json: { error: "refused" } }));
  release();
  await expect(toast(page, "Could not save this draft")).toBeVisible();
  // Back, and not over the message being written.
  await expect(closed).toBeVisible();
  await page.keyboard.type("Still writing");
  await expect(fresh.locator(".ProseMirror")).toContainText("Still writing");
  await page.unroute(/\/messages$/);
  await fresh.locator('alps-icon-btn[title="Save & close"]').click();
  await expect(fresh).toHaveCount(0);

  await closed.locator('alps-icon-btn[title="Save & close"]').click();
  await expect(windowsOf(page)).toHaveCount(0);
});

test("on a wide screen, a closed window frees its place while it is still uploading", async ({ page }) => {
  const stamp = Date.now();
  await page.setViewportSize({ width: 1720, height: 860 });
  await login(page);
  const release = await holdUploads(page);
  for (const name of ["First", "Second", "Third"]) {
    await composeButton(page).click();
    await withSubject(page, "New Message").getByPlaceholder("Subject").fill(`${name} ${stamp}`);
  }
  const [first, second, third] = ["First", "Second", "Third"].map((name) => withSubject(page, `${name} ${stamp}`));
  const left = async (composer: Locator) => Math.round((await composer.boundingBox())!.x);
  const [corner, next] = [await left(first), await left(second)];

  // The one in the corner goes, and the others move up to it.
  await closeWhileUploading(page, first);
  await expect.poll(() => left(second)).toBe(corner);
  await expect.poll(() => left(third)).toBe(next);

  await composeButton(page).click();
  await expect(withSubject(page, "New Message")).toBeVisible();
  await expect(toast(page, "three messages open at once")).toHaveCount(0);

  release();
  await expect(first).toHaveCount(0);
  await expect(windowsOf(page)).toHaveCount(3);
});

test("Edit Draft brings back the window of a draft that is still uploading", async ({ page }) => {
  const subject = `Reopened ${Date.now()}`;
  await login(page);
  await composeButton(page).click();
  const composer = windowsOf(page);
  await composer.getByPlaceholder("Subject").fill(subject);
  await expect(composer.locator(".saving-indicator")).toHaveText("Autosaved", { timeout: 20_000 });
  const release = await holdUploads(page);
  await closeWhileUploading(page, composer);

  await page.goto("/#/mailbox/Drafts");
  await draftRow(page, subject).click();
  await page.locator("alps-message-reader").getByRole("button", { name: "Edit Draft" }).first().click();
  await expect(composer).toBeVisible();

  // It was asked for again, so the end of the upload does not close it.
  const stored = page.waitForResponse((r) => r.request().method() === "POST" && /\/messages\b/.test(r.url()));
  release();
  await stored;
  await expect(composer.locator("alps-attachment-pill .progress-bar")).toHaveCount(0);
  await expect(composer).toBeVisible();
});
