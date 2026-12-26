import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { registry } from '../src/plugin-registry';
const pgp = vi.hoisted(() => ({ readKey: vi.fn(), readPrivateKey: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn(), decryptKey: vi.fn() }));
vi.mock('openpgp', () => pgp);
import { clearCachedPrivateKey, handleReaderContent } from '../../plugins/gpg/frontend/gpg-crypto';
import { sanitizeMessageHTML } from '../src/utils/html-sanitizer';
import { waitFor } from './helpers/dom';
const content = '-----BEGIN PGP MESSAGE-----\nx\n-----END PGP MESSAGE-----';
const i18nStore = { t: (key: string) => key };
async function banner() {
  const payload = { content, i18nStore, banners: [] };
  await handleReaderContent(payload);
  const el = document.createElement('div');
  render(payload.banners, el);
  return el.textContent;
}
beforeEach(() => {
  clearCachedPrivateKey();
  pgp.readPrivateKey.mockResolvedValue({ isDecrypted: () => true, getKeyIDs: () => [{ toHex: () => 'aaaa' }] });
  pgp.readMessage.mockResolvedValue({ getEncryptionKeyIDs: () => [{ toHex: () => 'aaaa' }] });
  pgp.decrypt.mockResolvedValue({ data: 'clear' });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"encrypted_private_key":"key"}')));
});
afterEach(() => { clearCachedPrivateKey(); document.querySelectorAll('ui-prompt').forEach(el => el.remove()); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetAllMocks(); });
describe('GPG reader failures', () => {
  it('distinguishes an unreadable keyring', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    expect(await banner()).toContain('gpg.keyringUnreadable');
  });
  it('distinguishes no stored private key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
    expect(await banner()).toContain('gpg.noPrivateKey');
  });
  it('distinguishes unreadable armor', async () => {
    pgp.readMessage.mockRejectedValueOnce(new Error('bad armor'));
    expect(await banner()).toContain('gpg.messageUnreadable');
  });
  it('distinguishes a different recipient key', async () => {
    pgp.readMessage.mockResolvedValueOnce({ getEncryptionKeyIDs: () => [{ toHex: () => 'bbbb' }] });
    expect(await banner()).toContain('gpg.noMatchingKey');
    expect(pgp.decrypt).not.toHaveBeenCalled();
  });
  it('translates the retry label without exposing the library error', async () => {
    pgp.readPrivateKey.mockResolvedValueOnce({ isDecrypted: () => false });
    pgp.decryptKey.mockRejectedValueOnce(new Error('English library explanation'));
    const result = banner();
    await waitFor(() => !!document.querySelector('ui-prompt'), 'passphrase prompt');
    const first = document.querySelector('ui-prompt')!;
    first.dispatchEvent(new CustomEvent('submit', { detail: { passphrase: 'wrong' } }));
    await waitFor(() => !!document.querySelector('ui-prompt') && document.querySelector('ui-prompt') !== first, 'retry prompt');
    const retry = document.querySelector('ui-prompt') as HTMLElement & { fields: { label: string }[] };
    expect(retry.fields[0].label).toContain('gpg.importIncorrectPassphrase');
    expect(retry.fields[0].label).not.toContain('English library explanation');
    retry.dispatchEvent(new CustomEvent('cancel'));
    await result;
  });
  it('distinguishes cancelling the passphrase prompt', async () => {
    pgp.readPrivateKey.mockResolvedValueOnce({ isDecrypted: () => false });
    const result = banner();
    await waitFor(() => !!document.querySelector('ui-prompt'), 'passphrase prompt');
    document.querySelector('ui-prompt')!.dispatchEvent(new CustomEvent('cancel'));
    expect(await result).toContain('gpg.passphraseCancelled');
  });
});

const envelope = {
  Subtype: 'ENCRYPTED',
  Extended: { Params: { protocol: 'application/pgp-encrypted' } },
  Children: [
    { Type: 'APPLICATION', Subtype: 'PGP-ENCRYPTED' },
    { Type: 'application', Subtype: 'octet-stream' },
  ],
};

function mimePayload(structure: any = envelope) {
  return { content: '', mailbox: 'INBOX', message: { UID: '7', BodyStructure: structure }, isHtml: false, i18nStore, banners: [] };
}

