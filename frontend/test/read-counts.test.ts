/**
 * The sidebar's unread count after a message is read or marked unread.
 *
 * The write changes how many of the folder's messages are unread, and the
 * count beside the folder's name follows it then, not at the next poll: the
 * folder's counts are asked for once the write is made, and given to the page
 * as pushed news of the folder is (`inbox-counts`, `folder-counts`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageOperations } from '../src/services/message-operations';
import { messageSync } from '../src/services/message-sync';
import { foregroundSettled } from '../src/utils/fetch-utils';

const SEEN = '\\Seen';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let fetchMock: ReturnType<typeof vi.fn>;
/** What the server answers a flag write with. */
let write: () => Response | Promise<Response>;
/** The counts the server answers a status check with, by folder. */
let counts: Record<string, { total: number; unseen: number }>;
/** Holds the next status check back until it is called. */
let heldCheck: Promise<void> | null;
let told: any[];
const onCounts = (e: Event) => told.push({ type: e.type, ...(e as CustomEvent).detail });

const urls = () => fetchMock.mock.calls.map((c) => String(c[0]));
const statusChecks = () => urls().filter((url) => url.includes('/status'));
const settle = () => vi.advanceTimersByTimeAsync(0);

/** The page has a folder's listing on screen, read at the counts held now. */
async function landed(mailbox = 'INBOX') {
  const pending = messageSync.fetch(mailbox, 0, '');
  await vi.advanceTimersByTimeAsync(500);
  await pending;
  fetchMock.mockClear();
}

beforeEach(() => {
  vi.useFakeTimers();
  write = () => json({ ok: 'true', count: 1 });
  counts = { INBOX: { total: 3, unseen: 2 }, Archive: { total: 5, unseen: 4 } };
  told = [];
  heldCheck = null;
  fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith('/messages/flag')) return write();
    const status = /^\/mailboxes\/([^/?]+)\/status/.exec(url);
    if (status) {
      const held = heldCheck;
      heldCheck = null;
      const first = decodeURIComponent(status[1]);
      const answer = counts[first];
      if (!answer) return json({}, 404);
      const withNames = new URL(url, 'http://localhost').searchParams.getAll('with');
      const withMap: Record<string, { total: number; unseen: number }> = {};
      for (const name of withNames) {
        if (counts[name]) withMap[name] = counts[name];
      }
      // Delay delivery after taking the snapshot, so responses can arrive out of order.
      const response = json(withNames.length ? { ...answer, with: withMap } : answer);
      await held;
      return response;
    }
    return json({
      Messages: [], Total: 0,
      Mailboxes: Object.entries(counts).map(([Name, c]) => ({ Name, Total: c.total, Unseen: c.unseen })),
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  messageSync.addEventListener('inbox-counts', onCounts);
  messageSync.addEventListener('folder-counts', onCounts);
});

afterEach(() => {
  messageSync.removeEventListener('inbox-counts', onCounts);
  messageSync.removeEventListener('folder-counts', onCounts);
  messageSync.stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.dispatchEvent(new CustomEvent('user-logged-in'));
});

describe('a message read', () => {
  it('in the Inbox on screen gives the page the Inbox\'s counts as they are now', async () => {
    await landed('INBOX');
    counts.INBOX = { total: 3, unseen: 1 };
    expect(await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add')).toEqual({ ok: true, applied: 1 });
    await settle();
    expect(statusChecks()).toEqual(['/mailboxes/INBOX/status']);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ type: 'inbox-counts', counts: { total: 3, unseen: 1 } });
  });

  it('in another folder gives the page that folder\'s counts', async () => {
    await landed('Archive');
    counts.Archive = { total: 5, unseen: 3 };
    await messageOperations.setFlag('Archive', ['7'], [SEEN], 'add');
    await settle();
    expect(statusChecks()).toEqual(['/mailboxes/Archive/status']);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ type: 'folder-counts', mailbox: 'Archive', counts: { total: 5, unseen: 3 } });
  });

  it('reads the listing on screen no further: the row is already painted', async () => {
    await landed('INBOX');
    counts.INBOX = { total: 3, unseen: 1 };
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
    await settle();
    expect(urls()).toEqual(['/mailboxes/INBOX/messages/flag', '/mailboxes/INBOX/status']);
  });
});

