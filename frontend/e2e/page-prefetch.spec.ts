// Calendar and Contacts, opened for the first time in a tab that has outlived
// an upgrade. Their modules are named by a hash of their content and the
// server keeps only its own build's files, so such a tab could not fetch them
// and reloaded on the first click. The shell now fetches them while the app is
// idle; the upgrade is played here by the server no longer having the files.

import type { Page } from "@playwright/test";
import { allowConsoleErrors, expect, login, test } from "./fixtures";

const PAGE_MODULE = /\/assets\/(calendar|contacts|tasks)-page-[^/]+\.js$/;
const CALENDAR_MODULE = /\/assets\/calendar-page-[^/]+\.js$/;
const CALENDAR_TAB = 'mailbox-page .nav-tab[title="Calendar"]';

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

function observePageModules(page: Page): Set<string> {
  const fetched = new Set<string>();
  page.on("response", response => {
    const name = PAGE_MODULE.exec(new URL(response.url()).pathname)?.[1];
    if (name && response.ok()) fetched.add(name);
  });
  return fetched;
}

test("Calendar and Contacts open without a reload after their files are gone", async ({ page }) => {
  const fetched = observePageModules(page);
  await login(page);
  // Fetched while the inbox is on screen, before either page is asked for.
  await expect.poll(() => [...fetched].sort()).toEqual(["calendar", "contacts", "tasks"]);

  await page.route(PAGE_MODULE, route => route.fulfill({ status: 404, body: "" }));
  await page.evaluate(() => { (window as any).__sameDocument = true; });

  await page.locator(CALENDAR_TAB).click();
  await expect(page.locator("calendar-page app-header")).toBeVisible();
  await page.locator('calendar-page .nav-tab[title="Contacts"]').click();
  await expect(page.locator("contacts-page app-header")).toBeVisible();

  expect(await page.evaluate(() => (window as any).__sameDocument), "the tab reloaded").toBe(true);
});

test("a failed background fetch leaves the inbox open and Calendar offers recovery", async ({ page }) => {
  allowConsoleErrors(page, /status of 503/, /Failed to load <calendar-page>/);
  await loginBeforeIdle(page);
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  await page.route(CALENDAR_MODULE, route => route.fulfill({ status: 503, body: "" }));
  const refusal = page.waitForResponse(response => CALENDAR_MODULE.test(new URL(response.url()).pathname) && response.status() === 503);
  const handled = page.waitForEvent("console", message => message.type() === "warning"
    && /Could not fetch <calendar-page>|A lazily loaded chunk is missing/.test(message.text()));

  await page.evaluate(() => (window as IdleWindow).releasePrefetchIdle());
  await Promise.all([refusal, handled]);

  // Opening composition after the failure proves the inbox still works and
  // keeps the foreground recovery notice on screen when Calendar is opened.
  await page.locator("alps-folder-list alps-create-button").click();
  await expect(page.locator("alps-floating-composer .window-frame")).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin), "the inbox reloaded").toBe(documentStart);

  await page.evaluate(() => { window.location.hash = "#/calendar"; });
  const notice = page.locator("alps-page-load-error");
  await expect(notice.getByRole("alert")).toContainText("This page could not be loaded.");
  await page.unroute(CALENDAR_MODULE);
  await notice.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(page.locator("calendar-page app-header")).toBeVisible();
});

test("page prefetch waits for the browser to come back online", async ({ page }) => {
  const fetched = observePageModules(page);
  await loginBeforeIdle(page);

  // Change the browser's connectivity signal while keeping the test server
  // reachable. The separate composer warm-up still runs at idle and gives
  // us something observable to wait for before going back online.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    (window as IdleWindow).releasePrefetchIdle();
  });
  await page.waitForFunction(() => !!customElements.get("alps-floating-composer"));
  expect([...fetched]).toEqual([]);

  await page.evaluate(() => {
    Reflect.deleteProperty(navigator, "onLine");
    window.dispatchEvent(new Event("online"));
  });
  await expect.poll(() => [...fetched].sort()).toEqual(["calendar", "contacts", "tasks"]);
});
