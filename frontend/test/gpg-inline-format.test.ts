/**
 * How the reader shows an inline PGP message.
 *
 * Inline PGP is a block of text in a text/plain part. Nothing in it can say
 * that the text inside is HTML, so what comes out is text, unless it is an
 * HTML body, as older ALPS sent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const openpgp = vi.hoisted(() => ({
  readPrivateKey: vi.fn(async () => ({ isDecrypted: () => true })),
  readMessage: vi.fn(async () => ({})),
  decrypt: vi.fn(),
}));
vi.mock('openpgp', () => openpgp);

const { handleReaderContent } = await import('../../plugins/gpg/frontend/gpg-crypto');
const i18nStore = { t: (key: string) => key };

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"encrypted_private_key":"key"}')));
});

afterEach(() => {
  window.dispatchEvent(new CustomEvent('session-cleared'));
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the text of a decrypted block', () => {
  const content = '-----BEGIN PGP MESSAGE-----\nx\n-----END PGP MESSAGE-----';
  const read = (data: string) => {
    openpgp.decrypt.mockResolvedValueOnce({ data });
    return handleReaderContent({ content, banners: [], i18nStore });
  };

  it.each([
    '<p dir="auto">Hej</p><p dir="auto">Mvh</p>',
    '<ul><li><p dir="auto">one</p></li></ul>',
    '<h2 dir="auto">Title</h2><p dir="auto">Hej</p>\n',
    '<blockquote>quoted</blockquote>',
    '<br><br><div class="alps-signature">-- <br>Johan</div>',
    '<!DOCTYPE html>\n<html><body>Hej</body></html>',
  ])('is shown as HTML when it is an HTML body: %s', async (data) => {
    expect(await read(data)).toBe(data);
  });

  it.each([
    ['Use a <div> or a <br> tag.', 'Use a &lt;div&gt; or a &lt;br&gt; tag.'],
    ['The markup was\n<p>Hej</p>', 'The markup was<br/>&lt;p&gt;Hej&lt;/p&gt;'],
    ['<p> opens a paragraph.', '&lt;p&gt; opens a paragraph.'],
    ['<ada@example.com> wrote', '&lt;ada@example.com&gt; wrote'],
  ])('is shown as written when it only mentions a tag: %s', async (data, shown) => {
    expect(await read(data)).toBe(shown);
  });
});

describe('the message around a block', () => {
  const block = '-----BEGIN PGP MESSAGE-----\nx\n-----END PGP MESSAGE-----';
  const read = async (content: string, isHtml: boolean) => {
    openpgp.decrypt.mockResolvedValue({ data: 'Hej' });
    const payload = { content, isHtml, banners: [] as unknown[], i18nStore };
    return { body: await handleReaderContent(payload), banners: payload.banners.length };
  };

  it.each([
    [`<p>See below.</p><pre>${block}</pre>`, '<p>See below.</p><pre>Hej</pre>'],
    [`<table><tr><td><font color="red">${block}</font></td></tr></table>`, '<table><tr><td><font color="red">Hej</font></td></tr></table>'],
    [`${block}<br>-- <br>Ada`, 'Hej<br>-- <br>Ada'],
    [`<p>alps-block <b title="alps-block">x</b></p><div>${block}</div>`, '<p>alps-block <b title="alps-block">x</b></p><div>Hej</div>'],
  ])('is kept as HTML when the block stands in its text: %s', async (content, body) => {
    expect(await read(content, true)).toEqual({ body, banners: 1 });
  });

  it.each([
    ['an attribute', `<p title="${block}">Hello</p>`],
    ['an attribute without quotes', `<p title=${block}>Hello</p>`],
    ['a tag that does not end', `<p>Hello</p><p title="${block}`],
    ['a link', `<a href="https://example.com/">${block}</a>`],
    ['a comment', `<!-- ${block} --><p>Hello</p>`],
    ['a style sheet', `<style>${block}</style><p>Hello</p>`],
    ['a form control', `<textarea>${block}</textarea>`],
    ['a drawing', `<svg><text>${block}</text></svg>`],
    ['an object', `<object>${block}</object><p>Hello</p>`],
    ['a datalist', `<datalist><option>${block}</option></datalist><p>Hello</p>`],
  ])('is shown as received, and no key is asked for, when the block is in %s', async (_name, content) => {
    expect(await read(content, true)).toEqual({ body: content, banners: 0 });
    expect(fetch).not.toHaveBeenCalled();
    expect(openpgp.decrypt).not.toHaveBeenCalled();
  });

  it('is shown as written in a plain-text body', async () => {
    const { body } = await read(`Use <b> & "quotes".\r\n\r\n${block}\r\n-- \r\nAda <ada@example.com>\r\n`, false);
    expect(body).toBe('Use &lt;b&gt; &amp; &quot;quotes&quot;.<br/><br/>Hej<br/>-- <br/>Ada &lt;ada@example.com&gt;');
  });
});
