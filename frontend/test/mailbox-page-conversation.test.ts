/**
 * What the mail page does with a gesture from an open conversation.
 *
 * Two operands reach it from the reader besides its own (the checked rows, or
 * the open message). The conversation toolbar names every message of the
 * conversation in the folder being viewed, and a card's own menu names one
 * message together with its folder, because a conversation shows replies from
 * Sent and a UID means nothing outside its folder.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/pages/mailbox-page';
import type { ReaderActionDetail } from '../src/components/message-reader';
import { messageSync } from '../src/services/message-sync';
import { cleanup, flush, mount, record, waitFor } from './helpers/dom';
import { messageKey } from '../src/utils/message-key';

type El = HTMLElement & Record<string, any>;

const SEEN = '\\Seen';

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string) => key,
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
});

function settingsStore() {
  const state: Record<string, unknown> = {
    layoutMode: 'vertical',
    densityMode: 'compact',
    sortOrder: 'desc',
    messagesPerPage: 50,
    checkMailInterval: 0,
    loginUsername: 'ada@example.com',
    enableThreading: true,
    markReadTimeout: -1,
  };
  return Object.assign(new EventTarget(), {
    getState: () => state,
    updateSettings: async (updates: Record<string, unknown>) => {
      Object.assign(state, updates);
    },
  });
}

const MAILBOXES = [
  { Name: 'INBOX', Attrs: [] },
  { Name: 'Archive', Attrs: ['\\Archive'] },
  { Name: 'Sent', Attrs: ['\\Sent'] },
  { Name: 'Trash', Attrs: ['\\Trash'] },
];

type Request = { url: string; method: string; body: any };
let requests: Request[] = [];
/** What the next move answers, by UID. */
let moveMapping: (uids: string[]) => Record<string, string> = (uids) =>
  Object.fromEntries(uids.map(uid => [uid, String(Number(uid) + 100)]));
let moveStatus = 200;
/** What the next flag write answers. */
let flagStatus = 200;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // Every write ends in a re-read of the list, which is not what these tests
  // are about — and against this stub it answers "no such mailbox".
  vi.spyOn(messageSync, 'sync').mockImplementation(() => {});
  requests = [];
  moveStatus = 200;
  flagStatus = 200;
  moveMapping = (uids) => Object.fromEntries(uids.map(uid => [uid, String(Number(uid) + 100)]));
  history.replaceState(null, '', '/#/mailbox/INBOX');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    requests.push({ url: u, method, body });
    if (u.endsWith('/messages/move')) {
      return moveStatus === 200 ? json({ uidMapping: moveMapping(body.uids) }) : json({ error: 'nope' }, moveStatus);
    }
    if (u.endsWith('/messages/flag')) return flagStatus === 200 ? json({ ok: true }) : json({ error: 'nope' }, flagStatus);
    if (method === 'DELETE') return json({ ok: true });
    return new Response('{}', { status: 404 });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Read, both: the page's reader marks an unread message read as it opens it,
// and that write is not what these tests are about. Built fresh for every
// test, because the page changes the open message's flags in place.
let open: Record<string, any>;
const conversationRow = () => ({ UID: 5, Mailbox: 'INBOX', Flags: [SEEN], Envelope: { Subject: 'Engines' }, SubMessages: [open] });

async function page(mailbox = 'INBOX'): Promise<El> {
  open = { UID: 9, Mailbox: 'INBOX', Flags: [SEEN], Envelope: { Subject: 'Re: Engines' } };
  const el = await mount<El>('mailbox-page', { i18nStore, settingsStore: settingsStore(), composeStore: new EventTarget() });
  await waitFor(() => !!el.shadowRoot?.querySelector('alps-message-reader'), 'the reader');
  Object.assign(el, {
    currentMailbox: mailbox,
    mailboxes: MAILBOXES,
    messages: [conversationRow()],
    selectedMessage: open,
    selectedKeys: new Set(),
  });
  await el.updateComplete;
  requests = [];
  return el;
}

