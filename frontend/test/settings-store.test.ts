/**
 * The settings store.
 *
 * A save sends only what changed in this browser, so another browser's
 * changes to the rest of the record survive it. It sends nothing before the
 * server's copy has been read, keeps a change that could not be saved for the
 * next save, and ends on the latest value when changes arrive faster than
 * saves complete.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { SettingsStore, activeUsername, clearSessionSettings, readUserSettings } from '../src/store/settings-store';
import { domainImage } from '../src/utils/branding';
import { trustedSendersStore } from '../src/store/trusted-senders-store';
import { renderIcon, setIconSet } from '../src/utils/ui';

const USER = 'ada@example.com';
const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

type Handler = (init?: RequestInit) => Response | Promise<Response>;

function serve(table: Record<string, Handler>) {
  const calls: { key: string; body?: any }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    calls.push({ key, body: init?.body ? JSON.parse(init.body as string) : undefined });
    const handler = table[key];
    if (!handler) throw new Error(`unexpected request ${key}`);
    return handler(init);
  }));
  return calls;
}

function clearCookies() {
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0].trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}

const signedIn = () => {
  document.cookie = 'alps_logged_in=1; path=/';
};

const record = (type: string) => {
  const seen: CustomEvent[] = [];
  const listener = (e: Event) => seen.push(e as CustomEvent);
  window.addEventListener(type, listener);
  listeners.push([type, listener]);
  return seen;
};
const listeners: [string, EventListener][] = [];

beforeEach(() => {
  localStorage.clear();
  clearCookies();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  for (const [type, listener] of listeners.splice(0)) window.removeEventListener(type, listener);
  // The stores of a test outlive it, listening on the window. Ending the
  // session stops any retry one of them has waiting, which would otherwise
  // land in a later test.
  window.dispatchEvent(new CustomEvent('session-cleared'));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearCookies();
  localStorage.clear();
  document.body.className = '';
});

describe('signing in', () => {
  it('applies domain defaults without saving them and clears branding on sign-out', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, {
        DomainDefaults: { theme: true, mode: true, language: true, signature: true },
        Branding: { name: 'Example', favicon: 'https://example.com/icon.png', accent_color: '#1565C0' },
        Settings: { signature: 'Regards', language: 'it', ui: { themeMode: 'dark', colorFamily: 'nord' } },
      }),
    });
    const store = new SettingsStore();
    await store.ready;
    expect(store.getState()).toMatchObject({ signature: 'Regards', language: 'it', themeMode: 'dark', colorFamily: 'nord' });
    expect(store.branding.name).toBe('Example');
    expect(document.querySelector('link[data-domain-icon]')).not.toBeNull();
    expect(calls.map(call => call.key)).toEqual(['GET /session', 'GET /settings']);
    window.dispatchEvent(new CustomEvent('session-cleared'));
    expect(store.branding).toEqual({});
    expect(document.querySelector('link[data-domain-icon]')).toBeNull();
  });

  it('overrides full accent token family with oklab mixes and clears branding on teardown', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, {
        DomainDefaults: { theme: true, mode: true },
        Branding: { name: 'Example', favicon: 'https://example.com/icon.png', accent_color: '#1565C0' },
        Settings: { ui: { themeMode: 'light', colorFamily: 'migadu' } },
      }),
    });
    const store = new SettingsStore();
    await store.ready;
    const root = document.documentElement.style;
    expect(root.getPropertyValue('--accent-color')).toBe('#1565C0');
    expect(root.getPropertyValue('--accent-fill')).toBe('#1565C0');
    expect(root.getPropertyValue('--accent-hover')).toContain('color-mix(in oklab, #1565C0');
    expect(root.getPropertyValue('--accent-hover')).not.toContain('oklch');
    expect(root.getPropertyValue('--accent-fill-hover')).toBe(root.getPropertyValue('--accent-hover'));
    expect(root.getPropertyValue('--accent-light')).toContain('color-mix(in oklab, #1565C0');

    await store.updateSettings({ themeMode: 'dark' });
    expect(root.getPropertyValue('--accent-color')).toBe('#1565C0');
    expect(root.getPropertyValue('--accent-fill')).toBe('#1565C0');
    expect(root.getPropertyValue('--accent-hover')).toContain('white 18%');

    store.clearBranding();
    expect(store.branding).toEqual({});
    expect(document.querySelector('link[data-domain-icon]')).toBeNull();
    expect(root.getPropertyValue('--accent-fill')).not.toBe('#1565C0');
    expect(root.getPropertyValue('--accent-color')).not.toBe('#1565C0');

    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.dataset.domainIcon = '';
    document.head.append(icon);
    clearSessionSettings(false);
    expect(document.querySelector('link[data-domain-icon]')).toBeNull();
  });

  it('normalizes same-origin URLs in domainImage', () => {
    const loc = new URL(window.location.href);
    const defaultPort = loc.protocol === 'https:' ? '443' : '80';
    const upperSameOrigin = `${loc.protocol}//${loc.hostname.toUpperCase()}${loc.port ? `:${loc.port}` : `:${defaultPort}`}/assets/logo.png`;
    expect(domainImage(upperSameOrigin)).toBe(upperSameOrigin);
    expect(domainImage('https://cdn.example.org/logo.png')).toBe('/proxy?url=https%3A%2F%2Fcdn.example.org%2Flogo.png');
    expect(domainImage('not a url')).toBe('/proxy?url=not%20a%20url');
  });

  it('keeps domain preferences out of sign-in and the next account, even after another edit', async () => {
    signedIn();
    let username = USER;
    const calls = serve({
      'GET /session': () => json(200, { Username: username }),
      'GET /settings': () => json(200, username === USER ? {
        DomainDefaults: { theme: true, mode: true, language: true },
        Settings: { language: 'it', ui: { themeMode: 'dark', colorFamily: 'pixel' } },
      } : { Settings: { ui: { themeMode: 'auto', colorFamily: 'default' } } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await store.ready;
    await store.updateSettings({ messagesPerPage: 25 });
    expect(readUserSettings(USER)).toMatchObject({ language: 'it', colorFamily: 'pixel', themeMode: 'dark' });
    clearSessionSettings();
    window.dispatchEvent(new CustomEvent('session-cleared'));
    const original = { language: 'auto', themeMode: 'auto', colorFamily: 'default' };
    expect(store.getState()).toMatchObject(original);
    username = 'grace@example.org';
    signedIn();
    const next = new SettingsStore();
    await next.ready;
    expect(next.getState()).toMatchObject(original);
    expect(calls.filter(c => c.key === 'PUT /settings').map(c => c.body)).toEqual([{ messages_per_page: 25 }]);
  });

  it('applies extended domain defaults, respects missing thread capability, and keeps workspace prefs scoped to the account', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, {
        HasThreadCapability: false,
        DomainDefaults: {
          auto_logout: true,
          hour_format: true,
          date_format: true,
          week_start: true,
          calendar_display_zone: true,
          show_remote_content: true,
          compose_format: true,
          preferred_view: true,
          layout: true,
          density: true,
          enable_threading: true,
          calendar_event_duration: true,
        },
        Settings: {
          auto_logout: 60,
          hour_format: '24',
          date_format: 'YYYY-MM-DD',
          week_start: 0,
          calendar_display_zone: 'Europe/Zurich',
          show_remote_content: 'always',
          compose_format: 'text',
          preferred_view: 'text',
          calendar_event_duration: 30,
          ui: {
            layoutMode: 'full',
            densityMode: 'loose',
            enableThreading: true,
          },
        },
      }),
    });
    const store = new SettingsStore();
    await store.ready;
    expect(store.getState()).toMatchObject({
      autoLogout: 60,
      hourFormat: '24',
      dateFormat: 'YYYY-MM-DD',
      weekStart: 0,
      calendarDisplayZone: 'Europe/Zurich',
      showRemoteContent: 'always',
      composeFormat: 'text',
      preferredView: 'text',
      layoutMode: 'full',
      densityMode: 'loose',
      enableThreading: false,
      calendarEventDuration: 30,
    });
    const global = JSON.parse(localStorage.getItem('alps_settings') || '{}');
    expect(global.layoutMode).toBeUndefined();
    expect(global.densityMode).toBeUndefined();
    expect(global.enableThreading).toBeUndefined();
  });

  it.each([
    { fields: {}, family: 'nord', mode: 'dark' },
    { fields: { signature: true }, family: 'nord', mode: 'dark' },
    { fields: { theme: true }, family: 'default', mode: 'dark' },
    { fields: { mode: true }, family: 'nord', mode: 'auto' },
  ])('overrides browser choices only for supplied fields $fields', async ({ fields, family, mode }) => {
    signedIn();
    const browser = { colorFamily: 'nord', themeMode: 'dark', language: 'fr' };
    localStorage.setItem('alps_settings', JSON.stringify(browser));
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, {
        DomainDefaults: fields,
        Settings: { ui: { themeMode: 'auto', colorFamily: 'default' }, signature: 'signature' in fields ? 'Hi' : '' },
      }),
    });
    const store = new SettingsStore();
    await store.ready;
    expect(store.getState()).toMatchObject({ themeMode: mode, colorFamily: family, language: 'fr' });
    expect(readUserSettings(null)).toMatchObject(browser);
    expect(calls.map(c => c.key)).toEqual(['GET /session', 'GET /settings']);
  });

  it('reads the account\'s record and applies it, remembering whose it is', async () => {
    signedIn();
    const changed = record('alps-active-user-changed');
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { MaxAttachmentMiB: 20, MaxIdentities: 40, Settings: { signature: 'Ada', language: 'de', messages_per_page: 25 } }),
    });
    const store = new SettingsStore();
    // Until the server says how many identities an account may keep, thirty.
    expect(store.getState().maxIdentities).toBe(30);
    await vi.waitFor(() => expect(store.getState().signature).toBe('Ada'));
    expect(store.getState()).toMatchObject({ loginUsername: USER, language: 'de', messagesPerPage: 25, maxAttachmentMiB: 20, maxIdentities: 40 });
    expect(activeUsername()).toBe(USER);
    expect(JSON.parse(localStorage.getItem(`alps_settings_${USER}`)!).signature).toBe('Ada');
    expect(changed).toHaveLength(1);
  });

  it('reads the trusted senders with the record when remote content loads from them', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', show_remote_content: 'trusted' } }),
      'GET /settings/trusted-senders': () => json(200, { senders: [{ address: 'ada@example.com' }], limit: 200 }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(trustedSendersStore.has('ada@example.com')).toBe(true));
    expect(store.getState().showRemoteContent).toBe('trusted');
    expect(calls.map(c => c.key)).toEqual(['GET /session', 'GET /settings', 'GET /settings/trusted-senders']);
  });

  it('leaves the trusted senders unread when remote content does not load from them', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', show_remote_content: 'ask' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.recordRead).toBe(true));
    expect(calls.map(c => c.key)).toEqual(['GET /session', 'GET /settings']);
    expect(trustedSendersStore.getState().loaded).toBe(false);
  });

  it('takes push for off once the push service has found it so', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { PushNewMail: true, Settings: { language: 'en' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.getState().pushNewMail).toBe(true));
    window.dispatchEvent(new CustomEvent('mail-push-off'));
    expect(store.getState().pushNewMail).toBe(false);
  });

  it('keeps the version the server names', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Version: 'v1.2.1', Settings: { language: 'en' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.getState().serverVersion).toBe('v1.2.1'));
  });

  it('turns threading off when the server cannot thread', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { HasThreadCapability: false, Settings: { language: 'en' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.getState().hasThreadCapability).toBe(false));
    expect(store.getState().enableThreading).toBe(false);
  });

  it('applies the account\'s choice about sender avatars, and saves a change to it', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', ui: { showSenderAvatars: false } } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    expect(store.getState().showSenderAvatars).toBe(true);
    await vi.waitFor(() => expect(store.getState().showSenderAvatars).toBe(false));
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    await store.updateSettings({ showSenderAvatars: true });
    const put = calls.find((c) => c.key === 'PUT /settings')!.body;
    expect(put).toEqual({ ui: { showSenderAvatars: true } });
  });

  it('applies the account\'s choice about message previews, and saves a change to it', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', ui: { showMessagePreviews: false } } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    expect(store.getState().showMessagePreviews).toBe(true);
    await vi.waitFor(() => expect(store.getState().showMessagePreviews).toBe(false));
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    await store.updateSettings({ showMessagePreviews: true });
    const put = calls.find((c) => c.key === 'PUT /settings')!.body;
    expect(put).toEqual({ ui: { showMessagePreviews: true } });
  });

  it('applies and saves the character shortcut choice without changing other preferences', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', ui: { keyboardShortcuts: false } } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    expect(store.getState().keyboardShortcuts).toBe(true);
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    expect(store.getState().keyboardShortcuts).toBe(false);
    expect(readUserSettings().keyboardShortcuts).toBe(false);

    await store.updateSettings({ keyboardShortcuts: true });
    expect(calls.find(c => c.key === 'PUT /settings')!.body).toEqual({ ui: { keyboardShortcuts: true } });
  });

  it('keeps character shortcuts disabled in the cache while the account record loads', async () => {
    localStorage.setItem('alps_settings', JSON.stringify({ keyboardShortcuts: false }));
    clearSessionSettings();
    expect(JSON.parse(localStorage.getItem('alps_settings')!).keyboardShortcuts).toBe(false);
    signedIn();
    let answer!: (response: Response) => void;
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => new Promise<Response>(resolve => { answer = resolve; }),
    });
    const store = new SettingsStore();
    expect(store.getState().keyboardShortcuts).toBe(false);
    await vi.waitFor(() => expect(answer).toBeTypeOf('function'));
    answer(json(200, { Settings: { language: 'en', ui: { keyboardShortcuts: true } } }));
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    expect(store.getState().keyboardShortcuts).toBe(true);
  });

  it('applies the account\'s folders unsubscribed here, and saves a change to them', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', ui: { themeMode: 'auto', unsubscribedFolders: ['Old'] } } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    expect(store.getState().unsubscribedFolders).toEqual([]);
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    expect(store.getState().unsubscribedFolders).toEqual(['Old']);

    await store.updateSettings({ unsubscribedFolders: ['Old', 'Work'] });
    const put = calls.find((c) => c.key === 'PUT /settings')!.body;
    expect(put).toEqual({ ui: { unsubscribedFolders: ['Old', 'Work'] } });
  });

  it('reads a record without folders unsubscribed here as having none', async () => {
    // The server leaves an empty list out of the record, so its absence is the
    // record's answer, and newer than this browser's copy.
    localStorage.setItem(`alps_settings_${USER}`, JSON.stringify({ loginUsername: USER, unsubscribedFolders: ['Old'] }));
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', ui: { themeMode: 'auto' } } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    expect(store.getState().unsubscribedFolders).toEqual([]);
  });

  it('applies the account\'s other identities, and saves a change to them', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', identities: [{ name: 'Ada at work', address: 'ada@work.example' }, { address: 'ada@lists.example' }] } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    expect(store.getState().identities).toEqual([]);
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    // A name the server left out, as it does an empty one, is no name.
    expect(store.getState().identities).toEqual([{ name: 'Ada at work', address: 'ada@work.example' }, { name: '', address: 'ada@lists.example' }]);
    // And the composer, which reads the browser's copy, has them too.
    expect(readUserSettings().identities).toEqual(store.getState().identities);

    await store.updateSettings({ identities: [{ name: '', address: 'ada@lists.example' }] });
    const put = calls.find((c) => c.key === 'PUT /settings')!.body;
    expect(put).toEqual({ identities: [{ name: '', address: 'ada@lists.example' }] });
  });

  it('reads a record without identities as having none', async () => {
    localStorage.setItem(`alps_settings_${USER}`, JSON.stringify({ loginUsername: USER, identities: [{ name: '', address: 'old@work.example' }] }));
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    expect(store.getState().identities).toEqual([]);
  });

  it('applies the account\'s choice about weekStart, and saves a change to it', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', week_start: 0 } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    expect(store.getState().weekStart).toBe(1);
    await vi.waitFor(() => expect(store.getState().weekStart).toBe(0));
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    await store.updateSettings({ weekStart: 1 });
    const put = calls.find((c) => c.key === 'PUT /settings')!.body;
    expect(put).toEqual({ week_start: 1 });
  });

  it('loads the default calendar event duration from the account', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', calendar_event_duration: 45 } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.recordRead).toBe(true));
    expect(store.getState()).toMatchObject({ calendarEventDuration: 45 });
  });

  it('saves Monday, not NaN, when weekStart is not a number', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', week_start: 0 } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.getState().weekStart).toBe(0));
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    await store.updateSettings({ weekStart: undefined as any });
    const put = calls.find((c) => c.key === 'PUT /settings')!.body;
    expect(put).toEqual({ week_start: 1 });
  });

  it('normalizes invalid week_start from server to Monday (1)', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', week_start: 5 } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    expect(store.getState().weekStart).toBe(1);
  });

  it('saves nothing when it has only read the account\'s record', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { signature: 'Ada', language: 'de' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    await Promise.resolve();
    expect(calls.map((c) => c.key)).toEqual(['GET /session', 'GET /settings']);
  });

  it('gives an account without a language this browser\'s, and sends nothing else', async () => {
    signedIn();
    localStorage.setItem('alps_settings', JSON.stringify({ language: 'fr', layoutMode: 'horizontal' }));
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { signature: 'Ada' } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(calls.some((c) => c.key === 'PUT /settings')).toBe(true));
    expect(calls.filter((c) => c.key === 'PUT /settings').map((c) => c.body)).toEqual([{ language: 'fr' }]);
    expect(store.getState()).toMatchObject({ signature: 'Ada', language: 'fr' });
  });

  it('leaves an account without a language to each browser\'s own, and sends nothing', async () => {
    // Neither the account nor this browser has chosen: the account stays
    // `auto`, and every browser it signs in on shows its own language.
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { signature: 'Ada' } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls.map((c) => c.key)).toEqual(['GET /session', 'GET /settings']);
    expect(store.getState()).toMatchObject({ signature: 'Ada', language: 'auto' });
  });

  it('sends the shell to sign-in when there is no session at all', async () => {
    const authErrors = record('auth-error');
    const calls = serve({});
    new SettingsStore();
    await vi.waitFor(() => expect(authErrors.length).toBeGreaterThan(0));
    expect(calls).toHaveLength(0);
  });

  it('restores account settings on login right after logout without page reload', async () => {
    // 1. Initial sign-in with custom settings
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { from: 'Ada Lovelace', auto_logout: 0, signature: 'Ada' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.getState().name).toBe('Ada Lovelace'));
    expect(store.getState().autoLogout).toBe(0);

    // 2. User logs out
    clearSessionSettings();
    window.dispatchEvent(new CustomEvent('session-cleared'));

    // Verify state was cleared to defaults
    expect(store.getState().name).toBe('');
    expect(store.getState().autoLogout).toBe(30);
    expect(store.getState().loginUsername).toBeUndefined();

    // 3. User logs back in (login-page.ts does not include detail and initializeSession runs)
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { from: 'Ada Lovelace', auto_logout: 0, signature: 'Ada' } }),
    });
    window.dispatchEvent(new CustomEvent('user-logged-in'));

    // Wait for backend settings to arrive
    await vi.waitFor(() => expect(store.getState().name).toBe('Ada Lovelace'));

    // 4. Simulate mailbox sync updating loginUsername when message sync completes
    await store.updateSettings({ loginUsername: USER });

    // 5. Verify settings were not wiped out by updateSettings loading from empty localStorage
    expect(store.getState().name).toBe('Ada Lovelace');
    expect(store.getState().autoLogout).toBe(0);
    expect(store.getState().loginUsername).toBe(USER);
    expect(activeUsername()).toBe(USER);
  });

  it('restores account settings on 2FA login after logout without page reload', async () => {
    // 1. Initial sign-in with custom settings
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { from: 'Ada Lovelace', auto_logout: 0, signature: 'Ada' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.getState().name).toBe('Ada Lovelace'));
    expect(store.getState().autoLogout).toBe(0);

    // 2. User logs out
    clearSessionSettings();
    window.dispatchEvent(new CustomEvent('session-cleared'));

    // Verify state was cleared to defaults
    expect(store.getState().name).toBe('');
    expect(store.getState().autoLogout).toBe(30);
    expect(store.getState().loginUsername).toBeUndefined();

    // 3. User completes 2FA verification, which dispatches user-logged-in with username
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { from: 'Ada Lovelace', auto_logout: 0, signature: 'Ada' } }),
    });
    window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: USER } }));

    // Settings must be restored from server without needing a page reload
    await vi.waitFor(() => expect(store.getState().name).toBe('Ada Lovelace'));
    expect(store.getState().autoLogout).toBe(0);
    expect(store.getState().loginUsername).toBe(USER);
    expect(activeUsername()).toBe(USER);
  });

  it('immediately applies cached user settings over defaults on user-logged-in before server responds', () => {
    // Save user settings directly in localStorage
    localStorage.setItem(`alps_settings_${USER}`, JSON.stringify({
      name: 'Ada Lovelace',
      autoLogout: 0,
      signature: 'Ada',
    }));

    const store = new SettingsStore();
    // Simulate cleared session (logout)
    window.dispatchEvent(new CustomEvent('session-cleared'));
    expect(store.getState().name).toBe('');
    expect(store.getState().autoLogout).toBe(30);

    // Dispatch user-logged-in with username; user settings must override empty defaults immediately
    window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: USER } }));
    expect(store.getState().name).toBe('Ada Lovelace');
    expect(store.getState().autoLogout).toBe(0);
    expect(store.getState().loginUsername).toBe(USER);
  });

  it('does not wipe out backend settings when updateSettings is called with loginUsername', async () => {
    signedIn();
    serve({
      'GET /settings': () => json(200, { Settings: { from: 'Ada Lovelace', auto_logout: 0, signature: 'Ada' } }),
    });
    const store = new SettingsStore();
    // Simulate backend settings fetched while loginUsername is still undefined
    await (store as any)._fetchBackendSettings();
    expect(store.getState().name).toBe('Ada Lovelace');
    expect(store.getState().autoLogout).toBe(0);

    // Now mailbox-page sets loginUsername
    await store.updateSettings({ loginUsername: USER });

    // The name and autoLogout must NOT be wiped out to defaults!
    expect(store.getState().name).toBe('Ada Lovelace');
    expect(store.getState().autoLogout).toBe(0);
    expect(store.getState().loginUsername).toBe(USER);
  });
});

describe('a read that answers into the next session', () => {
  /**
   * Signing out and in again does not reload the page, so a read of the
   * session or the record that is still out at that moment answers after it.
   * Its answer is the previous account's.
   */
  const OTHER = 'grace@example.com';
  const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };

  /**
   * Holds the first read of `/settings`, which is the store's own at sign-in,
   * until the test releases it, and answers the rest with `later`. The stores
   * of earlier tests still listen on the window, so the later reads are not
   * all this store's and are not counted.
   */
  function heldFirstRead(later: () => Response | Promise<Response>) {
    let release!: (r: Response) => void;
    let reads = 0;
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => (++reads === 1 ? new Promise<Response>((resolve) => { release = resolve; }) : later()),
      'PUT /settings': () => json(200, {}),
    });
    return { calls, reads: () => reads, release: (r: Response) => release(r) };
  }

  const signOut = () => {
    clearSessionSettings();
    window.dispatchEvent(new CustomEvent('session-cleared'));
  };

  const adasRecord = () => json(200, { Settings: { from: 'Ada Lovelace', signature: 'Ada', reply_to: 'ada@example.org', language: 'en', ui: { themeMode: 'dark' } } });
  const gracesRecord = () => json(200, { Settings: { from: 'Grace Hopper', signature: 'Grace', language: 'en' } });

  it('does not bring the signed-out account\'s settings back', async () => {
    signedIn();
    const read = heldFirstRead(gracesRecord);
    const store = new SettingsStore();
    await vi.waitFor(() => expect(read.reads()).toBe(1));

    signOut();
    read.release(adasRecord());
    await settle();

    expect(store.getState()).toMatchObject({ name: '', signature: '', themeMode: 'auto' });
    expect(store.getState().loginUsername).toBeUndefined();
    // Not even the look of the page, which the sign-in page would have worn.
    expect(JSON.parse(localStorage.getItem('alps_settings') ?? '{}').themeMode).not.toBe('dark');
    expect(document.body.classList.contains('theme-dark')).toBe(false);
  });

  it('does not put the previous account\'s settings into the next account\'s', async () => {
    signedIn();
    const read = heldFirstRead(gracesRecord);
    const store = new SettingsStore();
    await vi.waitFor(() => expect(read.reads()).toBe(1));

    signOut();
    signedIn();
    window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: OTHER } }));
    await vi.waitFor(() => expect(store.getState().name).toBe('Grace Hopper'));

    read.release(adasRecord());
    await settle();

    expect(store.getState()).toMatchObject({ loginUsername: OTHER, name: 'Grace Hopper', signature: 'Grace', replyTo: '', themeMode: 'auto' });
    expect(JSON.parse(localStorage.getItem(`alps_settings_${OTHER}`)!)).toMatchObject({ name: 'Grace Hopper', signature: 'Grace', replyTo: '' });
    // Nothing of it went to the server under the next account's name either.
    expect(read.calls.filter((c) => c.key === 'PUT /settings')).toEqual([]);
  });

  it('does not let the previous session\'s read stand in for the next one\'s', async () => {
    // The previous read lands while the next session's is still out: it must
    // not mark the next account's record as read, which would let a change go
    // out before that record is in.
    signedIn();
    const next: ((r: Response) => void)[] = [];
    const read = heldFirstRead(() => new Promise<Response>((resolve) => { next.push(resolve); }));
    const store = new SettingsStore();
    await vi.waitFor(() => expect(read.reads()).toBe(1));

    signOut();
    signedIn();
    window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: OTHER } }));
    await vi.waitFor(() => expect(next.length).toBeGreaterThan(0));
    read.release(adasRecord());
    await settle();

    expect((store as any).initialFetchCompleted).toBe(false);
    for (const release of next) release(gracesRecord());
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    expect(store.getState().name).toBe('Grace Hopper');
  });

  it('does not put the previous username back after a sign-in with a second factor', async () => {
    signedIn();
    let releaseSession!: (r: Response) => void;
    let sessionReads = 0;
    serve({
      'GET /session': () => (++sessionReads === 1 ? new Promise<Response>((resolve) => { releaseSession = resolve; }) : json(200, { Username: OTHER })),
      'GET /settings': () => gracesRecord(),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(sessionReads).toBe(1));

    // The second factor's page announces the account it signed in.
    window.dispatchEvent(new CustomEvent('user-logged-in', { detail: { username: OTHER } }));
    await vi.waitFor(() => expect(store.getState().name).toBe('Grace Hopper'));

    releaseSession(json(200, { Username: USER }));
    await settle();

    expect(store.getState().loginUsername).toBe(OTHER);
    expect(activeUsername()).toBe(OTHER);
    expect(localStorage.getItem(`alps_settings_${USER}`)).toBeNull();
  });

  it('does not send the next session to sign-in for the previous one\'s 401', async () => {
    signedIn();
    const authErrors = record('auth-error');
    const read = heldFirstRead(gracesRecord);
    const store = new SettingsStore();
    await vi.waitFor(() => expect(read.reads()).toBe(1));

    signOut();
    signedIn();
    window.dispatchEvent(new CustomEvent('user-logged-in'));
    await vi.waitFor(() => expect(store.getState().name).toBe('Grace Hopper'));

    read.release(json(401));
    await settle();

    expect(authErrors).toHaveLength(0);
  });
});

