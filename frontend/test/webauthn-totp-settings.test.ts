/**
 * The authenticator app in Settings → 2FA / WebAuthn.
 *
 * Adding it shows what the app needs, as a QR code and as a key to type, and
 * saves nothing until the app's code is given. A first second factor comes
 * with the recovery codes, as a first key does. Removing the app takes the
 * password, as removing a key does.
 *
 * The pane is handed a dictionary that answers each key with itself, and a
 * count after a bar, so the assertions name the keys.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, mount, shadow, shadowAll, waitFor } from './helpers/dom';

vi.mock('../src/utils/webauthn-utils', () => ({
  registerCredential: vi.fn(async () => ({ id: 'bmV3', rawId: 'bmV3', type: 'public-key', response: {} })),
}));

import '../src/components/alps-webauthn-settings';

type Pane = HTMLElement & { updateComplete: Promise<boolean> } & Record<string, any>;
type Prompt = HTMLElement & { updateComplete: Promise<boolean>; errors: Record<string, string>; fields: { id: string; type?: string; label?: string }[]; isDanger: boolean };

const CODES = Array.from({ length: 10 }, (_, i) => `abcd${i}-efgh${i}`);
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const URI = `otpauth://totp/Alps%20Webmail:ada@example.com?algorithm=SHA1&digits=6&issuer=Alps%20Webmail&period=30&secret=${SECRET}`;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** What the server holds for the account. */
let keys: string[];
let app: { addedAt: string; unreadable?: boolean } | null;
let left: number;
let available: boolean | undefined;
let answers: Record<string, (init?: RequestInit) => Response>;
let fetchMock: ReturnType<typeof vi.fn>;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => String(url) === path);
const sent = (path: string) => calls(path).map(([, init]) => JSON.parse(String((init as RequestInit).body)));

