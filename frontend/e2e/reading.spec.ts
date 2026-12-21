// Reading a message: does opening one actually put its body on screen?
//
// The reader is where four server facts (the text part, the HTML part, the
// attachment list, the \Seen flag) meet four render paths (a <pre>, a sandboxed
// iframe, the attachment pills, the list row's unread styling). Each of those
// paths renders nothing at all when its input changes shape, and none of them
// throws when it does.
//
// These specs pass `raw` rather than letting the fixture assemble a message from
// `body`: the fixture always writes a text/plain Content-Type, and what is under
// test here IS the MIME structure — an HTML part, a multipart body, an
// attachment disposition — so it has to be exactly what each test says.

import type { Locator, Page } from "@playwright/test";
import { appendMessage, deliver, expect, login, test, USER } from "./fixtures";

const FROM = "Ada Lovelace <ada@remote.test>";

/** A complete message — note the blank line, which is what makes a body a body. */
function rfc822(subject: string, headers: string[], body: string): string {
  return [
    `From: ${FROM}`,
    `To: ${USER.address}`,
    `Subject: ${subject}`,
    `Message-ID: <${subject.replace(/\W/g, "")}@remote.test>`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    ...headers,
    "",
    body,
    "",
  ].join("\r\n");
}

/** `parts` are whole part sources: header lines, a blank line, then body lines. */
function multipart(subject: string, parts: string[][]): string {
  const boundary = "alps-e2e-boundary";
  const body = [...parts.flatMap((part) => [`--${boundary}`, ...part]), `--${boundary}--`].join("\r\n");
  return rfc822(subject, [`Content-Type: multipart/mixed; boundary="${boundary}"`], body);
}

/** The list row for a subject. Rows live in the message list's shadow root. */
function row(page: Page, subject: string): Locator {
  return page.locator("alps-message-list .message-item").filter({ hasText: subject });
}

/**
 * The reader's OWN rendering of the open message — the scope for everything
 * below.
 *
 * `.reader-meta`, `.reader-preformatted`, `.reader-iframe` and
 * `.reader-empty-body` are rendered by alps-message-reader AND by
 * alps-thread-card, and a thread card is a DESCENDANT of the reader. That
 * matters more than it looks: Playwright's CSS descendant combinator pierces
 * open shadow roots, so `alps-message-reader pre.reader-preformatted` resolves
 * one element per card and dies on strict mode the moment a message turns out
 * to be part of a conversation. The `>` combinator does NOT cross into a nested
 * component's shadow root, so anchoring on the reader's own `.reader-body`
 * children excludes every card by construction — and in the conversation
 * branch these locators resolve to nothing, which fails as a plain "expected 1,
 * got 0" instead of an unreadable strict-mode error.
 */
function readerBody(page: Page): Locator {
  return page.locator("alps-message-reader > .reader-body");
}

/** The open message's plain-text body, as the reader itself rendered it. */
function bodyText(page: Page): Locator {
  return readerBody(page).locator("> .message-content pre.reader-preformatted");
}

/** The open message's HTML body frame. */
function bodyFrame(page: Page): Locator {
  return readerBody(page).locator("> .message-content iframe.reader-iframe");
}

/** The desktop attachment list. (The template renders a mobile one too, outside
 * the body, and CSS picks between them; an unscoped locator matches both.) */
function attachmentList(page: Page): Locator {
  return readerBody(page).locator("> alps-attachment-list.desktop-attachments");
}

/** Clicks a row the way a user does and waits for the reader to be showing it. */
async function openMessage(page: Page, subject: string): Promise<void> {
  // The subject, not the row's centre: the centre can land on the checkbox or
  // the star toggle.
  await row(page, subject).locator(".message-subject").click();
  await expect(readerBody(page).locator("> .reader-header > .reader-subject")).toContainText(subject);
}

