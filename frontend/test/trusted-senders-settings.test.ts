/**
 * Settings › Reading › Trusted senders.
 *
 * The senders whose remote content loads without asking, listed under the
 * dropdown while "Load from trusted senders" is chosen. Each is added or
 * removed on the server as its Save or its bin is pressed; the form refuses
 * what the server would refuse, and says why the server refused the rest.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/components/alps-trusted-senders-settings';
import { trustedSendersStore, type TrustedSender } from '../src/store/trusted-senders-store';
import { cleanup, click, mount, shadow, shadowAll, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string, params?: Record<string, unknown>) => params?.address === undefined ? key : `${key} ${params.address}`,
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
});

let senders: TrustedSender[] = [];
/** How many the server keeps at most. */
let limit = 200;
/** The error code the next POST is refused with, if any. */
let refusal: { status: number; error: string } | null = null;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  senders = [];
  limit = 200;
  refusal = null;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    if (method === 'POST' && refusal) return json({ error: refusal.error }, refusal.status);
    if (method === 'POST') {
      const { address, name } = JSON.parse(init.body as string);
      senders = [...senders, name ? { address, name } : { address }];
    }
    if (method === 'DELETE') {
      const address = decodeURIComponent(u.slice(u.lastIndexOf('/') + 1));
      senders = senders.filter(s => s.address !== address);
    }
    return json({ senders, limit });
  }));
});

