// Composing and sending.
//
// The composer is the only place in the application where a user creates
// state that does not exist on the server yet, and the send path has three
// moving parts no screenshot shows: a Send button gated on what the composer
// holds, a five-second undo window before the request is made at all, and a
// window that closes only once the server has answered. Every one of their
// failure modes looks the same from the outside — nothing happens — which is
// exactly what the console-error guard in the fixtures exists to catch.
//
// Every send here is addressed to the account's OWN address. The SMTP server
// records what was submitted and delivers it back, so a send is observable
// three ways: as the bytes that left, as the copy filed in Sent, and as mail
// arriving in the inbox.

import type { Locator, Page } from "@playwright/test";
import { expect, login, resetDav, resetSettings, test, toast, USER, waitForSent, type SentMessage } from "./fixtures";

/** The floating composer window. These tests keep at most one open. */
const composerOf = (page: Page) => page.locator("alps-floating-composer");

/**
 * The composer's footer buttons, by the words on them.
 *
 * `alps-button` renders a real `<button>`, and that inner button — not the
 * custom element — carries the disabled state and refuses a click, so a role
 * locator is what asserts the state a user meets. Selecting on `variant`
 * would pick a button by how it is painted.
 *
 * The `.send-actions` scope is load-bearing: the discard CONFIRMATION button
 * is also labelled "Discard", so an unscoped lookup is ambiguous the moment
 * that dialog is open. `exact` keeps "Send" from ever matching a longer label
 * that merely contains the word.
 */
const sendButton = (composer: Locator) =>
  composer.locator(".send-actions").getByRole("button", { name: "Send", exact: true });

const discardButton = (composer: Locator) =>
  composer.locator(".send-actions").getByRole("button", { name: "Discard", exact: true });

/** The destructive button in the "Discard Draft?" dialog — scoped to the dialog. */
const confirmDiscardButton = (composer: Locator) =>
  composer.locator("ui-confirm").getByRole("button", { name: "Discard", exact: true });

/** The toast that holds a send back for its undo window (`composer.sending`). */
const sendingToast = (page: Page) => toast(page, "Message is being sent");

/** The recipient pills of the composer, one per committed address. */
const pills = (composer: Locator) => composer.locator("alps-address-input .pill");

async function openComposer(page: Page): Promise<Locator> {
  await page.locator("alps-folder-list alps-create-button").click();
  const composer = composerOf(page);
  await expect(composer.locator(".window-frame")).toBeVisible();
  return composer;
}

/**
 * Types an address and commits it to a pill. Text left uncommitted in the input
 * is not a recipient, so the pill — not the typing — is the state that matters.
 */
async function addRecipient(composer: Locator, address: string): Promise<void> {
  const input = composer.locator("alps-address-input input").first();
  await input.fill(address);
  await input.press("Enter");
  await expect(pills(composer)).toContainText([address]);
}

/** Fills the subject and the rich-text body (the default compose format). */
async function fillMessage(composer: Locator, subject: string, body: string): Promise<void> {
  await composer.getByPlaceholder("Subject").fill(subject);
  const editor = composer.locator(".ProseMirror");
  await editor.click();
  await editor.pressSequentially(body);
  await expect(editor).toContainText(body);
}

/**
 * Sends and then skips the undo grace period: dismissing the toast means "send
 * now", not "cancel". A user who does nothing gets the same send five seconds
 * later; waiting it out would just make every test five seconds longer.
 */
async function sendNow(page: Page, composer: Locator): Promise<void> {
  await sendButton(composer).click();
  await expect(sendingToast(page)).toBeVisible();
  await sendingToast(page).locator(".dismiss-btn").click();
}

/** A header of a submitted message, unfolded, or null when it is absent. */
function header(message: SentMessage, name: string): string | null {
  const head = message.data.split(/\r?\n\r?\n/, 1)[0].replace(/\r?\n[ \t]+/g, " ");
  const line = head.split(/\r?\n/).find((l) => l.toLowerCase().startsWith(`${name.toLowerCase()}:`));
  return line === undefined ? null : line.slice(name.length + 1).trim();
}

/** The submission that carries `subject`, waited for. */
const sentWithSubject = (subject: string) => waitForSent((m) => header(m, "Subject") === subject, 20_000);

/**
 * Opens a folder by its EXACT name. `.folder-item` carries the displayed name
 * in `title`, and matching on that is the only safe form: filtering rows by
 * text would also match a user folder whose name merely contains it.
 */
async function openFolder(page: Page, title: string): Promise<void> {
  await page.locator(`alps-folder-list .folder-item[title="${title}"]`).click();
}

/**
 * Abandons a composer that holds content, the way a user does. Also stops the
 * three-second autosave from filing a draft into the mailbox every other spec
 * shares.
 */
async function discardDraft(composer: Locator): Promise<void> {
  await discardButton(composer).click();
  await confirmDiscardButton(composer).click();
  await expect(composer).toHaveCount(0);
}

/**
 * A test that fails with a composer still open leaves its autosave running,
 * and three seconds later that files a draft into the shared mailbox. Cleaning
 * up here rather than only on the happy path keeps one failure from leaving
 * litter behind it. Entirely best-effort: this must never turn a passing test
 * red, nor mask the real failure with one of its own.
 */
test.afterEach(async ({ page }) => {
  const composer = composerOf(page).first();
  if (!(await composer.locator(".window-frame").isVisible().catch(() => false))) return;
  // A blank composer discards without asking, so the confirmation click is
  // allowed to find nothing.
  await discardButton(composer)
    .click({ timeout: 2_000 })
    .catch(() => {});
  await confirmDiscardButton(composer)
    .click({ timeout: 2_000 })
    .catch(() => {});
});

