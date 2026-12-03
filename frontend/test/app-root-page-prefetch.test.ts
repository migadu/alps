/**
 * The plugin pages the shell fetches while the app is idle.
 *
 * A page module is named by a hash of its content and the server keeps only
 * its own build's files, so a tab left open across an upgrade reloaded on the
 * first visit to Calendar or Contacts. A page fetched while the build still
 * matched is already in the tab.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import '../src/components/app-root';
import { registry, resetPrefetchedPages } from '../src/plugin-registry';
import * as appUpdate from '../src/services/app-update';
import { cleanup, mount } from './helpers/dom';

vi.mock('unicode-emoji-picker', () => ({ defineUnicodeEmojiPicker: () => {} }));

type El = HTMLElement & Record<string, any>;

let idle: Array<() => void>;
let calendar: Mock<() => Promise<unknown>>;
let contacts: Mock<() => Promise<unknown>>;

beforeEach(() => {
  idle = [];
  vi.stubGlobal('requestIdleCallback', vi.fn((callback: () => void) => idle.push(callback)));
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  registry.routes = [];
  registry.enabledPlugins = null;
  registry.activePlugins = null;
  resetPrefetchedPages();
  calendar = vi.fn(() => new Promise<unknown>(() => {}));
  contacts = vi.fn(() => new Promise<unknown>(() => {}));
  registry.registerRoute({ path: '/prefetch-calendar/*', component: 'prefetch-calendar-page', pluginId: 'caldav', load: calendar });
  registry.registerRoute({ path: '/prefetch-contacts/*', component: 'prefetch-contacts-page', pluginId: 'carddav', load: contacts });
});

afterEach(() => {
  cleanup();
  registry.routes = [];
  registry.enabledPlugins = null;
  registry.activePlugins = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settle = () => idle.splice(0).forEach(callback => callback());

describe('plugin pages fetched while idle', () => {
  it('are the pages of the plugins this account has', async () => {
    registry.setEnabledPlugins(['caldav', 'carddav'], ['caldav']);
    await mount<El>('app-root');

    settle();

    expect(calendar).toHaveBeenCalledTimes(1);
    expect(contacts).not.toHaveBeenCalled();
  });

  it('wait for /session to say which pages there are', async () => {
    await mount<El>('app-root');
    settle();
    expect(calendar).not.toHaveBeenCalled();

    registry.setEnabledPlugins(['caldav', 'carddav'], ['caldav', 'carddav']);

    expect(calendar).toHaveBeenCalledTimes(1);
    expect(contacts).toHaveBeenCalledTimes(1);
  });

  it('are not fetched before the app has been idle', async () => {
    await mount<El>('app-root');
    registry.setEnabledPlugins(['caldav'], ['caldav']);

    expect(calendar).not.toHaveBeenCalled();
  });

  it('are not fetched once a newer build is known', async () => {
    // This tab's files are gone then, and asking for one reloads the tab.
    vi.spyOn(appUpdate, 'updatePending').mockReturnValue(true);
    registry.setEnabledPlugins(['caldav'], ['caldav']);
    await mount<El>('app-root');

    settle();

    expect(calendar).not.toHaveBeenCalled();
  });

  it('are not fetched for a shell that has left the document', async () => {
    registry.setEnabledPlugins(['caldav'], ['caldav']);
    const root = await mount<El>('app-root');
    root.remove();

    settle();

    expect(calendar).not.toHaveBeenCalled();
  });
});
