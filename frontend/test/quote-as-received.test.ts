/**
 * What a plugin shows in place of a message's HTML, such as the text of an
 * encrypted block, stays in the reader. A quote, or a message edited as new,
 * starts from the HTML as it was received.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const pgp = vi.hoisted(() => ({ readKey: vi.fn(), readPrivateKey: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() }));
vi.mock('openpgp', () => pgp);
import '../src/components/message-reader';
import '../../plugins/gpg/frontend/index';
import { clearCachedPrivateKey } from '../../plugins/gpg/frontend/gpg-crypto';
import { registry } from '../src/plugin-registry';
import { MessageCache } from '../src/utils/message-cache';
import { cleanup, installMatchMedia, installResizeObserver, installScrollIntoView, mount, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const block = '-----BEGIN PGP MESSAGE-----\nwcBMA\n-----END PGP MESSAGE-----';
const received = `<p>See below.</p><pre>${block}</pre><p><img src="https://remote.test/logo.png"></p>`;
const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
const settings = { enableThreading: true, preferredView: 'html', showRemoteContent: 'ask', showSenderAvatars: true };
const settingsStore = Object.assign(new EventTarget(), { getState: () => settings });

const message = {
  UID: '5', Mailbox: 'INBOX', Flags: ['\\Seen'],
  Envelope: {
    Subject: 'Engines', Date: '2026-09-01T10:00:00Z', MessageID: '5@remote.test', Cc: [],
    From: [{ Name: 'Ada', Mailbox: 'ada', Host: 'remote.test' }],
    To: [{ Name: '', Mailbox: 'me', Host: 'example.test' }],
  },
};

let el: El;
let openComposer: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  registry.setEnabledPlugins(['gpg']);
  pgp.readPrivateKey.mockResolvedValue({ isDecrypted: () => true, getKeyIDs: () => [] });
  pgp.readMessage.mockResolvedValue({ getEncryptionKeyIDs: () => [] });
  pgp.decrypt.mockResolvedValue({ data: 'The engine runs on cards.' });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).startsWith('/gpg/keys')
    ? new Response('{"encrypted_private_key":"key"}')
    : new Response('{}', { status: 404 })));
  MessageCache.set('INBOX', '5', 'html', {
    Message: message, Part: { Path: [1], MIMEType: 'text/html' }, Attachments: [],
    RawHtml: received, HasHTML: true, HasText: false,
  });
  openComposer = vi.fn();
  el = await mount<El>('alps-message-reader', {
    settingsStore, i18nStore, composeStore: { openComposer },
    mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }], messages: [message], message,
  });
  await waitFor(() => !!el.content && !el.loading, 'the body');
});

afterEach(() => {
  cleanup();
  clearCachedPrivateKey();
  MessageCache.clear();
  registry.setEnabledPlugins(null);
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const starts: Record<string, () => unknown> = {
  'a reply': () => el._handleAction('reply'),
  'a reply to all': () => el._handleAction('replyAll'),
  'a forward': () => el._handleAction('forward'),
  'a message edited as new': () => el._handleAction('editAsNew'),
  "a reply from the message's card": () => el._handleActionForItem('reply', el.threadItems[0]),
  "a forward from the message's card": () => el._handleActionForItem('forward', el.threadItems[0]),
  "a message edited as new from its card": () => el._handleActionForItem('editAsNew', el.threadItems[0]),
  'an edited draft': () => el._handleEditDraft(),
};

describe('a message with an encrypted block in its HTML', () => {
  it('is shown decrypted', () => {
    expect(el.content).toContain('The engine runs on cards.');
    expect(el.content).not.toContain('BEGIN PGP MESSAGE');
  });

  it.each(Object.keys(starts))('goes into %s as it was received', async (name) => {
    void starts[name]();
    await waitFor(() => openComposer.mock.calls.length > 0, 'the composer to open');
    const { html, text } = openComposer.mock.calls[0][0];
    for (const body of [html, text]) {
      expect(body).toContain('See below.');
      expect(body).toContain('BEGIN PGP MESSAGE');
      expect(body).not.toContain('The engine runs on cards.');
    }
  });

  it.each([
    ['the reader', () => el.loadRemoteResources()],
    ['its card', () => el.loadRemoteResourcesForItem(el.threadItems[0])],
  ])('keeps remote content blocked on a decrypted message via %s', async (_name, load) => {
    expect(el.hasRemoteResources).toBe(false);
    load();
    expect(el.content).toContain('The engine runs on cards.');
    expect(el.content).not.toContain('/proxy?url=');
    expect(el.threadItems[0].content).toBe(el.content);
  });
});

describe('a non-decrypted reader:content hook', () => {
  it.each([
    ['the reader', (reader: El) => reader.loadRemoteResources()],
    ['its card', (reader: El) => reader.loadRemoteResourcesForItem(reader.threadItems[0])],
  ])('keeps the hook output when %s loads its remote content, while quoting starts from the received HTML', async (_name, load) => {
    const plainHtml = '<p>See below.</p><p><img src="https://remote.test/logo.png"></p>';
    const hook = (payload: any) => (typeof payload.content === 'string' && payload.isHtml
      ? payload.content.replace('See below.', 'Rewritten by hook.')
      : undefined);
    registry.registerHook('reader:content', hook);
    try {
      cleanup();
      MessageCache.clear();
      MessageCache.set('INBOX', '5', 'html', {
        Message: message, Part: { Path: [1], MIMEType: 'text/html' }, Attachments: [],
        RawHtml: plainHtml, HasHTML: true, HasText: false,
      });
      const reader = await mount<El>('alps-message-reader', {
        settingsStore, i18nStore, composeStore: { openComposer },
        mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }], messages: [message], message,
      });
      await waitFor(() => !!reader.content && !reader.loading, 'the body');
      expect(reader.hasRemoteResources).toBe(true);
      expect(reader.content).toContain('Rewritten by hook.');

      load(reader);
      expect(reader.content).toContain('Rewritten by hook.');
      expect(reader.content).not.toContain('See below.');
      expect(reader.content).toContain('/proxy?url=');
      expect(reader.threadItems[0].content).toBe(reader.content);

      void reader._handleAction('reply');
      await waitFor(() => openComposer.mock.calls.length > 0, 'the composer to open');
      expect(openComposer.mock.calls[0][0].html).toContain('See below.');
      expect(openComposer.mock.calls[0][0].html).not.toContain('Rewritten by hook.');
    } finally {
      registry.hooks.set('reader:content', (registry.hooks.get('reader:content') ?? []).filter(entry => entry.handler !== hook));
    }
  });
});