afterEach(() => {
  cleanup();
  window.dispatchEvent(new CustomEvent('session-cleared'));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function list(entries: TrustedSender[] = []): Promise<El> {
  senders = entries;
  await trustedSendersStore.load();
  return mount<El>('alps-trusted-senders-settings', { i18nStore });
}

const rows = (el: El) => shadowAll<HTMLElement>(el, '.setting-row');

/** Types into a field, as alps-input reports it. */
function type(field: El, value: string) {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

async function openForm(el: El) {
  await click(shadow(el, 'alps-button.add'), el);
}

async function submit(el: El, value: string) {
  type(shadow<El>(el, '.add-form alps-input'), value);
  await el.updateComplete;
  await click(shadowAll<El>(el, '.add-form alps-button')[0], el);
}

const problem = (el: El) => el.shadowRoot!.querySelector('[role="alert"]')?.textContent?.trim();

describe('the list', () => {
  it('shows the empty state with no senders', async () => {
    const el = await list();
    expect(shadow(el, '.empty-state').textContent!.trim()).toBe('settings.reading.trustedSendersEmpty');
    expect(rows(el)).toHaveLength(0);
  });

  it('shows the name in bold with the address beneath, or the address alone', async () => {
    const el = await list([{ address: 'news@example.com', name: 'Example News' }, { address: 'bank@example.com' }]);
    const [named, bare] = rows(el);
    expect(named.querySelector('strong')!.textContent!.trim()).toBe('Example News');
    expect(named.querySelector('.row-sub bdi[dir="ltr"]')!.textContent).toBe('news@example.com');
    expect(bare.querySelector('strong bdi[dir="ltr"]')!.textContent).toBe('bank@example.com');
    expect(bare.querySelector('.row-sub')).toBeNull();
  });

  it('removes a sender with its bin button', async () => {
    const remove = vi.spyOn(trustedSendersStore, 'remove');
    const el = await list([{ address: 'news@example.com', name: 'Example News' }, { address: 'bank@example.com' }]);
    const bin = rows(el)[0].querySelector<El>('alps-icon-btn[icon="trash"]')!;
    expect(bin.title).toBe('settings.reading.trustedSenderRemove news@example.com');
    await click(bin, el);
    expect(remove).toHaveBeenCalledWith('news@example.com');
    await waitFor(() => rows(el).length === 1, 'the row to go');
    // Focus goes onto the bin of the row that took its place.
    await waitFor(() => !!el.shadowRoot!.activeElement, 'the focus');
    expect(el.shadowRoot!.activeElement).toBe(rows(el)[0].querySelector('alps-icon-btn'));
    expect(rows(el)[0].querySelector('strong')!.textContent!.trim()).toBe('bank@example.com');
  });

  it('says so when a removal fails', async () => {
    vi.spyOn(trustedSendersStore, 'remove').mockRejectedValue(new Error('trusted_senders_unavailable'));
    const el = await list([{ address: 'bank@example.com' }]);
    await click(rows(el)[0].querySelector('alps-icon-btn')!, el);
    await waitFor(() => problem(el) === 'settings.reading.trustedSendersError', 'the error');
  });
});

describe('adding a sender', () => {
  it('labels its field Sender, with an example as its placeholder', async () => {
    const el = await list();
    await openForm(el);
    const field = shadow<El>(el, '.add-form alps-input');
    expect(field.label).toBe('settings.reading.trustedSenderAddress');
    expect(field.placeholder).toBe('settings.reading.trustedSenderPlaceholder');
    expect(shadow(el, '.add-form label.field').textContent).toContain('settings.reading.trustedSenderAddress');
  });

  it('adds Name <address> as name and address', async () => {
    const add = vi.spyOn(trustedSendersStore, 'add');
    const el = await list();
    await openForm(el);
    await submit(el, 'Example News <news@example.com>');
    expect(add).toHaveBeenCalledWith({ address: 'news@example.com', name: 'Example News' });
    await waitFor(() => !el.shadowRoot!.querySelector('.add-form'), 'the form to close');
    expect(rows(el)).toHaveLength(1);
  });

  it('adds a bare address with no name, and cuts a long name to what the server keeps', async () => {
    const add = vi.spyOn(trustedSendersStore, 'add');
    const el = await list();
    await openForm(el);
    await submit(el, 'bank@example.com');
    expect(add).toHaveBeenLastCalledWith({ address: 'bank@example.com', name: '' });

    await waitFor(() => !el.shadowRoot!.querySelector('.add-form'), 'the form to close');
    await openForm(el);
    await submit(el, `${'n'.repeat(300)} <news@example.com>`);
    expect(add).toHaveBeenLastCalledWith({ address: 'news@example.com', name: 'n'.repeat(256) });
  });

  it('refuses an invalid address and a duplicate before sending', async () => {
    const add = vi.spyOn(trustedSendersStore, 'add');
    const el = await list([{ address: 'news@example.com' }]);
    await openForm(el);
    for (const invalid of ['not an address', 'a@example.com, b@example.com', '']) {
      await submit(el, invalid);
      expect(problem(el)).toBe('settings.reading.trustedSenderInvalid');
    }
    await submit(el, 'Example News <NEWS@example.com>');
    expect(problem(el)).toBe('settings.reading.trustedSenderExists');
    expect(add).not.toHaveBeenCalled();
    // Typing again takes the complaint away.
    type(shadow<El>(el, '.add-form alps-input'), 'other@example.com');
    await el.updateComplete;
    expect(problem(el)).toBeUndefined();
  });

  it('shows the full-list error from the server', async () => {
    refusal = { status: 400, error: 'trusted_senders_full' };
    const el = await list();
    await openForm(el);
    await submit(el, 'news@example.com');
    await waitFor(() => problem(el) === 'settings.reading.trustedSendersFull', 'the error');
    // The form stays, with what was typed.
    expect(shadow<El>(el, '.add-form alps-input').value).toBe('news@example.com');
  });

  it.each([
    ['trusted_sender_invalid', 'settings.reading.trustedSenderInvalid'],
    ['trusted_sender_exists', 'settings.reading.trustedSenderExists'],
    ['trusted_senders_unavailable', 'settings.reading.trustedSendersError'],
    ['something_else', 'settings.reading.trustedSendersError'],
  ])('says why the server refused with %s', async (code, key) => {
    refusal = { status: 400, error: code };
    const el = await list();
    await openForm(el);
    await submit(el, 'news@example.com');
    await waitFor(() => problem(el) === key, 'the error');
  });

  it('offers no Add while the list is full', async () => {
    limit = 2;
    const el = await list([{ address: 'news@example.com' }]);
    expect(shadow<El>(el, 'alps-button.add').disabled).toBe(false);
    await openForm(el);
    await submit(el, 'bank@example.com');
    await waitFor(() => rows(el).length === 2, 'the second row');
    expect(shadow<El>(el, 'alps-button.add').disabled).toBe(true);
    await click(rows(el)[0].querySelector('alps-icon-btn')!, el);
    await waitFor(() => rows(el).length === 1, 'the row to go');
    expect(shadow<El>(el, 'alps-button.add').disabled).toBe(false);
  });

  it('closes the form on Cancel and on Escape', async () => {
    const el = await list();
    await openForm(el);
    await click(shadowAll<El>(el, '.add-form alps-button')[1], el);
    expect(el.shadowRoot!.querySelector('.add-form')).toBeNull();

    await openForm(el);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true });
    shadow(el, '.add-form alps-input').dispatchEvent(escape);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.add-form')).toBeNull();
    expect(escape.defaultPrevented).toBe(true);
  });

  it('declares what is typed as unsaved', async () => {
    const el = await list();
    expect(el.hasUnsavedChanges).toBe(false);
    await openForm(el);
    expect(el.hasUnsavedChanges).toBe(false);
    type(shadow<El>(el, '.add-form alps-input'), 'news@example.com');
    expect(el.hasUnsavedChanges).toBe(true);
    el.discardUnsavedChanges();
    await el.updateComplete;
    expect(el.hasUnsavedChanges).toBe(false);
  });
});

describe('a long list', () => {
  const many = (count: number): TrustedSender[] =>
    Array.from({ length: count }, (_, i) => ({ address: `sender${i}@example.com` }));

  it('shows the filter only above ten senders, and filters by name or address', async () => {
    let el = await list(many(10));
    expect(el.shadowRoot!.querySelector('.filter')).toBeNull();
    cleanup();

    el = await list([...many(9), { address: 'digest@example.com', name: 'Weekly NEWS' }, { address: 'news@example.org' }]);
    const filter = shadow<El>(el, 'alps-input.filter');
    expect(filter.label).toBe('settings.reading.trustedSendersFilter');
    type(filter, 'news');
    await el.updateComplete;
    expect(rows(el).map(row => row.querySelector('strong')!.textContent!.trim())).toEqual(['Weekly NEWS', 'news@example.org']);
    type(filter, '');
    await el.updateComplete;
    expect(rows(el)).toHaveLength(11);
  });
});

describe('reading the list', () => {
  it('shows a loader while the list is being read for the first time', async () => {
    let release!: () => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => {
      release = () => resolve(json({ senders: [{ address: 'news@example.com' }], limit: 200 }));
    })));
    const read = trustedSendersStore.load();
    const el = await mount<El>('alps-trusted-senders-settings', { i18nStore });
    expect(shadow<El>(el, 'alps-loader').text).toBe('settings.loading');
    expect(el.shadowRoot!.querySelector('.empty-state')).toBeNull();
    release();
    await read;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('alps-loader')).toBeNull();
    expect(rows(el)).toHaveLength(1);
  });

  it('says so when the list could not be read, and still lets a sender be added', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'trusted_senders_unavailable' }, 502)));
    await trustedSendersStore.load().catch(() => {});
    const el = await mount<El>('alps-trusted-senders-settings', { i18nStore });
    const banner = shadow<El>(el, 'alps-banner');
    expect(banner.boxed).toBe(true);
    expect(banner.textContent!.trim()).toBe('settings.reading.trustedSendersLoadError');
    expect(el.shadowRoot!.querySelector('alps-loader')).toBeNull();
    expect(el.shadowRoot!.querySelector('.empty-state')).toBeNull();
    expect(shadow<El>(el, 'alps-button.add').disabled).toBe(false);

    // The add answers with the whole list, which takes the banner away.
    vi.stubGlobal('fetch', vi.fn(async () => json({ senders: [{ address: 'news@example.com' }], limit: 200 })));
    await openForm(el);
    await submit(el, 'news@example.com');
    await waitFor(() => rows(el).length === 1, 'the list');
    expect(el.shadowRoot!.querySelector('alps-banner')).toBeNull();
  });
});

