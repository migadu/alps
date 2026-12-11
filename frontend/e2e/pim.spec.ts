// Calendar and contacts, through the real stack.
//
// These exist for the seams the unit tests cannot reach: that the caldav and
// carddav plugins load and mount at all, that the Go routes read data seeded
// as raw iCalendar/vCard — the way a DAV client writes it — and that what they
// answer renders. The unit suites stub the fetches on both sides of that.
//
// Note what the shared fixture adds: any console error fails the test. A plugin
// that loads but throws on mount would pass a "does the tab exist" assertion and
// fail here, which is the point.

import {
  allowConsoleErrors,
  deliver,
  expect,
  login,
  readCalendarObject,
  readContact,
  removeCalendarObject,
  removeContact,
  resetDav,
  seedContact,
  seedEvent,
  sentMessages,
  test,
  toast,
  USER,
  waitForSent,
} from "./fixtures";

const run = Date.now();

/** The read of one whole card, behind the list's copy an opened contact shows first. */
const isCardRead = (method: string, url: string) => method === "GET" && /^\/contacts\/[^/]+$/.test(new URL(url).pathname);

test.afterEach(async () => {
  await resetDav();
});

/**
 * The iCalendar an iMIP message carries, decoded, and the method its part
 * declares. alps sends the calendar part base64-encoded, so the raw message
 * says nothing readable about it until this unwraps it.
 */
function calendarPart(raw: string): { method: string; ics: string } | null {
  const unfold = (text: string) => text.replace(/\r?\n[ \t]+/g, " ");
  const head = raw.slice(0, Math.max(0, raw.search(/\r?\n\r?\n/)));
  const boundary = /boundary="?([^";\s]+)"?/i.exec(unfold(head))?.[1];
  if (!boundary) return null;
  for (const part of raw.split(`--${boundary}`)) {
    const split = part.search(/\r?\n\r?\n/);
    if (split < 0) continue;
    const headers = unfold(part.slice(0, split));
    if (!/content-type:\s*text\/calendar/i.test(headers)) continue;
    const method = (/method="?([a-z-]+)/i.exec(headers)?.[1] ?? "").toUpperCase();
    let body = part.slice(split).trim();
    if (/content-transfer-encoding:\s*base64/i.test(headers)) {
      body = Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
    }
    // RFC 5545 unfolding: a line break followed by one blank continues the line.
    return { method, ics: body.replace(/\r?\n[ \t]/g, "") };
  }
  return null;
}

test("a seeded event appears in the calendar", async ({ page }) => {
  const summary = `E2E Standup ${run}`;
  await seedEvent({ uid: `e2e-standup-${run}`, summary, dtstart: "20260615T090000Z", dtend: "20260615T093000Z" });
  await login(page);

  // `#/calendar/{mode}/{date}`; month mode wants YYYY-MM. The page opens on
  // today, and the seed lives in June 2026.
  await page.goto("/#/calendar/month/2026-06");
  await expect(page.locator("calendar-month-view .event-chip", { hasText: summary })).toBeVisible({ timeout: 15_000 });
});

test("a personal series can edit and delete one occurrence", async ({ page }) => {
  // The DAV server answers a time-range query with the series' master alone.
  // ALPS expands that object into the occurrences it sends to the page.
  const summary = `E2E Weekly ${run}`;
  const uid = `e2e-weekly-${run}`;
  await seedEvent({
    uid,
    summary,
    dtstart: "20260601T090000Z",
    dtend: "20260601T093000Z",
    rrule: "FREQ=WEEKLY;COUNT=4",
  });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");

  // COUNT=4 from Monday June 1: the 1st, 8th, 15th and 22nd, one chip in each
  // of those cells. The chips are counted rather than the text, because each
  // chip also carries a (closed) preview naming the event.
  const chips = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chips.first()).toBeVisible({ timeout: 15_000 });
  await expect(chips).toHaveCount(4);

  await chips.nth(1).click();
  const edit = page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true });
  await expect(edit).toHaveAttribute("title", "Edit Event");
  // The pen on an occurrence asks what to edit in its menu.
  await edit.click();
  await page.locator("calendar-page event-panel").getByRole("button", { name: "Edit this occurrence", exact: true }).click();
  await expect(page.locator("calendar-page ui-confirm")).toHaveCount(0);
  const chooseScope = page.locator("calendar-page ui-confirm");
  const editor = page.locator("calendar-event-editor");
  const editDialog = editor.getByRole("heading", { name: "Edit this occurrence" });
  await expect(editDialog).toBeVisible();
  const renamed = `Renamed ${summary}`;
  await editor.getByLabel("Summary", { exact: true }).fill(renamed);
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editDialog).not.toBeVisible();
  const changed = page.locator("calendar-month-view .event-chip", { hasText: renamed });
  await expect(changed).toBeVisible();
  await expect(chips).toHaveCount(4);
  const saved = await readCalendarObject(uid);
  expect(saved).toContain("DTSTART:20260601T090000Z");
  expect(saved).toMatch(/RECURRENCE-ID(?:;[^:\r\n]+)?:20260608T090000Z/);

  await changed.click();
  const remove = page.locator("calendar-page event-panel alps-icon-btn.delete-btn").filter({ visible: true });
  await expect(remove).toHaveAttribute("title", "Delete Event");
  await remove.click();
  const confirm = page.locator("calendar-page ui-confirm");
  await confirm.getByRole("button", { name: "Delete entire series", exact: true }).click();
  await expect(confirm.getByRole("dialog", { name: "Delete entire series" })).toBeVisible();
  await expect(confirm).toContainText("Delete every occurrence of this recurring event?");
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(chips).toHaveCount(4);

  await changed.click();
  await remove.click();
  await chooseScope.getByRole("button", { name: "Delete this occurrence", exact: true }).click();
  await expect(chips).toHaveCount(3);
  await expect(changed).toHaveCount(0);
  const afterDelete = await readCalendarObject(uid);
  expect(afterDelete).toMatch(/EXDATE(?:;[^:\r\n]+)?:20260608T090000Z/);
  expect(afterDelete).toContain("RRULE:FREQ=WEEKLY;COUNT=4");
});