describe('saving', () => {
  it('never replaces the server record after failing to read it', async () => {
    signedIn();
    let reads = 0;
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => (++reads === 1 ? json(500) : json(200, { Settings: { from: 'Ada Lovelace', signature: 'server', language: 'de' } })),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(reads).toBe(1));
    await Promise.resolve();

    await store.updateSettings({ signature: 'typed here' });
    await vi.waitFor(() => expect(calls.some((c) => c.key === 'PUT /settings')).toBe(true));

    expect(calls.map((c) => c.key)).toEqual(['GET /session', 'GET /settings', 'GET /settings', 'PUT /settings']);
    const put = calls.find((c) => c.key === 'PUT /settings')!.body;
    // The change made while the record could not be read wins, and is all that
    // is sent; the rest is the server's.
    expect(put).toEqual({ signature: 'typed here' });
    expect(store.getState()).toMatchObject({ signature: 'typed here', name: 'Ada Lovelace', language: 'de' });
  });

  it('keeps a change local, and says so, when the record still cannot be read', async () => {
    signedIn();
    const toasts = record('show-toast');
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(500),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(calls.filter((c) => c.key === 'GET /settings')).toHaveLength(1));
    await Promise.resolve();

    await store.updateSettings({ signature: 'typed here' });
    expect(store.getState().signature).toBe('typed here');
    expect(calls.some((c) => c.key === 'PUT /settings')).toBe(false);
    expect(toasts).toHaveLength(1);
  });

  it('reports a save the server refused', async () => {
    signedIn();
    const toasts = record('show-toast');
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en' } }),
      'PUT /settings': () => json(500),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.getState().loginUsername).toBe(USER));
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    await store.updateSettings({ bccMyself: true });
    expect(toasts).toHaveLength(1);
  });

  it('sends only what changed, so another browser\'s changes survive', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', signature: 'Ada' } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    await store.updateSettings({ bccMyself: true });
    await store.updateSettings({ densityMode: 'loose' });
    await store.updateSettings({ customMailboxOrder: ['INBOX', 'Work'] });

    expect(calls.filter((c) => c.key === 'PUT /settings').map((c) => c.body)).toEqual([
      { bcc_myself: true },
      { ui: { densityMode: 'loose' } },
      { ui: { customMailboxOrder: ['INBOX', 'Work'] } },
    ]);
  });

  it('sends nothing for what did not change, or what the server does not keep', async () => {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', signature: 'Ada' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    await store.updateSettings({ signature: 'Ada' });
    await store.updateSettings({ sidebarCollapsed: true });
    await store.updateSettings({ customMailboxOrder: [] });

    expect(store.getState().sidebarCollapsed).toBe(true);
    expect(calls.map((c) => c.key)).toEqual(['GET /session', 'GET /settings']);
  });

  it('sends a change the server refused with the next one', async () => {
    signedIn();
    let puts = 0;
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en' } }),
      'PUT /settings': () => (++puts === 1 ? json(503) : json(200, {})),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    await store.updateSettings({ signature: 'Ada' });
    await store.updateSettings({ replyTo: 'ada@example.org' });

    expect(calls.filter((c) => c.key === 'PUT /settings').map((c) => c.body)).toEqual([
      { signature: 'Ada' },
      { signature: 'Ada', reply_to: 'ada@example.org' },
    ]);
  });

  it('sends one save at a time and ends on the latest value', async () => {
    signedIn();
    const releases: (() => void)[] = [];
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en' } }),
      'PUT /settings': () => new Promise((resolve) => releases.push(() => resolve(json(200, {})))),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));

    void store.updateSettings({ messagesPerPage: 10 });
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    void store.updateSettings({ messagesPerPage: 20 });
    void store.updateSettings({ messagesPerPage: 30 });
    await Promise.resolve();
    expect(calls.filter((c) => c.key === 'PUT /settings')).toHaveLength(1);

    releases[0]();
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[1]();
    const puts = calls.filter((c) => c.key === 'PUT /settings');
    expect(puts.map((c) => c.body.messages_per_page)).toEqual([10, 30]);
  });
});