// A sent message's recipients are saved to the address book as contacts, which
// every later spec would otherwise inherit.
test.afterAll(async () => {
  await resetDav();
});

test("the composer opens blank and the close button takes it away", async ({ page }) => {
  await login(page);
  const composer = await openComposer(page);

  // Until a subject names it, the window is titled "New Message".
  await expect(composer.locator(".header-title")).toHaveText("New Message");
  await expect(composer.getByPlaceholder("Subject")).toHaveValue("");
  await expect(pills(composer)).toHaveCount(0);
  // Nothing to send: no recipient, no body.
  await expect(sendButton(composer)).toBeDisabled();

  await composer.locator('alps-icon-btn[title="Save & close"]').click();
  await expect(composer).toHaveCount(0);
});

test("the subject names the window, and discarding asks before throwing it away", async ({ page }) => {
  const subject = `Compose discard ${Date.now()}`;
  await login(page);
  const composer = await openComposer(page);

  await composer.getByPlaceholder("Subject").fill(subject);
  // The title tracks the subject: that is how a minimized composer is told
  // apart from the other two a user is allowed to have open at once.
  await expect(composer.locator(".header-title")).toHaveText(subject);

  await discardButton(composer).click();
  // Discard deletes the saved draft outright, so it must never be a single
  // click away from typed content.
  const dialog = composer.locator("ui-confirm");
  await expect(dialog.getByText("Discard Draft?")).toBeVisible();
  await expect(dialog.getByText("Are you sure you want to discard this draft?")).toBeVisible();
  await expect(composer.locator(".window-frame")).toBeVisible();

  await confirmDiscardButton(composer).click();
  await expect(composer).toHaveCount(0);
});

test("Send stays disabled until there is a recipient", async ({ page }) => {
  const subject = `Compose no-recipient ${Date.now()}`;
  await login(page);
  const composer = await openComposer(page);
  await fillMessage(composer, subject, "A body with nobody to send it to.");

  // A subject and a body are not enough. The dangerous outcome here is not a
  // server error, it is a click that quietly does nothing at all — so assert
  // both that the control refuses and that a real click on it changes nothing.
  await expect(sendButton(composer)).toBeDisabled();
  await sendButton(composer).click({ force: true });

  // A send that had started would collapse this composer to its title bar
  // behind a spinner, hiding and locking every field, and finally close it.
  // So the end state that proves the click was refused is a composer still
  // showing what was typed and still editable — which the recipient below
  // then exercises for real, against fields a send would have disabled.
  await expect(composer.getByPlaceholder("Subject")).toBeVisible();
  await expect(composer.getByPlaceholder("Subject")).toHaveValue(subject);

  await addRecipient(composer, USER.address);
  await expect(sendButton(composer)).toBeEnabled();

  await discardDraft(composer);
});

test("sending submits the message, files it in Sent and closes the composer", async ({ page }) => {
  const subject = `Compose send ${Date.now()}`;
  const body = "Sent by the compose-send browser test.";
  await login(page);
  const composer = await openComposer(page);
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, body);

  await sendNow(page, composer);

  // The composer closes only after the server has answered. One that vanished
  // on click would take an unsent message with it, and the user would never
  // know.
  await expect(composer).toHaveCount(0, { timeout: 20_000 });

  // What actually left: from the signed-in account, to exactly the one
  // recipient, carrying the body that was typed.
  const sent = await sentWithSubject(subject);
  expect(sent.recipients).toEqual([USER.address]);
  expect(sent.from).toBe(USER.address);
  expect(header(sent, "To")).toContain(USER.address);
  expect(sent.data).toContain(body);

  await openFolder(page, "Sent");
  await expect(page.locator("alps-message-list").getByText(subject).first()).toBeVisible({ timeout: 20_000 });
});

test("a message sent to your own address comes back to the inbox", async ({ page }) => {
  const subject = `Compose loopback ${Date.now()}`;
  await login(page);
  const composer = await openComposer(page);
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, "This one goes all the way around.");

  await sendNow(page, composer);
  await expect(composer).toHaveCount(0, { timeout: 20_000 });

  // Still on the inbox. Sending to yourself is a real delivery, so the message
  // has to arrive through the inbound path — a Sent copy alone would prove
  // only that the message was filed, not that it was sent.
  await expect(page.locator("alps-message-list").getByText(subject).first()).toBeVisible({ timeout: 20_000 });
});

test("a message the autosave had stored is sent without moving the list to Drafts", async ({ page }) => {
  const subject = `Compose autosaved ${Date.now()}`;
  await login(page);
  const composer = await openComposer(page);
  await addRecipient(composer, USER.address);

  // The first autosave is what tells the composer where its draft lives.
  // Until a send, every POST of a message is a draft save.
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && new URL(response.url()).pathname === "/messages" && response.ok(),
  );
  await fillMessage(composer, subject, "Stored as a draft before it went.");
  await saved;

  // Every folder a listing is asked for from here on, by name.
  const listed: string[] = [];
  page.on("request", (request) => {
    const match = /^\/mailboxes\/([^/]+)$/.exec(new URL(request.url()).pathname);
    if (request.method() === "GET" && match) listed.push(decodeURIComponent(decodeURIComponent(match[1])));
  });

  await sendNow(page, composer);
  await expect(composer).toHaveCount(0, { timeout: 20_000 });

  // The list is still the inbox's, and the message comes back to it, as it
  // does when no draft was stored.
  await expect(page.locator("alps-message-list").getByText(subject).first()).toBeVisible({ timeout: 20_000 });
  expect(page.url()).toContain("INBOX");
  // Nothing was pointed at Drafts, so the next poll and the next refresh
  // read the inbox too.
  expect(listed).not.toContain("Drafts");
});