test("an organizer deletes and notifies for one meeting occurrence", async ({ page }) => {
  const today = new Date();
  const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const compactMonth = month.replace("-", "");
  const uid = `e2e-cancel-occurrence-${run}`;
  const summary = `E2E Weekly Cancellation ${run}`;
  const guest = "occurrence-guest@far.example";
  await seedEvent({
    uid,
    summary,
    organizer: USER.address,
    attendees: [guest],
    dtstart: `${compactMonth}07T120000Z`,
    dtend: `${compactMonth}07T130000Z`,
    rrule: "FREQ=WEEKLY;COUNT=3",
  });
  await login(page);
  await page.goto(`/#/calendar/month/${month}`);
  const chips = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chips).toHaveCount(3);
  await chips.nth(1).click();
  const edit = page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true });
  await expect(edit).toHaveAttribute("title", "Edit Event");
  const remove = page.locator("calendar-page event-panel alps-icon-btn.delete-btn").filter({ visible: true });
  await remove.click();

  const confirm = page.locator("calendar-page ui-confirm");
  await confirm.getByRole("button", { name: "Delete this occurrence", exact: true }).click();
  await expect(confirm.getByRole("dialog", { name: "Delete this occurrence" })).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(chips).toHaveCount(3);
  expect(await readCalendarObject(uid)).not.toContain("EXDATE");

  await chips.nth(1).click();
  await remove.click();
  await confirm.getByRole("button", { name: "Delete this occurrence", exact: true }).click();
  await confirm.getByRole("button", { name: "Delete and tell them", exact: true }).click();
  await expect(chips).toHaveCount(2);
  const saved = await readCalendarObject(uid);
  expect(saved).toContain(`EXDATE:${compactMonth}14T120000Z`);
  expect(saved).toContain("RRULE:FREQ=WEEKLY;COUNT=3");

  const sent = await waitForSent((message) => {
    const part = calendarPart(message.data);
    return part?.method === "CANCEL" && part.ics.includes(`UID:${uid}`);
  });
  expect(sent.recipients).toEqual([guest]);
  expect(calendarPart(sent.data)?.ics).toContain(`RECURRENCE-ID:${compactMonth}14T120000Z`);
  expect(calendarPart(sent.data)?.ics).toContain(`DTSTART:${compactMonth}14T120000Z`);

  await chips.last().click();
  await remove.click();
  await confirm.getByRole("button", { name: "Delete this occurrence", exact: true }).click();
  await confirm.getByRole("button", { name: "Just delete", exact: true }).click();
  await expect(chips).toHaveCount(1);
  expect(await readCalendarObject(uid)).toContain(`EXDATE:${compactMonth}21T120000Z`);
  const cancellationCount = (await sentMessages()).filter((message) => {
    const part = calendarPart(message.data);
    return part?.method === "CANCEL" && part.ics.includes(`UID:${uid}`);
  }).length;
  expect(cancellationCount).toBe(1);
});

test('an organizer can cancel this and following meeting occurrences', async ({ page }) => {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const compactMonth = month.replace('-', '');
  const uid = `cancel-following-${Date.now()}`;
  const summary = `Recurring workshop ${uid}`;
  const guest = 'future-workshop@far.example';
  await seedEvent({
    uid, summary, organizer: USER.address, attendees: [guest],
    dtstart: `${compactMonth}07T120000Z`, dtend: `${compactMonth}07T130000Z`, rrule: 'FREQ=WEEKLY;COUNT=3',
  });
  await login(page);
  await page.goto(`/#/calendar/month/${month}`);

  const calendar = page.locator('calendar-page');
  const monthView = calendar.locator('calendar-month-view');
  const chips = monthView.locator('.event-chip', { hasText: summary });
  await expect(chips).toHaveCount(3);
  await chips.nth(1).click();
  const preview = page.locator('calendar-page event-panel');
  await preview.getByRole('button', { name: 'Delete Event', exact: true }).click();
  const confirm = calendar.locator('ui-confirm');
  const following = 'Delete this and following occurrences';
  await confirm.getByRole('button', { name: following, exact: true }).click();
  await expect(confirm.getByRole('dialog', { name: following, exact: true })).toBeVisible();
  await confirm.getByRole('button', { name: 'Delete and tell them', exact: true }).click();

  await expect(chips).toHaveCount(1);
  const saved = await readCalendarObject(uid);
  expect(saved).toContain(`EXDATE:${compactMonth}14T120000Z`);
  expect(saved).toContain(`EXDATE:${compactMonth}21T120000Z`);
  const sent = await waitForSent(message => {
    const part = calendarPart(message.data);
    return part?.method === 'CANCEL' && part.ics.includes(`UID:${uid}`);
  });
  expect(sent.recipients).toEqual([guest]);
  const body = calendarPart(sent.data)?.ics;
  expect(body).toContain(`RECURRENCE-ID:${compactMonth}14T120000Z`);
  expect(body).toContain(`RECURRENCE-ID:${compactMonth}21T120000Z`);
});

