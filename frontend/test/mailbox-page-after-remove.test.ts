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
import { cleanup, flush, mount, record, waitFor } from './helpers/dom';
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
    // The reader went on with the gesture, before the answer.
    expect(went).toEqual(['7']);
    el.selectedMessage = el.messages[0];
    answer({ success: true, uidMapping: { '8': '108' } });
    await done;

    expect(went).toEqual(['7']);
    expect(el.selectedMessage.UID).toBe(9);
  });

  it.each([
    { query: 'p=1&uid=8', closeReader: true },
    { query: 'q=is%3Astarred', closeReader: false },
  ])('keeps newer list navigation ($query) when an archive finishes', async ({ query, closeReader }) => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    el.handleHashChange();
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'moveMessages').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const went = navigations(el);

    const done = act(el, { action: 'archive' });
    await waitFor(() => !!answer, 'the move');
    history.replaceState(null, '', `/#/mailbox/INBOX?${query}`);
    el.handleHashChange();
    // The new listing has not arrived, so the reader still shows message 8.
    expect(el.selectedMessage.UID).toBe(8);
    answer({ success: true, uidMapping: { '8': '108' } });
    await done;

    // '7' with the gesture; then only an address naming the removed message
    // is cleared, and newer navigation is kept.
    expect(went).toEqual(closeReader ? ['7', null] : ['7']);
    if (closeReader) {
      expect(el.updateUrl).toHaveBeenCalledWith('INBOX', 1, null, '');
      expect(el.selectedMessage).toBeNull();
    }
  });

  it('keeps the newer folder when deleting an open conversation card finishes', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    el.handleHashChange();
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'moveMessages').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const went = navigations(el);

    const done = act(el, { action: 'delete', uid: '8', mailbox: 'INBOX', nextUid: '7', nextMailbox: 'INBOX' });
    await waitFor(() => !!answer, 'the card delete');
    history.replaceState(null, '', '/#/mailbox/Archive');
    el.handleHashChange();
    expect(el.selectedMessage).toBeNull();
    answer({ success: true, uidMapping: { '8': '108' } });
    await done;

    // The card's next, with the gesture; nothing over the newer folder after.
    expect(went).toEqual(['7']);
  });

  it('keeps a message opened while checked rows are archived', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    el.handleHashChange();
    el.selectedKeys = new Set([messageKey('INBOX', 9)]);
    await el.updateComplete;
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'moveMessages').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const went = navigations(el);

    const done = act(el, { action: 'archive' });
    await waitFor(() => !!answer, 'the checked move');
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=7');
    el.handleHashChange();
    expect(el.selectedMessage.UID).toBe(7);
    answer({ success: true, uidMapping: { '9': '109' } });
    await done;

    expect(went).toEqual([]);
    expect(el.selectedMessage.UID).toBe(7);
  });

  it('keeps the newer folder when a whole-folder move finishes', async () => {
    const el = await page(8);
    el.selectAllMatching = true;
    el.selectedKeys = new Set([messageKey('INBOX', 9), messageKey('INBOX', 8), messageKey('INBOX', 7)]);
    await el.updateComplete;
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    let answer!: (value: unknown) => void;
    const move = vi.spyOn(messageOperations, 'moveMatching').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const went = navigations(el);

    const done = act(el, { action: 'archive' });
    await waitFor(() => !!answer, 'the whole-folder move');
    history.replaceState(null, '', '/#/mailbox/Trash');
    el.handleHashChange();
    answer({ success: true, count: 3 });
    await done;

    expect(move).toHaveBeenCalledExactlyOnceWith('INBOX', { query: '', except: [] }, 'Archive');
    expect(went).toEqual([]);
  });

  it('does not apply a pending whole-folder delete to a new folder', async () => {
    const el = await page(8, { mailbox: 'Trash' });
    history.replaceState(null, '', '/#/mailbox/Trash?uid=8');
    el.handleHashChange();
    el.selectAllMatching = true;
    el.selectedKeys = new Set([messageKey('Trash', 9), messageKey('Trash', 8), messageKey('Trash', 7)]);
    await el.updateComplete;
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    const remove = vi.spyOn(messageOperations, 'deleteMatchingResult').mockResolvedValue({ ok: true, count: 3 });

    await act(el, { action: 'delete' });
    expect(el.showDeleteConfirm).toBe(true);
    history.replaceState(null, '', '/#/mailbox/INBOX');
    el.handleHashChange();
    await el._confirmDelete();

    expect(remove).not.toHaveBeenCalled();
  });

  it('still deletes the whole folder once confirmed after the reader closed on a message that went', async () => {
    const el = await page(8, { mailbox: 'Trash' });
    history.replaceState(null, '', '/#/mailbox/Trash?uid=8');
    el.handleHashChange();
    el.selectAllMatching = true;
    el.selectedKeys = new Set([messageKey('Trash', 9), messageKey('Trash', 8), messageKey('Trash', 7)]);
    await el.updateComplete;
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    const remove = vi.spyOn(messageOperations, 'deleteMatchingResult').mockResolvedValue({ ok: true, count: 3 });

    await act(el, { action: 'delete' });
    expect(el.showDeleteConfirm).toBe(true);
    // While the question is up, a check of the folder finds the open message
    // gone and closes the reader: only the message leaves the address.
    history.replaceState(null, '', '/#/mailbox/Trash');
    el.handleHashChange();
    await el._confirmDelete();

    expect(remove).toHaveBeenCalledExactlyOnceWith('Trash', { query: '', except: [] });
  });

  it.each([
    { view: 'another folder', address: '/#/mailbox/INBOX' },
    { view: 'another search', address: '/#/mailbox/Trash?q=is%3Aunread' },
  ])('says so when a confirmed whole-folder delete no longer applies to $view', async ({ address }) => {
    const el = await page(8, { mailbox: 'Trash' });
    history.replaceState(null, '', '/#/mailbox/Trash');
    el.handleHashChange();
    el.selectAllMatching = true;
    el.selectedKeys = new Set([messageKey('Trash', 9), messageKey('Trash', 8), messageKey('Trash', 7)]);
    await el.updateComplete;
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    const remove = vi.spyOn(messageOperations, 'deleteMatchingResult').mockResolvedValue({ ok: true, count: 3 });
    const toasts = record<CustomEvent>(window, 'show-toast');

    await act(el, { action: 'delete' });
    history.replaceState(null, '', address);
    el.handleHashChange();
    await el._confirmDelete();

    expect(remove).not.toHaveBeenCalled();
    // Not that a message could not be deleted: nothing was asked of the server.
    expect(toasts.map(toast => toast.detail.message)).toEqual(['toast.deleteViewChanged']);
  });

  it('says the messages could not be deleted when the server refuses a whole-folder delete', async () => {
    const el = await page(8, { mailbox: 'Trash' });
    history.replaceState(null, '', '/#/mailbox/Trash');
    el.handleHashChange();
    el.selectAllMatching = true;
    el.selectedKeys = new Set([messageKey('Trash', 9), messageKey('Trash', 8), messageKey('Trash', 7)]);
    await el.updateComplete;
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    const remove = vi.spyOn(messageOperations, 'deleteMatchingResult').mockResolvedValue({ ok: false, reason: 'failed' });
    const toasts = record<CustomEvent>(window, 'show-toast');

    await act(el, { action: 'delete' });
    await el._confirmDelete();

    expect(remove).toHaveBeenCalledExactlyOnceWith('Trash', { query: '', except: [] });
    expect(toasts.map(toast => toast.detail.message)).toEqual(['toast.messagesDeleteFailed']);
  });

  /**
   * The checked messages the server would not delete, by the folders that
   * refused: the toast names them in the plural when more than one is left.
   */
  it.each([
    { what: 'three in one folder, all left', checked: [['Trash', 9], ['Trash', 8], ['Trash', 7]], refuses: ['Trash'], toasts: ['toast.messagesDeleteFailed'] },
    { what: 'one of three left', checked: [['Trash', 9], ['Trash', 8], ['Junk', 7]], refuses: ['Junk'], toasts: ['toast.messagesPermanentlyDeleted', 'toast.messageDeleteFailed'] },
    { what: 'two of three left', checked: [['Trash', 9], ['Junk', 8], ['Junk', 7]], refuses: ['Junk'], toasts: ['toast.messagesPermanentlyDeleted', 'toast.messagesDeleteFailed'] },
    { what: 'one, left', checked: [['Trash', 9]], refuses: ['Trash'], toasts: ['toast.messageDeleteFailed'] },
  ] as { what: string; checked: [string, number][]; refuses: string[]; toasts: string[] }[])(
    'says how many checked messages could not be deleted: $what', async ({ checked, refuses, toasts: want }) => {
      const el = await page(0, { mailbox: 'Trash' });
      history.replaceState(null, '', '/#/mailbox/*?q=old');
      el.handleHashChange();
      el.mailboxes = [...MAILBOXES, { Name: 'Junk', Attrs: ['\\Junk'] }];
      el.messages = checked.map(([mailbox, uid]) => row(uid, mailbox));
      await flush();
      el.selectedKeys = new Set(checked.map(([mailbox, uid]) => messageKey(mailbox, uid)));
      await el.updateComplete;
      vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
      vi.spyOn(messageOperations, 'deleteMessagesResult').mockImplementation(async (mailbox: string) =>
        (refuses.includes(mailbox) ? { ok: false, reason: 'failed' } : { ok: true }));
      const toasts = record<CustomEvent>(window, 'show-toast');

      await act(el, { action: 'delete' });
      expect(el.showDeleteConfirm).toBe(true);
      await el._confirmDelete();

      expect(toasts.map(toast => toast.detail.message)).toEqual(want);
    });

  it('moves only the originally checked keys after the permanent part of a mixed delete', async () => {
    const el = await page(8);
    vi.spyOn(messageSync, 'fetch').mockResolvedValue(undefined);
    history.replaceState(null, '', '/#/mailbox/*?q=mixed');
    el.handleHashChange();
    el.messages = [row(9), row(6, 'Trash')];
    await flush();
    el.selectedKeys = new Set([messageKey('INBOX', 9), messageKey('Trash', 6)]);
    await el.updateComplete;
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'deleteMessagesResult').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const moveMatching = vi.spyOn(messageOperations, 'moveMatching').mockResolvedValue({ success: true, count: 1 });
    const move = vi.spyOn(messageOperations, 'moveMessages').mockResolvedValue({ success: true, uidMapping: { '9': '109' } });

    await act(el, { action: 'delete' });
    expect(el.showDeleteConfirm).toBe(true);
    const done = el._confirmDelete();
    await waitFor(() => !!answer, 'the permanent delete');
    history.replaceState(null, '', '/#/mailbox/Archive');
    el.handleHashChange();
    el.selectAllMatching = true;
    answer({ ok: true });
    await done;

    expect(moveMatching).not.toHaveBeenCalled();
    expect(move).toHaveBeenCalledExactlyOnceWith('INBOX', ['9'], 'Trash');
  });

});