/**
 * What reads the record on the server rather than this store hears when the
 * server has a change: the mail listing is threaded and paged by the record,
 * so it is read again once a save has landed, and not on the change itself,
 * whose listing would still come back as it was.
 */
describe('a save that has landed', () => {
  it('is announced once the server has it, naming what it carried', async () => {
    signedIn();
    const releases: (() => void)[] = [];
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en' } }),
      'PUT /settings': () => new Promise((resolve) => releases.push(() => resolve(json(200, {})))),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    const saved: CustomEvent[] = [];
    store.addEventListener('saved', (e) => saved.push(e as CustomEvent));

    const done = store.updateSettings({ enableThreading: false });
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    expect(saved).toHaveLength(0);

    releases[0]();
    await done;
    expect(saved.map((e) => e.detail.keys)).toEqual([['enableThreading']]);
  });

  it('is not announced for a save that failed or was refused', async () => {
    signedIn();
    let status = 503;
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en' } }),
      'PUT /settings': () => json(status),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    const saved: CustomEvent[] = [];
    store.addEventListener('saved', (e) => saved.push(e as CustomEvent));

    await store.updateSettings({ messagesPerPage: 25 });
    status = 400;
    await store.updateSettings({ messagesPerPage: 100 });
    expect(saved).toHaveLength(0);
  });
});

