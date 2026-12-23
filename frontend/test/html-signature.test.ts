/**
 * A signature with a layout: tables, inline styles, images on the web.
 *
 * Neither the rich text editor nor the composer's has a place for those, and
 * both dropped them: a two-column signature came out as its bare text, and its
 * source, pasted, was sent as code. It is edited as its source instead, and a
 * message holds it as one block, from the composer to the draft and back.
 */
import { ContextProvider } from '@lit/context';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import '../src/components/alps-html-signature';
import '../src/components/alps-message-composer';
import '../src/components/alps-rich-signature';
import '../src/components/alps-signature-editor';
import { readHtmlFile, type AlpsHtmlSignature } from '../src/components/alps-html-signature';
import type { AlpsMessageComposer } from '../src/components/alps-message-composer';
import type { AlpsSignatureEditor } from '../src/components/alps-signature-editor';
import { i18nContext, type I18nStore } from '../src/store/i18n-store';
import { generateQuote } from '../src/utils/email-quote';
import {
  cleanSignature, looksLikeSource, MAX_SIGNATURE_SIZE, signatureFromSource, signatureHasLayout, signatureSize, signatureTextOf, signatureTooLong, type Signature,
} from '../src/utils/signature';
import { cleanup, mount, record, shadow, update } from './helpers/dom';

const TABLE = '<table cellpadding="0"><tbody><tr>'
  + '<td style="padding-right:16px"><a href="https://example.test"><img src="https://example.test/logo.png" width="120" alt="Logo"></a></td>'
  + '<td style="color:#333"><b style="color:#0a7">Ada</b><br>Engines<br><a href="tel:+40123">+40 123</a></td>'
  + '</tr></tbody></table>';
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

beforeAll(() => {
  vi.stubGlobal('ClipboardEvent', class extends Event {});
});
afterEach(cleanup);

describe('the markup of a signature', () => {
  it('has a layout once the rich text editor cannot hold it', () => {
    for (const html of ['<p><strong>Ada</strong><br>Engines</p>', '<p><a href="https://example.test">x</a></p>', `<p><img src="${PIXEL}" alt="" width="40"></p>`]) {
      expect(signatureHasLayout(html), html).toBe(false);
    }
    for (const html of [TABLE, '<p style="color:red">Ada</p>', '<div>Ada</div>', '<img src="https://example.test/logo.png">']) {
      expect(signatureHasLayout(html), html).toBe(true);
    }
  });

  it('is cleaned of what runs and of the composer\'s own marks, and of nothing else', () => {
    const keep = (src: string) => src;
    expect(cleanSignature(TABLE, keep)).toBe(TABLE);
    expect(cleanSignature('<html><head><style>p{color:red}</style></head><body><p onclick="x()" data-alps-quote="">Ada</p><script>x()</script></body></html>', keep))
      .toBe('<p>Ada</p>');
    expect(cleanSignature('<img src="a.png"><img src="https://example.test/b.png" srcset="c.png 2x">', src => (src.startsWith('https:') ? src : null)))
      .toBe('<img src="https://example.test/b.png">');
  });

  it('reads as the lines it is laid out in', () => {
    expect(signatureTextOf(TABLE)).toBe('Ada\nEngines\n+40 123');
    expect(signatureTextOf('<p>Ada\n   Lovelace</p>\n\n<table><tr>\n<td>Phone</td>\n<td>123</td>\n</tr></table>')).toBe('Ada Lovelace\nPhone 123');
    expect(signatureFromSource('<p> </p>')).toBe('');
  });

  it('is measured as the server stores it, and fits a request that outlives the page', () => {
    // The same signature as in TestStoredSignatureSize.
    expect(signatureSize({ text: 'Ada "A"\n\u{1f642}', html: '<b>R&amp;D\u2028\t\u00e9</b>' })).toBe(85);
    expect(signatureSize({ text: 'Ada "A"\n\b\u{1f642}', html: '<b>R&amp;D\f\u2028\t\u00e9</b>' })).toBe(89);
    const room = MAX_SIGNATURE_SIZE - signatureSize({ text: 'Ada', html: '' });
    const largest = { text: 'Ada', html: 'x'.repeat(room) };
    expect(signatureTooLong(largest)).toBe(false);
    expect(signatureTooLong({ ...largest, html: largest.html + 'x' })).toBe(true);
    // The store sends a signature with `keepalive`, whose bodies share 64 KiB.
    expect(JSON.stringify({ signature: largest.text, signature_html: largest.html }).length).toBeLessThan(64 * 1024);
  });

  it('is told apart from text by how it starts and ends', () => {
    for (const text of [TABLE, '<!DOCTYPE html>\n<html></html>', '<!-- mine --><p>Ada</p>\n']) expect(looksLikeSource(text), text).toBe(true);
    for (const text of ['Ada\nEngines', '<ada@example.test>', '<table> is a tag', 'a <b>c</b>']) expect(looksLikeSource(text), text).toBe(false);
  });

  it('decodes uploaded HTML files using BOM precedence and meta charset', async () => {
    const fileOf = (bytes: number[]) => new File([new Uint8Array(bytes)], 'sig.htm', { type: 'text/html' });
    // UTF-16BE BOM: "Aé"
    expect(await readHtmlFile(fileOf([0xfe, 0xff, 0x00, 0x41, 0x00, 0xe9]))).toBe('Aé');
    // UTF-16LE BOM: "Aé"
    expect(await readHtmlFile(fileOf([0xff, 0xfe, 0x41, 0x00, 0xe9, 0x00]))).toBe('Aé');
    // UTF-8 BOM overrides conflicting windows-1252 meta declaration.
    const utf8WithConflict = new TextEncoder().encode('<meta charset="windows-1252"><p>Renée</p>');
    expect(await readHtmlFile(fileOf([0xef, 0xbb, 0xbf, ...utf8WithConflict]))).toBe('<meta charset="windows-1252"><p>Renée</p>');
    // Windows-1252 meta declaration without BOM.
    const win1252 = [
      ...new TextEncoder().encode('<meta http-equiv="Content-Type" content="text/html; charset=windows-1252"><p>Ren'),
      0xe9,
      ...new TextEncoder().encode('e</p>'),
    ];
    expect(await readHtmlFile(fileOf(win1252))).toContain('Renée');
  });
});

