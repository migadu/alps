/**
 * The plugin pages the shell fetches while the app is idle.
 *
 * A page module is named by a hash of its content and the server keeps only
 * its own build's files, so a tab left open across an upgrade reloaded on the
 * first visit to Calendar or Contacts. Prefetch keeps the assets available
 * in the HTTP cache when the server's build changes.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import '../src/components/app-root';
import { registry, resetPrefetchedPageAssets, setPageModuleImporterForTests } from '../src/plugin-registry';
import * as appUpdate from '../src/services/app-update';
import { cleanup, mount, waitFor } from './helpers/dom';

vi.mock('unicode-emoji-picker', () => ({ defineUnicodeEmojiPicker: () => {} }));

type El = HTMLElement & Record<string, any>;

let idle: Map<number, () => void>;
let calendar: Mock<() => Response>;
let contacts: Mock<() => Response>;
let connectivity: Promise<Response> | undefined;

beforeEach(() => {
  idle = new Map();
  let nextIdleId = 0;
  vi.stubGlobal('requestIdleCallback', vi.fn((callback: () => void) => {
    const id = ++nextIdleId;
    idle.set(id, callback);
    return id;
  }));
  vi.stubGlobal('cancelIdleCallback', vi.fn((id: number) => idle.delete(id)));
  calendar = vi.fn(() => new Response(''));
  contacts = vi.fn(() => new Response(''));
  connectivity = undefined;
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url === '/assets/calendar-A.js') return calendar();
    if (url === '/assets/contacts-B.js') return contacts();
    if (url === '/site.webmanifest' && connectivity) return connectivity;
    return new Response('{}', { status: 404 });
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  registry.routes = [];
  registry.enabledPlugins = null;
  registry.activePlugins = null;
  resetPrefetchedPageAssets();
  const manifest = document.createElement('script');
  manifest.id = 'alps-route-assets';
  manifest.type = 'application/json';
  manifest.textContent = JSON.stringify({
    'caldav/prefetch-calendar-page': { entry: '/assets/calendar-A.js', assets: ['/assets/calendar-A.js'] },
    'carddav/prefetch-contacts-page': { entry: '/assets/contacts-B.js', assets: ['/assets/contacts-B.js'] },
  });
  document.head.append(manifest);
  setPageModuleImporterForTests(async () => undefined);
  registry.registerRoute({ path: '/prefetch-calendar/*', component: 'prefetch-calendar-page', pluginId: 'caldav', load: async () => {} });
  registry.registerRoute({ path: '/prefetch-contacts/*', component: 'prefetch-contacts-page', pluginId: 'carddav', load: async () => {} });
});

afterEach(() => {
  cleanup();
  document.getElementById('alps-route-assets')?.remove();
  setPageModuleImporterForTests(null);
  registry.routes = [];
  registry.enabledPlugins = null;
  registry.activePlugins = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function runIdleCallbacks() {
  const callbacks = [...idle.values()];
  idle.clear();
  callbacks.forEach(callback => callback());
}

describe('plugin pages fetched while idle', () => {
  it('are the pages of the plugins this account has', async () => {
    registry.setEnabledPlugins(['caldav', 'carddav'], ['caldav']);
    await mount<El>('app-root');

    runIdleCallbacks();

    expect(calendar).toHaveBeenCalledTimes(1);
    expect(contacts).not.toHaveBeenCalled();
  });

  it('wait for /session to say which pages there are and then for idle', async () => {
    await mount<El>('app-root');
    expect(idle.size).toBe(1); // Only the composer prefetch.
    runIdleCallbacks();
    expect(calendar).not.toHaveBeenCalled();

    registry.setEnabledPlugins(['caldav', 'carddav'], ['caldav', 'carddav']);

    expect(calendar).not.toHaveBeenCalled();
    runIdleCallbacks();
    expect(calendar).toHaveBeenCalledTimes(1);
    expect(contacts).toHaveBeenCalledTimes(1);
  });

  it('are not fetched before the app has been idle', async () => {
    await mount<El>('app-root');
    registry.setEnabledPlugins(['caldav'], ['caldav']);

    expect(calendar).not.toHaveBeenCalled();
  });

  it('are not fetched when a newer build is discovered while waiting for idle', async () => {
    const updatePending = vi.spyOn(appUpdate, 'updatePending').mockReturnValue(false);
    registry.setEnabledPlugins(['caldav'], ['caldav']);
    await mount<El>('app-root');

    updatePending.mockReturnValue(true);
    runIdleCallbacks();

    expect(calendar).not.toHaveBeenCalled();
  });

  it('are not fetched for a shell that has left the document', async () => {
    registry.setEnabledPlugins(['caldav'], ['caldav']);
    const root = await mount<El>('app-root');
    root.remove();

    runIdleCallbacks();

    expect(calendar).not.toHaveBeenCalled();
  });

  it('waits for confirmed connectivity and a new idle slot after going offline', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    registry.setEnabledPlugins(['caldav'], ['caldav']);
    await mount<El>('app-root');

    online.mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    expect(window.cancelIdleCallback).toHaveBeenCalledTimes(1);
    runIdleCallbacks();
    expect(calendar).not.toHaveBeenCalled();

    let confirmConnectivity!: (response: Response) => void;
    connectivity = new Promise<Response>(resolve => { confirmConnectivity = resolve; });
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(idle.size).toBe(0);

    confirmConnectivity(new Response(null, { status: 204 }));
    await waitFor(() => idle.size === 1, 'the reconnect idle callback');
    expect(calendar).not.toHaveBeenCalled();

    runIdleCallbacks();
    expect(calendar).toHaveBeenCalledTimes(1);
  });
});
