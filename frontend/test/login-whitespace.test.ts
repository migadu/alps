/**
 * A sign-in name with whitespace in it is stopped at the form.
 *
 * No account signs in with such a name, and the server refuses it. The form
 * posted whatever was typed, a space after the address included, and a mail
 * server that tidies the name up signed the user in to a session that could
 * not send. The form now says what is wrong with the name and sends nothing,
 * so the user corrects it there. It changes nothing in the name itself: what
 * is posted is what was typed.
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

describe('a sign-in name with whitespace in it', () => {
  it.each([
    ['a space after it', 'ada@example.com '],
    ['a space before it', ' ada@example.com'],
    ['a space inside it', 'ada @example.com'],
    ['only spaces', '   '],
    ['a tab', 'ada@example.com\t'],
    ['a line break', 'ada@example.com\n'],
    ['a carriage return and a line break', 'ada@example.com\r\n'],
    ['a no-break space', 'ada@example.com\u00a0'],
    ['an ideographic space', 'ada@example.com\u3000'],
    ['a line separator', 'ada@example.com\u2028'],
    ['a byte order mark', '\ufeffada@example.com'],
    ['a next line', 'ada@example.com\u0085'],
    ['a NUL', 'ada@example.com\u0000'],
    ['a DEL', 'ada@example.com\u007f'],
    ['a bare name and a space', 'jdoe '],
    ['a master login with a space in it', 'ada@example.com *admin'],
    ['angle brackets and a space', '<ada@example.com >'],
  ])('is not sent, and the form says why: %s', async (_what, name) => {
    const { page, fetch } = await signIn(name, refused);

    expect(fetch).not.toHaveBeenCalled();
    expect(text(page, '.error-text')).toBe('login.addressHasSpaces');
  });

  it('marks the field until the name is typed again', async () => {
    const { page } = await signIn('ada@example.com ', refused);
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
