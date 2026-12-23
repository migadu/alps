// Edit as new: a message sent again with a change or two, such as a weekly
// note to the same list. The composer opens with the recipients, the text and
// the files of the message on screen, and sends a message of its own.

import { appendMessage, expect, login, test, toast, USER, waitForSent } from "./fixtures";

/** A one-pixel PNG. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const sentNote = (subject: string) => [
  `From: ${USER.address}`,
  'To: "Lovelace, Ada" <ada@remote.test>, team@remote.test',
  "Cc: mary@remote.test",
  "Bcc: hidden@remote.test",
  `Subject: ${subject}`,
  `Message-ID: <${Math.random().toString(36).slice(2)}@example.test>`,
  "In-Reply-To: <last-week@remote.test>",
  "References: <last-week@remote.test>",
  `Date: ${new Date().toUTCString()}`,
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="mixed"',
  "",
  "--mixed",
  'Content-Type: multipart/related; boundary="related"',
  "",
  "--related",
  "Content-Type: text/html; charset=utf-8",
  "",
  '<p>The <b>plan</b> for this week.</p><p><img src="cid:plan@alps" alt="plan"></p>',
  "",
  "--related",
  "Content-Type: image/png",
  "Content-ID: <plan@alps>",
  "Content-Disposition: inline",
  "Content-Transfer-Encoding: base64",
  "",
  PNG,
  "",
  "--related--",
  "",
  "--mixed",
  'Content-Type: text/plain; name="plan.txt"',
  'Content-Disposition: attachment; filename="plan.txt"',
  "Content-Transfer-Encoding: base64",
  "",
  Buffer.from("Monday: engines").toString("base64"),
  "",
  "--mixed--",
  "",
].join("\r\n");

test("a sent message edited as new goes to the same people, with its files, as a message of its own", async ({ page }) => {
  const subject = `Weekly note ${Date.now()}`;
  await login(page);
  await appendMessage(sentNote(subject), "Sent");
  await page.locator('alps-folder-list .folder-item[title="Sent"]').click();
  await page.locator("alps-message-list .message-subject", { hasText: subject }).first().click({ timeout: 20_000 });

  const reader = page.locator("alps-message-reader");
  await expect(reader).toContainText(subject);
  await reader.locator("alps-icon-btn.more-btn").click();
  await reader.getByRole("button", { name: "Edit as New", exact: true }).click();

  const composer = page.locator("alps-floating-composer");
  await expect(composer.locator(".window-frame")).toBeVisible();
  const pills = (field: string) => composer.locator(`alps-address-input[label="${field}"] .pill`);
  await expect(pills("To")).toHaveCount(2);
  await expect(pills("Cc")).toContainText(["mary@remote.test"]);
  await expect(pills("Bcc")).toContainText(["hidden@remote.test"]);
  await expect(composer.getByPlaceholder("Subject")).toHaveValue(subject);
  await expect(composer).toContainText("plan.txt");
  const editor = composer.locator(".ProseMirror");
  await expect(editor).toContainText("The plan for this week.");
  // The image is drawn from the message itself, as no draft holds it yet.
  await expect(editor.locator('img[alt="plan"]')).toHaveJSProperty("naturalWidth", 1);

  const changed = `${subject}, changed`;
  await composer.getByPlaceholder("Subject").fill(changed);
  await composer.locator(".send-actions").getByRole("button", { name: "Send", exact: true }).click();
  const sending = toast(page, "Message is being sent");
  await expect(sending).toBeVisible();
  await sending.locator(".dismiss-btn").click();
  await expect(composer).toHaveCount(0, { timeout: 20_000 });

  const sent = await waitForSent(m => m.data.includes(`Subject: ${changed}`), 20_000);
  expect([...sent.recipients].sort()).toEqual(["ada@remote.test", "hidden@remote.test", "mary@remote.test", "team@remote.test"]);
  expect(sent.data).not.toContain("hidden@remote.test");
  expect(sent.data).not.toMatch(/^(In-Reply-To|References):/im);
  expect(sent.data).toContain("plan.txt");
  expect(sent.data).toMatch(/<(b|strong)>plan<\/\1>/);
  expect(sent.data.replace(/\s/g, "")).toContain(PNG);

  // The message it was made from is still there.
  await expect(page.locator("alps-message-list .message-subject", { hasText: subject }).filter({ hasNotText: "changed" })).toHaveCount(1);
});
