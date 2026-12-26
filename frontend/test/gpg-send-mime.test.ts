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
const { appendAttachmentFields, localFile } = await import('../src/store/compose-store');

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
  return handlePresend({ instance, formData, composer: { i18nStore: { t: (key: string, params?: { name?: string }) => params?.name ? `${key} ${params.name}` : key } } });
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

it('is encrypted whoever it is to, and never handed back as it was written', async () => {
  const { form } = await send('Hej', '<p>Hej</p>', { to: [], cc: [], bcc: [] });

  expect([...form.entries()]).toEqual([['text', armored], ['html', ''], ['pgp_mime', '1']]);
});

describe('an encrypted message with images and files', () => {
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

  const png = () => new Response(bytes, { headers: { 'Content-Type': 'image/png' } });
  /** Draft 9 as the server reads it, holding an image of each Content-ID, from part 2 on. */
  const draftOf = (...ids: string[]) => () => new Response(JSON.stringify({ Message: { BodyStructure: {
    Children: [{ Type: 'text', Subtype: 'html' }, ...ids.map(id => ({ Type: 'image', Subtype: 'png', ID: `<${id}>` }))],
  } } }));
  /** Draft 9 with files of those names, from part 2 on. */
  const draftWith = (...names: string[]) => () => new Response(JSON.stringify({
    Message: { BodyStructure: { Children: [] } }, Attachments: names.map((Filename, i) => ({ Path: [i + 2], Filename })),
  }));

  it('reads an image back from the saved draft that holds it', async () => {
    stored['/mailboxes/Drafts/messages/9?view=html'] = draftOf('pasted@alps');
    stored['/mailboxes/Drafts/messages/9/raw?part=2'] = png;
    const { form, entity } = await send('', '<img src="cid:pasted@alps">', {
      draftMailbox: 'Drafts', draftUid: '9',
      attachments: [{ inline: true, inserted: true, contentId: 'pasted@alps', name: 'pasted.png', type: 'image/png', partPath: '2' }],
    });

    expect(enclosed(entity)).toEqual([{ id: '<pasted@alps>', name: 'pasted.png', type: 'image/png', disposition: 'inline', content: pixel }]);
    expect([...form.keys()]).toEqual(['text', 'html', 'pgp_mime']);
  });

  it('finds it there by its Content-ID, when the save could not say where its parts went', async () => {
    // The first image was part 2 of the draft before this one.
    const html = '<img src="cid:first@alps"><img src="cid:second@alps">';
    stored['/mailboxes/Drafts/messages/9?view=html'] = draftOf('second@alps', 'first@alps');
    stored['/mailboxes/Drafts/messages/9/raw?part=2'] = () => new Response('second', { headers: { 'Content-Type': 'image/png' } });
    stored['/mailboxes/Drafts/messages/9/raw?part=3'] = () => new Response('first', { headers: { 'Content-Type': 'image/png' } });
    const second = new File(['second'], 'second.png', { type: 'image/png' });
    const draft = { draftMailbox: 'Drafts', draftUid: '9', attachments: [
      { inline: true, inserted: true, contentId: 'first@alps', name: 'first.png', type: 'image/png', partPath: '2' },
      { inline: true, inserted: true, contentId: 'second@alps', filename: 'second.png', uuid: 'u2', [localFile]: second },
    ] };
    const { entity } = await send('', html, draft);
    expect(enclosed(entity).map(part => [part.id, atob(part.content)])).toEqual([['<first@alps>', 'first'], ['<second@alps>', 'second']]);

    // And a draft without it sends nothing, rather than what is in its place.
    stored['/mailboxes/Drafts/messages/9?view=html'] = draftOf('second@alps', 'other@alps');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await presend('', html, draft)).toBe(false);
    expect(alerts).toEqual(['gpg.imageUnreadable first.png']);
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
      attachments: [{ inline: true, inserted: true, contentId: 'pasted@alps', filename: file.name, uuid: 'u1', [localFile]: file }],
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
      expect(alerts).toEqual(['gpg.imageUnreadable pasted.png']);
    }
    expect(fetch).not.toHaveBeenCalledWith('/gpg/keys', expect.anything());
  });

  it('takes a forwarded image its text shows, though it is listed as a file', async () => {
    stored['/mailboxes/INBOX/messages/4/raw?part=2'] = png;
    const { entity } = await send('', '<blockquote><img src="cid:chart@remote.test"></blockquote>', {
      quoteSource: { mailbox: 'INBOX', uid: '4' },
      attachments: [{ contentId: 'chart@remote.test', name: 'chart.png', type: 'image/png', partPath: '2' }],
    });

    expect(enclosed(entity)).toMatchObject([{ id: '<chart@remote.test>', disposition: 'inline' }]);
  });

  it('leaves out what a reply carries of the message it answers and does not show', async () => {
    // The composer lists none of these, so nobody has seen that they are there.
    const { form, entity } = await send('Hej', '<p>Hej</p><blockquote>Figures <img src="cid:logo@alps"></blockquote>', {
      quoteSource: { mailbox: 'INBOX', uid: '4' },
      attachments: [
        logo,
        { inline: true, contentId: 'report@remote.test', name: 'report.pdf', type: 'application/pdf', partPath: '3' },
        { inline: true, contentId: 'unseen@remote.test', name: 'unseen.png', type: 'image/png', partPath: '4' },
      ],
    });

    expect(enclosed(entity).map(part => part.name)).toEqual(['signature.png']);
    expect([...form.keys()]).toEqual(['text', 'html', 'pgp_mime']);
  });

  it('holds an attached file beside its text, and leaves none of it in the request', async () => {
    const file = new File(['remember the milk'], 'notes.txt', { type: 'text/plain' });
    const { form, entity, raw } = await send('Hej', undefined, { attachments: [{ filename: file.name, size: 17, uuid: 'u1', [localFile]: file }] });

    expect(entity.text?.trim()).toBe('Hej');
    expect(enclosed(entity)).toEqual([{ id: undefined, name: 'notes.txt', type: 'text/plain', disposition: 'attachment', content: btoa('remember the milk') }]);
    expect(raw).toMatch(/^Content-Type: multipart\/mixed; boundary=/);
    expect([...form.entries()]).toEqual([['text', armored], ['html', ''], ['pgp_mime', '1']]);
  });

  it('keeps the images of its text beside the HTML, and its files after both', async () => {
    const html = '<p>Hej</p><img src="cid:logo@alps">';
    const file = new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' });
    const { entity, raw } = await send('Hej', html, { attachments: [{ filename: file.name, uuid: 'u1', [localFile]: file }, logo] });

    expect(entity.html?.trim()).toBe(html);
    expect(entity.text?.trim()).toBe('Hej');
    expect(enclosed(entity).map(part => [part.name, part.disposition])).toEqual([['signature.png', 'inline'], ['report.pdf', 'attachment']]);
    const order = ['multipart/mixed', 'multipart/related', 'multipart/alternative; boundary', 'text/html', 'image/png', '--alps-encrypted-related--', 'application/pdf'];
    expect(order.map(what => raw.indexOf(what)).every((at, i, all) => at > (all[i - 1] ?? -1))).toBe(true);
  });

  it('reads a file back from the saved draft that holds it, as it is stored', async () => {
    const latin = Uint8Array.from([0x63, 0x61, 0x66, 0xe9]);
    stored['/mailboxes/Drafts/messages/9?view=html'] = draftWith('notes.txt', 'café.txt');
    stored['/mailboxes/Drafts/messages/9/raw?part=3'] = () => new Response(latin, { headers: { 'Content-Type': 'text/plain; charset=iso-8859-1' } });
    const { form, entity, raw } = await send('Hej', '<p>Hej</p>', {
      draftMailbox: 'Drafts', draftUid: '9', attachments: [{ name: 'café.txt', type: 'text/plain', partPath: '3' }],
    });

    expect(enclosed(entity)).toMatchObject([{ name: 'café.txt', disposition: 'attachment', content: btoa(String.fromCharCode(...latin)) }]);
    expect(raw).toContain('Content-Type: text/plain; charset=iso-8859-1\r\n');
    expect([...form.keys()]).toEqual(['text', 'html', 'pgp_mime']);
  });

  it('finds a file there by its name, when it is not the part the composer has it as', async () => {
    // notes.txt was part 2 of the draft before this one.
    stored['/mailboxes/Drafts/messages/9?view=html'] = draftWith('ledger.txt', 'notes.txt');
    stored['/mailboxes/Drafts/messages/9/raw?part=2'] = () => new Response('ledger');
    stored['/mailboxes/Drafts/messages/9/raw?part=3'] = () => new Response('notes');
    const draft = { draftMailbox: 'Drafts', draftUid: '9', attachments: [{ name: 'notes.txt', type: 'text/plain', partPath: '2' }] };
    const { entity } = await send('Hej', undefined, draft);
    expect(enclosed(entity).map(part => [part.name, atob(part.content)])).toEqual([['notes.txt', 'notes']]);

    // Two of that name, and neither where it should be: nothing is sent.
    stored['/mailboxes/Drafts/messages/9?view=html'] = draftWith('ledger.txt', 'notes.txt', 'notes.txt');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await presend('Hej', undefined, draft)).toBe(false);
    expect(alerts).toEqual(['gpg.fileUnreadable notes.txt']);
  });

  it('takes a forwarded file from the message it quotes, until a draft holds it', async () => {
    stored['/mailboxes/INBOX/messages/4/raw?part=2'] = () => new Response('From: ada@x\r\n\r\nHej', { headers: { 'Content-Type': 'message/rfc822' } });
    const { entity } = await send('', '<p>See below.</p>', {
      quoteSource: { mailbox: 'INBOX', uid: '4', structure: {} },
      attachments: [{ name: 'Old letter.eml', type: 'message/rfc822', partPath: '2' }],
    });

    expect(enclosed(entity)).toEqual([{
      id: undefined, name: 'Old letter.eml', type: 'message/rfc822', disposition: 'attachment', content: btoa('From: ada@x\r\n\r\nHej'),
    }]);
  });

  it.each([
    ['attached as a file', { name: 'photo.png', type: 'image/png', partPath: '3' }, 'attachment'],
    ['attached as a file, and gone from the text', { contentId: 'gone@x', name: 'photo.png', type: 'image/png', partPath: '3' }, 'attachment'],
    ['the text links to, listed as a file', { contentId: 'report@x', name: 'report.pdf', type: 'application/pdf', partPath: '3' }, 'attachment'],
    ['the text links to, filed as part of it', { inline: true, contentId: 'report@x', name: 'report.pdf', type: 'application/pdf', partPath: '3' }, 'inline'],
  ])('holds what is %s', async (_what, file, disposition) => {
    stored['/mailboxes/INBOX/messages/4/raw?part=3'] = () => new Response('content', { headers: { 'Content-Type': file.type } });
    // An empty cid: URL names nothing.
    const html = '<p>Hej <a href="cid:report@x">report</a></p><img src="cid:logo@alps"><img src="cid:">';
    const { entity } = await send('Hej', html, { quoteSource: { mailbox: 'INBOX', uid: '4' }, attachments: [logo, file] });

    expect(enclosed(entity).map(part => [part.name, part.id, part.disposition])).toEqual([
      ['signature.png', '<logo@alps>', 'inline'], [file.name, 'contentId' in file ? `<${file.contentId}>` : undefined, disposition],
    ]);
  });

  it('is not sent when a file cannot be read, and names it before asking for the passphrase', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const gone = new File([''], 'moved.txt');
    gone.arrayBuffer = async () => { throw new DOMException('The file is gone.', 'NotFoundError'); };
    for (const [attachment, more] of [
      // The draft does not hold it.
      [{ name: 'notes.txt', partPath: '2' }, { draftMailbox: 'Drafts', draftUid: '9' }],
      // Uploaded and not in a draft yet, by a page since loaded again.
      [{ filename: 'notes.txt', uuid: 'u1' }, {}],
      [{ filename: 'moved.txt', uuid: 'u1', [localFile]: gone }, {}],
    ] as const) {
      alerts = [];
      stored['/mailboxes/Drafts/messages/9?view=html'] = draftWith('ledger.txt');
      expect(await presend('Hej', undefined, { ...more, attachments: [attachment] })).toBe(false);
      expect(alerts).toEqual([`gpg.fileUnreadable ${'name' in attachment ? attachment.name : attachment.filename}`]);
    }
    expect(fetch).not.toHaveBeenCalledWith('/gpg/keys', expect.anything());
  });

  it('writes a saved web page as a file, not as parts of the message', () => {
    const page = { contentId: '', type: 'multipart/related', filename: 'page.mht', content: bytes };
    expect(new TextDecoder().decode(mimeEntity('Hej', '', [], [page]))).toContain('Content-Type: application/octet-stream\r\n');
  });

  it('falls back to image.type when an unsaved File has no type', async () => {
    const file = new File([bytes], 'photo.png', { type: '' });
    const { entity } = await send('', '<img src="cid:pasted@alps">', {
      attachments: [{ inline: true, inserted: true, contentId: 'pasted@alps', filename: file.name, type: 'image/png', uuid: 'u1', [localFile]: file }],
    });

    expect(enclosed(entity)[0]).toMatchObject({ id: '<pasted@alps>', type: 'image/png', content: pixel });
  });

  it('does not wrap a plain-text entity in multipart/related when html is empty', () => {
    const raw = new TextDecoder().decode(mimeEntity('plain', '', [
      { contentId: 'a@alps', type: 'image/png', filename: 'a.png', content: bytes },
    ]));
    expect(raw).not.toContain('multipart/related');
    expect(raw).toContain('Content-Type: text/plain; charset=utf-8');
  });
});