describe('PGP/MIME', () => {
  it.each([
    ['html', '<b>HTML version</b>'],
    ['text', 'plain version'],
  ])('reads binary ciphertext and decodes the %s alternative', async (preferredView, expected) => {
    const bytes = new Uint8Array([0xc1, 0, 255]);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/mailboxes/INBOX/messages/7/raw?part=2'
      ? new Response(bytes) : new Response('{"encrypted_private_key":"key"}')));
    const entity = [
      'Content-Type: multipart/alternative; boundary=body', '',
      '--body', 'Content-Type: text/plain', '', 'plain version',
      '--body', 'Content-Type: text/html', '', '<b>HTML version</b>', '--body--', '',
    ].join('\r\n');
    pgp.decrypt.mockResolvedValue({ data: new TextEncoder().encode(entity) });
    const payload = { ...mimePayload(), preferredView };
    expect((await handleReaderContent(payload)).trim()).toBe(expected);
    expect(payload.isHtml).toBe(true);
    expect(pgp.readMessage).toHaveBeenCalledWith({ binaryMessage: bytes });
  });

  it('does not open an ordinary attachment or another encryption protocol', async () => {
    for (const structure of [
      { ...envelope, Subtype: 'mixed' },
      { ...envelope, Extended: { Params: { protocol: 'application/other' } } },
      { ...envelope, Extended: { Params: { PROTOCOL: 'application/other' } } },
      { ...envelope, Children: envelope.Children.slice(1) },
    ]) {
      expect(await handleReaderContent(mimePayload(structure))).toBe('');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('matches an uppercase PROTOCOL parameter', async () => {
    const bytes = new Uint8Array([0xc1, 0, 255]);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/mailboxes/INBOX/messages/7/raw?part=2'
      ? new Response(bytes) : new Response('{"encrypted_private_key":"key"}')));
    pgp.decrypt.mockResolvedValue({ data: new TextEncoder().encode('Content-Type: text/plain\r\n\r\nhello') });
    const payload = mimePayload({ ...envelope, Extended: { Params: { PROTOCOL: 'APPLICATION/PGP-ENCRYPTED' } } });
    expect(await handleReaderContent(payload)).toBe('hello<br/>');
    expect(payload.isHtml).toBe(true);
  });

  it('wraps decrypted attachment download buttons in a flex container', async () => {
    const bytes = new Uint8Array([0xc1, 0, 255]);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/mailboxes/INBOX/messages/7/raw?part=2'
      ? new Response(bytes) : new Response('{"encrypted_private_key":"key"}')));
    const entity = [
      'Content-Type: multipart/mixed; boundary=mix', '',
      '--mix', 'Content-Type: text/plain', '', 'Body text',
      '--mix', 'Content-Type: application/octet-stream', 'Content-Disposition: attachment; filename="a.txt"', '', 'one',
      '--mix', 'Content-Type: application/octet-stream', 'Content-Disposition: attachment; filename="b.txt"', '', 'two',
      '--mix--', '',
    ].join('\r\n');
    pgp.decrypt.mockResolvedValue({ data: new TextEncoder().encode(entity) });
    const payload = mimePayload();
    await handleReaderContent(payload);
    const el = document.createElement('div');
    render(payload.banners, el);
    const wrapper = el.querySelector('.gpg-downloads');
    expect(wrapper).not.toBeNull();
    expect([...wrapper!.querySelectorAll('alps-button')].map(b => b.textContent?.trim())).toEqual(['a.txt', 'b.txt']);
  });

  describe('with images in its HTML', () => {
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    const image = (id: string, name: string, type = 'image/png') => [
      '--rel', `Content-Type: ${type}`, `Content-ID: <${id}>`, `Content-Disposition: inline; filename="${name}"`,
      'Content-Transfer-Encoding: base64', '', pixel,
    ];
    const entity = [
      'Content-Type: multipart/related; boundary=rel', '',
      '--rel', 'Content-Type: multipart/alternative; boundary=alt', '',
      '--alt', 'Content-Type: text/plain', '', 'Hello',
      '--alt', 'Content-Type: text/html', '',
      '<p>Hello <img src="cid:logo@x"><img src="cid:scan@x"> <a href="cid:linked@x">chart</a></p><table background="cid:back@x"></table>', '--alt--', '',
      ...image('logo@x', 'logo.png'), ...image('linked@x', 'linked.png'), ...image('back@x', 'back.png'), ...image('scan@x', 'scan.tiff', 'image/tiff'), ...image('unseen@x', 'unseen.png'), '--rel--', '',
    ].join('\r\n');

    async function read(preferredView: string) {
      vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/mailboxes/INBOX/messages/7/raw?part=2'
        ? new Response(new Uint8Array([0xc1, 0, 255])) : new Response('{"encrypted_private_key":"key"}')));
      pgp.decrypt.mockResolvedValue({ data: new TextEncoder().encode(entity) });
      const payload: ReturnType<typeof mimePayload> & { inlineParts?: Map<string, string> } = { ...mimePayload(), preferredView } as any;
      const body = await handleReaderContent(payload);
      const el = document.createElement('div');
      render(payload.banners, el);
      return { body, inlineParts: payload.inlineParts, downloads: [...el.querySelectorAll('alps-button')].map(b => b.textContent?.trim()) };
    }

    it('hands the reader each one the HTML shows, and offers the rest as files', async () => {
      const { body, inlineParts, downloads } = await read('html');

      expect([...inlineParts!]).toEqual(['logo@x', 'back@x'].map(id => [id, `data:image/png;base64,${pixel}`]));
      // A link to an image does not show it, and no browser draws a TIFF: as
      // files they can at least be opened.
      expect(downloads).toEqual(['linked.png', 'scan.tiff', 'unseen.png']);
      const shown = new DOMParser().parseFromString(
        sanitizeMessageHTML(body, { mailbox: 'INBOX', messageUid: '7', allowRemoteResources: false, inlineParts }), 'text/html');
      expect(shown.querySelector('img')?.getAttribute('src')).toBe(`data:image/png;base64,${pixel}`);
      expect(shown.querySelector('table')?.getAttribute('background')).toBe(`data:image/png;base64,${pixel}`);
    });

    it('offers them all as files beside the plain text', async () => {
      expect((await read('text')).downloads).toEqual(['logo.png', 'linked.png', 'back.png', 'scan.tiff', 'unseen.png']);
    });
  });

  it('discards decrypted output if the session ends while decrypting', async () => {
    const bytes = new Uint8Array([0xc1, 0, 255]);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/mailboxes/INBOX/messages/7/raw?part=2'
      ? new Response(bytes) : new Response('{"encrypted_private_key":"key"}')));
    let resolveDecrypt!: (value: { data: Uint8Array }) => void;
    pgp.decrypt.mockReturnValue(new Promise<{ data: Uint8Array }>((resolve) => { resolveDecrypt = resolve; }));
    const payload = mimePayload();
    const pending = handleReaderContent(payload);
    await waitFor(() => pgp.decrypt.mock.calls.length === 1, 'decrypt to start');
    window.dispatchEvent(new CustomEvent('session-cleared'));
    resolveDecrypt({ data: new TextEncoder().encode('Content-Type: text/plain\r\n\r\nsecret') });
    expect(await pending).toBe('');
    expect(payload.banners).toEqual([]);
    expect(payload.isHtml).toBe(false);
  });

  it('reports a part that cannot be read without requesting the private key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    const payload = mimePayload();
    expect(await handleReaderContent(payload)).toBe('');
    const el = document.createElement('div');
    render(payload.banners, el);
    expect(el.textContent).toContain('gpg.messageUnreadable');
    expect(pgp.readPrivateKey).not.toHaveBeenCalled();
  });
});

