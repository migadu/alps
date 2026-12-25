import { readFile } from 'node:fs/promises';
import { createMessage, decrypt, decryptKey, encrypt, generateKey, readKey, readMessage, readPrivateKey } from 'openpgp';
import { appendMessage, createAccount, deleteAccount, expect, signInAs, test, toast, waitForSent } from './fixtures';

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
