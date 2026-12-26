/**
 * A public key attached to a message is offered to be saved in the sender's
 * contact, where encrypting finds it.
 */
import { webcrypto } from 'node:crypto';
import { render } from 'lit';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { registry } from '../src/plugin-registry';
import '../../plugins/gpg/frontend/index';
import { clearCachedPrivateKey, handleAttachedKeys, handleReaderContent } from '../../plugins/gpg/frontend/gpg-crypto';
import { cleanup, installMatchMedia, text, waitFor } from './helpers/dom';

type Notice = HTMLElement & Record<string, any>;

const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
const address = 'ada@example.com';
let pgp: typeof import('openpgp');
let ada: any, other: any, stranger: any, own: any;

function stubGlobals() {
  vi.stubGlobal('crypto', webcrypto);
  // Use the Node realm for bytes passed between Web Crypto and OpenPGP.
  vi.stubGlobal('Uint8Array', Object.getPrototypeOf(Buffer));
}

beforeAll(async () => {
  stubGlobals();
  // The Node build needs its own module URL, not jsdom's document URL.
  const page = document;
  vi.stubGlobal('document', undefined);
  pgp = await import('openpgp').finally(() => vi.stubGlobal('document', page));
  const generate = async (email: string) => (await pgp.generateKey({
    type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ email }], format: 'object',
  }));
  [ada, other, stranger, own] = await Promise.all([address, address, 'eve@example.com', 'me@example.com'].map(generate));
});

/** The contacts on the server, and the bytes of the attached file. */
let cards: any[];
let file: string | Uint8Array;
let writes: { url: string; body: any }[];
let refuse: number;

beforeEach(() => {
  stubGlobals();
  installMatchMedia();
  registry.setEnabledPlugins(['carddav', 'gpg']);
  cards = [];
  file = ada.publicKey.armor();
  writes = [];
  refuse = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (init.method === 'POST') {
      const body = JSON.parse(String(init.body));
      writes.push({ url, body });
      if (refuse) return new Response('{"error":"changed"}', { status: refuse });
      const card = cards.find(c => url === `/contacts/${c.path}/edit`);
      if (card) Object.assign(card, { public_key: body.public_key, etag: card.etag + '+' });
      else cards.push({ ...body, path: 'new.vcf', etag: 'new' });
      return new Response(JSON.stringify({ ok: 'true' }));
    }
    if (url.startsWith('/contacts?')) return new Response(JSON.stringify({ contacts: cards }));
    if (url === '/gpg/keys') return new Response(JSON.stringify({ encrypted_private_key: own.privateKey.armor() }));
    return new Response(file as BodyInit);
  }));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  clearCachedPrivateKey();
  registry.setEnabledPlugins(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const textPart = { Type: 'text', Subtype: 'plain' };
const keyPart = { Type: 'application', Subtype: 'pgp-keys', Size: 900, Extended: { Disposition: { Value: 'attachment', Params: { filename: 'publickey.asc' } } } };
const message = (part: any = keyPart, from: any[] = [{ Name: 'Ada', Mailbox: 'ada', Host: 'example.com' }]) => ({
  UID: 7, Envelope: { From: from }, BodyStructure: { Type: 'multipart', Subtype: 'mixed', Children: [textPart, part] },
});

/** The notice over a message, or null when there is none to read. */
async function notice(payload: any): Promise<Notice | null> {
  const el = document.createElement('div');
  document.body.append(el);
  render(payload.banners, el);
  const found = el.querySelector<Notice>('gpg-key-notice');
  if (found) found.i18nStore = i18nStore;
  return found;
}

async function over(msg: any): Promise<Notice | null> {
  const payload = { message: msg, mailbox: 'INBOX', banners: [], i18nStore };
  handleAttachedKeys(payload);
  return notice(payload);
}

/** Signs in as an account with these settings, until the test ends. */
function signIn(settings: Record<string, unknown>) {
  localStorage.setItem('alps_active_user', 'me@example.com');
  localStorage.setItem('alps_settings_me@example.com', JSON.stringify({ loginUsername: 'me@example.com', ...settings }));
}

const button = (el: Notice) => el.shadowRoot!.querySelector<HTMLElement>('alps-button')!;
const contactReads = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith('/contacts?')).length;
const settled = async (el: Notice) => {
  await waitFor(() => contactReads() > 0, 'the contacts to be read');
  await new Promise(resolve => setTimeout(resolve, 20));
  await el.updateComplete;
};