test("a recipient whose name holds a comma is sent to, under that name", async ({ page }) => {
  // "Lovelace, Ada" is how a company directory writes a name. A field's
  // recipients travel as one string, separated by commas, and the server
  // split it at the comma inside the quotes too: neither half was an address,
  // so the send failed, and so did every draft save.
  const subject = `Compose directory name ${Date.now()}`;
  await login(page);
  const composer = await openComposer(page);
  const input = composer.locator("alps-address-input input").first();
  for (const address of ['"Lovelace, Ada" <ada@remote.test>', USER.address]) {
    await input.fill(address);
    await input.press("Enter");
  }
  await expect(pills(composer).locator(".pill-addr")).toHaveText(["Lovelace, Ada", USER.address]);
  await fillMessage(composer, subject, "Names as the directory writes them.");

  await sendNow(page, composer);
  await expect(composer).toHaveCount(0, { timeout: 20_000 });

  const sent = await sentWithSubject(subject);
  expect(sent.recipients).toEqual(["ada@remote.test", USER.address]);
  expect(header(sent, "To")).toContain('"Lovelace, Ada" <ada@remote.test>');
});

test("Undo cancels the send and gives the composer back intact", async ({ page }) => {
  const subject = `Compose undo ${Date.now()}`;
  const body = "This one should never leave.";
  await login(page);
  const composer = await openComposer(page);
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, body);

  await sendButton(composer).click();
  await expect(sendingToast(page)).toBeVisible();
  // By NAME. The toast also carries a dismiss (X) control, and dismissing is
  // the opposite of undoing — it sends immediately instead of cancelling. A
  // selector that took "the toast's button" would send the message this test
  // exists to prove never leaves, and still look green.
  await sendingToast(page).getByRole("button", { name: "Undo", exact: true }).click();

  // The composer is minimized and locked while the undo window runs, so undo
  // is only worth anything if it hands back a window the user can still edit
  // with everything they typed still in it.
  await expect(sendingToast(page)).toHaveCount(0);
  await expect(composer.getByPlaceholder("Subject")).toBeVisible();
  await expect(composer.getByPlaceholder("Subject")).toHaveValue(subject);
  await expect(pills(composer)).toContainText([USER.address]);
  await expect(composer.locator(".ProseMirror")).toContainText(body);
  await expect(sendButton(composer)).toBeEnabled();

  await discardDraft(composer);
});

test("a maximized window minimizes while it sends, and Undo gives it back maximized", async ({ page }) => {
  const subject = `Compose maximized ${Date.now()}`;
  await login(page);
  const composer = await openComposer(page);
  await composer.locator(".expand-btn").click();
  await expect(composer).toHaveAttribute("expanded", "");
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, "Sent from a maximized window.");

  await sendButton(composer).click();
  await expect(sendingToast(page)).toBeVisible();

  // It stayed centred and modal over the page instead, empty but for its
  // spinner, and its backdrop took every click for as long as the send took.
  await expect(composer).toHaveAttribute("minimized", "");
  await expect(composer).not.toHaveAttribute("expanded", "");
  // A trial click runs every check a real one does, without moving the list
  // away from the inbox. One is that nothing covers the target, and the
  // backdrop did.
  await page.locator('alps-folder-list .folder-item[title="Drafts"]').click({ trial: true, timeout: 2_000 });

  await sendingToast(page).getByRole("button", { name: "Undo", exact: true }).click();
  await expect(composer).toHaveAttribute("expanded", "");
  await expect(composer.getByPlaceholder("Subject")).toHaveValue(subject);

  await discardDraft(composer);
});

test("sending without a subject is not silently swallowed", async ({ page }) => {
  // A message without a subject is legal mail. Whatever the composer does
  // with one, it must be visible: an enabled Send whose click does nothing
  // at all — no message, no draft, no explanation — is the failure. Here the
  // answer is to send it, and the server leaves the Subject header out.
  const body = `A message that never got a subject line ${Date.now()}.`;
  await login(page);
  const composer = await openComposer(page);
  await addRecipient(composer, USER.address);
  const editor = composer.locator(".ProseMirror");
  await editor.click();
  await editor.pressSequentially(body);
  await expect(editor).toContainText(body);

  await expect(sendButton(composer)).toBeEnabled();
  await sendNow(page, composer);
  await expect(composer).toHaveCount(0, { timeout: 20_000 });

  const sent = await waitForSent((m) => m.data.includes(body), 20_000);
  expect(sent.recipients).toEqual([USER.address]);
  expect(header(sent, "Subject")).toBeNull();
});

test("a link inserted from the toolbar is sent as a link", async ({ page }) => {
  // The popup's fields are components of their own, and what the user types
  // into them has to reach the editor; an Apply that inserts nothing looks
  // exactly like a popup that closed.
  await login(page);
  const composer = await openComposer(page);
  const subject = `Link ${Date.now()}`;
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, "See ");

  await composer.getByRole("button", { name: "Insert Link", exact: true }).click();
  await composer.locator("#linkPopup input#text").fill("the plan");
  await composer.locator("#linkPopup input#url").fill("https://plans.example/friday");
  await composer.locator("#linkPopup").getByRole("button", { name: "Apply", exact: true }).click();

  // Where the caret was, after the text typed before it.
  const editor = composer.locator(".ProseMirror");
  await expect(editor.locator("p").first()).toHaveText("See the plan");
  await expect(editor.locator('a[href="https://plans.example/friday"]')).toHaveText("the plan");

  await sendNow(page, composer);
  const sent = await sentWithSubject(subject);
  // Read from the HTML part, decoded: it is sent quoted-printable.
  expect(textPart(sent, "html")).toMatch(/<p[^>]*>See <a [^>]*href="https:\/\/plans\.example\/friday"[^>]*>the plan<\/a><\/p>/);
});