async function act(el: El, detail: ReaderActionDetail) {
  await el._handleReaderAction(new CustomEvent('action', { detail }));
  await flush();
}

const writes = () => requests.filter(r => r.method !== 'GET');

/** Where the page navigates. Recorded rather than followed: the stub cannot
 * serve the message a navigation opens, and the page would then go back to the
 * list on its own. */
function navigations(el: El): (string | null)[] {
  const seen: (string | null)[] = [];
  vi.spyOn(el, 'updateUrl').mockImplementation((...args: unknown[]) => { seen.push(args[2] as string | null); });
  return seen;
}

describe('the conversation toolbar\'s gestures', () => {
  it('file every message the reader names, and say how many', async () => {
    const el = await page();
    const toasts = record<CustomEvent>(window, 'show-toast');

    await act(el, { action: 'archive', uids: ['5', '9'] });

    expect(writes()).toEqual([
      { url: '/mailboxes/INBOX/messages/move', method: 'PUT', body: { uids: ['5', '9'], to: 'Archive' } },
    ]);
    expect(toasts.at(-1)!.detail.message).toBe('toast.messagesMovedToFolder');
    expect(el.selectedMessage).toBeNull();
  });

  it('undo all of it, and reopen the message that was being read', async () => {
    const el = await page();
    const toasts = record<CustomEvent>(window, 'show-toast');
    const went = navigations(el);
    await act(el, { action: 'delete', uids: ['5', '9'] });

    await toasts.at(-1)!.detail.actionFn();
    await flush();

    expect(writes().at(-1)).toEqual({
      url: '/mailboxes/Trash/messages/move', method: 'PUT', body: { uids: ['105', '109'], to: 'INBOX' },
    });
    expect(went).toEqual([null, '209']);
  });

  it('tag every message the reader names', async () => {
    const el = await page();

    await act(el, { action: 'addTag', folder: '$label1', uids: ['5', '9'] });

    expect(writes()).toEqual([{
      url: '/mailboxes/INBOX/messages/flag', method: 'PUT', body: { uids: ['5', '9'], flags: ['$label1'], action: 'add' },
    }]);
  });

  it('ask before deleting a conversation in Trash for good, as several messages', async () => {
    const el = await page('Trash');

    await act(el, { action: 'delete', uids: ['5', '9'] });
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('ui-confirm')!.getAttribute('message')).toBe('messageReader.deleteConfirmMultiple');
    expect(writes()).toEqual([]);

    await el._confirmDelete();
    expect(writes()).toEqual([{ url: '/mailboxes/Trash/messages', method: 'DELETE', body: { uids: ['5', '9'] } }]);
  });

  it('leave a gesture without names on the open message, as before', async () => {
    const el = await page();

    await act(el, { action: 'archive' });

    expect(writes()[0].body).toEqual({ uids: ['9'], to: 'Archive' });
  });
});