/**
 * The text the HTML body actually rendered as.
 *
 * The reader mounts it as `srcdoc` in a sandbox WITHOUT `allow-scripts`, so it
 * is read from the parent document — the same access the reader itself uses to
 * size the frame, and the reason the sandbox keeps `allow-same-origin`.
 */
function renderedFrameText(frame: Locator): Promise<string> {
  return frame.evaluate((el) => (el as HTMLIFrameElement).contentDocument?.body?.innerText ?? "");
}

test("a plain-text message renders its body", async ({ page }) => {
  const subject = `Plain ${Date.now()}`;
  const body = "Carry the tens, then verify the engine's second column.";
  await deliver({ subject, raw: rfc822(subject, ["Content-Type: text/plain; charset=utf-8"], body) });

  await login(page);
  await openMessage(page, subject);

  await expect(bodyText(page)).toContainText(body);
  // A text/plain body must not be routed through the HTML renderer: that path
  // sanitizes and reframes, and would show the user their text as markup.
  // (Safe as a negative: the assertion above already proves the body rendered,
  // so this can only be reading a settled DOM.)
  await expect(bodyFrame(page)).toHaveCount(0);
});

test("the reader shows who the open message is from, to, and when", async ({ page }) => {
  const subject = `Meta ${Date.now()}`;
  await deliver({
    subject,
    raw: rfc822(subject, ["Content-Type: text/plain; charset=utf-8"], "Header fields under test."),
  });

  await login(page);
  await openMessage(page, subject);

  // Four envelope fields, each drawn by its own piece of the header, and each
  // with a blank-render failure mode of its own.
  const meta = readerBody(page).locator("> .reader-header > .reader-meta");
  await expect(meta).toContainText("Ada Lovelace");
  await expect(meta).toContainText("ada@remote.test");
  await expect(meta).toContainText(USER.address);
  // In the browser's own date form, as the account has chosen none.
  await expect(meta.locator(".reader-date.desktop-date")).toHaveText(/^\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2}/);
});

test("an HTML message renders as markup, not as source", async ({ page }) => {
  const subject = `Html ${Date.now()}`;
  const heading = "Analytical Engine";
  const paragraph = "It weaves algebraic patterns as the loom weaves flowers.";
  await deliver({
    subject,
    raw: rfc822(
      subject,
      ["Content-Type: text/html; charset=utf-8"],
      `<html><body><h1>${heading}</h1><p>${paragraph}</p></body></html>`,
    ),
  });

  await login(page);
  await openMessage(page, subject);

  const frame = bodyFrame(page);
  await expect(frame).toBeVisible();
  await expect.poll(() => renderedFrameText(frame)).toContain(heading);
  expect(await renderedFrameText(frame)).toContain(paragraph);

  // The tags themselves must never reach the user as text — the fallback that
  // treats an HTML body as plaintext is exactly what that looks like.
  expect(await renderedFrameText(frame)).not.toContain("<h1>");
  await expect(bodyText(page)).toHaveCount(0);
});

/** The padding the open message's HTML body is painted with. */
function framePadding(frame: Locator): Promise<string> {
  return frame.evaluate((el) => {
    const body = (el as HTMLIFrameElement).contentDocument?.body;
    return body ? getComputedStyle(body).paddingTop : "";
  });
}

/** Delivers an HTML message and opens it. */
async function openHtml(page: Page, subject: string): Promise<Locator> {
  await deliver({
    subject,
    raw: rfc822(subject, ["Content-Type: text/html; charset=utf-8"], "<html><body><p>Notes on the engine.</p></body></html>"),
  });
  await login(page);
  await openMessage(page, subject);
  const frame = bodyFrame(page);
  await expect(frame).toBeVisible();
  return frame;
}

test("an HTML body keeps the reader's 24px in a reader pane narrower than a phone's window", async ({ page }) => {
  // A plain-text body takes 24px at this window width, and 16px only in a
  // phone's window. The frame's own sheet asked the frame instead, so a
  // reader pane under 768px on a desktop window gave an HTML body 16px.
  await page.setViewportSize({ width: 1280, height: 800 });
  const frame = await openHtml(page, `Pane padding ${Date.now()}`);
  expect((await frame.boundingBox())!.width).toBeLessThan(768);
  await expect.poll(() => framePadding(frame)).toBe("24px");
});