/**
 * A text part of a submission, its quoted-printable undone and its line ends
 * LF. It ends at the next boundary, and a line of the part's own can start
 * with dashes too: the signature separator does.
 */
function textPart(message: SentMessage, subtype: "plain" | "html"): string {
  const boundaries = [...message.data.matchAll(/boundary="?([^";\r\n]+)"?/gi)].map((m) => m[1]);
  const from = message.data.slice(message.data.search(new RegExp(`Content-Type:\\s*text/${subtype}`, "i")));
  const body = from.slice(from.search(/\r?\n\r?\n/)).replace(/^\r?\n\r?\n/, "");
  const end = Math.min(...boundaries.map((b) => body.indexOf(`--${b}`)).filter((i) => i >= 0));
  const decoded = body
    .slice(0, end)
    .replace(/\r?\n$/, "")
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  return Buffer.from(decoded, "latin1").toString("utf8").replace(/\r\n/g, "\n");
}

test("a plain-text message switched to HTML keeps its signature separator and its lines", async ({ page }) => {
  // The separator is dash, dash, space (RFC 3676 §4.3): a recipient's client
  // finds the signature by it, and drops what follows from a reply's quote.
  await login(page);
  const origin = { Origin: new URL(page.url()).origin, "Content-Type": "application/json" };
  await page.request.put("/settings", { headers: origin, data: { signature: "Grace\nAnalytical Engines", compose_format: "text" } });
  try {
    // A composer takes its format and signature from the settings as read: one
    // opened before the read has answered is an HTML composer with none.
    const read = page.waitForResponse((r) => new URL(r.url()).pathname === "/settings" && r.request().method() === "GET");
    await page.reload();
    expect((await read).ok(), "the account's settings could not be read").toBe(true);
    const composer = await openComposer(page);
    const subject = `Plain to HTML ${Date.now()}`;
    await addRecipient(composer, USER.address);
    await composer.getByPlaceholder("Subject").fill(subject);
    const textarea = composer.locator("alps-message-composer textarea");
    await expect(textarea).toHaveValue("\n\n-- \nGrace\nAnalytical Engines\n");
    await textarea.fill(`Hi Ada,\nthe figures are in.${await textarea.inputValue()}`);

    await composer.getByRole("button", { name: "Toggle Formatting Options", exact: true }).click();
    await expect(composer.locator(".ProseMirror")).toContainText("Analytical Engines");

    await sendNow(page, composer);
    const sent = await sentWithSubject(subject);
    // As written: no blank line between lines that had none, and the space
    // after the dashes kept.
    expect(textPart(sent, "plain")).toBe("Hi Ada,\nthe figures are in.\n\n-- \nGrace\nAnalytical Engines\n");
    expect(textPart(sent, "html")).toContain("-- <br>Grace<br>Analytical Engines");
  } finally {
    await resetSettings();
  }
});

/**
 * Picks files through the composer's paperclip, as a user does. The button
 * opens a file input the composer never adds to the page, so the chooser is
 * caught on the page rather than on an element.
 */
async function attachFiles(
  page: Page,
  composer: Locator,
  files: { name: string; mimeType: string; buffer: Buffer }[],
): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await composer.locator('alps-icon-btn[icon="paperclip"]').click();
  await (await chooser).setFiles(files);
}

/** Slows every upload from the page to `bytesPerSecond`, until the returned function lifts it. */
async function throttleUploads(page: Page, bytesPerSecond: number): Promise<() => Promise<void>> {
  const cdp = await page.context().newCDPSession(page);
  const conditions = (uploadThroughput: number) => ({ offline: false, latency: 0, downloadThroughput: -1, uploadThroughput });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", conditions(bytesPerSecond));
  return async () => {
    await cdp.send("Network.emulateNetworkConditions", conditions(-1));
    await cdp.detach();
  };
}

/**
 * The colour the progress fill paints over its pill, composited, and its
 * contrast with the pill's own background (WCAG relative luminance). Parses
 * the computed forms Chromium returns: rgb()/rgba(), and color(srgb …) for a
 * color-mix().
 */
