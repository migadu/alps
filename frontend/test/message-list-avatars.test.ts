/**
 * Sender avatars are a preference. Off, the list draws none and asks the mail
 * server for no verdicts, since a verdict only picks the logo an avatar shows.
 * The ultra-compact list draws no avatars either, so it asks for none.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, flush, mount, shadowAll, text, update, waitFor } from './helpers/dom';
import '../src/components/message-list';

const TAG = 'alps-message-list';

const row = (uid: number) => ({
  UID: String(uid),
  Flags: ['\\Seen'],
  Envelope: { From: [{ Name: 'Brand', Mailbox: 'news', Host: 'brand.test' }], To: [], Cc: [], Subject: `message ${uid}`, Date: '2026-09-01T10:00:00Z' },
});
const list = { messages: [row(1), row(2)], currentMailbox: 'INBOX', totalMessages: 2 };

/** Answers every verdict request with a pass, and records the UIDs asked about. */
function verdictServer() {
  const asked: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = new URL(String(url), 'http://alps.test');
    if (!u.pathname.endsWith('/verdicts')) return new Response('{}', { status: 200 });
    const uids = u.searchParams.get('uids')!.split(',');
    asked.push(...uids);
    const Verdicts = Object.fromEntries(uids.map((uid) => [uid, { HasBimiPotential: true, HasBimiFailed: false }]));
    return new Response(JSON.stringify({ Verdicts, Scope: '1' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
  return asked;
}

async function settle() {
  for (let i = 0; i < 10; i++) await flush();
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cleanup();
});

describe('sender avatars in the list', () => {
  it('draws none and asks for no verdicts when turned off', async () => {
    const asked = verdictServer();
    const el = await mount(TAG, { ...list, showSenderAvatars: false });
    await settle();
    expect(shadowAll(el, '.avatar-stack')).toHaveLength(0);
    expect(shadowAll(el, 'alps-avatar')).toHaveLength(0);
    expect(asked).toEqual([]);
  });

  it('draws them, and asks for their verdicts, once turned back on', async () => {
    const asked = verdictServer();
    const el = await mount(TAG, { ...list, showSenderAvatars: false });
    await settle();
    await update(el, { showSenderAvatars: true });
    await waitFor(() => asked.length === 2 && shadowAll(el, 'alps-avatar').length === 2, 'avatars and their verdicts');
  });

  it('asks for no verdicts in the ultra-compact list, and does once the list has avatars again', async () => {
    const asked = verdictServer();
    const el = await mount(TAG, { ...list, densityMode: 'ultra-compact' });
    await settle();
    expect(asked).toEqual([]);
    await update(el, { densityMode: 'compact' });
    await waitFor(() => asked.length === 2, 'verdicts for the compact list');
  });
});

describe('own addresses in a message row', () => {
  const me = { Name: 'Me', Mailbox: 'me', Host: 'example.test' };
  const alias = { Name: 'Work', Mailbox: 'Work', Host: 'bücher.test' };
  const ada = { Name: 'Ada', Mailbox: 'ada', Host: 'remote.test' };
  const settingsStore = Object.assign(new EventTarget(), {
    getState: () => ({
      loginAddress: 'me@example.test',
      identities: [{ name: 'Work', address: 'work@xn--bcher-kva.test' }],
    }),
  });

  async function participants(from: typeof me, to: typeof me[], cc: typeof me[] = []) {
    verdictServer();
    const message = row(1);
    const Envelope = { ...message.Envelope, From: [from], To: to, Cc: cc };
    const el = await mount(TAG, { settingsStore, currentMailbox: 'INBOX', messages: [{ ...message, Envelope }] });
    return {
      avatars: shadowAll<HTMLElement & { email: string }>(el, 'alps-avatar').map(a => a.email),
      caption: text(el, '.message-sender'),
    };
  }

  it('leaves the other participants when the account and an alias are copied', async () => {
    const bob = { Name: 'Bob', Mailbox: 'bob', Host: 'remote.test' };
    expect(await participants(ada, [me], [alias, bob])).toEqual({
      avatars: ['ada@remote.test', 'bob@remote.test'], caption: 'Ada, Bob',
    });
  });

  it('shows the recipient of a message sent from an alias', async () => {
    expect(await participants(alias, [ada])).toEqual({ avatars: ['ada@remote.test'], caption: 'Ada' });
  });

  it('keeps one participant for mail between the account and its alias', async () => {
    expect(await participants(me, [alias])).toEqual({ avatars: ['me@example.test'], caption: 'Me' });
  });

  it('deduplicates an external participant written in both Unicode and A-label form', async () => {
    const unicode = { Name: 'Bob', Mailbox: 'bob', Host: 'bücher.test' };
    const punycode = { Name: 'Bob', Mailbox: 'Bob', Host: 'xn--bcher-kva.test' };
    expect(await participants(unicode, [me], [punycode])).toEqual({
      avatars: ['bob@bücher.test'], caption: 'Bob',
    });
  });

  it('subscribes to a late settingsStore and updates rows when an alias is added', async () => {
    verdictServer();
    let identities: { name: string; address: string }[] = [];
    const lateStore = Object.assign(new EventTarget(), {
      getState: () => ({ loginAddress: 'me@example.test', identities }),
    });
    const message = row(1);
    const Envelope = { ...message.Envelope, From: [ada], To: [alias] };
    const el = await mount(TAG, { currentMailbox: 'INBOX', messages: [{ ...message, Envelope }] });
    expect(shadowAll(el, 'alps-avatar')).toHaveLength(2);

    await update(el, { settingsStore: lateStore });
    expect(shadowAll(el, 'alps-avatar')).toHaveLength(2);

    identities = [{ name: 'Work', address: 'work@xn--bcher-kva.test' }];
    lateStore.dispatchEvent(new Event('change'));
    await waitFor(() => shadowAll(el, 'alps-avatar').length === 1, 'alias avatar removed');
    expect(text(el, '.message-sender')).toBe('Ada');
  });

  it('hides an own alias in Cc on a sent message', async () => {
    verdictServer();
    const message = row(1);
    const Envelope = { ...message.Envelope, From: [me], To: [ada], Cc: [alias] };
    const el = await mount(TAG, { settingsStore, currentMailbox: 'Sent', currentMailboxRole: 'sent', messages: [{ ...message, Envelope }] });
    expect(shadowAll<HTMLElement & { email: string }>(el, 'alps-avatar').map(a => a.email)).toEqual(['ada@remote.test']);
    expect(text(el, '.message-sender')).toBe('Ada');
  });
});