test("an HTML body takes 16px in a phone's window, as a plain-text one does", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const frame = await openHtml(page, `Phone padding ${Date.now()}`);
  await expect.poll(() => framePadding(frame)).toBe("16px");
});

test("a message with an attachment lists it and links at its MIME part", async ({ page }) => {
  const subject = `Attach ${Date.now()}`;
  await deliver({
    subject,
    raw: multipart(subject, [
      ["Content-Type: text/plain; charset=utf-8", "", "The figures are attached."],
      [
        'Content-Type: text/csv; charset=utf-8; name="figures.csv"',
        'Content-Disposition: attachment; filename="figures.csv"',
        "",
        "punch,card",
        "1,2",
      ],
    ]),
  });

  await login(page);
  await openMessage(page, subject);

  const attachments = attachmentList(page);
  await expect(attachments).toContainText("Attachments (1)");

  const link = attachments.locator("a.attachment-chip");
  await expect(link).toContainText("figures.csv");
  // It has to save the file, not navigate the app away to it.
  await expect(link).toHaveAttribute("download", "figures.csv");
  // The part is addressed by the MIME path the SERVER reported for it in the
  // message's attachment list. The shape is pinned; the number deliberately is
  // not — hard-coding it would assert the test's own arithmetic rather than
  // the server's answer. A wrong path fails invisibly: a failed `<a download>`
  // shows the user nothing at all.
  await expect(link).toHaveAttribute("href", /\/messages\/\d+\/raw\?part=\d+(\.\d+)*$/);

  // The claim that actually matters to a user: following that link yields the
  // attachment's bytes, decoded. Fetched through the browser context so it
  // carries the same session cookie the download would; the relative href
  // resolves against the config's baseURL.
  const href = (await link.getAttribute("href"))!;
  const download = await page.request.get(href);
  expect(download.status(), `GET ${href}`).toBe(200);
  const bytes = await download.text();
  expect(bytes).toContain("punch,card");
  expect(bytes).toContain("1,2");

  // An attachment must not cost the reader its body.
  await expect(bodyText(page)).toContainText("The figures are attached.");
});

test("the attachment list totals its parts, in pills one line tall", async ({ page }) => {
  const subject = `Attach total ${Date.now()}`;
  const enclosure = (name: string, bytes: number) => [
    `Content-Type: application/octet-stream; name="${name}"`,
    `Content-Disposition: attachment; filename="${name}"`,
    "Content-Transfer-Encoding: base64",
    "",
    ...Buffer.alloc(bytes, 7).toString("base64").match(/.{1,76}/g)!,
  ];
  await deliver({
    subject,
    raw: multipart(subject, [
      ["Content-Type: text/plain; charset=utf-8", "", "Two enclosures."],
      enclosure("first.bin", 10 * 1024),
      enclosure("second.bin", 22 * 1024),
    ]),
  });

  await login(page);
  await openMessage(page, subject);

  const attachments = attachmentList(page);
  await expect(attachments.locator("alps-attachment-pill")).toHaveCount(2);
  // Decoded sizes added up, beside download-all and the caret.
  await expect(attachments.locator(".attachments-actions .attachments-size")).toHaveText("32 KB");
  // 38px, with 6px above and below a 24px type square, read as a card per file.
  const chip = attachments.locator("a.attachment-chip").first();
  expect((await chip.boundingBox())!.height).toBeLessThanOrEqual(32);
});