describe('a change the server has not taken', () => {
  const UNSAVED = `alps_unsaved_settings_${USER}`;
  const stored = () => JSON.parse(localStorage.getItem(UNSAVED) ?? 'null');

  /** Signs in to a record holding `signature`, with saves answered by `put`. */
  async function signIn(signature: string, put: () => Response | Promise<Response>) {
    signedIn();
    const calls = serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', signature } }),
      'PUT /settings': put,
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    return { store, calls };
  }

  const puts = (calls: { key: string; body?: any }[]) => calls.filter((c) => c.key === 'PUT /settings').map((c) => c.body);

  it('keeps typed formatting locally at once and coalesces keystrokes into one write', async () => {
    const { store, calls } = await signIn('server', () => json(200));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      store.editSignature('A');
      await vi.advanceTimersByTimeAsync(400);
      const value = { text: 'Ada', html: '<p><strong>Ada</strong></p>' };
      store.editSignature(value);
      expect(stored().signature).toEqual({ value, base: 'server' });
      expect(readUserSettings().signature).toEqual(value);
      expect(store.signatureStatus).toBe('saving');
      await vi.advanceTimersByTimeAsync(499);
      expect(puts(calls)).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(puts(calls)).toEqual([{ signature: value.text, signature_html: value.html }]);
      expect(store.signatureStatus).toBe('saved');
      expect(stored()).toBeNull();

      store.editSignature('');
      window.dispatchEvent(new Event('pagehide'));
      await vi.advanceTimersByTimeAsync(500);
      expect(puts(calls).slice(1)).toEqual([{ signature: '' }]);
      expect(stored()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('flushes a pending signature edit when the document becomes hidden', async () => {
    const { store, calls } = await signIn('server', () => json(200));
    const original = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      store.editSignature('Hidden');
      expect(puts(calls)).toEqual([]);
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
      expect(puts(calls)).toEqual([{ signature: 'Hidden' }]);
      expect(stored()).toBeNull();
    } finally {
      if (original) Object.defineProperty(document, 'visibilityState', original);
      else delete (document as any).visibilityState;
      vi.useRealTimers();
    }
  });

  it('keeps a newer remote change when neither pending value was saved', async () => {
    const before = await signIn('server', () => new Promise<Response>(() => {}));
    void before.store.updateSettings({ signature: 'first' });
    void before.store.updateSettings({ signature: 'second' });
    const after = await signIn('from the phone', () => json(200));
    expect(after.store.getState().signature).toBe('from the phone');
    expect(puts(after.calls)).toEqual([]);
    expect(stored()).toBeNull();
  });

  it('recovers a second edit when the first PUT landed before the tab closed but its response did not', async () => {
    const before = await signIn('server', () => new Promise<Response>(() => {}));
    void before.store.updateSettings({ signature: 'first' });
    void before.store.updateSettings({ signature: 'second' });
    expect(puts(before.calls)).toEqual([{ signature: 'first' }]);

    const after = await signIn('first', () => json(200));
    expect(after.store.getState().signature).toBe('second');
    expect(puts(after.calls)).toEqual([{ signature: 'second' }]);
  });

  it('does not restore a cached signature after another client cleared it', async () => {
    localStorage.setItem(`alps_settings_${USER}`, JSON.stringify({signature: 'stale'}));
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en' } }),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect(store.recordRead).toBe(true));
    expect(store.getState().signature).toBe('');
    expect(readUserSettings().signature).toBe('');
  });

  it('reverts a signature the server refused in settings and the composer cache', async () => {
    const { store } = await signIn('server', () => json(400));
    await store.updateSettings({ signature: 'rejected' });
    expect(store.getState().signature).toBe('server');
    expect(readUserSettings().signature).toBe('server');
    expect(stored()).toBeNull();
  });

  it('is still set after a reload, and is sent then', async () => {
    const before = await signIn('server', () => json(503));
    await before.store.updateSettings({ signature: 'typed here' });
    expect(stored()).toEqual({ signature: { value: 'typed here', base: 'server' } });

    // The reload: the record still holds what the change was made from.
    const after = await signIn('server', () => json(200, {}));
    await vi.waitFor(() => expect(puts(after.calls)).toEqual([{ signature: 'typed here' }]));
    expect(after.store.getState().signature).toBe('typed here');
    await vi.waitFor(() => expect(stored()).toBeNull());
  });

  it('gives way to a value another browser has saved for it since', async () => {
    const before = await signIn('server', () => json(503));
    await before.store.updateSettings({ signature: 'typed here' });

    const after = await signIn('from the phone', () => json(200, {}));
    await Promise.resolve();
    expect(after.store.getState().signature).toBe('from the phone');
    expect(puts(after.calls)).toEqual([]);
    expect(stored()).toBeNull();
  });

  it('stands when it was made before the record could be read', async () => {
    // Nothing is known of what it was changed from, so nothing can say it has
    // been overtaken.
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(500),
    });
    const before = new SettingsStore();
    await vi.waitFor(() => expect((before as any).settingsReadFailed).toBe(true));
    await before.updateSettings({ signature: 'typed here' });
    expect(stored()).toEqual({ signature: { value: 'typed here' } });

    const after = await signIn('from the phone', () => json(200, {}));
    await vi.waitFor(() => expect(puts(after.calls)).toEqual([{ signature: 'typed here' }]));
    expect(after.store.getState().signature).toBe('typed here');
  });

  it('is forgotten once it is saved, so the next load takes the record as it is', async () => {
    const before = await signIn('server', () => json(200, {}));
    await before.store.updateSettings({ signature: 'typed here' });
    expect(stored()).toBeNull();

    const after = await signIn('from the phone', () => json(200, {}));
    await Promise.resolve();
    expect(after.store.getState().signature).toBe('from the phone');
    expect(puts(after.calls)).toEqual([]);
  });

  it('stays unsaved while a save of an older value is answered', async () => {
    const releases: ((r: Response) => void)[] = [];
    const { store } = await signIn('server', () => new Promise<Response>((resolve) => releases.push(resolve)));

    void store.updateSettings({ messagesPerPage: 10 });
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    void store.updateSettings({ messagesPerPage: 30 });
    releases[0](json(200, {}));
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    // The save that landed carried 10, so 30 is still this browser's to send.
    expect(stored()).toEqual({ messagesPerPage: { value: 30, base: 10 } });

    releases[1](json(200, {}));
    await vi.waitFor(() => expect(stored()).toBeNull());
  });

  it('is not carried into the next sign-in', async () => {
    const before = await signIn('server', () => json(503));
    await before.store.updateSettings({ signature: 'typed here' });

    clearSessionSettings();
    window.dispatchEvent(new CustomEvent('session-cleared'));
    expect(stored()).toBeNull();

    const after = await signIn('server', () => json(200, {}));
    await Promise.resolve();
    expect(after.store.getState().signature).toBe('server');
    expect(puts(after.calls)).toEqual([]);
  });

  it('is not one when the setting is set to the value it already has', async () => {
    const { store, calls } = await signIn('server', () => json(503));
    await store.updateSettings({ signature: 'server' });
    expect(stored()).toBeNull();
    expect(puts(calls)).toEqual([]);
  });

  describe('when its save fails', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    /** Answers saves in turn, the last answer repeating. */
    const inTurn = (...answers: (() => Response)[]) => {
      let next = 0;
      return () => answers[Math.min(next++, answers.length - 1)]();
    };

    /** Signs in, then takes over the clock that retries are timed by. */
    async function signInWithClock(put: () => Response) {
      const signedIn = await signIn('server', put);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      return signedIn;
    }

    it('is tried again by itself, backing off, and said once', async () => {
      const toasts = record('show-toast');
      const { store, calls } = await signInWithClock(inTurn(() => json(503), () => json(503), () => json(502), () => json(200, {})));
      await store.updateSettings({ signature: 'typed here' });
      expect(puts(calls)).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(4_999);
      expect(puts(calls)).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(puts(calls)).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(29_999);
      expect(puts(calls)).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(puts(calls)).toHaveLength(3);
      await vi.advanceTimersByTimeAsync(120_000);
      expect(puts(calls)).toHaveLength(4);

      expect(puts(calls).every((body) => body.signature === 'typed here')).toBe(true);
      expect(stored()).toBeNull();
      // One failure, as far as the user is concerned, not three.
      expect(toasts).toHaveLength(1);
      // Saved, so nothing more is tried.
      await vi.advanceTimersByTimeAsync(600_000);
      expect(puts(calls)).toHaveLength(4);
    });

    it('waits as long as the server asks, when it asks for longer', async () => {
      const busy = () => new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
      const { store, calls } = await signInWithClock(inTurn(busy, () => json(200, {})));
      await store.updateSettings({ signature: 'typed here' });

      await vi.advanceTimersByTimeAsync(59_999);
      expect(puts(calls)).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(puts(calls)).toHaveLength(2);
    });

    it('is tried at once when the browser is back online', async () => {
      const { store, calls } = await signInWithClock(inTurn(() => json(503), () => json(200, {})));
      await store.updateSettings({ signature: 'typed here' });

      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(0);
      expect(puts(calls)).toHaveLength(2);
      expect(stored()).toBeNull();
      // And the retry it was waiting for is not tried as well.
      await vi.advanceTimersByTimeAsync(600_000);
      expect(puts(calls)).toHaveLength(2);
    });

    it('is not tried again, nor kept, when the server refuses it outright', async () => {
      // A refusal of the values themselves: the same request gets it again.
      const toasts = record('show-toast');
      const { store, calls } = await signInWithClock(inTurn(() => json(413), () => json(200, {})));
      await store.updateSettings({ signature: 'x'.repeat(100) });
      expect(toasts).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(600_000);
      expect(puts(calls)).toHaveLength(1);
      expect(stored()).toBeNull();

      // Nor does it go with the next change, and have that refused too.
      await store.updateSettings({ replyTo: 'ada@example.org' });
      expect(puts(calls)[1]).toEqual({ reply_to: 'ada@example.org' });
    });

    it('stops being tried at sign-out', async () => {
      const { store, calls } = await signInWithClock(() => json(503));
      await store.updateSettings({ signature: 'typed here' });

      clearSessionSettings();
      window.dispatchEvent(new CustomEvent('session-cleared'));
      await vi.advanceTimersByTimeAsync(600_000);
      expect(puts(calls)).toHaveLength(1);
    });
  });
});

