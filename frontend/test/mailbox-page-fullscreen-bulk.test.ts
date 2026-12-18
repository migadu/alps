/**
 * What the full-width layout offers while messages are checked.
 *
 * The bulk actions are the reading pane's toolbar, and that layout shows no
 * reading pane until a message is open: rows could be checked and nothing on
 * screen acted on them. The toolbar above the list carries them there, the
 * same ones under the same conditions as the reading pane's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/pages/mailbox-page';
import { messageSync } from '../src/services/message-sync';
import { messageKey } from '../src/utils/message-key';
import { cleanup, flush, mount, shadow, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const SEEN = '\\Seen';

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string, params?: { count?: number }) => (params?.count === undefined ? key : `${key}:${params.count}`),
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
});

function settingsStore(layoutMode: string) {
  const state: Record<string, unknown> = {
    layoutMode,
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
    updateSettings: async (updates: Record<string, unknown>) => { Object.assign(state, updates); },
  });
}

const MAILBOXES = [
  { Name: 'INBOX', Attrs: [] },
  { Name: 'Projects', Attrs: [] },
  { Name: 'Old', Attrs: ['\\Archive'] },
  { Name: 'Bin', Attrs: ['\\Trash'] },
  { Name: 'Unwanted', Attrs: ['\\Junk'] },
  { Name: 'Unfinished', Attrs: ['\\Drafts'] },
  { Name: 'Posted', Attrs: ['\\Sent'] },
];

let writes: { url: string; method: string; body: any }[] = [];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(messageSync, 'sync').mockImplementation(() => {});
  writes = [];
  history.replaceState(null, '', '/#/mailbox/INBOX');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method || 'GET';
    if (method === 'GET') return new Response('{}', { status: 404 });
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    writes.push({ url: String(url), method, body });
    const uidMapping = Object.fromEntries((body?.uids ?? []).map((uid: string) => [uid, `${uid}00`]));
    return new Response(JSON.stringify({ ok: true, uidMapping }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState(null, '', '/#/mailbox/INBOX');
});

async function folder(layoutMode: string, mailbox = 'INBOX', flags: string[][] = [[SEEN], [SEEN], [SEEN]]): Promise<El> {
  history.replaceState(null, '', `/#/mailbox/${mailbox}`);
  const el = await mount<El>('mailbox-page', { i18nStore, settingsStore: settingsStore(layoutMode), composeStore: new EventTarget() });
  await waitFor(() => !!el.shadowRoot?.querySelector('alps-message-list'), 'the message list');
  Object.assign(el, {
    currentMailbox: mailbox,
    listedMailbox: mailbox,
    mailboxes: MAILBOXES,
    messages: flags.map((own, i) => ({ UID: String(i + 1), Mailbox: mailbox, Flags: own, Envelope: { Subject: `message ${i + 1}` } })),
    totalMessages: flags.length,
    loadingMessages: false,
    selectedMessage: null,
  });
  // The shell hands these down by context; there is no shell here.
  for (const pane of ['alps-message-list', 'alps-message-reader']) shadow<El>(el, pane).i18nStore = i18nStore;
  list(el).requestUpdate();
  await settled(el);
  return el;
}

async function settled(el: El) {
  await el.updateComplete;
  await list(el).updateComplete;
  await shadow<El>(el, 'alps-message-reader').updateComplete;
  await flush();
}

async function check(el: El, ...uids: string[]) {
  el.selectedKeys = new Set(uids.map(uid => messageKey(el.currentMailbox, uid)));
  await settled(el);
}

const list = (el: El) => shadow<El>(el, 'alps-message-list');

/** What the toolbar above the list shows: what the page put there, or its own tools. */
function toolbarNodes(el: El): Element[] {
  const toolbar = shadow(list(el), '.list-header');
  return [...toolbar.children].flatMap(child =>
    child instanceof HTMLSlotElement ? child.assignedElements({ flatten: true }) : [child]);
}

const within = (nodes: Element[], selector: string): HTMLElement[] =>
  nodes.flatMap(node => [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]) as HTMLElement[];

/** The buttons, the folder picker's and the tag menu's among them, by name. */
const titles = (nodes: Element[]) => within(nodes, 'alps-icon-btn').map(btn => (btn as El).title);
const button = (el: El, title: string) =>
  within(toolbarNodes(el), 'alps-icon-btn').find(btn => (btn as El).title === title)!;

const readerToolbar = (el: El) => [...shadow(shadow<El>(el, 'alps-message-reader'), '.toolbar').children];

const LIST_TOOLS = ['messageList.checkNew', 'messageList.sortAsc', 'messageList.filterStarred', 'messageList.filterUnread'];