describe('focus once the open message is deleted or moved away', () => {
  /** A button in the reader's toolbar, focused as a click on it leaves it. */
  async function pressInReader(el: El): Promise<HTMLButtonElement> {
    await waitFor(() => !!el.shadowRoot?.querySelector('alps-message-reader')?.shadowRoot, 'the reader');
    const reader = el.shadowRoot!.querySelector('alps-message-reader')!;
    const button = document.createElement('button');
    reader.shadowRoot!.appendChild(button);
    button.focus();
    return button;
  }

  function listHasFocus(el: El): boolean {
    const list = el.shadowRoot!.querySelector('alps-message-list')!;
    return list.shadowRoot!.activeElement?.classList.contains('list-content') === true;
  }

  it('goes to the list, so the arrows and Space carry on from the row now open', async () => {
    const el = await page(8);
    navigations(el);
    await pressInReader(el);

    await act(el, { action: 'delete' });

    expect(listHasFocus(el)).toBe(true);
  });

  it('goes to the list when the reader closes', async () => {
    const el = await page(8, { afterRemove: 'list' });
    navigations(el);
    await pressInReader(el);

    await act(el, { action: 'archive' });

    expect(listHasFocus(el)).toBe(true);
  });

  it('stays in a field the user went to while the write was under way', async () => {
    const el = await page(8);
    navigations(el);
    await pressInReader(el);
    const field = document.createElement('input');
    document.body.appendChild(field);

    const done = el._handleReaderAction(new CustomEvent('action', { detail: { action: 'delete' } }));
    field.focus();
    await done;
    await flush();

    expect(document.activeElement).toBe(field);
    expect(listHasFocus(el)).toBe(false);
    field.remove();
  });
});

