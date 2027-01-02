/**
 * The senders whose remote content loads without asking, as the server keeps
 * them. Each change answers with the whole list, which replaces the one held.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrustedSendersStore } from '../src/store/trusted-senders-store';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let requests: { url: string; method: string; body?: string; headers: Headers }[] = [];

function serve(handler: (url: string, method: string) => Response | Promise<Response>) {
  requests = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    requests.push({ url: String(url), method, body: init.body as string | undefined, headers: new Headers(init.headers) });
    return handler(String(url), method);
  }));
}

afterEach(() => {
  window.dispatchEvent(new CustomEvent('session-cleared'));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the trusted senders', () => {
  it('load fills senders and limit', async () => {
    serve(() => json(200, { senders: [{ address: 'ada@example.com', name: 'Ada' }], limit: 150 }));
    const store = new TrustedSendersStore();
    expect(store.getState()).toEqual({ senders: [], limit: 200, loaded: false });
    const changes = vi.fn();
    store.addEventListener('change', changes);
    await store.load();
    expect(requests.map(r => `${r.method} ${r.url}`)).toEqual(['GET /settings/trusted-senders']);
    expect(store.getState()).toEqual({ senders: [{ address: 'ada@example.com', name: 'Ada' }], limit: 150, loaded: true });
    expect(changes).toHaveBeenCalled();
  });

  it('add POSTs and replaces the list with the response', async () => {
    serve((_url, method) => method === 'POST'
      ? json(200, { senders: [{ address: 'ada@example.com' }, { address: 'grace@example.com', name: 'Grace' }], limit: 200 })
      : json(200, { senders: [{ address: 'ada@example.com' }], limit: 200 }));
    const store = new TrustedSendersStore();
    await store.load();
    await store.add({ address: 'grace@example.com', name: 'Grace' });
    const post = requests[1];
    expect(`${post.method} ${post.url}`).toBe('POST /settings/trusted-senders');
    expect(post.headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(post.body!)).toEqual({ address: 'grace@example.com', name: 'Grace' });
    expect(store.getState().senders).toEqual([{ address: 'ada@example.com' }, { address: 'grace@example.com', name: 'Grace' }]);
    expect(store.getState().loaded).toBe(true);
  });

  it('add rejects with trusted_sender_exists on 409', async () => {
    serve(() => json(409, { error: 'trusted_sender_exists' }));
    const store = new TrustedSendersStore();
    await expect(store.add({ address: 'ada@example.com' })).rejects.toThrow('trusted_sender_exists');
  });

  it('add rejects with a code of its own when the server is not reached', async () => {
    serve(() => { throw new Error('offline'); });
    const store = new TrustedSendersStore();
    await expect(store.add({ address: 'ada@example.com' })).rejects.toThrow('trusted_senders_unavailable');
  });

  it('remove DELETEs /settings/trusted-senders/<encoded address>', async () => {
    serve(() => json(200, { senders: [], limit: 200 }));
    const store = new TrustedSendersStore();
    await store.remove('a/b+c@example.com');
    expect(requests.map(r => `${r.method} ${r.url}`)).toEqual(['DELETE /settings/trusted-senders/a%2Fb%2Bc%40example.com']);
    expect(requests[0].headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(store.getState()).toMatchObject({ senders: [], loaded: true });
  });

  it('has ignores case', async () => {
    serve(() => json(200, { senders: [{ address: 'Ada@Example.com' }], limit: 200 }));
    const store = new TrustedSendersStore();
    expect(store.has('ada@example.com')).toBe(false);
    await store.load();
    expect(store.has('ada@example.com')).toBe(true);
    expect(store.has('ADA@EXAMPLE.COM')).toBe(true);
    expect(store.has('ada@example.co')).toBe(false);
  });

  it('keeps a change made while an older read was out', async () => {
    let release!: () => void;
    serve(async (_url, method) => {
      if (method === 'POST') return json(200, { senders: [{ address: 'ada@example.com' }], limit: 200 });
      await new Promise<void>(resolve => { release = resolve; });
      return json(200, { senders: [], limit: 200 });
    });
    const store = new TrustedSendersStore();
    const read = store.load();
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    await store.add({ address: 'ada@example.com' });
    release();
    await read;
    expect(store.has('ada@example.com')).toBe(true);
  });

  it('keeps the list when a 200 answer is not one', async () => {
    let page = false;
    serve(() => page
      ? new Response('<html>Sign in</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })
      : json(200, { senders: [{ address: 'ada@example.com' }], limit: 200 }));
    const store = new TrustedSendersStore();
    await store.load();
    page = true;
    await expect(store.load()).rejects.toThrow('trusted_senders_unavailable');
    await expect(store.remove('ada@example.com')).rejects.toThrow('trusted_senders_unavailable');
    expect(store.getState()).toEqual({ senders: [{ address: 'ada@example.com' }], limit: 200, loaded: true });
  });

  for (const order of ['older first', 'newer first'] as const) {
    it(`keeps the newer of two reads out together, answered ${order}`, async () => {
      const releases: (() => void)[] = [];
      const lists = [[{ address: 'ada@example.com' }], [{ address: 'grace@example.com' }]];
      serve(async () => {
        const senders = lists.shift()!;
        await new Promise<void>(resolve => releases.push(resolve));
        return json(200, { senders, limit: 200 });
      });
      const store = new TrustedSendersStore();
      const older = store.load();
      const newer = store.load();
      await vi.waitFor(() => expect(releases).toHaveLength(2));
      if (order === 'older first') { releases[0](); await older; releases[1](); await newer; }
      else { releases[1](); await newer; releases[0](); await older; }
      expect(store.getState().senders).toEqual([{ address: 'grace@example.com' }]);
    });
  }

  it('forgets the list when the session ends, and drops a read that answers after', async () => {
    let release!: () => void;
    let first = true;
    serve(async () => {
      if (!first) await new Promise<void>(resolve => { release = resolve; });
      first = false;
      return json(200, { senders: [{ address: 'ada@example.com' }], limit: 200 });
    });
    const store = new TrustedSendersStore();
    await store.load();
    expect(store.has('ada@example.com')).toBe(true);

    const read = store.load();
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    window.dispatchEvent(new CustomEvent('session-cleared'));
    expect(store.getState()).toEqual({ senders: [], limit: 200, loaded: false });
    release();
    await read;
    expect(store.getState().loaded).toBe(false);
    expect(store.has('ada@example.com')).toBe(false);
  });

  it('says whether a read is under way, and whether the last one failed', async () => {
    let release!: () => void;
    let fail = false;
    serve(() => fail
      ? json(502, { error: 'trusted_senders_unavailable' })
      : new Promise(resolve => { release = () => resolve(json(200, { senders: [], limit: 200 })); }));
    const store = new TrustedSendersStore();
    expect(store.getLoadState()).toEqual({ loading: false, failed: false });
    const changes = vi.fn();
    store.addEventListener('change', changes);

    release = undefined!;
    const read = store.load();
    expect(store.getLoadState()).toEqual({ loading: true, failed: false });
    expect(changes).toHaveBeenCalled();
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    release();
    await read;
    expect(store.getLoadState()).toEqual({ loading: false, failed: false });

    fail = true;
    await expect(store.load()).rejects.toThrow('trusted_senders_unavailable');
    expect(store.getLoadState()).toEqual({ loading: false, failed: true });

    // Any answer that carries the list clears it.
    fail = false;
    release = undefined!;
    const again = store.load();
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    release();
    await again;
    expect(store.getLoadState()).toEqual({ loading: false, failed: false });

    // A session's state goes with it.
    fail = true;
    await store.load().catch(() => {});
    window.dispatchEvent(new CustomEvent('session-cleared'));
    expect(store.getLoadState()).toEqual({ loading: false, failed: false });
  });

  it('matches an address whatever form its domain is written in', async () => {
    serve(() => json(200, { senders: [{ address: 'ada@xn--bcher-kva.example' }], limit: 200 }));
    const store = new TrustedSendersStore();
    await store.load();
    expect(store.has('ada@bücher.example')).toBe(true);
    expect(store.has('ADA@XN--BCHER-KVA.example')).toBe(true);
    expect(store.has('ada@bucher.example')).toBe(false);
  });

  it('forgets the list when another account signs in, and drops an answer meant for the last one', async () => {
    let release!: () => void;
    let hold = false;
    serve(() => hold
      ? new Promise(resolve => { release = () => resolve(json(200, { senders: [{ address: 'ada@example.com' }], limit: 200 })); })
      : json(200, { senders: [{ address: 'ada@example.com' }], limit: 200 }));
    const store = new TrustedSendersStore();
    await store.load();
    expect(store.has('ada@example.com')).toBe(true);

    window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: 'grace@example.com' } }));
    expect(store.getState()).toEqual({ senders: [], limit: 200, loaded: false });

    hold = true;
    release = undefined!;
    const read = store.load();
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: 'ada@example.com' } }));
    release();
    await read;
    expect(store.getState().loaded).toBe(false);
    expect(store.getLoadState()).toEqual({ loading: false, failed: false });
  });
});

