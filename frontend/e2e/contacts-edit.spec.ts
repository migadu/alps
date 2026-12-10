// Editing a contact, through the real stack.
//
// Opening a contact shows the list's copy of it at once and reads the whole
// card. This stack's CardDAV server answers the listing with only the
// properties asked for, as RFC 6352 allows, so that copy holds no note, URL,
// birthday or address: Edit pressed before the read answered filled the
// form from it, and the first save wrote the card back without them.

import { allowConsoleErrors, expect, login, readContact, removeContact, resetDav, seedContact, test, toast } from "./fixtures";

const run = Date.now();

test.afterEach(async () => {
  await resetDav();
});

test("a contact deleted elsewhere keeps the typed form until it is discarded, without another save", async ({ page }) => {
  const uid = `e2e-gone-edit-${run}`;
  const name = `Deleted edit ${run}`;
  await seedContact({ uid, name, email: `deleted.edit.${run}@example.test` });
  await login(page);
  await page.goto("/#/contacts");
  const row = page.locator("alps-contacts-list .contact-item", { hasText: name });
  const read = page.waitForResponse(r => r.request().method() === "GET" && /\/contacts\/[^/?]+$/.test(new URL(r.url()).pathname));
  await row.click();
  expect((await read).status()).toBe(200);
  const view = page.locator("alps-contact-view");
  await view.locator('alps-icon-btn[title="Edit Contact"]').click();
  const nickname = view.locator('input[placeholder="Nickname"]');
  await expect(nickname).toBeVisible();
  await removeContact(uid);
  allowConsoleErrors(page, /Failed to load resource: the server responded with a status of 404/);
  const edits: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/contacts\/.+\/edit$/.test(new URL(request.url()).pathname)) edits.push(request.url());
  });
  const refused = page.waitForResponse(r => r.request().method() === "POST" && /\/contacts\/.+\/edit$/.test(new URL(r.url()).pathname));
  await nickname.fill("Keep this local draft");
  await view.locator("alps-button.save").click();
  expect((await refused).status()).toBe(404);
  await expect(toast(page, /What you typed is still in the form/)).toBeVisible();
  await expect(nickname).toHaveValue("Keep this local draft");
  await expect(row).toHaveCount(0);

  // Save again sends nothing once the server has said the card is gone, and
  // Cancel asks before it lets the typed form go.
  await nickname.fill("Keep this newer local draft");
  await view.locator("alps-button.save").click();
  await view.locator("alps-button.cancel").click();
  await view.locator("ui-confirm").getByRole("button", { name: "Discard", exact: true }).click();
  await expect(nickname).toHaveCount(0);
  await expect(view).toContainText("Select a contact to view details");
  await expect(page).toHaveURL(/#\/contacts\/all$/);
  expect(edits).toHaveLength(1);
  expect(await readContact(uid)).toBeNull();
});

test("an edit started before the card is read keeps the card's other fields", async ({ page }) => {
  const name = `Hopper E2E ${run}`;
  const uid = `e2e-hopper-${run}`;
  await seedContact({
    uid,
    name,
    email: `hopper.${run}@example.test`,
    lines: ["NOTE:Wrote the first compiler", "URL:https://navy.example", "BDAY:1906-12-09", "ADR;TYPE=HOME:;;1 Main St;Springfield;IL;62701;USA"],
  });
  await login(page);

  // The read of the open card is held until Edit has been pressed.
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/contacts\/[^/?]+$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await held;
    await route.continue();
  });

  await page.goto("/#/contacts");
  await page.locator("alps-contacts-list .contact-item", { hasText: name }).click();
  const view = page.locator("alps-contact-view");
  await view.locator('alps-icon-btn[title="Edit Contact"]').click();
  release();

  const saved = page.waitForResponse((r) => r.request().method() === "POST" && /\/contacts\/.+\/edit/.test(r.url()));
  await view.locator('input[placeholder="Nickname"]').fill("Amazing Grace");
  await view.locator("alps-button.save").click();
  expect((await saved).status()).toBe(200);

  const card = (await readContact(uid)) ?? "";
  expect(card).toContain("NICKNAME:Amazing Grace");
  expect(card).toContain("NOTE:Wrote the first compiler");
  expect(card).toContain("URL:https://navy.example");
  expect(card).toContain("BDAY:1906-12-09");
  expect(card).toMatch(/^ADR/m);
});

