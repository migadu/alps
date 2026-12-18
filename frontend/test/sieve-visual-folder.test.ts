/**
 * The folder a filter rule files into is the one its picker shows.
 *
 * An action changed to another kind and back to "Move to folder" was left
 * without a folder. The picker has an entry for each folder and had none for
 * that, so it showed the first folder, which looked chosen: there was nothing
 * left to pick, and the rule was saved as `fileinto :create "";`. A rule saved
 * that way opened the same, and so did one filed into a folder that is no
 * longer in the list: under the first folder's name, which is not where its
 * mail went.
 *
 * The i18n store answers with the dictionary keys.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextProvider } from '@lit/context';
import { cleanup, flush, shadow, shadowAll, waitFor } from './helpers/dom';
import { i18nContext, type I18nStore } from '../src/store/i18n-store';
import { SieveCompiler, type FilterAction } from '../../plugins/managesieve/frontend/sieve-compiler';
import '../../plugins/managesieve/frontend/managesieve-page';

type El = HTMLElement & Record<string, any>;

const i18nStore = {
  t: (key: string) => key,
  getIntlLanguage: () => 'en',
  addEventListener: () => {},
  removeEventListener: () => {},
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A folder as the folder list names it. */
const folder = (name: string) => ({
  Attrs: [], Delim: 47, Mailbox: name, ChildInfo: null, OldName: '', Status: null, Metadata: null,
  Active: false, Total: 0, Unseen: 0, Subscribed: true,
});

/** Rules as the visual editor saved them: one for each list of actions. */
const savedRules = (...actionsOfEach: FilterAction[][]) => SieveCompiler.compile({
  rules: actionsOfEach.map((actions, index) => ({
    id: `r${index + 1}`,
    matchType: 'all',
    conditions: [{ field: 'From', operator: 'contains', value: '@' }],
    actions,
  })),
});

/** The script the server holds, and every script saved. */
let stored: string;
let puts: string[];

beforeEach(() => {
  stored = '';
  puts = [];
  vi.stubGlobal('fetch', vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url) === '/mailboxes/INBOX') return json(200, { Mailboxes: [folder('INBOX'), folder('Archive')] });
    if (String(url) !== '/managesieve/script') throw new Error(`unexpected request to ${String(url)}`);
    if ((init?.method ?? 'GET') === 'PUT') {
      puts.push(JSON.parse(String(init!.body)).content);
      return json(200, { message: 'ok' });
    }
    return json(200, { content: stored, extensions: ['fileinto', 'mailbox'] });
  }));
});

afterEach(() => {
  cleanup();
  // A rule left unsaved is kept for the page's next visit, within a session.
  window.dispatchEvent(new CustomEvent('session-cleared'));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const editor = (page: El) => shadow<El>(page, 'alps-visual-editor');
const button = (host: El) => shadow<HTMLButtonElement>(host, 'button');

/** Lets the page, the editor and every field in it draw what they now hold. */
async function settle(page: El) {
  await page.updateComplete;
  await editor(page).updateComplete;
  for (const field of shadowAll<El>(editor(page), 'alps-select, alps-input')) await field.updateComplete;
  await flush();
}

/** The Filters page, inside an i18n provider, once it holds the script and the folders. */
async function openFilters(): Promise<El> {
  const root = document.createElement('div');
  new ContextProvider(root, { context: i18nContext, initialValue: i18nStore as unknown as I18nStore });
  document.body.appendChild(root);
  const page = document.createElement('alps-managesieve-page') as El;
  root.appendChild(page);
  await page.updateComplete;
  await waitFor(() => !page.shadowRoot!.querySelector('alps-loader'), 'the script to be read');
  await waitFor(() => editor(page).folders.length === 2, 'the folders to be read');
  await settle(page);
  return page;
}

/** The selects of the fields named `label`, in the order the visual editor draws them. */
function selects(page: El, label: string): HTMLSelectElement[] {
  return shadowAll<El>(editor(page), `alps-select[label="${label}"]`).map(field => shadow<HTMLSelectElement>(field, 'select'));
}

/** Picks `value` in the first of those selects, as choosing it from the list does. */
async function pick(page: El, label: string, value: string) {
  const [field] = selects(page, label);
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  await settle(page);
}

/** The folder each folder picker shows: the text of its chosen entry, or none. */
function shownFolders(page: El): string[] {
  return selects(page, 'managesieve.visual.folder').map(picker => picker.options[picker.selectedIndex]?.text ?? '');
}

/** What the first folder picker offers to choose from. */
function offeredFolders(page: El): string[] {
  return [...selects(page, 'managesieve.visual.folder')[0].options].map(entry => entry.text);
}

/** Saves the rules, and answers with the actions of the script sent. */
async function saveAndReadActions(page: El): Promise<string[]> {
  button(shadow<El>(editor(page), 'alps-button[variant="primary"]')).click();
  await waitFor(() => puts.length === 1, 'the rules to be saved');
  return puts[0].split('\n').map(line => line.trim()).filter(line => /^(fileinto|redirect|discard|stop)\b/.test(line));
}

describe('the folder a filter rule files into', () => {
  it('is the one the picker shows after the action is changed to another kind and back', async () => {
    const page = await openFilters();
    button(shadow<El>(editor(page), 'alps-button[variant="normal"]')).click();
    await settle(page);

    await pick(page, 'managesieve.visual.action', 'redirect');
    await pick(page, 'managesieve.visual.action', 'fileinto');

    expect(shownFolders(page)).toEqual(['INBOX']);
    expect(await saveAndReadActions(page)).toEqual(['fileinto :create "INBOX";']);
  });

  it('is shown for a rule filed into a folder that is not in the list', async () => {
    stored = savedRules([{ type: 'fileinto', value: 'Gone' }]);
    const page = await openFilters();

    expect(shownFolders(page)).toEqual(['Gone']);
  });

  it('is shown as none for a rule saved without one', async () => {
    stored = savedRules([{ type: 'fileinto', value: '' }, { type: 'redirect', value: 'elsewhere@example.test' }]);
    const page = await openFilters();

    expect(shownFolders(page)).toEqual(['']);
  });

  it('is the one then picked for such a rule, which is offered no folder but the real ones after', async () => {
    stored = savedRules([{ type: 'fileinto', value: '' }, { type: 'redirect', value: 'elsewhere@example.test' }]);
    const page = await openFilters();

    await pick(page, 'managesieve.visual.folder', 'INBOX');

    expect(shownFolders(page)).toEqual(['INBOX']);
    expect(offeredFolders(page)).toEqual(['INBOX', 'Archive']);
    expect(await saveAndReadActions(page)).toEqual(['fileinto :create "INBOX";', 'redirect "elsewhere@example.test";']);
  });

  // The rules below one that is deleted are drawn in the fields of those
  // above them, whose pickers held other folders, on the list or not, and
  // other lists of them.
  it('is still the one shown for each rule once the rule above them is deleted', async () => {
    stored = savedRules(
      [{ type: 'fileinto', value: 'Archive' }],
      [{ type: 'fileinto', value: 'Gone' }],
      [{ type: 'fileinto', value: '' }],
      [{ type: 'fileinto', value: 'Lost' }],
      [{ type: 'fileinto', value: 'INBOX' }],
    );
    const page = await openFilters();
    expect(shownFolders(page)).toEqual(['Archive', 'Gone', '', 'Lost', 'INBOX']);

    button(shadowAll<El>(editor(page), '.rule-card alps-icon-btn[icon="x"]')[0]).click();
    await settle(page);

    expect(shownFolders(page)).toEqual(['Gone', '', 'Lost', 'INBOX']);
  });
});