// The row's paperclip and the reader's attachment list must agree — they read
// the same fact by two routes: the listing's HasAttachments, and the open
// message's Attachments. Both are the server's walk of the body structure, so
// neither side is inferring anything.
test("the list row of a message with an attachment shows a paperclip", async ({ page }) => {
  const subject = `Paperclip ${Date.now()}`;
  await deliver({
    subject,
    raw: multipart(subject, [
      ["Content-Type: text/plain; charset=utf-8", "", "The figures are attached."],
      [
        'Content-Type: text/csv; charset=utf-8; name="figures.csv"',
        'Content-Disposition: attachment; filename="figures.csv"',
        "",
        "punch,card",
      ],
    ]),
  });

  await login(page);
  await expect(row(page, subject).getByTitle("Has attachments")).toBeVisible();
});

test("a message that is nothing but an attachment says so", async ({ page }) => {
  const subject = `Bodyless ${Date.now()}`;
  // Use IMAP APPEND for a message with no text part so the delivery API's
  // text extraction is outside this reader test.
  await appendMessage(multipart(subject, [
    [
      'Content-Type: text/csv; charset=utf-8; name="ledger.csv"',
      'Content-Disposition: attachment; filename="ledger.csv"',
      "",
      "row,total",
      "1,42",
    ],
  ]));

  await login(page);
  await openMessage(page, subject);

  // There is genuinely nothing to render, which must read as an explanation and
  // not as the blank pane a failed load produces.
  await expect(readerBody(page).locator("> .message-content .reader-empty-body")).toContainText(
    "contains no readable text, only attachments",
  );
  await expect(attachmentList(page)).toContainText("ledger.csv");
});

test("opening an unread message marks it read", async ({ page }) => {
  const subject = `Unread ${Date.now()}`;
  await deliver({
    subject,
    raw: rfc822(subject, ["Content-Type: text/plain; charset=utf-8"], "Newly arrived."),
  });

  await login(page);
  // Arrived unread — without this the test would pass on a mailbox that never
  // marked anything read.
  await expect(row(page, subject)).toHaveClass(/\bunread\b/);

  await openMessage(page, subject);

  await expect(row(page, subject)).not.toHaveClass(/\bunread\b/);
  // And the reader agrees: the action its toolbar offers is now the inverse one.
  await expect(page.locator("alps-message-reader").getByRole("button", { name: "Mark as unread" })).toBeVisible();
});

test("the Inbox's unread count follows a message opened, and one marked unread again", async ({ page }) => {
  const subject = `Counted ${Date.now()}`;
  await deliver({
    subject,
    raw: rfc822(subject, ["Content-Type: text/plain; charset=utf-8"], "Newly arrived."),
  });

  await login(page);
  await expect(row(page, subject)).toHaveClass(/\bunread\b/);
  // No badge is a count of none. Other tests leave unread mail of their own
  // in the Inbox, so the count is read, not assumed.
  const badge = page.locator('alps-folder-list .folder-item[title="Inbox"] .folder-badge');
  const unread = async () => ((await badge.count()) ? Number(await badge.textContent()) : 0);
  const before = await unread();
  expect(before).toBeGreaterThan(0);

  // Well inside the five minutes to the next poll, which would bring the
  // count whatever the page did.
  await openMessage(page, subject);
  await expect(row(page, subject)).not.toHaveClass(/\bunread\b/);
  await expect.poll(unread).toBe(before - 1);

  await page.locator("alps-message-reader").getByRole("button", { name: "Mark as unread", exact: true }).click();
  await expect(row(page, subject)).toHaveClass(/\bunread\b/);
  await expect.poll(unread).toBe(before);
});

