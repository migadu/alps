// Calendar and Contacts, opened for the first time in a tab that has outlived
// an upgrade. Their modules are named by a hash of their content and the
// server keeps only its own build's files, so such a tab could not fetch them
// and reloaded on the first click. The shell now fetches them while the app is
// idle; the upgrade is played here by the server no longer having the files.

import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page, Request } from "@playwright/test";
import { allowConsoleErrors, expect, login, test as base } from "./fixtures";

const HASHED_SCRIPT = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.js$/;
const PAGE_MODULE = /\/assets\/(calendar|contacts|tasks)-page-[^/]+\.js$/;
const CALENDAR_MODULE = /\/assets\/calendar-page-[^/]+\.js$/;
const CALENDAR_TAB = 'mailbox-page .nav-tab[title="Calendar"]';

// Playwright request routing disables the browser's HTTP cache. Change what
// the server returns through a loopback proxy so the production cache headers
// still determine which assets the browser can open without a network request.
const test = base.extend<{ assetFailures: Map<RegExp, number> }>({
  // Exercise the module-map behavior of browsers that retain a failed module
  // fetch until the document reloads.
  launchOptions: [async ({ launchOptions }, use) => {
    await use({
      ...launchOptions,
      args: [...(launchOptions.args ?? []), "--disable-blink-features=ModuleMapDoNotCacheFailedFetch"],
    });
  }, { scope: "worker" }],
  assetFailures: async ({}, use) => { await use(new Map()); },
  baseURL: async ({ assetFailures, baseURL }, use) => {
    const upstream = baseURL ?? "http://127.0.0.1:8900";
    const server = createServer((incoming, outgoing) => {
      const path = incoming.url ?? "/";
      const pathname = path.split("?", 1)[0];
      for (const [pattern, status] of assetFailures) {
        if (pattern.test(pathname)) {
          outgoing.writeHead(status, { "Cache-Control": "no-store" }).end();
          return;
        }
      }

      const forwarded = request(upstream, { method: incoming.method, path, headers: incoming.headers }, response => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.once("error", error => outgoing.destroy(error));
        response.pipe(outgoing);
      });
      forwarded.once("error", error => outgoing.destroy(error));
      outgoing.once("close", () => {
        if (!outgoing.writableFinished) forwarded.destroy();
      });
      incoming.pipe(forwarded);
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
    try {
      const { port } = server.address() as AddressInfo;
      await use(`http://127.0.0.1:${port}`);
    } finally {
      const closed = new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
      server.closeAllConnections();
      await closed;
    }
  },
});

type IdleWindow = typeof window & { releasePrefetchIdle: () => void };

async function loginBeforeIdle(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const { requestIdleCallback, cancelIdleCallback } = window;
    const waiting = new Map<number, IdleRequestCallback>();
    let nextId = 0;
    window.requestIdleCallback = callback => {
      const id = ++nextId;
      waiting.set(id, callback);
      return id;
    };
    window.cancelIdleCallback = id => { waiting.delete(id); };
    (window as IdleWindow).releasePrefetchIdle = () => {
      window.requestIdleCallback = requestIdleCallback;
      window.cancelIdleCallback = cancelIdleCallback;
      for (const callback of waiting.values()) callback({ didTimeout: false, timeRemaining: () => 50 });
      waiting.clear();
    };
  });
  await login(page);
  // Each test has a fresh browser context, so the Calendar tab appears once
  // /session has confirmed that the account has it.
  await expect(page.locator(CALENDAR_TAB)).toBeVisible();
}

function observeAssetDownloads(page: Page): Set<string> {
  // Synchronous on purpose. Asking the browser for a finished request's
  // response is a round trip, and one still out when a test ends rejects on
  // the closed page, failing a test that had passed (#1289). The status is
  // noted as the response arrives instead, and read when it has finished.
  const fetched = new Set<string>();
  const answered = new WeakSet<Request>();
  page.on("response", response => {
    if (response.ok()) answered.add(response.request());
  });
  page.on("requestfinished", request => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.startsWith("/assets/") && answered.has(request)) fetched.add(pathname);
  });
  return fetched;
}

function pageModules(fetched: ReadonlySet<string>): string[] {
  return [...fetched].flatMap(path => {
    const name = PAGE_MODULE.exec(path)?.[1];
    return name ? [name] : [];
  }).sort();
}