describe('local records', () => {
  it('starts from the browser-wide preferences before anyone signs in', () => {
    serve({});
    localStorage.setItem('alps_settings', JSON.stringify({ language: 'fr', themeMode: 'dark' }));
    const store = new SettingsStore();
    expect(store.getState()).toMatchObject({ language: 'fr', themeMode: 'dark', messagesPerPage: 50 });
    expect(document.body.classList.contains('theme-dark')).toBe(true);
  });

  it('follows the browser\'s language, clock and date until one is chosen', () => {
    serve({});
    const store = new SettingsStore();
    expect(store.getState()).toMatchObject({ language: 'auto', hourFormat: 'auto', dateFormat: 'auto' });
  });

  it('reads the signed-in user\'s record over the browser-wide one', () => {
    localStorage.setItem('alps_settings', JSON.stringify({ language: 'fr', themeMode: 'dark' }));
    expect(readUserSettings()).toEqual({ language: 'fr', themeMode: 'dark' });
    localStorage.setItem('alps_active_user', USER);
    localStorage.setItem(`alps_settings_${USER}`, JSON.stringify({ language: 'de', signature: 'Ada' }));
    expect(readUserSettings()).toEqual({ language: 'de', themeMode: 'dark', signature: 'Ada' });
    localStorage.setItem(`alps_settings_${USER}`, '{broken');
    expect(readUserSettings()).toEqual({ language: 'fr', themeMode: 'dark' });
  });

  it('forgets the account on sign-out but keeps the look of the page', () => {
    localStorage.setItem('alps_settings', JSON.stringify({ themeMode: 'dark', language: 'fr', layoutMode: 'full', showSenderAvatars: false, showMessagePreviews: false, signature: 'should not be here' }));
    localStorage.setItem('alps_active_user', USER);
    localStorage.setItem(`alps_settings_${USER}`, JSON.stringify({ signature: 'Ada' }));
    signedIn();
    document.cookie = 'alps_has_login_token=1; path=/';

    clearSessionSettings();
    expect(JSON.parse(localStorage.getItem('alps_settings')!)).toEqual({ themeMode: 'dark', language: 'fr', layoutMode: 'full', showSenderAvatars: false, showMessagePreviews: false });
    expect(localStorage.getItem('alps_active_user')).toBeNull();
    expect(localStorage.getItem(`alps_settings_${USER}`)).toBeNull();
    expect(document.cookie).not.toContain('alps_logged_in=1');
    expect(document.cookie).not.toContain('alps_has_login_token=1');
  });

  it('keeps the sign-in cookies when switching accounts', () => {
    signedIn();
    clearSessionSettings(false);
    expect(document.cookie).toContain('alps_logged_in=1');
  });
});

