import { createAccount, deleteAccount, expect, signInAs, test } from "./fixtures";
import { enrolAuthenticator } from "./authenticator";

test("Link Account submits the visible credentials even when fill events stay inside the field", async ({ page }) => {
  const id = Date.now();
  const owner = { address: `owner-${id}@example.test`, password: "owner-password" };
  const other = { address: `other-${id}@example.test`, password: "other-password" };
  await createAccount(owner);
  try {
    await createAccount(other);
    try {
      await signInAs(page, owner.address, owner.password);
      await page.evaluate(() => { location.hash = "#/settings/accounts"; });
      const panel = page.locator("settings-accounts");
      const link = panel.getByRole("button", { name: "Link Account" });
      await link.click();
      await expect(panel.locator("alps-banner")).toContainText("two-step verification");
      await expect(panel.locator("form")).toHaveCount(0);
      await panel.getByRole("link", { name: "2FA / WebAuthn" }).click();
      await expect(page.locator("alps-webauthn-settings")).toBeVisible();
      await enrolAuthenticator(page);
      await page.evaluate(() => { location.hash = "#/settings/accounts"; });
      await link.click();
      const email = panel.getByPlaceholder("Email Address");
      const password = panel.locator("#link-account-password");
      // A fill tool can change the native value without sending a composed input.
      await email.evaluate((field: HTMLInputElement, address) => {
        field.value = address;
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }, other.address);
      await password.evaluate((field: HTMLInputElement, value) => {
        field.value = value;
      }, other.password);
      await panel.locator("#link-account-current-password").fill(owner.password);
      await expect(link).toBeEnabled();
      await link.click();
      await expect(panel.locator(".account-list")).toContainText(other.address);
      await page.reload();
      await expect(panel.locator(".account-list")).toContainText(other.address);
    } finally {
      await deleteAccount(other.address);
    }
  } finally {
    await deleteAccount(owner.address);
  }
});

test("Link Account validates the fields, clears them on cancel and submits once on Enter", async ({ page }) => {
  const owner = { address: `owner-${Date.now()}@example.test`, password: "owner-password" };
  await createAccount(owner);
  try {
    await signInAs(page, owner.address, owner.password);
    await enrolAuthenticator(page);
    await page.evaluate(() => { location.hash = "#/settings/accounts"; });
    const panel = page.locator("settings-accounts");
    const link = panel.getByRole("button", { name: "Link Account" });
    await link.click();
    const email = panel.getByPlaceholder("Email Address");
    const password = panel.locator("#link-account-password");
    const posts: string[] = [];
    await page.route("**/accounts", async route => {
      if (route.request().method() !== "POST") return route.continue();
      posts.push(route.request().postData() ?? "");
      await route.fulfill({ json: {} });
    });
    await email.fill("other@example.test");
    await email.press("Enter");
    await expect(password).toBeFocused();
    await password.fill("first");
    await panel.getByRole("button", { name: "Cancel" }).click();
    await link.click();
    await expect(password).toHaveValue("");
    await expect(email).toHaveValue("");
    await email.fill("other@example.test");
    await password.fill("second");
    await password.press("Enter");
    const current = panel.locator("#link-account-current-password");
    await expect(current).toBeFocused();
    await current.fill(owner.password);
    await current.press("Enter");
    await expect(panel.locator("form")).toHaveCount(0);
    expect(posts).toHaveLength(1);
    expect(new URLSearchParams(posts[0]).get("password")).toBe("second");
    expect(new URLSearchParams(posts[0]).get("current_password")).toBe(owner.password);
  } finally {
    await deleteAccount(owner.address);
  }
});
