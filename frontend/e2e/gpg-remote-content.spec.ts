import { createMessage, encrypt, generateKey, readKey } from 'openpgp';
import { appendMessage, createAccount, deleteAccount, expect, signInAs, test } from './fixtures';

test('a decrypted message loads nothing remote, also for a user who always loads it', async ({ page }) => {
  const stamp = Date.now();
  const account = { address: `gpg-remote-${stamp}@example.test`, password: 'gpg-browser-password-123' };
  const passphrase = 'test key passphrase';
  const own = await generateKey({ type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email: account.address }], passphrase });
  const image = (name: string) => `<img src="https://pictures.remote.test/${name}.gif">`;
  const block = await encrypt({
    message: await createMessage({ text: `<p>The engine runs on cards. ${image('inside')}</p>` }),
    encryptionKeys: await readKey({ armoredKey: own.publicKey }),
  });
  const receive = (subject: string, html: string) => appendMessage([
    'From: Ada <ada@remote.test>', `To: ${account.address}`, `Subject: ${subject}`, `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0', 'Content-Type: text/html; charset=utf-8', '', html, '',
  ].join('\r\n'), 'INBOX', account);

  const asked: string[] = [];
  await page.route(url => url.pathname === '/proxy' || url.hostname === 'pictures.remote.test', route => {
    const url = new URL(route.request().url());
    asked.push(url.searchParams.get('url') ?? url.href);
    return route.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') });
  });

  await createAccount(account);
  try {
    await receive(`Encrypted ${stamp}`, `<p>See below. ${image('beside')}</p>\r\n<pre>${String(block).trim().replace(/\r?\n/g, '\r\n')}</pre>`);
    await receive(`Ordinary ${stamp}`, `<p>Not encrypted. ${image('ordinary')}</p>`);
    await signInAs(page, account.address, account.password);
    const headers = { Origin: new URL(page.url()).origin };
    const saved = await page.request.post('/gpg/keys', { headers, data: { public_key: own.publicKey, encrypted_private_key: own.privateKey } });
    expect(saved.ok()).toBe(true);
    const settings = await page.request.put('/settings', { headers, data: { show_remote_content: 'always' } });
    expect(settings.ok()).toBe(true);
    await page.reload();

    const open = (subject: string) => page.locator('alps-message-list .message-item').filter({ hasText: subject }).click();
    const reader = page.locator('alps-message-reader');
    const body = reader.frameLocator('.reader-iframe').locator('body');

    // The setting holds: an ordinary message loads its image unasked.
    await open(`Ordinary ${stamp}`);
    await expect(body).toContainText('Not encrypted.');
    await expect.poll(() => asked).toEqual(['https://pictures.remote.test/ordinary.gif']);

    await open(`Encrypted ${stamp}`);
    const prompt = page.locator('ui-prompt');
    await prompt.locator('input').fill(passphrase);
    await prompt.getByRole('button', { name: 'Unlock' }).click();
    await expect(body).toContainText('The engine runs on cards.');
    await expect(body.locator('img')).toHaveCount(2);
    await expect.poll(() => body.evaluate(el => el.ownerDocument.readyState)).toBe('complete');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(asked).toEqual(['https://pictures.remote.test/ordinary.gif']);
    await expect(reader.locator('alps-banner[variant="privacy"]')).toHaveCount(0);
  } finally {
    await deleteAccount(account.address);
  }
});