describe('the toolbar above a full-width list', () => {
  it('shows the list\'s own tools until a row is checked, and again once none is', async () => {
    const el = await folder('full');
    expect(titles(toolbarNodes(el))).toEqual(LIST_TOOLS);

    await check(el, '1', '2');
    expect(titles(toolbarNodes(el))).toContain('messageReader.archive');
    expect(titles(toolbarNodes(el))).not.toContain('messageList.sortAsc');
    expect(toolbarNodes(el).map(node => node.textContent).join(' ')).toContain('messageReader.messagesSelected:2');

    await check(el);
    expect(titles(toolbarNodes(el))).toEqual(LIST_TOOLS);
  });

  it.each(MAILBOXES.map(mb => mb.Name))('offers in %s what the reading pane offers beside a list', async (mailbox) => {
    const split = await folder('vertical', mailbox);
    await check(split, '1', '2');
    const beside = titles(readerToolbar(split));
    const tags = within(readerToolbar(split), '.dropdown-item').map(item => item.textContent!.trim());
    expect(beside.length).toBeGreaterThan(3);
    expect(tags).toHaveLength(6);
    cleanup();

    const full = await folder('full', mailbox);
    await check(full, '1', '2');
    expect(titles(toolbarNodes(full))).toEqual(beside);
    expect(within(toolbarNodes(full), '.dropdown-item').map(item => item.textContent!.trim())).toEqual(tags);
  });

  it('says what the checked rows are: read or not, starred or not', async () => {
    const el = await folder('full', 'INBOX', [['\\Flagged'], ['\\Flagged'], [SEEN]]);
    await check(el, '1', '2');
    expect(titles(toolbarNodes(el))).toContain('messageReader.markRead');
    expect((button(el, 'messageReader.star') as El).active).toBe(true);

    await check(el, '3');
    expect(titles(toolbarNodes(el))).toContain('messageReader.markUnread');
    expect((button(el, 'messageReader.star') as El).active).toBe(false);
  });

  it('archives the checked rows, and goes back to the list\'s own tools', async () => {
    const el = await folder('full');
    await check(el, '1', '3');
    button(el, 'messageReader.archive').click();
    await waitFor(() => writes.length > 0, 'the move');
    await settled(el);

    expect(writes[0]).toMatchObject({ url: '/mailboxes/INBOX/messages/move', body: { uids: ['1', '3'], to: 'Old' } });
    expect(el.messages.map((m: any) => m.UID)).toEqual(['2']);
    expect(titles(toolbarNodes(el))).toEqual(LIST_TOOLS);
  });

  it('moves and copies the checked rows to the folder picked', async () => {
    const el = await folder('full');
    await check(el, '1', '2');
    within(toolbarNodes(el), 'alps-folder-selector-popup')[0]
      .dispatchEvent(new CustomEvent('folder-selected', { detail: { folderName: 'Projects', isMove: false } }));
    await waitFor(() => writes.length > 0, 'the copy');
    expect(writes[0]).toMatchObject({ url: '/mailboxes/INBOX/messages/copy', body: { uids: ['1', '2'], to: 'Projects' } });
    expect(el.selectedKeys.size).toBe(2);
  });

  it('puts a tag on the checked rows, takes it off again, and takes off every tag', async () => {
    const el = await folder('full', 'INBOX', [['$label1', 'Stray'], ['$label1'], [SEEN]]);
    await check(el, '1', '2');
    const items = () => within(toolbarNodes(el), '.dropdown-item');
    expect(items()[0].classList.contains('active')).toBe(true);

    items()[1].click();
    await waitFor(() => writes.length === 1, 'the tag');
    expect(writes[0].body).toMatchObject({ uids: ['1', '2'], flags: ['$label2'], action: 'add' });
    await settled(el);

    items()[0].click();
    await waitFor(() => writes.length === 2, 'the tag coming off');
    expect(writes[1].body).toMatchObject({ uids: ['1', '2'], flags: ['$label1'], action: 'remove' });
    await settled(el);

    items().at(-1)!.click();
    await waitFor(() => writes.length === 3, 'every tag coming off');
    expect(writes[2].body.action).toBe('remove');
    expect([...writes[2].body.flags].sort()).toEqual(['$label2', 'Stray']);
  });

  it('leaves the other layouts\' list toolbar alone', async () => {
    for (const layoutMode of ['vertical', 'horizontal']) {
      const el = await folder(layoutMode);
      await check(el, '1', '2');
      expect(titles(toolbarNodes(el))).toEqual(LIST_TOOLS);
      cleanup();
    }
  });
});