describe('a card\'s own verbs', () => {
  it('download the named message from its own folder', async () => {
    const el = await page();
    const hrefs: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      hrefs.push(this.getAttribute('href') ?? '');
    });

    await act(el, { action: 'downloadMessage', uid: '7', mailbox: 'Sent' });

    expect(hrefs).toEqual(['/mailboxes/Sent/messages/7/raw']);
  });

  it('show the original of the named message', async () => {
    const el = await page();
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);

    await act(el, { action: 'showOriginal', uid: '7', mailbox: 'Sent' });

    expect(opened).toHaveBeenCalledWith('#/original?mailbox=Sent&uid=7', '_blank');
  });

  it('mark the named message unread, and keep the conversation open', async () => {
    const el = await page();
    const went = navigations(el);

    await act(el, { action: 'markUnread', uid: '5', mailbox: 'INBOX' });

    expect(writes()).toEqual([{
      url: '/mailboxes/INBOX/messages/flag', method: 'PUT', body: { uids: ['5'], flags: [SEEN], action: 'remove' },
    }]);
    expect(el.selectedMessage).toBe(open);
    expect(el.messages[0].Flags).not.toContain(SEEN);
    expect(went).toEqual([]);
  });

  it('mark an off-list Sent reply unread in its card, and keep the open message', async () => {
    const el = await page();
    const reader = el.shadowRoot!.querySelector('alps-message-reader') as El;
    const sent = { UID: '7', Mailbox: 'Sent', Flags: [SEEN], Envelope: { Subject: 'Re: Engines' } };
    reader._conversation = { key: messageKey('INBOX', open.UID), messages: [el.messages[0], sent, open] };
    reader.threadItems = [...reader.threadItems, { message: sent, mailbox: 'Sent', expanded: true }];
    await reader.updateComplete;
    const went = navigations(el);

    await act(el, { action: 'markUnread', uid: '7', mailbox: 'Sent' });

    expect(writes()).toEqual([{
      url: '/mailboxes/Sent/messages/flag', method: 'PUT', body: { uids: ['7'], flags: [SEEN], action: 'remove' },
    }]);
    expect(reader.threadItems.find((item: any) => item.mailbox === 'Sent' && item.message.UID === '7')?.message.Flags).toEqual([]);
    expect(el.selectedMessage).toBe(open);
    expect(went).toEqual([]);
  });

  it('leave a refused mark as unread read, and keep the conversation open', async () => {
    const el = await page();
    const went = navigations(el);
    const toasts = record<CustomEvent>(window, 'show-toast');
    flagStatus = 403;

    await act(el, { action: 'markUnread', uid: '5', mailbox: 'INBOX' });

    expect(el.messages[0].Flags).toContain(SEEN);
    expect(el.selectedMessage).toBe(open);
    expect(went).toEqual([]);
    expect(toasts.map(t => t.detail.message)).toContain('toast.flagChangeFailed');
  });

  describe('Delete', () => {
    it('moves the named message to Trash, says so, and keeps the conversation open', async () => {
      const el = await page();
      const toasts = record<CustomEvent>(window, 'show-toast');
      const done = vi.fn();

      await act(el, { action: 'delete', uid: '5', mailbox: 'INBOX', done });

      expect(writes()).toEqual([{ url: '/mailboxes/INBOX/messages/move', method: 'PUT', body: { uids: ['5'], to: 'Trash' } }]);
      expect(done).toHaveBeenCalledWith(true);
      expect(el.selectedMessage).toBe(open);
      expect(toasts.at(-1)!.detail.message).toBe('toast.messageMovedToFolder');
    });

    it('beats a checked row: the card names what it deletes', async () => {
      const el = await page();
      el.selectedKeys = new Set([messageKey('INBOX', '42')]);

      await act(el, { action: 'delete', uid: '5', mailbox: 'INBOX', done: vi.fn() });

      expect(writes()[0].body).toEqual({ uids: ['5'], to: 'Trash' });
    });

    it('moves a reply from Sent out of Sent', async () => {
      const el = await page();

      await act(el, { action: 'delete', uid: '7', mailbox: 'Sent', done: vi.fn() });

      expect(writes()[0].url).toBe('/mailboxes/Sent/messages/move');
    });

    it('undoes into the conversation on screen, which is read again', async () => {
      const el = await page();
      const toasts = record<CustomEvent>(window, 'show-toast');
      const reader = el.shadowRoot!.querySelector('alps-message-reader') as El;
      const reload = vi.spyOn(reader, 'reloadConversation').mockImplementation(() => {});
      await act(el, { action: 'delete', uid: '7', mailbox: 'Sent', done: vi.fn() });

      await toasts.at(-1)!.detail.actionFn();
      await flush();

      expect(writes().at(-1)).toEqual({ url: '/mailboxes/Trash/messages/move', method: 'PUT', body: { uids: ['107'], to: 'Sent' } });
      expect(reload).toHaveBeenCalled();
    });

    it('stays on the conversation when the message being read goes', async () => {
      const el = await page();
      const went = navigations(el);

      await act(el, { action: 'delete', uid: '9', mailbox: 'INBOX', nextUid: '5', done: vi.fn() });

      expect(went).toEqual(['5']);
    });

    it('in a search of every folder, stays on the next card, in its own folder', async () => {
      // A UID alone names a message only within its folder, and a search of
      // every folder shows several.
      const el = await page('*');
      const urls = vi.spyOn(el, 'updateUrl').mockImplementation(() => {});

      await act(el, { action: 'delete', uid: '9', mailbox: 'INBOX', nextUid: '7', nextMailbox: 'Sent', done: vi.fn() });

      expect(urls.mock.calls.at(-1)).toEqual(['*', 0, '7', undefined, 'Sent']);
    });

    it('opens the row below when nothing of the conversation is left here', async () => {
      const el = await page();
      el.messages = [open, { UID: 3, Mailbox: 'INBOX', Flags: [SEEN], Envelope: { Subject: 'Lunch' } }];
      await el.updateComplete;
      const went = navigations(el);

      await act(el, { action: 'delete', uid: '9', mailbox: 'INBOX', done: vi.fn() });

      expect(went).toEqual(['3']);
    });

    it('goes back to the list when nothing of the conversation is left here, and nothing else is listed', async () => {
      const el = await page();
      el.messages = [open];
      await el.updateComplete;

      await act(el, { action: 'delete', uid: '9', mailbox: 'INBOX', done: vi.fn() });

      expect(el.selectedMessage).toBeNull();
    });

    it('drops the card at once, and says when it did not happen and brings the card back', async () => {
      const el = await page();
      const toasts = record<CustomEvent>(window, 'show-toast');
      const reader = el.shadowRoot!.querySelector('alps-message-reader') as El;
      const restore = vi.spyOn(reader, 'restoreCard').mockImplementation(() => {});
      const done = vi.fn();
      moveStatus = 500;

      await act(el, { action: 'delete', uid: '5', mailbox: 'INBOX', done });

      expect(done).toHaveBeenCalledWith(true);
      expect(toasts.at(-1)!.detail.message).toBe('toast.moveFailed');
      expect(restore).toHaveBeenCalledWith(messageKey('INBOX', 5));
    });

    it('asks first where a move to Trash would change nothing, and deletes from that folder', async () => {
      const el = await page('Trash');
      const done = vi.fn();

      await act(el, { action: 'delete', uid: '5', mailbox: 'Trash', done });
      await el.updateComplete;
      expect(el.shadowRoot!.querySelector('ui-confirm')!.getAttribute('message')).toBe('messageReader.deleteConfirmSingle');
      expect(done).not.toHaveBeenCalled();

      await el._confirmDelete();

      expect(writes()).toEqual([{ url: '/mailboxes/Trash/messages', method: 'DELETE', body: { uids: ['5'] } }]);
      expect(done).toHaveBeenCalledWith(true);
      expect(el.selectedMessage).toBe(open);
    });

    it('asks to discard a draft, in the words the composer\'s Discard uses', async () => {
      // The same deletion as the composer's Discard, which asks "Discard
      // Draft?". The page asked "Permanently Delete?" over a body about
      // messages.
      const el = await page();
      el.mailboxes = [...MAILBOXES, { Name: 'Drafts', Attrs: ['\\Drafts'] }];
      const trash = await page('Trash');

      await act(el, { action: 'delete', uid: '5', mailbox: 'Drafts', done: vi.fn() });
      await act(trash, { action: 'delete', uid: '5', mailbox: 'Trash', done: vi.fn() });
      await el.updateComplete;
      await trash.updateComplete;

      const asked = el.shadowRoot!.querySelector('ui-confirm')!;
      expect(asked.getAttribute('heading')).toBe('floatingComposer.discardDraftTitle');
      expect(asked.getAttribute('message')).toBe('floatingComposer.discardDraftMessage');
      expect(asked.getAttribute('confirmText')).toBe('floatingComposer.discard');
      // Trash keeps its own words: what it holds is mail, deleted for good.
      const fromTrash = trash.shadowRoot!.querySelector('ui-confirm')!;
      expect(fromTrash.getAttribute('heading')).toBe('mailboxPage.permanentlyDelete');
      expect(fromTrash.getAttribute('confirmText')).toBe('mailboxPage.deletePermanently');

      await el._confirmDelete();
      expect(writes()).toContainEqual({ url: '/mailboxes/Drafts/messages', method: 'DELETE', body: { uids: ['5'] } });
    });

    it('asks to discard several drafts as drafts', async () => {
      const el = await page('Drafts');
      el.mailboxes = [...MAILBOXES, { Name: 'Drafts', Attrs: ['\\Drafts'] }];

      await act(el, { action: 'delete', uids: ['5', '9'] });
      await el.updateComplete;

      const asked = el.shadowRoot!.querySelector('ui-confirm')!;
      expect(asked.getAttribute('heading')).toBe('mailboxPage.discardDraftsTitle');
      expect(asked.getAttribute('message')).toBe('mailboxPage.discardDraftsMessage');
      expect(asked.getAttribute('confirmText')).toBe('floatingComposer.discard');
    });
  });
});

