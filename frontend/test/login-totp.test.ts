/**
 * The page a sign-in waits on for a code: the six digits of the account's
 * authenticator app, or a recovery code in their place.
 *
 * The password page asks for no code. It leads to the security key's page,
 * which leads here for an account that has an app and no key, and offers
 * this page for one that has both.
 *
 * The pages are handed a dictionary that answers each key with itself, so
 * the assertions name the keys.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as webauthnUtils from '../src/utils/webauthn-utils';
import { cleanup, flush, mount } from './helpers/dom';
import '../src/pages/login-totp-page';
import '../src/pages/login-webauthn-page';
import type { LoginTotpPage } from '../src/pages/login-totp-page';

// Private reactive fields are intentional test hooks; retain public API types.
type Page = Pick<LoginTotpPage, keyof LoginTotpPage> & Record<string, any>;

const answer = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
}) as any;

/** What the server says the sign-in can be answered with. */
let options: () => any;
/** What the server answers each code with, by the path it was posted to. */
let verdicts: Record<string, () => any>;
/** The codes posted, with the path each went to, in order. */
let posted: { path: string; code: unknown }[];
const mounted: HTMLElement[] = [];

beforeEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  window.location.hash = '#/login/totp';
  posted = [];
  options = () => answer(200, { totpAvailable: true, recoveryCodesAvailable: true });
  verdicts = {
    '/webauthn/verify/totp': () => answer(200, { success: true, username: 'ada@example.com' }),
    '/webauthn/verify/recovery': () => answer(200, { success: true, username: 'ada@example.com', recovery_codes_left: 9 }),
  };
  vi.spyOn(webauthnUtils, 'isWebAuthnSupported').mockReturnValue(true);
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init?: RequestInit) => {
    const path = String(url);
    if (path === '/webauthn/verify/begin') return options();
    if (verdicts[path]) {
      posted.push({ path, code: JSON.parse(String(init?.body)).code });
      return verdicts[path]();
    }
    return answer(404, {});
  });
});