test("a new contact is written on Save, beside a card with its address", async ({ page }) => {
  // A create of an address another card held answered with that card, and
  // the new contact's later saves edited it without a version.
  const address = `ada.${run}@example.test`;
  const uid = `e2e-ada-${run}`;
  await seedContact({ uid, name: `Ada Known ${run}`, email: address });
  await login(page);
  const creates: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/contacts\/create$/.test(new URL(request.url()).pathname)) creates.push(request.url());
  });

  await page.goto("/#/contacts");
  await page.locator("alps-contacts-categories alps-create-button").click();
  const view = page.locator("alps-contact-view");
  await expect(view.locator(".heading")).toHaveText("New Contact");
  await view.locator('input[placeholder="Email"]').fill(address);
  await view.locator('input[placeholder="Name"]').fill(`Ada New ${run}`);
  // Nothing is written, and the list shows nothing, until Save.
  await expect(page.locator("alps-contacts-list .contact-item", { hasText: `Ada New ${run}` })).toHaveCount(0);
  expect(creates).toHaveLength(0);

  const created = page.waitForResponse((r) => r.request().method() === "POST" && /\/contacts\/create$/.test(new URL(r.url()).pathname));
  await view.locator("alps-button.save").click();
  expect((await created).status()).toBe(200);
  await expect(view.locator('input[placeholder="Name"]')).toHaveCount(0);
  await expect(view).toContainText(`Ada New ${run}`);
  await expect(page.locator("alps-contacts-list .contact-item", { hasText: `Ada New ${run}` })).toBeVisible();
  expect(creates).toHaveLength(1);
  expect(await readContact(uid)).toContain(`FN:Ada Known ${run}`);
});

// The address was edited as one line, split back into its parts only while
// it kept its shape: a part emptied made the whole line the street, and the
// post office box, which the line left out, was lost.
test("an address is edited part by part, and keeps the parts not edited", async ({ page }) => {
  const name = `Hopper Address E2E ${run}`;
  const uid = `e2e-hopper-address-${run}`;
  await seedContact({
    uid,
    name,
    email: `hopper.address.${run}@example.test`,
    lines: ["ADR;TYPE=WORK:PO Box 7;Floor 3;1 Main St;Springfield;IL;62701;USA"],
  });
  await login(page);
  await page.goto("/#/contacts");
  await page.locator("alps-contacts-list .contact-item", { hasText: name }).click();
  const view = page.locator("alps-contact-view");
  const address = view.locator(".detail-group").filter({ has: page.locator(".group-label", { hasText: /^Address$/ }) });
  // Every part, one to a line.
  await expect
    .poll(() => address.locator(".group-value").innerText().catch(() => ""))
    .toBe("1 Main St\nFloor 3\nPO Box 7\nSpringfield\nIL\n62701\nUSA");

  await view.locator('alps-icon-btn[title="Edit Contact"]').click();
  await expect(view.locator('input[placeholder="PO box"]')).toHaveValue("PO Box 7");
  await view.locator('input[placeholder="State or region"]').fill("");
  await view.locator('input[placeholder="City"]').fill("Evanston");
  await view.locator("alps-button.save").click();

  await expect
    .poll(async () => ((await readContact(uid)) ?? "").match(/^ADR.*$/m)?.[0])
    .toBe("ADR;TYPE=WORK:PO Box 7;Floor 3;1 Main St;Evanston;;62701;USA");
});