describe('the open message\'s read toggle', () => {
  it('marks the message unread in the list and reader, without navigating', async () => {
    const el = await page();
    const went = navigations(el);

    await act(el, { action: 'markUnread' });

    expect(writes()).toEqual([{
      url: '/mailboxes/INBOX/messages/flag', method: 'PUT', body: { uids: ['9'], flags: [SEEN], action: 'remove' },
    }]);
    expect(el.selectedMessage?.UID).toBe(9);
    expect(el.selectedMessage?.Flags).not.toContain(SEEN);
    expect(el.messages[0].SubMessages[0].Flags).not.toContain(SEEN);
    expect(went).toEqual([]);
  });

  it('keeps the message and its read state when the write is refused', async () => {
    const el = await page();
    const went = navigations(el);
    const toasts = record<CustomEvent>(window, 'show-toast');
    flagStatus = 403;

    await act(el, { action: 'markUnread' });

    expect(el.selectedMessage).toBe(open);
    expect(el.selectedMessage.Flags).toContain(SEEN);
    expect(el.messages[0].SubMessages[0].Flags).toContain(SEEN);
    expect(went).toEqual([]);
    expect(toasts.map(t => t.detail.message)).toContain('toast.flagChangeFailed');
  });

  it('leaves a message opened during the unread write open', async () => {
    const el = await page();
    const went = navigations(el);
    let answer!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>(resolve => { answer = resolve; }));
    const pending = el._handleReaderAction(new CustomEvent('action', { detail: { action: 'markUnread' } }));
    const next = { UID: '12', Mailbox: 'INBOX', Flags: [SEEN], Envelope: { Subject: 'Next' } };
    el.messages = [...el.messages, next];
    el.selectedMessage = next;
    await el.updateComplete;

    answer(json({ ok: true }));
    await pending;
    await flush();

    expect(el.selectedMessage).toBe(next);
    expect(el.messages[0].SubMessages[0].Flags).not.toContain(SEEN);
    expect(went).toEqual([]);
  });

  it('cancels a delayed automatic read after the message is marked read then unread by hand', async () => {
    const el = await page();
    const unread = { ...open, Flags: [] };
    el.selectedMessage = unread;
    el.messages = [{ ...conversationRow(), SubMessages: [unread] }];
    el.settingsStore.getState().markReadTimeout = 1;
    await el.updateComplete;
    await flush();
    requests = [];
    vi.useFakeTimers();
    try {
      el._scheduleMarkAsRead(unread);
      await el._handleReaderAction(new CustomEvent('action', { detail: { action: 'markUnread' } }));
      expect(el.selectedMessage.Flags).toContain(SEEN);
      let answer!: (response: Response) => void;
      vi.mocked(fetch).mockImplementationOnce((input, init) => {
        requests.push({ url: String(input), method: init?.method || 'GET', body: JSON.parse(String(init?.body)) });
        return new Promise<Response>(resolve => { answer = resolve; });
      });
      const pending = el._handleReaderAction(new CustomEvent('action', { detail: { action: 'markUnread' } }));

      await vi.advanceTimersByTimeAsync(2_000);
      answer(json({ ok: true }));
      await pending;

      expect(writes().map(w => w.body.action)).toEqual(['add', 'remove']);
      expect(el.selectedMessage.Flags).not.toContain(SEEN);
      expect(el.messages[0].SubMessages[0].Flags).not.toContain(SEEN);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a flag change the reader reports', () => {
  it('reaches a thread\'s other rows, which the list draws on their own', async () => {
    const el = await page();
    const told = record<CustomEvent>(window, 'external-message-flags-changed');

    el.updateLocalMessageFlags([messageKey('INBOX', '9')], SEEN, 'remove');

    expect(el.messages[0].SubMessages[0].Flags).not.toContain(SEEN);
    expect(el.messages[0].Flags).toEqual([SEEN]);
    expect(told).toHaveLength(1);
  });

  it('leaves an off-list reply unread when the mark-read shortcut write is refused', async () => {
    const el = await page();
    const reader = el.shadowRoot!.querySelector('alps-message-reader') as El;
    reader.settingsStore = el.settingsStore;
    await reader.updateComplete;
    const sent = { UID: '7', Mailbox: 'Sent', Flags: [], Envelope: { Subject: 'Re: Engines' } };
    reader._conversation = { key: messageKey('INBOX', open.UID), messages: [el.messages[0], sent, open] };
    reader.threadItems = [...reader.threadItems, { message: sent, mailbox: 'Sent', expanded: true }];
    await reader.updateComplete;
    flagStatus = 403;

    const result = await el.flagTargets(reader.markReadTargetKeys, [SEEN], 'add');
    await flush();

    expect(result.ok).toBe(false);
    expect(writes()).toEqual([{
      url: '/mailboxes/Sent/messages/flag', method: 'PUT', body: { uids: ['7'], flags: [SEEN], action: 'add' },
    }]);
    expect(reader.threadItems.find((item: any) => item.mailbox === 'Sent' && item.message.UID === '7')?.message.Flags).toEqual([]);
  });
});

describe('the star on a list row', () => {
  const FLAGGED = '\\Flagged';
  const flagWrites = () => writes().map(w => ({ uids: w.body.uids, action: w.body.action, flags: w.body.flags }));

  // The list names what the row stands for: a collapsed thread is its row's
  // own message (5) and the one filed under it (9).
  async function pressed(flags: { row: string[]; under: string[] }, stoodFor: 'thread' | 'message' = 'thread'): Promise<El> {
    const el = await page();
    Object.assign(el, {
      messages: [{ ...conversationRow(), Flags: flags.row, SubMessages: [{ ...open, Flags: flags.under }] }],
      selectedMessage: null,
    });
    await el.updateComplete;
    requests = [];
    const row = el.messages[0];
    const messages = stoodFor === 'thread' ? [row, ...row.SubMessages] : [row];
    await el._handleListToggleStar(new CustomEvent('toggle-star-message', { detail: { message: row, messages } }));
    await flush();
    return el;
  }

  it('clears the conversation\'s star from the older message that carries it', async () => {
    // The row was lit by 9's star. Pressing it used to read 5's own flag, find
    // none, and ADD one — so the lit star could not be put out from the list.
    const el = await pressed({ row: [SEEN], under: [SEEN, FLAGGED] });

    expect(flagWrites()).toEqual([{ uids: ['9'], action: 'remove', flags: [FLAGGED] }]);
    expect(el.messages[0].SubMessages[0].Flags).not.toContain(FLAGGED);
  });

  it('clears every star in it at once', async () => {
    const el = await pressed({ row: [SEEN, FLAGGED], under: [SEEN, FLAGGED] });

    expect(flagWrites()).toEqual([{ uids: ['5', '9'], action: 'remove', flags: [FLAGGED] }]);
    expect(el.messages[0].Flags).not.toContain(FLAGGED);
  });

  it('stars the row\'s own message alone when nothing in it is starred', async () => {
    const el = await pressed({ row: [SEEN], under: [SEEN] });

    expect(flagWrites()).toEqual([{ uids: ['5'], action: 'add', flags: [FLAGGED] }]);
    expect(el.messages[0].Flags).toContain(FLAGGED);
    expect(el.messages[0].SubMessages[0].Flags).not.toContain(FLAGGED);
  });

  it('is the one message\'s own where the row stands for one: an expanded thread', async () => {
    // 9 is starred, but the expanded top row is 5 alone.
    await pressed({ row: [SEEN], under: [SEEN, FLAGGED] }, 'message');

    expect(flagWrites()).toEqual([{ uids: ['5'], action: 'add', flags: [FLAGGED] }]);
  });

  it('puts the star back, and says why, when the server refuses', async () => {
    // The flag write alone is refused. A 500 for every request also failed
    // the page's own first listing, and that failure, held back 200ms so a
    // dim can be seen, emptied the rows the test had set whenever the test
    // took longer than that.
    flagStatus = 500;
    const toasts = record<CustomEvent>(window, 'show-toast');

    const el = await pressed({ row: [SEEN], under: [SEEN, FLAGGED] });

    expect(flagWrites()).toEqual([{ uids: ['9'], action: 'remove', flags: [FLAGGED] }]);
    expect(el.messages[0].SubMessages[0].Flags).toContain(FLAGGED);
    expect(toasts.map(t => t.detail.message)).toContain('toast.flagChangeFailed');
  });
});

describe('a checked thread row', () => {
  // The list checks a collapsed thread as every message in it: the row's own
  // (5) and the one filed under it (9).
  async function checked(flags: { row: string[]; under: string[] }, uids = ['5', '9']): Promise<El> {
    const el = await page();
    Object.assign(el, {
      messages: [{ ...conversationRow(), Flags: flags.row, SubMessages: [{ ...open, Flags: flags.under }] }],
      selectedMessage: null,
      selectedKeys: new Set(uids.map(uid => messageKey('INBOX', uid))),
    });
    await el.updateComplete;
    requests = [];
    return el;
  }

  it('is unread while any of it is, so the selection bar offers to mark it read', async () => {
    const el = await checked({ row: [SEEN], under: [] });

    expect(el.allSelectedUnread).toBe(true);

    await act(el, { action: 'markUnread' });

    expect(writes()).toEqual([
      { url: '/mailboxes/INBOX/messages/flag', method: 'PUT', body: expect.objectContaining({ uids: ['5', '9'], action: 'add' }) },
    ]);
    expect(el.messages[0].SubMessages[0].Flags).toContain(SEEN);
  });

  it('is read when all of it is', async () => {
    const el = await checked({ row: [SEEN], under: [SEEN] });

    expect(el.allSelectedUnread).toBe(false);
  });

  it('does not make a read row beside it unread', async () => {
    const el = await checked({ row: [SEEN], under: [] });
    el.messages = [...el.messages, { UID: 12, Mailbox: 'INBOX', Flags: [SEEN], Envelope: { Subject: 'Alone' } }];
    el.selectedKeys = new Set(['5', '9', '12'].map(uid => messageKey('INBOX', uid)));

    expect(el.allSelectedUnread).toBe(false);
  });

  it('is tagged only when every message in it is', async () => {
    const partly = await checked({ row: [SEEN, '$label1'], under: [SEEN] });
    expect(partly.commonSelectedTags).toEqual([]);

    const wholly = await checked({ row: [SEEN, '$label1'], under: [SEEN, '$label1'] });
    expect(wholly.commonSelectedTags).toEqual(['$label1']);
  });

  // A star is how a conversation is kept in sight, so it is the conversation's:
  // its row is lit while any message in it is starred, one star lights it, and
  // clearing it clears it wherever in the thread it is.
  describe('and its star', () => {
    const FLAGGED = '\\Flagged';
    const flagWrites = () => writes().map(w => ({ uids: w.body.uids, action: w.body.action, flags: w.body.flags }));

    it('is lit while any message in it is starred', async () => {
      expect((await checked({ row: [SEEN], under: [SEEN, FLAGGED] })).allSelectedStarred).toBe(true);
      expect((await checked({ row: [SEEN, FLAGGED], under: [SEEN] })).allSelectedStarred).toBe(true);
      expect((await checked({ row: [SEEN], under: [SEEN] })).allSelectedStarred).toBe(false);
    });

    it('is cleared from wherever in the thread it is, and from nowhere else', async () => {
      // Judged message by message, this read as unstarred, and pressing the
      // star put a second one on the thread.
      const el = await checked({ row: [SEEN], under: [SEEN, FLAGGED] });

      await act(el, { action: 'star' });

      expect(flagWrites()).toEqual([{ uids: ['9'], action: 'remove', flags: [FLAGGED] }]);
      expect(el.messages[0].SubMessages[0].Flags).not.toContain(FLAGGED);
      expect(el.allSelectedStarred).toBe(false);
    });

    it('is set on one message, the row\'s own, not on every message under it', async () => {
      const el = await checked({ row: [SEEN], under: [SEEN] });

      await act(el, { action: 'star' });

      expect(flagWrites()).toEqual([{ uids: ['5'], action: 'add', flags: [FLAGGED] }]);
      expect(el.messages[0].Flags).toContain(FLAGGED);
      expect(el.messages[0].SubMessages[0].Flags).not.toContain(FLAGGED);
      expect(el.allSelectedStarred).toBe(true);
    });

    it('leaves a starred row as it is when the one checked beside it is not', async () => {
      const el = await checked({ row: [SEEN], under: [SEEN, FLAGGED] });
      el.messages = [...el.messages, { UID: 12, Mailbox: 'INBOX', Flags: [SEEN], Envelope: { Subject: 'Alone' } }];
      el.selectedKeys = new Set(['5', '9', '12'].map(uid => messageKey('INBOX', uid)));
      expect(el.allSelectedStarred).toBe(false);

      await act(el, { action: 'star' });

      expect(flagWrites()).toEqual([{ uids: ['12'], action: 'add', flags: [FLAGGED] }]);
    });

    it('is each message\'s own where a thread is checked in part, as its expanded rows are', async () => {
      // 9 alone is checked: a row of its own, unstarred, whatever 5 carries.
      const el = await checked({ row: [SEEN, FLAGGED], under: [SEEN] }, ['9']);
      expect(el.allSelectedStarred).toBe(false);

      await act(el, { action: 'star' });

      expect(flagWrites()).toEqual([{ uids: ['9'], action: 'add', flags: [FLAGGED] }]);
    });
  });

  it('is filed whole', async () => {
    const el = await checked({ row: [SEEN], under: [SEEN] });
    const toasts = record<CustomEvent>(window, 'show-toast');

    await act(el, { action: 'archive' });

    expect(writes()).toEqual([
      { url: '/mailboxes/INBOX/messages/move', method: 'PUT', body: { uids: ['5', '9'], to: 'Archive' } },
    ]);
    expect(toasts.at(-1)!.detail.message).toBe('toast.messagesMovedToFolder');
    expect(el.selectedKeys.size).toBe(0);
  });
});