test("an organizer edits and notifies for one meeting occurrence", async ({ page }) => {
  const today = new Date();
  const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  const compactMonth = month.replace("-", "");
  const uid = `e2e-edit-occurrence-${run}`;
  const summary = `E2E Weekly Meeting ${run}`;
  const revised = `Moved ${summary}`;
  const guest = "occurrence-guest@far.example";
  await seedEvent({
    uid,
    summary,
    organizer: USER.address,
    attendees: [guest],
    dtstart: `${compactMonth}07T120000Z`,
    dtend: `${compactMonth}07T130000Z`,
    rrule: "FREQ=WEEKLY;COUNT=3",
  });
  await login(page);
  await page.goto(`/#/calendar/month/${month}`);
  const calendar = page.locator("calendar-month-view");
  const chips = calendar.locator(".event-chip", { hasText: summary });
  await expect(chips).toHaveCount(3);
  await chips.nth(1).click();
  await page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true }).click();

  await page.locator("calendar-page event-panel").getByRole("button", { name: "Edit this occurrence", exact: true }).click();
  const editor = page.locator("calendar-event-editor");
  await expect(editor.getByRole("heading", { name: "Edit this occurrence" })).toBeVisible();
  await editor.getByLabel("Summary", { exact: true }).fill(revised);
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor.getByRole("dialog", { name: "Send updates to the guests?" })).toBeVisible();
  await editor.getByRole("button", { name: "Send", exact: true }).click();
  await expect(calendar.locator(".event-chip", { hasText: revised })).toHaveCount(1);
  await expect(chips).toHaveCount(3);

  const stored = await readCalendarObject(uid);
  expect(stored).toContain("RRULE:FREQ=WEEKLY;COUNT=3");
  expect(stored).toContain(`RECURRENCE-ID:${compactMonth}14T120000Z`);
  const sent = await waitForSent((message) => {
    const part = calendarPart(message.data);
    return part?.method === "REQUEST" && part.ics.includes(`UID:${uid}`);
  });
  expect(sent.recipients).toEqual([guest]);
  expect(calendarPart(sent.data)?.ics).toContain(`RECURRENCE-ID:${compactMonth}14T120000Z`);
  expect(calendarPart(sent.data)?.ics).not.toContain("RRULE");
});

test("the event editor authors a bounded weekly repeat", async ({ page }) => {
  const summary = `E2E Repeat Builder ${run}`;
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  await page.locator("calendar-page").getByRole("button", { name: "Add Event", exact: true }).click();
  const editor = page.locator("calendar-event-editor");
  await editor.getByLabel("Summary", { exact: true }).fill(summary);
  await editor.getByLabel("All Day").check();
  await editor.getByLabel("Start Date", { exact: true }).fill("2026-06-01");
  await editor.getByLabel("End Date", { exact: true }).fill("2026-06-01");
  await editor.getByRole("combobox", { name: "Repeat", exact: true }).selectOption("WEEKLY");
  await editor.getByLabel("Repeat interval", { exact: true }).fill("2");
  await editor.locator("#event-repeat-MO").check();
  await editor.locator("#event-repeat-WE").check();
  await editor.getByLabel("After a number of occurrences", { exact: true }).check();
  await editor.getByLabel("Number of occurrences", { exact: true }).fill("3");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.locator("calendar-month-view .event-chip", { hasText: summary })).toHaveCount(3);
});

