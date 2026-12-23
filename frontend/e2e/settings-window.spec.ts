// The Settings window, in the browser.
//
// Settings used to be a page of its own, which unmounted the message being
// read; its Back button then went to the Inbox. It is now a window over the
// page, and what that promises is geometry and stacking, which the jsdom
// suite has no layout to see:
//
//  - two columns side by side in one centred window (the section list and the
//    section);
//  - the page beneath still there, the same message open, and out of reach;
//  - a composer opened before it floating ABOVE the window and taking clicks,
//    as it floated over the page;
//  - Escape and the browser's Back closing onto the message, and a section
//    chosen inside adding no history entry for Back to walk through;
//  - Escape keeping what was being typed: a field that saves as it loses
//    focus is committed before the window closes, and an unsaved auto-reply
//    is asked about first;
//  - on a phone, the whole screen, one column at a time.

import type { Locator, Page } from "@playwright/test";
import { deliver, expect, login, resetSettings, resetSieve, test } from "./fixtures";

const win = (page: Page) => page.locator("settings-window .window-frame");
const sections = (page: Page) => page.locator("settings-window nav.sections");
const content = (page: Page) => page.locator("settings-window .main-view");
const sectionTitle = (page: Page) => page.locator("settings-window .category-title");
const section = (page: Page, name: string) => page.locator("settings-window alps-category-item").filter({ hasText: name });
const closeButton = (page: Page) => page.locator("settings-window .close-btn");
const readerSubject = (page: Page) => page.locator("alps-message-reader > .reader-body > .reader-header > .reader-subject");
const composerOf = (page: Page) => page.locator("alps-floating-composer");

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box, "a box on screen").not.toBeNull();
  return box!;
}

/** The custom elements under a point, innermost first, across shadow roots:
 * what a click there would land on. */
function tagsAt(page: Page, x: number, y: number): Promise<string[]> {
  return page.evaluate(([px, py]) => {
    let el: Element | null = document.elementFromPoint(px, py);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(px, py);
      if (!inner || inner === el) break;
      el = inner;
    }
    const tags: string[] = [];
    for (let node: Node | null = el; node; ) {
      if (node instanceof Element && node.localName.includes("-")) tags.push(node.localName);
      node = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
    }
    return tags;
  }, [x, y]);
}

/** Opens Settings the way every link into it does: by its URL, as a new entry. */
async function openSettings(page: Page, hash: string): Promise<void> {
  await page.evaluate((h) => { window.location.hash = h; }, hash);
  await expect(win(page)).toBeVisible();
}

async function readMessage(page: Page, subject: string): Promise<void> {
  await page.locator("alps-message-list .message-item").filter({ hasText: subject }).locator(".message-subject").click();
  await expect(readerSubject(page)).toContainText(subject);
}

test.afterEach(async ({ page }) => {
  const composer = composerOf(page).first();
  if (!(await composer.locator(".window-frame").isVisible().catch(() => false))) return;
  await composer.locator(".send-actions").getByRole("button", { name: "Discard", exact: true }).click({ timeout: 2_000 }).catch(() => {});
  await composer.locator("ui-confirm").getByRole("button", { name: "Discard", exact: true }).click({ timeout: 2_000 }).catch(() => {});
});

test("opens over the message being read, and Escape closes back onto it", async ({ page }) => {
  const subject = `Settings over a message ${Date.now()}`;
  await deliver({ subject });
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await readMessage(page, subject);
  const reading = page.url();

  await openSettings(page, "#/settings/appearance");
  // One centred window, two columns in a row inside it.
  const frame = await boxOf(win(page));
  expect(Math.round(frame.width)).toBe(960);
  expect(Math.round(frame.x)).toBe(240);
  const [nav, main] = await Promise.all([boxOf(sections(page)), boxOf(content(page))]);
  expect(nav.x + nav.width).toBeLessThanOrEqual(main.x + 1);
  expect(main.x + main.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
  await expect(sectionTitle(page)).toHaveText("Appearance");

  // The page is still there, on the same message, and out of reach: what is
  // over the mailbox's own header is the window's backdrop now.
  await expect(readerSubject(page)).toContainText(subject);
  expect(await tagsAt(page, 40, 40)).toContain("settings-window");
  await expect(page.locator("app-root .route-view[inert]")).toHaveCount(1);

  await page.keyboard.press("Escape");
  await expect(win(page)).toHaveCount(0);
  expect(page.url()).toBe(reading);
  await expect(readerSubject(page)).toContainText(subject);
  await expect(page.locator("app-root .route-view[inert]")).toHaveCount(0);
});

test("a section chosen inside adds no history, so Back closes the window", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  const mailbox = page.url();

  await openSettings(page, "#/settings");
  await expect(sectionTitle(page)).toHaveText("General");
  await section(page, "Localization").click();
  await expect(page).toHaveURL(/#\/settings\/localization$/);
  await expect(sectionTitle(page)).toHaveText("Localization");

  await page.goBack();
  await expect(win(page)).toHaveCount(0);
  expect(page.url()).toBe(mailbox);
});

test("the Close button closes onto the page it was opened from", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto("/#/contacts");
  await expect(page.locator("contacts-page")).toBeVisible();
  const contacts = page.url();

  await openSettings(page, "#/settings/identity");
  await closeButton(page).click();
  await expect(win(page)).toHaveCount(0);
  expect(page.url()).toBe(contacts);
});