afterEach(() => {
  for (const el of mounted.splice(0)) el.remove();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

const i18nStore = { t: (k: string) => k, addEventListener() {}, removeEventListener() {} };

/** The page, once the server has said what the sign-in can be answered with. */
async function codePage(): Promise<Page> {
  const el = document.createElement('login-totp-page') as Page;
  el.i18nStore = i18nStore;
  document.body.appendChild(el);
  mounted.push(el);
  await vi.waitFor(() => expect((globalThis.fetch as any).mock.calls.length).toBeGreaterThan(0));
  await new Promise((r) => setTimeout(r, 0));
  await el.updateComplete;
  return el;
}

const buttons = (el: HTMLElement) => [...el.shadowRoot!.querySelectorAll('alps-button')].map((b) => b.textContent!.trim());
const button = (el: HTMLElement, label: string) =>
  [...el.shadowRoot!.querySelectorAll('alps-button')].find((b) => b.textContent?.includes(label)) as HTMLElement | undefined;
const field = (el: Page) => el.shadowRoot!.querySelector('#second-factor-code') as HTMLInputElement;
const card = (el: Page) => el.shadowRoot!.querySelector('alps-auth-card') as HTMLElement & { title: string; subtitle: string };

async function type(el: Page, code: string) {
  field(el).value = code;
  field(el).dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await el.updateComplete;
}

async function settle(el: Page) {
  await vi.waitFor(() => expect(el.codeBusy).toBe(false));
  await el.updateComplete;
}

async function submit(el: Page) {
  button(el, 'login.signIn')!.click();
  await settle(el);
}

describe('the page that asks for the authenticator app\'s code', () => {
  it('asks for the six digits, in a field a browser can fill', async () => {
    const el = await codePage();
    expect(card(el).title).toBe('webauthn.totp.title');
    expect(card(el).subtitle).toBe('webauthn.totp.instruction');
    const input = field(el);
    expect(input.getAttribute('name')).toBe('code');
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('enterkeyhint')).toBe('done');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(el.shadowRoot!.querySelector('label[for="second-factor-code"]')!.textContent).toBe('webauthn.totp.code_label');
    const submitBtn = el.shadowRoot!.querySelector('form alps-button.code-submit');
    expect(submitBtn).not.toBeNull();
    expect(submitBtn!.getAttribute('type')).toBe('submit');
  });

  it('marks the field readOnly while a code is in flight and announces live status changes', async () => {
    let release!: (res: any) => void;
    verdicts['/webauthn/verify/totp'] = () => new Promise((resolve) => { release = resolve; });
    const el = await codePage();

    await type(el, '123456');
    expect(field(el).readOnly).toBe(true);
    const verifying = el.shadowRoot!.querySelector('#code-status')!;
    expect(verifying.hasAttribute('role')).toBe(false);
    expect(field(el).hasAttribute('aria-invalid')).toBe(false);

    release(answer(400, { error: 'wrong_code' }));
    await settle(el);
    expect(field(el).readOnly).toBe(false);
    expect(el.shadowRoot!.querySelector('#code-status')!.getAttribute('role')).toBe('alert');
    expect(field(el).getAttribute('aria-invalid')).toBe('true');
    expect(field(el).getAttribute('aria-describedby')).toBe('code-status');

    verdicts['/webauthn/verify/totp'] = () => answer(200, { success: true, username: 'ada@example.com' });
    await type(el, '654321');
    await settle(el);
    expect(el.shadowRoot!.querySelector('#code-status')!.getAttribute('role')).toBe('status');
    expect(field(el).hasAttribute('aria-invalid')).toBe(false);
  });

  it('signs in with the code, without a click, once its six digits are typed', async () => {
    const el = await codePage();
    const signedIn = vi.fn();
    window.addEventListener('user-logged-in', signedIn);
    try {
      await type(el, '12345');
      expect(posted).toEqual([]);
      await type(el, '123456');
      await settle(el);
      expect(posted).toEqual([{ path: '/webauthn/verify/totp', code: '123456' }]);
      expect(el.statusMessage).toBe('webauthn.success');
      expect(field(el).disabled).toBe(true);
      await vi.waitFor(() => expect(signedIn).toHaveBeenCalled(), { timeout: 2000 });
      expect(signedIn.mock.calls[0][0].detail).toEqual({ username: 'ada@example.com' });
      expect(window.location.hash).toBe('#/mailbox/INBOX');
    } finally {
      window.removeEventListener('user-logged-in', signedIn);
    }
  });

  it('takes a code typed with the space an app shows, and gives its digits', async () => {
    const el = await codePage();
    await type(el, '123 456');
    await settle(el);
    expect(field(el).value).toBe('123456');
    expect(posted).toEqual([{ path: '/webauthn/verify/totp', code: '123456' }]);
  });

  it('says a refused code is wrong or used, and is ready for the next one', async () => {
    verdicts['/webauthn/verify/totp'] = () => answer(400, { error: 'wrong_code' });
    const el = await codePage();
    await type(el, '123456');
    await settle(el);
    expect(el.statusMessage).toBe('webauthn.totp.wrong_code');
    expect(el.statusType).toBe('error');
    expect(field(el).value).toBe('');
    expect(el.isSuccess).toBe(false);
    expect(window.location.hash).toBe('#/login/totp');

    verdicts['/webauthn/verify/totp'] = () => answer(200, { success: true, username: 'ada@example.com' });
    await type(el, '654321');
    await settle(el);
    expect(el.isSuccess).toBe(true);
  });

  it('asks for a code when none was typed', async () => {
    const el = await codePage();
    await submit(el);
    expect(posted).toEqual([]);
    expect(el.statusMessage).toBe('webauthn.totp.code_required');
  });

  it('checks all six digits before either manual submission', async () => {
    const el = await codePage();
    // The field keeps the digits of what is typed or pasted, and no more.
    for (const [typed, incomplete] of [['123', '123'], ['12345x', '12345'], ['12 3 4\n', '1234']]) {
      await type(el, typed);
      await submit(el);
      expect(posted).toEqual([]);
      expect(el.statusMessage).toBe('webauthn.totp.instruction');
      expect(field(el).value).toBe(incomplete);
      el.shadowRoot!.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle(el);
      expect(posted).toEqual([]);
    }
    await type(el, '012 345');
    await settle(el);
    expect(posted).toEqual([{ path: '/webauthn/verify/totp', code: '012345' }]);
  });

  it('tells a throttle, an outage and a dropped connection apart from a wrong code', async () => {
    const el = await codePage();
    for (const [verdict, said] of [
      [() => answer(429, { error: 'rate_limited', retry_after: 900 }), 'webauthn.errors.rate_limited'],
      [() => answer(503, { error: 'keys_unavailable' }), 'login.serviceUnavailable'],
      [() => { throw new TypeError('Failed to fetch'); }, 'login.networkError'],
    ] as const) {
      verdicts['/webauthn/verify/totp'] = verdict as () => any;
      await type(el, '123456');
      await settle(el);
      expect(el.statusMessage).toBe(said);
      expect(el.statusType).toBe('error');
      await type(el, '');
    }
  });

  it('goes back to the password when the sign-in that waited is gone', async () => {
    verdicts['/webauthn/verify/totp'] = () => answer(401, {});
    const el = await codePage();
    await type(el, '123456');
    await settle(el);
    expect(window.location.hash).toBe('#/login');
    expect(sessionStorage.getItem('alps-login-notice')).toBe('secondFactorExpired');
  });

  it('goes back to the password at once when no sign-in is waiting', async () => {
    options = () => answer(401, {});
    await codePage();
    expect(window.location.hash).toBe('#/login');
    expect(sessionStorage.getItem('alps-login-notice')).toBe('secondFactorExpired');
  });
});

describe('the other ways in, beside the app\'s code', () => {
  it('offers a recovery code, and signs in with one', async () => {
    const el = await codePage();
    expect(buttons(el)).toEqual(['login.signIn', 'webauthn.use_recovery_code', '← webauthn.back_to_login']);

    button(el, 'webauthn.use_recovery_code')!.click();
    await el.updateComplete;
    expect(card(el).title).toBe('webauthn.recovery.title');
    expect(card(el).subtitle).toBe('webauthn.recovery.instruction');
    expect(field(el).getAttribute('inputmode')).toBe('text');
    expect(field(el).getAttribute('autocomplete')).toBe('off');
    expect(buttons(el)).toEqual(['login.signIn', 'webauthn.totp.use_app', '← webauthn.back_to_login']);

    // Six digits are no recovery code: nothing is sent until Sign In.
    await type(el, '123456');
    expect(posted).toEqual([]);
    await type(el, 'abcde-fghjk');
    await submit(el);
    expect(posted).toEqual([{ path: '/webauthn/verify/recovery', code: 'abcde-fghjk' }]);
    expect(el.isSuccess).toBe(true);
  });

  it('says a refused recovery code in its own words', async () => {
    verdicts['/webauthn/verify/recovery'] = () => answer(400, { error: 'wrong_code' });
    const el = await codePage();
    button(el, 'webauthn.use_recovery_code')!.click();
    await el.updateComplete;
    await type(el, 'zzzzz-zzzzz');
    await submit(el);
    expect(el.statusMessage).toBe('webauthn.recovery.wrong_code');
  });

  it('does not offer a recovery code where there are none to give', async () => {
    options = () => answer(200, { totpAvailable: true, recoveryCodesAvailable: false });
    const el = await codePage();
    expect(buttons(el)).toEqual(['login.signIn', '← webauthn.back_to_login']);
  });

  it('offers the security key to an account that has one, on the key\'s own page', async () => {
    options = () => answer(200, { publicKey: { challenge: 'c' }, totpAvailable: true, recoveryCodesAvailable: true });
    const el = await codePage();
    expect(buttons(el)).toEqual(['login.signIn', 'webauthn.totp.use_key', 'webauthn.use_recovery_code', '← webauthn.back_to_login']);
    button(el, 'webauthn.totp.use_key')!.click();
    expect(window.location.hash).toBe('#/login/webauthn');
  });

  it('does not offer a key the browser cannot use', async () => {
    vi.spyOn(webauthnUtils, 'isWebAuthnSupported').mockReturnValue(false);
    options = () => answer(200, { publicKey: { challenge: 'c' }, totpAvailable: true, recoveryCodesAvailable: true });
    const el = await codePage();
    expect(button(el, 'webauthn.totp.use_key')).toBeUndefined();
  });

  it('turns to a recovery code when the app\'s code is not taken here', async () => {
    options = () => answer(200, { totpAvailable: false, recoveryCodesAvailable: true });
    const el = await codePage();
    expect(el.statusMessage).toBe('webauthn.totp.not_usable');
    expect(card(el).title).toBe('webauthn.recovery.title');
    expect(button(el, 'webauthn.totp.use_app')).toBeUndefined();
    expect(window.location.hash).toBe('#/login/totp');
  });

  it('shows help and a way back when no sign-in method is available', async () => {
    options = () => answer(200, { totpAvailable: false, recoveryCodesAvailable: false });
    const el = await codePage();
    expect(field(el)).toBeNull();
    expect(el.shadowRoot!.textContent).toContain('webauthn.totp.no_method');
    expect(buttons(el)).toEqual(['← webauthn.back_to_login']);
    button(el, 'webauthn.back_to_login')!.click();
    expect(window.location.hash).toBe('#/login');
  });

  it('returns to the app if recovery becomes unavailable after it was offered', async () => {
    verdicts['/webauthn/verify/recovery'] = () => answer(503, { error: 'recovery_unavailable' });
    const el = await codePage();
    button(el, 'webauthn.use_recovery_code')!.click();
    await el.updateComplete;
    await type(el, 'abcde-fghjk');
    await submit(el);
    expect(card(el).title).toBe('webauthn.totp.title');
    expect(field(el).value).toBe('');
    expect(button(el, 'webauthn.use_recovery_code')).toBeUndefined();
  });

  it('honours recovery availability when the app becomes unavailable during sign-in', async () => {
    options = () => answer(200, { totpAvailable: true, recoveryCodesAvailable: false });
    verdicts['/webauthn/verify/totp'] = () => answer(503, { error: 'totp_unavailable' });
    const el = await codePage();
    await type(el, '123456');
    await settle(el);
    expect(field(el)).toBeNull();
    expect(el.shadowRoot!.textContent).toContain('webauthn.totp.no_method');
  });

  it('turns to the key\'s page when the app\'s code is not taken and there is a key', async () => {
    options = () => answer(200, { publicKey: { challenge: 'c' }, totpAvailable: false, recoveryCodesAvailable: true });
    await codePage();
    expect(window.location.hash).toBe('#/login/webauthn');
  });

  it('turns to a recovery code when the server says so only once a code is given', async () => {
    verdicts['/webauthn/verify/totp'] = () => answer(409, { error: 'totp_unreadable' });
    const el = await codePage();
    await type(el, '123456');
    await settle(el);
    expect(el.statusMessage).toBe('webauthn.totp.not_usable');
    expect(card(el).title).toBe('webauthn.recovery.title');
    expect(button(el, 'webauthn.totp.use_app')).toBeUndefined();
  });

  it('still asks for the app\'s code when the server could not say what else there is', async () => {
    options = () => answer(503, { error: 'security keys unavailable' });
    const el = await codePage();
    expect(card(el).title).toBe('webauthn.totp.title');
    expect(buttons(el)).toEqual(['login.signIn', '← webauthn.back_to_login']);
    await type(el, '123456');
    await settle(el);
    expect(el.isSuccess).toBe(true);
  });

  it('retries options instead of showing no_method when initial begin failed and the app becomes unusable', async () => {
    let releaseRetry!: (res: any) => void;
    let beginCalls = 0;
    options = () => {
      beginCalls++;
      if (beginCalls === 1) return answer(503, { error: 'security keys unavailable' });
      return new Promise((resolve) => { releaseRetry = resolve; });
    };
    verdicts['/webauthn/verify/totp'] = () => answer(409, { error: 'totp_unreadable' });
    const el = await codePage();
    await type(el, '123456');
    await settle(el);

    expect(beginCalls).toBe(2);
    expect(el.shadowRoot!.textContent).not.toContain('webauthn.totp.no_method');
    expect(el.statusMessage).toBe('login.serviceUnavailable');

    releaseRetry(answer(200, { totpAvailable: false, recoveryCodesAvailable: true }));
    await vi.waitFor(() => expect(el.mode).toBe('recovery'));
    await el.updateComplete;
    expect(el.statusMessage).toBe('webauthn.totp.not_usable');
  });
});

describe('the security key\'s page, for an account with an authenticator app', () => {
  let key: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.location.hash = '#/login/webauthn';
    key = vi.spyOn(webauthnUtils, 'authenticateCredential')
      .mockRejectedValue(new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError'));
  });

  function keyPage(): HTMLElement & Record<string, any> {
    const el = document.createElement('login-webauthn-page') as HTMLElement & Record<string, any>;
    el.i18nStore = i18nStore;
    document.body.appendChild(el);
    mounted.push(el);
    return el;
  }

  it('leads to the code\'s page when the account has an app and no key', async () => {
    keyPage();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/login/totp'), { timeout: 2000 });
    expect(key).not.toHaveBeenCalled();
  });

  it('leads there too when the account has neither a key nor an app whose code is taken', async () => {
    options = () => answer(200, { totpAvailable: false, recoveryCodesAvailable: true });
    keyPage();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/login/totp'), { timeout: 2000 });
  });

  it('asks for the key, and offers the app, when the account has both', async () => {
    options = () => answer(200, { publicKey: { challenge: 'c' }, totpAvailable: true, recoveryCodesAvailable: true });
    const el = keyPage();
    await vi.waitFor(() => expect(el.statusMessage).toBe('webauthn.errors.cancelled'), { timeout: 2000 });
    expect(key).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/login/webauthn');
    await el.updateComplete;
    expect(buttons(el)).toEqual(['webauthn.verify_btn', 'webauthn.totp.use_app', 'webauthn.use_recovery_code', '← webauthn.back_to_login']);

    button(el, 'webauthn.totp.use_app')!.click();
    expect(window.location.hash).toBe('#/login/totp');
  });

  it('does not offer an app to an account without one', async () => {
    options = () => answer(200, { publicKey: { challenge: 'c' }, totpAvailable: false, recoveryCodesAvailable: true });
    const el = keyPage();
    await vi.waitFor(() => expect(el.statusMessage).toBe('webauthn.errors.cancelled'), { timeout: 2000 });
    await el.updateComplete;
    expect(button(el, 'webauthn.totp.use_app')).toBeUndefined();
  });

  it('keeps the chosen recovery form when options arrive late without WebAuthn', async () => {
    vi.spyOn(webauthnUtils, 'isWebAuthnSupported').mockReturnValue(false);
    let release!: (response: Response) => void;
    options = () => new Promise<Response>(resolve => { release = resolve; });
    const el = keyPage();
    await el.updateComplete;
    button(el, 'webauthn.use_recovery_code')!.click();
    await el.updateComplete;
    const input = el.shadowRoot!.querySelector<HTMLInputElement>('#recovery-code')!;
    input.value = 'abcde';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));

    release(answer(200, { publicKey: {}, totpAvailable: true, recoveryCodesAvailable: true }));
    await flush();
    expect(window.location.hash).toBe('#/login/webauthn');
    expect(input.value).toBe('abcde');
    expect(button(el, 'webauthn.recovery.use_key')).toBeUndefined();
    button(el, 'webauthn.totp.use_app')!.click();
    await el.updateComplete;
    expect(window.location.hash).toBe('#/login/totp');
  });

  it('leads to the code\'s page in a browser that cannot use a key', async () => {
    vi.spyOn(webauthnUtils, 'isWebAuthnSupported').mockReturnValue(false);
    options = () => answer(200, { publicKey: { challenge: 'c' }, totpAvailable: true, recoveryCodesAvailable: true });
    keyPage();
    await vi.waitFor(() => expect(window.location.hash).toBe('#/login/totp'), { timeout: 2000 });
  });
});

describe('the password, accepted for an account with a second factor', () => {
  /** Signs in on a page whose POST /session answers `body`, and says where it went. */
  async function goesTo(body: unknown) {
    await import('../src/pages/login-page');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));
    const store = Object.assign(new EventTarget(), { t: (key: string) => key });
    const login = await mount<HTMLElement & Record<string, any>>('login-page', {
      i18nStore: store, username: 'ada@example.com', password: 'correct horse',
    });
    vi.useFakeTimers();
    try {
      const submitted = login.handleSubmit(new Event('submit'));
      await vi.advanceTimersByTimeAsync(600);
      await submitted;
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      cleanup();
    }
    return window.location.hash;
  }

  it('leads straight to the code when the server says the code comes next', async () => {
    expect(await goesTo({ requires_2fa: true, second_factor: 'totp' })).toBe('#/login/totp');
  });

  it("leads to the key's page when no factor is named", async () => {
    expect(await goesTo({ requires_2fa: true })).toBe('#/login/webauthn');
  });
});
