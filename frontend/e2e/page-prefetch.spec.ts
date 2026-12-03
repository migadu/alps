// Calendar and Contacts, opened for the first time in a tab that has outlived
// an upgrade. Their modules are named by a hash of their content and the
// server keeps only its own build's files, so such a tab could not fetch them
// and reloaded on the first click. The shell now fetches them while the app is
// idle; the upgrade is played here by the server no longer having the files.

import { expect, login, test } from "./fixtures";

const PAGE_MODULE = /\/assets\/(calendar|contacts|tasks)-page-[^/]+\.js$/;

test("Calendar and Contacts open without a reload after their files are gone", async ({ page }) => {
  const fetched = new Set<string>();
  page.on("response", response => {
    const name = PAGE_MODULE.exec(new URL(response.url()).pathname)?.[1];
    if (name && response.ok()) fetched.add(name);
  });
  await login(page);
  // Fetched while the inbox is on screen, before either page is asked for.
  await expect.poll(() => [...fetched].sort()).toEqual(["calendar", "contacts", "tasks"]);

  await page.route(PAGE_MODULE, route => route.fulfill({ status: 404, body: "" }));
  await page.evaluate(() => { (window as any).__sameDocument = true; });

  await page.locator('mailbox-page .nav-tab[title="Calendar"]').click();
  await expect(page.locator("calendar-page app-header")).toBeVisible();
  await page.locator('calendar-page .nav-tab[title="Contacts"]').click();
  await expect(page.locator("contacts-page app-header")).toBeVisible();

  expect(await page.evaluate(() => (window as any).__sameDocument), "the tab reloaded").toBe(true);
});