test.describe("creating a timed repeat in Berlin", () => {
  test.use({ timezoneId: "Europe/Berlin" });

  test("a new weekly meeting stays at the same local hour across the clock change", async ({ page }) => {
    const summary = `E2E Zoned Repeat ${run}`;
    await login(page);
    await page.goto("/#/calendar/month/2026-10");
    await page.locator("calendar-page").getByRole("button", { name: "Add Event", exact: true }).click();
    const editor = page.locator("calendar-event-editor");
    await editor.getByLabel("Summary", { exact: true }).fill(summary);
    await editor.getByLabel("Start Date", { exact: true }).fill("2026-10-18");
    await editor.getByLabel("Start Time", { exact: true }).fill("9:00 AM");
    await editor.getByLabel("End Date", { exact: true }).fill("2026-10-18");
    await editor.getByLabel("End Time", { exact: true }).fill("10:00 AM");
    await editor.getByRole("combobox", { name: "Repeat", exact: true }).selectOption("WEEKLY");
    await expect(editor.getByRole("combobox", { name: "Event time zone", exact: true })).toHaveValue("Europe/Berlin");
    await editor.getByLabel("After a number of occurrences", { exact: true }).check();
    await editor.getByLabel("Number of occurrences", { exact: true }).fill("2");
    const sent = page.waitForResponse(response =>
      new URL(response.url()).pathname === "/calendar/events" && response.request().method() === "POST");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    const response = await sent;
    expect(response.ok()).toBe(true);
    const saved = await response.json() as { path: string };
    const uid = saved.path.split("/").at(-1)!.replace(/\.ics$/, "");
    const object = await readCalendarObject(uid);
    expect(object).toContain("DTSTART;TZID=Europe/Berlin:20261018T090000");
    expect(object).toContain("BEGIN:VTIMEZONE");
    expect(object).toContain("TZID:Europe/Berlin");

    await expect(editor).toHaveCount(0);
    await expect(page.locator("calendar-month-view .event-chip", { hasText: summary })).toHaveCount(2);
    const listed = await page.request.get("/calendar/events?start=2026-10-17T00:00:00Z&end=2026-10-27T00:00:00Z&instances=1");
    expect(listed.ok()).toBe(true);
    const { events } = await listed.json() as { events: { summary: string; start: string }[] };
    expect(events.filter(event => event.summary === summary).map(event => event.start)).toEqual([
      "2026-10-18T07:00:00Z", "2026-10-25T08:00:00Z",
    ]);
  });
});

test("the editor previews and converts a legacy UTC series", async ({ page }) => {
  const summary = `E2E Convert UTC ${run}`;
  const uid = `e2e-convert-utc-${run}`;
  await seedEvent({
    uid, summary, dtstart: "20261018T070000Z", dtend: "20261018T080000Z", rrule: "FREQ=WEEKLY;COUNT=3",
  });
  await login(page);
  await page.goto("/#/calendar/month/2026-10");
  const chips = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chips.first()).toBeVisible();
  await chips.first().click();
  await page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true }).click();
  await page.locator("calendar-page event-panel").getByRole("button", { name: "Edit entire series", exact: true }).click();

  const editor = page.locator("calendar-event-editor");
  await editor.getByRole("button", { name: "Convert to local time", exact: true }).click();
  // The dialog's own fields: the editor beneath it has a Start Time too. They
  // are slotted into the modal, so they are found by their block, not under
  // the <dialog> in its shadow root.
  const conversion = editor.locator(".zone-conversion");
  await conversion.getByLabel("Time zone for this series", { exact: true }).fill("Europe/Berlin");
  await conversion.getByLabel("Start Time", { exact: true }).fill("09:00");
  await editor.getByRole("button", { name: "Preview conversion", exact: true }).click();
  await expect(conversion.getByRole("heading", { name: "Converted schedule" })).toBeVisible();
  expect(await readCalendarObject(uid)).toContain("DTSTART:20261018T070000Z");
  const saved = page.waitForResponse(response =>
    response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/convert-time-zone"));
  await editor.getByRole("button", { name: "Convert series", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(editor).toHaveCount(0);
  expect(await readCalendarObject(uid)).toContain("DTSTART;TZID=Europe/Berlin:20261018T090000");
});

test("an attendee answers one occurrence from the calendar", async ({ page }) => {
  const summary = `E2E recurring invitation ${run}`;
  const uid = `e2e-recurring-invitation-${run}`;
  const today = new Date();
  const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 7, 12));
  const second = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 14, 12));
  const icsTime = (date: Date) => date.toISOString().replace(/[-:]|\.000/g, "");
  await seedEvent({
    uid, summary, rrule: "FREQ=WEEKLY;COUNT=2", dtstart: icsTime(first), dtend: icsTime(new Date(first.getTime() + 3_600_000)),
    organizer: "grace@example.org", attendees: [USER.address],
  });
  await login(page);
  await page.goto(`/#/calendar/month/${first.toISOString().slice(0, 7)}`);
  const occurrences = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(occurrences).toHaveCount(2);
  await occurrences.nth(1).click();
  const preview = page.locator("calendar-page event-panel");
  await preview.getByRole("button", { name: "Maybe", exact: true }).click();

  const chooseScope = page.locator("calendar-page ui-confirm");
  await expect(chooseScope.getByRole("dialog", { name: "Your answer" })).toBeVisible();
  await expect(chooseScope.getByRole("button", { name: "Answer entire series", exact: true })).toBeVisible();
  const submitted = page.waitForResponse(response =>
    response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/respond"));
  await chooseScope.getByRole("button", { name: "Answer this occurrence", exact: true }).click();
  const response = await submitted;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({ status: "tentative", recurrenceId: second.toISOString().replace(".000", "") });

  const object = await readCalendarObject(uid);
  expect(object).toContain(`RECURRENCE-ID:${icsTime(second)}`);
  const events = object!.split("BEGIN:VEVENT").slice(1);
  expect(events.find(event => event.includes("RRULE:"))).toContain("PARTSTAT=NEEDS-ACTION");
  expect(events.find(event => event.includes("RECURRENCE-ID:"))).toContain("PARTSTAT=TENTATIVE");
});

