// What the pages a sign-in waits on for its second factor share: the page for
// the security key, and the page for a code, from an authenticator app or a
// recovery code.

import { setLoginNotice } from './login-notice';

/** A POST's answer, with its body read as JSON: `null` when it was not JSON,
 * as from a proxy's error page. */
export interface Answer {
  ok: boolean;
  status: number;
  body: any;
}

/** Null when there was no answer at all: offline, or a dropped connection. */
export async function post(url: string, init: RequestInit = {}): Promise<Answer | null> {
  let response: Response;
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  try {
    response = await fetch(url, { ...init, headers, method: 'POST' });
  } catch {
    return null;
  }
  let body: any = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { ok: response.ok, status: response.status, body };
}

/** The server, or a proxy in front of it, could not answer: not a verdict on
 * the key or the code. */
export const isOutage = (answer: Answer) => answer.status >= 500 || (answer.ok && answer.body === null);

/** The page for the key, and the page for a code. */
export const KEY_PAGE = '#/login/webauthn';
export const CODE_PAGE = '#/login/totp';

/**
 * The page a sign-in goes to once its password is accepted and a second
 * factor is asked for. The server names the code when no key will be asked
 * for, so the code's page is shown at once, not the key's page first. With
 * nothing named it is the key's page, which finds its own way to the code.
 */
export const secondFactorPage = (answer: { second_factor?: unknown } | null | undefined) =>
  answer?.second_factor === 'totp' ? CODE_PAGE : KEY_PAGE;

/**
 * The password was accepted; the pending sign-in it left behind has expired
 * or is gone, so there is no second factor left to check. The login page says
 * why the password is asked for again.
 */
export function forgetPendingSignIn() {
  try {
    sessionStorage.removeItem('pending_2fa_username');
    sessionStorage.removeItem('pending_2fa_is_switch');
  } catch {}
  setLoginNotice('secondFactorExpired');
}

/**
 * The second factor was given: on to the mailbox, as the sign-in or account
 * switch that waited for it meant. `current` says whether the page is still
 * the one that gave it. The timer is the caller's to cancel when it leaves.
 */
export function completeSignIn(result: any, current: () => boolean): ReturnType<typeof setTimeout> {
  let isSwitch = false;
  try {
    isSwitch = sessionStorage.getItem('pending_2fa_is_switch') === '1';
    sessionStorage.removeItem('pending_2fa_is_switch');
  } catch {}

  let username = result?.username;
  if (!username) {
    try {
      username = sessionStorage.getItem('pending_2fa_username') || '';
      sessionStorage.removeItem('pending_2fa_username');
    } catch {}
  } else {
    try {
      sessionStorage.removeItem('pending_2fa_username');
    } catch {}
  }

  return setTimeout(() => {
    if (!current()) return;
    window.dispatchEvent(new CustomEvent('user-logged-in', {
      detail: { username }
    }));
    window.location.hash = '/mailbox/INBOX';
    if (isSwitch && typeof window.location.reload === 'function') {
      try {
        window.location.reload();
      } catch {}
    }
  }, 500);
}