describe('the signature of decrypted content', () => {
  const sender = { Mailbox: 'Ada', Host: 'example.com' };
  const key = {
    users: [{ userID: { email: 'ada@example.com' } }],
    isPrivate: () => false,
    getPrimaryUser: vi.fn(async () => ({})),
    verifyPrimaryKey: vi.fn(async () => {}),
    getFingerprint: () => '0123456789abcdef0123456789abcdef01234567',
  };
  beforeEach(() => {
    registry.setEnabledPlugins(['carddav', 'gpg']);
    pgp.readKey.mockResolvedValue(key);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(
      url.startsWith('/contacts?')
        ? { contacts: [{ email: 'ada@example.com', public_key: 'ADA-KEY' }] }
        : { encrypted_private_key: 'key' },
    ))));
  });
  afterEach(() => registry.setEnabledPlugins(null));

  async function read(from = [sender]) {
    const payload = { content, i18nStore, banners: [], message: { Envelope: { From: from } } };
    expect(await handleReaderContent(payload)).toBe('clear');
    const el = document.createElement('div');
    render(payload.banners, el);
    expect(el.textContent).toContain('gpg.decryptedSuccess');
    return el.textContent;
  }

  it('distinguishes unsigned content', async () => {
    pgp.decrypt.mockResolvedValue({ data: 'clear', signatures: [] });
    expect(await read()).toContain('gpg.unsigned');
  });

  it('uses the key for the single From address and waits for verification', async () => {
    pgp.decrypt.mockResolvedValue({ data: 'clear', signatures: [{ verified: Promise.resolve(true) }] });
    const text = await read();
    expect(pgp.decrypt).toHaveBeenCalledWith(expect.objectContaining({ verificationKeys: [key] }));
    expect(text).toContain('gpg.signatureVerified');
    expect(text).toContain(key.getFingerprint());
  });

  it('keeps the plaintext readable when any signature fails', async () => {
    pgp.decrypt.mockImplementation(async () => ({ data: 'clear', signatures: [
      { verified: Promise.resolve(true) }, { verified: Promise.reject(new Error('invalid')) },
    ] }));
    expect(await read()).toContain('gpg.signatureUnverified');
  });

  it('requires an unambiguous sender and a matching key', async () => {
    pgp.decrypt.mockResolvedValue({ data: 'clear', signatures: [{ verified: Promise.resolve(true) }] });
    expect(await read([sender, sender])).toContain('gpg.signatureUnverified');
    expect(pgp.readKey).not.toHaveBeenCalled();
    key.getPrimaryUser.mockRejectedValueOnce(new Error('revoked user ID'));
    expect(await read()).toContain('gpg.signatureNoKey');
    expect(pgp.decrypt).toHaveBeenLastCalledWith(expect.objectContaining({ verificationKeys: [] }));
  });

  describe('says that the sender has no key in the contacts', () => {
    const contacts = (answer: () => Response) => vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.startsWith('/contacts?') ? answer() : new Response('{"encrypted_private_key":"key"}')));
    beforeEach(() => {
      pgp.decrypt.mockImplementation(async () => ({ data: 'clear', signatures: [{ verified: Promise.reject(new Error('no key')) }] }));
    });

    it('when there is no contact, or one without a key', async () => {
      for (const cards of [[], [{ email: 'ada@example.com' }]]) {
        contacts(() => new Response(JSON.stringify({ contacts: cards })));
        const text = await read();
        expect(text).toContain('gpg.signatureNoKey');
        expect(text).not.toContain('gpg.signatureUnverified');
      }
    });

    it('but not when the contacts could not be read, or there are none to read', async () => {
      contacts(() => new Response('{}', { status: 503 }));
      expect(await read()).toContain('gpg.signatureUnverified');
      registry.setEnabledPlugins(['gpg']);
      expect(await read()).toContain('gpg.signatureUnverified');
    });

    it('but not when two contacts hold different keys for the sender', async () => {
      const card = { email: 'ada@example.com', public_key: 'ADA-KEY' };
      contacts(() => new Response(JSON.stringify({ contacts: [card, card] })));
      pgp.readKey.mockResolvedValueOnce(key).mockResolvedValueOnce({ ...key, getFingerprint: () => 'another' });
      expect(await read()).toContain('gpg.signatureUnverified');
    });

    it('as a notice, and a signature that fails with the key as a warning', async () => {
      const variant = async () => {
        const payload = { content, i18nStore, banners: [], message: { Envelope: { From: [sender] } } };
        await handleReaderContent(payload);
        const el = document.createElement('div');
        render(payload.banners, el);
        return el.querySelector('alps-banner')!.getAttribute('variant');
      };
      expect(await variant()).toBe('warning');
      contacts(() => new Response('{"contacts":[]}'));
      expect(await variant()).toBe('info');
    });
  });
});