function fillContrast(pill: Locator) {
  return pill.evaluate((host) => {
    const root = host.shadowRoot!;
    const bar = root.querySelector<HTMLElement>(".progress-bar")!;
    const chip = root.querySelector<HTMLElement>(".attachment-chip")!;
    const rgba = (css: string): [number, number, number, number] => {
      const srgb = css.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/);
      if (srgb) return [+srgb[1] * 255, +srgb[2] * 255, +srgb[3] * 255, srgb[4] === undefined ? 1 : +srgb[4]];
      const n = css.match(/[\d.]+/g)!.map(Number);
      return [n[0], n[1], n[2], n[3] ?? 1];
    };
    const [br, bg, bb] = rgba(getComputedStyle(chip).backgroundColor);
    const [fr, fg, fb, fa] = rgba(getComputedStyle(bar).backgroundColor);
    const alpha = fa * Number(getComputedStyle(bar).opacity);
    const mix = (f: number, b: number) => f * alpha + b * (1 - alpha);
    const lum = (r: number, g: number, b: number) => {
      const lin = (c: number) => {
        c /= 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const a = lum(br, bg, bb);
    const b = lum(mix(fr, br), mix(fg, bg), mix(fb, bb));
    return {
      contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      barWidth: bar.getBoundingClientRect().width,
      chipWidth: chip.getBoundingClientRect().width,
    };
  });
}

test("an upload in flight fills its pill with a fill you can see", async ({ page }) => {
  // The fill was drawn at the right width all along, in --bg-selected at 30%
  // over a white pill: about 1.03:1, so the pill read as its percentage alone.
  await login(page);
  const composer = await openComposer(page);
  const pill = composer.locator("alps-attachment-pill");

  const lift = await throttleUploads(page, 64 * 1024);
  try {
    await attachFiles(page, composer, [
      { name: "slow.bin", mimeType: "application/octet-stream", buffer: Buffer.alloc(768 * 1024, 7) },
    ]);
    await expect(pill.locator(".attachment-size")).toHaveText(/^[2-7]\d% of /, { timeout: 15_000 });

    const seen = await fillContrast(pill);
    // Filled from the start edge, part of the way.
    expect(seen.barWidth).toBeGreaterThan(seen.chipWidth * 0.15);
    expect(seen.barWidth).toBeLessThan(seen.chipWidth * 0.9);
    // And a tint the eye picks out against the pill.
    expect(seen.contrast).toBeGreaterThanOrEqual(1.15);
  } finally {
    await lift();
  }
  await expect(pill.locator(".progress-bar")).toHaveCount(0, { timeout: 15_000 });
  await discardDraft(composer);
});

test("eight files picked at once all upload, and all eight go out", async ({ page }) => {
  await login(page);
  const composer = await openComposer(page);
  const subject = `Eight attachments ${Date.now()}`;
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, "Eight files.");

  // Slowed so that all eight are in flight together: more than the six
  // connections a browser opens to one host, so some wait in its queue.
  const names = Array.from({ length: 8 }, (_, i) => `file-${i + 1}.bin`);
  const lift = await throttleUploads(page, 256 * 1024);
  try {
    await attachFiles(page, composer, names.map((name, i) => ({
      name, mimeType: "application/octet-stream", buffer: Buffer.alloc(128 * 1024, i + 1),
    })));
    await expect(composer.locator("alps-attachment-pill")).toHaveCount(8);
    // Every one finishes: no fill left, and each shows its size, not a percentage.
    await expect(composer.locator("alps-attachment-pill .progress-bar")).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await lift();
  }
  // Once a draft save has stored them, each reads the size of its stored
  // part, which is still the file's: the base64 line breaks are not counted.
  await expect(composer.locator("alps-attachment-pill .attachment-size")).toHaveText(Array(8).fill("128 KB"));

  await sendNow(page, composer);
  const sent = await sentWithSubject(subject);
  const filed = [...sent.data.matchAll(/^Content-Disposition: attachment; filename="?([^"\r\n]+?)"?\r?$/gm)].map((m) => m[1]);
  expect(filed.sort()).toEqual(names);
});

const pixel = {
  name: "pixel.png", mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64"),
};

async function transferPixel(body: Locator, action: "paste" | "drop" | "mixed", offset?: number) {
  await body.evaluate((el, { action, encoded, offset }) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], "pixel.png", { type: "image/png" }));
    const event = { bubbles: true, composed: true, cancelable: true };
    if (action === "paste") {
      el.dispatchEvent(new ClipboardEvent("paste", { ...event, clipboardData: transfer }));
      return;
    }
    if (action === "mixed") transfer.items.add(new File(["A note"], "note.txt", { type: "text/plain" }));
    let rect = el.getBoundingClientRect();
    if (offset !== undefined) {
      const range = document.createRange();
      range.setStart(el.querySelector("p")!.firstChild!, offset);
      range.collapse(true);
      rect = range.getBoundingClientRect();
    }
    for (const type of ["dragover", "drop"]) {
      el.dispatchEvent(new DragEvent(type, { ...event, clientX: rect.x + 1, clientY: rect.y + 4, dataTransfer: transfer }));
    }
  }, { action, encoded: pixel.buffer.toString("base64"), offset });
}

test("a drop inserts the image at the pointer even with the caret at the end", async ({ page }) => {
  await login(page);
  const composer = await openComposer(page);
  await fillMessage(composer, `Drop point ${Date.now()}`, "BeforeAfter");
  const editor = composer.locator(".ProseMirror");
  await transferPixel(editor, "drop", 6);
  const image = editor.locator('img[alt="pixel.png"]');
  await expect(image).toHaveJSProperty("naturalWidth", 1);
  expect(await image.evaluate(el => [el.parentNode?.previousSibling?.textContent, el.parentNode?.nextSibling?.textContent])).toEqual(["Before", "After"]);
  await discardDraft(composer);
});