describe('the signature editor', () => {
  let provider: ContextProvider<typeof i18nContext, HTMLElement>;
  beforeAll(() => {
    const i18n = Object.assign(new EventTarget(), { t: (key: string) => key }) as unknown as I18nStore;
    provider = new ContextProvider(document.body, { context: i18nContext, initialValue: i18n });
    expect(provider.value).toBe(i18n);
  });

  const open = (value: Signature) => mount<AlpsSignatureEditor>('alps-signature-editor', { value });
  const mode = (editor: AlpsSignatureEditor) => shadow<HTMLElement & { value: string }>(editor, 'alps-toggle').value;

  /** Pastes into the rich text editor as a browser does, by type. */
  function paste(editor: AlpsSignatureEditor, data: Record<string, string>) {
    const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true, composed: true }), {
      clipboardData: { getData: (type: string) => data[type] ?? '', files: [], items: [] },
    });
    shadow(shadow(editor, 'alps-rich-signature'), '.ProseMirror').dispatchEvent(event);
    return event;
  }

  it('opens in the simplest mode that holds the signature', async () => {
    expect(mode(await open('Ada'))).toBe('text');
    expect(mode(await open({ text: 'Ada', html: '<p><strong>Ada</strong></p>' }))).toBe('rich');
    expect(mode(await open({ text: 'Ada', html: TABLE }))).toBe('html');
  });

  it.each([
    ['a formatted table', { 'text/html': TABLE, 'text/plain': 'Ada' }],
    ['its source', { 'text/plain': TABLE }],
    ['its source, copied from an editor that colours it', { 'text/plain': TABLE, 'text/html': '<span style="color:red">&lt;table</span>' }],
  ])('goes on as source when %s is pasted into rich text', async (_what, data) => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    const edits = record<CustomEvent<{ text: string; html: string }>>(editor, 'signature-input');
    const rich = shadow<any>(editor, 'alps-rich-signature');
    await rich.updateComplete;
    rich.editor.commands.focus('end');

    expect(paste(editor, data).defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(edits).toHaveLength(1));
    await editor.updateComplete;

    expect(edits[0].detail.html).toBe('<p>Regards</p>' + TABLE);
    expect(edits[0].detail.text).toBe('Regards\nAda\nEngines\n+40 123');
    expect(mode(editor)).toBe('html');
  });

  it('leaves a paste the rich text editor can hold to it', async () => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    await shadow<any>(editor, 'alps-rich-signature').updateComplete;
    paste(editor, { 'text/html': '<p style="color:red"><b>Ada</b></p>', 'text/plain': 'Ada' });
    await editor.updateComplete;
    expect(mode(editor)).toBe('rich');
  });

  it('keeps only the address of a pasted link, so the signature has no layout for it', async () => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    const edits = record<CustomEvent<{ text: string; html: string }>>(editor, 'signature-input');
    const rich = shadow<any>(editor, 'alps-rich-signature');
    await rich.updateComplete;
    rich.editor.commands.setContent('<p><a class="btn" target="_blank" rel="noopener" title="Site" href="https://example.test">Site</a></p>', { emitUpdate: true });
    expect(edits.at(-1)!.detail.html).toBe('<p><a href="https://example.test">Site</a></p>');
    // As saved before, with attributes that change nothing in a message.
    expect(signatureHasLayout('<p><a class="btn" target="_blank" rel="noopener" href="https://example.test">Site</a></p>')).toBe(false);
  });

  it('sends on the cleaned source and says when an image is left out', async () => {
    const editor = await open({ text: 'Ada', html: TABLE });
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    const source = shadow<AlpsHtmlSignature>(editor, 'alps-html-signature');
    await source.updateComplete;
    const field = shadow(shadow(source, 'alps-textarea'), 'textarea') as HTMLTextAreaElement;
    expect(field.value).toBe(TABLE);
    expect(source.shadowRoot!.querySelector('.left-out')).toBeNull();

    const type = async (value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await source.updateComplete;
    };
    await type('<div onclick="x()">Ada <img src="file:///logo.png"></div>');
    expect(edits.at(-1)!.detail).toEqual({ text: 'Ada', html: '<div>Ada </div>' });
    expect(source.shadowRoot!.querySelector('.left-out')).not.toBeNull();
    // What is typed stays as typed, also once the settings are read back.
    await update(editor, { value: structuredClone(edits.at(-1)!.detail) });
    await source.updateComplete;
    expect(field.value).toContain('onclick');

    await type('');
    expect(edits.at(-1)!.detail).toBe('');
    expect(mode(editor)).toBe('html');
  });

  it('shows the web images of the preview through the proxy alone', async () => {
    const editor = await open({ text: 'Ada', html: TABLE });
    const source = shadow<AlpsHtmlSignature>(editor, 'alps-html-signature');
    await source.updateComplete;
    const doc = parse(shadow<HTMLIFrameElement>(source, 'iframe').srcdoc);
    expect(doc.querySelector('img')!.getAttribute('src')).toBe('/proxy?url=' + encodeURIComponent('https://example.test/logo.png'));
    expect(doc.querySelectorAll('td')).toHaveLength(2);
  });

  it('keeps only allowed image sources when pasting a table into rich text', async () => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    const edits = record<CustomEvent<{ text: string; html: string }>>(editor, 'signature-input');
    const rich = shadow<any>(editor, 'alps-rich-signature');
    await rich.updateComplete;
    rich.editor.commands.focus('end');

    const pasted = '<table><tbody><tr><td>Ada'
      + '<img src="https://example.test/logo.png">'
      + '<img src="file:///logo.png">'
      + '<img src="data:image/svg+xml;base64,PHN2Zy8+">'
      + '</td></tr></tbody></table>';
    expect(paste(editor, { 'text/html': pasted, 'text/plain': 'Ada' }).defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(edits).toHaveLength(1));
    await editor.updateComplete;

    expect(mode(editor)).toBe('html');
    expect(edits[0].detail.html).toContain('https://example.test/logo.png');
    expect(edits[0].detail.html).not.toContain('file:');
    expect(edits[0].detail.html).not.toContain('svg+xml');
  });
});