// In Auto the app follows the operating system between light and dark. The
// store applied a switch of the system and told no one, so nothing painted
// in the theme outside the app's own stylesheet followed: a message's frame,
// themed for the app's dark colours, stayed as it was until reopened.
describe('a switch of the system between light and dark', () => {
  /** The system, light or dark as the test switches it, as the browser reports it. */
  function system(dark: boolean) {
    const watchers: (() => void)[] = [];
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      media: query,
      get matches() { return dark && query === '(prefers-color-scheme: dark)'; },
      onchange: null,
      addEventListener: (_type: string, watcher: () => void) => { watchers.push(watcher); },
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList);
    return {
      switchTo(next: 'light' | 'dark') {
        dark = next === 'dark';
        watchers.forEach((watcher) => watcher());
      },
    };
  }

  function changesOf(store: SettingsStore) {
    const seen: Event[] = [];
    store.addEventListener('change', (e) => seen.push(e));
    return seen;
  }

  it('is applied and announced in Auto', () => {
    const os = system(false);
    localStorage.setItem('alps_settings', JSON.stringify({ themeMode: 'auto' }));
    const store = new SettingsStore();
    const changes = changesOf(store);

    os.switchTo('dark');

    expect(document.body.classList.contains('theme-dark')).toBe(true);
    expect(changes).toHaveLength(1);
  });

  it('changes nothing, and announces nothing, under a theme of its own', () => {
    const os = system(false);
    localStorage.setItem('alps_settings', JSON.stringify({ themeMode: 'light' }));
    const store = new SettingsStore();
    const changes = changesOf(store);

    os.switchTo('dark');

    expect(document.body.classList.contains('theme-dark')).toBe(false);
    expect(changes).toHaveLength(0);
  });

  // The browser draws form controls, date pickers and scrollbars in the scheme
  // it is told, not in the theme's colours: a dark theme left them light.
  describe('tells the browser the scheme it painted', () => {
    afterEach(() => document.documentElement.style.removeProperty('color-scheme'));

    it('follows the system in Auto', () => {
      const os = system(false);
      localStorage.setItem('alps_settings', JSON.stringify({ themeMode: 'auto' }));
      new SettingsStore();
      expect(document.documentElement.style.colorScheme).toBe('light');

      os.switchTo('dark');
      expect(document.documentElement.style.colorScheme).toBe('dark');
    });

    it('keeps a theme of its own whatever the system is', () => {
      system(true);
      localStorage.setItem('alps_settings', JSON.stringify({ themeMode: 'light' }));
      new SettingsStore();
      expect(document.documentElement.style.colorScheme).toBe('light');

      localStorage.setItem('alps_settings', JSON.stringify({ themeMode: 'dark' }));
      system(false);
      new SettingsStore();
      expect(document.documentElement.style.colorScheme).toBe('dark');
    });
  });
});