test("a personal series can delete this and following occurrences", async ({ page }) => {
  const summary = `E2E Range Delete ${run}`;
  const uid = `e2e-range-delete-${run}`;
  await seedEvent({ uid, summary, dtstart: "20260601", dtend: "20260602", rrule: "FREQ=WEEKLY;COUNT=4" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");

  const chips = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await expect(chips).toHaveCount(4);
  await chips.nth(2).click();
  await page.locator("calendar-page event-panel alps-icon-btn.delete-btn").filter({ visible: true }).click();
  const dialog = page.locator("calendar-page ui-confirm");
  const saved = page.waitForResponse(response => {
    const request = new URL(response.url());
    return response.request().method() === "DELETE" && request.pathname.startsWith("/calendar/events/");
  });
  await dialog.getByRole("button", { name: "Delete this and following occurrences", exact: true }).click();
  const response = await saved;
  expect(response.ok()).toBe(true);
  expect(new URL(response.url()).searchParams.get("recurrenceId")).toBe("2026-06-15");
  expect(new URL(response.url()).searchParams.get("following")).toBe("1");
  await expect(chips).toHaveCount(2);
  const object = await readCalendarObject(uid);
  expect(object).toMatch(/RECURRENCE-ID;[^:\r\n]*RANGE=THISANDFUTURE[^:\r\n]*:20260615/);
  expect(object).toContain("STATUS:CANCELLED");
});

test("a seeded contact is listed", async ({ page }) => {
  const name = `Ada E2E ${run}`;
  await seedContact({ uid: `e2e-ada-${run}`, name, email: `ada.${run}@example.test` });
  await login(page);

  await page.goto("/#/contacts");
  await expect(page.locator("alps-contacts-list .contact-item", { hasText: name })).toBeVisible({ timeout: 15_000 });
});

test("a card's categories and star show in the sidebar and the list", async ({ page }) => {
  // The listing asked the CardDAV server for four properties only, and a
  // server that answers with just those, as this one does, gave every card
  // without its categories: the sidebar listed none, and Favorites counted 0.
  const name = `Hopper E2E ${run}`;
  const category = `Navy E2E ${run}`;
  await seedContact({
    uid: `e2e-hopper-${run}`,
    name,
    email: `hopper.${run}@example.test`,
    lines: [`CATEGORIES:${category},Favorites`],
  });
  await login(page);
  await page.goto("/#/contacts");

  const sidebar = page.locator("alps-contacts-categories");
  const navy = sidebar.locator(".category-item", { hasText: category });
  await expect(navy).toBeVisible({ timeout: 15_000 });
  await expect(navy.locator(".category-badge")).toHaveText("1");
  await expect(sidebar.locator(".category-item", { hasText: "Favorites" }).locator(".category-badge")).toHaveText("1");

  await navy.getByRole("button", { name: category, exact: true }).click();
  const row = page.locator("alps-contacts-list .contact-item", { hasText: name });
  await expect(row).toBeVisible();
  await expect(row.locator(".star-btn")).toHaveClass(/\bstarred\b/);
});

test("deleting a contact already deleted elsewhere succeeds", async ({ page }) => {
  // Deleted on another device, or in another tab, while this page still
  // lists it. The CardDAV server answers 404, which alps passed on as 500:
  // the page said "1 of 1 contact could not be deleted."
  const name = `Babbage E2E ${run}`;
  const uid = `e2e-babbage-${run}`;
  await seedContact({ uid, name, email: `babbage.${run}@example.test` });
  await login(page);
  await page.goto("/#/contacts");
  const row = page.locator("alps-contacts-list .contact-item", { hasText: name });
  // Removed once the card has been read: a card gone before its read is a
  // contact the page learns has gone, the test after this one.
  const read = page.waitForResponse((r) => isCardRead(r.request().method(), r.url()));
  await row.click();
  await expect(page.locator("alps-contact-view")).toContainText(name);
  expect((await read).status()).toBe(200);

  await removeContact(uid);
  await page.locator('alps-contact-view alps-icon-btn[title="Delete"]').click();
  const deleted = page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().includes("/contacts/"));
  await page.locator("contacts-page ui-confirm").getByRole("button", { name: "Delete", exact: true }).click();

  expect((await deleted).status()).toBe(200);
  await expect(row).toHaveCount(0, { timeout: 15_000 });
});

test("a contact deleted elsewhere before its card is read closes, and says so", async ({ page }) => {
  // The list still has it, so it opens from the list's copy, and the read of
  // the whole card finds it gone. That read answered 500: the page logged an
  // error and went on showing a contact that no longer exists.
  allowConsoleErrors(page, /status of 404/);
  const name = `Hopper E2E ${run}`;
  const uid = `e2e-hopper-${run}`;
  await seedContact({ uid, name, email: `hopper.${run}@example.test` });
  await login(page);
  await page.goto("/#/contacts");
  let release!: () => void;
  const removed = new Promise<void>((resolve) => { release = resolve; });
  await page.route((url) => /^\/contacts\/[^/]+$/.test(url.pathname), async (route) => {
    if (!isCardRead(route.request().method(), route.request().url())) return route.fallback();
    await removed;
    await route.continue();
  });
  const row = page.locator("alps-contacts-list .contact-item", { hasText: name });
  await row.click();
  await expect(page.locator("alps-contact-view")).toContainText(name);

  await removeContact(uid);
  release();
  await expect(toast(page, "This contact was deleted on another device.")).toBeVisible();
  await expect(page.locator("alps-contact-view")).not.toContainText(name);
  await expect(row).toHaveCount(0);
});

test("an event deleted elsewhere while it is being edited says so when saved", async ({ page }) => {
  // The editor saves over the event it opened. Deleted on another device
  // meanwhile, the save answered 500: the page said it could not save, and
  // logged the failure.
  allowConsoleErrors(page, /status of 404/);
  const uid = `e2e-retro-${run}`;
  const summary = `E2E Retro ${run}`;
  await seedEvent({ uid, summary, dtstart: "20260617T090000Z", dtend: "20260617T100000Z" });
  await login(page);
  await page.goto("/#/calendar/month/2026-06");
  const chip = page.locator("calendar-month-view .event-chip", { hasText: summary });
  await chip.click();
  await page.locator("calendar-page event-panel alps-icon-btn.edit-btn").filter({ visible: true }).first().click();
  const modal = page.locator("calendar-page calendar-event-editor");
  const location = modal.getByLabel("Location", { exact: true });
  await location.fill("Room 4");

  await removeCalendarObject(uid);
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await expect(toast(page, "This event was deleted on another device.")).toBeVisible();
  // The editor stays, with what was typed, and the calendar is read again.
  await expect(location).toHaveValue("Room 4");
  await expect(chip).toHaveCount(0);
});

test("an Apple birthday without a year stays without one through an edit", async ({ page }) => {
  // Apple's apps write a birthday entered without a year as one in 1604 and
  // name that year in a parameter. The card showed the year 1604, the
  // editor's date field was empty, and any save wrote the date back without
  // the parameter, so Apple's apps showed 1604 too.
  const name = `Lovelace E2E ${run}`;
  const uid = `e2e-lovelace-${run}`;
  await seedContact({ uid, name, email: `lovelace.${run}@example.test`, lines: ["BDAY;X-APPLE-OMIT-YEAR=1604:1604-12-10"] });
  await login(page);
  await page.goto("/#/contacts");
  await page.locator("alps-contacts-list .contact-item", { hasText: name }).click();
  const view = page.locator("alps-contact-view");
  await expect(view).toContainText(/12-10|12\/10|10\.12\./);
  await expect(view).not.toContainText("1604");

  await view.locator('alps-icon-btn[title="Edit Contact"]').click();
  const birthday = view.getByRole("group", { name: "Birthday" });
  await expect(birthday.getByRole("combobox", { name: "Day" })).toHaveValue("10");
  await expect(birthday.getByRole("combobox", { name: "Month" })).toHaveValue("12");
  await expect(birthday.getByRole("textbox", { name: "Year" })).toHaveValue("");

  // Another field's edit saves the card, birthday and all.
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && /\/contacts\/.+\/edit/.test(r.url()));
  await view.getByPlaceholder("Notes").fill("Wrote the first program");
  await view.locator("alps-button.save").click();
  expect((await saved).status()).toBe(200);
  const card = (await readContact(uid)) ?? "";
  expect(card).toContain("Wrote the first program");
  expect(card).toMatch(/^BDAY;X-APPLE-OMIT-YEAR=1604:1604-12-10\r?$/m);
});

