import { createMessage, decrypt, encrypt, generateKey, readKey, readMessage } from 'openpgp';
import { appendMessage, createAccount, deleteAccount, expect, signInAs, test, toast, waitForSent } from './fixtures';

test('a reply to an encrypted message starts encrypted, and goes out so', async ({ page }) => {
  const stamp = Date.now();
  const account = { address: `gpg-reply-${stamp}@example.test`, password: 'gpg-browser-password-123' };
  const ada = `ada-${stamp}@remote.test`;
  const passphrase = 'test key passphrase';
  const own = await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase });
  const theirs = await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: ada }], format: 'object' });
  const encrypted = await encrypt({
    message: await createMessage({ text: 'Content-Type: text/plain; charset=utf-8\r\n\r\nShall we meet at noon?\r\n' }),
    encryptionKeys: await readKey({ armoredKey: own.publicKey }), signingKeys: theirs.privateKey,
  });
  const subject = `Noon ${stamp}`;
  const received = (name: string, type: string, body: string[]) => appendMessage([
    `From: Ada <${ada}>`, `To: ${account.address}`, `Subject: ${name}`, `Message-ID: <${name.replace(/ /g, '-')}@remote.test>`,
    `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', `Content-Type: ${type}`, '', ...body, '',
  ].join('\r\n'), 'INBOX', account);

  await createAccount(account);
  try {
    await received(`Plain ${stamp}`, 'text/plain; charset=utf-8', ['Not encrypted.']);
    await received(subject, 'multipart/encrypted; protocol="application/pgp-encrypted"; boundary="outside"', [
      '--outside', 'Content-Type: application/pgp-encrypted', '', 'Version: 1', '',
      '--outside', 'Content-Type: application/octet-stream; name="encrypted.asc"', '',
      encrypted.trim().replace(/\r?\n/g, '\r\n'), '--outside--',
    ]);
    await signInAs(page, account.address, account.password);
    const headers = { Origin: new URL(page.url()).origin };
    for (const [path, data] of [
      ['/gpg/keys', { public_key: own.publicKey, encrypted_private_key: own.privateKey }],
      ['/contacts/create', { name: 'Ada', email: ada, public_key: theirs.publicKey.armor() }],
    ] as const) expect((await page.request.post(path, { headers, data })).ok()).toBe(true);

    const rows = page.locator('alps-message-list .message-item');
    const reader = page.locator('alps-message-reader');
    const composer = page.locator('alps-floating-composer');
    const lock = composer.locator('alps-icon-btn[title="Toggle GPG Encryption"]');

    // An ordinary message first: its reply starts with the lock off.
    await rows.filter({ hasText: `Plain ${stamp}` }).click();
    await expect(reader).toContainText('Not encrypted.');
    await reader.getByRole('button', { name: 'Reply', exact: true }).first().click();
    await expect(lock).toBeVisible();
    await expect(lock).not.toHaveAttribute('active');
    await composer.locator('.send-actions').getByRole('button', { name: 'Discard', exact: true }).click();
    await composer.locator('ui-confirm').getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(composer).toHaveCount(0);

    await rows.filter({ hasText: subject }).click();
    const prompt = page.locator('ui-prompt');
    await prompt.locator('input').fill(passphrase);
    await prompt.getByRole('button', { name: 'Unlock' }).click();
    await expect(reader.frameLocator('.reader-iframe').locator('body')).toContainText('Shall we meet at noon?');
    await reader.getByRole('button', { name: 'Reply', exact: true }).first().click();
    await expect(lock).toHaveAttribute('active');

    await composer.locator('.ProseMirror').press('ControlOrMeta+Home');
    await composer.locator('.ProseMirror').pressSequentially('Noon suits me.');
    await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
    await toast(page, 'Message is being sent').locator('.dismiss-btn').click();

    const { data } = await waitForSent(m => m.data.includes(subject), 20_000);
    expect(data).toMatch(/^Content-Type: multipart\/encrypted;/im);
    expect(data).not.toContain('Noon suits me.');
    const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
    const opened = await decrypt({ message: await readMessage({ armoredMessage: block }), decryptionKeys: theirs.privateKey });
    expect(String(opened.data)).toContain('multipart/alternative');
  } finally {
    await deleteAccount(account.address);
  }
});
