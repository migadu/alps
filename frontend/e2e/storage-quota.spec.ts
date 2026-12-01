// An account with no storage limit, a limit set on the mail server, zero-limit
// warnings, and forced colors. The limit is set through sora's admin API on a
// throwaway account, and on a sora without QUOTA (it came with
// migadu/sora#2136) that test skips itself. The zero-limit and forced-colors
// answers are intercepted.

import type { Page } from "@playwright/test";
import { createAccount, deleteAccount, deliver, expect, login, signInAs, test } from "./fixtures";

const menu = (page: Page) => page.locator("user-profile-menu");
const isQuota = (r: { url(): string }) => new URL(r.url()).pathname === "/quota";

const SORA_ADMIN_URL = process.env.SORA_ADMIN_URL ?? "http://127.0.0.1:8903";
const SORA_ADMIN_KEY = process.env.SORA_ADMIN_KEY ?? "e2e-admin-key-not-a-secret";
const PASSWORD = "throwaway-password-123";

/** Every account this file created, removed at the end, once its page is closed. */
const created: string[] = [];
test.afterAll(async () => {
  for (const address of created.splice(0)) await deleteAccount(address);
});

/** Sets an account's storage limit in bytes, as an administrator does. */
async function setStorageLimit(address: string, bytes: number): Promise<void> {
  const response = await fetch(`${SORA_ADMIN_URL}/admin/accounts/${encodeURIComponent(address)}/quota`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${SORA_ADMIN_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ storage_quota: bytes }),
  });
  if (!response.ok) throw new Error(`set the storage limit of ${address}: ${response.status} ${await response.text()}`);
}

test("an account without a storage limit draws no storage, and logs no error", async ({ page }) => {
  const answered = page.waitForResponse((r) => new URL(r.url()).pathname === "/quota");
  await login(page);
  const response = await answered;
  expect(response.status()).toBe(200);
  // A sora with QUOTA answers supported, and one without it unsupported;
  // neither has figures for an account without a limit.
  const answer = await response.json();
  expect(answer).not.toHaveProperty("used");
  expect(answer).not.toHaveProperty("limit");

  // Closed: the avatar has no badge, and the button's name says nothing more.
  await expect(menu(page).locator(".storage-badge")).toHaveCount(0);
  const trigger = menu(page).locator('alps-icon-btn[title="Profile options"]');
  await expect(trigger).toBeVisible();

  // Open: Settings and Sign out, and no storage between them.
  await trigger.click();
  await expect(menu(page).getByRole("button", { name: "Sign Out" })).toBeVisible();
  const section = menu(page).locator("alps-storage-usage");
  await expect(section).toBeAttached();
  await expect(section.locator(".storage")).toHaveCount(0);
  await expect(section).toHaveText("");
  await expect(menu(page).locator("alps-popup > .dropdown-divider")).toHaveCount(1);
});

test("a storage limit set on the mail server shows the server's figures, and warns past 80%", async ({ page }) => {
  const address = `quota-${Date.now()}@example.test`;
  await createAccount({ address, password: PASSWORD });
  created.push(address);
  // About 85,000 bytes of body against the 100 KiB limit set below: with the
  // headers, past the warning at 80% and short of critical at 95%.
  const limit = 100 * 1024;
  const body = Array.from({ length: 1090 }, (_, i) => `${i}`.padStart(4, "0").repeat(19)).join("\r\n");
  await deliver({ subject: `E2E storage limit ${Date.now()}`, to: address, recipient: address, body });

  const first = page.waitForResponse(isQuota);
  await signInAs(page, address, PASSWORD);
  const unlimited = await (await first).json();
  test.skip(unlimited.supported === false, "this sora has no QUOTA");
  // Before the limit is set, the account has none, and nothing is drawn.
  expect(unlimited).toEqual({ supported: true });
  await expect(menu(page).locator(".storage-badge")).toHaveCount(0);

  // Set while signed in: opening the menu reads the figures again.
  await setStorageLimit(address, limit);
  const read = page.waitForResponse(isQuota);
  await menu(page).getByRole("button", { name: "Profile options", exact: true }).click();
  const answer = await (await read).json();
  // In bytes, from the server's units of 1024 octets (RFC 9208 section 5.1).
  expect(answer).toMatchObject({ supported: true, limit });
  expect(answer.used % 1024).toBe(0);
  expect(answer.used).toBeGreaterThan(body.length);
  const percent = Math.floor((answer.used * 100) / limit);
  expect(percent).toBeGreaterThanOrEqual(80);
  expect(percent).toBeLessThan(95);

  const section = menu(page).locator("alps-storage-usage");
  await expect(section.locator(".used")).toHaveText(`${answer.used / 1024} KB of 100 KB used`);
  await expect(section.locator(".percent")).toHaveText(`${percent}%`);
  await expect(section.locator(".fill.warn")).toBeVisible();

  // Closed, the avatar and the button's name carry the warning.
  await page.keyboard.press("Escape");
  await expect(section.locator(".storage")).toBeHidden();
  await expect(menu(page).locator(".storage-badge.warn")).toBeVisible();
  await expect(menu(page).getByRole("button", { name: `Profile options (Mailbox ${percent}% full)`, exact: true })).toBeVisible();
});

for (const used of [0, 10]) {
  test(`a zero storage limit warns even with ${used} bytes used`, async ({ page }) => {
    await page.route('**/quota', route => route.fulfill({ json: { supported: true, used, limit: 0 } }));
    await login(page);
    await expect(menu(page).locator('.storage-badge.critical')).toHaveText('!');
    const trigger = menu(page).getByRole('button', { name: /Profile options \(Mailbox 100% full/ });
    await trigger.click();
    await expect(menu(page).locator('alps-storage-usage .percent')).toHaveText('100%');
    expect(await menu(page).locator('alps-storage-usage .fill').evaluate(el => Number.isFinite(el.getBoundingClientRect().width))).toBe(true);
  });
}

test('the critical storage badge uses system foreground and background under forced colors', async ({ page }) => {
  await page.route('**/quota', route => route.fulfill({ json: { supported: true, used: 97, limit: 100 } }));
  await login(page);
  const badge = menu(page).locator('.storage-badge.critical');
  await expect(badge).toHaveText('!');
  await page.emulateMedia({ forcedColors: 'active' });
  const colors = await badge.evaluate(el => {
    const paint = (color: string) => {
      const probe = document.createElement('span');
      probe.style.color = color;
      document.body.append(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    };
    const style = getComputedStyle(el);
    return { fill: style.backgroundColor, text: style.color, canvas: paint('Canvas'), canvasText: paint('CanvasText') };
  });
  expect(colors.fill).toBe(colors.canvasText);
  expect(colors.text).toBe(colors.canvas);
});
