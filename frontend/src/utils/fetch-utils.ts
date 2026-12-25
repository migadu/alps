import { noteVersion } from '../services/app-update';

/**
 * Encodes a value for use as a single path segment in a backend URL when the
 * value may itself contain the `/` character — e.g. an IMAP mailbox name like
 * Gmail's `[Gmail]/All Mail`, or a CardDAV/CalDAV object path (`.../uid.vcf`).
 *
 * Go's net/http.ServeMux decodes `%2F` back to `/` before routing, which would
 * split a single-segment `{param}` wildcard and make the request 404. We
 * therefore double-encode: the extra layer survives ServeMux's one decode as a
 * literal `%2F` (so the segment is not split), and the backend handler undoes it
 * with a single `url.PathUnescape`. This is a no-op for values without special
 * characters. See GitHub issue #4.
 *
 * Only use this for a URL *path segment*; values sent in a request body or query
 * string must be sent verbatim, not double-encoded.
 */
export function encodePathParam(value: string): string {
  return encodeURIComponent(encodeURIComponent(value));
}

/**
 * A backend answer that was not 2xx, with its status kept, so a caller can
 * tell a refusal it has words for from a failure it has none for.
 */
export class HttpStatusError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpStatusError';
    this.status = status;
  }
}

/**
 * Was this a save the server refused because the event or contact had been
 * saved elsewhere since it was opened here?
 *
 * Not a failed request: pressing Save again is the wrong answer to it, because
 * the next attempt would read the other device's version and overwrite it. The
 * message says so instead, and the user looks at what was written first.
 */
export function isVersionConflict(error: unknown): boolean {
  return error instanceof HttpStatusError && error.status === 412;
}

/**
 * Was this a write to an event or task that is no longer there, most often
 * deleted on another device since the page read it?
 *
 * Not a failure either, and nothing to log: the message says where it went,
 * and the page reads again.
 */
export function isGone(error: unknown): boolean {
  return error instanceof HttpStatusError && error.status === 404;
}

/**
 * May a write that failed have been made anyway?
 *
 * A timeout, a lost connection or a 5xx says nothing about what the server
 * did, so a caller that rolls its screen back must read the stored state
 * instead of trusting the rollback. A 4xx is the server's answer: it refused.
 */
export function outcomeUnknown(error: unknown): boolean {
  return !(error instanceof HttpStatusError) || error.status >= 500 || error.status === 408;
}

/**
 * Did this fail because the session has ended?
 *
 * `fetchWithTimeout` has already announced it, and the user is on the way to
 * the login screen with a notice saying why. A failure message of the caller's
 * own beside that notice — "check your connection" — sends them looking for a
 * fault they do not have.
 */
export function isSessionExpiry(error: unknown): boolean {
  return error instanceof HttpStatusError && error.status === 401;
}

/**
 * Options for a request nobody is waiting for, such as a body the reader reads
 * ahead of the user. The server does its mail work on the session's second
 * connection, so that what the user opens meanwhile does not wait behind it.
 */
export const BACKGROUND_REQUEST: RequestInit = { headers: { 'X-Alps-Background': '1' } };

/**
 * Upstream answers worth another attempt: the backend saying "not now" rather
 * than "no". A deploy rolling or an upstream connection being re-established
 * produces exactly these, briefly, and without a retry that blip reached the
 * person as a failed listing plus the offline banner.
 */
const RETRY_STATUSES = new Set([502, 503, 504]);
/** Two extra attempts, backing off. Short enough that a real outage still fails
 * fast rather than leaving the UI spinning. */
const RETRY_DELAYS_MS = [250, 1000];

/**
 * Waits out the backoff before a retry, or rejects with the caller's reason the
 * moment the caller gives up.
 */
function backOff(ms: number, caller: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    caller?.throwIfAborted();
    const stop = () => {
      clearTimeout(id);
      reject(caller!.reason);
    };
    const id = setTimeout(() => {
      caller?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    caller?.addEventListener('abort', stop, { once: true });
  });
}

/**
 * Aborts an attempt, with the caller's reason, when the caller's signal aborts.
 * Returns what stops it following.
 */
function follow(caller: AbortSignal | null, attempt: AbortController): () => void {
  if (!caller) return () => {};
  const abort = () => attempt.abort(caller.reason);
  caller.addEventListener('abort', abort, { once: true });
  return () => caller.removeEventListener('abort', abort);
}

/**
 * How many requests made without `background` are open: the ones somebody is
 * waiting on. The server runs a session's mail requests one at a time, on its
 * one connection to the mail server, so a request nobody is waiting for that
 * is sent meanwhile (the list's sender verdicts) is one more for them to wait
 * behind. Such requests ask {@link foregroundSettled} before they go.
 */
let foreground = 0;
let settledWaiters: (() => void)[] = [];

function foregroundEnded() {
  foreground--;
  if (foreground > 0 || settledWaiters.length === 0) return;
  // A moment later, and only if nothing has started since: the answer to one
  // request often leads straight to the next (a message, then its body).
  setTimeout(() => {
    if (foreground > 0) return;
    const waiters = settledWaiters;
    settledWaiters = [];
    waiters.forEach(resolve => resolve());
  }, 0);
}

