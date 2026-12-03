import { Logger } from './utils/logger';

export interface NavTab {
    id: string;
    pluginId?: string;
    labelKey: string;
    icon?: string;
    order?: number;
}

export interface SettingsTab {
    id: string;
    pluginId?: string;
    labelKey: string; // The i18n translation key for the tab label
    icon: string;     // The icon name for the sidebar
    component: string; // The HTML custom element tag name, e.g. 'alps-password-settings'
    /** Fetches the module that defines `component`; see {@link Route.load}. */
    load?: () => Promise<unknown>;
}

export interface Route {
    path: string;
    component: string;
    /**
     * The plugin that owns this route, matched against the enabled set exactly
     * as a nav tab's is. An omitted pluginId means "not a plugin's route", and
     * such a route always resolves — which is what the app's own routes are.
     *
     * Gating this and not just the tab is the difference between HIDING a
     * surface and DISABLING it: the tab is only how a user reaches a route, and
     * `#/calendar` typed into the address bar reaches it without one.
     */
    pluginId?: string;
    /**
     * Imports the module that defines `component` when the page opens.
     *
     * Every plugin's `index.ts` is imported eagerly, so a page it imports
     * statically ships in the first download: Calendar, Tasks, Contacts and the
     * plugins' settings panes were a third of it, for a user who opened the
     * inbox. A plugin passes `() => import('./its-page')` here instead, and
     * keeps static only what the mail view itself shows (a reader banner, a
     * hook's service).
     */
    load?: () => Promise<unknown>;
}

export const PLUGIN_LOAD_FAILED_EVENT = 'plugin-load-failed';

/** Failed native imports stay failed until the document is reloaded. */
const failedComponents = new Map<string, unknown>();
const loadingComponents = new Map<string, Set<() => void>>();
const announcedFailures = new Set<string>();

/** A real navigation rearms the shell's safe escape action for a failed page. */
export function resetComponentLoadFailures(): void {
    announcedFailures.clear();
}

/**
 * Start a page's one shared import and allow its existing element to upgrade.
 * False means the caller must draw the recovery notice instead. A handled
 * Vite preload error may fulfill without defining the tag, which also fails.
 *
 * Every pending caller hears failure, and the shell's event remains deduped
 * until navigation. Failed native imports cannot be retried in this document;
 * the notice offers a reload after safely persisting open composition.
 */
export function loadComponent(
    entry: { component: string; load?: () => Promise<unknown> },
    onFailure?: () => void,
): boolean {
    const { component, load } = entry;
    if (!load || customElements.get(component)) {
        failedComponents.delete(component);
        announcedFailures.delete(component);
        return true;
    }
    const announce = (error: unknown) => {
        if (announcedFailures.has(component)) return;
        announcedFailures.add(component);
        Logger.error(`Failed to load <${component}>`, error);
        window.dispatchEvent(new CustomEvent(PLUGIN_LOAD_FAILED_EVENT, { detail: { component } }));
    };
    if (failedComponents.has(component)) {
        announce(failedComponents.get(component));
        return false;
    }
    const existing = loadingComponents.get(component);
    if (existing) {
        if (onFailure) existing.add(onFailure);
        return true;
    }
    const callbacks = new Set<() => void>();
    if (onFailure) callbacks.add(onFailure);
    loadingComponents.set(component, callbacks);
    const fail = (error: unknown) => {
        if (customElements.get(component) || failedComponents.has(component)) return;
        failedComponents.set(component, error);
        announce(error);
        callbacks.forEach(callback => callback());
    };
    let pending: Promise<unknown>;
    try {
        pending = load.call(entry);
    } catch (error) {
        fail(error);
        loadingComponents.delete(component);
        return false;
    }
    void Promise.resolve(pending).then(() => {
        if (!customElements.get(component)) throw new Error(`The module did not define <${component}>`);
        announcedFailures.delete(component);
    }).catch(fail).finally(() => loadingComponents.delete(component));
    return true;
}