beforeEach(() => {
  keys = [];
  app = null;
  left = 0;
  available = true;
  answers = {};
  fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url);
    if (path === '/settings/2fa') {
      return json(200, {
        enabled: keys.length > 0 || !!app,
        credentialCount: keys.length,
        credentials: keys.map((name, i) => ({ ID: `key${i}`, Name: name, AddedAt: '2026-11-01T10:00:00Z' })),
        isSecuritySettings: true,
        trustLinkedAccounts: false,
        recoveryCodesLeft: left,
        recoveryCodesAvailable: true,
        totpEnabled: !!app,
        totpAddedAt: app?.addedAt,
        totpAvailable: available,
        totpUnreadable: !!app?.unreadable,
      });
    }
    if (answers[path]) return answers[path](init);
    throw new Error(`unexpected request to ${path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function pane(): Promise<Pane> {
  const i18nStore = {
    t: (key: string, params?: Record<string, unknown>) => (params?.count !== undefined ? `${key}|${params.count}` : key),
    addEventListener() {},
    removeEventListener() {},
  };
  const el = await mount<Pane>('alps-webauthn-settings', { i18nStore });
  await waitFor(() => shadowAll(el, 'alps-button').length > 0, 'the pane');
  return el;
}

const button = (root: ParentNode, label: string) =>
  [...root.querySelectorAll('alps-button')].find((b) => b.textContent?.includes(label)) as HTMLElement | undefined;
const group = (el: Pane, label: string) => el.shadowRoot!.querySelector(`alps-setting-group[label="${label}"]`);
const dialog = (el: Pane, heading: string) =>
  [...el.shadowRoot!.querySelectorAll('ui-modal')].find((m) => (m as any).heading === heading || m.getAttribute('heading') === heading) as (HTMLElement & { dismissible: boolean }) | undefined;
const setupDialog = (el: Pane) => dialog(el, 'webauthn.totp.add');
const errorDialog = (el: Pane) => dialog(el, 'general.error');
/** The one input the code is typed into, under its six boxes. */
const codeField = (el: Pane) => setupDialog(el)!.querySelector('input.totp-code') as HTMLInputElement;
/** What is said under the boxes about the code, if anything. */
const codeError = (el: Pane) => setupDialog(el)!.querySelector('.field-error')?.textContent?.trim();

/** Opens the dialog that adds the app, with the secret the server made. */
async function beginApp(el: Pane) {
  answers['/settings/2fa/totp/begin'] ??= () => json(200, { secret: SECRET, uri: URI, digits: 6, period: 30 });
  button(group(el, 'webauthn.totp.settings_title')!, 'webauthn.totp.add')!.click();
  await waitFor(() => !!setupDialog(el), 'the setup dialog');
}

async function typeCode(el: Pane, code: string) {
  const field = codeField(el);
  field.value = code;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await el.updateComplete;
}

async function save(el: Pane) {
  button(setupDialog(el)!, 'general.save')!.click();
  await waitFor(() => !el.totpBusy, 'the answer');
  await el.updateComplete;
}

describe('an account without an authenticator app', () => {
  it('is offered one, in a group of its own, with no recovery codes or trust to show yet', async () => {
    const el = await pane();
    const totp = group(el, 'webauthn.totp.settings_title')!;
    expect(totp.getAttribute('description')).toBe('webauthn.totp.settings_desc');
    expect(totp.textContent).toContain('webauthn.totp.none');
    expect(button(totp, 'webauthn.totp.add')).toBeDefined();
    expect(group(el, 'webauthn.recovery.title')).toBeNull();
    expect(group(el, 'webauthn.trust_linked')).toBeNull();
  });

  it('is told when this installation takes none', async () => {
    available = false;
    const el = await pane();
    const totp = group(el, 'webauthn.totp.settings_title')!;
    expect(totp.textContent).toContain('webauthn.totp.unavailable');
    expect(button(totp, 'webauthn.totp.add')).toBeUndefined();
  });
});

describe('adding the authenticator app', () => {
  it('shows the QR code and the key to type, and saves nothing yet', async () => {
    const el = await pane();
    await beginApp(el);
    const setup = setupDialog(el)!;
    expect(setup.textContent).toContain('webauthn.totp.setup_intro');

    const qr = setup.querySelector('.qr')!;
    expect(qr.getAttribute('role')).toBe('img');
    expect(qr.getAttribute('aria-label')).toBe('webauthn.totp.qr_label');
    const svgEl = qr.querySelector('svg')!;
    expect(svgEl.getAttribute('aria-hidden')).toBe('true');
    const size = Number(svgEl.getAttribute('viewBox')!.split(' ')[2]);
    expect(size).toBeGreaterThanOrEqual(29);
    const drawn = svgEl.querySelector('path')!.getAttribute('d')!;
    // The three finder squares begin inside the 4-module quiet zone.
    expect(drawn.startsWith('M4 4h1v1h-1zM5 4h1v1h-1z')).toBe(true);
    expect(drawn.split('M').length).toBeGreaterThan(100);

    expect((setup as any).bodyDescribes).toBe(false);
    // One input, the dialog's own, laid over six boxes that draw what it holds.
    const input = codeField(el);
    const boxes = setup.querySelector('alps-code-cells') as HTMLElement & { updateComplete: Promise<unknown> };
    expect(setup.querySelectorAll('input')).toHaveLength(1);
    expect(input.parentElement).toBe(boxes);
    await boxes.updateComplete;
    expect(boxes.shadowRoot!.querySelectorAll('.cell')).toHaveLength(6);
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('autocapitalize')).toBe('none');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.getAttribute('enterkeyhint')).toBe('done');
    expect(input.hasAttribute('autofocus')).toBe(true);
    const label = setup.querySelector<HTMLLabelElement>('label[for="totp-code"]')!;
    // The label names the input, so a click on it is a click on the field.
    expect(label.control).toBe(input);

    expect(setup.querySelector('code')!.textContent).toBe('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP');
    expect(setup.querySelector('code')!.getAttribute('dir')).toBe('ltr');
    expect(calls('/settings/2fa/totp/finish')).toHaveLength(0);
  });

  it('copies the key as the app takes it, without the spaces', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const toasts: CustomEvent[] = [];
    const onToast = (e: Event) => toasts.push(e as CustomEvent);
    window.addEventListener('show-toast', onToast);
    try {
      const el = await pane();
      await beginApp(el);
      (setupDialog(el)!.querySelector('alps-icon-btn[icon="copy"]') as HTMLElement).click();
      await waitFor(() => writeText.mock.calls.length === 1, 'the copy');
      expect(writeText).toHaveBeenCalledWith(SECRET);
      expect(toasts).toHaveLength(1);
      expect(toasts[0].detail.duration).toBe(3000);
      expect(toasts[0].detail.timeout).toBeUndefined();
    } finally {
      window.removeEventListener('show-toast', onToast);
    }
  });

  it('saves the app once its code is given, and shows the recovery codes that come with it', async () => {
    answers['/settings/2fa/totp/finish'] = () => {
      app = { addedAt: '2026-12-21T10:00:00Z' };
      left = 10;
      return json(200, { success: true, recovery_codes: CODES });
    };
    const el = await pane();
    await beginApp(el);
    await typeCode(el, '123456');
    await save(el);

    expect(sent('/settings/2fa/totp/finish')).toEqual([{ code: '123456' }]);
    expect(setupDialog(el)).toBeUndefined();
    const codes = dialog(el, 'webauthn.recovery.codes_title')!;
    expect([...codes.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual(CODES);

    await waitFor(() => !!shadowAll(el, '.totp-row').length, 'the app');
    const totp = group(el, 'webauthn.totp.settings_title')!;
    expect(button(totp, 'webauthn.totp.add')).toBeUndefined();
    expect(totp.querySelector('.row-meta')!.textContent).toContain('webauthn.settings.added');
    // With the app alone, the account has a second factor to stand beside.
    expect(group(el, 'webauthn.recovery.title')).not.toBeNull();
    expect(group(el, 'webauthn.trust_linked')).not.toBeNull();
  });

  it('shows the one-time codes while the settings refresh is still pending', async () => {
    let refresh!: (response: Response) => void;
    answers['/settings/2fa/totp/finish'] = () => {
      fetchMock.mockImplementationOnce(() => new Promise<Response>(resolve => { refresh = resolve; }));
      return json(200, { success: true, recovery_codes: CODES });
    };
    const el = await pane();
    await beginApp(el);
    await typeCode(el, '123456');
    await save(el);
    expect(calls('/settings/2fa')).toHaveLength(2);
    const codes = dialog(el, 'webauthn.recovery.codes_title');
    expect(codes).toBeDefined();
    expect([...codes!.querySelectorAll('li')].map(li => li.textContent?.trim())).toEqual(CODES);

    refresh(json(200, { totpEnabled: true, credentialCount: 0, credentials: [] }));
    await waitFor(() => !el.loading, 'the settings refresh');
    expect(dialog(el, 'webauthn.recovery.codes_title')).toBe(codes);
    button(codes!, 'webauthn.recovery.done')!.click();
    await el.updateComplete;
    expect(dialog(el, 'webauthn.recovery.codes_title')).toBeUndefined();
    expect(shadowAll(el, '.totp-row')).toHaveLength(1);
  });

  it('saves on Enter in the code field', async () => {
    answers['/settings/2fa/totp/finish'] = () => { app = { addedAt: '2026-12-21T10:00:00Z' }; return json(200, { success: true }); };
    const el = await pane();
    await beginApp(el);
    await typeCode(el, '123456');
    const typed = codeField(el);
    // The Enter that picks an input method's candidate saves nothing.
    typed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true, cancelable: true }));
    await el.updateComplete;
    expect(calls('/settings/2fa/totp/finish')).toHaveLength(0);
    typed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
    await waitFor(() => !setupDialog(el), 'the dialog to close');
    expect(sent('/settings/2fa/totp/finish')).toEqual([{ code: '123456' }]);
    expect(dialog(el, 'webauthn.recovery.codes_title')).toBeUndefined();
  });

  it('keeps the dialog open on a wrong code, clears it, and says so under the field', async () => {
    answers['/settings/2fa/totp/finish'] = () => json(400, { error: 'wrong_code' });
    const el = await pane();
    await beginApp(el);
    await typeCode(el, '000000');
    await save(el);
    expect(setupDialog(el)).toBeDefined();
    expect(codeError(el)).toBe('webauthn.totp.wrong_code');
    expect(codeField(el).value).toBe('');
    await waitFor(
      () => !codeField(el).disabled && el.shadowRoot?.activeElement === codeField(el),
      'the code field to be focused',
    );
    expect(errorDialog(el)).toBeUndefined();

    // Typing again clears what was said.
    await typeCode(el, '1');
    expect(codeError(el)).toBeUndefined();
  });

  it('checks for all six digits before sending a code', async () => {
    const el = await pane();
    await beginApp(el);
    await save(el);
    expect(calls('/settings/2fa/totp/finish')).toHaveLength(0);
    expect(codeError(el)).toBe('webauthn.totp.code_required');

    await typeCode(el, '123');
    await save(el);
    expect(calls('/settings/2fa/totp/finish')).toHaveLength(0);
    expect(codeError(el)).toBe('webauthn.totp.instruction');
  });

  it('ignores extra digits beyond six so none hide behind the boxes', async () => {
    answers['/settings/2fa/totp/finish'] = () => {
      app = { addedAt: '2026-12-21T10:00:00Z' };
      return json(200, { success: true });
    };
    const el = await pane();
    await beginApp(el);
    await typeCode(el, '12345678');
    expect(codeField(el).value).toBe('123456');
    await save(el);
    expect(sent('/settings/2fa/totp/finish')).toEqual([{ code: '123456' }]);
  });

  it('saves nothing on Cancel', async () => {
    const el = await pane();
    await beginApp(el);
    await typeCode(el, '123456');
    button(setupDialog(el)!, 'general.cancel')!.click();
    await el.updateComplete;
    expect(setupDialog(el)).toBeUndefined();
    expect(calls('/settings/2fa/totp/finish')).toHaveLength(0);
    expect(group(el, 'webauthn.totp.settings_title')!.textContent).toContain('webauthn.totp.none');
  });

  it('closes on what a new code would not mend, and says it', async () => {
    for (const [code, said] of [
      ['no_setup', 'webauthn.totp.setup_expired'],
      ['totp_exists', 'webauthn.totp.exists'],
      ['two_factor_required', 'webauthn.errors.two_factor_required'],
      ['totp_unavailable', 'webauthn.totp.unavailable'],
      ['keys_unavailable', 'webauthn.totp.add_failed'],
    ]) {
      answers['/settings/2fa/totp/finish'] = () => json(code === 'no_setup' ? 400 : 503, { error: code });
      const el = await pane();
      await beginApp(el);
      await typeCode(el, '123456');
      await save(el);
      expect(setupDialog(el), code).toBeUndefined();
      expect(errorDialog(el)!.textContent, code).toContain(said);
      cleanup();
    }
  });

  it('says why no app can be begun, without a dialog to fill in', async () => {
    for (const [status, code, said] of [
      [403, 'two_factor_required', 'webauthn.errors.two_factor_required'],
      [409, 'totp_exists', 'webauthn.totp.exists'],
      [503, 'totp_unavailable', 'webauthn.totp.unavailable'],
      [503, 'keys_unavailable', 'webauthn.totp.add_failed'],
    ] as const) {
      answers['/settings/2fa/totp/begin'] = () => json(status, { error: code });
      const el = await pane();
      button(group(el, 'webauthn.totp.settings_title')!, 'webauthn.totp.add')!.click();
      await waitFor(() => !!errorDialog(el), 'the refusal');
      expect(errorDialog(el)!.textContent, code).toContain(said);
      expect(setupDialog(el), code).toBeUndefined();
      cleanup();
    }
  });

  it('comes with no codes beside a key, which has its own', async () => {
    keys = ['Laptop'];
    left = 7;
    answers['/settings/2fa/totp/finish'] = () => { app = { addedAt: '2026-12-21T10:00:00Z' }; return json(200, { success: true }); };
    const el = await pane();
    await beginApp(el);
    await typeCode(el, '123456');
    await save(el);
    expect(dialog(el, 'webauthn.recovery.codes_title')).toBeUndefined();
    await waitFor(() => !!shadowAll(el, '.totp-row').length, 'the app');
    expect(el.shadowRoot!.textContent).toContain('webauthn.recovery.left|7');
  });
});

describe('removing the authenticator app', () => {
  const removePrompt = (el: Pane) => shadow<Prompt>(el, 'ui-prompt');

  async function askToRemove(el: Pane) {
    (group(el, 'webauthn.totp.settings_title')!.querySelector('alps-icon-btn[icon="trash"]') as HTMLElement).click();
    await waitFor(() => !!el.shadowRoot?.querySelector('ui-prompt'), 'the password prompt');
  }

  const give = (el: Pane, password: string) =>
    removePrompt(el).dispatchEvent(new CustomEvent('submit', { detail: { password }, bubbles: true, composed: true }));

  beforeEach(() => {
    app = { addedAt: '2026-12-01T10:00:00Z' };
    left = 10;
  });

  it('takes the password, and leaves the group offering an app again', async () => {
    answers['/settings/2fa/totp/delete'] = () => { app = null; left = 0; return json(200, { success: true }); };
    const el = await pane();
    await askToRemove(el);
    const prompt = removePrompt(el);
    expect(prompt.getAttribute('heading') ?? (prompt as any).heading).toBe('webauthn.totp.confirm_remove');
    expect(prompt.isDanger).toBe(true);
    expect(prompt.fields).toMatchObject([{ id: 'password', type: 'password', label: 'webauthn.totp.remove_password_label' }]);

    give(el, 'correct horse');
    await waitFor(() => !el.shadowRoot?.querySelector('ui-prompt'), 'the prompt to close');
    expect(sent('/settings/2fa/totp/delete')).toEqual([{ current_password: 'correct horse' }]);
    await waitFor(() => !!button(group(el, 'webauthn.totp.settings_title')!, 'webauthn.totp.add'), 'the offer');
    expect(group(el, 'webauthn.recovery.title')).toBeNull();
  });

  it('keeps the prompt open on a refusal, with its reason under the field', async () => {
    const el = await pane();
    await askToRemove(el);
    for (const [status, code, said] of [
      [403, 'wrong_password', 'webauthn.errors.wrong_password'],
      [403, 'two_factor_required', 'webauthn.errors.two_factor_required'],
      [429, 'rate_limited', 'webauthn.errors.rate_limited'],
      [503, 'keys_unavailable', 'webauthn.totp.remove_failed'],
    ] as const) {
      answers['/settings/2fa/totp/delete'] = () => json(status, { error: code });
      give(el, 'a password');
      await waitFor(() => removePrompt(el).errors.password === said, `the refusal ${code}`);
    }
    expect(shadowAll(el, '.totp-row')).toHaveLength(1);
  });

  it('never sends an empty password', async () => {
    const el = await pane();
    await askToRemove(el);
    give(el, '');
    await el.updateComplete;
    expect(calls('/settings/2fa/totp/delete')).toHaveLength(0);
    expect(removePrompt(el).errors.password).toBe('webauthn.errors.password_required');
  });

  it('takes an app already gone as removed', async () => {
    answers['/settings/2fa/totp/delete'] = () => { app = null; return json(404, { error: 'no_totp' }); };
    const el = await pane();
    await askToRemove(el);
    give(el, 'correct horse');
    await waitFor(() => !el.shadowRoot?.querySelector('ui-prompt'), 'the prompt to close');
  });
});

describe('an app that can no longer be used', () => {
  it('is said to need adding again, and can be removed', async () => {
    app = { addedAt: '2026-12-01T10:00:00Z', unreadable: true };
    const el = await pane();
    const totp = group(el, 'webauthn.totp.settings_title')!;
    const notice = totp.querySelector('alps-banner')!;
    expect(notice.getAttribute('variant')).toBe('warning');
    expect(notice.textContent).toContain('webauthn.totp.needs_readding');
    expect(totp.querySelector('alps-icon-btn[icon="trash"]')).not.toBeNull();
  });

  it('warns that the app cannot be replaced while enrollment is unavailable', async () => {
    app = { addedAt: '2026-12-01T10:00:00Z', unreadable: true };
    available = false;
    const el = await pane();
    const totp = group(el, 'webauthn.totp.settings_title')!;
    expect(totp.textContent).not.toContain('webauthn.totp.needs_readding');
    expect(totp.querySelector('alps-banner')!.textContent).toContain('webauthn.totp.cannot_replace');
    expect(button(totp, 'webauthn.totp.add')).toBeUndefined();
    expect(totp.querySelector('alps-icon-btn[icon="trash"]')).not.toBeNull();
  });

  it('has no notice while it works', async () => {
    app = { addedAt: '2026-12-01T10:00:00Z' };
    const el = await pane();
    expect(group(el, 'webauthn.totp.settings_title')!.querySelector('alps-banner')).toBeNull();
  });
});
