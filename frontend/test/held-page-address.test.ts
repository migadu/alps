/**
 * A page kept on screen under another page's address.
 *
 * While the next page's module loads, the shell keeps the page that is leaving
 * on screen (`app-root`'s page hold), and that page is still connected when the
 * address changes to the arriving page's. Read as its own, `#/calendar` named
 * no folder and no card: the mailbox went to the Inbox and dropped the open
 * message, and Contacts closed the card being read, and an edit with it.
 *
 * Each reader is driven directly, on an element that is never connected, as in
 * settings-overlay-pages.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/pages/mailbox-page';
import '../../plugins/carddav/frontend/contacts-page';

type Bag = Record<string, any>;
const page = (tag: string) => document.createElement(tag) as unknown as Bag;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
});

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '#/');
});

describe('the mailbox under another page\'s address', () => {
  it('keeps its folder, its message and its search', () => {
    history.replaceState(null, '', '#/calendar');
    const mailbox = page('mailbox-page');
    Object.assign(mailbox, { currentMailbox: 'Work', targetUid: '7', filterQuery: 'invoice' });
    mailbox.handleHashChange();
    expect(mailbox.currentMailbox).toBe('Work');
    expect(mailbox.targetUid).toBe('7');
    expect(mailbox.filterQuery).toBe('invoice');
  });

  it('still reads the app\'s root as the Inbox', () => {
    history.replaceState(null, '', '#/');
    const mailbox = page('mailbox-page');
    Object.assign(mailbox, { currentMailbox: 'Work', targetUid: '7' });
    mailbox.handleHashChange();
    expect(mailbox.currentMailbox).toBe('INBOX');
    expect(mailbox.targetUid).toBeNull();
  });

  it('still reads a folder of its own', () => {
    history.replaceState(null, '', '#/mailbox/Archive');
    const mailbox = page('mailbox-page');
    Object.assign(mailbox, { currentMailbox: 'Work' });
    mailbox.handleHashChange();
    expect(mailbox.currentMailbox).toBe('Archive');
  });
});

describe('Contacts under another page\'s address', () => {
  it('keeps the card it has open, and the edit with it', () => {
    history.replaceState(null, '', '#/calendar');
    const contacts = page('contacts-page');
    const card = { uid: 'urn:uuid:ada', path: '/ada.vcf' };
    Object.assign(contacts, { selectedContact: card, isEditing: true });
    contacts._handleHashChange();
    expect(contacts.selectedContact).toBe(card);
    expect(contacts.isEditing).toBe(true);
  });

  it('still closes the card for an address of its own that names none', () => {
    history.replaceState(null, '', '#/contacts/all');
    const contacts = page('contacts-page');
    Object.assign(contacts, { selectedContact: { uid: 'urn:uuid:ada', path: '/ada.vcf' }, isEditing: true });
    contacts._handleHashChange();
    expect(contacts.selectedContact).toBeNull();
    expect(contacts.isEditing).toBe(false);
  });
});
