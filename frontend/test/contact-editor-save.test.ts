/**
 * The contact editor writes nothing until Save, as the task panel does.
 *
 * Add Contact opens an empty form under a "New Contact" heading, which the
 * list shows nothing for until Save creates the card. Save writes the form
 * and ends the edit once the server has it; Cancel ends it with nothing
 * written. Anything that would leave a form holding changes asks first:
 * Cancel, the phone's back arrow, another card, Add Contact and an address
 * reached by Back or Forward. Kept, the edit stays as typed, and the address
 * goes back to the edit's.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextProvider } from '@lit/context';
import { i18nContext, type I18nStore } from '../src/store/i18n-store';
import '../../plugins/carddav/frontend/contacts-page';
import '../../plugins/carddav/frontend/contact-view';
import { contactsService } from '../../plugins/carddav/frontend/contacts-service';
import { HttpStatusError } from '../src/utils/fetch-utils';
import { cleanup, flush, installDialogSupport, record, waitFor } from './helpers/dom';
import { anyEditKept } from '../src/utils/kept-edits';

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key, getLanguage: () => 'en', addEventListener() {}, removeEventListener() {} };
const grace = { path: '/book/grace.vcf', uid: 'uG', name: 'Grace Hopper', email: 'grace@example.test', etag: 'v1', categories: [] };
const ada = { path: '/book/ada.vcf', uid: 'uA', name: 'Ada Lovelace', email: 'ada@example.test', etag: 'a1', categories: [] };

beforeAll(() => {
  installDialogSupport();
});

beforeEach(() => {
  vi.spyOn(contactsService, 'fetchContacts').mockResolvedValue({ contacts: [grace, ada] } as any);
  vi.spyOn(contactsService, 'fetchContact').mockImplementation(async (path: string) => ({ ...(path === ada.path ? ada : grace) }) as any);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  history.replaceState(null, '', '#/contacts/all');
});

afterEach(() => {
  cleanup();
  // A page taken away with an edit open keeps it, as a page shown again
  // later does; the session's end lets it go, as signing out does.
  window.dispatchEvent(new Event('session-cleared'));
  vi.restoreAllMocks();
  history.replaceState(null, '', '#/');
});

// The page fades its first-load spinner on a timer that outlives it.
afterAll(() => new Promise<void>((resolve) => setTimeout(resolve, 150)));

async function settle(el: El, ticks = 8): Promise<void> {
  for (let i = 0; i < ticks; i++) {
    await flush();
    await el.updateComplete;
  }
}

async function contactsPage(): Promise<El> {
  // The page's own components take their labels from the context.
  const root = document.createElement('div');
  new ContextProvider(root, { context: i18nContext, initialValue: i18nStore as unknown as I18nStore });
  document.body.appendChild(root);
  const el = document.createElement('contacts-page') as El;
  root.appendChild(el);
  await settle(el);
  return el;
}

function view(el: El): El {
  return el.shadowRoot!.querySelector('alps-contact-view') as El;
}

function inView<T extends Element = El>(el: El, selector: string): T | null {
  return view(el).shadowRoot!.querySelector<T>(selector);
}

/** The editor's field with this placeholder, as the user sees it. */
async function field(el: El, placeholder: string): Promise<HTMLInputElement> {
  await view(el).updateComplete;
  const host = Array.from(view(el).shadowRoot!.querySelectorAll('alps-input')).find((f) => (f as El).placeholder === placeholder) as El;
  await host.updateComplete;
  return host.shadowRoot!.querySelector('input')!;
}

async function type(el: El, placeholder: string, value: string): Promise<void> {
  const input = await field(el, placeholder);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await settle(el);
}

async function press(el: El, selector: string): Promise<void> {
  await view(el).updateComplete;
  inView<HTMLElement>(el, selector)!.click();
  await settle(el);
}

/** The open card, opened and put in the editor as the user does. */
async function editGrace(el: El): Promise<void> {
  await el.selectContact(el.contacts.find((c: any) => c.path === grace.path), false);
  await settle(el);
  await press(el, '.edit-btn');
}

/** Answers the "Discard changes?" question, once it is asked. */
async function answer(el: El, discard: boolean): Promise<void> {
  await waitFor(() => !!inView(el, 'ui-confirm.discard'), 'the question');
  inView(el, 'ui-confirm.discard')!.dispatchEvent(new CustomEvent(discard ? 'confirm' : 'cancel'));
  await settle(el);
}

