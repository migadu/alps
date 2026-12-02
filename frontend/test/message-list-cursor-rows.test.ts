/**
 * The keyboard cursor across a new listing.
 *
 * It was an index into the rows, and stayed put while its row moved: new mail
 * arriving above it, or a row filed away above it, left it on another message,
 * and the next arrow key or Enter started from there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, mount, shadowAll, update } from './helpers/dom';
import '../src/components/message-list';

type El = HTMLElement & Record<string, any>;

const row = (uid: number) => ({
  UID: String(uid),
  Flags: ['\\Seen'],
  Envelope: { From: [{ Name: 'Ana', Mailbox: 'ana', Host: 'example.test' }], To: [], Cc: [], Subject: `message ${uid}`, Date: '2026-09-01T10:00:00Z' },
});
const rows = (...uids: number[]) => uids.map(uid => row(uid));
const focused = (el: El) => shadowAll(el, '.message-item.focused').map(r => r.querySelector('.message-subject')?.textContent?.trim());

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

describe('the keyboard cursor across a new listing', () => {
  it('stays on its row when mail arrives above it', async () => {
    const messages = rows(9, 8, 7);
    const el = await list(messages, messages[1]);
    expect(focused(el)).toEqual(['message 8']);

    await update(el, { messages: [row(10), ...rows(9, 8, 7)] });
    expect(focused(el)).toEqual(['message 8']);
  });

  it('stays on the message opened after the row above it was filed away', async () => {
    const messages = rows(9, 8, 7, 6);
    const el = await list(messages, messages[1]);
    // The reader goes on to 7 before the listing without 8 is read.
    await update(el, { selectedMessage: messages[2] });
    expect(focused(el)).toEqual(['message 7']);

    await update(el, { messages: rows(9, 7, 6) });
    expect(focused(el)).toEqual(['message 7']);
  });

  it.fails('stays on its row when a new reply expands the open conversation above it', async () => {
    const messages = rows(9, 8, 7);
    const el = await list(messages, messages[0]);
    el.step(1);
    await el.updateComplete;
    expect(focused(el)).toEqual(['message 8']);

    await update(el, { messages: [{ ...row(10), SubMessages: [row(9)] }, ...rows(8, 7)] });
    expect(shadowAll(el, '.sub-message-item')).toHaveLength(1);
    expect(focused(el)).toEqual(['message 8']);
  });

  it('is on the row that takes the place of its own when that one leaves', async () => {
    const messages = rows(9, 8, 7);
    const el = await list(messages, messages[1]);
    await update(el, { messages: rows(9, 7) });
    expect(focused(el)).toEqual(['message 7']);
  });
});