test("a star given while editing a contact stays through the edit's save", async ({ page }) => {
  // The editor's form held the categories it was opened with and sent them
  // back on every save, so the save after a star took it away. While the
  // editor is open the star is the list's: its toolbar holds the form's
  // heading.
  const name = `Hopper Star E2E ${run}`;
  const uid = `e2e-hopper-star-${run}`;
  await seedContact({ uid, name, email: `hopper.star.${run}@example.test`, lines: ["CATEGORIES:Navy"] });
  await login(page);
  await page.goto("/#/contacts");
  await page.locator("alps-contacts-list .contact-item", { hasText: name }).click();
  const view = page.locator("alps-contact-view");
  await expect(view).toContainText(name);
  await view.locator('alps-icon-btn[title="Edit Contact"]').click();

  const starred = page.waitForResponse((r) => r.request().method() === "POST" && /\/contacts\/.+\/categories/.test(r.url()));
  await page.locator("alps-contacts-list .contact-item", { hasText: name }).locator(".star-btn").click();
  expect((await starred).status()).toBe(200);
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && /\/contacts\/.+\/edit/.test(r.url()));
  await view.locator('input[placeholder="Nickname"]').fill("Amazing Grace");
  await view.locator("alps-button.save").click();
  expect((await saved).status()).toBe(200);

  const card = (await readContact(uid)) ?? "";
  expect(card).toContain("NICKNAME:Amazing Grace");
  expect(card).toMatch(/^CATEGORIES:Navy\b.*\bFavorites\r?$/m);
});

