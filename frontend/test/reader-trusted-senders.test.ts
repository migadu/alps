/**
 * Remote content from trusted senders, in the reader.
 *
 * With "Load from trusted senders", each message decides for itself once its
 * own body, and with it the server's verdict, has arrived. One card's
 * permission is never another's: a conversation can hold a listed sender and
 * one who is not.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/components/message-reader';
import { cleanup, installMatchMedia, installResizeObserver, installScrollIntoView, mount, record, shadowAll, text, waitFor } from './helpers/dom';
import { MessageCache } from '../src/utils/message-cache';
import { trustedSendersStore } from '../src/store/trusted-senders-store';
import { registry } from '../src/plugin-registry';

type El = HTMLElement & Record<string, any>;

const image = '<img src="https://remote.test/logo.png">';
const proxied = '/proxy?url=https%3A%2F%2Fremote.test%2Flogo.png';

const message = (uid: string, mailbox: string, name: string, date: string) => ({
  UID: uid, Mailbox: 'INBOX', Flags: ['\\Seen'],
  Envelope: {
    Subject: 'Engines', Date: date, MessageID: `${uid}@example.com`,
    From: [{ Name: name, Mailbox: mailbox, Host: 'example.com' }], To: [], Cc: [],
  },
});

// Ada is on the list, Grace is not.
const fromAda = message('1', 'ada', 'Ada', '2026-09-01T10:00:00Z');
const fromGrace = message('2', 'grace', 'Grace', '2026-09-02T10:00:00Z');
const fromGraceAgain = message('3', 'grace', 'Grace', '2026-09-03T10:00:00Z');

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string, params?: Record<string, unknown>) => params ? `${key} ${Object.values(params).join(' ')}` : key,
});

let failed = new Set<string>();
// Bodies answered without the message, and so without a verdict.
let withoutMessage = new Set<string>();
let requests: { url: string; method: string; body?: string }[] = [];
/** The error code an add is refused with, if any. */
let addRefusal: string | null = null;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

let senders: { address: string; name?: string }[] = [];
let adasConversation: any[] = [];
let gracesConversation: any[] = [];

beforeEach(async () => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  failed = new Set();
  withoutMessage = new Set();
  requests = [];
  addRefusal = null;
  senders = [{ address: 'ada@example.com', name: 'Ada' }];
  adasConversation = [fromAda, fromGrace];
  gracesConversation = [fromGrace];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    requests.push({ url: u, method, body: init.body as string | undefined });
    if (u === '/settings/trusted-senders') {
      if (method === 'POST' && addRefusal) return json({ error: addRefusal }, 400);
      if (method === 'POST') senders = [...senders, JSON.parse(init.body as string)];
      return json({ senders, limit: 200 });
    }
    if (u.startsWith('/mailboxes/INBOX/messages/1/thread')) return json({ Messages: adasConversation });
    if (u.startsWith('/mailboxes/INBOX/messages/2/thread')) return json({ Messages: gracesConversation });
    for (const msg of [fromAda, fromGrace, fromGraceAgain]) {
      if (u.startsWith(`/mailboxes/INBOX/messages/${msg.UID}?`)) {
        return json({
          ...(withoutMessage.has(msg.UID) ? {} : { Message: { ...msg, HasBimiFailed: failed.has(msg.UID) } }),
          Part: { Path: [1], MIMEType: 'text/html' }, Body: `<p>Hello.${image}</p>`, HasHTML: true, Attachments: [],
        });
      }
    }
    return new Response('{}', { status: 404 });
  }));
  await trustedSendersStore.load();
});

afterEach(() => {
  cleanup();
  MessageCache.clear();
  window.dispatchEvent(new CustomEvent('session-cleared'));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function open(msg: any, messages: any[], showRemoteContent = 'trusted'): Promise<El> {
  const settings = { enableThreading: true, preferredView: 'html', showRemoteContent, showSenderAvatars: true };
  const el = await mount<El>('alps-message-reader', {
    settingsStore: Object.assign(new EventTarget(), { getState: () => settings }), i18nStore, composeStore: new EventTarget(),
    mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }], messages, message: msg,
  });
  await waitFor(() => !!el.content && !el.loading, 'the body');
  return el;
}

