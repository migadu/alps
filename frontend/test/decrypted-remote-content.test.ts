/**
 * Nothing remote is loaded in a message the reader decrypted, whatever the
 * user's setting, and the reader does not offer to load it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const pgp = vi.hoisted(() => ({ readKey: vi.fn(), readPrivateKey: vi.fn(), readMessage: vi.fn(), decrypt: vi.fn() }));
vi.mock('openpgp', () => pgp);
import '../src/components/message-reader';
import '../../plugins/gpg/frontend/index';
import { clearCachedPrivateKey } from '../../plugins/gpg/frontend/gpg-crypto';
import { registry } from '../src/plugin-registry';
import { MessageCache } from '../src/utils/message-cache';
import { trustedSendersStore } from '../src/store/trusted-senders-store';
import { cleanup, installMatchMedia, installResizeObserver, installScrollIntoView, mount, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const block = '-----BEGIN PGP MESSAGE-----\nwcBMA\n-----END PGP MESSAGE-----';
const image = '<img src="https://remote.test/logo.png">';
const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
const message = {
  UID: '5', Mailbox: 'INBOX', Flags: ['\\Seen'],
  Envelope: { Subject: 'Engines', Date: '2026-09-01T10:00:00Z', From: [{ Name: 'Ada', Mailbox: 'ada', Host: 'remote.test' }], To: [], Cc: [] },
};

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  registry.setEnabledPlugins(['gpg']);
  pgp.readPrivateKey.mockResolvedValue({ isDecrypted: () => true, getKeyIDs: () => [] });
  pgp.readMessage.mockResolvedValue({ getEncryptionKeyIDs: () => [] });
  pgp.decrypt.mockResolvedValue({ data: `<p>The engine runs on cards.${image}</p>` });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).startsWith('/gpg/keys')
    ? new Response('{"encrypted_private_key":"key"}')
    : url === '/settings/trusted-senders'
      ? new Response('{"senders":[{"address":"ada@remote.test"}],"limit":200}')
      : new Response('{}', { status: 404 })));
});

afterEach(() => {
  cleanup();
  clearCachedPrivateKey();
  MessageCache.clear();
  window.dispatchEvent(new CustomEvent('session-cleared'));
  registry.setEnabledPlugins(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

async function open(view: 'html' | 'text', body: string, showRemoteContent: 'ask' | 'always' | 'trusted'): Promise<El> {
  const isHtml = view === 'html';
  // Ada is a trusted sender.
  if (showRemoteContent === 'trusted') await trustedSendersStore.load();
  MessageCache.set('INBOX', '5', view, {
    Message: message, Part: { Path: [1], MIMEType: isHtml ? 'text/html' : 'text/plain' }, Attachments: [],
    ...(isHtml ? { RawHtml: body } : { RawText: body }), HasHTML: isHtml, HasText: !isHtml,
  });
  const settings = { enableThreading: true, preferredView: view, showRemoteContent, showSenderAvatars: true };
  const el = await mount<El>('alps-message-reader', {
    settingsStore: Object.assign(new EventTarget(), { getState: () => settings }), i18nStore, composeStore: {},
    mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }], messages: [message], message,
  });
  await waitFor(() => !!el.content && !el.loading, 'the body');
  return el;
}

const offersToLoad = (el: El) => !!el.shadowRoot!.querySelector('alps-banner[variant="privacy"]');

/** The images on screen, and whether the frame's own policy lets the proxy be asked. */
function shown(el: El) {
  const doc = new DOMParser().parseFromString(el.content, 'text/html');
  return {
    images: [...doc.querySelectorAll('img')].map(img => img.getAttribute('src')!),
    proxyAllowed: doc.querySelector('meta[http-equiv]')!.getAttribute('content')!.includes('/proxy'),
  };
}

describe('a decrypted message', () => {
  for (const view of ['html', 'text'] as const) {
    for (const setting of ['ask', 'always', 'trusted'] as const) {
      it(`shows no remote image, as ${view} with remote content set to ${setting}`, async () => {
        const el = await open(view, view === 'html' ? `<p>See below.${image}</p><pre>${block}</pre>` : `${block}\n`, setting);
        expect(el.content).toContain('The engine runs on cards.');
        const blocked = () => {
          const { images, proxyAllowed } = shown(el);
          expect(images).toHaveLength(view === 'html' ? 2 : 1);
          for (const src of images) expect(src).toMatch(/^data:image\/gif/);
          expect(proxyAllowed).toBe(false);
          expect(offersToLoad(el)).toBe(false);
        };
        blocked();

        el.loadRemoteResources();
        el.loadRemoteResourcesForItem(el.threadItems[0]);
        await el.updateComplete;
        blocked();
      });
    }
  }
});

describe('any other message', () => {
  it.each([
    ['one that is not encrypted', `<p>See below.${image}</p>`],
    ['one that could not be decrypted', `<p>See below.${image}</p><pre>${block}</pre>`],
  ])('offers to load its remote images: %s', async (_name, body) => {
    pgp.decrypt.mockRejectedValue(new Error('no session key'));
    const el = await open('html', body, 'ask');
    expect(offersToLoad(el)).toBe(true);
    el.loadRemoteResources();
    expect(shown(el)).toEqual({ images: ['/proxy?url=https%3A%2F%2Fremote.test%2Flogo.png'], proxyAllowed: true });
  });
});
