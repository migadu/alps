import { createMessage, decrypt, encrypt, generateKey, readKey, readMessage } from 'openpgp';
import { appendMessage, createAccount, deleteAccount, expect, signInAs, test, toast, waitForSent } from './fixtures';

test('a reply to an encrypted message starts encrypted, quotes it, and goes out so', async ({ page }) => {
  const stamp = Date.now();
  const account = { address: `gpg-reply-${stamp}@example.test`, password: 'gpg-browser-password-123' };
  const ada = `ada-${stamp}@remote.test`;
  const passphrase = 'test key passphrase';
  const own = await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase });
  const theirs = await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: ada }], format: 'object' });
  const seal = async (...lines: string[]) => (await encrypt({
    message: await createMessage({ text: lines.join('\r\n') }),
    encryptionKeys: await readKey({ armoredKey: own.publicKey }), signingKeys: theirs.privateKey,
  })).trim().replace(/\r?\n/g, '\r\n');
  const encryptedParts = (block: string) => [
    '--outside', 'Content-Type: application/pgp-encrypted', '', 'Version: 1', '',
    '--outside', 'Content-Type: application/octet-stream; name="encrypted.asc"', '', block, '--outside--',
  ];
  const pgpMime = 'multipart/encrypted; protocol="application/pgp-encrypted"; boundary="outside"';
  const subject = `Noon ${stamp}`;
  const figures = `Figures ${stamp}`;
  const received = (name: string, type: string, body: string[]) => appendMessage([
    `From: Ada <${ada}>`, `To: ${account.address}`, `Subject: ${name}`, `Message-ID: <${name.replace(/ /g, '-')}@remote.test>`,
    `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', `Content-Type: ${type}`, '', ...body, '',
  ].join('\r\n'), 'INBOX', account);

  await createAccount(account);
  try {
    await received(`Plain ${stamp}`, 'text/plain; charset=utf-8', ['Not encrypted.']);
    await received(subject, pgpMime, encryptedParts(await seal('Content-Type: text/plain; charset=utf-8', '', 'Shall we meet at noon?', '')));
    await received(figures, pgpMime, encryptedParts(await seal(
      'Content-Type: multipart/related; boundary="rel"', '', '--rel', 'Content-Type: text/html; charset=utf-8', '',
      '<p>The <b>figures</b> <img src="cid:chart@remote.test"></p>',
      '--rel', 'Content-Type: image/png; name="chart.png"', 'Content-ID: <chart@remote.test>', 'Content-Transfer-Encoding: base64', '',
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', '--rel--', '',
    )));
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
    await expect(composer.locator('.ProseMirror blockquote')).toHaveText('Shall we meet at noon?');

    // The quote would go out readable with the lock off, so that is asked about.
    await lock.click();
    const question = page.locator('ui-confirm');
    await expect(question).toContainText('This reply may quote text from an encrypted message.');
    await question.getByRole('button', { name: 'Cancel' }).click();
    await expect(question).toHaveCount(0);
    await expect(lock).toHaveAttribute('active');

    await composer.locator('.ProseMirror').press('ControlOrMeta+Home');
    await composer.locator('.ProseMirror').pressSequentially('Noon suits me.');
    await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
    await toast(page, 'Message is being sent').locator('.dismiss-btn').click();

    /** What the recipient reads: the parts of the message that was sent, decoded. */
    const sent = async (about: string) => {
      const { data } = await waitForSent(m => m.data.includes(about), 20_000);
      expect(data).toMatch(/^Content-Type: multipart\/encrypted;/im);
      expect(data).not.toMatch(/suits me|meet at noon|figures</);
      const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
      const opened = await decrypt({ message: await readMessage({ armoredMessage: block }), decryptionKeys: theirs.privateKey });
      const entity = String(opened.data);
      expect(entity).toContain('multipart/alternative');
      const part = (type: string) => Buffer.from(
        new RegExp(`Content-Type: ${type}[^]*?\\r?\\n\\r?\\n([A-Za-z0-9+/=\\r\\n]+)`).exec(entity)![1], 'base64').toString();
      return { entity, text: part('text/plain'), html: part('text/html') };
    };
    const noon = await sent(subject);
    expect(noon.text).toMatch(/Noon suits me\.[^]*Ada wrote:[^]*Shall we meet at noon\?/);
    expect(noon.html).toContain('Shall we meet at noon?');
    await expect(composer).toHaveCount(0);

    // Written in rich text, it is quoted with its formatting and its image.
    await rows.filter({ hasText: figures }).click();
    await expect(reader.frameLocator('.reader-iframe').locator('b')).toHaveText('figures');
    await reader.getByRole('button', { name: 'Reply', exact: true }).first().click();
    const quote = composer.frameLocator('.quoted-message iframe');
    await expect(quote.locator('b')).toHaveText('figures');
    await expect(quote.locator('img')).toHaveJSProperty('naturalWidth', 1);
    await expect(composer.locator('alps-attachment-pill')).toHaveCount(0);
    await composer.locator('.ProseMirror').press('ControlOrMeta+Home');
    await composer.locator('.ProseMirror').pressSequentially('Thank you.');
    await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
    await toast(page, 'Message is being sent').locator('.dismiss-btn').click();
    const thanks = await sent(figures);
    expect(thanks.html).toContain('<b>figures</b> <img src="cid:chart@remote.test">');
    expect(thanks.entity).toContain('Content-ID: <chart@remote.test>');
  } finally {
    await deleteAccount(account.address);
  }
});