describe('a new contact', () => {
  it('opens as an empty form under its own heading, in its name, with nothing in the list', async () => {
    const el = await contactsPage();
    await el.handleCreateNew();
    await settle(el);

    expect(inView(el, '.heading')?.textContent).toBe('contacts.newContact');
    expect((await field(el, 'contacts.name')).value).toBe('');
    const name = inView<El>(el, '.edit-form alps-input')!;
    await waitFor(() => name.shadowRoot?.activeElement?.localName === 'input', 'the name focused');
    // The toolbar's gestures are for a stored card, and wait for the edit to end.
    expect(inView(el, '.edit-btn')).toBeNull();
    expect(inView(el, 'alps-icon-btn[icon="trash"]')).toBeNull();
    // Nothing to delete yet.
    expect(inView(el, 'alps-button.delete')).toBeNull();
    expect(el.contacts.map((c: any) => c.path)).toEqual([grace.path, ada.path]);
  });

  it('says beside the name why Save keeps it while nothing is typed, until anything is', async () => {
    const create = vi.spyOn(contactsService, 'createContact');
    const el = await contactsPage();
    await el.handleCreateNew();
    await settle(el);
    const name = inView<El>(el, '.edit-form alps-input')!;
    expect([inView<El>(el, 'alps-button.save')!.disabled, name.errorMessage]).toEqual([false, undefined]);

    await press(el, 'alps-button.save');
    expect([create.mock.calls.length, el.isEditing, name.errorMessage]).toEqual([0, true, 'contacts.nothingToSave']);
    expect(name.shadowRoot!.activeElement?.localName).toBe('input');

    // An email typed counts as much as a name.
    await type(el, 'contacts.email', 'katherine@example.test');
    expect(name.errorMessage).toBeUndefined();
  });

  it('keeps the focus on Save while it saves, and takes no second press', async () => {
    let finish!: (answer: any) => void;
    const create = vi.spyOn(contactsService, 'createContact').mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const el = await contactsPage();
    await el.handleCreateNew();
    await settle(el);
    await type(el, 'contacts.name', 'Katherine Johnson');
    const save = inView<El>(el, 'alps-button.save')!;
    const button = save.shadowRoot!.querySelector('button')!;
    button.focus();
    save.click();
    await settle(el);
    expect([save.busy, button.disabled, button.getAttribute('aria-disabled')]).toEqual([true, false, 'true']);
    expect(save.shadowRoot!.activeElement).toBe(button);
    save.click();
    expect(create).toHaveBeenCalledTimes(1);

    finish({ ok: 'true', path: '/book/new.vcf', etag: 'n1' });
    await waitFor(() => !el.isEditing, 'the save');
  });

  it('is created by Save, which ends the edit and shows it in the list', async () => {
    const create = vi.spyOn(contactsService, 'createContact').mockResolvedValue({ ok: 'true', path: '/book/new.vcf', etag: 'n1' });
    const el = await contactsPage();
    await el.handleCreateNew();
    await settle(el);
    await type(el, 'contacts.name', 'Katherine Johnson');
    expect(create).not.toHaveBeenCalled();

    await press(el, 'alps-button.save');
    await waitFor(() => !el.isEditing, 'the edit to end');

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).toMatchObject({ name: 'Katherine Johnson', allow_duplicate: true });
    expect(el.selectedContact).toMatchObject({ path: '/book/new.vcf', name: 'Katherine Johnson', etag: 'n1' });
    expect(el.contacts[0]).toMatchObject({ path: '/book/new.vcf' });
  });

  it('creates the contact it was asked to, whoever else has its address', async () => {
    const create = vi.spyOn(contactsService, 'createContact').mockResolvedValue({ ok: 'true', path: '/book/new.vcf', etag: 'v1' });
    const el = await contactsPage();
    await el.handleCreateNew();
    await settle(el);
    await type(el, 'contacts.email', 'ada@example.test');
    await press(el, 'alps-button.save');
    await waitFor(() => create.mock.calls.length === 1, 'the create', 2000);

    expect(create.mock.calls[0][0]).toMatchObject({ allow_duplicate: true });
  });

  it('closes on Cancel with nothing asked when nothing was typed', async () => {
    const el = await contactsPage();
    await el.handleCreateNew();
    await settle(el);
    await press(el, 'alps-button.cancel');

    expect(inView(el, 'ui-confirm.discard')).toBeNull();
    expect(el.isEditing).toBe(false);
    expect(el.selectedContact).toBeNull();
  });
});

