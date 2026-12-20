import type { Locator, Page } from "@playwright/test";
import { allowConsoleErrors, deliver, expect, login, removeContact, seedContact, setDocked, test } from "./fixtures";

const PAGES = [
  { name: "Mail", route: "/#/mailbox/INBOX", icons: ".folder-strip .folder-item svg", label: ".folder-name" },
  { name: "Contacts", route: "/#/contacts", icons: ".category-icon svg", label: ".category-name" },
  { name: "Calendar", route: "/#/calendar", icons: ".calendar-checkbox", label: ".calendar-control > span" },
  { name: "Tasks", route: "/#/tasks", icons: ".smart-list svg, .list-dot", label: ".nav-item .label" },
];

test("the strip centers each page's icons and restores labels on hover", async ({ page }) => {
  allowConsoleErrors(page, /Failed to fetch|aborted/i);
  await login(page);
  await setDocked(page, false);
  try {
    for (const entry of PAGES) {
      await page.goto(entry.route);
      const sidebar = page.locator("alps-sidebar.desktop-sidebar").first();
      const label = sidebar.locator(entry.label).first();
      await expect(label).toBeAttached();
      await expect(sidebar.locator("alps-sidebar-content[strip]")).toBeAttached();
      await expect(label).toBeHidden();
      await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(64);
      const strip = (await sidebar.boundingBox())!;
      const center = strip.x + strip.width / 2;
      for (const selector of [entry.icons, "alps-create-button .icon-container", ".collapse-btn svg"]) {
        const icons = sidebar.locator(selector);
        await expect(icons.first()).toBeVisible();
        const offsets = await icons.evaluateAll((elements, center) => elements.map((el) => {
          const box = el.getBoundingClientRect();
          return box.x + box.width / 2 - center;
        }), center);
        expect.soft(offsets.filter((x) => Math.abs(x) > 0.5), `${entry.name} ${selector}`).toEqual([]);
      }
      await page.mouse.move(center, strip.y + 90);
      await expect(sidebar).toHaveAttribute("peeking", "");
      await expect(label).toBeVisible();
      await page.mouse.move(900, 400);
      await expect(sidebar.locator("alps-sidebar-content[strip]")).toBeAttached();
    }
  } finally {
    await page.goto("/#/mailbox/INBOX");
    await setDocked(page, true);
  }
});

test("the narrowest docked sidebar keeps its expander column in view", async ({ page }) => {
  await login(page);
  await setDocked(page, true);
  const sidebar = page.locator("alps-sidebar.desktop-sidebar").first();
  await dragToNarrowest(page, sidebar);
  try {
    // The narrowest docked width, SIDEBAR_WIDTH_MIN.
    expect(Math.round((await sidebar.boundingBox())!.width)).toBe(180);
    const slid = await page
      .locator("alps-folder-list .sidebar-scroll-content")
      .first()
      .evaluate((el) => getComputedStyle(el).marginInlineStart);
    expect(slid).toBe("0px");
  } finally {
    // Back to the default width for the next spec.
    await restoreWidth(page, "mailbox-page");
  }
});

/** Drags the sidebar's edge to 130px, between the strip's snap (120px) and the
 *  narrowest docked width, where a drag stops. */
async function dragToNarrowest(page: Page, sidebar: Locator): Promise<void> {
  const edge = (await sidebar.locator(".sidebar-resizer").boundingBox())!;
  const start = (await sidebar.boundingBox())!;
  const x = edge.x + edge.width / 2;
  const y = edge.y + 300;
  // The first load's splash fades out over the page: press once the edge is
  // what a press there reaches.
  await expect.poll(() => page.evaluate(([px, py]) => {
    let el = document.elementFromPoint(px, py);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(px, py);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el?.classList.contains("sidebar-resizer") ?? false;
  }, [x, y])).toBe(true);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(start.x + 130, y, { steps: 8 });
  await page.mouse.up();
  await page.mouse.move(900, 400);
  await expect.poll(async () => Math.round((await sidebar.boundingBox())!.width)).toBeLessThan(start.width);
}

/** Sets the page's sidebar back to its default width. A plugin page is kept
 *  while another tab is shown, and would come back narrow. */
async function restoreWidth(page: Page, host: string): Promise<void> {
  await page.locator(host).first().evaluate(async (el) => {
    const pageEl = el as HTMLElement & { sidebarWidth: number; updateComplete: Promise<unknown> };
    pageEl.sidebarWidth = 250;
    await pageEl.updateComplete;
  });
}

/** A folder and a contacts category named longer than any narrow sidebar is wide. */
const LONG = "e2e-narrow-a-name-longer-than-the-sidebar";

/**
 * What sits at a row's inline end, its count and its menu, and what has to
 * fit beside the names, on each page. `hover` is a row whose menu shows on
 * hover.
 */
