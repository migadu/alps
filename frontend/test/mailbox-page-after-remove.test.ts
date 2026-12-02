/**
 * Where the reader goes once the message it shows is deleted or moved away.
 *
 * It used to close, which left an empty pane beside the list and a click on
 * the next row to make. The After Deleting or Moving setting now chooses: the
 * row below the one that left (the default), the row above it, or the list.
 * Only the open message leaving moves the reader on: checked rows filed away
 * close it as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/pages/mailbox-page';
import { messageSync } from '../src/services/message-sync';
import { messageOperations } from '../src/services/message-operations';
import { cleanup, flush, mount, waitFor } from './helpers/dom';
import { messageKey } from '../src/utils/message-key';

type El = HTMLElement & Record<string, any>;

const SEEN = '\\Seen';

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string) => key,
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
});

function settingsStore(afterRemove?: string) {
  const state: Record<string, unknown> = {
    layoutMode: 'vertical',
    densityMode: 'compact',
    sortOrder: 'desc',
    messagesPerPage: 50,
    checkMailInterval: 0,
    loginUsername: 'ada@example.com',
    enableThreading: true,
    markReadTimeout: -1,
    afterRemove,
  };
  return Object.assign(new EventTarget(), {
    getState: () => state,
    updateSettings: async (updates: Record<string, unknown>) => { Object.assign(state, updates); },
  });
}

const MAILBOXES = [
  { Name: 'INBOX', Attrs: [] },
  { Name: 'Archive', Attrs: ['\\Archive'] },
  { Name: 'Trash', Attrs: ['\\Trash'] },
];

const row = (uid: number, mailbox = 'INBOX') => ({ UID: uid, Mailbox: mailbox, Flags: [SEEN], Envelope: { Subject: `message ${uid}` } });

type Request = { url: string; method: string; body: any };
let requests: Request[] = [];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // Every write ends in a re-read of the list, which is not what these tests
  // are about.
  vi.spyOn(messageSync, 'sync').mockImplementation(() => {});
  requests = [];
  history.replaceState(null, '', '/#/mailbox/INBOX');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    requests.push({ url: u, method, body });
    if (u.endsWith('/messages/move')) {
      return json({ uidMapping: Object.fromEntries(body.uids.map((uid: string) => [uid, String(Number(uid) + 100)])) });
    }
    if (method === 'DELETE') return json({ ok: true });
    return new Response('{}', { status: 404 });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A folder listing 9, 8 and 7, newest first, with `open` open. */
async function page(open: number, { afterRemove, mailbox = 'INBOX' }: { afterRemove?: string; mailbox?: string } = {}): Promise<El> {
  const el = await mount<El>('mailbox-page', { i18nStore, settingsStore: settingsStore(afterRemove), composeStore: new EventTarget() });
  await waitFor(() => !!el.shadowRoot?.querySelector('alps-message-list'), 'the list');
  const messages = [row(9, mailbox), row(8, mailbox), row(7, mailbox)];
  Object.assign(el, {
    currentMailbox: mailbox,
    mailboxes: MAILBOXES,
    messages,
    totalMessages: messages.length,
    selectedMessage: messages.find(m => m.UID === open),
    selectedKeys: new Set(),
  });
  await el.updateComplete;
  requests = [];
  return el;
}

async function act(el: El, detail: Record<string, unknown>) {
  await el._handleReaderAction(new CustomEvent('action', { detail }));
  await flush();
}

/** Where the page navigates, by UID; null closes the reader. Recorded rather
 * than followed: the stub cannot serve the message a navigation opens. */
function navigations(el: El): (string | null)[] {
  const seen: (string | null)[] = [];
  vi.spyOn(el, 'updateUrl').mockImplementation((...args: unknown[]) => { seen.push(args[2] as string | null); });
  return seen;
}

describe('the open message deleted or moved away', () => {
  it('opens the row below it by default', async () => {
    const el = await page(8);
    const went = navigations(el);

    await act(el, { action: 'delete' });

    expect(requests.find(r => r.method === 'PUT')?.body).toEqual({ uids: ['8'], to: 'Trash' });
    expect(went).toEqual(['7']);
  });

  it('opens the row above it when the setting says so', async () => {
    const el = await page(8, { afterRemove: 'previous' });
    const went = navigations(el);

    await act(el, { action: 'archive' });

    expect(went).toEqual(['9']);
  });

  it('goes back to the list when the setting says so', async () => {
    const el = await page(8, { afterRemove: 'list' });
    const went = navigations(el);

    await act(el, { action: 'moveTo', folder: 'Archive' });

    expect(went).toEqual([null]);
    expect(el.selectedMessage).toBeNull();
  });

  it('opens the row above when the last row leaves', async () => {
    const el = await page(7);
    const went = navigations(el);

    await act(el, { action: 'delete' });

    expect(went).toEqual(['8']);
  });

  it('passes over the rest of the conversation leaving with it', async () => {
    const el = await page(8);
    const went = navigations(el);

    await act(el, { action: 'archive', uids: ['8', '7'] });

    expect(went).toEqual(['9']);
  });

  it('goes on in the same way after a Delete that is for good', async () => {
    const el = await page(8, { mailbox: 'Trash' });
    const went = navigations(el);

    await act(el, { action: 'delete' });
    expect(el.showDeleteConfirm).toBe(true);
    await el._confirmDelete();
    await flush();

    expect(requests.some(r => r.method === 'DELETE' || r.url.includes('/delete'))).toBe(true);
    expect(went).toEqual(['7']);
  });

  it('closes the reader when checked rows are filed away', async () => {
    const el = await page(8);
    el.selectedKeys = new Set([messageKey('INBOX', 9), messageKey('INBOX', 8)]);
    await el.updateComplete;
    const went = navigations(el);

    await act(el, { action: 'archive' });

    expect(went).toEqual([null]);
  });

  it('leaves alone a message opened while the write ran', async () => {
    const el = await page(8);
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'moveMessages').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const went = navigations(el);

    const done = act(el, { action: 'archive' });
    await waitFor(() => !!answer, 'the move');
    el.selectedMessage = el.messages[0];
    answer({ success: true, uidMapping: { '8': '108' } });
    await done;

    expect(went).toEqual([]);
    expect(el.selectedMessage.UID).toBe(9);
  });
});