describe('a message with such a signature', () => {
  const SIGNATURE = `<div class="alps-signature" data-alps-signature="">-- <br>${TABLE}</div>`;
  const TEXT = '-- \nAda\nEngines\n+40 123';
  const open = (props: Record<string, unknown>) => mount<AlpsMessageComposer>('alps-message-composer', { format: 'html', ...props });

  it('keeps it whole through an edit, in both parts', async () => {
    const composer = await open({ htmlText: `<br><br>${SIGNATURE}` });
    const sent = record<CustomEvent>(composer, 'text-changed');
    composer.editor!.chain().insertContentAt(0, '<p>Hello</p>').run();
    expect(sent.at(-1)!.detail.html).toContain(SIGNATURE);
    expect(sent.at(-1)!.detail.text).toContain(TEXT);
  });

  it('keeps it beside a quote, each in its place', async () => {
    const message = { Envelope: { Subject: 'x', Date: '2026-09-01T10:00:00Z', From: [{ Name: 'Grace', Mailbox: 'grace', Host: 'remote.test' }], To: [] } };
    const { quotedHtml, quotedText } = generateQuote('reply', message, 'cell', '<table><tbody><tr><td>cell</td></tr></tbody></table>', true);
    const text = `\n\n${TEXT}\n${quotedText}`;
    const composer = await open({ format: 'text', text, initialText: text, htmlText: `<br><br>${SIGNATURE}${quotedHtml}` });
    await update(composer, { text: `Agreed.${text}` });
    await update(composer, { format: 'html' });

    const doc = parse(composer.messageHtml);
    expect(doc.body.firstElementChild!.textContent).toBe('Agreed.');
    expect(composer.messageHtml).toContain(SIGNATURE);
    expect(composer.messageHtml.indexOf('data-alps-signature')).toBeLessThan(composer.messageHtml.indexOf('data-alps-quote'));
    expect(doc.querySelectorAll('table')).toHaveLength(2);
    expect(composer.messageHtml).not.toContain('&gt; ');
  });

  it('switched to HTML, keeps what was typed below it, and becomes text once it is edited itself', async () => {
    const opening = `\n\n${TEXT}\n`;
    const props = { format: 'text', text: opening, initialText: opening, htmlText: `<br><br>${SIGNATURE}` };
    const below = await open(props);
    await update(below, { text: `Hi\n\n${TEXT}\nP.S. more` });
    await update(below, { format: 'html' });
    expect(below.messageHtml).toContain(SIGNATURE);
    expect(below.editor!.getText()).toContain(`${TEXT}\n\nP.S. more`);

    const edited = await open(props);
    await update(edited, { text: opening.replace('Engines', 'Engines and more') });
    await update(edited, { format: 'html' });
    expect(edited.messageHtml).not.toContain('<table');
    expect(edited.editor!.getText()).toContain('Engines and more');
  });

  it('shows its images: the web ones through the proxy, a draft\'s own from its parts', async () => {
    const part = '/mailboxes/Drafts/messages/7/raw?part=1.2';
    const composer = await open({
      htmlText: SIGNATURE.replace('Engines', 'Engines<img src="cid:logo@alps">'),
      imageSource: (id: string) => (id === 'logo@alps' ? part : undefined),
    });
    const doc = parse(shadow<HTMLIFrameElement>(composer, '.signature-block iframe').srcdoc);
    expect([...doc.querySelectorAll('img')].map(img => img.getAttribute('src'))).toEqual([
      '/proxy?url=' + encodeURIComponent('https://example.test/logo.png'), part,
    ]);
    const policy = doc.querySelector('meta[http-equiv="Content-Security-Policy"]')!.getAttribute('content')!;
    expect(policy).toContain(`${location.origin}/mailboxes/Drafts/messages/7/raw`);
    expect(composer.messageHtml).toContain('src="cid:logo@alps"');
  });

  it('is cleaned as a draft is reopened', async () => {
    const composer = await open({ htmlText: SIGNATURE.replace('<b ', '<b onclick="x()" ').replace('Engines', '<img src="file:///x.png">') });
    composer.editor!.chain().insertContentAt(0, '<p>Hello</p>').run();
    expect(composer.messageHtml).toContain('data-alps-signature');
    expect(composer.messageHtml).not.toMatch(/onclick|file:/);
  });

  it('gives quoted message and signature iframes accessible titles', async () => {
    const message = { Envelope: { Subject: 'x', Date: '2026-09-01T10:00:00Z', From: [{ Name: 'Grace', Mailbox: 'grace', Host: 'remote.test' }], To: [] } };
    const { quotedHtml } = generateQuote('reply', message, 'cell', '<table><tbody><tr><td>cell</td></tr></tbody></table>', true);
    const composer = await open({ htmlText: `<br><br>${SIGNATURE}${quotedHtml}` });
    const sigFrame = shadow<HTMLIFrameElement>(composer, '.signature-block iframe');
    const quoteFrame = shadow<HTMLIFrameElement>(composer, '.quoted-message iframe');
    expect(sigFrame.title.trim().length).toBeGreaterThan(0);
    expect(quoteFrame.title.trim().length).toBeGreaterThan(0);
  });
});
