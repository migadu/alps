/**
 * The plugin registry: registration, ordering, enablement and hooks.
 *
 * Every plugin's frontend is imported eagerly, whatever the deployment enables,
 * because that import is what registers it. Enablement arrives later from
 * /session and is applied by filtering, so `null` (not yet known) has to mean
 * everything and an empty set nothing — and hooks, routes and settings tabs
 * have to be filtered as well as the nav, or a disabled plugin keeps running.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadComponent, PLUGIN_LOAD_FAILED_EVENT, prefetchPages, registry, resetPrefetchedPageAssets, setPageModuleImporterForTests } from '../src/plugin-registry';
import { Router } from '../src/router';
import { Logger } from '../src/utils/logger';

beforeEach(() => {
  registry.navTabs = [];
  registry.settingsTabs = [];
  registry.routes = [];
  registry.hooks = new Map();
  registry.enabledPlugins = null;
  registry.activePlugins = null;
  vi.restoreAllMocks();
});

describe('registration', () => {
  it('keeps the first registration of a tab, settings tab or route', () => {
    registry.registerNavTab({ id: 'calendar', labelKey: 'nav.calendar' });
    registry.registerNavTab({ id: 'calendar', labelKey: 'nav.other' });
    registry.registerSettingsTab({ id: 'gpg', labelKey: 'a', icon: 'key', component: 'a-el' });
    registry.registerSettingsTab({ id: 'gpg', labelKey: 'b', icon: 'key', component: 'b-el' });
    registry.registerRoute({ path: '/calendar/*', component: 'calendar-page' });
    registry.registerRoute({ path: '/calendar/*', component: 'other-page' });

    expect(registry.getNavTabs().map((t) => t.labelKey)).toEqual(['nav.calendar']);
    expect(registry.getSettingsTabs().map((t) => t.component)).toEqual(['a-el']);
    expect(registry.getRoutes().map((r) => r.component)).toEqual(['calendar-page']);
  });
});

describe('ordering', () => {
  it('sorts nav tabs by their order, unordered ones last', () => {
    registry.registerNavTab({ id: 'unordered', labelKey: 'u' });
    registry.registerNavTab({ id: 'c', labelKey: 'c', order: 30 });
    registry.registerNavTab({ id: 'a', labelKey: 'a', order: 10 });
    expect(registry.getNavTabs().map((t) => t.id)).toEqual(['a', 'c', 'unordered']);
  });

  it('sorts a copy, not the registered list', () => {
    registry.registerNavTab({ id: 'b', labelKey: 'b', order: 2 });
    registry.registerNavTab({ id: 'a', labelKey: 'a', order: 1 });
    registry.getNavTabs();
    expect(registry.navTabs.map((t) => t.id)).toEqual(['b', 'a']);
  });
});

describe('enablement', () => {
  beforeEach(() => {
    registry.registerNavTab({ id: 'mail', labelKey: 'm' });
    registry.registerNavTab({ id: 'calendar', pluginId: 'caldav', labelKey: 'c' });
    registry.registerNavTab({ id: 'contacts', pluginId: 'carddav', labelKey: 'k' });
    registry.registerSettingsTab({ id: 'gpg', labelKey: 'g', icon: 'key', component: 'gpg-settings' });
    registry.registerRoute({ path: '/settings', component: 'settings-page' });
    registry.registerRoute({ path: '/calendar/*', pluginId: 'caldav', component: 'calendar-page' });
    registry.registerRoute({ path: '/contacts/*', pluginId: 'carddav', component: 'contacts-page' });
  });

  it('waits for DAV connection availability while keeping settings accessible', () => {
    expect(registry.getNavTabs()).toHaveLength(1);
    expect(registry.getSettingsTabs()).toHaveLength(1);
    expect(registry.getRoutes()).toHaveLength(1);
  });

  it('keeps enabled DAV settings while hiding unconfigured tabs, routes and hooks', async () => {
    registry.registerNavTab({ id: 'tasks', pluginId: 'caldav', labelKey: 't' });
    registry.registerSettingsTab({ id: 'caldav', pluginId: 'caldav', labelKey: 'cal', icon: 'calendar', component: 'cal-settings' });
    registry.registerSettingsTab({ id: 'carddav', pluginId: 'carddav', labelKey: 'card', icon: 'users', component: 'card-settings' });
    const suggest = vi.fn();
    registry.registerHook('composer:suggest', suggest, 'carddav');
    registry.setEnabledPlugins(['caldav', 'carddav', 'mail'], ['mail']);
    expect(registry.getSettingsTabs().map(t => t.id)).toEqual(['caldav', 'carddav']);
    expect(registry.getNavTabs().map(t => t.id)).toEqual(['mail']);
    expect(registry.getRoutes().map(r => r.path)).toEqual(['/settings']);
    await registry.invokeHookAsync('composer:suggest', {});
    expect(suggest).not.toHaveBeenCalled();

    registry.setEnabledPlugins(['caldav', 'carddav', 'mail'], ['mail', 'caldav']);
    expect(registry.getNavTabs().map(t => t.id)).toEqual(['mail', 'calendar', 'tasks']);
    expect(registry.getRoutes().map(r => r.path)).toEqual(['/settings', '/calendar/*']);
    expect(registry.getSettingsTabs().map(t => t.id)).toEqual(['caldav', 'carddav']);
  });

  it('cannot activate a disabled plugin and announces connection-only changes once', () => {
    const heard = vi.fn();
    window.addEventListener('plugins-updated', heard);
    registry.setEnabledPlugins(['caldav'], []);
    registry.setEnabledPlugins(['caldav'], ['caldav', 'carddav']);
    registry.setEnabledPlugins(['caldav'], ['carddav', 'caldav']);
    window.removeEventListener('plugins-updated', heard);
    expect(heard).toHaveBeenCalledTimes(2);
    expect(registry.getNavTabs().map(t => t.id)).toEqual(['calendar']);
  });

  it('keeps only what the enabled plugins own, matching on pluginId before id', () => {
    registry.setEnabledPlugins(['caldav', 'mail']);
    expect(registry.getNavTabs().map((t) => t.id)).toEqual(['mail', 'calendar']);
    expect(registry.getSettingsTabs()).toHaveLength(0);
  });

  it('leaves a disabled plugin\'s route out, not just its tab', () => {
    // The address bar reaches a route without the tab.
    registry.setEnabledPlugins(['carddav']);
    expect(registry.getRoutes().map((r) => r.path)).toEqual(['/settings', '/contacts/*']);

    const table: Record<string, () => unknown> = {};
    for (const route of registry.getRoutes()) table[route.path] = () => route.component;
    window.location.hash = '#/calendar/2026-08';
    expect(new Router(table, () => 'not-found', () => {}).render()).toBe('not-found');
    window.location.hash = '#/contacts/all';
    expect(new Router(table, () => 'not-found', () => {}).render()).toBe('contacts-page');
    window.location.hash = '';
  });

  it('keeps a route that belongs to no plugin when nothing is enabled', () => {
    registry.setEnabledPlugins([]);
    expect(registry.getRoutes().map((r) => r.path)).toEqual(['/settings']);
    expect(registry.getNavTabs()).toHaveLength(0);
  });

  it('announces a change once, and an unchanged answer not at all', () => {
    // /session is re-read on every sign-in and reconnect.
    const heard = vi.fn();
    window.addEventListener('plugins-updated', heard);
    registry.setEnabledPlugins(['caldav', 'carddav']);
    registry.setEnabledPlugins(['carddav', 'caldav']);
    registry.setEnabledPlugins(['caldav']);
    window.removeEventListener('plugins-updated', heard);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

describe('hooks', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('runs every handler with the payload and collects the results in order', () => {
    const seen: unknown[] = [];
    registry.registerHook('compose', (p: unknown) => (seen.push(p), 'a'));
    registry.registerHook('compose', () => 'b');
    const payload = { to: ['a@example.com'] };
    expect(registry.invokeHook('compose', payload)).toEqual(['a', 'b']);
    expect(seen).toEqual([payload]);
  });

  it('isolates a throwing handler on the synchronous path', () => {
    registry.registerHook('compose', () => {
      throw new Error('broken plugin');
    });
    registry.registerHook('compose', () => 'survivor');
    expect(registry.invokeHook('compose', {})).toEqual(['survivor']);
    expect(console.error).toHaveBeenCalled();
  });

  it('keeps what the other async handlers produced when one rejects', async () => {
    const ran: string[] = [];
    registry.registerHook('save', async () => (ran.push('a'), 'first'));
    registry.registerHook('save', async () => {
      ran.push('b');
      throw new Error('broken plugin');
    });
    registry.registerHook('save', async () => (ran.push('c'), 'third'));
    expect(await registry.invokeHookAsync('save', {})).toEqual(['first', 'third']);
    expect(ran).toEqual(['a', 'b', 'c']);
  });

  it('reports the failure count to a caller that must not proceed', async () => {
    // composer:presend: a GPG handler that threw has not approved the send.
    registry.registerHook('composer:presend', async () => 'ok');
    registry.registerHook('composer:presend', async () => {
      throw new Error('encryption failed');
    });
    expect(await registry.invokeHookSettled('composer:presend', {})).toEqual({ results: ['ok'], failed: 1 });
  });

  it('answers an unregistered hook with nothing', async () => {
    expect(registry.invokeHook('nobody', {})).toEqual([]);
    expect(await registry.invokeHookAsync('nobody', {})).toEqual([]);
    expect(await registry.invokeHookSettled('nobody', {})).toEqual({ results: [], failed: 0 });
  });

  it('skips a disabled plugin\'s handlers on both paths', async () => {
    const seen: string[] = [];
    registry.registerHook('composer:send', () => void seen.push('carddav'), 'carddav');
    registry.registerHook('composer:presend', async () => void seen.push('gpg'), 'gpg');
    registry.setEnabledPlugins(['caldav']);
    registry.invokeHook('composer:send', {});
    await registry.invokeHookAsync('composer:presend', {});
    expect(seen).toEqual([]);
  });

  it('waits for DAV availability before running its handlers', async () => {
    const seen: string[] = [];
    registry.registerHook('composer:send', async () => void seen.push('carddav'), 'carddav');
    await registry.invokeHookAsync('composer:send', {});
    registry.setEnabledPlugins(['carddav']);
    await registry.invokeHookAsync('composer:send', {});
    expect(seen).toEqual(['carddav']);
  });

  it('always runs a handler that belongs to no plugin', async () => {
    const seen: string[] = [];
    registry.registerHook('composer:send', async () => void seen.push('app'));
    registry.setEnabledPlugins([]);
    await registry.invokeHookAsync('composer:send', {});
    expect(seen).toEqual(['app']);
  });
});

describe('synchronous async-hook failures', () => {
  it('counts a synchronous throw and still invokes every handler immediately', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const seen: string[] = [];
    registry.registerHook('composer:presend', () => { seen.push('first'); return 'first'; });
    registry.registerHook('composer:presend', () => { seen.push('bad'); throw new Error('broken'); });
    registry.registerHook('composer:presend', () => { seen.push('last'); return Promise.resolve('last'); });
    const pending = registry.invokeHookSettled('composer:presend', {});
    expect(seen).toEqual(['first', 'bad', 'last']);
    expect(await pending).toEqual({ results: ['first', 'last'], failed: 1 });
  });
});

describe('page modules', () => {
  it('fetches a page when it is first shown, not when it is registered, and once', async () => {
    const tag = 'lazy-shown-page';
    const load = vi.fn(async () => customElements.define(tag, class extends HTMLElement {}));
    registry.registerRoute({ path: '/lazy', component: tag, load });
    expect(load).not.toHaveBeenCalled();

    // Shown before its module has arrived, as the shell shows it.
    const page = document.body.appendChild(document.createElement(tag));
    loadComponent(registry.getRoutes()[0]);
    await load.mock.results[0].value;
    loadComponent(registry.getRoutes()[0]);

    expect(load).toHaveBeenCalledTimes(1);
    expect(page).toBeInstanceOf(customElements.get(tag)!);
    page.remove();
  });

  it('says a page whose import failed cannot be shown, and does not import it again', async () => {
    // The browser keeps a failed import in the document's module map, and
    // importing the module again rejects at once without a request: trying
    // again each time the page was shown fetched nothing. The load here
    // rejects every time, as the browser's does.
    const tag = 'lazy-failed-pane';
    vi.spyOn(Logger, 'error').mockImplementation(() => {});
    const load = vi.fn(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
    const failed = vi.fn();
    const tab = { id: 'lazy', labelKey: 'l', icon: 'key', component: tag, load };

    expect(loadComponent(tab, failed)).toBe(true);
    await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(1));

    expect(loadComponent(tab, failed)).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
    expect(Logger.error).toHaveBeenCalledTimes(1);
  });

  it('says a page cannot be shown when its load settles without defining it', async () => {
    // As in a build: Vite's preload helper resolves the import with nothing
    // once app-update has handled the error event it raises for it, and the
    // page's element is never defined.
    const tag = 'lazy-undefined-page';
    vi.spyOn(Logger, 'error').mockImplementation(() => {});
    const load = vi.fn(async () => undefined);
    const failed = vi.fn();
    const route = { path: '/undefined', component: tag, load };

    expect(loadComponent(route, failed)).toBe(true);
    await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(1));

    expect(loadComponent(route, failed)).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('leaves a page with nothing to load alone', () => {
    expect(() => loadComponent({ component: 'div' })).not.toThrow();
  });
});

describe('pages fetched ahead of their visit', () => {
  const pluginId = 'caldav';
  const calendar = '/assets/calendar-A.js';
  const tasks = '/assets/tasks-B.js';
  const shared = '/assets/shared-C.js';
  const listed = (entry: string, ...rest: string[]) => ({ entry, assets: [entry, ...rest].sort() });
  /** What the native import of a page's module would do: run it. */
  let imported: ReturnType<typeof vi.fn<(url: string) => Promise<unknown>>>;

  beforeEach(() => {
    resetPrefetchedPageAssets();
    const manifest = document.createElement('script');
    manifest.id = 'alps-route-assets';
    manifest.type = 'application/json';
    manifest.textContent = JSON.stringify({
      'caldav/ahead-calendar-page': listed(calendar, shared),
      'caldav/ahead-tasks-page': listed(tasks, shared),
      'caldav/ahead-defined-page': listed(calendar),
      'caldav/ahead-visited-page': listed(tasks),
      'caldav/ahead-recovered-page': listed(calendar),
      'caldav/ahead-run-page': listed(calendar, shared),
      'caldav/ahead-broken-page': listed(tasks),
    });
    document.head.append(manifest);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('')));
    imported = vi.fn(async () => undefined);
    setPageModuleImporterForTests(imported);
  });

  afterEach(() => {
    document.getElementById('alps-route-assets')?.remove();
    setPageModuleImporterForTests(null);
    vi.unstubAllGlobals();
  });

  it('fetches each build asset once without invoking a loader', async () => {
    const response = new Response('');
    const readBody = vi.spyOn(response, 'arrayBuffer');
    vi.mocked(fetch).mockResolvedValueOnce(response);
    const load = vi.fn(async () => {});
    const routes = [
      { path: '/calendar', component: 'ahead-calendar-page', pluginId, load },
      { path: '/tasks', component: 'ahead-tasks-page', pluginId, load },
    ];

    prefetchPages(routes);
    prefetchPages(routes);

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenCalledWith(calendar, { priority: 'low' });
    expect(fetch).toHaveBeenCalledWith(tasks, { priority: 'low' });
    expect(fetch).toHaveBeenCalledWith(shared, { priority: 'low' });
    await vi.waitFor(() => expect(readBody).toHaveBeenCalledOnce());
    expect(load).not.toHaveBeenCalled();
  });

  it('runs a page once every file of it is cached, not through its loader', async () => {
    // Left to the visit, running Calendar's module took long enough for the
    // window to go white between the page leaving and the one arriving.
    const component = 'ahead-run-page';
    const downloads: Array<(response: Response) => void> = [];
    vi.mocked(fetch).mockImplementation(() => new Promise(resolve => downloads.push(resolve)));
    imported.mockImplementation(async () => customElements.define(component, class extends HTMLElement {}));
    const load = vi.fn(async () => {});

    prefetchPages([{ path: '/calendar', component, pluginId, load }]);
    await vi.waitFor(() => expect(downloads).toHaveLength(2));
    downloads[0](new Response(''));
    await new Promise(resolve => setTimeout(resolve));
    expect(imported, 'a file of the page was still downloading').not.toHaveBeenCalled();

    downloads[1](new Response(''));
    await customElements.whenDefined(component);
    expect(imported).toHaveBeenCalledExactlyOnceWith(new URL(calendar, document.baseURI).href);
    expect(load).not.toHaveBeenCalled();
  });

  it('leaves a page whose module failed to run to its visit, without a word', async () => {
    const component = 'ahead-broken-page';
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    imported.mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'));
    const announced = vi.fn();
    window.addEventListener(PLUGIN_LOAD_FAILED_EVENT, announced);
    const load = vi.fn(async () => customElements.define(component, class extends HTMLElement {}));
    const route = { path: '/tasks', component, pluginId, load };
    try {
      prefetchPages([route]);
      await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
      expect(announced).not.toHaveBeenCalled();

      expect(loadComponent(route)).toBe(true);
      await customElements.whenDefined(component);
      expect(load).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener(PLUGIN_LOAD_FAILED_EVENT, announced);
    }
  });

  it('leaves a route from another plugin or without matching built assets alone', () => {
    const load = vi.fn(async () => {});
    prefetchPages([
      { path: '/other', component: 'ahead-calendar-page', pluginId: 'other', load },
      { path: '/unknown', component: 'ahead-unknown-page', pluginId, load },
    ]);

    expect(fetch).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });

  it('skips a page already defined or being loaded for a visit', () => {
    customElements.define('ahead-defined-page', class extends HTMLElement {});
    const defined = vi.fn(async () => {});
    const load = vi.fn(() => new Promise<unknown>(() => {}));
    const visited = { path: '/visited', component: 'ahead-visited-page', pluginId, load };
    loadComponent(visited);

    prefetchPages([{ path: '/defined', component: 'ahead-defined-page', pluginId, load: defined }, visited]);

    expect(fetch).not.toHaveBeenCalled();
    expect(defined).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledOnce();
  });

  it('does not run a page that a visit began importing while its files downloaded', async () => {
    const component = 'ahead-tasks-page';
    let downloaded!: (response: Response) => void;
    vi.mocked(fetch).mockImplementation(() => new Promise(resolve => { downloaded = resolve; }));
    const load = vi.fn(() => new Promise<unknown>(() => {}));
    const route = { path: '/tasks', component, pluginId, load };

    prefetchPages([route]);
    loadComponent(route);
    downloaded(new Response(''));
    await new Promise(resolve => setTimeout(resolve));

    expect(load).toHaveBeenCalledOnce();
    expect(imported).not.toHaveBeenCalled();
  });

  it('leaves the route loader available after a failed asset fetch', async () => {
    const component = 'ahead-recovered-page';
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    vi.mocked(fetch).mockResolvedValueOnce(new Response('', { status: 503 }));
    const load = vi.fn(async () => customElements.define(component, class extends HTMLElement {}));
    const route = { path: '/calendar', component, pluginId, load };
    const announced = vi.fn();
    window.addEventListener(PLUGIN_LOAD_FAILED_EVENT, announced);
    try {
      prefetchPages([route]);
      await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
      expect(load).not.toHaveBeenCalled();
      expect(imported, 'a page whose file failed to download was run').not.toHaveBeenCalled();

      prefetchPages([route]);
      expect(fetch).toHaveBeenCalledTimes(2);

      expect(loadComponent(route)).toBe(true);
      await customElements.whenDefined(component);
      expect(load).toHaveBeenCalledOnce();
      expect(announced).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(PLUGIN_LOAD_FAILED_EVENT, announced);
    }
  });

  it('fetches nothing while the browser is offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    prefetchPages([{ path: '/calendar', component: 'ahead-calendar-page', pluginId, load: async () => {} }]);

    expect(fetch).not.toHaveBeenCalled();
  });
});
