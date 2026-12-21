/**
 * Switching to a linked account from the user menu.
 *
 * With a second factor to give, the page stays up until it is given, so
 * nothing the old account's reads bring back in the meantime may be kept for
 * the new one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/components/user-profile-menu';
import { LinkedAccountsStore } from '../src/store/linked-accounts-store';
import { MessageCache } from '../src/utils/message-cache';

afterEach(() => {
  document.body.innerHTML = '';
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
