// Calendar, Tasks and Contacts appear with their data, in a real browser.
//
// Each page was drawn as soon as its module ran, empty, and its data appeared
// a round trip later: two on the calendar, which asked for its events only
// once its list of calendars had answered. Now the page reached by a tab
// click reads hidden while the page before it stays on screen, and takes over
// when its data is drawn (app-root's `place`). The unit tests
// (app-root-page-hold.test.ts, page-ready.test.ts) pin each half; this is the
// whole of it, with the real pages, their lazy modules and a real server.
//
// The DAV answers are slowed here, as a remote server's are, so that a page
// drawn before its data would be on screen for many frames.

import type { Page } from "@playwright/test";
import { expect, login, removeCalendarObject, removeContact, seedCalendarObject, seedContact, seedEvent, test } from "./fixtures";

const LATENCY_MS = 300;
const unique = () => Math.random().toString(36).slice(2, 8);

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

/** Slows every answer of the calendar and contacts API, not the page modules. */
async function slowDav(page: Page): Promise<void> {
  await page.route(/\/(calendar|contacts)(\/|\?|$)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
    await route.continue();
  });
}

/**
 * Watches every frame from the next click on, and notes each frame in which
 * the page `tag` is on screen without `text` in it. Runs in the page, so it
 * closes over nothing.
 */
function watchArrival([tag, text]: [string, string]): void {
  const deepText = (root: ParentNode): string => {
    let all = (root as Node).textContent ?? "";
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) all += deepText(el.shadowRoot);
    return all;
  };
  const w = window as unknown as { __arrival: { empty: number; whole: boolean } };
  const seen = { empty: 0, whole: false };
  w.__arrival = seen;
  let clicked = false;
  window.addEventListener("pointerdown", () => { clicked = true; }, { capture: true, once: true });
  const tick = () => {
    if (clicked) {
      const view = document.querySelector("app-root")!.shadowRoot!.querySelector(".route-view")!;
      const shown = [...view.children].find((el) => el.localName === tag && el.checkVisibility({ visibilityProperty: true }));
      if (shown) {
        if (deepText(shown.shadowRoot!).includes(text)) seen.whole = true;
        else seen.empty++;
      }
    }
    if (!seen.whole) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function framesWithoutData(page: Page): Promise<number> {
  await expect.poll(() => page.evaluate(() => (window as any).__arrival.whole)).toBe(true);
  return page.evaluate(() => (window as any).__arrival.empty);
}

test("Calendar, Tasks and Contacts are never drawn without their data on a tab click", async ({ page }) => {
  const id = unique();
  const event = `Arrival event ${id}`;
  const task = `Arrival task ${id}`;
  const person = `Arrival Person ${id}`;
  await seedEvent({ uid: `arrival-${id}`, summary: event, dtstart: today() });
  await seedCalendarObject(`arrival-task-${id}`, [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//alps//e2e//EN", "BEGIN:VTODO",
    `UID:arrival-task-${id}`, "DTSTAMP:20260101T000000Z", `DUE;VALUE=DATE:${today()}`,
    `SUMMARY:${task}`, "END:VTODO", "END:VCALENDAR", "",
  ].join("\r\n"));
  await seedContact({ uid: `arrival-${id}`, name: person, email: `arrival-${id}@example.test` });

  try {
    await login(page);
    await expect(page.locator("mailbox-page app-header")).toBeVisible();
    await slowDav(page);

    for (const [from, title, tag, text] of [
      ["mailbox-page", "Calendar", "calendar-page", event],
      ["calendar-page", "Tasks", "tasks-page", task],
      ["tasks-page", "Contacts", "contacts-page", person],
    ] as const) {
      await page.evaluate(watchArrival, [tag, text] as [string, string]);
      await page.locator(`${from} .nav-tab[title="${title}"]`).click();
      expect(await framesWithoutData(page), `frames of ${tag} drawn without its data`).toBe(0);
    }
  } finally {
    await removeCalendarObject(`arrival-${id}`);
    await removeCalendarObject(`arrival-task-${id}`);
    await removeContact(`arrival-${id}`);
  }
});
