/**
 * An address book the server could not read.
 *
 * The list is read from every address book of the account. When one of them
 * fails, the server lists the rest and names the ones it left out, and the
 * page says so above the list: without it, the missing contacts read as gone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/carddav/frontend/contacts-page';
import { contactsService } from '../../plugins/carddav/frontend/contacts-service';
import { cleanup, flush, mount } from './helpers/dom';

type Page = HTMLElement & Record<string, any>;

const ANN = { path: '/book/ann.vcf', uid: 'uA', name: 'Ann Smith', categories: [] };

const i18nStore = {
  t: (key: string, params?: Record<string, unknown>) => params ? `${key} ${JSON.stringify(params)}` : key,
  getLanguage: () => 'en',
};

let unreadable: string[] | undefined;

beforeEach(() => {
  unreadable = undefined;
  vi.spyOn(contactsService, 'fetchContacts').mockImplementation(async () => ({
    contacts: [{ ...ANN }],
    ...(unreadable ? { unreadable_address_books: unreadable } : {}),
  }));
  history.replaceState(null, '', '#/contacts/all');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  history.replaceState(null, '', '#/');
});

async function settle(el: Page, ticks = 8): Promise<void> {
  for (let i = 0; i < ticks; i++) {
    await flush();
    await el.updateComplete;
  }
}

const warning = (page: Page) =>
  page.shadowRoot!.querySelector<HTMLElement>('.contact-list-pane alps-banner[variant="warning"]');

describe('a list read without one of the address books', () => {
  it('names the books left out above the contacts it has', async () => {
    unreadable = ['Shared', 'Team'];
    const page = await mount<Page>('contacts-page', { i18nStore });
    await settle(page);

    expect(page.contacts.map((c: any) => c.path)).toEqual([ANN.path]);
    expect(warning(page)?.textContent?.trim()).toBe('contacts.addressBooksUnreadable {"names":"Shared, Team"}');
  });

  it('drops the notice once every book is read again', async () => {
    unreadable = ['Shared'];
    const page = await mount<Page>('contacts-page', { i18nStore });
    await settle(page);
    expect(warning(page)).not.toBeNull();

    unreadable = undefined;
    await page.fetchContacts();
    await settle(page);

    expect(warning(page)).toBeNull();
  });

  it('shows no notice for a list every book answered', async () => {
    const page = await mount<Page>('contacts-page', { i18nStore });
    await settle(page);

    expect(warning(page)).toBeNull();
  });
});