test("the Inbox unread count follows a read that finishes during a switch to Drafts", async ({ page }) => {
  // Only the answer to the write should update the badge in this test.
  await page.addInitScript(() => { Object.defineProperty(window, "EventSource", { value: undefined }); });
  const subject = `Read while leaving ${Date.now()}`;
  const draft = `Destination ${Date.now()}`;
  await deliver({ subject, raw: rfc822(subject, ["Content-Type: text/plain"], "New mail.") });
  await appendMessage(rfc822(draft, ["Content-Type: text/plain"], "Draft."), "Drafts");
  await login(page);
  await expect(row(page, subject)).toHaveClass(/\bunread\b/);
  const badge = page.locator('alps-folder-list .folder-item[title="Inbox"] .folder-badge');
  const before = Number(await badge.textContent());
  expect(before).toBeGreaterThan(0);

  // Let Drafts read the old counts, then send the write. Deliver the Drafts
  // listing while the newer Inbox status is still on its way.
  let sendWrite!: () => void;
  const write = new Promise<void>((resolve) => { sendWrite = resolve; });
  let sendStatus!: () => void;
  const status = new Promise<void>((resolve) => { sendStatus = resolve; });
  const checking = page.waitForRequest("**/mailboxes/INBOX/status");
  await page.route("**/mailboxes/INBOX/messages/flag", async (route) => {
    await write;
    await route.continue();
  });
  await page.route("**/mailboxes/INBOX/status", async (route) => {
    await status;
    await route.continue();
  });
  await page.route("**/mailboxes/Drafts?*", async (route) => {
    const response = await route.fetch();
    sendWrite();
    await checking;
    await route.fulfill({ response });
  });
  const marking = page.waitForRequest("**/mailboxes/INBOX/messages/flag");
  await openMessage(page, subject);
  await marking;
  await page.locator('alps-folder-list .folder-item[title="Drafts"]').click();
  await expect(row(page, draft)).toBeVisible();
  sendStatus();
  await expect.poll(async () => (await badge.count()) ? Number(await badge.textContent()) : 0).toBe(before - 1);
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`marking a message unread keeps it open at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const subject = `Keep unread ${viewport.width} ${Date.now()}`;
    const body = "Keep these notes open for later.";
    await deliver({
      subject,
      raw: rfc822(subject, ["Content-Type: text/plain; charset=utf-8"], body),
    });

    await login(page);
    await openMessage(page, subject);
    await expect(bodyText(page)).toContainText(body);
    const reader = page.locator("alps-message-reader");
    await reader.getByRole("button", { name: "Mark as unread", exact: true }).click();

    await expect(row(page, subject)).toHaveClass(/\bunread\b/);
    await expect(bodyText(page)).toContainText(body);
    await expect(reader.getByRole("button", { name: "Mark as read", exact: true })).toBeVisible();

    await reader.getByRole("button", { name: "Mark as read", exact: true }).click();
    await expect(row(page, subject)).not.toHaveClass(/\bunread\b/);
    await expect(bodyText(page)).toContainText(body);
  });
}

test("reopening a message already read still renders its body", async ({ page }) => {
  // The second open of a message is served from the reader's message cache
  // rather than the server, and that is a separate render path in
  // alps-message-reader: a cache entry whose shape the render no longer reads
  // shows a blank reader on every revisit while the first open looks fine.
  const first = `Reopen A ${Date.now()}`;
  const second = `Reopen B ${Date.now()}`;
  const firstBody = "Note the marginalia on folio twelve.";
  const secondBody = "A second message, somewhere else to be.";

  await deliver({
    subject: first,
    raw: rfc822(first, ["Content-Type: text/plain; charset=utf-8"], firstBody),
  });
  await deliver({
    subject: second,
    raw: rfc822(second, ["Content-Type: text/plain; charset=utf-8"], secondBody),
  });

  await login(page);
  await openMessage(page, first);
  await expect(bodyText(page)).toContainText(firstBody);

  await openMessage(page, second);
  await expect(bodyText(page)).toContainText(secondBody);

  await openMessage(page, first);
  await expect(bodyText(page)).toContainText(firstBody);

  // Reloading re-enters the reader straight from the URL, with the message
  // still in the tab's session-storage cache, which a reload keeps. What is
  // asserted is what the user sees — the body — and not where it was served
  // from: a cache that moved but still renders is not a defect.
  await page.reload();
  await expect(readerBody(page).locator("> .reader-header > .reader-subject")).toContainText(first);
  await expect(bodyText(page)).toContainText(firstBody);
});
