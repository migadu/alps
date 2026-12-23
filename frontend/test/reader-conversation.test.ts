/**
 * The conversation a message opens into.
 *
 * The list threads one folder, and the replies the user sent are filed in Sent,
 * so the reader asks the server for the whole conversation and adds what the
 * list lacks. A UID is unique only within its folder: a reply in Sent can have
 * the UID of the message it answers, and must stay a separate card, never
 * mistaken for the open message or for a row of the list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/components/message-reader';
import {
  cleanup, flush, installMatchMedia, installResizeObserver, installScrollIntoView, mount, shadowAll, update, waitFor,
} from './helpers/dom';
import { MessageCache } from '../src/utils/message-cache';
import { messageKey } from '../src/utils/message-key';

type El = HTMLElement & Record<string, any>;

const envelope = (subject: string, date: string, from: string) => ({
  Subject: subject,
  Date: date,
  From: [{ Name: '', Mailbox: from, Host: 'example.com' }],
  To: [],
  Cc: [],
});

const inboxMessage = {
  UID: '7',
  Mailbox: 'INBOX',
  Flags: ['\\Seen'],
  Envelope: { ...envelope('Engines', '2026-09-01T10:00:00Z', 'charles'), MessageID: 'engines@example.com' },
};

// The reply, in Sent, under the same UID as the message it answers.
const sentReply = {
  UID: '7',
  Mailbox: 'Sent',
  Flags: ['\\Seen'],
  Envelope: { ...envelope('Re: Engines', '2026-09-02T10:00:00Z', 'ada'), MessageID: 'reply@example.com', InReplyTo: 'engines@example.com' },
};

function settingsStore() {
  const state = { enableThreading: true, preferredView: 'text', showRemoteContent: 'never', showSenderAvatars: true };
  return Object.assign(new EventTarget(), { getState: () => state });
}

const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });

let requests: { url: string; method: string; body?: string }[] = [];

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  requests = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = String(url);
    requests.push({ url: u, method: init.method || 'GET', body: init.body as string | undefined });
    if (u.startsWith('/mailboxes/INBOX/messages/7/thread')) return json({ Messages: [inboxMessage, sentReply] });
    if (u.startsWith('/mailboxes/INBOX/messages/7/raw')) return new Response('the body', { status: 200 });
    if (u.startsWith('/mailboxes/INBOX/messages/7?')) {
      return json({ Message: inboxMessage, Part: { Path: [1], MIMEType: 'text/plain' }, HasText: true, Attachments: [] });
    }
    if (u.startsWith('/mailboxes/Sent/messages/7/raw')) return new Response('the reply', { status: 200 });
    if (u.startsWith('/mailboxes/Sent/messages/7?')) {
      return json({ Message: sentReply, Part: { Path: [1], MIMEType: 'text/plain' }, HasText: true, Attachments: [] });
    }
    if (u.endsWith('/messages/flag')) return json({ ok: true });
    return new Response('{}', { status: 404 });
  }));
});

afterEach(() => {
  cleanup();
  MessageCache.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openInbox(cardCount = 2): Promise<El> {
  const el = await mount<El>('alps-message-reader', {
    settingsStore: settingsStore(),
    i18nStore,
    composeStore: new EventTarget(),
    mailbox: 'INBOX',
    mailboxes: [{ Name: 'INBOX', Attrs: [] }, { Name: 'Sent', Attrs: ['\\Sent'] }],
    messages: [inboxMessage],
    message: inboxMessage,
  });
  await waitFor(() => shadowAll(el, 'alps-thread-card').length === cardCount, 'the conversation cards');
  return el;
}

const cards = (el: El) => shadowAll<El>(el, 'alps-thread-card');

describe('the conversation of an opened message', () => {
  it('shows the reply from Sent after the message it answers', async () => {
    const el = await openInbox();
    expect(requests.some(r => r.url === '/mailboxes/INBOX/messages/7/thread')).toBe(true);
    const [first, second] = cards(el).map(c => c.item);
    expect(first.mailbox).toBe('INBOX');
    expect(first.expanded).toBe(true);
    expect(second.mailbox).toBe('Sent');
    expect(second.isSent).toBe(true);
    expect(second.expanded).toBe(false);
    expect(second.message.Envelope.Subject).toBe('Re: Engines');
    expect(new Set(cards(el).map(c => c.id)).size).toBe(2);
  });

  it('keeps the reply when the list is refreshed', async () => {
    const el = await openInbox();
    await update(el, { messages: [{ ...inboxMessage }] });
    await flush();
    expect(cards(el).map(c => c.item.mailbox)).toEqual(['INBOX', 'Sent']);
  });

  it('stars the reply in Sent, and does not tell the list, whose row has the same UID', async () => {
    const el = await openInbox();
    const changes: CustomEvent[] = [];
    el.addEventListener('message-flags-changed', e => changes.push(e as CustomEvent));

    const reply = cards(el)[1];
    reply.dispatchEvent(new CustomEvent('toggle-star', { detail: { item: reply.item } }));
    await waitFor(() => requests.some(r => r.method === 'PUT'), 'the flag request');

    const put = requests.find(r => r.method === 'PUT')!;
    expect(put.url).toBe('/mailboxes/Sent/messages/flag');
    expect(JSON.parse(put.body!).uids).toEqual(['7']);
    await flush();
    expect(changes).toHaveLength(0);
    expect(el.message.Flags).not.toContain('\\Flagged');
    expect(cards(el)[0].item.message.Flags).not.toContain('\\Flagged');
    expect(cards(el)[1].item.message.Flags).toContain('\\Flagged');
  });

  it('applies a flag change from the list to the message it names, not the reply with the same UID', async () => {
    const el = await openInbox();
    // As the page does it: its own rows first, then the event for the reader.
    const starred = { ...inboxMessage, Flags: [...inboxMessage.Flags, '\\Flagged'] };
    await update(el, { messages: [starred], message: starred });
    window.dispatchEvent(new CustomEvent('external-message-flags-changed', {
      detail: { keys: [messageKey('INBOX', '7')], flag: '\\Flagged', action: 'add' },
    }));
    await flush();
    expect(cards(el)[0].item.message.Flags).toContain('\\Flagged');
    expect(cards(el)[1].item.message.Flags).not.toContain('\\Flagged');
  });
});

describe('the button that opens every message of a conversation', () => {
  const button = (el: El) => shadowAll<El>(el, '.thread-header-grouped alps-icon-btn.expand-all')[0];

  it('expands the cards that were collapsed and reads their bodies', async () => {
    const el = await openInbox();
    expect(cards(el).map(c => c.item.expanded)).toEqual([true, false]);
    expect(button(el).title).toBe('messageReader.expandAll');

    button(el).click();
    await waitFor(() => !!cards(el)[1].item.content, 'the body of the reply');

    expect(cards(el).map(c => c.item.expanded)).toEqual([true, true]);
    expect(cards(el)[1].item.loading).toBe(false);
    expect(requests.some(r => r.url.startsWith('/mailboxes/Sent/messages/7?'))).toBe(true);
    expect(button(el).title).toBe('messageReader.collapseAll');
  });

  it('collapses every card once all are open, and opens them again without another read', async () => {
    const el = await openInbox();
    button(el).click();
    await waitFor(() => !!cards(el)[1].item.content, 'the body of the reply');

    button(el).click();
    await flush();
    expect(cards(el).map(c => c.item.expanded)).toEqual([false, false]);
    expect(button(el).title).toBe('messageReader.expandAll');

    const reads = requests.length;
    button(el).click();
    await flush();
    expect(cards(el).map(c => c.item.expanded)).toEqual([true, true]);
    expect(requests).toHaveLength(reads);
  });

  it('offers to expand again when one card is closed by hand', async () => {
    const el = await openInbox();
    button(el).click();
    await waitFor(() => !!cards(el)[1].item.content, 'the body of the reply');

    const first = cards(el)[0];
    first.dispatchEvent(new CustomEvent('toggle-expansion', { detail: { item: first.item } }));
    await flush();
    expect(button(el).title).toBe('messageReader.expandAll');
  });

  it('keeps every card collapsed when an in-flight body lands after collapsing all', async () => {
    let answerSent!: () => void;
    const sentGate = new Promise<void>(resolve => { answerSent = resolve; });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      if (String(url).startsWith('/mailboxes/Sent/messages/7?')) await sentGate;
      return baseFetch(url, init);
    }));

    const el = await openInbox();
    button(el).click();
    await waitFor(() => requests.some(r => r.url.startsWith('/mailboxes/Sent/messages/7?')) || !!cards(el)[1].item.loading, 'the reply read to start');
    await flush();
    expect(button(el).title).toBe('messageReader.collapseAll');

    button(el).click();
    await flush();
    expect(cards(el).map(c => c.item.expanded)).toEqual([false, false]);

    answerSent();
    await waitFor(() => !!cards(el)[1].item.content, 'the body of the reply');
    expect(cards(el).map(c => c.item.expanded)).toEqual([false, false]);
    expect(cards(el)[1].item.loading).toBe(false);
    expect(button(el).title).toBe('messageReader.expandAll');

    const reads = requests.length;
    button(el).click();
    await flush();
    expect(cards(el).map(c => c.item.expanded)).toEqual([true, true]);
    expect(cards(el)[1].item.content).toBe('the reply');
    expect(requests).toHaveLength(reads);
  });

  it('drops queued prefetch reads when collapsing all and clears their loading state', async () => {
    const secondReply = {
      UID: '8',
      Mailbox: 'Sent',
      Flags: ['\\Seen'],
      Envelope: { ...envelope('Re: Engines', '2026-09-03T10:00:00Z', 'ada'), MessageID: 'reply2@example.com', InReplyTo: 'reply@example.com' },
    };
    let answerFirst!: () => void;
    const firstGate = new Promise<void>(resolve => { answerFirst = resolve; });
    const baseFetch = globalThis.fetch;
    let secondReads = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const u = String(url);
      if (u.startsWith('/mailboxes/INBOX/messages/7/thread')) return json({ Messages: [inboxMessage, sentReply, secondReply] });
      if (u.startsWith('/mailboxes/Sent/messages/7?')) await firstGate;
      if (u.startsWith('/mailboxes/Sent/messages/8/raw')) return new Response('the second reply', { status: 200 });
      if (u.startsWith('/mailboxes/Sent/messages/8?')) {
        secondReads++;
        return json({ Message: secondReply, Part: { Path: [1], MIMEType: 'text/plain' }, HasText: true, Attachments: [] });
      }
      return baseFetch(url, init);
    }));

    const el = await openInbox(3);
    button(el).click();
    await waitFor(() => cards(el)[1].item.loading && cards(el)[2].item.loading, 'queued reads');

    // Collapse before the second reply starts fetching.
    button(el).click();
    await flush();
    expect(cards(el)[2].item.loading).toBe(false);

    answerFirst();
    await waitFor(() => !!cards(el)[1].item.content, 'the first reply');
    await flush();
    expect(secondReads).toBe(0);
    expect(cards(el).map(c => c.item.expanded)).toEqual([false, false, false]);

    // Expanding all again fetches the second reply cleanly.
    button(el).click();
    await waitFor(() => !!cards(el)[2].item.content, 'the second reply');
    expect(secondReads).toBe(1);
    expect(cards(el).map(c => c.item.expanded)).toEqual([true, true, true]);
  });

  it('retries a collapsed card whose earlier load failed when expanding all', async () => {
    const baseFetch = globalThis.fetch;
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      if (String(url).startsWith('/mailboxes/Sent/messages/7?') && fail) {
        return new Response('{}', { status: 500 });
      }
      return baseFetch(url, init);
    }));

    const el = await openInbox();
    button(el).click();
    await waitFor(() => !!cards(el)[1].item.loadFailed, 'the failed reply load');
    expect(cards(el)[1].item.loading).toBe(false);

    button(el).click();
    await flush();
    expect(cards(el).map(c => c.item.expanded)).toEqual([false, false]);

    fail = false;
    button(el).click();
    await waitFor(() => !!cards(el)[1].item.content, 'the retried reply body');
    expect(cards(el)[1].item.loadFailed).toBe(false);
    expect(cards(el)[1].item.loading).toBe(false);
    expect(cards(el).map(c => c.item.expanded)).toEqual([true, true]);
  });
});

describe('the cards already drawn when the conversation answers', () => {
  // The list's thread: two Inbox messages, the later one opened.
  const first = { UID: '8', Mailbox: 'INBOX', Flags: ['\\Seen'], Envelope: { ...envelope('Engines', '2026-09-01T10:00:00Z', 'charles'), MessageID: 'a@example.com' } };
  const opened = { UID: '9', Mailbox: 'INBOX', Flags: ['\\Seen'], Envelope: { ...envelope('Re: Engines', '2026-09-03T10:00:00Z', 'charles'), MessageID: 'c@example.com' } };
  // The user's reply between them, in Sent: the list cannot know of it.
  const between = { UID: '3', Mailbox: 'Sent', Flags: ['\\Seen'], Envelope: { ...envelope('Re: Engines', '2026-09-02T10:00:00Z', 'ada'), MessageID: 'b@example.com' } };

  it('keep their elements, the opened card included, when a reply lands between them', async () => {
    let answer!: () => void;
    const held = new Promise<void>(resolve => { answer = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = String(url);
      if (u.startsWith('/mailboxes/INBOX/messages/9/thread')) {
        await held;
        return json({ Messages: [first, between, opened] });
      }
      if (u.includes('/raw')) return new Response('the body', { status: 200 });
      const uid = u.match(/\/messages\/(\d+)\?/)?.[1];
      const msg = [first, opened].find(m => m.UID === uid);
      if (msg) return json({ Message: msg, Part: { Path: [1], MIMEType: 'text/plain' }, HasText: true, Attachments: [] });
      return new Response('{}', { status: 404 });
    }));
    const el = await mount<El>('alps-message-reader', {
      settingsStore: settingsStore(),
      i18nStore,
      composeStore: new EventTarget(),
      mailbox: 'INBOX',
      mailboxes: [{ Name: 'INBOX', Attrs: [] }, { Name: 'Sent', Attrs: ['\\Sent'] }],
      messages: [{ ...opened, SubMessages: [first] }],
      message: opened,
    });
    await waitFor(() => cards(el).length === 2, 'the cards the list gave');
    const openCard = cards(el).find(c => c.item.message.UID === '9')!;
    const firstCard = cards(el).find(c => c.item.message.UID === '8')!;

    answer();
    await waitFor(() => cards(el).length === 3, 'the reply from Sent');

    expect(cards(el).map(c => `${c.item.mailbox}/${c.item.message.UID}`)).toEqual(['INBOX/8', 'Sent/3', 'INBOX/9']);
    // The same elements: the open card's body is not rebuilt in another one.
    expect(cards(el)[2]).toBe(openCard);
    expect(cards(el)[0]).toBe(firstCard);
  });
});

