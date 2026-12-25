import { webcrypto } from 'node:crypto';
import { render } from 'lit';
import { afterEach, expect, it, vi } from 'vitest';
import { registry } from '../src/plugin-registry';
import { clearCachedPrivateKey, handlePresend, handleReaderContent } from '../../plugins/gpg/frontend/gpg-crypto';

afterEach(() => {
  clearCachedPrivateKey();
  registry.setEnabledPlugins(null);
  vi.unstubAllGlobals();
});

it('encrypts to a certified secondary address and checks signatures with the contact key', async () => {
  vi.stubGlobal('crypto', webcrypto);
  // Use the Node realm for bytes passed between Web Crypto and OpenPGP.
  vi.stubGlobal('Uint8Array', Object.getPrototypeOf(Buffer));
  // The Node build needs its own module URL, not jsdom's document URL.
  const page = document;
  vi.stubGlobal('document', undefined);
  const pgp = await import('openpgp').finally(() => vi.stubGlobal('document', page));
  const generate = (addresses: string[]) => pgp.generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: addresses.map(email => ({ email })), format: 'object',
  });
  const own = await generate(['me@example.com']);
  const ada = await generate(['work@example.com', 'Ada@example.com']);
  registry.setEnabledPlugins(['carddav', 'gpg']);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(
    url.startsWith('/contacts?')
      ? { contacts: [{ email: 'ada@example.com', public_key: ada.publicKey.armor() }] }
      : { encrypted_private_key: own.privateKey.armor() },
  ))));
  const i18nStore = { t: (key: string) => key };

  const formData = new FormData();
  formData.set('text', 'Hello Ada');
  const instance = { encryptGpg: true, to: ['ada@example.com'] };
  expect(await handlePresend({ instance, formData, composer: { i18nStore } })).toBe(formData);
  const opened = await pgp.decrypt({
    message: await pgp.readMessage({ armoredMessage: String(formData.get('text')) }),
    decryptionKeys: ada.privateKey, verificationKeys: own.publicKey,
  });
  expect(opened.data).toContain(btoa('Hello Ada'));
  await expect(opened.signatures[0].verified).resolves.toBe(true);

  for (const [signer, status] of [
    [ada.privateKey, 'gpg.signatureVerified'],
    [own.privateKey, 'gpg.signatureUnverified'],
    [undefined, 'gpg.unsigned'],
  ] as const) {
    const content = await pgp.encrypt({
      message: await pgp.createMessage({ text: 'Hello back' }),
      encryptionKeys: own.publicKey, signingKeys: signer,
    });
    const message = { Envelope: { From: [{ Mailbox: 'ada', Host: 'example.com' }] } };
    const payload = { content, message, banners: [], i18nStore };
    expect((await handleReaderContent(payload)).trim()).toBe('Hello back');
    const el = document.createElement('div');
    render(payload.banners, el);
    expect(el.textContent).toContain(status);
  }
});
