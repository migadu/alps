/**
 * The list's part in the reader going on after a Delete: which row is next to
 * the open message once it leaves.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, click, mount, shadow, shadowAll } from './helpers/dom';
import { messageKey } from '../src/utils/message-key';
import '../src/components/message-list';

type El = HTMLElement & Record<string, any>;

const row = (uid: number, extra: Record<string, unknown> = {}) => ({
  UID: String(uid),
  Flags: ['\\Seen'],
  Envelope: { From: [{ Name: 'Ana', Mailbox: 'ana', Host: 'example.test' }], To: [], Cc: [], Subject: `message ${uid}`, Date: '2026-09-01T10:00:00Z' },
  ...extra,
});
const rows = (...uids: number[]) => uids.map(uid => row(uid));
const key = (uid: number) => messageKey('INBOX', String(uid));

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ Verdicts: {}, Scope: '1' }), { status: 200 })));
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cleanup();
});

async function list(messages: any[], open: any): Promise<El> {
  return mount<El>('alps-message-list', { messages, currentMailbox: 'INBOX', selectedMessage: open });
}

describe('the row after the open message leaves', () => {
  it('is the row below, or above when asked', async () => {
    const messages = rows(9, 8, 7);
    const el = await list(messages, messages[1]);
    expect(el.rowAfterRemoving([key(8)], 1)).toBe(key(7));
    expect(el.rowAfterRemoving([key(8)], -1)).toBe(key(9));
  });

  it('is on the other side when there is none on the side asked', async () => {
    const messages = rows(9, 8, 7);
    expect((await list(messages, messages[2])).rowAfterRemoving([key(7)], 1)).toBe(key(8));
    cleanup();
    expect((await list(messages, messages[0])).rowAfterRemoving([key(9)], -1)).toBe(key(8));
  });

  it('is none of the rows leaving with it', async () => {
    const messages = rows(9, 8, 7, 6);
    const el = await list(messages, messages[1]);
    expect(el.rowAfterRemoving([key(8), key(7)], 1)).toBe(key(6));
    expect(el.rowAfterRemoving([key(8), key(7), key(6)], 1)).toBe(key(9));
  });

  it('passes over the messages of an open conversation shown under its row', async () => {
    const sub = row(4);
    const messages = [row(9, { SubMessages: [sub] }), row(8)];
    const el = await list(messages, sub);
    expect(el.rowAfterRemoving([key(9), key(4)], 1)).toBe(key(8));
  });

  it.fails('advances from a collapsed conversation that contains the open message', async () => {
    const sub = row(4);
    const messages = [row(10), row(9, { SubMessages: [sub] }), row(8)];
    const el = await list(messages, sub);
    await click(shadow(el, '.caret-col'));
    expect(shadowAll(el, '.sub-message-item')).toHaveLength(0);

    expect(el.rowAfterRemoving([key(9), key(4)], 1)).toBe(key(8));
    expect(el.rowAfterRemoving([key(9), key(4)], -1)).toBe(key(10));
  });

  it('is none when nothing stays, or the open message is not on this page', async () => {
    const messages = rows(9);
    expect((await list(messages, messages[0])).rowAfterRemoving([key(9)], 1)).toBeNull();
    cleanup();
    expect((await list(rows(9, 8), row(3))).rowAfterRemoving([key(3)], 1)).toBeNull();
  });
});