const NARROW: { name: string; route: string; host: string; ends: string; hover: (page: Page) => Locator; names: string }[] = [
  {
    name: "Mail",
    route: "/#/mailbox/INBOX",
    host: "mailbox-page",
    ends: "alps-folder-list .folder-item:visible, alps-folder-list .folder-badge:visible, alps-folder-list .folder-actions:visible",
    hover: (page) => page.locator(`alps-folder-list .folder-item[title^="${LONG}"]`),
    names: `alps-folder-list .folder-item[title^="${LONG}"] .folder-name`,
  },
  {
    name: "Contacts",
    route: "/#/contacts",
    host: "contacts-page",
    ends: "alps-contacts-categories .category-item:visible, alps-contacts-categories .category-badge:visible, alps-contacts-categories .category-actions:visible",
    hover: (page) => page.locator("alps-contacts-categories .category-item", { hasText: LONG }),
    names: `alps-contacts-categories .category-item:has-text("${LONG}") .category-name`,
  },
  {
    name: "Calendar",
    route: "/#/calendar/month/2026-06",
    host: "calendar-page",
    ends: "calendar-page .calendar-item:visible, calendar-page .calendar-actions:visible, alps-sidebar-calendar alps-icon-btn:visible, calendar-mini-month .mini-day:visible",
    hover: (page) => page.locator("calendar-page .calendar-item:not(.tasks-toggle)").first(),
    names: "",
  },
  {
    name: "Tasks",
    route: "/#/tasks/all",
    host: "tasks-page",
    ends: "tasks-page .nav-item:visible, tasks-page .nav-item .count:visible",
    hover: (page) => page.locator("tasks-page .nav-item").first(),
    names: "",
  },
];

test("docked at its narrowest, every sidebar shortens its names and keeps its counts and menus in view", async ({ page }) => {
  allowConsoleErrors(page, /Failed to fetch|aborted/i);
  const stamp = Date.now();
  const folder = `${LONG}-${stamp}`;
  const contact = `e2e-narrow-${stamp}`;
  await deliver({ subject: `Narrow ${stamp}` });
  await seedContact({ uid: contact, name: "Narrow Sidebar", email: "narrow@example.test", lines: [`CATEGORIES:${LONG}`] });
  await login(page);
  const headers = { Origin: new URL(page.url()).origin };
  expect((await page.request.post("/mailboxes", { headers, form: { name: folder } })).ok()).toBe(true);
  await page.reload();
  await setDocked(page, true);
  try {
    for (const entry of NARROW) {
      await page.goto(entry.route);
      const sidebar = page.locator("alps-sidebar.desktop-sidebar").first();
      await expect(entry.hover(page)).toBeVisible();
      await dragToNarrowest(page, sidebar);
      try {
        await entry.hover(page).hover();
        const edge = await sidebar.locator("aside.sidebar").evaluate((el) => {
          const box = el.getBoundingClientRect();
          return box.right - parseFloat(getComputedStyle(el).borderInlineEndWidth);
        });
        const ends = await page.locator(entry.ends).evaluateAll((els) =>
          els.map((el) => ({ what: `${el.className} ${(el.textContent ?? "").trim().slice(0, 20)}`, end: el.getBoundingClientRect().right })));
        expect(ends.length, `${entry.name}: rows to measure`).toBeGreaterThan(0);
        const outside = ends.filter((e) => e.end > edge + 0.5);
        expect(outside, `${entry.name}: what ends past the sidebar's edge at ${Math.round(edge)}px`).toEqual([]);
        if (entry.names) {
          const name = page.locator(entry.names).first();
          expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth), `${entry.name}: the long name is shortened`).toBe(true);
        }
      } finally {
        await page.mouse.move(900, 400);
        await restoreWidth(page, entry.host);
      }
    }
  } finally {
    await page.goto("/#/mailbox/INBOX");
    await page.request.delete(`/mailboxes/${encodeURIComponent(encodeURIComponent(folder))}`).catch(() => null);
    await removeContact(contact).catch(() => null);
  }
});

test("the strip fits its frame and expands directly to the saved row width", async ({ page }) => {
  await login(page);
  await setDocked(page, true);
  const sidebar = page.locator("alps-sidebar.desktop-sidebar").first();
  await dragToNarrowest(page, sidebar);
  try {
    const content = sidebar.locator(".sidebar-scroll-content");
    const docked = (await content.boundingBox())!.width;
    await setDocked(page, false);
    const strip = (await sidebar.boundingBox())!;
    const box = (await sidebar.locator(".folder-strip").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(strip.x);
    expect(box.x + box.width).toBeLessThanOrEqual(strip.x + strip.width);
    await sidebar.locator(".collapse-btn").click();
    await expect(sidebar).not.toHaveAttribute("collapsed");
    expect((await content.boundingBox())!.width).toBe(docked);
    await expect.poll(async () => (await sidebar.boundingBox())?.width).toBe(180);
  } finally {
    await setDocked(page, true);
    await restoreWidth(page, "mailbox-page");
  }
});