test("contacts feed the composer's recipient autocomplete", async ({ page }) => {
  // The composer's To field asks the `composer:suggest` hook, which only the
  // carddav plugin answers. This is that wiring, end to end.
  const email = `grace.${run}@example.test`;
  await seedContact({ uid: `e2e-grace-${run}`, name: `Grace E2E ${run}`, email });
  await login(page);
  // Confirm the seed landed before asking the composer about it — suggestions
  // are a server-side `query=` lookup, so a missing card would look like a
  // broken dropdown rather than a missing fixture.
  await page.goto("/#/contacts");
  await expect(page.locator("alps-contacts-list .contact-item", { hasText: email })).toBeVisible({ timeout: 15_000 });

  await page.goto("/#/mailbox/INBOX");
  // The button inside carries no accessible name of its own, so it is found
  // by the component that draws it.
  await page.locator("alps-folder-list alps-create-button").click();
  const to = page.locator("alps-floating-composer alps-address-input").first();
  await to.locator("input").fill("grace");
  await expect(to.locator(".suggestions-dropdown")).toContainText(email, { timeout: 10_000 });
});

test("creating an invitation reports SMTP acceptance", async ({ page }) => {
  const summary = `E2E Mail Submission ${run}`;
  const guest = `guest-${run}@far.example`;
  const now = new Date();
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 15)).toISOString().slice(0, 10);
  await login(page);
  await page.goto(`/#/calendar/month/${day.slice(0, 7)}`);
  await page.locator("calendar-page").getByRole("button", { name: "Add Event", exact: true }).click();
  const editor = page.locator("calendar-event-editor");
  await editor.getByLabel("Summary", { exact: true }).fill(summary);
  await editor.getByLabel("All Day").check();
  await editor.getByLabel("Start Date", { exact: true }).fill(day);
  await editor.getByLabel("End Date", { exact: true }).fill(day);
  const address = editor.locator("alps-address-input.guests input");
  await address.fill(guest);
  await address.press("Enter");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(toast(page, "The mail server accepted the calendar email submission.")).toBeVisible({ timeout: 8_000 });
  await waitForSent(message => message.recipients.includes(guest) && calendarPart(message.data)?.method === "REQUEST");
});

