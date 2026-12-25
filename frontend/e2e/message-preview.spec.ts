// Message previews: the list shows the start of each message's text under its
// subject, as sora gives it (FETCH PREVIEW), with quoted text left out.
//
// Previews are opt-in: E2E_PREVIEW=1 and a PREVIEW-capable SORA_DIR run the
// positive case. Otherwise the list shows none and asks for none. An explicit
// opt-in against an unsupported server must fail the positive case.

import { apiHeaders, deliver, expect, login, resetSettings, test } from "./fixtures";

const previewsOn = process.env.E2E_PREVIEW === "1";

test("the list shows a message's preview under its subject", async ({ page }) => {
  test.skip(!previewsOn, "sora runs without previews");
  const subject = `preview ${Date.now()}`;
  await deliver({ subject, body: "Lunch at noon on Friday?\r\n\r\n> the message before\r\n" });
  await login(page);

  const item = page.locator("alps-message-list .message-item").filter({ hasText: subject });
  await expect(item.locator(".message-preview")).toHaveText("Lunch at noon on Friday?");
  await expect(item.locator(".message-preview")).toHaveAttribute("dir", "auto");
});

test("ultra-compact previews use the space left by each subject", async ({ page }) => {
  test.skip(!previewsOn, "sora runs without previews");
  const short = Date.now().toString(36);
  const long = `Planning the next quarterly meeting with the whole team ${short}`;
  const body = "Lunch at noon on Friday?";
  await deliver({ subject: short, body });
  await deliver({ subject: long, body });
  await page.route("**/settings", async route => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const data = await response.json();
    const settings = data.Settings ?? {};
    await route.fulfill({ response, json: {
      ...data, Settings: { ...settings, ui: { ...settings.ui, densityMode: "ultra-compact", layoutMode: "full" } },
    } });
  });
  await login(page);
  await page.setViewportSize({ width: 440, height: 800 });
  const row = (subject: string) => page.locator("alps-message-list .message-item").filter({
    has: page.getByText(subject, { exact: true }),
  });
  const preview = (subject: string) => row(subject).locator(".message-preview");
  await expect(preview(short)).toHaveText(body);
  await expect(preview(long)).toHaveText(body);
  expect(await row(short).locator(".message-subject-row").evaluate(el => el.clientWidth)).toBeLessThan(220);
  await expect(preview(short)).toBeVisible();
  await expect(preview(long)).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 800 });
  await expect(preview(long)).toBeVisible();
  const subject = row(long).locator(".message-subject");
  expect(await subject.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test.describe("the preview setting", () => {
  // The record is the account's, and every other test lists mail by it.
  test.afterEach(async ({ page }) => {
    await page.goto("about:blank");
    await resetSettings();
    await page.request.delete("/session", { headers: apiHeaders });
  });

  test("previews turned off in Settings leave the list, stay off after a reload, and come back", async ({ page }) => {
    test.skip(!previewsOn, "sora runs without previews");
    const subject = `preview choice ${Date.now()}`;
    const body = "Lunch at noon on Friday?";
    await deliver({ subject, body });
    // A save made before the account's settings are read is not sent.
    const read = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/settings" && r.request().method() === "GET",
    );
    await login(page);
    expect((await read).ok()).toBe(true);
    const item = page.locator("alps-message-list .message-item").filter({ hasText: subject });
    const preview = item.locator(".message-preview");
    await expect(preview).toHaveText(body);

    const choose = async (on: boolean) => {
      await page.goto("/#/settings/appearance");
      const box = page.getByRole("checkbox", { name: "Show message previews" });
      await expect(box).toBeChecked({ checked: !on });
      const saved = page.waitForResponse(
        (r) => new URL(r.url()).pathname === "/settings" && r.request().method() === "PUT" && r.ok(),
      );
      await box.setChecked(on);
      await saved;
      await page.goto("/#/mailbox/INBOX");
      await expect(item).toBeVisible();
    };

    await choose(false);
    await expect(preview).toHaveCount(0);

    // Read back from the account, not from this browser's copy.
    await page.evaluate(() => localStorage.clear());
    const asked: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/previews")) asked.push(request.url());
    });
    const reread = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/settings" && r.request().method() === "GET",
    );
    await page.reload();
    await reread;
    await expect(item).toBeVisible();
    await expect(preview).toHaveCount(0);
    expect(asked).toEqual([]);

    await choose(true);
    await expect(preview).toHaveText(body);
  });
});

test("a server without previews leaves the list as it was", async ({ page }) => {
  test.skip(previewsOn, "sora runs with previews");
  const asked: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/previews")) asked.push(request.url());
  });
  const subject = `no preview ${Date.now()}`;
  await deliver({ subject, body: "Lunch at noon on Friday?\r\n" });
  await login(page);

  const item = page.locator("alps-message-list .message-item").filter({ hasText: subject });
  await expect(item).toBeVisible();
  await expect(item.locator(".message-preview")).toHaveCount(0);
  expect(asked).toEqual([]);
});
