/**
 * A signature with a layout: tables, inline styles, images on the web.
 *
 * Neither the rich text editor nor the composer's has a place for those, and
 * both dropped them: a two-column signature came out as its bare text, and its
 * source, pasted, was sent as code. It is shown as it looks and edited as its
 * source instead, and a message holds it as one block, from the composer to the
 * draft and back.
 */
import { ContextProvider } from '@lit/context';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import '../src/components/alps-html-signature';
import '../src/components/alps-message-composer';
import '../src/components/alps-rich-signature';
import '../src/components/alps-signature-editor';
import type { AlpsHtmlSignature } from '../src/components/alps-html-signature';
import type { AlpsMessageComposer } from '../src/components/alps-message-composer';
import type { AlpsSignatureEditor } from '../src/components/alps-signature-editor';
import { i18nContext, type I18nStore } from '../src/store/i18n-store';
import { generateQuote } from '../src/utils/email-quote';
import {
  cleanSignature, looksLikeSource, MAX_SIGNATURE_SIZE, signatureFromSource, signatureHasLayout, signatureSize, signatureTextOf, signatureTooLong, type Signature,
} from '../src/utils/signature';
import { readHtmlFile } from '../src/utils/signature-images';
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
  /** The editor shown: the text, the rich text, the signature as it looks, or that and its source. */
  function view(editor: AlpsSignatureEditor) {
    const mode = shadow<HTMLElement & { value: string }>(editor, 'alps-toggle').value;
    if (mode === 'text') return 'text';
    expect(mode).toBe('formatted');
    const whole = editor.shadowRoot!.querySelector('alps-html-signature');
    if (!whole) return editor.shadowRoot!.querySelector('alps-rich-signature') ? 'rich' : 'none';
    return shadow(whole, '.source').hidden ? 'shown' : 'source';
  }

  type Tool = HTMLElement & { title: string; disabled: boolean; pressed?: boolean };
  const tools = (editor: AlpsSignatureEditor) =>
    [...shadow(editor, 'alps-rich-signature, alps-html-signature').shadowRoot!.querySelectorAll<Tool>('.tools alps-icon-btn')];
  /** A button of the editor shown, by the key of its name. */
  const button = (editor: AlpsSignatureEditor, name: string) =>
    tools(editor).find(el => el.title === name)!;
  const press = async (editor: AlpsSignatureEditor, name: string) => {
    button(editor, name).click();
    await editor.updateComplete;
    await shadow<any>(editor, 'alps-rich-signature, alps-html-signature').updateComplete;
  };
  const SOURCE = 'settings.identity.signatureSource';
  const REMOVE = 'settings.identity.signatureRemove';
  const INSERT_FILE = 'settings.identity.signatureInsertFile';

  /** Answers the next file dialog with a file of this source. */
  const answer = (source: string) => vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementationOnce(function (this: HTMLInputElement) {
    Object.defineProperty(this, 'files', { value: [new File([source], 'signature.htm', { type: 'text/html' })] });
    this.onchange!(new Event('change'));
  });

  const field = async (editor: AlpsSignatureEditor) => {
    const source = shadow<AlpsHtmlSignature>(editor, 'alps-html-signature');
    await source.updateComplete;
    return shadow(shadow(source, 'alps-textarea'), 'textarea') as HTMLTextAreaElement;
  };

  /** Pastes into the rich text editor as a browser does, by type. */
  function paste(editor: AlpsSignatureEditor, data: Record<string, string>) {
    const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true, composed: true }), {
      clipboardData: { getData: (type: string) => data[type] ?? '', files: [], items: [] },
    });
    shadow(shadow(editor, 'alps-rich-signature'), '.ProseMirror').dispatchEvent(event);
    return event;
  }

  it('opens in the simplest editor that holds the signature, a source out of sight', async () => {
    expect(view(await open('Ada'))).toBe('text');
    expect(view(await open({ text: 'Ada', html: '<p><strong>Ada</strong></p>' }))).toBe('rich');
    const editor = await open({ text: 'Ada', html: TABLE });
    expect(view(editor)).toBe('shown');
    expect(shadow(editor, 'alps-toggle').shadowRoot!.querySelectorAll('input[type=radio]')).toHaveLength(2);
  });

  it('has one toolbar over every editor, with the tools that do not apply turned off', async () => {
    const TEXT = ['messageComposer.bold', 'messageComposer.italic', 'messageComposer.underline', 'floatingComposer.insertLink'];
    const IMAGE = 'floatingComposer.insertImage';
    const ALL = [...TEXT, IMAGE, INSERT_FILE, SOURCE, REMOVE];
    const off = (editor: AlpsSignatureEditor) => tools(editor).filter(tool => tool.disabled).map(tool => tool.title);
    const pressed = (editor: AlpsSignatureEditor) => button(editor, SOURCE).pressed;

    const simple = await open({ text: 'Ada', html: '<p>Ada</p>' });
    const rich = shadow<any>(simple, 'alps-rich-signature');
    await rich.updateComplete;
    const bar = shadow<HTMLElement>(rich, '.tools');
    expect(bar.getAttribute('role')).toBe('toolbar');
    expect(bar.getAttribute('aria-label')).toBeTruthy();
    expect(tools(simple).map(tool => tool.title)).toEqual(ALL);
    expect([off(simple), pressed(simple)]).toEqual([[], false]);

    const whole = await open({ text: 'Ada', html: TABLE });
    await field(whole);
    expect(tools(whole).map(tool => tool.title)).toEqual(ALL);
    // No caret to put an image at.
    expect([off(whole), pressed(whole)]).toEqual([[...TEXT, IMAGE], false]);

    await press(whole, SOURCE);
    expect(tools(whole).map(tool => tool.title)).toEqual(ALL);
    expect([off(whole), pressed(whole)]).toEqual([TEXT, true]);

    // Nothing left to remove.
    await press(whole, REMOVE);
    expect(view(whole)).toBe('source');
    expect((await field(whole)).value).toBe('');
    expect(off(whole)).toEqual([...TEXT, REMOVE]);
    await press(whole, SOURCE);
    expect(view(whole)).toBe('rich');
    expect(off(whole)).toEqual([REMOVE]);
  });

  it('closes the source with the focus on its button, where the signature shown takes none', async () => {
    const editor = await open({ text: 'Ada', html: TABLE });
    await field(editor);
    await press(editor, SOURCE);
    await press(editor, SOURCE);
    const whole = shadow<AlpsHtmlSignature>(editor, 'alps-html-signature');
    await vi.waitFor(() => expect(whole.shadowRoot!.activeElement).toBe(button(editor, SOURCE)));
  });

  it('opens the source of any formatted signature, and closes it into the editor that holds the result', async () => {
    const editor = await open({ text: 'Ada', html: '<p><strong>Ada</strong></p>' });
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    const type = async (value: string) => {
      const area = await field(editor);
      area.value = value;
      area.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await editor.updateComplete;
    };
    await shadow<any>(editor, 'alps-rich-signature').updateComplete;
    await press(editor, SOURCE);
    expect(view(editor)).toBe('source');
    expect((await field(editor)).value).toBe('<p><strong>Ada</strong></p>');
    // The button that had the focus is gone.
    await vi.waitFor(() => expect(shadow(shadow(editor, 'alps-html-signature'), 'alps-textarea').shadowRoot!.activeElement).not.toBeNull());

    // It stays open whatever is typed: a table, no table, nothing.
    for (const html of [TABLE, '<p>Ada</p>', '']) {
      await type(html);
      expect(view(editor)).toBe('source');
    }
    await type(TABLE);
    await press(editor, SOURCE);
    expect(view(editor)).toBe('shown');
    await press(editor, SOURCE);
    await type('<p>Grace</p>');
    await press(editor, SOURCE);
    expect(view(editor)).toBe('rich');
    expect(shadow<any>(editor, 'alps-rich-signature').editor.getHTML()).toBe('<p>Grace</p>');
    // Closing it changes nothing in the signature.
    expect(edits.at(-1)!.detail).toEqual({ text: 'Grace', html: '<p>Grace</p>' });
  });

  it('inserts a file from either editor and says when one of its images is left out', async () => {
    const file = (cell: string) => `<html><head><title>Mine</title><style>td{color:red}</style></head><body><table><tbody><tr><td>${cell}</td></tr></tbody></table></body></html>`;
    const table = (cell: string) => `<table><tbody><tr><td>${cell}</td></tr></tbody></table>`;
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    const rich = shadow<any>(editor, 'alps-rich-signature');
    await rich.updateComplete;
    rich.editor.commands.focus('end');

    answer(file('Ada<img src="signature_files/image001.png">'));
    await press(editor, INSERT_FILE);
    await vi.waitFor(() => expect(edits).toHaveLength(1));
    await editor.updateComplete;
    expect(edits[0].detail).toEqual({ text: 'Regards\nAda', html: '<p>Regards</p>' + table('Ada') });
    expect(view(editor)).toBe('shown');
    expect(editor.shadowRoot!.querySelector('.left-out')).not.toBeNull();

    // With the source out of sight it goes to the end, wherever the caret was.
    (await field(editor)).setSelectionRange(3, 3);
    answer(file('Engines'));
    await press(editor, INSERT_FILE);
    await vi.waitFor(() => expect(edits).toHaveLength(2));
    await editor.updateComplete;
    expect(edits[1].detail).toEqual({ text: 'Regards\nAda\nEngines', html: '<p>Regards</p>' + table('Ada') + table('Engines') });
    expect(editor.shadowRoot!.querySelector('.left-out')).toBeNull();
  });

  it('removes a signature shown whole, and puts it back while nothing has taken its place', async () => {
    const saved = { text: 'Ada', html: TABLE };
    const editor = await open(saved);
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    const undo = () => editor.shadowRoot!.querySelector<HTMLElement>('alps-banner alps-button');
    await field(editor);
    expect(undo()).toBeNull();

    await press(editor, REMOVE);
    expect(edits.map(e => e.detail)).toEqual(['']);
    expect(view(editor)).toBe('rich');
    const rich = shadow<any>(editor, 'alps-rich-signature');
    await vi.waitFor(() => expect(rich.shadowRoot!.activeElement).toBe(shadow(rich, '.ProseMirror')));

    // The settings are read back, and the signature is still empty.
    await update(editor, { value: '', status: 'saved' });
    undo()!.click();
    await editor.updateComplete;
    expect(edits.at(-1)!.detail).toEqual(saved);
    expect(view(editor)).toBe('shown');
    expect(undo()).toBeNull();

    // A new signature is not one Undo may replace, even once cleared again.
    await press(editor, REMOVE);
    expect(undo()).not.toBeNull();
    const richEditor = shadow<any>(editor, 'alps-rich-signature').editor;
    richEditor.commands.insertContent('Grace');
    await editor.updateComplete;
    expect(undo()).toBeNull();
    richEditor.commands.clearContent(true);
    await editor.updateComplete;
    expect(undo()).toBeNull();
  });

  it('removes a rich text signature and puts it back with Undo', async () => {
    const saved = { text: 'Ada', html: '<p><strong>Ada</strong></p>' };
    const editor = await open(saved);
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    const rich = shadow<any>(editor, 'alps-rich-signature');
    await rich.updateComplete;

    await press(editor, REMOVE);
    expect(edits.at(-1)!.detail).toBe('');
    await vi.waitFor(() => expect(rich.shadowRoot!.activeElement).toBe(shadow(rich, '.ProseMirror')));
    const undo = editor.shadowRoot!.querySelector<HTMLElement>('alps-banner alps-button');
    expect(undo).not.toBeNull();

    undo!.click();
    await editor.updateComplete;
    expect(edits.at(-1)!.detail).toEqual(saved);
    expect(view(editor)).toBe('rich');
    expect(editor.shadowRoot!.querySelector('alps-banner')).toBeNull();
  });

  it('removes a signature too long to be saved, and puts back what was shown and what was saved', async () => {
    const saved = { text: 'Regards', html: '<p>Regards</p>' };
    const editor = await open(saved);
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    await shadow<any>(editor, 'alps-rich-signature').updateComplete;
    paste(editor, { 'text/plain': `<table title="${'x'.repeat(MAX_SIGNATURE_SIZE)}"><tbody><tr><td>Ada</td></tr></tbody></table>` });
    await vi.waitFor(() => expect(view(editor)).toBe('shown'));
    await field(editor);
    await press(editor, REMOVE);
    expect(editor.hasUnsavedChanges).toBe(false);
    shadow(editor, 'alps-banner alps-button').click();
    await editor.updateComplete;
    expect(edits.map(e => e.detail)).toEqual(['', saved]);
    expect(editor.hasUnsavedChanges).toBe(true);
    expect(view(editor)).toBe('shown');
  });

  it('leaves out an embedded image of a file that cannot be read, and says so', async () => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    await shadow<any>(editor, 'alps-rich-signature').updateComplete;
    answer('<p>Ada<img src="data:image/png;base64,AAAA"></p>');
    await press(editor, INSERT_FILE);
    await vi.waitFor(() => expect(edits).toHaveLength(1));
    await editor.updateComplete;
    expect(edits[0].detail).toMatchObject({ html: expect.stringContaining('<p>Ada</p>') });
    expect(view(editor)).toBe('rich');
    expect(editor.shadowRoot!.querySelector('.left-out')).not.toBeNull();
  });

  it('takes the source of a simple signature into the rich text itself', async () => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    const rich = shadow<any>(editor, 'alps-rich-signature');
    await rich.updateComplete;
    rich.editor.commands.focus('end');
    paste(editor, { 'text/plain': '<p><b>Ada</b></p>' });
    await vi.waitFor(() => expect(edits).toHaveLength(1));
    await editor.updateComplete;
    expect(view(editor)).toBe('rich');
    expect(rich.editor.getHTML()).toBe('<p>Regards<br><strong>Ada</strong></p>');
  });

  it('says so when a signature shown without its source is too long', async () => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    const edits = record<CustomEvent<Signature>>(editor, 'signature-input');
    await shadow<any>(editor, 'alps-rich-signature').updateComplete;
    paste(editor, { 'text/plain': `<table title="${'x'.repeat(MAX_SIGNATURE_SIZE)}"><tbody><tr><td>Ada</td></tr></tbody></table>` });
    await vi.waitFor(() => expect(view(editor)).toBe('shown'));
    const whole = shadow<AlpsHtmlSignature>(editor, 'alps-html-signature');
    await whole.updateComplete;
    expect(shadow(whole, '[role=alert]').textContent).toBe('settings.identity.signatureLimit');
    expect(edits).toHaveLength(0);
    expect(editor.hasUnsavedChanges).toBe(true);
  });

  it.each([
    ['a formatted table', { 'text/html': TABLE, 'text/plain': 'Ada' }],
    ['its source', { 'text/plain': TABLE }],
    ['its source, copied from an editor that colours it', { 'text/plain': TABLE, 'text/html': '<span style="color:red">&lt;table</span>' }],
  ])('is shown whole when %s is pasted into rich text', async (_what, data) => {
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
    expect(view(editor)).toBe('shown');
  });

  it('leaves a paste the rich text editor can hold to it', async () => {
    const editor = await open({ text: 'Regards', html: '<p>Regards</p>' });
    await shadow<any>(editor, 'alps-rich-signature').updateComplete;
    paste(editor, { 'text/html': '<p style="color:red"><b>Ada</b></p>', 'text/plain': 'Ada' });
    await editor.updateComplete;
    expect(view(editor)).toBe('rich');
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
    const area = await field(editor);
    await press(editor, SOURCE);
    expect(area.value).toBe(TABLE);
    const leftOut = () => editor.shadowRoot!.querySelector('.left-out');
    expect(leftOut()).toBeNull();

    const type = async (value: string) => {
      area.value = value;
      area.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await editor.updateComplete;
    };
    await type('<div onclick="x()">Ada <img src="file:///logo.png"></div>');
    expect(edits.at(-1)!.detail).toEqual({ text: 'Ada', html: '<div>Ada </div>' });
    expect(leftOut()).not.toBeNull();
    // What is typed stays as typed, also once the settings are read back.
    await update(editor, { value: structuredClone(edits.at(-1)!.detail) });
    expect((await field(editor)).value).toContain('onclick');

    await type('');
    expect(edits.at(-1)!.detail).toBe('');
    expect(leftOut()).toBeNull();
    expect(view(editor)).toBe('source');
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

    expect(view(editor)).toBe('shown');
    expect(editor.shadowRoot!.querySelector('.left-out')).not.toBeNull();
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