describe('a message marked unread', () => {
  it('gives the page the folder\'s counts too', async () => {
    await landed('INBOX');
    counts.INBOX = { total: 3, unseen: 3 };
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'remove');
    await settle();
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ type: 'inbox-counts', counts: { total: 3, unseen: 3 } });
  });
});

describe('the counts', () => {
  it('are not asked for after a write that leaves what is unread alone', async () => {
    await landed('INBOX');
    await messageOperations.setFlag('INBOX', ['7'], ['\\Flagged'], 'add');
    await settle();
    expect(statusChecks()).toEqual([]);
  });

  it('are not asked for after a write the server refused', async () => {
    await landed('INBOX');
    write = () => json({ error: 'server_error' }, 500);
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
    await settle();
    expect(statusChecks()).toEqual([]);
  });

  it('are asked for once more after writes made while a check was out, not once for each', async () => {
    await landed('INBOX');
    let answer!: () => void;
    heldCheck = new Promise<void>((resolve) => { answer = resolve; });
    counts.INBOX = { total: 3, unseen: 1 };
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
    await messageOperations.setFlag('INBOX', ['8'], [SEEN], 'add');
    await messageOperations.setFlag('INBOX', ['9'], [SEEN], 'add');
    await settle();
    expect(statusChecks()).toHaveLength(1);
    counts.INBOX = { total: 3, unseen: 0 };
    answer();
    await settle();
    expect(statusChecks()).toHaveLength(2);
    expect(told.at(-1)).toMatchObject({ type: 'inbox-counts', counts: { total: 3, unseen: 0 } });
  });

  it('are asked for when a gesture\'s writes are done, once for each folder', async () => {
    await landed('INBOX');
    counts.INBOX = { total: 3, unseen: 0 };
    counts.Archive = { total: 5, unseen: 3 };
    await messageSync.afterWrites(async () => {
      await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
      await messageOperations.setFlag('Archive', ['2'], [SEEN], 'add');
      await messageOperations.setFlag('INBOX', ['8'], [SEEN], 'add');
      await settle();
      expect(statusChecks()).toEqual([]);
    });
    await settle();
    expect(statusChecks()).toEqual(['/mailboxes/INBOX/status?with=Archive']);
    expect(told).toEqual([
      { type: 'inbox-counts', counts: { total: 3, unseen: 0, uidnext: undefined, uidvalidity: undefined, highestmodseq: undefined }, announce: true },
      { type: 'folder-counts', mailbox: 'Archive', counts: { total: 5, unseen: 3, uidnext: undefined, uidvalidity: undefined, highestmodseq: undefined }, announce: true },
    ]);
  });

  it('are asked for with low priority in the background', async () => {
    await landed('INBOX');
    let answer!: () => void;
    heldCheck = new Promise<void>((resolve) => { answer = resolve; });
    counts.INBOX = { total: 3, unseen: 1 };
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
    await settle();
    const statusCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/status'));
    expect(statusCall).toBeDefined();
    expect(statusCall![1]).toMatchObject({ priority: 'low' });
    await expect(foregroundSettled()).resolves.toBeUndefined();
    answer();
    await settle();
    expect(told).toHaveLength(1);
  });

  it('wait until an active gesture ends even when an earlier check finishes mid-gesture', async () => {
    await landed('INBOX');
    let answer!: () => void;
    heldCheck = new Promise<void>((resolve) => { answer = resolve; });
    counts.INBOX = { total: 3, unseen: 1 };
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
    await settle();
    expect(statusChecks()).toHaveLength(1);

    await messageSync.afterWrites(async () => {
      await messageOperations.setFlag('INBOX', ['8'], [SEEN], 'add');
      counts.INBOX = { total: 3, unseen: 0 };
      answer();
      await settle();
      expect(statusChecks()).toHaveLength(1);
    });
    await settle();
    expect(statusChecks()).toHaveLength(2);
    expect(told.at(-1)).toMatchObject({ type: 'inbox-counts', counts: { total: 3, unseen: 0 } });
  });

  it('are discarded after sign-out or account switch while a check is in flight', async () => {
    for (const event of ['session-cleared', 'user-logged-in'] as const) {
      await landed('INBOX');
      let answer!: () => void;
      heldCheck = new Promise<void>((resolve) => { answer = resolve; });
      counts.INBOX = { total: 3, unseen: 1 };
      await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
      await settle();
      expect(statusChecks()).toHaveLength(1);
      window.dispatchEvent(new CustomEvent(event));
      answer();
      await settle();
      expect(told).toEqual([]);
      fetchMock.mockClear();
      counts = { INBOX: { total: 3, unseen: 2 }, Archive: { total: 5, unseen: 4 } };
    }
  });

  it('are asked for when \\Seen is spelled in another case', async () => {
    await landed('INBOX');
    counts.INBOX = { total: 3, unseen: 1 };
    await messageOperations.setFlag('INBOX', ['7'], ['\\seen'], 'add');
    await settle();
    expect(statusChecks()).toEqual(['/mailboxes/INBOX/status']);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ type: 'inbox-counts', counts: { total: 3, unseen: 1 } });
  });
});