/** Resolves once no request made without `background` is open. */
export function foregroundSettled(): Promise<void> {
  if (foreground === 0) return Promise.resolve();
  return new Promise(resolve => settledWaiters.push(resolve));
}

/**
 * `background` marks a request nobody is waiting on, which
 * {@link foregroundSettled} does not wait for.
 */
export async function fetchWithTimeout(
  url: RequestInfo | URL,
  options: RequestInit = {},
  timeoutMs: number = 25000,
  { background = false }: { background?: boolean } = {},
): Promise<Response> {
  if (background) return fetchAttempts(url, options, timeoutMs);
  foreground++;
  try {
    return await fetchAttempts(url, options, timeoutMs);
  } finally {
    foregroundEnded();
  }
}

async function fetchAttempts(url: RequestInfo | URL, options: RequestInit, timeoutMs: number): Promise<Response> {
  // Only a GET is replayed. It is the one method here with no side effect; a
  // replayed POST could send a message or apply a move twice.
  const method = (options.method ?? (url instanceof Request ? url.method : 'GET')).toUpperCase();
  // A non-JSON write needs a header that a browser form cannot supply.
  // Leave the composer's own account header and multipart boundary alone.
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const headers = new Headers(options.headers ?? (url instanceof Request ? url.headers : undefined));
    if (headers.get('Content-Type') !== 'application/json' && !headers.get('X-Alps-Account')) {
      headers.set('X-Requested-With', 'XMLHttpRequest');
      options = { ...options, headers };
    }
  }
  const attempts = method === 'GET' ? RETRY_DELAYS_MS.length + 1 : 1;
  // The caller's own signal: a page that closed, or a newer read that replaced
  // this one. Each attempt sends a signal of its own, for the deadline, and
  // that signal follows the caller's, which it would otherwise replace.
  const caller = options.signal === undefined && url instanceof Request ? url.signal : options.signal ?? null;

  let response!: Response;
  let controller!: AbortController;
  let unfollow = () => {};
  for (let attempt = 0; attempt < attempts; attempt++) {
    const isLast = attempt === attempts - 1;
    // Rejects with the caller's reason, as fetch does, and sends nothing.
    caller?.throwIfAborted();
    const current = new AbortController();
    controller = current;
    unfollow = follow(caller, current);
    const id = setTimeout(() => current.abort(), timeoutMs);
    try {
      response = await fetch(url, { ...options, signal: current.signal });
      // A settled fetch can still be abandoned before we handle its result.
      caller?.throwIfAborted();
    } catch (error) {
      unfollow();
      // The caller let go: nothing failed, so nothing is replayed or announced.
      caller?.throwIfAborted();
      // A dropped connection is retried; a timeout is NOT, because the caller
      // has already waited the whole budget and a replay would multiply it.
      if (error instanceof TypeError && !isLast) {
        await backOff(RETRY_DELAYS_MS[attempt], caller);
        continue;
      }
      if (error instanceof TypeError || (error as Error).name === 'AbortError') {
        window.dispatchEvent(new CustomEvent('network-error'));
      }
      throw error;
    } finally {
      clearTimeout(id);
    }

    if (RETRY_STATUSES.has(response.status) && !isLast) {
      // Nothing will read the refused attempt's body; release its connection.
      unfollow();
      current.abort();
      await backOff(RETRY_DELAYS_MS[attempt], caller);
      continue;
    }
    break;
  }

  // The deadline covers the BODY too. It used to be cleared the moment headers
  // arrived, after which every caller read the body (`res.json()` in some fifty
  // places) with no timeout at all: a response that sent its headers and then
  // stalled hung that call forever, spinner up. A fresh budget rather than what
  // was left of the first, so a slow answer that took most of it to START is not
  // cut off while it streams. Aborting once the body has been read is a no-op,
  // so nothing needs to clear this. The caller's signal cancels the body read
  // until then.
  const bodyController = controller;
  const stopFollowing = unfollow;
  setTimeout(() => {
    bodyController.abort();
    stopFollowing();
  }, timeoutMs);

  if (RETRY_STATUSES.has(response.status)) {
    // Announced only once the retries are spent, so a blip that healed itself
    // never raises the offline banner.
    window.dispatchEvent(new CustomEvent('network-error'));
  }
    // An expired session, announced once here rather than at every call site.
    //
    // The mail services each handle their own 401 and will dispatch this a
    // second time; app-root's handler is idempotent, so that is harmless. What
    // it fixes is the PLUGINS: not one line in caldav, carddav, gpg,
    // managesieve or password mentioned 401 or `auth-error`. A session expiring
    // while the user was on Calendar or Contacts produced a generic "Failed to
    // fetch events", over and over, with no sign-out and no explanation —
    // while the same expiry on the mail tab returned them to the login screen
    // immediately.
    //
    // NOT for the login endpoint, which answers 401 for a wrong password;
    // login-page deliberately uses bare `fetch` and must keep doing so, or a
    // failed sign-in would raise a session-expired notice over its own error.
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('auth-error'));
    }
  // Every API answer names the build the server serves. The dev server runs
  // the code being edited, whatever build the backend embeds, so it never asks.
  if (!import.meta.env.DEV) noteVersion(response);
  return response;
}