test("a composer floats above the window and takes its clicks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.locator("alps-folder-list alps-create-button").click();
  const composer = composerOf(page);
  await expect(composer.locator(".window-frame")).toBeVisible();

  await openSettings(page, "#/settings/identity");
  const box = await boxOf(composer.locator(".window-frame"));
  const under = await tagsAt(page, box.x + box.width / 2, box.y + box.height / 2);
  expect(under).toContain("alps-floating-composer");
  expect(under).not.toContain("settings-window");

  // And it is live: a draft half-written when the user went to fix their
  // signature can be finished without closing Settings.
  const editor = composer.locator(".ProseMirror");
  await editor.click();
  await page.keyboard.type("Still writing.");
  await expect(editor).toContainText("Still writing.");
  await expect(win(page)).toBeVisible();
});

test("on a phone it fills the screen, one column at a time", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openSettings(page, "#/settings");

  const frame = await boxOf(win(page));
  expect(Math.round(frame.width)).toBe(390);
  expect(Math.round(frame.height)).toBe(844);
  await expect(sections(page)).toBeVisible();
  await expect(content(page)).toHaveCount(0);

  await section(page, "Appearance").click();
  await expect(page).toHaveURL(/#\/settings\/appearance$/);
  await expect(sections(page)).toHaveCount(0);
  await expect(sectionTitle(page)).toHaveText("Appearance");

  await page.locator("settings-window .back-to-sections").click();
  await expect(sections(page)).toBeVisible();
  await expect(page).toHaveURL(/#\/settings$/);
});

test("on a phone, the account menu opens Settings, and Close returns to the mail", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const mailbox = page.url();

  await page.locator('user-profile-menu alps-icon-btn[title="Profile options"]').click();
  // The header has no tabs on a phone, so the menu carries the pages.
  await expect(page.locator("user-profile-menu").getByRole("button", { name: "Messages", exact: true })).toBeVisible();
  await page.locator("user-profile-menu").getByRole("button", { name: "Settings", exact: true }).click();
  await expect(win(page)).toBeVisible();
  await expect(sections(page)).toBeVisible();
  expect(Math.round((await boxOf(win(page))).width)).toBe(390);

  await section(page, "Appearance").click();
  await expect(sectionTitle(page)).toHaveText("Appearance");
  // Every control fits the screen: nothing runs off the right edge.
  for (const select of await page.locator("settings-window alps-select").all()) {
    const box = await boxOf(select);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }

  await closeButton(page).click();
  await expect(win(page)).toHaveCount(0);
  expect(page.url()).toBe(mailbox);
});

test("on a desktop, the account menu offers Settings, not the pages its header has", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.locator('user-profile-menu alps-icon-btn[title="Profile options"]').click();
  const menu = page.locator("user-profile-menu");
  await expect(menu.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  for (const name of ["Messages", "Contacts", "Calendar", "Tasks"]) {
    await expect(menu.getByRole("button", { name, exact: true })).toHaveCount(0);
  }
  await menu.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(win(page)).toBeVisible();
});

test("on a phone, Back closes Settings, from a section too", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const mailbox = page.url();

  await openSettings(page, "#/settings");
  await section(page, "Localization").click();
  await expect(page).toHaveURL(/#\/settings\/localization$/);
  await page.goBack();
  await expect(win(page)).toHaveCount(0);
  expect(page.url()).toBe(mailbox);
});

