/**
 * What a reply to an encrypted message quotes: the decrypted text, as any
 * reply quotes the message it answers. A forward, which opens with the lock
 * off, and a message with an encrypted block in its text quote none of it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const pgp = vi.hoisted(() => ({ readKey: vi.fn(), readPrivateKey: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() }));
vi.mock('openpgp', () => pgp);
import '../src/components/message-reader';
import '../../plugins/gpg/frontend/index';
import { clearCachedPrivateKey } from '../../plugins/gpg/frontend/gpg-crypto';
import { registry } from '../src/plugin-registry';
import { localFile } from '../src/store/compose-store';
import { MessageCache } from '../src/utils/message-cache';
import { cleanup, installMatchMedia, installResizeObserver, installScrollIntoView, mount, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const armored = '-----BEGIN PGP MESSAGE-----\nx\n-----END PGP MESSAGE-----';
const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
const pgpMime = {
  Type: 'multipart', Subtype: 'encrypted', Extended: { Params: { protocol: 'application/pgp-encrypted' } },
  Children: [
    { Type: 'application', Subtype: 'pgp-encrypted' },
    // Filed inline and with a Content-ID, as some programs write it.
    { Type: 'application', Subtype: 'octet-stream', ID: '<block@remote.test>', Extended: { Disposition: { Value: 'inline' } } },
  ],
};
const envelope = {
  Subject: 'Engines', Date: '2026-09-01T10:00:00Z', MessageID: '5@remote.test', Cc: [],
  From: [{ Name: 'Ada', Mailbox: 'ada', Host: 'remote.test' }],
  To: [{ Name: '', Mailbox: 'me', Host: 'example.test' }],
};

const entity = (...lines: string[]) => new Uint8Array(Buffer.from(lines.join('\r\n')));
const plain = entity('Content-Type: text/plain; charset=utf-8', '', 'The engine runs on <cards>.', 'Shall we meet?', '');
const image = (id: string) => [
  '--rel', 'Content-Type: image/png; name="chart.png"', `Content-ID: <${id}>`, 'Content-Disposition: inline; filename="chart.png"', '', 'pixels',
];
const rich = entity(
  'Content-Type: multipart/related; boundary="rel"', '', '--rel', 'Content-Type: multipart/alternative; boundary="alt"', '',
  '--alt', 'Content-Type: text/plain', '', 'As text.',
  '--alt', 'Content-Type: text/html', '', '<p onclick="x()">Figures <b>here</b> <img src="cid:chart@remote.test"></p><script>x()</script>', '--alt--',
  ...image('chart@remote.test'), ...image('unseen@remote.test'),
  '--rel', 'Content-Type: text/plain; name="notes.txt"', 'Content-Disposition: attachment; filename="notes.txt"', '', 'milk', '--rel--', '',
);

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  registry.setEnabledPlugins(['gpg']);
  pgp.readPrivateKey.mockResolvedValue({ isDecrypted: () => true, getKeyIDs: () => [] });
  pgp.readMessage.mockResolvedValue({ getEncryptionKeyIDs: () => [] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.startsWith('/gpg/keys')) return new Response('{"encrypted_private_key":"key"}');
    return url === '/mailboxes/INBOX/messages/5/raw?part=2' ? new Response(armored) : new Response('{}', { status: 404 });
  }));
});

afterEach(() => {
  cleanup();
  clearCachedPrivateKey();
  MessageCache.clear();
  registry.setEnabledPlugins(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** Opens a message that decrypts to `data`, and answers what each action would open the composer with. */
async function open(data: Uint8Array | string, preferredView = 'html') {
  const inline = typeof data === 'string';
  const message = { UID: '5', Mailbox: 'INBOX', Flags: ['\\Seen'], Envelope: envelope, ...(!inline && { BodyStructure: pgpMime }) };
  pgp.decrypt.mockResolvedValue({ data });
  MessageCache.set('INBOX', '5', preferredView, {
    Message: message, Attachments: [], HasHTML: false, HasText: inline,
    ...(inline && { Part: { Path: [1], MIMEType: 'text/plain' }, RawText: armored }),
  } as any);
  const settings = { enableThreading: true, preferredView, showRemoteContent: 'never', showSenderAvatars: true };
  const openComposer = vi.fn();
  const el = await mount<El>('alps-message-reader', {
    settingsStore: Object.assign(new EventTarget(), { getState: () => settings }), i18nStore, composeStore: { openComposer },
    mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }], messages: [message], message,
  });
  await waitFor(() => !!el.content && !el.loading, 'the body');
  const from = async (start: () => unknown) => {
    openComposer.mockClear();
    void start();
    await waitFor(() => openComposer.mock.calls.length > 0, 'the composer to open');
    return openComposer.mock.calls[0][0];
  };
  return {
    el,
    toolbar: (action: string) => from(() => el._handleAction(action)),
    card: (action: string) => from(() => el._handleActionForItem(action, el.threadItems[0])),
  };
}

describe('a reply to an encrypted message', () => {
  for (const action of ['reply', 'replyAll']) {
    it(`quotes its text (${action})`, async () => {
      const opened = await open(plain);
      for (const composer of [await opened.toolbar(action), await opened.card(action)]) {
        expect(composer.text).toMatch(/Ada wrote:\n> The engine runs on <cards>\.\n> Shall we meet\?$/);
        expect(composer.html).toContain('The engine runs on &lt;cards&gt;.<br>Shall we meet?</blockquote>');
        expect(composer).toMatchObject({ encryptGpg: true, quotesEncrypted: true, attachments: [] });
      }
    });
  }

  it('quotes its HTML as any other, with the images it shows kept in the page', async () => {
    const opened = await open(rich);
    for (const composer of [await opened.toolbar('reply'), await opened.card('reply')]) {
      expect(composer.html).toContain('<p>Figures <b>here</b> <img src="cid:chart@remote.test"></p></blockquote>');
      expect(composer.text).toContain('> Figures here');
      // Neither the image the text does not show, nor the file, nor the block.
      expect(composer.attachments).toMatchObject([
        { filename: 'chart.png', type: 'image/png', inline: true, contentId: 'chart@remote.test', enclosed: 'chart@remote.test' },
      ]);
      expect((await composer.attachments[0][localFile].text()).trim()).toBe('pixels');
    }
  });

  it('quotes the plain text when that is what the reader shows', async () => {
    const composer = await (await open(rich, 'text')).toolbar('reply');
    expect(composer.text).toMatch(/> As text\.$/);
    expect(composer.html).not.toContain('Figures');
    expect(composer.attachments).toEqual([]);
  });

  it('leaves what was decrypted out of the session cache', async () => {
    await (await open(plain)).toolbar('reply');
    expect(JSON.stringify(MessageCache.get('INBOX', '5', 'html'))).not.toContain('engine');
  });
});

describe('nothing decrypted is quoted', () => {
  const check = (composer: any) => {
    expect(composer.text + composer.html).not.toMatch(/engine|cards/);
    expect(composer.quotesEncrypted).toBeUndefined();
  };

  it('in a forward, which opens with the lock off', async () => {
    const opened = await open(plain);
    for (const composer of [await opened.toolbar('forward'), await opened.card('forward')]) {
      check(composer);
      expect(composer.encryptGpg).toBeUndefined();
    }
  });

  it('of an encrypted block in the text of a message', async () => {
    const opened = await open('The engine runs on cards.');
    expect(opened.el.content).toContain('The engine runs on cards.');
    for (const composer of [await opened.toolbar('reply'), await opened.card('reply')]) check(composer);
  });
});
