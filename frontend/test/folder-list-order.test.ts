/**
 * The folder order chosen with the Order menu.
 *
 * It is kept with the account's settings as `customMailboxOrder`, in a record
 * that must fit in one METADATA entry, and the server refuses an order past its
 * caps. A reorder writes the order of the folders listed now, each once: a
 * name kept for every folder ever ordered, the ones since deleted or renamed
 * too, only grew.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/components/folder-list';
import { cleanup, click, flush, mount, shadowAll } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string) => key,
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
});
const composeStore = Object.assign(new EventTarget(), { getState: () => ({}) });

/** As much of the settings store as the sidebar uses, keeping every order written. */
function settings(customMailboxOrder: string[]) {
  const store = Object.assign(new EventTarget(), {
    state: { customMailboxOrder, unsubscribedFolders: [] as string[] },
    recordRead: true,
    saved: [] as string[][],
    getState: () => store.state,
    updateSettings: async (updates: Record<string, any>) => {
      store.state = { ...store.state, ...updates };
      if (updates.customMailboxOrder) store.saved.push(updates.customMailboxOrder);
      store.dispatchEvent(new CustomEvent('change'));
    },
  });
  return store;
}

const mb = (Name: string, attrs: string[] = []) => ({ Name, Attrs: attrs, Delimiter: '/', Subscribed: true });
const SPECIAL = [mb('INBOX'), mb('Sent', ['\\Sent']), mb('Trash', ['\\Trash'])];

async function sidebar(mailboxes: unknown[], store: ReturnType<typeof settings>, props: Record<string, unknown> = {}): Promise<El> {
  const el = await mount<El>('alps-folder-list', {
    i18nStore, settingsStore: store, composeStore, mailboxes, currentMailbox: 'INBOX', ...props,
  });
  await flush();
  return el;
}

/** The rows of the user's own folders, below the special ones, by caption. */
const ordered = (el: El) => shadowAll(el, '.folder-item').map(row => row.getAttribute('title') ?? '').slice(SPECIAL.length);
const menuItem = (el: El, caption: string, key: string) => {
  const row = shadowAll(el, '.folder-item').find(r => r.getAttribute('title') === caption);
  expect(row, `no row captioned ${caption}`).toBeTruthy();
  const found = Array.from(row!.querySelectorAll<HTMLButtonElement>('.dropdown-item'))
    .find(b => b.textContent?.includes(key));
  expect(found, `no ${key} in the menu of ${caption}`).toBeTruthy();
  return found!;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a reorder', () => {
  it('writes the order of the folders listed now, without the ones deleted or renamed since', async () => {
    const store = settings(['Gone', 'Zeta', 'Old name', 'Work', 'Work/Gone too', 'Work/B', 'Work/A']);
    const el = await sidebar(
      [...SPECIAL, mb('Home'), mb('Work'), mb('Work/A'), mb('Work/B'), mb('Zeta')],
      store,
      { expandedFolders: new Set(['Work']) },
    );
    expect(ordered(el)).toEqual(['Zeta', 'Work', 'B', 'A', 'Home']);

    await click(menuItem(el, 'Home', 'folderList.moveToTop'), el);
    expect(store.saved).toEqual([['Work/B', 'Work/A', 'Home', 'Zeta', 'Work']]);
    expect(ordered(el)).toEqual(['Home', 'Zeta', 'Work', 'B', 'A']);
  });

  it('writes each folder once, from an order that held one twice', async () => {
    const store = settings(['Work/B', 'Zeta', 'Work/B', 'Work', 'Work/A']);
    const el = await sidebar([...SPECIAL, mb('Work'), mb('Work/A'), mb('Work/B'), mb('Zeta')], store);

    await click(menuItem(el, 'Work', 'folderList.moveUp'), el);
    expect(store.saved).toEqual([['Work/B', 'Work/A', 'Work', 'Zeta']]);
  });
});