test("Escape keeps the display name being typed", async ({ page }) => {
  // The display name saves as the field is left, including with Escape.
  const name = `Window Name ${Date.now()}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  try {
    await openSettings(page, "#/settings/identity");
    await page.locator('settings-window alps-setting-group[label="Display Name"] input').click();
    await page.keyboard.type(name);
    const saved = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/settings" && r.request().method() === "PUT",
    );
    await page.keyboard.press("Escape");
    await expect(win(page)).toHaveCount(0);
    const put = await saved;
    expect(put.ok()).toBe(true);
    expect(put.request().postDataJSON()).toEqual({ from: name });
  } finally {
    await page.goto("about:blank");
    await resetSettings();
  }
});

test("Escape keeps the signature being typed", async ({ page }) => {
  // Escape flushes the debounced save as the field loses focus.
  const signature = `Sent from the window ${Date.now()}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  try {
    await openSettings(page, "#/settings/identity");
    const field = page.locator("settings-window alps-setting-group textarea");
    await field.click();
    await page.keyboard.type(signature);
    const saved = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/settings" && r.request().method() === "PUT",
    );
    await page.keyboard.press("Escape");
    await expect(win(page)).toHaveCount(0);
    const put = await saved;
    expect(put.ok()).toBe(true);
    expect(put.request().postData()).toContain(signature);
  } finally {
    // The page leaves first, so nothing of it is still talking when the
    // record is put back.
    await page.goto("about:blank");
    await resetSettings();
  }
});

test("an unsaved auto-reply is asked about before the window closes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  try {
    await openSettings(page, "#/settings/autoreply");
    const body = page.locator("alps-auto-reply-page textarea");
    await body.click();
    await page.keyboard.type("Away until Monday.");

    await page.keyboard.press("Escape");
    const confirm = page.locator("settings-window ui-confirm");
    await expect(confirm.getByRole("button", { name: "Keep editing" })).toBeVisible();
    await confirm.getByRole("button", { name: "Keep editing" }).click();
    await expect(confirm).toHaveCount(0);
    await expect(win(page)).toBeVisible();
    await expect(body).toHaveValue("Away until Monday.");

    // Another section asks the same.
    await section(page, "General").click();
    await expect(confirm.getByRole("button", { name: "Keep editing" })).toBeVisible();
    await confirm.getByRole("button", { name: "Keep editing" }).click();
    await expect(page).toHaveURL(/#\/settings\/autoreply$/);

    await closeButton(page).click();
    await confirm.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(win(page)).toHaveCount(0);
  } finally {
    await resetSieve();
  }
});

for (const width of [1440, 390]) {
  test(`opening Settings from the account menu returns focus to its button at ${width}px`, async ({ page }) => {
    await login(page);
    await page.setViewportSize({ width, height: 900 });
    const menu = page.locator('user-profile-menu');
    const opener = menu.getByRole('button', { name: 'Profile options', exact: true });
    for (const action of ['Escape', 'Close']) {
      await opener.focus();
      await opener.press('Enter');
      const settings = menu.getByRole('button', { name: 'Settings', exact: true });
      await settings.focus();
      await settings.press('Enter');
      await expect(win(page)).toBeVisible();
      if (action === 'Escape') await page.keyboard.press('Escape');
      else await closeButton(page).click();
      await expect(win(page)).toHaveCount(0);
      await expect(opener).toBeFocused();
    }
  });
}

test('phone keyboard navigation moves focus between the section list and its back button', async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openSettings(page, '#/settings');
  const appearance = section(page, 'Appearance');
  await appearance.focus();
  await appearance.press('Enter');
  await expect(sectionTitle(page)).toHaveText('Appearance');
  // The shared button's own button takes the focus.
  const back = page.locator('settings-window .back-to-sections button');
  await expect(back).toBeFocused();
  await back.press('Enter');
  await expect(sections(page)).toBeVisible();
  // Onto the section just left, not the first row.
  await expect(section(page, 'Appearance')).toBeFocused();
});

const signatureField = (page: Page) => page.locator('settings-window alps-textarea textarea');

async function savedSignature(page: Page) {
  const response = await page.request.get('/settings');
  expect(response.ok()).toBeTruthy();
  return (await response.json()).Settings;
}