/** A page's files in this document's build, as `index.html` lists them. */
interface RouteAssets {
    /** The page's own module. */
    entry: string;
    /** Every file the page needs beyond the first download, the entry included. */
    assets: string[];
}

/** Each asset's one download into the HTTP cache, dropped when it fails. */
const prefetchedPageAssets = new Map<string, Promise<void>>();

/**
 * Get these pages ready ahead of their first visit: first their files into
 * the HTTP cache, then, once every file of a page is there, the page's module
 * run, so that its element is defined before the page is opened.
 *
 * Both halves matter. Cached files outlive an upgrade that removes them from
 * the server. A module run ahead means the first visit draws the page at once:
 * left to the visit, running Calendar's module took long enough for the
 * window to go white between the page that left and the one arriving.
 *
 * The download comes first because a native import can hold a failed fetch in
 * the document's module map. The module is imported only from files the cache
 * has just answered with, and directly, not through the route's `load`: a
 * failure there reaches Vite's preload handler, and app-update reloads the tab
 * for it, which would be a reload the user did not ask for. A failure at
 * either step is logged and left to the visit, which imports through `load`
 * and recovers as usual.
 */
export function prefetchPages(entries: readonly Route[]): void {
    if (!navigator.onLine) return;
    const manifest = document.getElementById('alps-route-assets')?.textContent;
    if (!manifest) return;
    const assetsByRoute = JSON.parse(manifest) as Record<string, RouteAssets | undefined>;
    for (const { pluginId, component, load } of entries) {
        if (!pluginId || !load || !isWaiting(component)) continue;
        const listed = assetsByRoute[`${pluginId}/${component}`];
        if (!listed) continue;
        void Promise.all(listed.assets.map(warmPageAssetOnce))
            .then(() => runPageAhead(component, listed.entry))
            .catch(error => Logger.warn(`Could not fetch <${component}> ahead of its visit`, error));
    }
}

/** Neither defined, nor being imported for a visit, nor failed in one. */
function isWaiting(component: string): boolean {
    return !customElements.get(component)
        && !loadingComponents.has(component) && !failedComponents.has(component);
}

function warmPageAssetOnce(asset: string): Promise<void> {
    let warming = prefetchedPageAssets.get(asset);
    if (!warming) {
        warming = warmPageAsset(asset);
        prefetchedPageAssets.set(asset, warming);
        warming.catch(() => prefetchedPageAssets.delete(asset));
    }
    return warming;
}

async function runPageAhead(component: string, entry: string): Promise<void> {
    // A visit may have started the import while the files downloaded.
    if (!isWaiting(component)) return;
    // Against the document, as the manifest is written: a build with a
    // relative base lists its files relative to index.html, not to this module.
    await importPageModule(new URL(entry, document.baseURI).href);
}

const nativeImport = (url: string): Promise<unknown> => import(/* @vite-ignore */ url);
let importPageModule = nativeImport;

/** Tests only: stand in for the native import of a page's module, or restore it. */
export function setPageModuleImporterForTests(importer: ((url: string) => Promise<unknown>) | null): void {
    importPageModule = importer ?? nativeImport;
}

async function warmPageAsset(asset: string): Promise<void> {
    const response = await fetch(asset, { priority: 'low' });
    if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`${asset}: HTTP ${response.status}`);
    }
    // Complete the download so the browser can cache the response.
    await response.arrayBuffer();
}

/** Tests only: forget which pages were fetched ahead. */
export function resetPrefetchedPageAssets(): void {
    prefetchedPageAssets.clear();
}

/** Set equality, so a re-read of /session that changed nothing announces
 * nothing. */
function sameEnablement(a: Set<string> | null, b: Set<string> | null): boolean {
    if (a === null || b === null) return a === b;
    if (a.size !== b.size) return false;
    for (const value of a) {
        if (!b.has(value)) return false;
    }
    return true;
}

