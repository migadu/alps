/**
 * An encrypted message as it leaves the browser: what is encrypted is a MIME
 * entity that says what its content is, and nothing readable is left in the
 * request. e2e/gpg-mime.spec.ts sends one with the real OpenPGP library.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Stands in for openpgp: the last thing encrypted, and whether it was signed. */
const sealed = vi.hoisted(() => ({ entity: new Uint8Array() as Uint8Array, signed: false }));
const armored = '-----BEGIN PGP MESSAGE-----\n\nwcBM\n-----END PGP MESSAGE-----\n';
vi.mock('openpgp', () => ({
  readPrivateKey: async () => ({ isDecrypted: () => true, toPublic: () => ({}) }),
  createMessage: async ({ binary }: { binary: Uint8Array }) => ({ binary }),
  encrypt: async ({ message, signingKeys }: { message: { binary: Uint8Array }; signingKeys: unknown }) => {
    sealed.entity = message.binary;
    sealed.signed = !!signingKeys;
    return armored;
  },
}));

const { handlePresend } = await import('../../plugins/gpg/frontend/gpg-crypto');
const { mimeEntity } = await import('../../plugins/gpg/frontend/gpg-mime');
const { parseMimeEntity } = await import('../src/utils/email-parser');

const me = 'me@example.com';

beforeEach(() => {
  localStorage.setItem('alps_active_user', me);
  localStorage.setItem(`alps_settings_${me}`, JSON.stringify({ loginUsername: me }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"encrypted_private_key":"key"}')));
});

afterEach(() => {
  window.dispatchEvent(new CustomEvent('session-cleared'));
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function send(text: string, html?: string) {
  const formData = new FormData();
  formData.set('text', text);
  if (html !== undefined) formData.set('html', html);
  const instance = { encryptGpg: true, to: [me], format: html === undefined ? 'text' : 'html' };
  const sent = await handlePresend({ instance, formData, composer: { i18nStore: { t: (key: string) => key } } });
  expect(sent).toBeInstanceOf(FormData);
  return { form: sent as FormData, entity: await parseMimeEntity(sealed.entity) };
}

describe('an encrypted message', () => {
  const text = 'Hej\n\nNu skall det vara krypterat! 😃\n\nMvh';
  const html = '<p dir="auto">Hej</p><p dir="auto">Nu skall det vara <strong>krypterat</strong>! 😃</p><p dir="auto">Mvh</p>';

  it('written in rich text holds its HTML and its text, and is signed', async () => {
    const { entity } = await send(text, html);

    expect(entity.html?.trim()).toBe(html);
    expect(entity.text?.replace(/\r\n/g, '\n').trim()).toBe(text);
    expect(entity.attachments).toEqual([]);
    expect(sealed.signed).toBe(true);
  });

  it('written in plain text holds that text alone, markup and all', async () => {
    const written = 'Use a <div>, or a <br>.\n-- \nJohan';
    const { entity } = await send(written);

    expect(entity.html).toBeUndefined();
    expect(entity.text?.replace(/\r\n/g, '\n').trim()).toBe(written);
  });

  it('leaves nothing readable in the request, which asks for PGP/MIME', async () => {
    const { form } = await send(text, html);

    expect([...form.entries()]).toEqual([['text', armored], ['html', ''], ['pgp_mime', '1']]);
  });
});

it('keeps every line of the entity short, and its line breaks CRLF', () => {
  const entity = new TextDecoder().decode(mimeEntity('one\ntwo\r\nthree', `<p>${'long '.repeat(5000)}</p>`));

  expect(entity.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  expect(Math.max(...entity.split('\r\n').map(line => line.length))).toBe(76);
  expect(entity).toContain(btoa('one\r\ntwo\r\nthree'));
});