/**
 * A folder list the server says is short of a namespace (`MailboxesUnlisted`,
 * the prefixes of those it would not list this time): a mail server may refuse
 * to list a namespace of other people's folders, and the user's own are still
 * a list. The order's names under those prefixes may be such folders, and keep
 * their places, as far as the caps leave room after the folders listed. The
 * user's own folders are all listed, so a name of theirs the list does not
 * hold is gone, and is dropped as from a whole list, however long the server
 * goes on refusing.
 */
describe('a reorder in a folder list short of a namespace', () => {
  it('keeps the places of the folders the list leaves out', async () => {
    const store = settings(['Shared/Team/Zed', 'Shared/Team/Alpha', 'Zeta', 'Home']);
    const el = await sidebar([...SPECIAL, mb('Home'), mb('Zeta')], store, { unlistedNamespaces: ['Shared/'] });

    await click(menuItem(el, 'Home', 'folderList.moveToTop'), el);
    expect(store.saved).toEqual([['Shared/Team/Zed', 'Shared/Team/Alpha', 'Home', 'Zeta']]);
  });

  it('drops the user\'s own folders the list does not hold, and the other namespaces\'', async () => {
    const store = settings(['Shared/Team/Zed', 'Gone', 'Other Users/bob/Gone', 'Zeta', 'Work/Gone too', 'Public/Notes', 'Home']);
    const el = await sidebar([...SPECIAL, mb('Home'), mb('Zeta')], store, { unlistedNamespaces: ['Shared/', 'Public/'] });

    await click(menuItem(el, 'Home', 'folderList.moveToTop'), el);
    expect(store.saved).toEqual([['Shared/Team/Zed', 'Public/Notes', 'Home', 'Zeta']]);
  });

  it('keeps as many of them as the caps leave room for, in order', async () => {
    // As maxMailboxOrder and maxMailboxOrderBytes in the server's settings check.
    const unlisted = Array.from({ length: 500 }, (_, i) => `Shared/${i}`);
    const many = settings([...unlisted, 'Zeta', 'Home']);
    const el = await sidebar([...SPECIAL, mb('Home'), mb('Zeta')], many, { unlistedNamespaces: ['Shared/'] });
    await click(menuItem(el, 'Home', 'folderList.moveToTop'), el);
    expect(many.saved).toEqual([[...unlisted.slice(0, 498), 'Home', 'Zeta']]);
    cleanup();

    const long = Array.from({ length: 30 }, (_, i) => `Shared/${String(i).padStart(2, '0')}${'x'.repeat(991)}`);
    const large = settings([...long, 'Zeta', 'Home']);
    const again = await sidebar([...SPECIAL, mb('Home'), mb('Zeta')], large, { unlistedNamespaces: ['Shared/'] });
    await click(menuItem(again, 'Home', 'folderList.moveToTop'), again);
    // 20 KiB less Home and Zeta's 8 bytes holds 20 of the 1,000-byte names.
    expect(large.saved).toEqual([[...long.slice(0, 20), 'Home', 'Zeta']]);
  });

  it('keeps no more of them than the server stores once it writes them as JSON', async () => {
    // As maxStoredMailboxOrderBytes: Go's json.Marshal writes each & as
    // \u0026, so these 50-byte names take 252 bytes with their quotes, and
    // 253 with a comma. The brackets, and Home and Zeta with their quotes
    // and commas, take 15 of the 21,981 bytes, which leaves room for 86.
    const escaped = Array.from({ length: 100 }, (_, i) => `Shared/${String(i).padStart(3, '0')}${'&'.repeat(40)}`);
    const store = settings([...escaped, 'Zeta', 'Home']);
    const el = await sidebar([...SPECIAL, mb('Home'), mb('Zeta')], store, { unlistedNamespaces: ['Shared/'] });
    await click(menuItem(el, 'Home', 'folderList.moveToTop'), el);
    expect(store.saved).toEqual([[...escaped.slice(0, 86), 'Home', 'Zeta']]);
  });
});
