/**
 * Whitespace in a sign-in name.
 *
 * The form posted whatever was typed, a space after the address included, and
 * a mail server that tidies the name up signed the user in to a session that
 * could not send. Whitespace around the name, as a paste or a phone's keyboard
 * leaves it, is now dropped, in the field too, so what is posted is what the
 * user sees. No account signs in with whitespace inside its name, and the
 * server refuses one: the form says what is wrong and sends nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, mount, text } from './helpers/dom';

import '../src/pages/login-page';

type El = HTMLElement & Record<string, any>;

const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Submits the form as `username`, on a server that answers with `answer()`. */
async function signIn(username: string, answer: () => Response) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => answer());
  vi.stubGlobal('fetch', fetch);
  const page = await mount<El>('login-page', { i18nStore, username, password: 'correct horse' });
  vi.useFakeTimers();
  const submitted = page.handleSubmit(new Event('submit'));
  await vi.advanceTimersByTimeAsync(600);
  await submitted;
  await page.updateComplete;
  return { page, fetch };
}

const refused = () => Response.json({ error: 'Failed to login' }, { status: 401 });

describe('a sign-in name with whitespace around it', () => {
  it.each([
    ['a space after it', 'ada@example.com '],
    ['a space before it', ' ada@example.com'],
    ['a tab', 'ada@example.com\t'],
    ['a line break', 'ada@example.com\n'],
    ['a carriage return and a line break', 'ada@example.com\r\n'],
    ['a no-break space', 'ada@example.com\u00a0'],
    ['an ideographic space', 'ada@example.com\u3000'],
    ['a line separator', 'ada@example.com\u2028'],
    ['a byte order mark', '\ufeffada@example.com'],
    ['a next line', 'ada@example.com\u0085'],
  ])('is sent, and shown, without it: %s', async (_what, name) => {
    const { page, fetch } = await signIn(name, refused);

    expect(fetch).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetch.mock.calls[0][1].body)).username).toBe('ada@example.com');
    expect((page.renderRoot.querySelector('#username') as HTMLInputElement).value).toBe('ada@example.com');
  });

  it('is the name the app is told has signed in', async () => {
    const signedIn = vi.fn();
    window.addEventListener('user-logged-in', signedIn, { once: true });
    await signIn(' ada@example.com ', () => Response.json({ ok: true }));
    window.removeEventListener('user-logged-in', signedIn);

    expect(signedIn.mock.calls[0]?.[0].detail.username).toBe('ada@example.com');
  });

  it('is no name when there is nothing else', async () => {
    const { page, fetch } = await signIn('   ', refused);

    expect(fetch).not.toHaveBeenCalled();
    expect((page.renderRoot.querySelector('#username') as HTMLInputElement).value).toBe('');
  });
});

describe('a sign-in name with whitespace in it', () => {
  it.each([
    ['a space inside it', 'ada @example.com'],
    ['a no-break space inside it', 'ada\u00a0@example.com'],
    ['two addresses', 'ada@example.com bob@example.com'],
    ['a NUL', 'ada@example.com\u0000'],
    ['a DEL', 'ada@example.com\u007f'],
    ['a master login with a space in it', 'ada@example.com *admin'],
    ['angle brackets and a space', '<ada@example.com >'],
  ])('is not sent, and the form says why: %s', async (_what, name) => {
    const { page, fetch } = await signIn(name, refused);

    expect(fetch).not.toHaveBeenCalled();
    expect(text(page, '.error-text')).toBe('login.addressHasSpaces');
  });

  it('marks the field until the name is typed again', async () => {
    const { page } = await signIn('ada @example.com', refused);
    const field = page.renderRoot.querySelector('#username') as HTMLInputElement;
    expect(field.getAttribute('aria-invalid')).toBe('true');

    field.value = 'ada@example.com';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await page.updateComplete;
    expect(field.getAttribute('aria-invalid')).toBe('false');
  });

  it('is said the same way when it is the server that refuses the name', async () => {
    const { page } = await signIn('ada@example.com', () => Response.json(
      { error: 'Login name must not contain whitespace', code: 'invalid_login_name' },
      { status: 400 },
    ));

    expect(text(page, '.error-text')).toBe('login.addressHasSpaces');
  });
});

describe('a sign-in name without whitespace', () => {
  it.each([
    'ada@example.com',
    'jdoe',
    'ada@example.com*admin',
    'ada@example.com@admin',
    'jörg@example.com',
    '用户@例子.中国',
    "o'brien_j-r.x+lists@example.com",
  ])('is sent as it was typed: %s', async (name) => {
    const { fetch } = await signIn(name, refused);

    expect(fetch).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetch.mock.calls[0][1].body)).username).toBe(name);
  });
});
