import { readFile } from 'node:fs/promises';
import type { Locator, Request } from '@playwright/test';
import { createMessage, decrypt, decryptKey, encrypt, generateKey, readKey, readMessage, readPrivateKey } from 'openpgp';
import { allowConsoleErrors, appendMessage, createAccount, deleteAccount, expect, signInAs, test, toast, waitForSent } from './fixtures';

test('the reader decrypts the MIME entity inside multipart/encrypted', async ({ page }) => {
  const account = { address: `gpg-mime-${Date.now()}@example.test`, password: 'gpg-browser-password-123' };
  const passphrase = 'test key passphrase';
  const { privateKey, publicKey } = await generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase,
  });
  const entity = [
    'Content-Type: multipart/mixed; boundary="inside"', '',
    '--inside', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '',
    'A caf=C3=A9 with <p>literal tags</p>.',
    '--inside', 'Content-Type: application/octet-stream', 'Content-Disposition: attachment; filename="notes.txt"', '',
    'These notes are separate.', '--inside--', '',
  ].join('\r\n');
  const encrypted = await encrypt({
    message: await createMessage({ binary: new TextEncoder().encode(entity) }),
    encryptionKeys: await readKey({ armoredKey: publicKey }),
  });
  const subject = `PGP MIME ${Date.now()}`;
  await createAccount(account);
  try {
    await appendMessage([
      'From: Ada <ada@remote.test>', `To: ${account.address}`, `Subject: ${subject}`,
      `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0',
      'Content-Type: multipart/encrypted; protocol="application/pgp-encrypted"; boundary="outside"', '',
      '--outside', 'Content-Type: application/pgp-encrypted', '', 'Version: 1', '',
      '--outside', 'Content-Type: application/octet-stream; name="encrypted.asc"', '',
      encrypted.trim().replace(/\r?\n/g, '\r\n'), '--outside--', '',
    ].join('\r\n'), 'INBOX', account);
    await signInAs(page, account.address, account.password);
    const saved = await page.request.post('/gpg/keys', {
      headers: { Origin: new URL(page.url()).origin },
      data: { public_key: publicKey, encrypted_private_key: privateKey },
    });
    expect(saved.ok()).toBe(true);
    await page.locator('alps-message-list .message-item').filter({ hasText: subject }).click();
    const prompt = page.locator('ui-prompt');
    await expect(prompt.locator('input')).toBeVisible();
    await prompt.locator('input').fill(passphrase);
    await prompt.getByRole('button', { name: 'Unlock' }).click();
    const reader = page.locator('alps-message-reader');
    await expect(reader.locator('alps-banner')).toContainText(['end-to-end encrypted with GPG']);
    await expect(reader.locator('alps-banner')).toContainText(['The decrypted content is unsigned.']);
    const body = reader.frameLocator('.reader-iframe').locator('body');
    await expect(body).toHaveText('A café with <p>literal tags</p>.');
    expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('literal tags');

    const download = page.waitForEvent('download');
    await reader.getByRole('button', { name: /notes\.txt/ }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('notes.txt');
    expect((await readFile(await file.path(), 'utf8')).trim()).toBe('These notes are separate.');
  } finally {
    await deleteAccount(account.address);
  }
});

test('a rich-text message is sent encrypted as PGP/MIME, and read back from Sent with its formatting', async ({ page }) => {
  const account = { address: `gpg-send-${Date.now()}@example.test`, password: 'gpg-browser-password-123' };
  const passphrase = 'test key passphrase';
  const { privateKey, publicKey } = await generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase,
  });
  const subject = `PGP MIME sent ${Date.now()}`;
  await createAccount(account);
  try {
    await signInAs(page, account.address, account.password);
    const saved = await page.request.post('/gpg/keys', {
      headers: { Origin: new URL(page.url()).origin },
      data: { public_key: publicKey, encrypted_private_key: privateKey },
    });
    expect(saved.ok()).toBe(true);

    // To the account's own address, whose key needs no contact.
    await page.locator('alps-folder-list alps-create-button').click();
    const composer = page.locator('alps-floating-composer');
    const to = composer.locator('alps-address-input input').first();
    await to.fill(account.address);
    await to.press('Enter');
    await composer.getByPlaceholder('Subject').fill(subject);
    const editor = composer.locator('.ProseMirror');
    await editor.click();
    await editor.pressSequentially('Nu skall det vara ');
    await page.keyboard.press('ControlOrMeta+b');
    await editor.pressSequentially('krypterat');
    await page.keyboard.press('ControlOrMeta+b');
    await editor.press('Enter');
    await editor.pressSequentially('Use a <br> tag. Hälsningar');
    await composer.getByRole('button', { name: 'Toggle GPG Encryption' }).click();
    await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
    // Dismissing the toast skips the Undo countdown.
    await toast(page, 'Message is being sent').locator('.dismiss-btn').click();
    const prompt = page.locator('ui-prompt');
    await prompt.locator('input').fill(passphrase);
    await prompt.getByRole('button', { name: 'Unlock' }).click();

    const { data } = await waitForSent(m => m.data.includes(subject), 20_000);
    const head = data.split(/\r?\n\r?\n/, 1)[0].replace(/\r?\n[ \t]+/g, ' ');
    expect(head).toMatch(/^Content-Type: multipart\/encrypted;.*protocol="application\/pgp-encrypted"/im);
    expect(data).toContain('Content-Type: application/pgp-encrypted');
    expect(data).toContain('-----BEGIN PGP MESSAGE-----');
    for (const readable of ['krypterat', 'Nu skall', 'text/html', 'text/plain']) expect(data).not.toContain(readable);

    // As another client reads it: the armored block is a signed MIME entity.
    const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
    const opened = await decrypt({
      message: await readMessage({ armoredMessage: block }),
      decryptionKeys: await decryptKey({ privateKey: await readPrivateKey({ armoredKey: privateKey }), passphrase }),
      verificationKeys: await readKey({ armoredKey: publicKey }),
    });
    await opened.signatures[0].verified;
    expect(opened.data).toMatch(/^Content-Type: multipart\/alternative;/);
    expect(opened.data).toContain('Content-Type: text/plain; charset=utf-8');
    expect(opened.data).toContain('Content-Type: text/html; charset=utf-8');

    // The key is unlocked now, so the copy in Sent opens without a prompt.
    await expect(composer).toHaveCount(0);
    await page.locator('alps-folder-list .folder-item[title="Sent"]').click();
    await page.locator('alps-message-list .message-item').filter({ hasText: subject }).click();
    const reader = page.locator('alps-message-reader');
    await expect(reader.locator('alps-banner')).toContainText(['end-to-end encrypted with GPG']);
    await expect(reader.locator('alps-banner')).toContainText(['Signature on the decrypted content verified']);
    const fingerprint = (await readKey({ armoredKey: publicKey })).getFingerprint();
    await expect(reader.locator('alps-banner bdi')).toHaveText(fingerprint);
    const body = reader.frameLocator('.reader-iframe').locator('body');
    await expect(body.locator('strong')).toHaveText('krypterat');
    await expect(body).toContainText('Use a <br> tag. Hälsningar');
  } finally {
    await deleteAccount(account.address);
  }
});

test('images in the text are encrypted with it, and shown in the copy in Sent', async ({ page }) => {
  const account = { address: `gpg-images-${Date.now()}@example.test`, password: 'gpg-browser-password-123' };
  const { privateKey, publicKey } = await generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase: 'test key passphrase',
  });
  const subject = `PGP MIME images ${Date.now()}`;
  await createAccount(account);
  try {
    await signInAs(page, account.address, account.password);
    const saved = await page.request.post('/gpg/keys', {
      headers: { Origin: new URL(page.url()).origin },
      data: { public_key: publicKey, encrypted_private_key: privateKey },
    });
    expect(saved.ok()).toBe(true);

    /** Pastes a picture of that width into an editor, as a file. */
    const paste = (editor: Locator, name: string, width: number) => editor.evaluate(async (el, { name, width }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = 40;
      canvas.getContext('2d')!.fillRect(0, 0, width, 40);
      const blob = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!)));
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([blob], name, { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, composed: true, cancelable: true }));
    }, { name, width });

    await page.goto('/#/settings/identity');
    const settings = page.locator('settings-window');
    await settings.getByRole('radiogroup', { name: 'Signature' }).getByRole('radio', { name: 'Formatted' }).click();
    await settings.locator('.ProseMirror').click();
    await paste(settings.locator('.ProseMirror'), 'logo.png', 120);
    await expect(settings.locator('.ProseMirror img[src]')).toHaveJSProperty('naturalWidth', 120);
    await expect(settings).toContainText('Autosaved');
    await settings.locator('.close-btn').click();

    await page.locator('alps-folder-list alps-create-button').click();
    const composer = page.locator('alps-floating-composer');
    const to = composer.locator('alps-address-input input').first();
    await to.fill(account.address);
    await to.press('Enter');
    await composer.getByPlaceholder('Subject').fill(subject);
    const editor = composer.locator('.ProseMirror');
    await editor.press('ControlOrMeta+Home');
    await editor.pressSequentially('See the chart: ');
    // The upload ends in a draft save: both images are parts of the draft then.
    const draft = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/messages' && r.ok());
    await paste(editor, 'skärmbild.png', 200);
    await draft;
    await expect(editor.locator('img[src]')).toHaveCount(2);
    await composer.getByRole('button', { name: 'Toggle GPG Encryption' }).click();
    await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
    await toast(page, 'Message is being sent').locator('.dismiss-btn').click();
    const prompt = page.locator('ui-prompt');
    await prompt.locator('input').fill('test key passphrase');
    await prompt.getByRole('button', { name: 'Unlock' }).click();

    const { data } = await waitForSent(m => m.data.includes(subject), 20_000);
    expect(data).toMatch(/^Content-Type: multipart\/encrypted;/im);
    for (const readable of ['image/png', 'skärmbild', 'skarmbild', 'signature.png', 'Content-Id: ', 'See the chart']) {
      expect(data.toLowerCase()).not.toContain(readable.toLowerCase());
    }
    const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
    const opened = await decrypt({
      message: await readMessage({ armoredMessage: block }),
      decryptionKeys: await decryptKey({ privateKey: await readPrivateKey({ armoredKey: privateKey }), passphrase: 'test key passphrase' }),
    });
    expect(opened.data).toMatch(/^Content-Type: multipart\/related; type="multipart\/alternative";/);
    expect(String(opened.data).match(/^Content-ID: <[^>]+@alps>/gm)).toHaveLength(2);
    expect(opened.data).toContain("filename*=UTF-8''sk%C3%A4rmbild.png");

    await expect(composer).toHaveCount(0);
    await page.locator('alps-folder-list .folder-item[title="Sent"]').click();
    await page.locator('alps-message-list .message-item').filter({ hasText: subject }).click();
    const reader = page.locator('alps-message-reader');
    await expect(reader.locator('alps-banner')).toContainText(['end-to-end encrypted with GPG']);
    const images = reader.frameLocator('.reader-iframe').locator('body img');
    await expect(images).toHaveCount(2);
    await expect(images.nth(0)).toHaveJSProperty('naturalWidth', 200);
    await expect(images.nth(1)).toHaveJSProperty('naturalWidth', 120);
    await expect(reader.locator('.gpg-downloads')).toHaveCount(0);
  } finally {
    await deleteAccount(account.address);
  }
});

test('an encrypted reply or forward holds the images its quote shows, and no file nobody saw', async ({ page }) => {
  const account = { address: `gpg-quote-${Date.now()}@example.test`, password: 'gpg-browser-password-123' };
  const { privateKey, publicKey } = await generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase: 'test key passphrase',
  });
  const key = await decryptKey({ privateKey: await readPrivateKey({ armoredKey: privateKey }), passphrase: 'test key passphrase' });
  // The image has no Content-Disposition: the server lists it as a file, and
  // the text shows it. The report is filed inline and shown nowhere.
  const chart = [
    'Content-Type: image/png; name="chart.png"', 'Content-ID: <chart@remote.test>', 'Content-Transfer-Encoding: base64', '',
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  ];
  const report = [
    'Content-Type: application/pdf; name="report.pdf"', 'Content-ID: <report@remote.test>',
    'Content-Disposition: inline; filename="report.pdf"', 'Content-Transfer-Encoding: base64', '', 'JVBERi0xLjQK',
  ];
  const original = (subject: string, ...parts: string[][]) => [
    `From: ${account.address}`, `To: ${account.address}`, `Subject: ${subject}`, `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now()}.${parts.length}@remote.test>`, 'MIME-Version: 1.0', 'Content-Type: multipart/related; boundary="rel"', '',
    '--rel', 'Content-Type: text/html; charset=utf-8', '', '<p>Figures <img src="cid:chart@remote.test"></p>',
    ...parts.flatMap(part => ['--rel', ...part]), '--rel--', '',
  ].join('\r\n');
  const stamp = Date.now();
  await createAccount(account);
  try {
    await appendMessage(original(`Report ${stamp}`, chart, report), 'INBOX', account);
    await appendMessage(original(`Chart ${stamp}`, chart), 'INBOX', account);
    await signInAs(page, account.address, account.password);
    const saved = await page.request.post('/gpg/keys', {
      headers: { Origin: new URL(page.url()).origin },
      data: { public_key: publicKey, encrypted_private_key: privateKey },
    });
    expect(saved.ok()).toBe(true);
    const reader = page.locator('alps-message-reader');
    const composer = page.locator('alps-floating-composer');

    /** Answers a message of the inbox with encryption on, and opens what was sent. */
    const answer = async (action: 'Reply' | 'Forward', subject: string, chips: RegExp[], locked: boolean) => {
      await page.locator('alps-message-list .message-item').filter({ hasText: subject }).last().click();
      await expect(reader.frameLocator('.reader-iframe').locator('img')).toHaveJSProperty('naturalWidth', 1);
      if (action === 'Forward') await reader.locator('alps-icon-btn.more-btn').first().click();
      await reader.getByRole('button', { name: action, exact: true }).first().click();
      await expect(composer.locator('alps-attachment-pill')).toHaveText(chips);
      if (action === 'Forward') {
        const to = composer.locator('alps-address-input input').first();
        await to.fill(account.address);
        await to.press('Enter');
      }
      await composer.getByRole('button', { name: 'Toggle GPG Encryption' }).click();
      await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
      await toast(page, 'Message is being sent').locator('.dismiss-btn').click();
      if (locked) {
        await page.locator('ui-prompt input').fill('test key passphrase');
        await page.locator('ui-prompt').getByRole('button', { name: 'Unlock' }).click();
      }
      const { data } = await waitForSent(m => m.data.includes(subject), 20_000);
      await expect(composer).toHaveCount(0);
      const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
      return String((await decrypt({ message: await readMessage({ armoredMessage: block }), decryptionKeys: key })).data);
    };

    const reply = await answer('Reply', `Report ${stamp}`, [], true);
    expect(reply).toContain('Content-ID: <chart@remote.test>');
    expect(reply).not.toMatch(/report\.pdf|application\/pdf/);

    const forward = await answer('Forward', `Chart ${stamp}`, [/chart\.png/], false);
    expect(forward).toContain('Content-ID: <chart@remote.test>');
    expect(forward).toContain('filename="chart.png"');
  } finally {
    await deleteAccount(account.address);
  }
});

test('attached files are encrypted with the message, and downloaded from the copy in Sent', async ({ page }) => {
  const account = { address: `gpg-files-${Date.now()}@example.test`, password: 'gpg-browser-password-123' };
  const { privateKey, publicKey } = await generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase: 'test key passphrase',
  });
  const key = await decryptKey({ privateKey: await readPrivateKey({ armoredKey: privateKey }), passphrase: 'test key passphrase' });
  const stamp = Date.now();
  const report = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 256));
  await createAccount(account);
  try {
    await signInAs(page, account.address, account.password);
    const saved = await page.request.post('/gpg/keys', {
      headers: { Origin: new URL(page.url()).origin },
      data: { public_key: publicKey, encrypted_private_key: privateKey },
    });
    expect(saved.ok()).toBe(true);
    const composer = page.locator('alps-floating-composer');
    const reader = page.locator('alps-message-reader');
    const savesDraft = (request: Request) => request.method() === 'POST' && new URL(request.url()).pathname === '/messages'
      && !!request.postDataBuffer()?.includes('name="save_as_draft"');

    const write = async (subject: string) => {
      await page.locator('alps-folder-list alps-create-button').click();
      const to = composer.locator('alps-address-input input').first();
      await to.fill(account.address);
      await to.press('Enter');
      await composer.getByPlaceholder('Subject').fill(subject);
      await composer.locator('.ProseMirror').click();
      await composer.locator('.ProseMirror').pressSequentially('The report is attached.');
    };
    const attach = async (...files: { name: string; mimeType: string; buffer: Buffer }[]) => {
      const chooser = page.waitForEvent('filechooser');
      await composer.getByRole('button', { name: 'Attach Files' }).click();
      await (await chooser).setFiles(files);
      await expect(composer.locator('alps-attachment-pill')).toHaveCount(files.length);
    };
    /** Sends what is written with encryption on, and opens what the SMTP server received. */
    const send = async (subject: string, locked: boolean) => {
      await composer.getByRole('button', { name: 'Toggle GPG Encryption' }).click();
      await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
      await toast(page, 'Message is being sent').locator('.dismiss-btn').click();
      if (locked) {
        await page.locator('ui-prompt input').fill('test key passphrase');
        await page.locator('ui-prompt').getByRole('button', { name: 'Unlock' }).click();
      }
      const { data } = await waitForSent(m => m.data.includes(subject), 20_000);
      await expect(composer).toHaveCount(0);
      expect(data).toMatch(/^Content-Type: multipart\/encrypted;/im);
      expect(data).not.toMatch(/report\.pdf|application\/pdf|notes|text\/plain|multipart\/mixed/i);
      const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
      return String((await decrypt({ message: await readMessage({ armoredMessage: block }), decryptionKeys: key })).data);
    };

    // The upload ends in a draft save, and both files are read back from it.
    const fromDraft = `PGP MIME files ${stamp}`;
    await write(fromDraft);
    const draft = page.waitForResponse(r => savesDraft(r.request()) && !!r.request().postDataBuffer()?.includes('attachment-uuids') && r.ok());
    await attach(
      { name: 'report.pdf', mimeType: 'application/pdf', buffer: report },
      { name: 'años — notes.txt', mimeType: 'text/plain', buffer: Buffer.from('remember the milk') },
    );
    await draft;
    const opened = await send(fromDraft, true);
    expect(opened).toMatch(/^Content-Type: multipart\/mixed;/);
    expect(opened).toMatch(/Content-Disposition: attachment;\r?\n filename="report\.pdf"/);

    await page.locator('alps-folder-list .folder-item[title="Sent"]').click();
    await page.locator('alps-message-list .message-item').filter({ hasText: fromDraft }).click();
    await expect(reader.locator('alps-banner')).toContainText(['end-to-end encrypted with GPG']);
    await expect(reader.frameLocator('.reader-iframe').locator('body')).toContainText('The report is attached.');
    await expect(reader.locator('.gpg-downloads alps-button')).toHaveText(['report.pdf', 'años — notes.txt']);
    const download = page.waitForEvent('download');
    await reader.locator('.gpg-downloads').getByRole('button', { name: /report\.pdf/ }).click();
    expect(await readFile(await (await download).path())).toEqual(report);

    // Without a saved draft, the file is taken from the page it was added in.
    allowConsoleErrors(page, /Failed to save draft|status of 500/);
    await page.route('**/messages', route => savesDraft(route.request())
      ? route.fulfill({ status: 500, json: { error: 'no draft is saved here' } }) : route.fallback());
    const fromPage = `PGP MIME unsaved ${stamp}`;
    await write(fromPage);
    const refused = page.waitForResponse(r => savesDraft(r.request()) && !!r.request().postDataBuffer()?.includes('attachment-uuids'));
    await attach({ name: 'report.pdf', mimeType: 'application/pdf', buffer: report });
    await refused;
    const uploads = page.waitForRequest(r => r.method() === 'DELETE' && new URL(r.url()).pathname.startsWith('/attachments/'));
    expect(await send(fromPage, false)).toContain(report.toString('base64').slice(0, 76));
    // The message names no upload, so the page has the server drop it.
    await uploads;
  } finally {
    await deleteAccount(account.address);
  }
});
