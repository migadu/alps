import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, flush, mount, shadow } from './helpers/dom';
import { I18nStore } from '../src/store/i18n-store';
import '../src/components/settings-accounts';

type El = HTMLElement & Record<string, any>;

function makeStore(addAccount = vi.fn(async () => {})) {
  return Object.assign(new EventTarget(), {
    getAccounts: () => [],
    isLoading: () => false,
    isInitialized: () => true,
    fetchAccounts: vi.fn(),
    addAccount,
    removeAccount: vi.fn(),
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('settings-accounts link form', () => {
  it('offers second-factor setup before collecting passwords in a password-only session', async () => {
    const store = Object.assign(makeStore(), { linkRequires2FA: true });
    const el = await mount<El>('settings-accounts', {
      i18nStore: new I18nStore(),
      linkedAccountsStore: store,
    });
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('form')).toBeNull();
    expect(shadow(el, 'alps-banner').textContent).toContain('two-step verification');
    expect(shadow(el, 'a').getAttribute('href')).toBe('#/settings/webauthn');
    // Returning after adding a key in Settings refreshes the session's permission.
    expect(store.fetchAccounts).toHaveBeenCalled();
  });

  it('renders associated labels for all fields and focuses username on open', async () => {
    const el = await mount<El>('settings-accounts', {
      i18nStore: new I18nStore(),
      linkedAccountsStore: makeStore(),
    });
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;
    await flush();

    const username = shadow<HTMLInputElement>(el, '#link-account-username');
    const password = shadow<HTMLInputElement>(el, '#link-account-password');
    const displayName = shadow<HTMLInputElement>(el, '#link-account-display-name');

    expect(el.shadowRoot!.querySelector('label[for="link-account-username"]')?.textContent?.trim()).toBeTruthy();
    expect(el.shadowRoot!.querySelector('label[for="link-account-password"]')?.textContent?.trim()).toBeTruthy();
    expect(el.shadowRoot!.querySelector('label[for="link-account-display-name"]')?.textContent?.trim()).toBeTruthy();
    expect(shadow<HTMLInputElement>(el, '#link-account-current-password').required).toBe(true);
    expect(el.shadowRoot!.activeElement).toBe(username);
    expect(username.getAttribute('autocorrect')).toBe('off');
    expect(username.getAttribute('enterkeyhint')).toBe('next');
    expect(password.getAttribute('enterkeyhint')).toBe('next');
    expect(displayName.getAttribute('enterkeyhint')).toBe('done');
  });

  it('reads FormData values without input events and keeps submit busy instead of disabled', async () => {
    let finish!: () => void;
    const addAccount = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const el = await mount<El>('settings-accounts', {
      i18nStore: new I18nStore(),
      linkedAccountsStore: makeStore(addAccount),
    });
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;

    const form = shadow<HTMLFormElement>(el, 'form');
    const username = shadow<HTMLInputElement>(el, '#link-account-username');
    const password = shadow<HTMLInputElement>(el, '#link-account-password');
    username.value = 'other@example.test';
    password.value = 'secret';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(addAccount).not.toHaveBeenCalled();
    shadow<HTMLInputElement>(el, '#link-account-current-password').value = 'owner-secret';

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await el.updateComplete;

    expect(addAccount).toHaveBeenCalledExactlyOnceWith('other@example.test', 'secret', 'owner-secret', '');
    const submit = shadow<El>(el, 'alps-button[type="submit"]');
    const cancel = shadow<El>(el, 'alps-button[variant="text"]');
    const toggle = shadow<El>(el, 'alps-icon-btn');
    expect(submit.busy).toBe(true);
    expect(submit.disabled).toBe(false);
    expect(cancel.disabled).toBe(true);
    expect(toggle.disabled).toBe(true);

    finish();
    await flush();
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('form')).toBeNull();
  });

  // No account signs in with whitespace in its name, and the server refuses
  // one. The form leaves the name as typed and says what is wrong with it.
  it.each([
    ['a space inside it', 'other @example.test'],
    ['two addresses', 'other@example.test more@example.test'],
  ])('does not link a name with whitespace in it, and says why: %s', async (_what, name) => {
    const addAccount = vi.fn(async () => {});
    const i18nStore = new I18nStore();
    const el = await mount<El>('settings-accounts', { i18nStore, linkedAccountsStore: makeStore(addAccount) });
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;

    shadow<HTMLInputElement>(el, '#link-account-username').value = name;
    shadow<HTMLInputElement>(el, '#link-account-password').value = 'secret';
    shadow<HTMLInputElement>(el, '#link-account-current-password').value = 'owner-secret';
    shadow<HTMLFormElement>(el, 'form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    await el.updateComplete;

    expect(addAccount).not.toHaveBeenCalled();
    // In words, not the key a dictionary without the message would show.
    const said = shadow(el, '[role="alert"]').textContent ?? '';
    expect(said).toContain(i18nStore.t('login.addressHasSpaces'));
    expect(said).not.toContain('addressHasSpaces');
    expect(shadow<HTMLInputElement>(el, '#link-account-username').value).toBe(name);
  });

  it.each([
    ['a space after it', 'other@example.test '],
    ['a space before it', ' other@example.test'],
    ['a tab', 'other@example.test\t'],
    ['a next line', 'other@example.test\u0085'],
  ])('links a name with whitespace around it without it: %s', async (_what, name) => {
    const addAccount = vi.fn(async () => {});
    const el = await mount<El>('settings-accounts', { i18nStore: new I18nStore(), linkedAccountsStore: makeStore(addAccount) });
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;

    shadow<HTMLInputElement>(el, '#link-account-username').value = name;
    shadow<HTMLInputElement>(el, '#link-account-password').value = 'secret';
    shadow<HTMLInputElement>(el, '#link-account-current-password').value = 'owner-secret';
    shadow<HTMLFormElement>(el, 'form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    expect(addAccount).toHaveBeenCalledWith('other@example.test', 'secret', 'owner-secret', '');
  });

  it('says the same when it is the server that refuses the name', async () => {
    const addAccount = vi.fn(async () => { throw new Error('invalid_login_name'); });
    const i18nStore = new I18nStore();
    const el = await mount<El>('settings-accounts', { i18nStore, linkedAccountsStore: makeStore(addAccount) });
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;

    shadow<HTMLInputElement>(el, '#link-account-username').value = 'other@example.test';
    shadow<HTMLInputElement>(el, '#link-account-password').value = 'secret';
    shadow<HTMLInputElement>(el, '#link-account-current-password').value = 'owner-secret';
    shadow<HTMLFormElement>(el, 'form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    await el.updateComplete;

    const said = shadow(el, '[role="alert"]').textContent ?? '';
    expect(said).toContain(i18nStore.t('login.addressHasSpaces'));
    expect(said).not.toContain('invalid_login_name');
  });

  it('syncs aria-invalid on invalid/input, clears whitespace-only username, and clears error on cancel', async () => {
    const addAccount = vi.fn(async () => { throw new Error('Bad credentials'); });
    const el = await mount<El>('settings-accounts', {
      i18nStore: new I18nStore(),
      linkedAccountsStore: makeStore(addAccount),
    });
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;

    const username = shadow<HTMLInputElement>(el, '#link-account-username');
    const password = shadow<HTMLInputElement>(el, '#link-account-password');
    expect(username.getAttribute('aria-invalid')).toBe('false');

    username.value = '   ';
    username.dispatchEvent(new Event('invalid'));
    expect(username.value).toBe('');
    expect(username.getAttribute('aria-invalid')).toBe('true');

    username.value = 'user@example.test';
    username.dispatchEvent(new Event('input'));
    expect(username.getAttribute('aria-invalid')).toBe('false');

    password.value = 'wrong';
    shadow<HTMLInputElement>(el, '#link-account-current-password').value = 'owner-secret';
    shadow<HTMLFormElement>(el, 'form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    await el.updateComplete;
    expect(shadow(el, '[role="alert"]').textContent).toContain('Bad credentials');

    shadow<HTMLElement>(el, 'alps-button[variant="text"]').click();
    await el.updateComplete;
    shadow<HTMLElement>(el, 'alps-button').click();
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('[role="alert"]')).toBeNull();
    expect(shadow<HTMLInputElement>(el, '#link-account-username').value).toBe('');
    expect(shadow<HTMLInputElement>(el, '#link-account-password').value).toBe('');
    expect(shadow<HTMLInputElement>(el, '#link-account-current-password').value).toBe('');
  });
});