/** The images in a body, as the sanitizer left them. */
const images = (content: string) =>
  [...new DOMParser().parseFromString(content, 'text/html').querySelectorAll('img')].map(img => img.getAttribute('src'));

const privacyBanner = (root: El) => root.shadowRoot!.querySelector('alps-banner[variant="privacy"]');
const alwaysLoadButton = (root: El) => [...(privacyBanner(root)?.querySelectorAll<HTMLElement>('alps-button') ?? [])]
  .find(button => button.textContent!.includes('messageReader.alwaysLoadFrom'));

describe('remote content from trusted senders', () => {
  it('a trusted card does not lend its permission to another card', async () => {
    const el = await open(fromAda, [fromAda]);
    await waitFor(() => shadowAll(el, 'alps-thread-card').length === 2, 'the conversation');
    const cards = () => shadowAll<El>(el, 'alps-thread-card');
    expect(cards()[0].item.allowRemoteResources).toBe(true);
    expect(images(cards()[0].item.content)).toEqual([proxied]);

    el.toggleItemExpansion(cards()[1].item);
    await waitFor(() => !!cards()[1].item.content && !cards()[1].item.loading, 'the second body');
    const second = cards()[1].item;
    expect(second.allowRemoteResources).toBe(false);
    expect(second.hasRemoteResources).toBe(true);
    expect(images(second.content)[0]).toMatch(/^data:image\/gif/);
    // The second card is Grace's, so it offers to always load from her.
    await cards()[1].updateComplete;
    expect(alwaysLoadButton(cards()[1])).toBeTruthy();
    expect(alwaysLoadButton(cards()[0])).toBeFalsy();

    // From the card, as from the reader's own banner.
    alwaysLoadButton(cards()[1])!.click();
    await waitFor(() => images(cards()[1].item.content)[0] === proxied, 'the second card\'s remote image');
    expect(trustedSendersStore.has('grace@example.com')).toBe(true);
  });

  it('shows Always load from for an unlisted sender when the setting is trusted', async () => {
    const el = await open(fromGrace, [fromGrace]);
    expect(el.allowRemoteResources).toBe(false);
    const button = alwaysLoadButton(el);
    expect(button).toBeTruthy();
    expect(button!.textContent).toContain('grace@example.com');
    expect(text(el)).toContain('messageReader.loadRemoteContent');
  });

  it('hides Always load from when the verdict failed', async () => {
    failed.add('2');
    const el = await open(fromGrace, [fromGrace]);
    expect(privacyBanner(el)).toBeTruthy();
    expect(alwaysLoadButton(el)).toBeFalsy();
  });

  it('loads nothing from a listed sender whose verdict failed', async () => {
    failed.add('1');
    adasConversation = [fromAda];
    const el = await open(fromAda, [fromAda]);
    expect(el.allowRemoteResources).toBe(false);
    expect(images(el.content)[0]).toMatch(/^data:image\/gif/);
    expect(privacyBanner(el)).toBeTruthy();
    expect(alwaysLoadButton(el)).toBeFalsy();
  });

  it('loads nothing, and offers nothing, while the verdict is not known', async () => {
    withoutMessage.add('1');
    adasConversation = [fromAda];
    const el = await open(fromAda, [fromAda]);
    expect(el.allowRemoteResources).toBe(false);
    expect(images(el.content)[0]).toMatch(/^data:image\/gif/);
    expect(privacyBanner(el)).toBeTruthy();
    expect(alwaysLoadButton(el)).toBeFalsy();
  });

  it('offers Always load from only once the list has been read', async () => {
    window.dispatchEvent(new CustomEvent('session-cleared'));
    const el = await open(fromGrace, [fromGrace]);
    expect(privacyBanner(el)).toBeTruthy();
    expect(alwaysLoadButton(el)).toBeFalsy();
    await trustedSendersStore.load();
    await el.updateComplete;
    expect(alwaysLoadButton(el)).toBeTruthy();
  });

  it('adds the sender once, however often Always load from is clicked', async () => {
    const el = await open(fromGrace, [fromGrace]);
    const button = alwaysLoadButton(el)!;
    button.click();
    await el.updateComplete;
    expect(button.hasAttribute('busy')).toBe(true);
    button.click();
    await waitFor(() => images(el.content)[0] === proxied, 'the remote image');
    expect(requests.filter(r => r.method === 'POST')).toHaveLength(1);
  });

  it('clicking Always load from adds the sender and loads that message\'s remote content', async () => {
    const el = await open(fromGrace, [fromGrace]);
    alwaysLoadButton(el)!.click();
    await waitFor(() => images(el.content)[0] === proxied, 'the remote image');
    const post = requests.find(r => r.method === 'POST');
    expect(JSON.parse(post!.body!)).toEqual({ address: 'grace@example.com', name: 'Grace' });
    expect(trustedSendersStore.has('grace@example.com')).toBe(true);
    await el.updateComplete;
    expect(privacyBanner(el)).toBeNull();
  });

  it.each([
    ['trusted_senders_full', 'toast.trustedSendersFull'],
    ['trusted_senders_unavailable', 'toast.trustedSenderAddFailed'],
    ['trusted_sender_invalid', 'toast.trustedSenderAddFailed'],
  ])('says so in a toast when the add is refused with %s, and loads the content all the same', async (code, key) => {
    addRefusal = code;
    const toasts = record<CustomEvent>(window, 'show-toast');
    const el = await open(fromGrace, [fromGrace]);
    alwaysLoadButton(el)!.click();
    await waitFor(() => images(el.content)[0] === proxied, 'the remote image');
    expect(toasts.map(t => t.detail)).toEqual([{ i18nKey: key, type: 'error' }]);
    expect(trustedSendersStore.has('grace@example.com')).toBe(false);
  });

  it('shows no toast when the sender is listed already', async () => {
    addRefusal = 'trusted_sender_exists';
    const toasts = record<CustomEvent>(window, 'show-toast');
    const el = await open(fromGrace, [fromGrace]);
    alwaysLoadButton(el)!.click();
    await waitFor(() => images(el.content)[0] === proxied, 'the remote image');
    expect(toasts).toEqual([]);
  });

  it('loads a listed sender\'s content once the list arrives after the body', async () => {
    window.dispatchEvent(new CustomEvent('session-cleared'));
    adasConversation = [fromAda];
    const el = await open(fromAda, [fromAda]);
    expect(images(el.content)[0]).toMatch(/^data:image\/gif/);
    await trustedSendersStore.load();
    await waitFor(() => images(el.content)[0] === proxied, 'the remote image');
    await el.updateComplete;
    expect(privacyBanner(el)).toBeNull();
  });

  it('Always load from on one card loads every card from that sender', async () => {
    gracesConversation = [fromGrace, fromGraceAgain];
    const el = await open(fromGrace, [fromGrace]);
    await waitFor(() => shadowAll(el, 'alps-thread-card').length === 2, 'the conversation');
    const cards = () => shadowAll<El>(el, 'alps-thread-card');
    const other = () => cards().find(card => card.item.message.UID === '3')!;
    if (!other().item.content) el.toggleItemExpansion(other().item);
    await waitFor(() => !!other().item.content && !other().item.loading, 'the other body');
    expect(images(other().item.content)[0]).toMatch(/^data:image\/gif/);

    const opened = shadowAll<El>(el, 'alps-thread-card').find(card => card.item.message.UID === '2')!;
    await opened.updateComplete;
    alwaysLoadButton(opened)!.click();
    await waitFor(() => images(el.content)[0] === proxied, 'the open message\'s image');
    await waitFor(() => images(other().item.content)[0] === proxied, 'the other card\'s image');
  });

  it('keeps a message whose verdict failed blocked when its sender is added', async () => {
    failed.add('3');
    gracesConversation = [fromGrace, fromGraceAgain];
    const el = await open(fromGrace, [fromGrace]);
    await waitFor(() => shadowAll(el, 'alps-thread-card').length === 2, 'the conversation');
    const other = () => shadowAll<El>(el, 'alps-thread-card').find(card => card.item.message.UID === '3')!;
    if (!other().item.content) el.toggleItemExpansion(other().item);
    await waitFor(() => !!other().item.content && !other().item.loading, 'the other body');

    const opened = shadowAll<El>(el, 'alps-thread-card').find(card => card.item.message.UID === '2')!;
    await opened.updateComplete;
    alwaysLoadButton(opened)!.click();
    await waitFor(() => images(el.content)[0] === proxied, 'the open message\'s image');
    expect(other().item.allowRemoteResources).toBe(false);
    expect(images(other().item.content)[0]).toMatch(/^data:image\/gif/);
  });

  it('writes Always load from as one sentence, its space kept', async () => {
    const el = await open(fromAda, [fromAda]);
    await waitFor(() => shadowAll(el, 'alps-thread-card').length === 2, 'the conversation');
    // In the reader's own banner.
    const reader = await open(fromGrace, [fromGrace]);
    expect(alwaysLoadButton(reader)!.querySelector(':scope > span')!.textContent).toBe('messageReader.alwaysLoadFrom grace@example.com');
    // And on a card.
    const cards = () => shadowAll<El>(el, 'alps-thread-card');
    el.toggleItemExpansion(cards()[1].item);
    await waitFor(() => !!cards()[1].item.content && !cards()[1].item.loading, 'the second body');
    // A card takes its i18n store from context, which this test does not provide.
    cards()[1].i18nStore = i18nStore;
    cards()[1].requestUpdate();
    await cards()[1].updateComplete;
    expect(alwaysLoadButton(cards()[1])!.querySelector(':scope > span')!.textContent).toBe('messageReader.alwaysLoadFrom grace@example.com');
  });

  it('loads nothing when the list changes under Always ask', async () => {
    adasConversation = [fromAda];
    const el = await open(fromAda, [fromAda], 'ask');
    expect(images(el.content)[0]).toMatch(/^data:image\/gif/);
    await trustedSendersStore.load();
    await el.updateComplete;
    expect(el.allowRemoteResources).toBe(false);
    expect(images(el.content)[0]).toMatch(/^data:image\/gif/);
  });

  it('loads a listed sender\'s content when the list arrives while the body is still being prepared', async () => {
    window.dispatchEvent(new CustomEvent('session-cleared'));
    adasConversation = [fromAda];
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    let reached = false;
    const hook = async () => { reached = true; await held; };
    registry.registerHook('reader:content', hook);
    try {
      const settings = { enableThreading: true, preferredView: 'html', showRemoteContent: 'trusted', showSenderAvatars: true };
      const el = await mount<El>('alps-message-reader', {
        settingsStore: Object.assign(new EventTarget(), { getState: () => settings }), i18nStore, composeStore: new EventTarget(),
        mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }], messages: [fromAda], message: fromAda,
      });
      await waitFor(() => reached, 'the hook');
      await trustedSendersStore.load();
      release();
      await waitFor(() => !!el.content && !el.loading, 'the body');
      await waitFor(() => images(el.content)[0] === proxied, 'the remote image');
    } finally {
      const handlers = registry.hooks.get('reader:content') ?? [];
      registry.hooks.set('reader:content', handlers.filter(entry => entry.handler !== hook));
    }
  });
});