test("insert an inline image between words, reopen the draft and send it", async ({ page }) => {
  await login(page);
  const composer = await openComposer(page);
  const subject = `Inline picture ${Date.now()}`;
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, "BeforeAfter");
  const editor = composer.locator(".ProseMirror");
  for (let i = 0; i < 5; i++) await editor.press("ArrowLeft");
  const button = composer.locator('alps-icon-btn[title="Insert Image"]');
  await expect(button).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await button.click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 80;
    return canvas.toDataURL().split(',')[1];
  });
  await (await chooser).setFiles({ ...pixel, buffer: Buffer.from(png, 'base64') });
  const image = editor.locator('img[alt="pixel.png"]');
  await expect(image).toHaveJSProperty("naturalWidth", 200);
  await resizeImage(page, image, 100);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(image).toHaveJSProperty('width', 200);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(image).toHaveJSProperty('width', 100);
  await expect(composer.locator("alps-attachment-pill")).toHaveCount(0);
  await composer.locator('alps-icon-btn[title="Save & close"]').click();
  await expect(composer).toHaveCount(0);
  await openFolder(page, "Drafts");
  await page.locator("alps-message-list .message-item").filter({ hasText: subject }).first().click();
  await page.locator("alps-message-reader").getByRole("button", { name: "Edit Draft" }).first().click();
  await expect(image).toHaveJSProperty("naturalWidth", 200);
  await expect(image).toHaveJSProperty('width', 100);
  await expect(image).toHaveJSProperty('height', 40);
  await editor.press("End");
  await editor.pressSequentially("!");
  await sendNow(page, composer);
  const { data } = await sentWithSubject(subject);
  const cid = data.match(/^Content-ID: <([^>]+)>/im)?.[1];
  expect(cid).toBeTruthy();
  expect(data).toMatch(/multipart\/related/i);
  expect(data.replace(/=\r?\n/g, "").replaceAll("=3D", "=")).toContain(`Before<img src="cid:${cid}"`);
  expect(data).toContain("After!");
  expect(data).toMatch(/Content-Disposition: inline; filename="?pixel.png/i);
  expect(data).not.toMatch(/Content-Disposition: attachment/i);
  expect(data).not.toContain("blob:");
});