class PluginRegistry {
    navTabs: NavTab[] = [];
    settingsTabs: SettingsTab[] = [];
    routes: Route[] = [];
    hooks: Map<string, { handler: Function; pluginId?: string }[]> = new Map();
    enabledPlugins: Set<string> | null = null;
    /** Enabled plugins whose account connection is configured. Settings still
     * use enabledPlugins, so an unconfigured DAV account can be set up. */
    activePlugins: Set<string> | null = null;

    /** The plugins /session names as on, or null for "not known yet": all of them. */
    setEnabledPlugins(plugins: string[] | null, activePlugins: string[] | null = plugins) {
        const next = plugins === null ? null : new Set(plugins);
        const active = activePlugins === null ? null : new Set(activePlugins);
        // Idempotent, because the callers are not: /session is re-read on every
        // sign-in and reconnect, and each would otherwise announce a change that
        // never happened — costing a full re-render in all three listeners and
        // re-installing the route table under whichever plugin page is open.
        if (sameEnablement(this.enabledPlugins, next) && sameEnablement(this.activePlugins, active)) return;
        this.enabledPlugins = next;
        this.activePlugins = active;
        window.dispatchEvent(new CustomEvent('plugins-updated'));
    }

    /** Is `pluginId` (or, for a nav/settings tab, its id) enabled here? */
    private isEnabled(pluginName: string): boolean {
        return this.enabledPlugins === null || this.enabledPlugins.has(pluginName);
    }

    /** What this account's last /session said of its DAV connections, to go
     * by until this page load's own answer: see setRememberedActive. */
    private rememberedActive: Set<string> | null = null;

    private isActive(pluginName: string): boolean {
        // Until /session answers, do not issue DAV reads against an account
        // that may have no server: only one known to have had a connection
        // the last time gets its pages. Other plugins keep their startup
        // behavior.
        if (!this.isEnabled(pluginName)) return false;
        if (this.activePlugins) return this.activePlugins.has(pluginName);
        return (pluginName !== 'caldav' && pluginName !== 'carddav')
            || this.rememberedActive?.has(pluginName) === true;
    }

    /** Whether /session has said which plugins have a connection. */
    get activeKnown(): boolean {
        return this.activePlugins !== null;
    }

    /**
     * The DAV plugins the account had a connection for when /session last
     * answered, or null for none known. A reload on a calendar page then has
     * its page and tabs at once, rather than only after /session answers, or
     * never when that request fails. /session still has the last word.
     */
    setRememberedActive(plugins: string[] | null) {
        const next = plugins === null ? null : new Set(plugins);
        if (sameEnablement(this.rememberedActive, next)) return;
        this.rememberedActive = next;
        if (this.activePlugins === null) window.dispatchEvent(new CustomEvent('plugins-updated'));
    }

    /** Apply a saved/reset connection before the next /session read returns,
     * so removing an endpoint cannot mount a new page against no server. */
    setDAVConnectionConfigured(service: 'caldav' | 'carddav', configured: boolean) {
        const active = new Set(this.activePlugins ?? this.enabledPlugins ?? []);
        if (configured) active.add(service);
        else active.delete(service);
        this.setEnabledPlugins(this.enabledPlugins === null ? null : [...this.enabledPlugins], [...active]);
    }

    /**
     * A hook, and WHOSE it is.
     *
     * `pluginId` is what makes disabling a plugin mean anything here. Routes,
     * nav tabs and settings tabs are all filtered by it — hooks were not,
     * because they carried no owner to filter by. And every plugin's frontend
     * `index.ts` is imported eagerly, so a disabled plugin's module still ran
     * and still registered: carddav kept answering composer suggestions and
     * `composer:send`, and GPG kept running `composer:presend` on every send,
     * for a plugin the deployment had switched off.
     *
     * Optional, because a hook with no owner belongs to the app rather than to
     * a plugin — those always run.
     */
    registerHook(hookName: string, handler: Function, pluginId?: string) {
        if (!this.hooks.has(hookName)) {
            this.hooks.set(hookName, []);
        }
        this.hooks.get(hookName)!.push({ handler, pluginId });
    }