describe('an edit', () => {
  it('shows its heading and Cancel and Save alone, and the bin, star and pen once it ends', async () => {
    const el = await contactsPage();
    await editGrace(el);

    expect(inView(el, '.heading')?.textContent).toBe('contacts.editContact');
    expect(inView(el, '.edit-btn')).toBeNull();
    // The bin deletes a contact while it is read; the editor has no Delete.
    expect([...inView(el, '[slot="footer"]')!.querySelectorAll('alps-button')].map(button => button.className)).toEqual(['cancel', 'save']);

    await press(el, 'alps-button.cancel');
    expect(el.isEditing).toBe(false);
    expect(inView(el, '.heading')).toBeNull();
    expect(inView(el, '.edit-btn')).not.toBeNull();
    expect(inView(el, 'alps-icon-btn[icon="trash"]')).not.toBeNull();
  });

  it('holds automatic reloads back while it is unsaved, the page away included, until it is saved', async () => {
    vi.spyOn(contactsService, 'updateContact').mockResolvedValue({ ok: 'true', path: grace.path, etag: 'v2' });
    const el = await contactsPage();
    await editGrace(el);
    expect(anyEditKept()).toBe(false);
    await type(el, 'contacts.nickname', 'Amazing Grace');
    expect(anyEditKept()).toBe(true);

    // Another page in its place: the page keeps the edit for its next visit.
    const parent = el.parentNode!;
    el.remove();
    expect(anyEditKept()).toBe(true);
    parent.appendChild(el);
    await settle(el);
    expect([el.isEditing, anyEditKept()]).toEqual([true, true]);

    await press(el, 'alps-button.save');
    await waitFor(() => !el.isEditing, 'the save');
    expect(anyEditKept()).toBe(false);
  });

  it('starts in the name, and hands the focus to the pen when it ends with the focus in it', async () => {
    const el = await contactsPage();
    await editGrace(el);
    const name = inView<El>(el, '.edit-form alps-input')!;
    await waitFor(() => name.shadowRoot?.activeElement?.localName === 'input', 'the name focused');
    await press(el, 'alps-button.cancel');
    const pen = inView<El>(el, '.edit-btn')!;
    await waitFor(() => pen.shadowRoot?.activeElement?.localName === 'button', 'the pen focused');

    // Not when the focus has gone elsewhere, to the list say.
    await press(el, '.edit-btn');
    await waitFor(() => el.isEditing, 'the edit');
    const list = document.body.appendChild(document.createElement('button'));
    list.focus();
    await press(el, 'alps-button.cancel');
    await settle(el);
    expect(document.activeElement).toBe(list);
    list.remove();
  });

  it('writes nothing on Save when nothing changed, and ends', async () => {
    const update = vi.spyOn(contactsService, 'updateContact');
    const el = await contactsPage();
    await editGrace(el);
    await press(el, 'alps-button.save');

    expect(update).not.toHaveBeenCalled();
    expect(el.isEditing).toBe(false);
  });

  it('keeps the form as typed when the save is refused', async () => {
    vi.spyOn(contactsService, 'updateContact').mockRejectedValue(new HttpStatusError(400, 'invalid'));
    const toasts = record<CustomEvent>(window, 'show-toast');
    const el = await contactsPage();
    await editGrace(el);
    await type(el, 'contacts.nickname', 'Amazing Grace');
    await press(el, 'alps-button.save');
    await waitFor(() => toasts.length > 0, 'the failure');

    expect(toasts[0].detail.message).toBe('contacts.saveFailed');
    expect(el.isEditing).toBe(true);
    expect((await field(el, 'contacts.nickname')).value).toBe('Amazing Grace');
  });

  it('asks before Cancel discards a change, and keeps editing when told to', async () => {
    const update = vi.spyOn(contactsService, 'updateContact');
    const el = await contactsPage();
    await editGrace(el);
    await type(el, 'contacts.nickname', 'Amazing Grace');

    inView<HTMLElement>(el, 'alps-button.cancel')!.click();
    await waitFor(() => !!inView(el, 'ui-confirm.discard'), 'the question');
    const ask = inView<El>(el, 'ui-confirm.discard')!;
    expect([ask.getAttribute('heading'), ask.confirmText, ask.cancelText]).toEqual(['contacts.discardTitle', 'contacts.discard', 'contacts.keepEditing']);
    await answer(el, false);
    expect(el.isEditing).toBe(true);
    expect((await field(el, 'contacts.nickname')).value).toBe('Amazing Grace');

    inView<HTMLElement>(el, 'alps-button.cancel')!.click();
    await answer(el, true);
    expect(el.isEditing).toBe(false);
    expect(el.selectedContact.path).toBe(grace.path);
    expect(update).not.toHaveBeenCalled();
  });

  it('does not ask when a field is typed into and emptied again, or a row added and left empty', async () => {
    const el = await contactsPage();
    await editGrace(el);
    await type(el, 'contacts.nickname', 'G');
    await type(el, 'contacts.nickname', '');
    await press(el, '.add-field-btn');
    await press(el, 'alps-button.cancel');

    expect(inView(el, 'ui-confirm.discard')).toBeNull();
    expect(el.isEditing).toBe(false);
  });

  it('asks before the phone\'s back arrow leaves it, and then leaves the card', async () => {
    const el = await contactsPage();
    el.isMobile = true;
    await editGrace(el);
    await type(el, 'contacts.nickname', 'Amazing Grace');

    inView(el, 'alps-detail-panel')!.dispatchEvent(new CustomEvent('panel-back'));
    await answer(el, true);
    expect([el.isEditing, el.selectedContact?.path]).toEqual([false, grace.path]);

    inView(el, 'alps-detail-panel')!.dispatchEvent(new CustomEvent('panel-back'));
    await settle(el);
    expect(el.selectedContact).toBeNull();
  });

  it('asks before another card opens, and stays on the edit when kept', async () => {
    const el = await contactsPage();
    await editGrace(el);
    await type(el, 'contacts.nickname', 'Amazing Grace');

    void el.selectContact(el.contacts.find((c: any) => c.path === ada.path));
    await answer(el, false);
    expect([el.isEditing, el.selectedContact.path, window.location.hash]).toEqual([true, grace.path, '#/contacts/all']);

    void el.selectContact(el.contacts.find((c: any) => c.path === ada.path));
    await answer(el, true);
    await waitFor(() => el.selectedContact?.path === ada.path, 'the other card');
    expect(el.isEditing).toBe(false);
    expect(window.location.hash).toBe('#/contacts/all/uA');
  });

  it('asks before Add Contact replaces it', async () => {
    const el = await contactsPage();
    await editGrace(el);
    await type(el, 'contacts.nickname', 'Amazing Grace');

    void el.handleCreateNew();
    await answer(el, false);
    expect(el.selectedContact.path).toBe(grace.path);

    void el.handleCreateNew();
    await answer(el, true);
    expect(el.selectedContact.isTemporary).toBe(true);
    expect(inView(el, '.heading')?.textContent).toBe('contacts.newContact');
    expect((await field(el, 'contacts.nickname')).value).toBe('');
  });

  it('asks before an address reached by Back leaves it, and puts the edit\'s address back when kept', async () => {
    history.replaceState(null, '', '#/contacts/all/uG');
    const el = await contactsPage();
    await settle(el);
    expect(el.selectedContact?.path).toBe(grace.path);
    await press(el, '.edit-btn');
    await type(el, 'contacts.nickname', 'Amazing Grace');

    history.replaceState(null, '', '#/contacts/all');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await answer(el, false);
    expect([el.isEditing, el.selectedContact.path, window.location.hash]).toEqual([true, grace.path, '#/contacts/all/uG']);

    history.replaceState(null, '', '#/contacts/all');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await answer(el, true);
    expect(el.isEditing).toBe(false);
    expect(el.selectedContact).toBeNull();
  });
});

