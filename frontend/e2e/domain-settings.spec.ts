import { expect, signIn, test } from "./fixtures";

// Keep the deployment's actual response headers, especially its image policy.
// Only these pages wait for domain configuration on the shared test stack.
test.beforeEach(async ({ page }) => {
  await page.route(url => url.pathname === "/", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace("<head>", '<head><meta name="alps-domain" content="enabled">');
    await route.fulfill({ response, body });
  });
});

test("domain images load under the shell's policy and sign-out restores the login page", async ({ page }) => {
  const logo = "https://assets.example.org/logo.svg?v=2&size=28";
  const favicon = "https://assets.example.org/icon.svg";
  await page.route("**/settings", async route => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const data = await response.json();
    data.DomainDefaults = { theme: true, mode: true, language: true };
    data.Settings.language = "it";
    Object.assign(data.Settings.ui, { colorFamily: "pixel", themeMode: "dark" });
    data.Branding = { name: "Example", logo, favicon, accent_color: "#987654" };
    await route.fulfill({ response, json: data });
  });
  // Stand in for the remote image at the proxy, with its response headers.
  await page.route(url => url.pathname === "/proxy", async route => {
    const asset = new URL(route.request().url()).searchParams.get("url");
    if (asset !== logo && asset !== favicon) return route.continue();
    await route.fulfill({
      contentType: "image/svg+xml",
      headers: { "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": "attachment" },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><circle cx="14" cy="14" r="12"/></svg>',
    });
  });

  await signIn(page);
  const image = page.locator('app-header img.logo[alt="Example"]');
  await expect(image).toHaveJSProperty("naturalWidth", 28);
  const icon = page.locator("link[data-domain-icon]");
  // Headless browsers need not fetch the tab icon. Decode the same URL.
  await icon.evaluate(async (link: HTMLLinkElement) => {
    const img = new Image();
    img.src = link.href;
    await img.decode();
  });
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.locator("body")).toHaveClass(/theme-dark/);
  await page.locator('user-profile-menu alps-icon-btn[title="Opzioni profilo"]').click();
  await page.locator("user-profile-menu").getByRole("button", { name: "Esci" }).click();
  await expect(page.locator("login-page #username")).toBeVisible();
  await expect(icon).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("body")).not.toHaveClass(/theme-dark/);
});

test("sign-in shows progress during the read and opens mail before a background save finishes", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("alps_settings", JSON.stringify({ language: "fr" })));
  let finishRead!: () => void;
  let finishSave!: () => void;
  const read = new Promise<void>(resolve => { finishRead = resolve; });
  const save = new Promise<void>(resolve => { finishSave = resolve; });
  await page.route("**/settings", async route => {
    if (route.request().method() === "PUT") {
      await save;
      return route.fulfill({ json: { ok: true } });
    }
    const response = await route.fetch();
    const data = await response.json();
    delete data.Settings.language;
    await read;
    await route.fulfill({ response, json: data });
  });
  try {
    await signIn(page);
    await expect(page.locator("app-root > alps-loader")).toBeVisible();
    await expect(page.locator("mailbox-page")).toHaveCount(0);
    const saving = page.waitForRequest(r => r.method() === "PUT" && new URL(r.url()).pathname === "/settings");
    finishRead();
    expect((await saving).postDataJSON()).toEqual({ language: "fr" });
    await expect(page.locator("app-header")).toBeVisible();
    await expect(page.locator("app-root > alps-loader")).toHaveCount(0);
  } finally {
    finishRead();
    finishSave();
  }
});
