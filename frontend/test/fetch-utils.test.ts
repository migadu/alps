import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodePathParam, fetchWithTimeout, foregroundSettled } from '../src/utils/fetch-utils';
import { encodeMailboxPath } from '../src/utils/folders';

describe('encodePathParam', () => {
  it('encodes twice, so the decode before routing leaves the slash encoded', () => {
    expect(encodePathParam('[Gmail]/All Mail')).toBe('%255BGmail%255D%252FAll%2520Mail');
    const afterRouting = decodeURIComponent(encodePathParam('Work/Clients'));
    expect(afterRouting).toBe('Work%2FClients');
    expect(afterRouting).not.toContain('/');
  });

  it('round-trips through both decodes', () => {
    for (const value of ['Work/Clients', 'a b', 'ünïcødé', '100%', 'a+b', 'x?y#z', 'addressbook/abc.vcf']) {
      expect(decodeURIComponent(decodeURIComponent(encodePathParam(value))), value).toBe(value);
    }
  });

  it('leaves an ordinary name alone', () => {
    expect(encodePathParam('INBOX')).toBe('INBOX');
  });

  it('agrees with the mailbox path encoder', () => {
    for (const value of ['INBOX', '[Gmail]/Sent Mail', 'Déjà vu']) {
      expect(encodeMailboxPath(value)).toBe(encodePathParam(value));
    }
  });
});