describe('the order of sidebar counts', () => {
  it('accepts a post-write count across a folder switch started before the write', async () => {
    await landed();
    const navigation = messageSync.fetch('Archive', 0);
    await settle();
    let release!: () => void;
    heldCheck = new Promise<void>((resolve) => { release = resolve; });
    counts.INBOX = { total: 3, unseen: 1 };
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
    await vi.advanceTimersByTimeAsync(500);
    await navigation;
    release();
    await settle();
    expect(told).toMatchObject([{ type: 'inbox-counts', counts: { unseen: 1 } }]);
  });

  it('keeps a newer count if the earlier listing arrives last', async () => {
    await landed();
    const listing = vi.fn();
    messageSync.addEventListener('sync-success', listing, { once: true });
    const navigation = messageSync.fetch('Archive', 0);
    await settle();
    counts.INBOX = { total: 3, unseen: 1 };
    await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
    await settle();
    expect(told).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(500);
    await navigation;
    const folders = listing.mock.calls[0][0].detail.data.Mailboxes;
    expect(folders).toContainEqual({ Name: 'INBOX', Total: 3, Unseen: 1 });
  });

  it('keeps an arrival that overtook a post-write check, including the other folder in the batch', async () => {
    await landed('Archive');
    let release!: () => void;
    heldCheck = new Promise<void>((resolve) => { release = resolve; });
    counts.INBOX = { total: 3, unseen: 1 };
    counts.Archive = { total: 5, unseen: 3 };
    await messageSync.afterWrites(async () => {
      await messageOperations.setFlag('INBOX', ['7'], [SEEN], 'add');
      await messageOperations.setFlag('Archive', ['2'], [SEEN], 'add');
    });
    counts.INBOX = { total: 4, unseen: 2 };
    messageSync.inboxChanged();
    await settle();
    expect(told).toHaveLength(1);
    release();
    await settle();
    expect(told).toMatchObject([
      { type: 'inbox-counts', counts: { total: 4, unseen: 2 } },
      { type: 'folder-counts', mailbox: 'Archive', counts: { unseen: 3 } },
    ]);
  });

  it('ignores a late push check that predates a write to the same folder', async () => {
    await landed();
    let release!: () => void;
    heldCheck = new Promise<void>((resolve) => { release = resolve; });
    messageSync.folderChanged('Archive');
    await settle();
    counts.Archive = { total: 5, unseen: 3 };
    await messageOperations.setFlag('Archive', ['2'], [SEEN], 'add');
    await settle();
    release();
    await settle();
    expect(told).toMatchObject([{ type: 'folder-counts', mailbox: 'Archive', counts: { unseen: 3 } }]);
  });
});