test("the invitation inbox counts requests, shows conflicts and files the answer in the chosen calendar", async ({ page }) => {
  // In the future, or alps reads it as over and offers no answers at all.
  const now = new Date();
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 15, 14));
  const ymd = day.toISOString().slice(0, 10).replace(/-/g, "");
  const month = day.toISOString().slice(0, 7);
  const uid = `e2e-invite-${run}`;
  const summary = `E2E Invitation ${run}`;
  const organizer = "boss@far.example";
  const conflict = `E2E Appointment ${run}`;
  const destination = `E2E Trips ${run}`;
  let inboxReads = 0;
  await page.route('**/calendar/invitation-inbox', async route => {
    inboxReads++;
    await route.continue();
  });
  let invitationWrites = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && /^\/calendar\/invitation\/(respond|apply)$/.test(new URL(request.url()).pathname)) invitationWrites++;
  });
  await seedEvent({ uid: `${uid}-conflict`, summary: conflict, dtstart: `${ymd}T143000Z`, dtend: `${ymd}T153000Z` });

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//e2e//EN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    "SEQUENCE:2",
    "DTSTAMP:20260101T000000Z",
    `DTSTART:${ymd}T140000Z`,
    `DTEND:${ymd}T150000Z`,
    `SUMMARY:${summary}`,
    `ORGANIZER:mailto:${organizer}`,
    `ATTENDEE;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${USER.address}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

  const boundary = `e2eboundary${run}`;
  const raw = [
    `From: ${organizer}`,
    `To: ${USER.address}`,
    `Subject: ${summary}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${uid}@far.example>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Please join us.",
    `--${boundary}`,
    "Content-Type: text/calendar; method=REQUEST; charset=utf-8",
    'Content-Disposition: attachment; filename="invite.ics"',
    "",
    ics,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const superseded = `Superseded ${summary}`;
  await deliver({ subject: superseded, raw: raw.replaceAll(summary, superseded)
    .replace(`Message-ID: <${uid}@far.example>`, `Message-ID: <old-${uid}@far.example>`)
    .replace("SEQUENCE:2", "SEQUENCE:1") });
  await deliver({ subject: summary, raw });

  await login(page);
  expect(inboxReads).toBe(0);
  await page.goto(`/#/calendar/month/${month}`);
  // The pill is an alps-button; its name and state are on the button inside.
  const launcher = page.locator("calendar-page .invitations-pill button");
  await expect(launcher).toHaveAccessibleName("1 pending invitation");
  await expect(launcher).toHaveAccessibleDescription("Invitations");
  await expect(page.locator("calendar-page .invitations-pill .invitation-count")).toHaveText("1");
  expect(inboxReads).toBe(1);
  await page.locator('calendar-page alps-icon-btn[title="Add Calendar"]').click();
  const prompt = page.locator("calendar-page ui-prompt");
  await prompt.locator("input").fill(destination);
  const made = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/calendar/calendars");
  await prompt.getByRole("button", { name: "Save", exact: true }).click();
  const calendar = await made;
  expect(calendar.ok()).toBe(true);
  const { path: destinationPath } = await calendar.json();
  // The pill lists what waits for an answer, each a link to its message.
  await launcher.click();
  const list = page.locator("calendar-page .invitations-popup");
  const latest = list.locator("a.invitation-item", { hasText: summary });
  await expect(latest).toBeVisible({ timeout: 15_000 });
  await expect(list.getByText("Updating…")).toBeHidden();
  await expect(list.getByText(superseded)).toHaveCount(0);
  const readsBeforeReader = inboxReads;
  await latest.click();
  const readerBanner = page.locator("calendar-invitation-banner");
  await expect(readerBanner.getByText(`Conflicts with ${conflict}`)).toBeVisible();
  await expect(readerBanner.getByRole("button", { name: "Accept" })).toBeVisible();
  expect(inboxReads).toBe(readsBeforeReader);

  // The invitation inbox answers it too.
  await page.goto("/#/calendar/invitations");
  const inbox = page.locator("calendar-invitations-page");
  const row = inbox.getByRole("listitem").filter({ has: page.getByRole("link", { name: summary, exact: true }) });
  const review = row.getByText("Review invitation", { exact: true });
  await expect(review).toBeVisible();
  await expect(inbox.getByRole("status")).toContainText("1 pending invitation");
  await review.press("Enter");
  const banner = row.locator("calendar-invitation-banner");
  await expect(banner.getByText(`Conflicts with ${conflict}`)).toBeVisible();
  const picker = banner.getByRole("combobox", { name: "Calendar" });
  await picker.selectOption({ label: destination });
  await expect(picker).toHaveValue(destinationPath);
  expect(invitationWrites).toBe(0);
  const accept = banner.getByRole("button", { name: "Accept" });
  await accept.click();
  await expect(inbox.getByRole("status")).toContainText("Saved to your calendar, and your answer was sent to the organizer.");
  await expect(inbox.getByRole("status")).toContainText("No pending invitations.");
  expect(invitationWrites).toBe(1);

  // The answer that left: an iTIP REPLY to the organizer, accepting this UID.
  const reply = await waitForSent((m) => {
    const part = calendarPart(m.data);
    return !!part && m.recipients.includes(organizer) && part.ics.includes(`UID:${uid}`);
  });
  const part = calendarPart(reply.data)!;
  expect(part.method).toBe("REPLY");
  expect(part.ics).toContain("METHOD:REPLY");
  expect(part.ics).toMatch(new RegExp(`ATTENDEE[^\\r\\n]*PARTSTAT=ACCEPTED[^\\r\\n]*:mailto:${USER.address}`, "i"));

  // And the event it filed, read back from the calendar server.
  const readsAfterAnswer = inboxReads;
  const events = page.waitForResponse((r) => new URL(r.url()).pathname === "/calendar/events");
  await page.goto(`/#/calendar/month/${month}`);
  // None left to answer: no pill, and Invitations in the menu says none wait.
  await expect(launcher).toHaveCount(0);
  await page.locator("calendar-page .toolbar-menu-btn").click();
  const invitations = page.locator("calendar-page .toolbar-menu").getByRole("button", { name: "Invitations", exact: true });
  await invitations.click();
  await expect(page.locator("calendar-page .toolbar-menu").getByRole("status")).toHaveText("No pending invitations.");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  expect(inboxReads).toBe(readsAfterAnswer);
  await expect(page.locator("calendar-month-view .event-chip", { hasText: summary })).toBeVisible({ timeout: 15_000 });
  const result = await (await events).json();
  const filed = result.events.filter((event: { summary: string }) => event.summary === summary);
  expect(filed).toEqual([
    expect.objectContaining({ calendarPath: destinationPath }),
  ]);

  const updated = `${summary} updated`;
  await deliver({ subject: updated, raw: raw.replaceAll(summary, updated)
    .replace(`Message-ID: <${uid}@far.example>`, `Message-ID: <updated-${uid}@far.example>`)
    .replace("SEQUENCE:2", "SEQUENCE:3") });
  await page.locator('calendar-page alps-icon-btn[title="Refresh"]').click();
  await expect(launcher).toHaveAccessibleName("1 pending invitation");
  await launcher.click();
  await expect(list.locator("a.invitation-item", { hasText: updated })).toContainText("Updated invitation");
  await page.keyboard.press("Escape");
  await page.goto("/#/calendar/invitations");
  const updateRow = inbox.getByRole("listitem").filter({ has: page.getByRole("link", { name: updated, exact: true }) });
  await updateRow.getByText("Review invitation", { exact: true }).press("Enter");
  const update = updateRow.locator("calendar-invitation-banner");
  await expect(update.getByText(`Conflicts with ${conflict}`)).toBeVisible();
  await expect(update.getByRole("combobox", { name: "Calendar" })).toHaveCount(0);
  expect(invitationWrites).toBe(1);
  const applied = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/calendar/invitation/apply");
  await update.getByRole("button", { name: "Update calendar" }).click();
  await expect(inbox.getByRole("status")).toContainText("Your calendar has been updated.");
  expect(invitationWrites).toBe(2);
  expect((await (await applied).json()).path).toBe(filed[0].path);
});
