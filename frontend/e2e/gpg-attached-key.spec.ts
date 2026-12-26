import { decrypt, generateKey, readKey, readMessage } from 'openpgp';
import { appendMessage, createAccount, deleteAccount, expect, signInAs, test, toast, waitForSent } from './fixtures';

test("a key attached to a message is saved to the sender's contact, and mail is encrypted to it", async ({ page }) => {
  const stamp = Date.now();
  const account = { address: `gpg-key-${stamp}@example.test`, password: 'gpg-browser-password-123' };
  const ada = `ada-${stamp}@remote.test`;
  const passphrase = 'test key passphrase';
  const generate = (email: string) => generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email }], format: 'object' });
  const own = await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase });
  const [first, second] = [await generate(ada), await generate(ada)];
  const send = (subject: string, key: string) => appendMessage([
    `From: Ada <${ada}>`, `To: ${account.address}`, `Subject: ${subject}`, `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="parts"', '',
    '--parts', 'Content-Type: text/plain; charset=utf-8', '', 'My key is attached.',
    '--parts', 'Content-Type: application/pgp-keys; name="publickey.asc"', 'Content-Transfer-Encoding: base64',
    'Content-Disposition: attachment; filename="publickey.asc"', '',
    ...Buffer.from(key).toString('base64').match(/.{1,76}/g)!, '--parts--', '',
  ].join('\r\n'), 'INBOX', account);

  await createAccount(account);
  try {
    await send(`First key ${stamp}`, first.publicKey.armor());
    await send(`Second key ${stamp}`, second.publicKey.armor());
    await signInAs(page, account.address, account.password);
    const headers = { Origin: new URL(page.url()).origin };
    for (const [path, data] of [
      ['/gpg/keys', { public_key: own.publicKey, encrypted_private_key: own.privateKey }],
      ['/contacts/create', { name: 'Ada Lovelace', email: ada, phone: '+46 8 123', note: 'Engines, cards', nickname: 'Countess' }],
    ] as const) expect((await page.request.post(path, { headers, data })).ok()).toBe(true);
    const contacts = async () => (await (await page.request.get(`/contacts?query=${encodeURIComponent(ada)}`)).json()).contacts;

    const open = (subject: string) => page.locator('alps-message-list .message-item').filter({ hasText: subject }).click();
    const notice = page.locator('alps-message-reader gpg-key-notice');
    await open(`First key ${stamp}`);
    await expect(notice.locator('bdi').last()).toHaveText(first.publicKey.getFingerprint());
    const [before] = await contacts();
    await notice.getByRole('button', { name: 'Save Key' }).click();
    await expect(notice).toContainText(`The public key for ${ada} is saved in their contact.`);

    // The rest of the card is as it was.
    const saved = await contacts();
    expect(saved).toHaveLength(1);
    const { public_key, etag: _etag, revision: _revision, ...rest } = saved[0];
    const { etag: _oldEtag, revision: _oldRevision, ...restBefore } = before;
    expect(public_key).toContain('BEGIN PGP PUBLIC KEY BLOCK');
    expect(rest).toEqual(restBefore);

    // Another key is not put in its place without asking.
    await open(`Second key ${stamp}`);
    await expect(notice).toContainText('is not the one in the contact');
    await notice.getByRole('button', { name: 'Replace Key' }).click();
    const question = notice.locator('ui-confirm');
    await expect(question).toContainText('The key in their contact now is removed.');
    await question.getByRole('button', { name: 'Cancel' }).click();
    expect((await contacts())[0].public_key).toBe(public_key);
    await notice.getByRole('button', { name: 'Replace Key' }).click();
    await question.getByRole('button', { name: 'Replace Key' }).click();
    await expect(notice).toContainText('is saved in their contact.');

    // Opened again, there is nothing left to save.
    await open(`First key ${stamp}`);
    await expect(notice).toContainText('is not the one in the contact');
    await open(`Second key ${stamp}`);
    await expect(page.locator('alps-message-reader')).toContainText('My key is attached.');
    await expect(notice.locator('alps-banner')).toHaveCount(0);

    // And encrypting finds it.
    const subject = `Encrypted ${stamp}`;
    await page.locator('alps-folder-list alps-create-button').click();
    const composer = page.locator('alps-floating-composer');
    const to = composer.locator('alps-address-input input').first();
    await to.fill(ada);
    await to.press('Enter');
    await composer.getByPlaceholder('Subject').fill(subject);
    await composer.locator('.ProseMirror').pressSequentially('Thank you.');
    await composer.getByRole('button', { name: 'Toggle GPG Encryption' }).click();
    await composer.locator('.send-actions').getByRole('button', { name: 'Send', exact: true }).click();
    await toast(page, 'Message is being sent').locator('.dismiss-btn').click();
    const prompt = page.locator('ui-prompt');
    await prompt.locator('input').fill(passphrase);
    await prompt.getByRole('button', { name: 'Unlock' }).click();
    const { data } = await waitForSent(m => m.data.includes(subject), 20_000);
    const block = data.slice(data.indexOf('-----BEGIN PGP MESSAGE-----'), data.indexOf('-----END PGP MESSAGE-----') + 27);
    const opened = await decrypt({ message: await readMessage({ armoredMessage: block }), decryptionKeys: second.privateKey });
    expect(String(opened.data)).toContain('multipart/alternative');

    // The contact shows the key as the fingerprint the notice had.
    await page.goto('/#/contacts');
    await page.locator('alps-contacts-list .contact-item', { hasText: 'Ada Lovelace' }).click();
    const shown = page.locator('alps-contact-view alps-public-key');
    await expect(shown.locator('bdi')).toHaveText(second.publicKey.getFingerprint());
    await expect(shown).not.toContainText('BEGIN PGP');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await shown.getByRole('button', { name: 'Copy to clipboard' }).click();
    await expect(toast(page, 'Copied to clipboard.')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect((await readKey({ armoredKey: copied })).getFingerprint()).toBe(second.publicKey.getFingerprint());
  } finally {
    await deleteAccount(account.address);
  }
});