describe('filtering a long list', () => {
  const many = (count: number): TrustedSender[] =>
    Array.from({ length: count }, (_, i) => ({ address: `sender${i}@example.com` }));

  it('says so when nothing matches', async () => {
    const el = await list(many(11));
    type(shadow<El>(el, 'alps-input.filter'), 'nobody');
    await el.updateComplete;
    expect(rows(el)).toHaveLength(0);
    expect(shadow(el, '.empty-state').textContent!.trim()).toBe('settings.reading.trustedSendersNoMatch');
  });

  it('keeps the filter, and what is typed in it, when removals take the list to ten or fewer', async () => {
    const el = await list(many(11));
    const filter = () => el.shadowRoot!.querySelector<El>('alps-input.filter');
    type(filter()!, 'sender1');
    await el.updateComplete;
    // sender1 and sender10.
    expect(rows(el)).toHaveLength(2);
    await click(rows(el)[0].querySelector('alps-icon-btn')!, el);
    await waitFor(() => rows(el).length === 1, 'the row to go');
    expect(filter()).toBeTruthy();
    expect(filter()!.value).toBe('sender1');
    expect(rows(el)[0].querySelector('strong')!.textContent!.trim()).toBe('sender10@example.com');

    type(filter()!, '');
    await el.updateComplete;
    expect(rows(el)).toHaveLength(10);
    expect(filter()).toBeTruthy();
  });
});