    /** The handlers for `hookName` that this deployment actually enables. */
    private enabledHandlers(hookName: string): Function[] {
        return (this.hooks.get(hookName) || [])
            .filter(entry => !entry.pluginId || this.isActive(entry.pluginId))
            .map(entry => entry.handler);
    }

    /**
     * Every handler runs; the ones that resolved contribute. Failures are
     * logged and DROPPED.
     *
     * This was a bare `Promise.all`, so one plugin's rejection aborted the whole
     * invocation and discarded the results of every handler that had already
     * resolved — the opposite of what the synchronous `invokeHook` below does,
     * which wraps each handler individually so a bad plugin cannot take the
     * others down. Two methods with one purpose and opposite failure semantics.
     *
     * A caller that must NOT proceed when a handler failed uses
     * {@link invokeHookSettled} instead — see `composer:presend`, where
     * swallowing the GPG plugin's error would send the plaintext.
     */
    async invokeHookAsync(hookName: string, payload: any): Promise<any[]> {
        const { results } = await this.invokeHookSettled(hookName, payload);
        return results;
    }

    /**
     * The same fan-out, with the failures reported rather than dropped.
     *
     * The distinction matters wherever "a handler did not run" is not the same
     * as "a handler had nothing to say": a presend hook that throws has not
     * approved the send, it has failed to decide — and the safe reading of that
     * is to stop, not to send whatever the message happened to be.
     */
    async invokeHookSettled(
        hookName: string,
        payload: any,
    ): Promise<{ results: any[]; failed: number }> {
        const handlers = this.enabledHandlers(hookName);
        const settled = await Promise.allSettled(handlers.map(handler => new Promise(resolve => resolve(handler(payload)))));
        const results: any[] = [];
        let failed = 0;
        for (const outcome of settled) {
            if (outcome.status === 'fulfilled') {
                results.push(outcome.value);
            } else {
                failed += 1;
                console.error(`Error in async hook ${hookName}:`, outcome.reason);
            }
        }
        return { results, failed };
    }

    invokeHook(hookName: string, payload: any): any[] {
        const handlers = this.enabledHandlers(hookName);
        const results: any[] = [];
        handlers.forEach(handler => {
            try {
                results.push(handler(payload));
            } catch (e) {
                console.error(`Error in hook ${hookName}:`, e);
            }
        });
        return results;
    }

    registerNavTab(tab: NavTab) {
        if (!this.navTabs.find(t => t.id === tab.id)) {
            this.navTabs.push(tab);
        }
    }

    getNavTabs(): NavTab[] {
        const tabs = this.navTabs.filter(t => this.isActive(t.pluginId || t.id));
        return tabs.slice().sort((a, b) => (a.order || 999) - (b.order || 999));
    }

    registerSettingsTab(tab: SettingsTab) {
        if (!this.settingsTabs.find(t => t.id === tab.id)) {
            this.settingsTabs.push(tab);
        }
    }

    getSettingsTabs(): SettingsTab[] {
        if (this.enabledPlugins !== null) {
            return this.settingsTabs.filter(t => this.isEnabled(t.pluginId || t.id));
        }
        return this.settingsTabs;
    }

    registerRoute(route: Route) {
        if (!this.routes.find(r => r.path === route.path)) {
            this.routes.push(route);
        }
    }

    /**
     * The routes the app should install. A disabled plugin's route is left OUT
     * rather than merely hidden from the nav: the tab is one way to a route and
     * the address bar is another, and a user who typed `#/calendar` would
     * otherwise land on a page whose tab this same answer just removed.
     *
     * app-root recomputes these on `plugins-updated`, because the answer
     * arrives from /session after the first render.
     */
    getRoutes(): Route[] {
        return this.routes.filter(r => !r.pluginId || this.isActive(r.pluginId));
    }
}

export const registry = new PluginRegistry();
