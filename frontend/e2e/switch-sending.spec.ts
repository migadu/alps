import type { Page } from "@playwright/test";
import { enrolAuthenticator } from "./authenticator";
import { apiHeaders, allowConsoleErrors, createAccount, deleteAccount, expect, sentMessages, signInAs, test, toast, waitForSent } from "./fixtures";

const account = (page: Page) => page.locator("user-profile-menu .user-text-container .user-address-text");
const composer = (page: Page) => page.locator("alps-floating-composer");

async function linked(page: Page, run: (owner: string, other: string, codes: string[]) => Promise<void>) {
  const id = Date.now();
  const owner = { address: `owner-${id}@example.test`, password: "owner-password" };
  const other = { address: `other-${id}@example.test`, password: "other-password" };
  await createAccount(owner);
  try {
    await createAccount(other);
    try {
      await signInAs(page, owner.address, owner.password);
      const codes = await enrolAuthenticator(page);
      const link = await page.request.post("/accounts", { headers: apiHeaders, form: { username: other.address, password: other.password, current_password: owner.password } });
      expect(link.ok()).toBeTruthy();
      await page.reload();
      await expect(account(page)).toHaveText(owner.address);
      await run(owner.address, other.address, codes);
    } finally {
      await deleteAccount(other.address);
    }
  } finally {
    await deleteAccount(owner.address);
  }
}

async function chooseAccount(page: Page, address: string) {
  await page.locator('user-profile-menu alps-icon-btn[slot="trigger"] button').click();
  await page.locator("user-profile-menu .account-item").filter({ hasText: address }).click();
}

async function verifyOwner(page: Page, codes: string[]) {
  const prompt = page.locator("login-totp-page");
  await prompt.getByRole("button", { name: "Use a recovery code" }).click();
  await prompt.locator("#second-factor-code").fill(codes.shift()!);
  await prompt.getByRole("button", { name: "Sign In", exact: true }).click();
}

async function beginSend(page: Page, recipient: string) {
  const subject = `Switch accounts ${Date.now()}`;
  await page.locator("alps-folder-list alps-create-button").click();
  const input = composer(page).locator("alps-address-input input").first();
  await input.fill(recipient);
  await input.press("Enter");
  await composer(page).getByPlaceholder("Subject").fill(subject);
  await composer(page).locator(".ProseMirror").pressSequentially("Notes");
  await composer(page).locator(".send-actions").getByRole("button", { name: "Send", exact: true }).click();
  await expect(toast(page, "Message is being sent")).toBeVisible();
  return subject;
}

test("switching waits for a send, then works in both directions", async ({ page }) => {
  await linked(page, async (owner, other, codes) => {
    const switches: string[] = [];
    page.on("request", r => { if (r.url().endsWith("/accounts/switch")) switches.push(r.url()); });
    const subject = await beginSend(page, owner);
    await chooseAccount(page, other);
    await expect(toast(page, "Wait for the message to finish sending")).toBeVisible();
    await expect(page.locator("#switch-account-overlay")).toHaveCount(0);
    const sent = await waitForSent(m => m.data.includes(subject));
    expect(sent.username).toBe(owner);
    expect(sent.from).toBe(owner);
    expect(sent.data.match(/^From:.+/mi)?.[0]).toContain(owner);
    await expect(composer(page)).toHaveCount(0);
    expect(switches).toHaveLength(0);
    for (const target of [other, owner, other, owner]) {
      await chooseAccount(page, target);
      if (target === owner) await verifyOwner(page, codes);
      await expect(account(page)).toHaveText(target);
      await expect(page.locator("#switch-account-overlay")).toHaveCount(0);
    }
    expect(switches).toHaveLength(4);
  });
});

test("a switch in another tab keeps the pending message with its original account", async ({ page }) => {
  await linked(page, async (owner, other, codes) => {
    const second = await page.context().newPage();
    await second.goto(page.url());
    await expect(account(second)).toHaveText(owner);
    allowConsoleErrors(page, /Failed to load resource.*409/);
    const subject = await beginSend(page, owner);
    const result = page.waitForResponse(r => r.url().endsWith("/messages") && r.request().method() === "POST");
    await chooseAccount(second, other);
    await expect(account(second)).toHaveText(other);
    const response = await result;
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({ code: "account_changed" });
    await expect(toast(page, "The account changed")).toBeVisible();
    await expect(composer(page).getByPlaceholder("Subject")).toHaveValue(subject);
    expect((await sentMessages()).some(m => m.data.includes(subject))).toBe(false);
    await expect(composer(second)).toHaveCount(0);
    await page.close();
    await chooseAccount(second, owner);
    await verifyOwner(second, codes);
    await expect(account(second)).toHaveText(owner);
    await expect(composer(second).getByPlaceholder("Subject")).toHaveValue(subject);
    await second.close();
  });
});