describe('the open message leaves before the server answers', () => {
  /** Where the page navigates, by UID, with the address following, as the
   * browser's would: a refusal looks there to see whether the user has moved
   * on since. */
  function followed(el: El, mailbox = 'INBOX'): (string | null)[] {
    const seen: (string | null)[] = [];
    vi.spyOn(el, 'updateUrl').mockImplementation((...args: unknown[]) => {
      const uid = args[2] as string | null;
      seen.push(uid);
      history.replaceState(null, '', uid ? `/#/mailbox/${mailbox}?uid=${uid}` : `/#/mailbox/${mailbox}`);
    });
    return seen;
  }

  /** A move that answers when the test says so. */
  function heldMove() {
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'moveMessages').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    return (value: unknown) => answer(value);
  }

  const uids = (el: El) => el.messages.map((m: any) => m.UID);

  it('takes the row out and opens the next one with the gesture', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    const answer = heldMove();
    const went = followed(el);

    const done = act(el, { action: 'archive' });
    await waitFor(() => went.length > 0, 'the reader going on');

    expect(went).toEqual(['7']);
    expect(uids(el)).toEqual([9, 7]);
    answer({ success: true, uidMapping: { '8': '108' } });
    await done;
    expect(went).toEqual(['7']);
    expect(uids(el)).toEqual([9, 7]);
  });

  it('puts the row back and opens the message again when the server refuses', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    const answer = heldMove();
    const went = followed(el);

    const done = act(el, { action: 'delete' });
    await waitFor(() => went.length > 0, 'the reader going on');
    answer({ success: false, reason: 'failed' });
    await done;

    expect(went).toEqual(['7', '8']);
    expect(uids(el)).toEqual([9, 8, 7]);
    // A row the reader showed, not one the user checked.
    expect(el.selectedKeys.size).toBe(0);
  });

  it('puts the row back but stays on a message opened since, when the server refuses', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    const answer = heldMove();
    const went = followed(el);

    const done = act(el, { action: 'archive' });
    await waitFor(() => went.length > 0, 'the reader going on');
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=9');
    answer({ success: false, reason: 'failed' });
    await done;

    expect(went).toEqual(['7']);
    expect(uids(el)).toEqual([9, 8, 7]);
  });

  it('drops an open card and goes on with the gesture, and brings both back if the server refuses', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    const answer = heldMove();
    const went = followed(el);
    const reader = el.shadowRoot!.querySelector('alps-message-reader') as El;
    const restore = vi.spyOn(reader, 'restoreCard').mockImplementation(() => {});
    const dropped = vi.fn();

    const done = act(el, { action: 'delete', uid: '8', mailbox: 'INBOX', nextUid: '7', nextMailbox: 'INBOX', done: dropped });
    await waitFor(() => went.length > 0, 'the reader going on');

    expect(dropped).toHaveBeenCalledWith(true);
    expect(went).toEqual(['7']);
    expect(uids(el)).toEqual([9, 7]);
    answer({ success: false, reason: 'failed' });
    await done;

    expect(restore).toHaveBeenCalledWith(messageKey('INBOX', 8));
    expect(went).toEqual(['7', '8']);
    expect(uids(el)).toEqual([9, 8, 7]);
  });

  it('brings back a card deleted for good when the server refuses', async () => {
    const el = await page(8, { mailbox: 'Trash' });
    history.replaceState(null, '', '/#/mailbox/Trash?uid=8');
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'deleteMessagesResult').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const went = followed(el, 'Trash');
    const reader = el.shadowRoot!.querySelector('alps-message-reader') as El;
    const restore = vi.spyOn(reader, 'restoreCard').mockImplementation(() => {});
    const dropped = vi.fn();

    await act(el, { action: 'delete', uid: '8', mailbox: 'Trash', nextUid: '7', nextMailbox: 'Trash', done: dropped });
    expect(dropped).not.toHaveBeenCalled();
    const done = el._confirmDelete();
    await waitFor(() => went.length > 0, 'the reader going on');

    expect(dropped).toHaveBeenCalledWith(true);
    expect(went).toEqual(['7']);
    answer({ ok: false, reason: 'failed' });
    await done;

    expect(restore).toHaveBeenCalledWith(messageKey('Trash', 8));
    expect(went).toEqual(['7', '8']);
    expect(uids(el)).toEqual([9, 8, 7]);
  });

  it('does not bring back a row a later removal took, when an earlier one is refused', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    const answers: ((value: unknown) => void)[] = [];
    vi.spyOn(messageOperations, 'moveMessages').mockImplementation(
      () => new Promise(resolve => { answers.push(resolve); }) as any);
    const went = followed(el);

    const first = act(el, { action: 'delete' });
    await waitFor(() => answers.length === 1, 'the first move');
    // The reader has gone on to 7, and the user deletes that too.
    el.selectedMessage = el.messages.find((m: any) => m.UID === 7);
    await el.updateComplete;
    await (el.shadowRoot!.querySelector('alps-message-list') as El).updateComplete;
    const second = act(el, { action: 'delete' });
    await waitFor(() => answers.length === 2, 'the second move');
    expect(uids(el)).toEqual([9]);

    const resync = vi.mocked(messageSync.sync);
    resync.mockClear();
    answers[0]({ success: false, reason: 'failed' });
    await first;

    // 8 is read back from the server; 7, still on its way out, stays out.
    expect(uids(el)).toEqual([9]);
    expect(resync).toHaveBeenCalled();
    // The reader stays where the user went.
    expect(went).toEqual(['7', '9']);
    answers[1]({ success: true, uidMapping: { '7': '107' } });
    await second;
  });

  it('goes on at once from an open row dragged to a folder, and comes back if it is refused', async () => {
    const el = await page(8);
    history.replaceState(null, '', '/#/mailbox/INBOX?uid=8');
    const answer = heldMove();
    const went = followed(el);

    const done = el.fileDropped([messageKey('INBOX', 8)], 'Archive');
    await waitFor(() => went.length > 0, 'the reader going on');

    expect(went).toEqual(['7']);
    expect(uids(el)).toEqual([9, 7]);
    answer({ success: false, reason: 'failed' });
    await done;

    expect(went).toEqual(['7', '8']);
    expect(uids(el)).toEqual([9, 8, 7]);
  });

  it('goes on at once from a Delete that is for good, and comes back if it is refused', async () => {
    const el = await page(8, { mailbox: 'Trash' });
    history.replaceState(null, '', '/#/mailbox/Trash?uid=8');
    let answer!: (value: unknown) => void;
    vi.spyOn(messageOperations, 'deleteMessagesResult').mockImplementation(
      () => new Promise(resolve => { answer = resolve; }) as any);
    const went = followed(el, 'Trash');

    await act(el, { action: 'delete' });
    expect(el.showDeleteConfirm).toBe(true);
    const done = el._confirmDelete();
    await waitFor(() => went.length > 0, 'the reader going on');

    expect(went).toEqual(['7']);
    expect(uids(el)).toEqual([9, 7]);
    answer({ ok: false, reason: 'failed' });
    await done;

    expect(went).toEqual(['7', '8']);
    expect(uids(el)).toEqual([9, 8, 7]);
  });
});
