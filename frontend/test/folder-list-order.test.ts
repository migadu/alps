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
