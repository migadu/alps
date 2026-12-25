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