describe('a public key attached to a message', () => {
  it('is saved in a new contact on a click, with its fingerprint shown before', async () => {
    const el = (await over(message()))!;
    await waitFor(() => !!button(el), 'the offer');
    expect(text(el)).toContain('gpg.attachedKey');
    expect(text(el).replace(/\s/g, '')).toContain(ada.publicKey.getFingerprint());
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/mailboxes/INBOX/messages/7/raw?part=2');
    expect(writes).toEqual([]);

    button(el).click();
    await waitFor(() => text(el).includes('gpg.keySaved'), 'the key to be saved');
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ url: '/contacts/create', body: { name: 'Ada', email: address } });
    const saved = await pgp.readKey({ armoredKey: writes[0].body.public_key });
    expect(saved.getFingerprint()).toBe(ada.publicKey.getFingerprint());
    expect(saved.isPrivate()).toBe(false);
  });

  it('is saved in the contact there is, and changes nothing else in it', async () => {
    cards = [{ path: 'a.vcf', etag: 'v1', name: 'Ada L.', email: 'work@example.com', emails: [{ value: 'work@example.com' }, { value: 'Ada@Example.com' }], note: 'Engines', categories: ['x'] }];
    const el = (await over(message()))!;
    await waitFor(() => !!button(el), 'the offer');
    button(el).click();
    await waitFor(() => text(el).includes('gpg.keySaved'), 'the key to be saved');
    expect(writes).toHaveLength(1);
    expect(writes[0].url).toBe('/contacts/a.vcf/edit');
    expect(writes[0].body).toMatchObject({ name: 'Ada L.', note: 'Engines', etag: 'v1', changed_fields: ['public_key'], changed_from: { public_key: '' } });
    expect(writes[0].body).not.toHaveProperty('categories');
  });

  it('replaces another key only after asking', async () => {
    cards = [{ path: 'a.vcf', etag: 'v1', name: 'Ada', email: address, public_key: other.publicKey.armor() }];
    const el = (await over(message()))!;
    await waitFor(() => !!button(el), 'the offer');
    expect(text(el)).toContain('gpg.attachedKeyDiffers');
    button(el).click();
    await waitFor(() => !!el.shadowRoot!.querySelector('ui-confirm'), 'the question');
    expect(writes).toEqual([]);

    el.shadowRoot!.querySelector('ui-confirm')!.dispatchEvent(new CustomEvent('cancel'));
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('ui-confirm')).toBeNull();
    expect(writes).toEqual([]);

    button(el).click();
    await waitFor(() => !!el.shadowRoot!.querySelector('ui-confirm'), 'the question');
    el.shadowRoot!.querySelector('ui-confirm')!.dispatchEvent(new CustomEvent('confirm'));
    await waitFor(() => text(el).includes('gpg.keySaved'), 'the key to be saved');
    expect(writes[0].body.changed_from.public_key).toBe(other.publicKey.armor());
  });

  it('is offered in a bar, as remote content is, that is not cut short', async () => {
    const el = (await over(message()))!;
    await waitFor(() => !!button(el), 'the offer');
    const bar = () => el.shadowRoot!.querySelector<Notice>('alps-banner')!;
    expect(bar().boxed).toBe(false);
    expect(bar().variant).toBe('encryption');
    expect(bar().wraps).toBe(true);

    button(el).click();
    await waitFor(() => text(el).includes('gpg.keySaved'), 'the key to be saved');
    expect(bar().boxed).toBe(false);
    expect(bar().variant).toBe('success');
  });

  it('is offered for one of the user\'s other addresses, which encrypting looks up as any other', async () => {
    signIn({ identities: [{ id: '1', name: 'Ada', address }] });
    const el = (await over(message()))!;
    await waitFor(() => !!button(el), 'the offer');
    button(el).click();
    await waitFor(() => text(el).includes('gpg.keySaved'), 'the key to be saved');
    expect(writes[0]).toMatchObject({ url: '/contacts/create', body: { email: address } });
  });

  it('is not offered when encrypting finds it already', async () => {
    cards = [{ path: 'a.vcf', etag: 'v1', name: 'Ada', email: address, public_key: ada.publicKey.armor() }];
    const el = (await over(message()))!;
    await settled(el);
    expect(text(el)).toBe('');
  });

  it('says so when it could not be saved, and can be tried again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    cards = [{ path: 'a.vcf', etag: 'v1', name: 'Ada', email: address }];
    refuse = 412;
    const el = (await over(message()))!;
    await waitFor(() => !!button(el), 'the offer');
    button(el).click();
    await waitFor(() => text(el).includes('gpg.keySaveFailed'), 'the failure');
    refuse = 0;
    button(el).click();
    await waitFor(() => text(el).includes('gpg.keySaved'), 'the key to be saved');
  });

  it('is found in a file named .asc of any type, and in binary form', async () => {
    file = ada.publicKey.write();
    const el = (await over(message({ ...keyPart, Subtype: 'octet-stream' })))!;
    await waitFor(() => !!button(el), 'the offer');
  });

  it('is offered from inside an encrypted message', async () => {
    const entity = [
      'Content-Type: multipart/mixed; boundary="b"', '', '--b', 'Content-Type: text/plain', '', 'Hello', '--b',
      'Content-Type: application/pgp-keys; name="key.asc"', 'Content-Disposition: attachment; filename="key.asc"', '',
      ada.publicKey.armor(), '--b--', '',
    ].join('\r\n');
    file = await pgp.encrypt({
      message: await pgp.createMessage({ binary: new TextEncoder().encode(entity) }), encryptionKeys: own.publicKey,
    }) as string;
    const payload: any = {
      content: '', mailbox: 'INBOX', banners: [], i18nStore,
      message: {
        ...message(), BodyStructure: {
          Type: 'multipart', Subtype: 'encrypted', Extended: { Params: { protocol: 'application/pgp-encrypted' } },
          Children: [{ Type: 'application', Subtype: 'pgp-encrypted' }, { Type: 'application', Subtype: 'octet-stream', Params: { name: 'encrypted.asc' } }],
        },
      },
    };
    // The encrypted part itself is not taken for a key.
    handleAttachedKeys(payload);
    expect(payload.banners).toEqual([]);
    await handleReaderContent(payload);
    const el = (await notice(payload))!;
    await waitFor(() => !!button(el), 'the offer');
    expect(text(el).replace(/\s/g, '')).toContain(ada.publicKey.getFingerprint());
  });
});

