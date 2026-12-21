import { readFile } from 'node:fs/promises';
import { createMessage, encrypt, generateKey, readKey } from 'openpgp';
import { appendMessage, createAccount, deleteAccount, expect, signInAs, test } from './fixtures';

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