for (const action of ['reload', 'close tab']) {
  test(`a focused signature survives ${action} during the debounce interval`, async ({ page, context }) => {
    await login(page);
    let next = page;
    try {
      await openSettings(page, '#/settings/identity');
      const signature = `Ada\n${Date.now()}`;
      await signatureField(page).fill(signature);
      await expect(signatureField(page)).toBeFocused();
      if (action === 'close tab') {
        await page.close();
        next = await context.newPage();
        await next.goto('/#/settings/identity');
      } else {
        await page.reload();
      }
      await expect(signatureField(next)).toHaveValue(signature);
      await expect.poll(async () => (await savedSignature(next)).signature).toBe(signature);
    } finally {
      if (!next.isClosed()) await next.goto('about:blank');
      await resetSettings();
    }
  });
}

test('signature length is checked before saving, including non-ASCII text', async ({ page }) => {
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
    const signature = 'é'.repeat(2048);
    await signatureField(page).fill(signature + 'x');
    await expect(signatureField(page)).toHaveAttribute('aria-invalid', 'true');
    expect((await savedSignature(page)).signature).toBeUndefined();
    await signatureField(page).fill(signature);
    await expect(page.locator('settings-window')).toContainText('Autosaved');
    expect((await savedSignature(page)).signature).toBe(signature);
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('a rich signature round trips with a plain alternative and can be cleared', async ({ page }) => {
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
    const settings = page.locator('settings-window');
    await signatureField(page).fill('Ada\nEngines');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    await page.keyboard.press('ControlOrMeta+a');
    await settings.getByRole('button', { name: 'Bold', exact: true }).click();
    await expect(editor.locator('strong').first()).toContainText('Ada');
    await expect.poll(async () => (await savedSignature(page)).signature_html).toContain('<strong>');
    expect((await savedSignature(page)).signature).toBe('Ada\nEngines');
    await page.reload();
    await expect(editor.locator('strong').first()).toContainText('Ada');
    await settings.getByRole('radio', { name: 'Plain Text', exact: true }).click();
    await expect(signatureField(page)).toHaveValue('Ada\nEngines');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    await expect(editor.locator('strong').first()).toContainText('Ada');
    await editor.fill('');
    await closeButton(page).click();
    await expect.poll(async () => (await savedSignature(page)).signature).toBeUndefined();
    expect((await savedSignature(page)).signature_html).toBeUndefined();
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('a second signature edit survives closing the tab before the first response', async ({ page, context }) => {
  await login(page);
  let next = page;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  try {
    await openSettings(page, '#/settings/identity');
    await page.route('**/settings', async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response }).catch(() => {});
    });
    await signatureField(page).fill('First');
    await signatureField(page).press('Tab');
    await expect.poll(async () => (await savedSignature(page)).signature).toBe('First');
    await signatureField(page).fill('Second');
    await closeButton(page).click();
    await expect(win(page)).toHaveCount(0);
    await page.close();
    release();
    next = await context.newPage();
    await next.goto('/#/settings/identity');
    await expect(signatureField(next)).toHaveValue('Second');
    await expect.poll(async () => (await savedSignature(next)).signature).toBe('Second');
  } finally {
    release();
    if (!next.isClosed()) await next.goto('about:blank');
    await resetSettings();
  }
});

test('typing in a rich signature keeps the caret, including after deleting the last character', async ({ page }) => {
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    await page.keyboard.type('Contact');
    await expect(editor).toHaveText('Contact');
    await page.keyboard.press('ControlOrMeta+a');
    await settings.getByRole('button', { name: 'Insert Link' }).click();
    await settings.getByRole('textbox', { name: 'Link URL' }).fill('https://example.org');
    await settings.getByRole('button', { name: 'Apply' }).click();
    await expect(editor.locator('a')).toHaveText('Contact');
    await expect.poll(async () => (await savedSignature(page)).signature_html).toContain('https://example.org');
    await page.reload();
    await expect(editor.locator('a')).toHaveText('Contact');
    await editor.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('Replacement');
    await expect(editor).toHaveText('Replacement');
    await expect.poll(async () => (await savedSignature(page)).signature).toBe('Replacement');
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('pasting a formatted signature scales its embedded logo and preserves its position', async ({ page }) => {
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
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
      clipboardData.setData('text/html', `<p><b>Ada</b><img alt="Logo" src="${canvas.toDataURL()}">Engines</p>`);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    // Twice the pixels it is shown at, for a dense screen.
    await expect(editor.locator('img[src]')).toHaveJSProperty('naturalWidth', 640);
    await expect(settings).toContainText('Autosaved');
    await page.reload();
    const logo = editor.locator('img[alt="Logo"]');
    await expect(logo).toHaveJSProperty('naturalHeight', 160);
    await expect(logo).toHaveJSProperty('width', 320);
    await expect(editor.locator('strong')).toHaveText('Ada');
    expect(await logo.evaluate(img => [img.parentElement?.previousElementSibling?.textContent, img.parentElement?.nextSibling?.textContent])).toEqual(['Ada', 'Engines']);
    await logo.click();
    await page.keyboard.press('Delete');
    await expect(editor.locator('img[src]')).toHaveCount(0);
    await expect.poll(async () => (await savedSignature(page)).signature_html).not.toContain('data:image');
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('closing Settings while a pasted logo is decoding keeps the image', async ({ page }) => {
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    await editor.evaluate(el => {
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = async function () {
        HTMLImageElement.prototype.decode = decode;
        await new Promise<void>(resolve => window.addEventListener('finish-decode', () => resolve(), { once: true }));
        await decode.call(this);
      };
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', `<img src="${document.createElement('canvas').toDataURL()}">`);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    await closeButton(page).click();
    await page.evaluate(() => window.dispatchEvent(new Event('finish-decode')));
    await expect(win(page)).toHaveCount(0);
    await expect.poll(async () => (await savedSignature(page)).signature_html).toContain('data:image/png');
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('dragging the corner resizes only the selected signature image', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const editor = settings.locator('.ProseMirror');
    await editor.click();
    await editor.evaluate(el => {
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 160;
      const src = canvas.toDataURL();
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', `<img alt="First" src="${src}"> <img width="320" alt="Second" src="${src}">`);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    const first = editor.locator('img[alt="First"]');
    const second = editor.locator('img[alt="Second"]');
    // As wide as its height allows.
    await expect(second).toHaveJSProperty('width', 160);
    await second.click();
    await expect(second.locator('..')).toHaveCSS('outline-width', '2px');
    const slider = second.locator('..').getByRole('slider', { name: 'Image width' });
    const box = await boxOf(slider);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 40, y - 80, { steps: 8 });
    await page.mouse.up();
    const width = 120;
    await expect(slider).toHaveAttribute('aria-valuenow', '120');
    await expect(first).toHaveJSProperty('width', 80);
    await expect(second).toHaveJSProperty('height', 2 * width);
    await expect(settings).toContainText('Autosaved');
    await page.reload();
    await expect(first).toHaveJSProperty('width', 80);
    await expect(second).toHaveJSProperty('width', width);
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('a signature is inserted from a file and edited as its source, with its images made to fit', async ({ page }) => {
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    const preview = settings.locator('iframe').contentFrame();
    const leftOut = settings.locator('.left-out');
    const source = settings.getByRole('button', { name: 'Edit Source' });

    // Outlook's own encoding, a stylesheet, and an image beside the file.
    const insertFile = async () => {
      const chooser = page.waitForEvent('filechooser');
      await settings.getByRole('button', { name: 'Insert HTML File' }).click();
      await (await chooser).setFiles({
        name: 'signature.htm', mimeType: 'text/html',
        buffer: Buffer.from('<html><head><meta http-equiv=Content-Type content="text/html; charset=windows-1252"><style>p{color:red}</style></head>'
          + '<body><table><tr><td style="color:#0a7">Ren\xe9e</td><td><img src="signature_files/image001.png"></td></tr></table></body></html>', 'latin1'),
      });
    };
    // From the rich text, it is shown as it looks, and its source once asked for.
    await insertFile();
    await expect(preview.locator('td').first()).toHaveText('Ren\u00e9e');
    await expect(leftOut).toBeVisible();
    await expect(signatureField(page)).toBeHidden();
    await expect.poll(async () => (await savedSignature(page)).signature).toBe('Ren\u00e9e');
    // One toolbar, whose tools are on where they apply.
    const bold = settings.getByRole('button', { name: 'Bold', exact: true });
    const insertImage = settings.getByRole('button', { name: 'Insert Image' });
    await expect(source).toHaveAttribute('aria-pressed', 'false');
    await expect(bold).toBeDisabled();
    await expect(insertImage).toBeDisabled();
    await source.click();
    await expect(source).toHaveAttribute('aria-pressed', 'true');
    await expect(bold).toBeDisabled();
    await expect(insertImage).toBeEnabled();
    await expect(signatureField(page)).toBeFocused();
    expect(await signatureField(page).evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(0);
    await expect(signatureField(page)).toHaveValue(/^<table>.*Ren\u00e9e.*<\/table>$/s);
    // Into the source, the text keeps the image that is left out.
    await signatureField(page).fill('');
    await insertFile();
    await expect(signatureField(page)).toHaveValue(/image001\.png/);
    await expect(signatureField(page)).not.toHaveValue(/style>/);
    await expect(leftOut).toBeVisible();

    // The preview is as tall as what it shows. The text stays as it was typed
    // once it is saved and the settings are read back, and so does the caret.
    await expect.poll(async () => (await boxOf(settings.locator('iframe'))).height).toBeLessThan(100);
    await signatureField(page).fill('<p onclick="x()">Ada</p>');
    await expect.poll(async () => (await savedSignature(page)).signature_html).toBe('<p>Ada</p>');
    await signatureField(page).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(3, 3));
    await page.keyboard.type('id="a" ');
    await expect(signatureField(page)).toHaveValue('<p id="a" onclick="x()">Ada</p>');
    await expect.poll(async () => (await savedSignature(page)).signature_html).toBe('<p id="a">Ada</p>');
    await page.keyboard.type('class="b" ');
    await expect(signatureField(page)).toHaveValue('<p id="a" class="b" onclick="x()">Ada</p>');

    // An image in the source is scaled where it stands; a broken one is left out.
    const image = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 300;
      return canvas.toDataURL();
    });
    await signatureField(page).fill(`<div style="color:#0a7">Ada<img alt="Logo" src="${image}"><img alt="Broken" src="data:image/png;base64,AAAA"></div>`);
    await expect(preview.locator('img[alt="Logo"]')).toHaveJSProperty('naturalWidth', 640);
    await expect(preview.locator('img')).toHaveCount(1);
    await expect(leftOut).toBeVisible();
    await expect.poll(async () => (await savedSignature(page)).signature_html).toContain('alt="Logo"');
    const saved = await savedSignature(page);
    expect(saved.signature).toBe('Ada');
    expect(saved.signature_html).not.toContain('Broken');

    // Closed, the source changes nothing. A layout is still shown as it looks,
    // and what the rich text can hold is edited there.
    const editor = settings.locator('.ProseMirror');
    await source.click();
    await expect(signatureField(page)).toBeHidden();
    await expect(preview.locator('img[alt="Logo"]')).toBeVisible();
    await expect(editor).toHaveCount(0);
    expect((await savedSignature(page)).signature_html).toBe(saved.signature_html);

    // Removed, it leaves an empty rich text, and Undo puts it back as it was.
    await settings.getByRole('button', { name: 'Remove Signature' }).click();
    await expect(editor).toBeFocused();
    await expect.poll(async () => (await savedSignature(page)).signature).toBeUndefined();
    await settings.getByRole('button', { name: 'Undo' }).click();
    await expect(preview.locator('img[alt="Logo"]')).toBeVisible();
    await expect.poll(async () => (await savedSignature(page)).signature_html).toBe(saved.signature_html);
    await expect(settings).not.toContainText('Signature removed');
    await source.click();
    await signatureField(page).fill('<p><b>Ada</b></p>');
    await source.click();
    await expect(editor).toBeFocused();
    await expect(editor.locator('strong')).toHaveText('Ada');
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});

test('the largest signature is stored whole, and a longer one is refused in the editor', async ({ page }) => {
  await login(page);
  try {
    await openSettings(page, '#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radio', { name: 'Formatted' }).click();
    await settings.getByRole('button', { name: 'Edit Source' }).click();
    // 60 KiB as the server stores it, where each of the four brackets takes six bytes.
    const room = 60 * 1024 - '{"text":"Ada","html":""}'.length - '<p title=\\"\\">Ada</p>'.length - 4 * 5;
    const markup = (length: number) => `<p title="${'x'.repeat(length)}">Ada</p>`;
    await signatureField(page).fill(markup(room + 1));
    await expect(settings).toContainText('Signature too long');
    await signatureField(page).fill(markup(room));
    await expect(settings).not.toContainText('Signature too long');
    await expect.poll(async () => (await savedSignature(page)).signature_html?.length).toBe(markup(room).length);
    // From the server, not from this browser's copy.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await settings.getByRole('button', { name: 'Edit Source' }).click();
    await expect(signatureField(page)).toHaveValue(markup(room));
    await signatureField(page).fill('<p title="x">Ada</p>');
    await expect.poll(async () => (await savedSignature(page)).signature_html).toBe('<p title="x">Ada</p>');
  } finally {
    await page.goto('about:blank');
    await resetSettings();
  }
});
