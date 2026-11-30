import { expect, login, removeCalendarObject, seedEvent, test, USER } from "./fixtures";

test("a calendar organizer confirms resending to one named guest", async ({ page }) => {
  const uid = `resend-${Date.now()}`;
  const title = `Resend invitation ${uid}`;
  const intended = "requested-guest@example.test";
  const other = "other-guest@example.test";
  await seedEvent({ uid, summary: title, dtstart: "20990616T090000Z", dtend: "20990616T100000Z", organizer: USER.address, attendees: [intended, other] });
  try {
    // The CalDAV integration test verifies which guests the server can resend to.
    await page.route(/\/calendar\/events\?/, async route => {
      const response = await route.fetch();
      const listing = await response.json();
      for (const event of listing.events ?? []) {
        if (event.uid !== uid) continue;
        for (const attendee of event.attendees ?? []) {
          if (attendee.email === intended) {
            attendee.canResend = true;
            attendee.status = "declined";
          }
        }
      }
      await route.fulfill({ response, json: listing });
    });
    const responses: Array<{ recipient: string; etag: string }> = [];
    await page.route(/\/calendar\/events\/[^/]+\/resend$/, async route => {
      responses.push(route.request().postDataJSON());
      await route.fulfill({ json: {} });
    });
    await login(page);
    await page.goto("/#/calendar/month/2099-06");
    const month = page.locator("calendar-month-view");
    const chip = month.locator(".event-chip", { hasText: title });
    const preview = month.locator("calendar-event-preview").filter({ visible: true });
    await chip.click();
    await expect(preview.getByText("Declined", { exact: true })).toBeVisible();
    await expect(preview.getByRole("button", { name: `Resend invitation to ${other}` })).toHaveCount(0);
    await preview.getByRole("button", { name: `Resend invitation to ${intended}` }).click();
    const confirm = page.getByRole("dialog", { name: "Resend invitation" });
    const confirmation = page.locator("ui-confirm");
    await expect(confirm).toBeVisible();
    await expect(confirmation).toContainText(intended);
    expect(responses).toHaveLength(0);
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(confirm).toHaveCount(0);
    expect(responses).toHaveLength(0);

    await chip.click();
    await preview.getByRole("button", { name: `Resend invitation to ${intended}` }).click();
    await confirmation.getByRole("button", { name: "Resend invitation", exact: true }).click();
    await expect.poll(() => responses.length).toBe(1);
    expect(responses[0]).toEqual({ recipient: intended, etag: expect.any(String) });
    expect(responses[0].etag).not.toBe("");
  } finally {
    await removeCalendarObject(uid);
  }
});