describe('fetchWithTimeout', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let networkErrors: Event[];
  let authErrors: Event[];
  const onNetwork = (e: Event) => networkErrors.push(e);
  const onAuth = (e: Event) => authErrors.push(e);
  const answer = (status: number) => new Response(null, { status });

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    networkErrors = [];
    authErrors = [];
    window.addEventListener('network-error', onNetwork);
    window.addEventListener('auth-error', onAuth);
  });

  afterEach(() => {
    window.removeEventListener('network-error', onNetwork);
    window.removeEventListener('auth-error', onAuth);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('marks form and empty writes while preserving caller headers', async () => {
    fetchMock.mockResolvedValue(answer(200));
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const headers = { Accept: 'application/json' };
      await fetchWithTimeout('/thing', { method, headers, body: method === 'POST' ? new FormData() : undefined });
      const sent = new Headers(fetchMock.mock.lastCall![1].headers);
      expect(sent.get('X-Requested-With')).toBe('XMLHttpRequest');
      expect(sent.get('Accept')).toBe('application/json');
      expect(sent.has('Content-Type')).toBe(false);
      expect(headers).toEqual({ Accept: 'application/json' });
    }
  });

  it('retries a GET that met a 502, 503 or 504, and returns what followed', async () => {
    for (const status of [502, 503, 504]) {
      fetchMock.mockReset();
      networkErrors.length = 0;
      fetchMock.mockResolvedValueOnce(answer(status)).mockResolvedValueOnce(answer(200));
      const pending = fetchWithTimeout('/mailboxes');
      await vi.runAllTimersAsync();
      expect((await pending).status, String(status)).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      // A blip that healed itself must not raise the offline banner.
      expect(networkErrors).toHaveLength(0);
    }
  });

  it('gives up after two retries and announces the outage once', async () => {
    fetchMock.mockImplementation(async () => answer(503));
    const pending = fetchWithTimeout('/mailboxes');
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(networkErrors).toHaveLength(1);
  });

  it('releases each refused attempt and gives the next its own signal', async () => {
    const signals: AbortSignal[] = [];
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      signals.push(init.signal!);
      return answer(signals.length === 1 ? 503 : 200);
    });
    const pending = fetchWithTimeout('/mailboxes');
    await vi.runAllTimersAsync();
    await pending;
    expect(signals).toHaveLength(2);
    expect(signals[0]).not.toBe(signals[1]);
    expect(signals[0].aborted).toBe(true);
  });

  it('never replays a request with side effects', async () => {
    // A replayed POST could send a message or apply a move twice.
    for (const method of ['POST', 'post', 'PUT', 'DELETE']) {
      fetchMock.mockReset();
      networkErrors.length = 0;
      fetchMock.mockResolvedValue(answer(503));
      const response = await fetchWithTimeout('/messages', { method });
      expect(response.status, method).toBe(503);
      expect(fetchMock, method).toHaveBeenCalledTimes(1);
      expect(networkErrors, method).toHaveLength(1);
    }
  });

  it('retries a dropped connection', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(answer(200));
    const pending = fetchWithTimeout('/mailboxes');
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(networkErrors).toHaveLength(0);
  });

  it('rethrows a connection that stays down, after announcing it once', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const pending = fetchWithTimeout('/mailboxes');
    const outcome = expect(pending).rejects.toBeInstanceOf(TypeError);
    await vi.runAllTimersAsync();
    await outcome;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(networkErrors).toHaveLength(1);
  });

  it('does not replay a request that timed out', async () => {
    // The caller has already waited the whole budget; a replay would multiply it.
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const pending = fetchWithTimeout('/slow', {}, 1000);
    const outcome = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(1000);
    await outcome;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(networkErrors).toHaveLength(1);
  });

  it('announces an expired session and still hands the 401 back', async () => {
    fetchMock.mockResolvedValue(answer(401));
    const response = await fetchWithTimeout('/calendar/events');
    expect(response.status).toBe(401);
    expect(authErrors).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('says nothing for an ordinary success or refusal', async () => {
    fetchMock.mockResolvedValueOnce(answer(200)).mockResolvedValueOnce(answer(404));
    await fetchWithTimeout('/a');
    await fetchWithTimeout('/b');
    expect(networkErrors).toHaveLength(0);
    expect(authErrors).toHaveLength(0);
  });

  it('keeps the deadline running while the body is read', async () => {
    // Headers can arrive and the body then stall; the budget covers both.
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      signal = init.signal!;
      return answer(200);
    });
    await fetchWithTimeout('/big', {}, 1000);
    expect(signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(999);
    expect(signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signal!.aborted).toBe(true);
  });

  describe("the caller's own signal", () => {
    // As fetch itself does: an aborted signal rejects with its reason.
    const answerUnlessAborted = (status: number) => (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        if (init.signal!.aborted) return reject(init.signal!.reason);
        init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
        resolve(answer(status));
      });
    const hangUntilAborted = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
      });

    // A request left open would hold foregroundSettled for the tests after;
    // its deadline ends it.
    afterEach(async () => {
      await vi.runAllTimersAsync();
    });

    it('cancels the request in flight, with the reason the caller gave', async () => {
      // A calendar page that closed, or a newer read that replaced this one.
      fetchMock.mockImplementation(hangUntilAborted);
      const caller = new AbortController();
      const outcome = fetchWithTimeout('/calendar/linked-event', { signal: caller.signal }).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(0);
      const reason = new DOMException('replaced by a newer read', 'AbortError');
      caller.abort(reason);
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
      expect(await outcome).toBe(reason);
      // The caller let go of it: nothing went wrong with the connection.
      expect(networkErrors).toHaveLength(0);
    });

    it('cancels a POST in flight', async () => {
      fetchMock.mockImplementation(hangUntilAborted);
      const caller = new AbortController();
      const outcome = fetchWithTimeout('/calendar/availability', { method: 'POST', signal: caller.signal }).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(0);
      caller.abort();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
      expect(await outcome).toMatchObject({ name: 'AbortError' });
      expect(networkErrors).toHaveLength(0);
    });

    it('sends nothing for a caller that has already given up', async () => {
      fetchMock.mockImplementation(answerUnlessAborted(200));
      const caller = new AbortController();
      caller.abort();
      const outcome = fetchWithTimeout('/calendar/storage/items', { signal: caller.signal }).catch((error: unknown) => error);
      await vi.runAllTimersAsync();
      expect(await outcome).toMatchObject({ name: 'AbortError' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(networkErrors).toHaveLength(0);
    });

    it.each([
      ['a 503', () => Promise.resolve(answer(503))],
      ['a dropped connection', () => Promise.reject(new TypeError('Failed to fetch'))],
    ])('stops retrying at once when the caller gives up after %s', async (_name, firstAttempt) => {
      fetchMock.mockImplementationOnce(firstAttempt).mockImplementation(answerUnlessAborted(200));
      const caller = new AbortController();
      const outcome = fetchWithTimeout('/calendar/storage/items', { signal: caller.signal }).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      // Inside the backoff before the second attempt.
      caller.abort();
      await vi.advanceTimersByTimeAsync(0);
      await vi.runAllTimersAsync();
      expect(await outcome).toMatchObject({ name: 'AbortError' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(networkErrors).toHaveLength(0);
    });

    it('cancels before entering the backoff for a settled 503', async () => {
      fetchMock.mockResolvedValue(answer(503));
      const caller = new AbortController();
      const reason = Error('replaced by a newer read');
      const rejected = vi.fn();
      const outcome = fetchWithTimeout('/calendar/storage/items', { signal: caller.signal }).catch(rejected);
      // Fetch has settled, and its result has not reached the wrapper yet.
      caller.abort(reason);
      await vi.advanceTimersByTimeAsync(0);
      expect(rejected).toHaveBeenCalledExactlyOnceWith(reason);
      await outcome;
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(networkErrors).toHaveLength(0);
    });

    it('suppresses the offline notice when a caller abandons a settled final response', async () => {
      fetchMock.mockResolvedValue(answer(503));
      const caller = new AbortController();
      const reason = Error('editor closed');
      const outcome = fetchWithTimeout('/calendar/availability', { method: 'POST', signal: caller.signal });
      caller.abort(reason);
      await expect(outcome).rejects.toBe(reason);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(networkErrors).toHaveLength(0);
    });

    it('uses the caller reason when cancellation overtakes a fetch rejection', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
      const caller = new AbortController();
      const reason = Error('replaced by a newer read');
      const outcome = fetchWithTimeout('/calendar/storage/items', { signal: caller.signal });
      caller.abort(reason);
      await expect(outcome).rejects.toBe(reason);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(networkErrors).toHaveLength(0);
    });

    it('lets an explicit null override an aborted Request signal', async () => {
      fetchMock.mockResolvedValue(answer(200));
      const caller = new AbortController();
      const request = new Request(new URL('/calendar/storage/items', window.location.href), { signal: caller.signal });
      caller.abort();
      await expect(fetchWithTimeout(request)).rejects.toBe(caller.signal.reason);
      expect(fetchMock).not.toHaveBeenCalled();
      await expect(fetchWithTimeout(request, { signal: null })).resolves.toMatchObject({ status: 200 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('still cancels the body read once the headers are in', async () => {
      fetchMock.mockImplementation(answerUnlessAborted(200));
      const caller = new AbortController();
      await fetchWithTimeout('/calendar/storage/items', { signal: caller.signal });
      const signal: AbortSignal = fetchMock.mock.calls[0][1].signal;
      expect(signal.aborted).toBe(false);
      caller.abort();
      expect(signal.aborted).toBe(true);
    });

    it('keeps its own deadline when the caller has a signal of its own', async () => {
      fetchMock.mockImplementation(hangUntilAborted);
      const caller = new AbortController();
      const outcome = fetchWithTimeout('/slow', { signal: caller.signal }, 1000).catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(1000);
      expect(await outcome).toMatchObject({ name: 'AbortError' });
      expect(caller.signal.aborted).toBe(false);
      // A deadline that passed is the network's fault, and is announced.
      expect(networkErrors).toHaveLength(1);
    });
  });

  it('says when no request somebody waits on is open, whatever is open in the background', async () => {
    let answerForeground!: () => void;
    fetchMock.mockImplementation((url: string) => url === '/open'
      ? new Promise<Response>((r) => (answerForeground = () => r(answer(200))))
      : new Promise<Response>(() => {}));
    void fetchWithTimeout('/verdicts', {}, 60_000, { background: true });
    let settled = false;
    await foregroundSettled().then(() => (settled = true));
    expect(settled).toBe(true);

    const opening = fetchWithTimeout('/open', {}, 60_000);
    settled = false;
    const waiting = foregroundSettled().then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(10);
    expect(settled).toBe(false);

    answerForeground();
    await opening;
    await vi.advanceTimersByTimeAsync(0);
    await waiting;
    expect(settled).toBe(true);
  });
});
