/**
 * A reply to a message the reader decrypted opens with the composer's lock
 * on. Any other window opens with it off.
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

const armored = '-----BEGIN PGP MESSAGE-----\nx\n-----END PGP MESSAGE-----';
const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
const settings = { enableThreading: true, preferredView: 'text', showRemoteContent: 'never', showSenderAvatars: true };
const settingsStore = Object.assign(new EventTarget(), { getState: () => settings });

const message = {
  UID: '5', Mailbox: 'INBOX', Flags: ['\\Seen'],
  Envelope: {
    Subject: 'Engines', Date: '2026-09-01T10:00:00Z', MessageID: '5@remote.test', Cc: [],
    From: [{ Name: 'Ada', Mailbox: 'ada', Host: 'remote.test' }],
    To: [{ Name: '', Mailbox: 'me', Host: 'example.test' }],
  },
};

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  registry.setEnabledPlugins(['gpg']);
  pgp.readPrivateKey.mockResolvedValue({ isDecrypted: () => true, getKeyIDs: () => [] });
  pgp.readMessage.mockResolvedValue({ getEncryptionKeyIDs: () => [] });
  pgp.decrypt.mockResolvedValue({ data: 'The engine runs on cards.' });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).startsWith('/gpg/keys')
    ? new Response('{"encrypted_private_key":"key"}')
    : new Response('{}', { status: 404 })));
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

async function open(text: string) {
  MessageCache.set('INBOX', '5', 'text', {
    Message: message, Part: { Path: [1], MIMEType: 'text/plain' }, Attachments: [],
    RawText: text, HasHTML: false, HasText: true,
  });
  const openComposer = vi.fn();
  const el = await mount<El>('alps-message-reader', {
    settingsStore, i18nStore, composeStore: { openComposer },
    mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }], messages: [message], message,
  });
  await waitFor(() => !!el.content && !el.loading, 'the body');
  /** The lock of the window an action opens: on, or as in any new window. */
  const lock = async (start: () => unknown) => {
    openComposer.mockClear();
    void start();
    await waitFor(() => openComposer.mock.calls.length > 0, 'the composer to open');
    return openComposer.mock.calls[0][0].encryptGpg;
  };
  return { el, lock };
}

describe('the lock of a reply', () => {
  for (const action of ['reply', 'replyAll']) {
    it(`is on for ${action} to a decrypted message`, async () => {
      const { el, lock } = await open(armored);
      expect(el.content).toContain('The engine runs on cards.');
      expect(await lock(() => el._handleAction(action))).toBe(true);
      expect(await lock(() => el._handleActionForItem(action, el.threadItems[0]))).toBe(true);
    });
  }

  it('is left off for a forward', async () => {
    const { el, lock } = await open(armored);
    expect(await lock(() => el._handleAction('forward'))).toBeUndefined();
    expect(await lock(() => el._handleActionForItem('forward', el.threadItems[0]))).toBeUndefined();
  });

  it('is left off for a message that was not encrypted', async () => {
    const { el, lock } = await open('The engine runs on cards.');
    expect(await lock(() => el._handleAction('reply'))).toBeUndefined();
    expect(await lock(() => el._handleActionForItem('reply', el.threadItems[0]))).toBeUndefined();
  });

  it('is left off for a message that could not be decrypted', async () => {
    pgp.decrypt.mockRejectedValue(new Error('no session key'));
    const { el, lock } = await open(armored);
    expect(await lock(() => el._handleAction('reply'))).toBeUndefined();
  });
});