describe('colour themes', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('style');
    setIconSet('default');
  });

  it.each(['light', 'dark'])('keeps the Alps headings and labels in Migadu %s', themeMode => {
    localStorage.setItem('alps_settings', JSON.stringify({ colorFamily: 'migadu', themeMode }));
    new SettingsStore();
    const root = document.documentElement.style;
    expect(root.getPropertyValue('--font-mono')).toContain('JetBrains Mono');
    expect(root.getPropertyValue('--font-heading')).toBe('');
    expect(root.getPropertyValue('--font-label')).toBe('');
  });

  it('takes away what the last theme set beyond the colours', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', ui: { themeMode: 'light' } } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    const root = document.documentElement.style;

    await store.updateSettings({ colorFamily: 'migadu' });
    expect(root.getPropertyValue('--bg-primary')).toBe('#f5f9ff');
    expect(root.getPropertyValue('--font-mono')).toContain('JetBrains Mono');

    await store.updateSettings({ colorFamily: 'nord' });
    expect(root.getPropertyValue('--bg-primary')).toBe('#eceff4');
    expect(root.getPropertyValue('--font-mono')).toBe('');
    expect(root.getPropertyValue('--accent-fill')).toBe('');
  });

  it('draws the icons from the sprite the theme names, in either mode', async () => {
    signedIn();
    serve({
      'GET /session': () => json(200, { Username: USER }),
      'GET /settings': () => json(200, { Settings: { language: 'en', ui: { themeMode: 'light' } } }),
      'PUT /settings': () => json(200, {}),
    });
    const store = new SettingsStore();
    await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
    const host = document.createElement('div');
    render(renderIcon('envelope'), host);
    const address = () => host.querySelector('use')!.getAttribute('href');

    await store.updateSettings({ colorFamily: 'pixel' });
    expect(address()).toMatch(/sprite-pixel\.svg(\?[^#]*)?#envelope$/);
    expect(document.documentElement.style.getPropertyValue('--font-base')).toContain('Departure Mono');

    await store.updateSettings({ themeMode: 'dark' });
    expect(address()).toMatch(/sprite-pixel\.svg(\?[^#]*)?#envelope$/);

    await store.updateSettings({ colorFamily: 'ocean' });
    expect(address()).toMatch(/\/sprite\.svg(\?[^#]*)?#envelope$/);
  });

  describe('with a default theme from the server', () => {
    beforeEach(() => {
      const meta = document.createElement('meta');
      meta.name = 'alps-default-theme';
      meta.content = 'migadu';
      document.head.appendChild(meta);
    });
    afterEach(() => document.head.querySelector('meta[name="alps-default-theme"]')?.remove());

    it('shows it before sign-in, to a browser that has never picked one', () => {
      localStorage.setItem('alps_settings', JSON.stringify({ themeMode: 'light' }));
      new SettingsStore();
      expect(document.documentElement.style.getPropertyValue('--bg-primary')).toBe('#f5f9ff');
    });

    it('keeps Alps for someone who picked it', async () => {
      signedIn();
      const calls = serve({
        'GET /session': () => json(200, { Username: USER }),
        'GET /settings': () => json(200, { Settings: { language: 'en', ui: { themeMode: 'light' } } }),
        'PUT /settings': () => json(200, {}),
      });
      const store = new SettingsStore();
      await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
      expect(document.documentElement.style.getPropertyValue('--bg-primary')).toBe('#f5f9ff');

      await store.updateSettings({ colorFamily: 'alps' });
      expect(document.documentElement.style.getPropertyValue('--bg-primary')).toBe('#ffffff');
      expect(calls.find((c) => c.key === 'PUT /settings')!.body).toEqual({ ui: { colorFamily: 'alps' } });
    });
  });
});

it('reports an invalid Reply-To in the active language and keeps other pending settings', async () => {
  signedIn();
  const toasts = record('show-toast');
  const calls = serve({
    'GET /session': () => json(200, { Username: USER }),
    'GET /settings': () => json(200, { Settings: { reply_to: 'old@example.com' } }),
    'PUT /settings': init => JSON.parse(init!.body as string).reply_to === 'not an address'
      ? json(400, { error: 'invalid_reply_to' }) : json(200, {}),
  });
  const store = new SettingsStore();
  store.setI18n({ t: key => `translated:${key}` });
  await vi.waitFor(() => expect((store as any).initialFetchCompleted).toBe(true));
  await store.updateSettings({ replyTo: 'not an address', bccMyself: true });
  await vi.waitFor(() => expect(calls.filter(c => c.key === 'PUT /settings')).toHaveLength(2));
  expect(calls.filter(c => c.key === 'PUT /settings')[1].body).toEqual({ bcc_myself: true });
  expect(store.getState().replyTo).toBe('old@example.com');
  expect(toasts[0].detail.message).toBe('translated:settings.identity.identityInvalid');
});