describe('closing the card', () => {
  const escape = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

  it('has no close button, read or edited: Cancel leaves the editor for the card, which stays', async () => {
    const el = await contactsPage();
    await editGrace(el);
    expect(inView(el, '.close-btn')).toBeNull();
    await press(el, '.cancel');
    expect([el.isEditing, el.selectedContact?.path]).toEqual([false, grace.path]);
    expect(inView(el, '.close-btn')).toBeNull();
  });

  it('steps back on Escape: from an edit to the card, asking first, from the card to the list, and closes a new contact at once', async () => {
    const el = await contactsPage();
    await editGrace(el);
    await type(el, 'contacts.nickname', 'Amazing Grace');
    escape();
    await answer(el, false);
    expect([el.isEditing, el.selectedContact?.path]).toEqual([true, grace.path]);
    escape();
    await answer(el, true);
    await waitFor(() => !el.isEditing, 'the edit left');
    expect(el.selectedContact?.path).toBe(grace.path);
    escape();
    await waitFor(() => el.selectedContact === null, 'the card closed');
    expect(window.location.hash).toBe('#/contacts/all');

    await el.handleCreateNew();
    await settle(el);
    escape();
    await waitFor(() => el.selectedContact === null, 'the new contact closed');
    expect(el.isEditing).toBe(false);
  });

  it('leaves ticked contacts alone on Escape', async () => {
    const el = await contactsPage();
    await el.selectContact(el.contacts.find((c: any) => c.path === grace.path), false);
    el.selectedContacts = new Set([ada.path]);
    await settle(el);
    escape();
    await settle(el);
    expect(el.selectedContact?.path).toBe(grace.path);
  });
});
