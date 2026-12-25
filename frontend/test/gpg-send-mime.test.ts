/**
 * An encrypted message as it leaves the browser: what is encrypted is a MIME
 * entity that says what its content is, and nothing readable is left in the
 * request. e2e/gpg-mime.spec.ts sends one with the real OpenPGP library.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComposerInstance } from '../src/store/compose-store';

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
const { appendAttachmentFields, previewFile } = await import('../src/store/compose-store');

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

/** Hands a message to the plugin as the composer does, with the form it would send unencrypted. */
function presend(text: string, html?: string, more: Partial<ComposerInstance> = {}) {
  const formData = new FormData();
  formData.set('text', text);
  if (html !== undefined) formData.set('html', html);
  const instance = { id: 'c1', encryptGpg: true, to: [me], text, html, format: html === undefined ? 'text' : 'html', ...more } as ComposerInstance;
  appendAttachmentFields(formData, instance);
  return handlePresend({ instance, formData, composer: { i18nStore: { t: (key: string) => key } } });
}

async function send(text: string, html?: string, more?: Partial<ComposerInstance>) {
  const sent = await presend(text, html, more);
  expect(sent).toBeInstanceOf(FormData);
  return { form: sent as FormData, entity: await parseMimeEntity(sealed.entity), raw: new TextDecoder().decode(sealed.entity) };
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

describe('an encrypted message with images in its text', () => {
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const bytes = Uint8Array.from(atob(pixel), c => c.charCodeAt(0));
  const logo = {
    inline: true, inserted: true, contentId: 'logo@alps', signatureCID: 'logo@alps',
    signatureImage: `data:image/png;base64,${pixel}`, filename: 'signature.png', size: bytes.length,
  };
  /** The parts the mail server holds, by the URL each is read from. */
  let stored: Record<string, () => Response>;
  let alerts: string[];

  beforeEach(() => {
    alerts = [];
    stored = {};
    vi.stubGlobal('alert', (message: string) => { alerts.push(message); });
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url === '/gpg/keys' ? new Response('{"encrypted_private_key":"key"}') : stored[url]?.() ?? new Response('', { status: 404 })));
  });

  const enclosed = (entity: Awaited<ReturnType<typeof parseMimeEntity>>) => entity.attachments.map(part => ({
    id: part.contentId, name: part.filename, type: part.mimeType, disposition: part.disposition,
    content: btoa(String.fromCharCode(...new Uint8Array(part.content as ArrayBuffer))),
  }));

  it('encloses a signature logo beside the HTML that shows it, and leaves none of it in the request', async () => {
    const html = '<p>Hej</p><img src="cid:logo@alps" alt="Logo">';
    const { form, entity, raw } = await send('Hej', html, { attachments: [logo] });

    expect(entity.html?.trim()).toBe(html);
    expect(entity.text?.trim()).toBe('Hej');
    expect(enclosed(entity)).toEqual([{ id: '<logo@alps>', name: 'signature.png', type: 'image/png', disposition: 'inline', content: pixel }]);
    expect(raw).toMatch(/^Content-Type: multipart\/related; type="multipart\/alternative"; boundary=/);
    expect([...form.entries()]).toEqual([['text', armored], ['html', ''], ['pgp_mime', '1']]);
  });

  it('reads an image back from the saved draft that holds it', async () => {
    stored['/mailboxes/Drafts/messages/9/raw?part=2'] = () => new Response(bytes, { headers: { 'Content-Type': 'image/png' } });
    const { form, entity } = await send('', '<img src="cid:pasted@alps">', {
      draftMailbox: 'Drafts', draftUid: '9',
      attachments: [{ inline: true, inserted: true, contentId: 'pasted@alps', name: 'pasted.png', type: 'image/png', partPath: '2' }],
    });

    expect(enclosed(entity)).toEqual([{ id: '<pasted@alps>', name: 'pasted.png', type: 'image/png', disposition: 'inline', content: pixel }]);
    expect([...form.keys()]).toEqual(['text', 'html', 'pgp_mime']);
  });

  it('takes a forwarded image from the message it quotes, until a draft holds it', async () => {
    stored['/mailboxes/INBOX/messages/4/raw?part=1.2'] = () => new Response(bytes, { headers: { 'Content-Type': 'image/png' } });
    const { entity } = await send('', '<blockquote><img src="cid:chart@remote.test"></blockquote>', {
      quoteSource: { mailbox: 'INBOX', uid: '4', structure: {} },
      attachments: [{ inline: true, contentId: 'chart@remote.test', name: 'chart.png', type: 'image/png', partPath: '1.2' }],
    });

    expect(enclosed(entity)[0]).toMatchObject({ id: '<chart@remote.test>', content: pixel });
  });

  it('takes an image not yet in a draft from the browser', async () => {
    const file = new File([bytes], 'skärmbild (1) 100%.png', { type: 'image/png' });
    const { form, entity } = await send('', '<img src="cid:pasted@alps">', {
      attachments: [{ inline: true, inserted: true, contentId: 'pasted@alps', filename: file.name, uuid: 'u1', [previewFile]: file }],
    });

    expect(enclosed(entity)[0]).toMatchObject({ id: '<pasted@alps>', name: file.name, content: pixel });
    expect([...form.keys()]).toEqual(['text', 'html', 'pgp_mime']);
  });

  it('writes no header out of a name, a type or a Content-ID', () => {
    const break_ = '\r\nX-Added: 1';
    const image = { contentId: 'a@alps', type: 'image/png', filename: 'a.png', content: bytes };
    for (const more of [{ contentId: `a${break_}` }, { type: `image/png${break_}` }, { filename: `a${break_}` }, { filename: `"${break_}` }]) {
      expect(new TextDecoder().decode(mimeEntity('', '<p></p>', [{ ...image, ...more }]))).not.toMatch(/^X-Added/m);
    }
    expect(new TextDecoder().decode(mimeEntity('', '<p></p>', [{ ...image, filename: 'a "b" \\.png' }])))
      .toContain('filename="a \\"b\\" \\\\.png"');
  });

  it('is not sent when an image cannot be read, and says so before asking for the passphrase', async () => {
    const image = { inline: true, inserted: true, contentId: 'pasted@alps', name: 'pasted.png', type: 'image/png' };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const more of [
      { draftMailbox: 'Drafts', draftUid: '9', attachments: [{ ...image, partPath: '2' }] },
      // Uploaded and not in a draft yet, by a page since loaded again.
      { attachments: [{ ...image, uuid: 'u1' }] },
    ]) {
      alerts = [];
      expect(await presend('', '<img src="cid:pasted@alps">', more)).toBe(false);
      expect(alerts).toEqual(['gpg.imageUnreadable']);
    }
    expect(fetch).not.toHaveBeenCalledWith('/gpg/keys', expect.anything());
  });

  it('is still refused with a file attached', async () => {
    const file = { name: 'notes.txt', type: 'text/plain', partPath: '3' };
    expect(await presend('Hej', '<p>Hej</p><img src="cid:logo@alps">', { attachments: [logo, file] })).toBe(false);
    expect(alerts).toEqual(['gpg.attachmentsNotEncryptable']);
  });
});