test("Calendar and Contacts open without a reload after their files are gone", async ({ page, assetFailures }) => {
  const fetched = observeAssetDownloads(page);
  await login(page);
  // Fetched while the inbox is on screen, before either page is asked for.
  await expect.poll(() => pageModules(fetched)).toEqual(["calendar", "contacts", "tasks"]);
  const routeAssets = await page.evaluate(() => {
    const manifest = document.getElementById("alps-route-assets")?.textContent;
    const listed = JSON.parse(manifest ?? "{}") as Record<string, { assets: string[] } | undefined>;
    const routes = ["caldav/calendar-page", "caldav/tasks-page", "carddav/contacts-page"];
    return routes.flatMap(route => listed[route]?.assets ?? []).map(url => new URL(url, location.href).pathname);
  });
  await expect.poll(() => routeAssets.filter(asset => !fetched.has(asset))).toEqual([]);
  await page.waitForFunction(() => !!customElements.get("alps-floating-composer"));
  // Run once cached, so the first visit draws the page at once.
  await page.waitForFunction(() => ["calendar-page", "tasks-page", "contacts-page"].every(tag => customElements.get(tag)));

  const documentStart = await page.evaluate(() => performance.timeOrigin);
  assetFailures.set(HASHED_SCRIPT, 404);

  await page.locator(CALENDAR_TAB).click();
  await expect(page.locator("calendar-page app-header")).toBeVisible();
  await page.locator('calendar-page .nav-tab[title="Contacts"]').click();
  await expect(page.locator("contacts-page app-header")).toBeVisible();

  expect(await page.evaluate(() => performance.timeOrigin), "the tab reloaded").toBe(documentStart);
});

/**
 * Counts the frames, from now until `arrived` is on screen, in which the window
 * has no page header: the white between a page that left and one not drawn
 * yet. Read before each paint, on every animation frame.
 */
async function watchHeaderlessFrames(page: Page, arrived: string): Promise<() => Promise<number>> {
  await page.evaluate(tag => {
    const w = window as typeof window & { headerless?: number; watching?: boolean };
    w.headerless = 0;
    w.watching = true;
    const visibleHeader = () => {
      const view = document.querySelector("app-root")?.shadowRoot?.querySelector(".route-view");
      return [...(view?.children ?? [])].some(child =>
        [...(child.shadowRoot?.querySelectorAll("app-header") ?? [])].some(header => header.getClientRects().length > 0));
    };
    const tick = () => {
      if (!visibleHeader()) w.headerless! += 1;
      const landed = document.querySelector("app-root")?.shadowRoot?.querySelector(`.route-view > ${tag}`)
        ?.shadowRoot?.querySelector("app-header");
      if (landed && landed.getClientRects().length > 0) w.watching = false;
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, arrived);
  return async () => {
    await page.waitForFunction(() => !(window as typeof window & { watching?: boolean }).watching);
    return page.evaluate(() => (window as typeof window & { headerless?: number }).headerless ?? -1);
  };
}

test("the first visit to Calendar never leaves the window without a page", async ({ page }) => {
  await login(page);
  await page.waitForFunction(() => !!customElements.get("calendar-page"));
  // A slower machine, where running Calendar's module on the click took
  // several frames, and the window was white for them.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const headerless = await watchHeaderlessFrames(page, "calendar-page");
  await page.locator(CALENDAR_TAB).click();

  expect(await headerless(), "frames with no page on screen").toBe(0);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
});

test("a page still loading keeps the one before it on screen", async ({ page }) => {
  // Before the app has been idle, nothing is fetched ahead, and Calendar's
  // module arrives only after the click.
  await loginBeforeIdle(page);
  await page.route(CALENDAR_MODULE, async route => {
    await new Promise(resolve => setTimeout(resolve, 150));
    await route.continue();
  });

  const headerless = await watchHeaderlessFrames(page, "calendar-page");
  await page.locator(CALENDAR_TAB).click();

  expect(await headerless(), "frames with no page on screen").toBe(0);
});

test("Calendar opens on its first visit after a transient prefetch failure", async ({ page, assetFailures }) => {
  allowConsoleErrors(page, /status of 503/);
  await loginBeforeIdle(page);
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  assetFailures.set(CALENDAR_MODULE, 503);
  const refusal = page.waitForResponse(response => CALENDAR_MODULE.test(new URL(response.url()).pathname) && response.status() === 503);
  const handled = page.waitForEvent("console", message => message.type() === "warning"
    && /Could not fetch <calendar-page>/.test(message.text()));

  await page.evaluate(() => (window as IdleWindow).releasePrefetchIdle());
  await Promise.all([refusal, handled]);

  // An open composer prevents an automatic reload from masking a Calendar
  // import failure after the server has recovered.
  await page.locator("alps-folder-list alps-create-button").click();
  await expect(page.locator("alps-floating-composer .window-frame")).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin), "the inbox reloaded").toBe(documentStart);

  assetFailures.delete(CALENDAR_MODULE);
  await page.evaluate(() => { window.location.hash = "#/calendar"; });
  await expect(page.locator("calendar-page app-header")).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin), "opening Calendar reloaded the tab").toBe(documentStart);
});

test("page prefetch waits for the browser to come back online", async ({ page }) => {
  const fetched = observeAssetDownloads(page);
  await loginBeforeIdle(page);

  // Change the browser's connectivity signal while keeping the test server
  // reachable. The separate composer warm-up still runs at idle and gives
  // us something observable to wait for before going back online.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    (window as IdleWindow).releasePrefetchIdle();
  });
  await page.waitForFunction(() => !!customElements.get("alps-floating-composer"));
  expect(pageModules(fetched)).toEqual([]);

  await page.evaluate(() => {
    Reflect.deleteProperty(navigator, "onLine");
    window.dispatchEvent(new Event("online"));
  });
  await expect.poll(() => pageModules(fetched)).toEqual(["calendar", "contacts", "tasks"]);
});
