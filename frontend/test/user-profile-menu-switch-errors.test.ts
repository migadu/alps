import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/components/user-profile-menu';
import { cleanup, mount, record } from './helpers/dom';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('switching linked accounts', () => {
  it.each([
    ['relink_required', 'linkedAccounts.relinkRequired'],
    ['account_not_found', 'linkedAccounts.accountNotFound'],
    ['service_unavailable', 'linkedAccounts.switchUnavailable'],
  ])('translates %s into an actionable notice', async (code, key) => {
    const store = (extra: Record<string, unknown>) => Object.assign(new EventTarget(), extra);
    const el = await mount<HTMLElement & { _handleSwitchAccount(username: string): Promise<void> }>('user-profile-menu', {
      username: 'alice@example.com',
      i18nStore: store({ t: (k: string) => k }),
      settingsStore: store({ getState: () => ({ name: 'Alice' }) }),
      linkedAccountsStore: store({ getAccounts: () => [], isInitialized: () => true, switchAccount: async () => { throw Object.assign(new Error('server prose'), { code }); } }),
    });
    const toasts = record<CustomEvent>(window, 'show-toast');
    await el._handleSwitchAccount('bob@example.com');
    expect(toasts.at(-1)?.detail.message).toBe(key);
  });

  it('clears domain branding immediately when switching to an account that requires 2FA', async () => {
    const clearBranding = vi.fn();
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.dataset.domainIcon = '';
    document.head.append(icon);

    const store = (extra: Record<string, unknown>) => Object.assign(new EventTarget(), extra);
    const el = await mount<HTMLElement & { _handleSwitchAccount(username: string): Promise<void> }>('user-profile-menu', {
      username: 'alice@example.com',
      i18nStore: store({ t: (k: string) => k }),
      settingsStore: store({ getState: () => ({ name: 'Alice' }), clearBranding }),
      linkedAccountsStore: store({
        getAccounts: () => [],
        isInitialized: () => true,
        switchAccount: async () => ({ requires_2fa: true, method: 'totp' }),
      }),
    });

    await el._handleSwitchAccount('bob@example.org');
    expect(clearBranding).toHaveBeenCalledTimes(1);
    expect(document.querySelector('link[data-domain-icon]')).toBeNull();
  });
});