describe('no key is offered', () => {
  it('for the address of the account, whose own key encrypting always uses', async () => {
    signIn({ loginAddress: 'Ada@example.com' });
    expect(await over(message())).toBeNull();
  });

  it('for another address than the one the message is from', async () => {
    file = stranger.publicKey.armor();
    const el = (await over(message()))!;
    await waitFor(() => vi.mocked(fetch).mock.calls.length > 0, 'the file to be read');
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(text(el)).toBe('');
    expect(contactReads()).toBe(0);
  });

  it('when the file is a private key', async () => {
    file = ada.privateKey.armor();
    const el = (await over(message()))!;
    await waitFor(() => vi.mocked(fetch).mock.calls.length > 0, 'the file to be read');
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(text(el)).toBe('');
  });

  it('when no file can hold one, there are two senders, or contacts are off', async () => {
    const signature = { Type: 'application', Subtype: 'pgp-signature', Params: { name: 'signature.asc' } };
    const from = { Name: 'Ada', Mailbox: 'ada', Host: 'example.com' };
    expect(await over(message(textPart))).toBeNull();
    expect(await over(message(signature))).toBeNull();
    expect(await over(message({ ...keyPart, Size: 5_000_000 }))).toBeNull();
    expect(await over(message(keyPart, [from, { ...from, Mailbox: 'bob' }]))).toBeNull();
    registry.setEnabledPlugins(['carddav', 'gpg'], ['gpg']);
    expect(await over(message())).toBeNull();
  });

  it('when the fetched bytes exceed the size limit and BODYSTRUCTURE omitted Size', async () => {
    file = new Uint8Array(512 * 1024 + 1);
    const el = (await over(message({ ...keyPart, Size: undefined })))!;
    await waitFor(() => vi.mocked(fetch).mock.calls.length > 0, 'the file to be read');
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(text(el)).toBe('');
    expect(contactReads()).toBe(0);
  });
});
