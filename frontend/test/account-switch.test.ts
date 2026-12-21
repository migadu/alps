/**
 * Switching to a linked account from the user menu.
 *
 * With a second factor to give, the page stays up until it is given, so
 * nothing the old account's reads bring back in the meantime may be kept for
 * the new one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/components/user-profile-menu';
import { ComposeStore } from '../src/store/compose-store';
import { LinkedAccountsStore } from '../src/store/linked-accounts-store';
import { MessageCache } from '../src/utils/message-cache';

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = '';
  vi.restoreAllMocks();
});

describe('a switch that asks for a second factor', () => {
  it('stops a body still being read for the old account from being cached', async () => {
    const menu = document.createElement('user-profile-menu') as HTMLElement & Record<string, any>;
    menu.linkedAccountsStore = { switchAccount: vi.fn(async () => ({ requires_2fa: true })) };
    menu.i18nStore = { t: (key: string) => key };
    const generation = MessageCache.generation();

    await menu._handleSwitchAccount('grace@example.com');

    expect(window.location.hash).toBe('#/login/webauthn');
    expect(sessionStorage.getItem('pending_2fa_is_switch')).toBe('1');
    // What a reader of the old account checks before it writes a body.
    expect(MessageCache.generation()).not.toBe(generation);
  });

  it('goes straight to the code when the server says the code comes next', async () => {
    const menu = document.createElement('user-profile-menu') as HTMLElement & Record<string, any>;
    menu.linkedAccountsStore = { switchAccount: vi.fn(async () => ({ requires_2fa: true, second_factor: 'totp' })) };
    menu.i18nStore = { t: (key: string) => key };

    await menu._handleSwitchAccount('grace@example.com');

    expect(window.location.hash).toBe('#/login/totp');
    expect(sessionStorage.getItem('pending_2fa_is_switch')).toBe('1');
  });

  it('forgets the old account so returning to it restores its local drafts', async () => {
    localStorage.setItem('alps_active_user', 'alice@example.com');
    const drafts = new ComposeStore();
    drafts.openComposer({ to: ['ada@example.com'], subject: 'Saved', text: 'Draft body', format: 'text' });
    drafts.persistNow();
    const menu = document.createElement('user-profile-menu') as HTMLElement & Record<string, any>;
    menu.composeStore = drafts;
    menu.linkedAccountsStore = { switchAccount: vi.fn(async () => ({ requires_2fa: true })) };
    menu.i18nStore = { t: (key: string) => key };

    try {
      await menu._handleSwitchAccount('bob@example.com');

      expect(drafts.account).toBeNull();
      expect(drafts.getState().activeComposers).toEqual([]);
      expect(JSON.parse(localStorage.getItem('alps_compose_drafts_alice@example.com')!)[0].subject).toBe('Saved');

      window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: 'alice@example.com' } }));
      expect(drafts.account).toBe('alice@example.com');
      expect(drafts.getState().activeComposers.map(c => c.subject)).toEqual(['Saved']);
    } finally {
      window.dispatchEvent(new CustomEvent('session-cleared'));
    }
  });
});

describe('a switch that reloads the page', () => {
  it('keeps the overlay and switchingAccount active until reload finishes', async () => {
    const origLocation = window.location;
    const reload = vi.fn();
    delete (window as any).location;
    (window as any).location = { ...origLocation, href: 'http://localhost/#/mailbox/INBOX', hash: '#/mailbox/INBOX', reload };
    try {
      vi.useFakeTimers();
      const menu = document.createElement('user-profile-menu') as HTMLElement & Record<string, any>;
      const drafts = { switchingAccount: false, getState: () => ({ activeComposers: [] }), persistNow: () => true, clearAllComposers: vi.fn() };
      menu.composeStore = drafts;
      menu.linkedAccountsStore = { switchAccount: vi.fn(async () => ({ success: true })) };
      menu.i18nStore = { t: (key: string) => key };

      const switching = menu._handleSwitchAccount('grace@example.com');
      await vi.advanceTimersByTimeAsync(1000);
      await switching;

      expect(reload).toHaveBeenCalledTimes(1);
      expect(drafts.clearAllComposers).toHaveBeenCalledWith({ forgetAccount: true });
      expect(drafts.switchingAccount).toBe(true);
      const overlay = document.querySelector<HTMLElement>('#switch-account-overlay');
      expect(overlay).not.toBeNull();
      expect(overlay!.style.opacity).not.toBe('0');
    } finally {
      (window as any).location = origLocation;
      vi.useRealTimers();
    }
  });
});

describe('while the switch is pending', () => {
  it('allows a single switch and releases the composer and overlay on timeout', async () => {
    vi.useFakeTimers();
    try {
      const menu = document.createElement('user-profile-menu') as HTMLElement & Record<string, any>;
      const drafts = { switchingAccount: false, getState: () => ({ activeComposers: [] }), persistNow: () => true };
      menu.composeStore = drafts;
      menu.i18nStore = { t: (key: string) => key };
      menu.linkedAccountsStore = new LinkedAccountsStore();
      const request = vi.spyOn(window, 'fetch').mockImplementation((_url, init) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      }));
      const switching = menu._handleSwitchAccount('grace@example.com');
      expect(drafts.switchingAccount).toBe(true);
      const repeated = menu._handleSwitchAccount('grace@example.com');
      await vi.advanceTimersByTimeAsync(30000);
      expect(request).toHaveBeenCalledTimes(1);
      expect(drafts.switchingAccount).toBe(false);
      expect(document.querySelector('#switch-account-overlay')).toBeNull();
      await Promise.all([switching, repeated]);
    } finally {
      vi.useRealTimers();
    }
  });
});
