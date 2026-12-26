import type { Page } from '@playwright/test';
import { decrypt, decryptKey, generateKey, readMessage, readPrivateKey } from 'openpgp';
import { createAccount, deleteAccount, expect, signInAs, test, toast, waitForSent } from './fixtures';

const passphrase = 'test key passphrase';

/** An account with a key, or without one, and its composer. */
async function writer(page: Page, name: string, { withKey = true } = {}) {
  const account = { address: `${name}-${Date.now()}@example.test`, password: 'gpg-browser-password-123' };
  const { privateKey, publicKey } = await generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase,
  });
  const key = await decryptKey({ privateKey: await readPrivateKey({ armoredKey: privateKey }), passphrase });
  await createAccount(account);
  await signInAs(page, account.address, account.password);
  const saveKey = async () => {
    const saved = await page.request.post('/gpg/keys', {
      headers: { Origin: new URL(page.url()).origin }, data: { public_key: publicKey, encrypted_private_key: privateKey },
    });
    expect(saved.ok()).toBe(true);
  };
  if (withKey) await saveKey();

  const composer = page.locator('alps-floating-composer');
  const editor = composer.locator('.ProseMirror');
  const prompt = page.locator('ui-prompt');
  const decryptBlock = async (data: string) => {
    const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
    return String((await decrypt({ message: await readMessage({ armoredMessage: block }), decryptionKeys: key })).data);
  };
  return {
    account, saveKey, composer, editor, prompt, decryptBlock,
    image: editor.getByRole('img', { name: 'chart.png' }),
    lock: composer.locator('alps-icon-btn[title="Toggle GPG Encryption"]'),
    unlock: async () => {
      await prompt.locator('input').fill(passphrase);
      await prompt.getByRole('button', { name: 'Unlock' }).click();
      await expect(prompt).toHaveCount(0);
    },
    /** The one draft in Drafts, as the mail server holds it. */
    storedDraft: async () => {
      const listed = await (await page.request.get('/mailboxes/Drafts')).json();
      const messages: { UID: string }[] = listed.Messages ?? [];
      if (messages.length !== 1) return `${messages.length} drafts`;
      return (await page.request.get(`/mailboxes/Drafts/messages/${messages[0].UID}/raw`)).text();
    },
    write: async (subject: string, text: string) => {
      await page.locator('alps-folder-list alps-create-button').click();
      const to = composer.locator('alps-address-input input').first();
      await to.fill(account.address);
      await to.press('Enter');
      await composer.getByRole('button', { name: 'Toggle GPG Encryption' }).click();
      await composer.getByPlaceholder('Subject').fill(subject);
      await editor.press('ControlOrMeta+Home');
      await editor.pressSequentially(text);
    },
    attach: async (name: string, content: string) => {
      const chooser = page.waitForEvent('filechooser');
      await composer.getByRole('button', { name: 'Attach Files' }).click();
      await (await chooser).setFiles([{ name, mimeType: 'text/plain', buffer: Buffer.from(content) }]);
    },
    /** Pastes a picture of that width at the caret, as a file. */
    paste: (name: string, width: number) => editor.evaluate(async (el, { name, width }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = 40;
      canvas.getContext('2d')!.fillRect(0, 0, width, 40);
      const blob = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!)));
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([blob], name, { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, composed: true, cancelable: true }));
    }, { name, width }),
  };
}