test("dropping an image and a document into the rich text body embeds only the image", async ({ page }) => {
  await login(page);
  const composer = await openComposer(page);
  const subject = `Dropped picture ${Date.now()}`;
  await addRecipient(composer, USER.address);
  await composer.getByPlaceholder("Subject").fill(subject);
  const editor = composer.locator(".ProseMirror");
  const saved = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/messages" && r.ok());
  await transferPixel(editor, "mixed");
  await expect(editor.locator('img[alt="pixel.png"]')).toHaveJSProperty("naturalWidth", 1);
  await expect(composer.locator("alps-attachment-pill")).toHaveCount(1);
  await expect(composer.locator("alps-attachment-pill")).toContainText("note.txt");
  await saved;
  await sendNow(page, composer);
  const { data } = await sentWithSubject(subject);
  expect(data).toMatch(/Content-Disposition: inline; filename="?pixel.png/i);
  expect(data).toMatch(/Content-Disposition: attachment; filename="?note.txt/i);
});

test("a pasted image removed from the body is absent from the sent message", async ({ page }) => {
  await login(page);
  const composer = await openComposer(page);
  const subject = `Removed picture ${Date.now()}`;
  await addRecipient(composer, USER.address);
  await fillMessage(composer, subject, "Keep these words.");
  const editor = composer.locator(".ProseMirror");
  const saved = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/messages" && r.ok());
  await transferPixel(editor, "paste");
  const image = editor.locator('img[alt="pixel.png"]');
  await expect(image).toHaveJSProperty("naturalWidth", 1);
  await saved;
  await editor.press("Backspace");
  await expect(image).toHaveCount(0);
  await sendNow(page, composer);
  const { data } = await sentWithSubject(subject);
  expect(data).toContain("Keep these words.");
  expect(data).not.toMatch(/cid:|image\/png|pixel\.png/i);
});

test("dropping an image in plain text attaches the file", async ({ page }) => {
  await login(page);
  const composer = await openComposer(page);
  await composer.locator('alps-icon-btn[icon="textAa"]').click();
  await expect(composer.locator('alps-icon-btn[icon="image"]')).toHaveCount(0);
  const body = composer.locator("textarea.reply-box");
  await transferPixel(body, "drop");
  await expect(composer.locator("alps-attachment-pill")).toContainText("pixel.png");
  await discardDraft(composer);
});

test('pasted rich signatures survive reload and reach both parts of a new message', async ({ page }) => {
  await login(page);
  try {
    await page.goto('/#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    await editor.evaluate(el => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', 'Ada\nEngines');
      clipboardData.setData('text/html', '<p><b>Ada</b><br><a href="https://example.org/"><i><u>Engines</u></i></a></p>');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    await expect(editor.locator('strong')).toHaveText('Ada');
    await expect(settings).toContainText('Autosaved');
    await page.reload();
    await expect(editor.locator('a')).toHaveAttribute('href', 'https://example.org/');
    await expect(editor.locator('em')).toHaveText('Engines');
    await expect(editor.locator('u')).toHaveText('Engines');
    await expect(editor.locator('img')).toHaveCount(0);
    await settings.locator('.close-btn').click();
    const composer = await openComposer(page);
    await expect(composer.locator('.ProseMirror strong')).toHaveText('Ada');
    const subject = `Pasted signature ${Date.now()}`;
    await addRecipient(composer, USER.address);
    await composer.getByPlaceholder('Subject').fill(subject);
    await sendNow(page, composer);
    const sent = await sentWithSubject(subject);
    expect(textPart(sent, 'plain')).toContain('-- \nAda\nEngines');
    expect(textPart(sent, 'html')).toContain('<strong>Ada</strong>');
    expect(textPart(sent, 'html')).toContain('href="https://example.org/"');
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

async function resizeImage(page: Page, image: Locator, target: number) {
  const wrapper = image.locator('..');
  const handle = wrapper.getByRole('slider', { name: 'Image width' });
  await image.hover();
  await expect(handle).toHaveCSS('opacity', '1');
  await expect(wrapper).toHaveCSS('outline-width', '1px');
  await page.mouse.move(1, 1);
  await expect(handle).toHaveCSS('opacity', '0');
  await expect(handle).toHaveCSS('pointer-events', 'none');
  await expect(wrapper).toHaveCSS('outline-style', 'none');
  await image.hover();
  await expect(handle).toHaveCSS('opacity', '1');
  const box = (await image.boundingBox())!;
  const grip = (await handle.boundingBox())!;
  const x = grip.x + grip.width / 2, y = grip.y + grip.height / 2;
  expect(Math.abs(x - box.x - box.width)).toBeLessThan(2);
  expect(Math.abs(y - box.y - box.height)).toBeLessThan(2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + target - box.width, y + (target - box.width) * box.height / box.width, { steps: 6 });
  await expect(image).toHaveJSProperty('width', target);
  await page.mouse.up();
  await expect(handle).toHaveAttribute('aria-valuenow', String(target));
  return handle;
}

test('a resized signature logo survives settings, a saved draft and delivery as an inline image', async ({ page }) => {
  await login(page);
  try {
    await page.goto('/#/settings/identity');
    const settings = page.locator('settings-window');
    const toggle = settings.getByRole('radiogroup', { name: 'Signature' });
    const field = settings.locator('alps-textarea textarea');
    await expect(toggle.getByRole('radio', { name: 'Plain Text' })).toBeChecked();
    const box = (await toggle.boundingBox())!;
    const input = (await field.boundingBox())!;
    expect(Math.abs(box.x - input.x)).toBeLessThan(2);
    expect(box.y + box.height).toBeLessThanOrEqual(input.y);
    await toggle.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    await editor.evaluate(async el => {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 80;
      canvas.getContext('2d')!.fillRect(0, 0, 240, 80);
      const blob = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!)));
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([blob], 'logo.png', { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    const logo = editor.locator('img[src]');
    await expect(logo).toHaveJSProperty('naturalWidth', 240);
    const handle = await resizeImage(page, logo, 110);
    await page.keyboard.press('Tab');
    await expect(handle).toBeFocused();
    await page.mouse.move(1, 1);
    await expect(handle).toHaveCSS('opacity', '1');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Escape');
    await expect(editor).toBeFocused();
    await expect(logo).toHaveJSProperty('width', 120);
    await expect(logo).toHaveJSProperty('height', 40);
    await expect(settings).toContainText('Autosaved');
    await page.reload();
    await expect(logo).toHaveJSProperty('naturalWidth', 240);
    await expect(logo).toHaveJSProperty('width', 120);
    await settings.locator('.close-btn').click();
    const composer = await openComposer(page);
    const image = composer.locator('.ProseMirror img[src]');
    await expect(image).toHaveJSProperty('naturalWidth', 240);
    await expect(image).toHaveJSProperty('width', 120);
    // An image in a particular message can grow beyond the signature limit.
    await resizeImage(page, image, 360);
    await expect(image).toHaveJSProperty('height', 120);
    const subject = `Signature logo ${Date.now()}`;
    await addRecipient(composer, USER.address);
    await composer.getByPlaceholder('Subject').fill(subject);
    await composer.locator('alps-icon-btn[title="Save & close"]').click();
    await expect(composer).toHaveCount(0);
    await openFolder(page, 'Drafts');
    await page.locator('alps-message-list .message-item').filter({ hasText: subject }).first().click();
    await page.locator('alps-message-reader').getByRole('button', { name: 'Edit Draft' }).first().click();
    await expect(image).toHaveJSProperty('naturalWidth', 240);
    await expect(image).toHaveJSProperty('width', 360);
    await composer.locator('.ProseMirror').press('Home');
    await page.keyboard.type('Hello');
    await sendNow(page, composer);
    const sent = await sentWithSubject(subject);
    const ids = [...sent.data.matchAll(/^Content-ID: <([^>]+)>/gim)];
    expect(ids).toHaveLength(1);
    expect(textPart(sent, 'html')).toContain(`src="cid:${ids[0][1]}"`);
    expect(textPart(sent, 'html')).toMatch(/<img [^>]*width="360"/);
    expect(sent.data).toMatch(/multipart\/related/i);
    expect(sent.data).not.toMatch(/Content-Disposition: attachment|data:image|blob:|image-resize|role="slider"/i);
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('a photograph in a signature stays sharp from the settings to the delivered message', async ({ page }) => {
  await login(page);
  try {
    await page.goto('/#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    // Shapes on a noisy ground, which PNG stores in more than there is room for.
    const paste = (name: string) => editor.evaluate(async (el, name) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1890;
      canvas.height = 832;
      const ctx = canvas.getContext('2d')!;
      const pixels = ctx.createImageData(canvas.width, canvas.height);
      let seed = 1;
      for (let i = 0; i < pixels.data.length; i++) {
        seed = (seed * 48271) % 2147483647;
        pixels.data[i] = i % 4 === 3 ? 255 : 90 + ((i >> 2) % canvas.width) / 16 + seed % 24;
      }
      ctx.putImageData(pixels, 0, 0);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `hsl(${i * 9} 70% 50%)`;
        ctx.fillRect(i * 46, (i * 173) % 700, 30, 90);
      }
      const blob = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!)));
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([blob], name, { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, name);
    await paste('photo.png');
    const photo = editor.locator('img[src]').first();
    await expect(photo).toHaveJSProperty('naturalWidth', 640);
    await expect(photo).toHaveJSProperty('width', 320);
    // A second one gets the room that is left.
    await editor.press('End');
    await paste('second.png');
    await expect(editor.locator('img[src]')).toHaveCount(2);
    const saved = async (): Promise<string> => (await (await page.request.get('/settings')).json()).Settings.signature_html ?? '';
    await expect.poll(async () => (await saved()).split('<img').length - 1).toBe(2);
    // More than the settings record would hold.
    expect((await saved()).length).toBeGreaterThan(16 * 1024);

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(photo).toHaveJSProperty('naturalWidth', 640);
    await expect(editor.locator('img[src]')).toHaveCount(2);
    await settings.locator('.close-btn').click();

    const composer = await openComposer(page);
    const images = composer.locator('.ProseMirror img[src]');
    await expect(images).toHaveCount(2);
    await expect(images.first()).toHaveJSProperty('naturalWidth', 640);
    await expect(images.first()).toHaveJSProperty('width', 320);
    const subject = `Photo signature ${Date.now()}`;
    await addRecipient(composer, USER.address);
    await composer.getByPlaceholder('Subject').fill(subject);
    await sendNow(page, composer);
    const sent = await sentWithSubject(subject);
    expect([...sent.data.matchAll(/^Content-ID: </gim)]).toHaveLength(2);
    expect(textPart(sent, 'html')).toMatch(/<img [^>]*width="320"/);
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('a signature with a table, styles and logos goes from the paste to the delivered message as it was', async ({ page }) => {
  const proxied: string[] = [];
  await page.route(url => url.hostname === 'logo.remote.test', route => {
    throw new Error('fetched outside the proxy: ' + route.request().url());
  });
  await page.route(url => url.pathname === '/proxy', route => {
    proxied.push(new URL(route.request().url()).searchParams.get('url') ?? '');
    return route.fulfill({
      status: 200, contentType: 'image/gif',
      body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
    });
  });
  await login(page);
  try {
    await page.goto('/#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    await editor.evaluate(el => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 300;
      canvas.getContext('2d')!.fillRect(0, 0, 400, 300);
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', 'Ada');
      clipboardData.setData('text/html', '<table style="border-collapse:collapse"><tbody><tr>'
        + '<td style="padding-right:16px"><a href="https://example.org/"><img src="https://logo.remote.test/logo.png" width="60" height="20" alt="Web"></a></td>'
        + `<td style="border-left:2px solid #00aa77"><b style="color:#00aa77">Ada</b><br>Engines<br><img src="${canvas.toDataURL()}" alt="Own"></td>`
        + '</tr></tbody></table>');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    // The rich text cannot hold it: it is shown as it looks, its source out of sight.
    await expect(editor).toHaveCount(0);
    await expect(settings.locator('alps-textarea textarea')).toBeHidden();
    const preview = settings.locator('iframe').contentFrame();
    await expect(preview.locator('td')).toHaveCount(2);
    await expect(preview.locator('img[alt="Own"]')).toHaveJSProperty('naturalWidth', 640);
    await expect(preview.locator('img[alt="Web"]')).toHaveJSProperty('naturalWidth', 1);
    await expect(settings).toContainText('Autosaved');
    await page.reload();
    await expect(settings.getByRole('radio', { name: 'Formatted' })).toBeChecked();
    await expect(preview.locator('td')).toHaveCount(2);
    await expect(editor).toHaveCount(0);
    await settings.locator('.close-btn').click();

    const composer = await openComposer(page);
    const frame = composer.locator('.signature-block iframe').contentFrame();
    const [web, own] = [frame.locator('img[alt="Web"]'), frame.locator('img[alt="Own"]')];
    await expect(own).toHaveJSProperty('naturalWidth', 640);
    await expect(web).toHaveJSProperty('naturalWidth', 1);
    await expect(frame.locator('td').nth(1)).toHaveCSS('border-left-width', '2px');
    // The signature lines up with the text above it, and all of it shows.
    const block = (await composer.locator('.signature-block').boundingBox())!;
    const logo = (await own.boundingBox())!;
    expect(logo.y + logo.height).toBeLessThanOrEqual(block.y + block.height + 1);
    expect(block.height).toBeLessThan(logo.height + 80);

    const subject = `Table signature ${Date.now()}`;
    await addRecipient(composer, USER.address);
    await composer.getByPlaceholder('Subject').fill(subject);
    await composer.locator('alps-icon-btn[title="Save & close"]').click();
    await expect(composer).toHaveCount(0);
    await openFolder(page, 'Drafts');
    await page.locator('alps-message-list .message-item').filter({ hasText: subject }).first().click();
    await page.locator('alps-message-reader').getByRole('button', { name: 'Edit Draft' }).first().click();
    // From the draft's own part now, no longer from the settings.
    await expect(own).toHaveJSProperty('naturalWidth', 640);
    await composer.locator('.ProseMirror').press('Home');
    await page.keyboard.type('Hello');
    await sendNow(page, composer);

    const sent = await sentWithSubject(subject);
    expect(textPart(sent, 'plain')).toContain('-- \nAda\nEngines');
    const markup = textPart(sent, 'html');
    expect(markup).toContain('Hello');
    expect(markup).toContain('<td style="border-left:2px solid #00aa77">');
    expect(markup).toContain('src="https://logo.remote.test/logo.png"');
    const ids = [...sent.data.matchAll(/^Content-ID: <([^>]+)>/gim)];
    expect(ids).toHaveLength(1);
    expect(markup).toContain(`src="cid:${ids[0][1]}"`);
    expect(sent.data).not.toMatch(/data:image|\/proxy\?/);
    expect(new Set(proxied)).toEqual(new Set(['https://logo.remote.test/logo.png']));
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});
