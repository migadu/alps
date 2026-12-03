import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, flush, mount, record, shadow, waitFor } from './helpers/dom';
import '../../plugins/password/frontend/password-settings';

type El = HTMLElement & Record<string, any>;
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string, params?: { count: number }) => `translated:${key}${params ? `:${params.count}` : ''}`,
});

async function change(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/password/policy'
    ? Response.json({ min_length: 0 }) : Response.json(body, { status })));
  const page = await mount<El>('alps-password-settings', { i18nStore });
  page.passwordForm = { old: 'current', new: 'new password', confirm: 'new password' };
  const notices = record<CustomEvent>(window, 'show-toast');
  await page.submitPasswordChange();
  return { page, notice: notices.at(-1)!.detail };
}

describe('password change messages', () => {
  it.each([
    [403, 'current_password_incorrect', 'webauthn.errors.wrong_password'],
    [429, 'rate_limited', 'settings.password.tooManyAttempts'],
    [502, 'password_service_unavailable', 'settings.password.serviceUnavailable'],
    [400, 'password_change_rejected', 'settings.password.changeFailed'],
    [400, 'password_too_short', 'settings.password.tooShort'],
    [400, 'password_too_weak', 'settings.password.tooWeak'],
  ])('translates refusal %s/%s while keeping the entered passwords', async (status, code, key) => {
    const { page, notice } = await change(Number(status), { code, error: 'English from server' });
    expect(notice.message).toBe(`translated:${key}`);
    expect(notice.type).toBe('error');
    expect(page.passwordForm.old).toBe('current');
  });

  it('translates the minimum length in the server refusal', async () => {
    const { notice } = await change(400, { code: 'password_too_short', min_length: 20 });
    expect(notice.message).toBe('translated:settings.password.tooShortWithMinimum:20');
    expect(notice.type).toBe('error');
  });

  it.each([
    [{ code: 'password_changed', message: 'Password successfully changed' }, 'changed'],
    [{ code: 'reauthenticate', message: 'Password changed, but please log in again' }, 'changedSignInAgain'],
    [{ warning: 'linked_accounts_not_refreshed', message: 'Password successfully changed' }, 'changedLinkedWarning'],
  ])('translates success and any required follow-up', async (body, key) => {
    const { page, notice } = await change(200, body);
    expect(notice.message).toBe(`translated:settings.password.${key}`);
    expect(page.passwordForm).toEqual({ old: '', new: '', confirm: '' });
  });
});

describe('password length policy', () => {
  it('shows the minimum and checks the new password in Unicode code points before posting', async () => {
    const fetch = vi.fn(async (_url: string, options?: RequestInit) => options?.method === 'POST'
      ? Response.json({ code: 'password_changed' }) : Response.json({ min_length: 4 }));
    vi.stubGlobal('fetch', fetch);
    const page = await mount<El>('alps-password-settings', { i18nStore });
    const description = () => shadow(page, 'alps-setting-group').getAttribute('description');
    await waitFor(() => description() === 'translated:settings.password.minimumLength:4', 'minimum length hint');

    const notices = record<CustomEvent>(window, 'show-toast');
    page.passwordForm = { old: 'x', new: '🔑ab', confirm: '🔑ab' };
    await page.submitPasswordChange();
    expect(notices.at(-1)?.detail.message).toBe('translated:settings.password.tooShortWithMinimum:4');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(page.passwordForm).toEqual({ old: 'x', new: '🔑ab', confirm: '🔑ab' });

    page.passwordForm = { old: 'x', new: '🔑abc', confirm: '🔑abc' };
    await page.submitPasswordChange();
    expect(fetch).toHaveBeenLastCalledWith('/password/change', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ old_password: 'x', password: '🔑abc' }),
    }));
  });

  it('uses the original description and posts a one-character password when no minimum is set', async () => {
    const fetch = vi.fn(async (_url: string, options?: RequestInit) => options?.method === 'POST'
      ? Response.json({ code: 'password_changed' }) : Response.json({ min_length: 0 }));
    vi.stubGlobal('fetch', fetch);
    const page = await mount<El>('alps-password-settings', { i18nStore });
    expect(shadow(page, 'alps-setting-group').getAttribute('description')).toBe('translated:settings.password.changePasswordDesc');
    page.passwordForm = { old: 'current', new: 'a', confirm: 'a' };
    await page.submitPasswordChange();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/password/policy', '/password/change']);
  });

  it('uses the new account policy when an earlier request answers later', async () => {
    let finishOldPolicy!: (response: Response) => void;
    const oldPolicy = new Promise<Response>(resolve => { finishOldPolicy = resolve; });
    vi.stubGlobal('fetch', vi.fn()
      .mockReturnValueOnce(oldPolicy)
      .mockResolvedValueOnce(Response.json({ min_length: 12 })));
    const page = await mount<El>('alps-password-settings', { i18nStore });
    window.dispatchEvent(new CustomEvent('alps-active-user-changed'));
    const description = () => shadow(page, 'alps-setting-group').getAttribute('description');
    await waitFor(() => description() === 'translated:settings.password.minimumLength:12', 'new account policy');
    finishOldPolicy(Response.json({ min_length: 6 }));
    await flush();
    expect(description()).toBe('translated:settings.password.minimumLength:12');
  });
});