test('a draft written with the lock on is encrypted on the server, and opens again with all it had', async ({ page }) => {
  const w = await writer(page, 'gpg-draft');
  const subject = `Draft ${Date.now()}`;
  try {
    await w.write(subject, 'The engine runs on cards. ');
    await w.paste('chart.png', 200);
    await w.attach('notes.txt', 'remember the milk');

    // Saved on its own, without a word.
    await expect.poll(async () => {
      const draft = await w.storedDraft();
      return draft.includes('BEGIN PGP') ? await w.decryptBlock(draft) : draft;
    }, { timeout: 20_000 }).toContain('filename="notes.txt"');
    const draft = await w.storedDraft();
    expect((await w.decryptBlock(draft)).match(/filename="[^"]+"/g)).toEqual(['filename="chart.png"', 'filename="notes.txt"']);
    expect(draft).toMatch(/^Content-Type: multipart\/encrypted;/im);
    expect(draft).toContain(`Subject: ${subject}`);
    expect(draft).not.toMatch(/runs on cards|chart\.png|notes\.txt|image\/png|text\/(?:html|plain)/i);
    await expect(w.prompt).toHaveCount(0);
    await w.composer.getByRole('button', { name: 'Save & close' }).click();
    await expect(w.composer).toHaveCount(0);

    // Opened by another page, which has the key to unlock.
    await page.reload();
    await page.locator('alps-folder-list .folder-item[title="Drafts"]').click();
    await page.locator('alps-message-list .message-item').filter({ hasText: subject }).click();
    await w.unlock();
    const reader = page.locator('alps-message-reader');
    await expect(reader.frameLocator('.reader-iframe').locator('body')).toContainText('The engine runs on cards.');
    await reader.getByRole('button', { name: 'Edit Draft' }).first().click();
    await expect(w.editor).toContainText('The engine runs on cards.');
    await expect(w.image).toHaveJSProperty('naturalWidth', 200);
    await expect(w.composer.locator('alps-attachment-pill')).toHaveText([/notes\.txt/]);
    await expect(w.lock).toHaveAttribute('active');

    // The lock turned off: the draft becomes one that any mail program reads.
    await w.lock.click();
    await expect(w.lock).not.toHaveAttribute('active');
    await expect.poll(w.storedDraft, { timeout: 20_000 }).toContain('filename=notes.txt');
    const readable = (await w.storedDraft()).toLowerCase();
    expect(readable).toContain('chart.png');
    expect(readable).not.toContain('begin pgp');
    await expect(w.image).toHaveJSProperty('naturalWidth', 200);

    // And on again, and sent.
    await w.lock.click();
    await expect.poll(w.storedDraft, { timeout: 20_000 }).toContain('BEGIN PGP');
    await w.composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
    await toast(page, 'Message is being sent').locator('.dismiss-btn').click();
    const { data } = await waitForSent(m => m.data.includes(subject), 20_000);
    expect(data).toMatch(/^Content-Type: multipart\/encrypted;/im);
    const sent = await w.decryptBlock(data);
    expect(sent).toContain('filename="notes.txt"');
    expect(sent).toContain(Buffer.from('remember the milk').toString('base64'));
    expect(sent).toContain('filename="chart.png"');
    await expect.poll(w.storedDraft).toBe('0 drafts');
  } finally {
    await deleteAccount(w.account.address);
  }
});

test('a window restored after a reload saves its encrypted files again once the key is unlocked', async ({ page }) => {
  const w = await writer(page, 'gpg-restored');
  const subject = `Restored ${Date.now()}`;
  try {
    await w.write(subject, 'Before the reload. ');
    await w.paste('chart.png', 200);
    await w.attach('notes.txt', 'remember the milk');
    await expect.poll(async () => {
      const draft = await w.storedDraft();
      return draft.includes('BEGIN PGP') && (await w.decryptBlock(draft)).includes('filename="notes.txt"');
    }, { timeout: 20_000 }).toBe(true);

    await page.reload();
    await expect(w.composer.locator('alps-attachment-pill')).toHaveText([/notes\.txt/]);
    await expect(w.lock).toHaveAttribute('active');
    await w.editor.press('ControlOrMeta+Home');
    await w.editor.pressSequentially('After it. ');
    const notice = toast(page, 'The draft is not saved.');
    await expect(notice).toBeVisible({ timeout: 10_000 });
    await expect(w.prompt).toHaveCount(0);
    await notice.getByRole('button', { name: 'Unlock' }).click();
    await expect(notice).toHaveCount(0);
    await w.unlock();

    await expect.poll(async () => {
      const text = await w.decryptBlock(await w.storedDraft());
      const plain = /text\/plain; charset=utf-8\r?\n[^\r\n]+\r?\n\r?\n([^-]+)/.exec(text)?.[1] ?? '';
      return [Buffer.from(plain, 'base64').toString().includes('After it.'), ...(text.match(/filename="[^"]+"/g) ?? [])];
    }, { timeout: 20_000 }).toEqual([true, 'filename="chart.png"', 'filename="notes.txt"']);
    await w.composer.getByRole('button', { name: 'Save & close' }).click();
    await expect(w.composer).toHaveCount(0);
  } finally {
    await deleteAccount(w.account.address);
  }
});

test('without a key the draft is not stored, and the window stays open until there is one', async ({ page }) => {
  const w = await writer(page, 'gpg-no-key', { withKey: false });
  try {
    await w.write(`Kept ${Date.now()}`, 'Only here.');
    await w.composer.getByRole('button', { name: 'Save & close' }).click();
    await expect(toast(page, 'No private GPG key is stored').first()).toBeVisible();
    await expect(w.editor).toContainText('Only here.');
    expect(await w.storedDraft()).toBe('0 drafts');

    await w.saveKey();
    await w.composer.getByRole('button', { name: 'Save & close' }).click();
    await expect(w.composer).toHaveCount(0);
    expect(await w.storedDraft()).toContain('BEGIN PGP');
  } finally {
    await deleteAccount(w.account.address);
  }
});
