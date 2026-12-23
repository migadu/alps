// A file whose upload fails after its window was closed.
//
// Close hides the window while the upload goes on, and the draft is stored
// when it ends. When it ended in an error, the draft was stored without the
// file and the window closed over it: nothing on screen said so, and a message
// that held only the file was not stored at all. Now the window comes back,
// with the file listed as one to add again.

import type { Locator, Page } from "@playwright/test";
import { allowConsoleErrors, expect, login, test, toast } from "./fixtures";

const composerOf = (page: Page) => page.locator("alps-floating-composer");
const closeButton = (composer: Locator) => composer.locator('alps-icon-btn[title="Save & close"]');

async function attach(page: Page, composer: Locator): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await composer.locator('alps-icon-btn[icon="paperclip"]').click();
  await (await chooser).setFiles({ name: "contract.txt", mimeType: "text/plain", buffer: Buffer.alloc(2048, 120) });
}

for (const [failure, holdsText] of [["the server refuses it", true], ["the connection drops", false]] as const) {
  test(`a closed message comes back when ${failure}, and keeps the file once it is added again`, async ({ page }) => {
    allowConsoleErrors(page, /Failed to upload attachment/, /Failed to load resource/);
    const subject = `Failed upload ${Date.now()}`;
    await login(page);
    let fail!: () => void;
    const held = new Promise<void>((resolve) => { fail = resolve; });
    const uploads = /\/attachments\?composer_id=/;
    await page.route(uploads, async (route) => {
      await held;
      if (holdsText) await route.fulfill({ status: 500, json: { error: "failed to store attachment" } });
      else await route.abort("connectionreset");
    });

    await page.locator("alps-folder-list alps-create-button").click();
    const composer = composerOf(page);
    if (holdsText) await composer.getByPlaceholder("Subject").fill(subject);
    await attach(page, composer);
    await expect(composer.locator("alps-attachment-pill .progress-bar")).toHaveCount(1);
    await closeButton(composer).click();
    await expect(composer).toBeHidden();
    fail();

    await expect(composer).toBeVisible();
    await expect(toast(page, "Failed to upload attachment")).toHaveCount(1);
    const pill = composer.locator("alps-attachment-pill");
    await expect(pill).toHaveCount(1);
    await expect(pill).toContainText("contract.txt");
    await expect(pill).toContainText("Add again");

    // Close asks for the file again rather than leaving it out.
    await closeButton(composer).click();
    await expect(toast(page, "has to be added again")).toBeVisible();
    await expect(composer).toBeVisible();

    await page.unroute(uploads);
    if (!holdsText) await composer.getByPlaceholder("Subject").fill(subject);
    await attach(page, composer);
    await expect(pill).not.toContainText("Add again");
    await closeButton(composer).click();
    await expect(composer).toHaveCount(0);

    await page.goto("/#/mailbox/Drafts");
    await page.locator("alps-message-list .message-item").filter({ hasText: subject }).first().click();
    await page.locator("alps-message-reader").getByRole("button", { name: "Edit Draft" }).first().click();
    await expect(pill).toHaveCount(1);
    await expect(pill).toContainText("contract.txt");
  });
}
