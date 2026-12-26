import { createMessage, encrypt, generateKey, readKey } from 'openpgp';
import { appendMessage, createAccount, deleteAccount, expect, signInAs, test } from './fixtures';

test('an encrypted block is decrypted in the text of a message, and left as received elsewhere', async ({ page }) => {
  const stamp = Date.now();
  const account = { address: `gpg-block-${stamp}@example.test`, password: 'gpg-browser-password-123' };
  const passphrase = 'test key passphrase';
  const own = await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase });
  const block = String(await encrypt({
    message: await createMessage({ text: 'The engine runs on cards.' }),
    encryptionKeys: await readKey({ armoredKey: own.publicKey }),
  })).trim().replace(/\r?\n/g, '\r\n');
  const receive = (subject: string, type: string, body: string) => appendMessage([
    'From: Ada <ada@remote.test>', `To: ${account.address}`, `Subject: ${subject}`, `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0', `Content-Type: ${type}; charset=utf-8`, '', body, '',
  ].join('\r\n'), 'INBOX', account);

  await createAccount(account);
  try {
    await receive(`Elsewhere ${stamp}`, 'text/html', `<p title="${block}">Nothing to decrypt.</p>`);
    await receive(`Formatted ${stamp}`, 'text/html', `<p>See <b>below</b>.</p>\r\n<pre>${block}</pre>\r\n<p>Yours, Ada</p>`);
    await receive(`Plain ${stamp}`, 'text/plain', `Use <b> & "quotes".\r\n\r\n${block}\r\n\r\nAda <ada@remote.test>`);
    await signInAs(page, account.address, account.password);
    const headers = { Origin: new URL(page.url()).origin };
    const saved = await page.request.post('/gpg/keys', { headers, data: { public_key: own.publicKey, encrypted_private_key: own.privateKey } });
    expect(saved.ok()).toBe(true);
    await page.reload();

    const open = (subject: string) => page.locator('alps-message-list .message-item').filter({ hasText: subject }).click();
    const reader = page.locator('alps-message-reader');
    const body = reader.frameLocator('.reader-iframe').locator('body');
    const prompt = page.locator('ui-prompt');

    // The key is still locked: a block that was decrypted would ask for it.
    await open(`Elsewhere ${stamp}`);
    await expect(body).toContainText('Nothing to decrypt.');
    await expect(prompt.locator('input')).toHaveCount(0);
    await expect(reader.locator('alps-banner')).toHaveCount(0);

    await open(`Formatted ${stamp}`);
    await prompt.locator('input').fill(passphrase);
    await prompt.getByRole('button', { name: 'Unlock' }).click();
    await expect(body.locator('pre')).toHaveText('The engine runs on cards.');
    await expect(body.locator('b')).toHaveText('below');
    await expect(body).toContainText('Yours, Ada');

    await open(`Plain ${stamp}`);
    await expect(body).toContainText('Use <b> & "quotes".');
    await expect(body).toContainText('The engine runs on cards.');
    await expect(body).toContainText('Ada <ada@remote.test>');
    await expect(body.locator('b')).toHaveCount(0);
  } finally {
    await deleteAccount(account.address);
  }
});
