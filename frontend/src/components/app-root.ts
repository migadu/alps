import { ModalPortal } from '../utils/modal-portal';
import { html, css, LitElement, nothing } from 'lit';
import { renderIcon } from '../utils/ui';
import { domainConfigured } from '../utils/branding';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { keyed } from 'lit/directives/keyed.js';
import { Router } from '../router';
import { loadComponent, PLUGIN_LOAD_FAILED_EVENT, prefetchPages, registry, resetComponentLoadFailures } from '../plugin-registry';
import './alps-page-load-error';
import './alps-loader';

// Import pages
import '../pages/login-page';
import '../pages/mailbox-page';
import '../pages/original-message-page';
import '../pages/print-page';
import '../pages/login-webauthn-page';
import '../pages/login-totp-page';

// Compose imports
import { provide } from '@lit/context';
// NOT imported statically: the composer window carries the rich-text editor and
// the emoji table, which together outweigh everything else the app loads. See
// `ensureComposerLoaded` — it is fetched on the first compose, and prefetched
// once the app goes idle so that first compose does not wait on the network.
import './toast-notification';
import './ui-modal';
import './settings-window';
import './keyboard-shortcuts-dialog';
import { characterShortcutAllowed } from '../utils/keyboard-shortcuts';
import './alps-attachment-preview';
import { composeContext, ComposeStore } from '../store/compose-store';
import type { ComposerInstance } from '../store/compose-store';
import { activeUsername, settingsContext, SettingsStore } from '../store/settings-store';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { linkedAccountsContext, linkedAccountsStore } from '../store/linked-accounts-store';
import { autoLogoutService } from '../services/auto-logout';
import { clearSessionSettings } from '../store/settings-store';
import { setLoginNotice } from '../utils/login-notice';
import { signedOutOnPurpose } from '../utils/signed-out';
import { applyUpdate, registerBusyProbe, reloadForMissingPage, reloadMissingPageWhenIdle, UPDATE_AVAILABLE_EVENT, updatePending } from '../services/app-update';
import { Logger } from '../utils/logger';
import { isSettingsHash, matchesTabRoute, settingsCategoryOf, settingsHash } from '../utils/routes';
import { BACKGROUND_CHANGED_EVENT, ensurePageEntry, nextSettingsEntry, pageEntryId, settingsEntry, stampSettingsEntry, type SettingsEntry } from '../utils/settings-history';
import { endBoot } from '../utils/boot-splash';
import { ARRIVING_ATTRIBUTE, isReadyingPage, PAGE_READY_EVENT, PAGE_SHOWN_EVENT, type ReadyingPage } from '../utils/page-ready';
import { anyEditKept } from '../utils/kept-edits';

const DEFAULT_TOAST_TIMEOUT_MS = 3000;
/** Long enough to be read and acted on; the automatic paths catch a missed one. */
const UPDATE_TOAST_MS = 15000;
/** A busy app should not hold the composer back forever. */
const COMPOSER_PREFETCH_TIMEOUT_MS = 3000;
/** What the browsers without requestIdleCallback wait instead. */
const PREFETCH_DELAY_MS = 1500;
/**
 * How long the page on screen stays while the next one's module loads. Long
 * enough for a module that is cached and only has to run; short enough that a
 * click on a slow network still answers, with the page drawn as it arrives.
 */
const PAGE_HOLD_MS = 300;
/**
 * How long a page that is still reading what it draws stays hidden behind the
 * page on screen (see `place`). Long enough for a DAV read to land; short
 * enough that a slow server still shows the page, with its own spinner. The
 * click has its answer at once either way: the header marks the new tab.
 */
const ARRIVAL_HOLD_MS = 1000;

/**
 * The route-table keys that are never the page beneath the Settings window:
 * the screens before a session, the pages opened in a tab of their own, and
 * Settings itself. A history entry naming one of them draws the mailbox.
 */
const NEVER_BENEATH = new Set(['/login', '/login/webauthn', '/login/totp', '/settings', '/settings/*', '/original', '/print']);

/** The route path of a hash: no `#`, no query, `/` for none. */
function routePath(hash: string): string {
  return (hash.replace(/^#/, '') || '/').split('?')[0];
}

interface ToastItem {
  id: number;
  message: string;
  /** 'error' for a toast that reports a failure; any other value, or none, is
   * information. */
  type?: string;
  actionLabel?: string;
  actionFn?: () => void;
  dismissFn?: () => void;
  timeout: number;
  /** When it goes, for a toast that goes by itself: the same deadline
   * wherever it is drawn (see `renderToasts`). */
  expiresAt?: number;
  show: boolean;
}

/** How long after a failed /session to ask again, the last one from then on. */
const SESSION_RETRY_DELAYS = [2000, 5000, 15000, 30000];

const DAV_PLUGINS = ['caldav', 'carddav'];
const rememberedDAVKey = (account: string) => `alps_dav_active:${account}`;

/** The DAV plugins /session last named as connected for account, or null. */
function rememberedDAVPlugins(account: string | null): string[] | null {
  if (!account) return null;
  try {
    const value = JSON.parse(localStorage.getItem(rememberedDAVKey(account)) ?? 'null');
    return Array.isArray(value) ? value.filter(name => DAV_PLUGINS.includes(name)) : null;
  } catch {
    return null;
  }
}

function rememberDAVPlugins(account: string | null, active: string[]) {
  if (!account) return;
  try {
    localStorage.setItem(rememberedDAVKey(account), JSON.stringify(active.filter(name => DAV_PLUGINS.includes(name))));
  } catch {
    // Without storage the tabs wait for /session, as they did.
  }
}

@customElement('app-root')
export class AppRoot extends LitElement {
  @provide({ context: composeContext })
  composeStore = new ComposeStore();

  @provide({ context: settingsContext })
  settingsStore = new SettingsStore();

  @provide({ context: i18nContext })
  i18nStore = new I18nStore();

  @provide({ context: linkedAccountsContext })
  linkedAccountsStore = linkedAccountsStore;

  @state() private activeComposers: ComposerInstance[] = [];
  @state() private composerReady = false;

  @state() private toasts: ToastItem[] = [];
  private toastCallbacks = new Map<number, () => void>();
  @state() private attachmentPreview: { attachments: any[]; mailbox: string; messageUid: string; index: number } | null = null;
  private toastIdCounter = 0;
  @state() private shortcutsOpen = false;

  @state() private isOffline: boolean = !navigator.onLine;
  @state() private offlineCountdown: number = 0;
  private offlineInterval: number | null = null;

  static styles = css`
    /* The offline modal's glyph. It was a hand-written <use> pointing at the
       sprite with its OWN cache-busting query — ?v=7, where renderIcon uses
       ?v=11 — so the browser treated it as a second 64 KB resource that nothing
       else in the app ever requests. Which made the one icon shown BECAUSE the
       network is down the one icon guaranteed not to be in cache: a fresh
       fetch, while offline, that cannot succeed. */
    .offline {
      text-align: center;
      padding: 16px 0;
    }
    .offline-title {
      font-weight: 500;
      font-size: 16px;
      margin-bottom: 8px;
      color: var(--text-primary, #111827);
    }
    .offline-detail {
      color: var(--text-secondary, #4b5563);
      font-size: 14px;
    }
    .offline-icon {
      color: var(--text-muted, #9ca3af);
      margin-bottom: 16px;
    }
    .offline-icon .icon {
      width: 48px;
      height: 48px;
      fill: currentColor;
    }

    :host {
      display: block;
      height: 100vh;
      height: 100dvh;
      width: 100vw;
    }

    /* The routed page's wrapper: no box of its own, so every page lays out
       exactly as it did as the host's child. Beneath the Settings window it
       takes one, to be a stacking context at 0: everything the page stacks,
       its header at 20000 included, then sits under the window (900) and the
       composers above that. Only then, because outside Settings a docked
       composer must stay under the page's own header. */
    .route-view {
      display: contents;
    }
    .route-view.behind-window {
      display: block;
      position: relative;
      z-index: 0;
      height: 100%;
    }
    /* A page drawn while it reads what it shows, hidden behind the page on
       screen (see place(); the attribute is ARRIVING_ATTRIBUTE). It covers
       the window, as it will when shown, so what it measures as it draws
       holds then: the time grid scrolls to the current hour, which a page
       with no box could not. */
    .route-view > [data-arriving] {
      position: fixed;
      inset: 0;
      visibility: hidden;
    }


  `;

  constructor() {
    super();
    new ModalPortal(this, () => this.renderToasts());
    // The router hears `hashchange` only while this shell is in the document:
    // Lit connects and disconnects it with the shell. The field initializers
    // have run by now, so the router exists.
    this.addController(this.router);
  }

  connectedCallback() {
    super.connectedCallback();
    if (this.toasts.some(toast => !toast.show)) {
      this.toasts = this.toasts.filter(toast => toast.show);
    }
    
    // Initial auth check to prevent loading mailbox components if we are clearly not logged in
    const isLoggedIn = document.cookie.split(';').some(c => c.trim().startsWith('alps_logged_in=1')) ||
                       document.cookie.split(';').some(c => c.trim().startsWith('alps_has_login_token=1'));

    if (!isLoggedIn && !window.location.hash.startsWith('#/login')) {
      window.location.hash = '#/login';
    }

    // The settings store reports a failed save as a toast and needs the active
    // dictionary to do it. It is not a component, so it cannot consume the Lit
    // context the rest of the app reads i18n through.
    this.settingsStore.setI18n(this.i18nStore);

    this.composeStore.addEventListener('change', this._handleComposeChange);
    this.composeStore.addEventListener('composer-limit', this._handleComposerLimit);
    this.settingsStore.addEventListener('change', this._handleSettingsChange);
    // Through the handler, not a bare read: a composer restored before this
    // point still needs its module fetched, and only the handler asks for it.
    this._handleComposeChange();
    
    // Initialize auto-logout
    const autoLogoutTime = this.settingsStore.getState().autoLogout ?? 0;
    autoLogoutService.setLogoutTime(autoLogoutTime);
    // Throws for drafts it could not store, so auto-logout can keep them on
    // this device and say so, as the Sign Out button does.
    autoLogoutService.onBeforeLogout = () => this.composeStore.saveAllDirtyDrafts();

    // Initialize language
    this.i18nStore.setLanguage(this.settingsStore.getState().language ?? 'auto');

    document.addEventListener('keydown', this.handleShortcutHelp);
    this.addEventListener('open-shortcuts', this.openShortcuts);
    window.addEventListener('auth-error', this._handleAuthError);
    window.addEventListener('session-cleared', this._handleSessionCleared);
    window.addEventListener('user-logged-in', this._handleUserLoggedIn);
    window.addEventListener(BACKGROUND_CHANGED_EVENT, this._handleBackgroundChanged);
    window.addEventListener('show-toast', this._handleShowToast as EventListener);
    window.addEventListener('beforeunload', this._handleBeforeUnload);
    window.addEventListener('online', this._handleOnlineEvent);
    window.addEventListener('offline', this._handleOfflineEvent);
    window.addEventListener('network-error', this._handleNetworkError);
    window.addEventListener('dragover', this._handleGlobalDragOver);
    window.addEventListener('drop', this._handleGlobalDrop);
    window.addEventListener('plugins-updated', this._handlePluginsUpdated as EventListener);
    window.addEventListener('dav-connections-updated', this._handleDAVConnectionsUpdated);
    // Reconnection may have missed a registry update while the shell's
    // listeners were detached. Apply the current list before showing pages.
    this._handlePluginsUpdated();
    window.addEventListener(PLUGIN_LOAD_FAILED_EVENT, this._handlePluginLoadFailed);
    window.addEventListener('open-attachment-preview', this._handleOpenAttachmentPreview as EventListener);
    window.addEventListener(UPDATE_AVAILABLE_EVENT, this._handleUpdateAvailable);
    // A reload waits while a composer is open, and while a Settings form
    // holds an edit its Save has not stored: in the open window, or kept for
    // the form's next visit after the window went. A task or a contact edited
    // in its panel and not saved counts as a kept edit. Asked of this element
    // because the composers and the window render inside its shadow root,
    // out of a document query's reach.
    registerBusyProbe(() => this.composeStore.getState().activeComposers.length > 0
      || this.settingsUnsaved()
      || anyEditKept());

    if (this.isOffline || !navigator.onLine) {
      this._handleOfflineEvent();
    }

    // Fetch enabled plugins
    if (isLoggedIn) {
      this.waitForDomain();
      this._fetchSessionData();
    }
  }

  /** Whether the open Settings window has a section with unsaved changes. */
  private settingsUnsaved(): boolean {
    const settings = this.shadowRoot?.querySelector('settings-window') as { hasUnsavedChanges?: boolean } | null;
    return settings?.hasUnsavedChanges === true;
  }

  private _handleOpenAttachmentPreview = (e: CustomEvent) => {
    const { attachments, mailbox, messageUid, index } = e.detail ?? {};
    if (!Array.isArray(attachments) || attachments.length === 0) return;
    this.attachmentPreview = { attachments, mailbox, messageUid, index: index ?? 0 };
  };

  private _handlePluginsUpdated = () => {
    const routes = this.getRoutes();
    for (const path of [...this.pluginPages.keys()]) {
      if (!(path in routes)) this.pluginPages.delete(path);
    }
    this.router.setRoutes(routes);
    this.requestUpdate();
    this.schedulePluginPagePrefetch();
  };

  @state() private pendingDomain?: Promise<void>;

  private waitForDomain() {
    if (!domainConfigured()) return;
    const pending = this.settingsStore.ready;
    this.pendingDomain = pending;
    const finish = () => {
      if (this.pendingDomain === pending) this.pendingDomain = undefined;
    };
    pending.then(finish, finish);
  }

  private _handleUserLoggedIn = () => {
    this.waitForDomain();
    this._fetchSessionData();
  };

  private _handleDAVConnectionsUpdated = (event: Event) => {
    const { service, configured } = (event as CustomEvent).detail ?? {};
    if (service !== 'caldav' && service !== 'carddav') return;
    // Kept pages can hold the previous server's objects and editors. A new
    // connection starts with fresh pages, including the mail reader's calendar
    // invitation banner, rather than carrying those objects into another DAV
    // account at the same paths.
    if ((event as CustomEvent).detail?.unchanged !== true) {
      for (const route of registry.routes) {
        if (route.pluginId === service) this.pluginPages.delete(route.path);
      }
    }
    // Unless the save changed nothing: the open message and its place in
    // the list are then worth keeping.
    if (service === 'caldav' && (event as CustomEvent).detail?.unchanged !== true) this.mailboxPage = null;
    if (typeof configured === 'boolean') registry.setDAVConnectionConfigured(service, configured);
    this.requestUpdate();
    void this._fetchSessionData();
  };

  private sessionDataGeneration = 0;
  private sessionDataRetry: ReturnType<typeof setTimeout> | undefined;

  /**
   * /session says which plugins are on and which have a connection. Until it
   * answers, Calendar, Tasks and Contacts go by what it said for this account
   * the last time; a request that fails is tried again, so one bad moment at
   * start-up does not leave them off for the whole page load.
   */
  private async _fetchSessionData(attempt = 0) {
    const generation = ++this.sessionDataGeneration;
    clearTimeout(this.sessionDataRetry);
    const account = activeUsername();
    if (!registry.activeKnown) registry.setRememberedActive(rememberedDAVPlugins(account));
    let answered = false;
    try {
      const response = await fetch('/session');
      // A session that has ended is not asked again: the sign-in page is.
      answered = response.ok || response.status === 401;
      if (response.ok) {
        const data = await response.json();
        // A sign-out, a newer sign-in or a disconnected shell invalidates
        // this account's answer, even if its request finishes afterwards.
        if (!this.isConnected || generation !== this.sessionDataGeneration) return;
        if (data.EnabledPlugins) {
          const active: string[] = data.ActivePlugins ?? data.EnabledPlugins;
          registry.setEnabledPlugins(data.EnabledPlugins, active);
          rememberDAVPlugins(account, active);
        }
      }
    } catch (e) {
      if (this.isConnected && generation === this.sessionDataGeneration) {
        console.error('Failed to fetch session data', e);
      }
    }
    if (answered || !this.isConnected || generation !== this.sessionDataGeneration) return;
    const delay = SESSION_RETRY_DELAYS[Math.min(attempt, SESSION_RETRY_DELAYS.length - 1)];
    this.sessionDataRetry = setTimeout(() => {
      if (this.isConnected && generation === this.sessionDataGeneration) void this._fetchSessionData(attempt + 1);
    }, delay);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.endPageHold();
    this.endArrival(false);
    for (const cancel of this.toastCallbacks.values()) cancel();
    this.toastCallbacks.clear();
    this.sessionDataGeneration++;
    clearTimeout(this.sessionDataRetry);
    this.clearPluginPagePrefetch();
    this.composeStore.removeEventListener('change', this._handleComposeChange);
    this.composeStore.removeEventListener('composer-limit', this._handleComposerLimit);
    this.settingsStore.removeEventListener('change', this._handleSettingsChange);
    document.removeEventListener('keydown', this.handleShortcutHelp);
    this.removeEventListener('open-shortcuts', this.openShortcuts);
    window.removeEventListener('auth-error', this._handleAuthError);
    window.removeEventListener('session-cleared', this._handleSessionCleared);
    window.removeEventListener('user-logged-in', this._handleUserLoggedIn);
    window.removeEventListener(BACKGROUND_CHANGED_EVENT, this._handleBackgroundChanged);
    window.removeEventListener('show-toast', this._handleShowToast as EventListener);
    window.removeEventListener('open-attachment-preview', this._handleOpenAttachmentPreview as EventListener);
    window.removeEventListener('beforeunload', this._handleBeforeUnload);
    window.removeEventListener('online', this._handleOnlineEvent);
    window.removeEventListener('offline', this._handleOfflineEvent);
    window.removeEventListener('network-error', this._handleNetworkError);
    window.removeEventListener('dragover', this._handleGlobalDragOver);
    window.removeEventListener('drop', this._handleGlobalDrop);
    window.removeEventListener('plugins-updated', this._handlePluginsUpdated as EventListener);
    window.removeEventListener('dav-connections-updated', this._handleDAVConnectionsUpdated);
    window.removeEventListener(PLUGIN_LOAD_FAILED_EVENT, this._handlePluginLoadFailed);
    window.removeEventListener(UPDATE_AVAILABLE_EVENT, this._handleUpdateAvailable);
    registerBusyProbe(null);
    this._stopOfflineCountdown();
  }

  private _handleGlobalDragOver = (e: DragEvent) => {
    e.preventDefault();
  };

  private _handleGlobalDrop = (e: DragEvent) => {
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('alps-composer-drop'));
  };

  private _handleAuthError = () => {
    // The echo of a sign-out, not an expiry: the reads still in flight when the
    // session ends are refused after the sign-out has set its own notice, and
    // the login page may already have read it (see signed-out.ts).
    if (signedOutOnPurpose()) return;
    sessionStorage.clear();
    clearSessionSettings();
    // An EXPIRY, not a sign-out, and the two must not be the same event. This
    // dispatched the bare sign-out signal, so compose-store deleted every unsent
    // draft from storage the moment any request came back 401 — including the
    // send the user had just pressed, whose message was destroyed before
    // sendDraft returned. 7487097 closed that loss on the boot redirect; this was
    // the same loss through the door left open. Sign-out and idle auto-logout
    // still dispatch it bare, and still clear.
    window.dispatchEvent(new CustomEvent('session-cleared', { detail: { reason: 'expired' } }));
    setLoginNotice('sessionExpired');
    window.location.hash = '#/login';
  };

  private _verifyConnectivity = async (): Promise<boolean> => {
    if (!navigator.onLine) return false;
    try {
      const res = await fetch('/site.webmanifest', { method: 'HEAD', cache: 'no-store' });
      if (res.status === 502 || res.status === 503 || res.status === 504) return false;
      return true;
    } catch (e) {
      return false;
    }
  };

  private _handleOnlineEvent = async () => {
    if (await this._verifyConnectivity()) {
      this._handleConnectivityRestored();
    } else {
      this._handleOfflineEvent();
    }
  };

  private _handleConnectivityRestored() {
    if (!this.isConnected || !navigator.onLine) return;
    this.isOffline = false;
    this._stopOfflineCountdown();
    this.schedulePluginPagePrefetch();
  }

  private _verifyingNetworkError = false;

  // The synthetic 'network-error' event fires whenever a single request fails
  // (502/503/504, timeout, or interrupted fetch). That is not proof the browser
  // is offline: a submission such as sign-in or saving a Sieve script can briefly
  // busy the upstream IMAP/ManageSieve session and make a concurrent request fail
  // transiently. Confirm with a lightweight probe before showing the modal so we
  // don't flash "disconnected" on these false positives. The browser's native
  // 'offline' event is authoritative and still bypasses this check.
  private _handleNetworkError = async () => {
    if (this.isOffline || this._verifyingNetworkError) return;
    this._verifyingNetworkError = true;
    try {
      if (!(await this._verifyConnectivity())) {
        this._handleOfflineEvent();
      }
    } finally {
      this._verifyingNetworkError = false;
    }
  };

  private _handleOfflineEvent = () => {
    this.clearPluginPagePrefetch();
    if (this.isConnected && this.offlineInterval === null) {
      this.isOffline = true;
      this.offlineCountdown = 10;
      this._startOfflineCountdown();
    }
  };

  private _isPinging = false;

  private _startOfflineCountdown() {
    this._stopOfflineCountdown();
    this.offlineInterval = window.setInterval(async () => {
      if (this.offlineCountdown > 1) {
        this.offlineCountdown--;
      } else {
        this.offlineCountdown = 10;
        if (this._isPinging) return;
        
        this._isPinging = true;
        try {
          if (await this._verifyConnectivity()) {
            this._handleConnectivityRestored();
          }
        } finally {
          this._isPinging = false;
        }
      }
    }, 1000);
  }

  private _stopOfflineCountdown() {
    if (this.offlineInterval !== null) {
      clearInterval(this.offlineInterval);
      this.offlineInterval = null;
    }
  }

  private _handleShowToast = (e: CustomEvent) => {
    const id = ++this.toastIdCounter;
    const newToast: ToastItem = {
      id,
      // `i18nKey` lets a caller that has no i18n context of its own — a store,
      // a plain module — name the string instead of resolving it. Resolved
      // here, where the dictionary is.
      message: e.detail.message
        ?? (e.detail.i18nKey ? this.i18nStore?.t(e.detail.i18nKey) : undefined)
        ?? '',
      type: e.detail.type,
      actionLabel: e.detail.actionLabel || '',
      actionFn: e.detail.actionFn,
      dismissFn: e.detail.dismissFn,
      timeout: e.detail.duration ?? DEFAULT_TOAST_TIMEOUT_MS,
      show: false,
    };
    if (newToast.timeout > 0) newToast.expiresAt = Date.now() + newToast.timeout;
    
    this.toasts = [...this.toasts, newToast];

    // Trigger animation after render
    const frame = requestAnimationFrame(() => {
      this.toastCallbacks.delete(id);
      this.toasts = this.toasts.map(t => t.id === id ? { ...t, show: true } : t);
    });
    this.toastCallbacks.set(id, () => cancelAnimationFrame(frame));
  };

  /**
   * The newest toast on screen of each kind, as the live regions read it out.
   * Derived on render, so the regions cannot drift from the stack. A toast
   * that is leaving (`show` false) is not read again.
   */
  private get politeAnnouncement() {
    return this.announcement(this.newestToast((type) => type !== 'error'));
  }

  private get assertiveAnnouncement() {
    return this.announcement(this.newestToast((type) => type === 'error'));
  }

  private newestToast(matches: (type: string | undefined) => boolean): ToastItem | null {
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const toast = this.toasts[i];
      if (toast.show && matches(toast.type)) return toast;
    }
    return null;
  }

  /** A toast's text, drawn anew for each toast: a second toast that says
   * what the first said replaces the text rather than leaving it as it was,
   * and so is read out again. */
  private announcement(toast: ToastItem | null) {
    return toast ? keyed(toast.id, html`${toast.message}`) : '';
  }

  private _handleDismissToast(id: number) {
    this.toastCallbacks.get(id)?.();
    this.toasts = this.toasts.map(t => t.id === id ? { ...t, show: false } : t);
    
    // Wait for the CSS transition (0.3s) before completely removing from DOM
    const timer = setTimeout(() => {
      this.toastCallbacks.delete(id);
      this.toasts = this.toasts.filter(t => t.id !== id);
    }, 300);
    this.toastCallbacks.set(id, () => clearTimeout(timer));
  };

  private _handleBeforeUnload = (e: BeforeUnloadEvent) => {
    const isSending = this.activeComposers.some(c => c.isSending);
    if (isSending) {
      e.preventDefault();
      return 'You have a message currently sending. Are you sure you want to leave?';
    }
  };

  /**
   * A newer build is served: offered through the same toast as everything
   * else. Its Reload writes the composers to disk first, so that what was
   * typed in the half second before it opens again with them; when they
   * cannot be written, the page stays, and says so, as the missing-page
   * notice does.
   */
  private _handleUpdateAvailable = () => {
    this._handleShowToast(new CustomEvent('show-toast', {
      detail: {
        i18nKey: 'update.available',
        actionLabel: this.i18nStore?.t('update.reload'),
        actionFn: () => {
          if (!this.composeStore.persistNow()) {
            this._handleShowToast(new CustomEvent('show-toast', {
              detail: { i18nKey: 'composer.draftSaveFailedKeepOpen', type: 'error', duration: 6000 },
            }));
            return false;
          }
          applyUpdate();
        },
        duration: UPDATE_TOAST_MS,
      },
    }));
  };

  private cancelPluginPagePrefetch?: () => void;

  private canPrefetchPluginPages(): boolean {
    return this.isConnected && !this.isOffline && navigator.onLine && registry.activeKnown && !updatePending();
  }

  /** Wait for an idle slot after session data or connectivity arrives. */
  private schedulePluginPagePrefetch() {
    if (this.cancelPluginPagePrefetch || !this.canPrefetchPluginPages()) return;
    const prefetch = () => {
      this.cancelPluginPagePrefetch = undefined;
      if (this.canPrefetchPluginPages()) prefetchPages(registry.getRoutes());
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(prefetch);
      this.cancelPluginPagePrefetch = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(prefetch, PREFETCH_DELAY_MS);
      this.cancelPluginPagePrefetch = () => window.clearTimeout(id);
    }
  }

  private clearPluginPagePrefetch() {
    this.cancelPluginPagePrefetch?.();
    this.cancelPluginPagePrefetch = undefined;
  }

  firstUpdated() {
    // Warm the composer once the app has settled, so the button that opens it
    // answers instantly while the first paint never waited on it. Idle time
    // only — a prefetch that competes with the message list has moved the cost
    // rather than removed it.
    const prefetch = () => {
      // The idle callback can outlive this shell, a test's included, and a
      // shell no longer in the document has no composer to warm.
      if (!this.isConnected) return;
      void this.ensureComposerLoaded().catch(() => {});
    };
    const idle = (window as any).requestIdleCallback;
    if (typeof idle === 'function') {
      idle(prefetch, { timeout: COMPOSER_PREFETCH_TIMEOUT_MS });
    } else {
      window.setTimeout(prefetch, PREFETCH_DELAY_MS);
    }
  }

  private _handlePluginLoadFailed = () => {
    this._handleShowToast(new CustomEvent('show-toast', {
      detail: {
        i18nKey: 'general.pageLoadFailed',
        type: 'error',
        actionLabel: this.i18nStore.t('general.backToMail'),
        actionFn: () => { window.location.hash = '#/mailbox/INBOX'; },
        // Stay until dismissed: the failed page contains no navigation of its own.
        duration: 0,
      },
    }));
  };

  /**
   * The composer window's module, fetched at most once.
   *
   * Held as the PROMISE rather than a boolean, so that composers opened while
   * the fetch is still in flight — a restored draft and a click, say — all wait
   * on the one request instead of racing to start their own.
   */
  private composerModule: Promise<unknown> | null = null;

  /** The composer window's module failed to load in this document. */
  private composerFailed = false;

  /** The notice that the window could not be loaded, while it is up. */
  private composerFailureToast: number | null = null;

  /**
   * Loads the composer window's module, and rejects when it cannot be had.
   *
   * It cannot when the import rejects, and when it settles without defining
   * the window: in a build, Vite's preload helper answers a failed import with
   * nothing once app-update has handled its error event. That answer was taken
   * for the module, and kept, so the window was never drawn and nothing said
   * so. A module that failed is not imported again: the browser keeps a failed
   * import in the document's module map, and only a reload fetches it anew
   * (see _composerUnavailable).
   */
  private ensureComposerLoaded(): Promise<unknown> {
    if (this.composerFailed) return Promise.reject(new Error('The composer could not be loaded'));
    if (!this.composerModule) {
      this.composerModule = (async () => {
        await import('./alps-floating-composer');
        if (!customElements.get('alps-floating-composer')) {
          throw new Error('The composer module did not define its window');
        }
      })().catch((err) => {
        this.composerModule = null;
        this.composerFailed = true;
        Logger.error('Failed to load the composer', err);
        throw err;
      });
    }
    return this.composerModule.then(() => {
      if (this.isConnected) this.composerReady = true;
    });
  }

  /**
   * Composers are waiting for a window that cannot be loaded.
   *
   * One opened with nothing in it yet, never edited and never stored, is
   * closed: drawn nowhere, it was kept all the same, a new one for each press
   * of Compose, and as open composers they held app-update's own reload back.
   * One that holds the user's writing, a draft restored as the app started,
   * stays, on screen nowhere but on disk, and opens again after a reload. The
   * notice says what happened, once while it is up, and its Reload writes the
   * composers to disk first. With none left, app-update's own reload for the
   * missing chunk goes ahead, as it does when the last composer closes.
   */
  private _composerUnavailable() {
    for (const composer of this.composeStore.getState().activeComposers) {
      if (!composer.dirty && !composer.draftUid) this.composeStore.closeComposer(composer.id);
    }
    if (this.toasts.some(t => t.id === this.composerFailureToast)) return;
    this._handleShowToast(new CustomEvent('show-toast', {
      detail: {
        message: `${this.i18nStore.t('composer.windowLoadFailed')} ${this.i18nStore.t('general.pageLoadFailedHint')}`,
        type: 'error',
        actionLabel: this.i18nStore.t('update.reload'),
        actionFn: () => {
          // Kept open rather than reloaded over composers it could not write.
          if (!this.composeStore.persistNow()) {
            this._handleShowToast(new CustomEvent('show-toast', {
              detail: { i18nKey: 'composer.draftSaveFailedKeepOpen', type: 'error', duration: 6000 },
            }));
            return false;
          }
          reloadForMissingPage();
        },
        // Until dismissed: without the window there is nothing else to say so.
        duration: 0,
      },
    }));
    this.composerFailureToast = this.toastIdCounter;
  }

  /**
   * Whether the windows this shell draws, or where it puts them, changed.
   *
   * Every keystroke in a composer is a store change, and reassigning the list
   * for each one re-rendered the whole shell while the user typed. A window
   * follows its own composer through the store (see the floating composer's
   * `_handleStoreChange`), so the shell needs only what decides the windows:
   * which there are, which are minimized, sending and closing, and what is
   * unsaved.
   */
  private _hasStructuralComposeChange(prev: ComposerInstance[], next: ComposerInstance[]): boolean {
    if (prev.length !== next.length) return true;
    return next.some((b, i) => {
      const a = prev[i];
      return a.id !== b.id ||
        !!a.minimized !== !!b.minimized ||
        !!a.isSending !== !!b.isSending ||
        !!a.closing !== !!b.closing ||
        !!a.dirty !== !!b.dirty ||
        (!!b.minimized && (a.subject ?? '') !== (b.subject ?? ''));
    });
  }

  private _handleComposeChange = () => {
    const composers = this.composeStore.getState().activeComposers;
    if (composers.length > 0) {
      this.ensureComposerLoaded().catch(() => {
        if (this.isConnected) this._composerUnavailable();
      });
    } else {
      reloadMissingPageWhenIdle();
    }
    if (this._hasStructuralComposeChange(this.activeComposers, composers)) {
      this.activeComposers = composers;
    }
  };

  /** The toast on screen that says no further window opens, if any. */
  private composerLimitToast: number | null = null;

  /** Says why the window asked for did not open. Once while it is on screen:
   * Compose stays enabled, and each press would stack the same words. */
  private _handleComposerLimit = () => {
    if (this.toasts.some(t => t.id === this.composerLimitToast)) return;
    this._handleShowToast(new CustomEvent('show-toast', {
      detail: { i18nKey: 'composer.windowLimit', type: 'warning', duration: 4000 },
    }));
    this.composerLimitToast = this.toastIdCounter;
  };

  private _handleSettingsChange = () => {
    const settings = this.settingsStore.getState();
    autoLogoutService.setLogoutTime(settings.autoLogout ?? 0);
    this.i18nStore.setLanguage(settings.language ?? 'auto');
  };

  /**
   * The mailbox page, kept for the session as the plugin pages are.
   *
   * It was a template, and a template swapped out for Calendar is torn down:
   * coming back built a new page that started from nothing — no folders, no
   * rows, a spinner over a full listing of the folder the user had just left.
   * The kept element comes back with all of that on screen and refreshes it
   * quietly (see mailbox-page's connectedCallback).
   *
   * Dropped when the session ends, so the next sign-in, which may be someone
   * else's, starts from a fresh page rather than the last user's mail.
   */
  private mailboxPage: HTMLElement | null = null;
  private pluginPages = new Map<string, HTMLElement>();

  private getMailboxPage(): HTMLElement {
    return (this.mailboxPage ??= document.createElement('mailbox-page'));
  }

  private _handleSessionCleared = () => {
    this.pendingDomain = undefined;
    this.shortcutsOpen = false;
    this.sessionDataGeneration++;
    clearTimeout(this.sessionDataRetry);
    this.clearPluginPagePrefetch();
    this.mailboxPage = null;
    this.pluginPages.clear();
    registry.setRememberedActive(null);
    registry.setEnabledPlugins(null);
  };

  private getRoutes() {
    const baseRoutes: Record<string, () => any> = {
      '/': () => this.getMailboxPage(),
      '/login': () => html`<login-page></login-page>`,
      '/mailbox/*': () => this.getMailboxPage(),
      // Settings is a window over the page it was opened from (see
      // `settingsWindow`), so its routes render THAT page.
      '/settings': () => this.backgroundView(),
      '/settings/*': () => this.backgroundView(),
      '/original': () => html`<original-message-page></original-message-page>`,
      '/print': () => html`<print-page></print-page>`,
      '/login/webauthn': () => html`<login-webauthn-page></login-webauthn-page>`,
      '/login/totp': () => html`<login-totp-page></login-totp-page>`,
    };

    registry.getRoutes().forEach(route => {
      baseRoutes[route.path] = () => {
        // A page whose module could not be fetched says so, rather than
        // leaving its undefined element on screen, blank.
        if (!loadComponent(route, () => this.requestUpdate())) {
          this.endPageHold();
          return html`<alps-page-load-error></alps-page-load-error>`;
        }
        if (route.load && this.holdsPageFor(route.component)) return this.shownView;
        let cachedEl = this.pluginPages.get(route.path);
        if (!cachedEl) {
          cachedEl = document.createElement(route.component);
          this.pluginPages.set(route.path, cachedEl);
        }
        return cachedEl;
      };
    });

    return baseRoutes;
  }

  /**
   * The route view's two places: one holds the page on screen, the other
   * nothing, or a page arriving (see `place`). A page stays in the place it was
   * drawn in. Moving an element out of the document and back runs its
   * disconnectedCallback, which ends the page's reads, and then its
   * connectedCallback, which starts them again.
   */
  private routeSlots: [unknown, unknown] = [nothing, nothing];
  private shownSlot: 0 | 1 = 0;

  /** The page on screen: the one a hold keeps there. */
  private get shownView(): unknown {
    return this.routeSlots[this.shownSlot];
  }

  /** The page drawn hidden while it reads what it shows; see `place`. */
  private arrival: { page: ReadyingPage; timer: number; landed: boolean; done: () => void } | null = null;

  /** The page being waited for while the one before it stays on screen. */
  private pageHold: { component: string; expired: boolean; timer: number } | null = null;

  /**
   * Whether to keep the page on screen while `component`'s module loads, for
   * a route that has one to load.
   *
   * Each page draws its own header, so a page drawn before its module has run
   * is an empty element, and the whole window went white between the page
   * that left and the one arriving. The page that is leaving stays instead,
   * until the new one is defined or PAGE_HOLD_MS has passed, whichever is
   * first; then the new page is drawn, as it arrives. Not on the first page
   * the app draws, which has nothing before it, and not over an empty view.
   *
   * The page held keeps the address of the one arriving: the mailbox and the
   * plugin pages ignore an address that is not theirs.
   */
  private holdsPageFor(component: string): boolean {
    if (customElements.get(component) || this.shownView === undefined || this.shownView === nothing) return false;
    if (this.pageHold?.component !== component) {
      this.endPageHold();
      const hold = { component, expired: false, timer: 0 };
      hold.timer = window.setTimeout(() => {
        hold.expired = true;
        if (this.pageHold === hold) this.requestUpdate();
      }, PAGE_HOLD_MS);
      void customElements.whenDefined(component).then(() => {
        if (this.pageHold !== hold) return;
        this.endPageHold();
        this.requestUpdate();
      });
      this.pageHold = hold;
    }
    return !this.pageHold.expired;
  }

  private endPageHold() {
    if (this.pageHold) clearTimeout(this.pageHold.timer);
    this.pageHold = null;
  }

  /**
   * Puts the routed view on screen. A page that has nothing to draw yet
   * (`utils/page-ready`) is drawn hidden in the other place instead, where it
   * starts its reads, while the page before it stays on screen. It takes over
   * when it has drawn its data, or when ARRIVAL_HOLD_MS has passed, whichever
   * is first, so the page and its data appear together: Calendar, Tasks and
   * Contacts were drawn empty and filled a round trip later.
   *
   * Only on the way from one page to another: not on the first page the app
   * draws, not over the sign-in screens, and not for a fresh element of the
   * page on screen, which a new DAV connection makes to drop the old one's
   * data. A page that has drawn its data before is shown at once, with that
   * data, while it reads again.
   */
  private place(view: unknown) {
    if (view === this.shownView) {
      // Back to the page on screen, which leaves any page arriving.
      this.endArrival(false);
      return;
    }
    if (this.arrival && view === this.arrival.page) {
      // Shown in the render that takes the page before it away.
      if (this.arrival.landed) this.endArrival(true);
      return;
    }
    this.endArrival(false);
    const shown = this.shownView;
    if (shown instanceof HTMLElement && isReadyingPage(view) && !view.pageReady && view.localName !== shown.localName) {
      const arrival = {
        page: view,
        timer: 0,
        landed: false,
        done: () => {
          if (this.arrival !== arrival) return;
          arrival.landed = true;
          this.requestUpdate();
        },
      };
      arrival.timer = window.setTimeout(arrival.done, ARRIVAL_HOLD_MS);
      view.addEventListener(PAGE_READY_EVENT, arrival.done);
      view.setAttribute(ARRIVING_ATTRIBUTE, '');
      view.inert = true;
      this.arrival = arrival;
      this.routeSlots[1 - this.shownSlot] = view;
      return;
    }
    this.routeSlots[this.shownSlot] = view;
  }

  /** Shows the page arriving in place of the one on screen, or drops it. */
  private endArrival(show: boolean) {
    const arrival = this.arrival;
    if (!arrival) return;
    this.arrival = null;
    clearTimeout(arrival.timer);
    arrival.page.removeEventListener(PAGE_READY_EVENT, arrival.done);
    arrival.page.removeAttribute(ARRIVING_ATTRIBUTE);
    arrival.page.inert = false;
    const other = (1 - this.shownSlot) as 0 | 1;
    if (show) {
      this.routeSlots[this.shownSlot] = nothing;
      this.shownSlot = other;
      // What the page waits to focus (`pageShown`) runs after this render.
      arrival.page.dispatchEvent(new Event(PAGE_SHOWN_EVENT));
    } else {
      this.routeSlots[other] = nothing;
    }
  }

  private changeTab(event: CustomEvent<{ target: string }>) {
    if (this.waitForNewItem(window.location.hash, left => {
      if (left) window.location.hash = event.detail.target;
    })) event.preventDefault();
  }

  /** A link or Back/Forward can leave the page without using either tab
   * menu. Keep the editor mounted and the address on its page until it has
   * answered. Settings is an overlay and leaves the same page beneath it. */
  private holdPageChange(event: HashChangeEvent): boolean {
    if (!event.oldURL || event.newURL !== window.location.href) return false;
    const from = new URL(event.oldURL).hash;
    const target = window.location.hash;
    const key = this.router.matchKey(routePath(from));
    if (!key || this.pluginPages.get(key) !== this.shownView || isSettingsHash(target)
        || routePath(target).startsWith('/login') || this.router.matchKey(routePath(target)) === key) return false;
    const index = window.navigation?.currentEntry?.index;
    const returnBy = index === undefined || this.lastPageIndex === undefined ? 0 : this.lastPageIndex - index;
    if (!this.waitForNewItem(from, left => {
      if (left) {
        window.location.replace(target || '#/');
      } else if (returnBy) {
        // Restore the entry we borrowed while asking, so another Back or
        // Forward still visits the original destination.
        history.replaceState(history.state, '', event.newURL);
        history.go(returnBy);
      }
    })) return false;
    // The header and the page listen too. Only the accepted navigation
    // should reach them (in particular a contact may have its own prompt).
    event.stopImmediatePropagation();
    history.replaceState(history.state, '', from);
    return true;
  }

  private leaveAttempt = 0;

  private waitForNewItem(from: string, resume: (left: boolean) => void): boolean {
    const page = this.shownView;
    if (!isReadyingPage(page)) return false;
    const leaving = page.leaveNewItem?.();
    if (!leaving) return false;
    const attempt = ++this.leaveAttempt;
    void leaving.then(left => {
      if (this.leaveAttempt === attempt && page.isConnected && this.shownView === page && window.location.hash === from) resume(left);
    });
    return true;
  }

  private loadFailurePath: string | null = null;
  private router = new Router(
    this.getRoutes(),
    // Not "not found" before /session has said which pages there are: the
    // address may be a calendar or contacts page it is about to add.
    () => registry.activeKnown ? html`<div>404 — ${this.i18nStore.t('general.notFound')}</div>` : nothing,
    (event) => {
      if (event && this.holdPageChange(event)) return;
      this.leaveAttempt++;
      const path = this.router.currentPath;
      if (path !== this.loadFailurePath) {
        this.loadFailurePath = path;
        resetComponentLoadFailures();
      }
      // Each navigation waits for its own page, or none.
      this.endPageHold();
      this.endBootOnNavigation(event);
      this.trackSettingsEntry(event);
      // A missing page's reload waits while something would be lost, and
      // the last composer closing is not the only end of that: an unsaved
      // Filters or Auto-reply edit is saved or let go in Settings, and the
      // user then moves on.
      if (event) reloadMissingPageWhenIdle();
      this.requestUpdate();
    }
  );

  /**
   * Ends the boot on a move from one page of the signed-in app to another, so
   * the page it lands on draws no splash (`utils/boot-splash`). Here rather
   * than in each page, because a page that never ended it was the defect: a
   * session loaded on the calendar booted until the first tab click, and that
   * click drew the mailbox's splash.
   *
   * Every `hashchange` counts, a folder or a message opened on the boot page
   * included: what is on screen keeps its own splash, and only pages drawn
   * from now on ask. Not the first route, which is the boot itself, and not a
   * move to or from the login screens: the page a sign-in lands on is the boot
   * of the signed-in app, and its splash is the one the sign-in waits behind.
   */
  private endBootOnNavigation(event?: HashChangeEvent) {
    if (!event?.oldURL) return;
    const signingIn = (hash: string) => routePath(hash).startsWith('/login');
    if (signingIn(new URL(event.oldURL).hash) || signingIn(window.location.hash)) return;
    endBoot();
  }

  /**
   * The page beneath the Settings window: the one its history entry says it
   * was opened from (`utils/settings-history`), through the same route table
   * and so the same element (the kept mailbox page, a plugin page's cached
   * element) the page already had, which is what keeps its state. The mailbox
   * when there is none to draw: a direct load, or a page that is never beneath.
   */
  private backgroundView() {
    const background = settingsEntry()?.background ?? null;
    if (background !== null) {
      const path = routePath(background);
      const key = this.router.matchKey(path);
      if (key !== null && !NEVER_BENEATH.has(key)) return this.router.render(path);
    }
    return this.getMailboxPage();
  }

  /** The hash the shell last routed, for `trackSettingsEntry`; null until the
   * first route. */
  private lastHash: string | null = null;
  private lastPageIndex?: number;
  private lastPageEntryId: string | null = null;
  /** The stamp of the Settings entry last routed, or null if it was a page. */
  private lastSettingsEntry: SettingsEntry | null = null;

  /**
   * The history bookkeeping a navigation INTO Settings needs, run on every
   * route: a freshly pushed Settings entry is stamped with the page it was
   * opened over and its depth (`nextSettingsEntry`). An entry reached by Back
   * or Forward already carries its own, which the browser restored with it.
   * Before the re-render, which draws the page from the stamp.
   *
   * The first route only notes where the shell starts: a Settings URL loaded
   * directly has no page behind it, and a reloaded entry keeps its stamp.
   */
  private trackSettingsEntry(event?: HashChangeEvent) {
    this.lastPageIndex = window.navigation?.currentEntry?.index;
    let hash = window.location.hash;
    // oldURL is the actual address left, including a silent autosave or page
    // normalization since the last hashchange. lastHash alone can be stale.
    const previous = event?.oldURL ? new URL(event.oldURL).hash : this.lastHash;
    const departing = this.lastSettingsEntry;
    if (!isSettingsHash(hash)) {
      // Only reconcile the actual underlying entry. A login, a link to a
      // different page, or even a new entry with the old URL is its own move.
      if (isSettingsHash(previous ?? '') && departing?.origin
          && pageEntryId() === departing.origin && departing.background
          && hash !== departing.background) {
        history.replaceState(history.state, '', departing.background);
        hash = window.location.hash;
      }
      this.lastHash = hash;
      this.lastSettingsEntry = null;
      this.lastPageEntryId = ensurePageEntry();
      return;
    }
    let entry = settingsEntry();
    if (!entry && previous !== null) {
      entry = nextSettingsEntry(previous, departing, this.lastPageEntryId);
      stampSettingsEntry(entry);
    } else if (entry?.origin && entry.origin === departing?.origin
        && isSettingsHash(previous ?? '') && entry.background !== departing.background) {
      // Back/Forward between URL-chosen sections keeps their own depth, but
      // not an obsolete background route from before a draft replacement.
      entry = { ...entry, background: departing.background };
      stampSettingsEntry(entry);
    } else if (entry?.origin && entry.origin === this.lastPageEntryId
        && previous !== null && !isSettingsHash(previous) && entry.background !== previous) {
      // Forward can first reach an older Settings section skipped by Close's
      // go(-depth). Its underlying entry now carries the canonical new URL.
      entry = { ...entry, background: previous };
      stampSettingsEntry(entry);
    }
    this.lastHash = hash;
    this.lastSettingsEntry = entry;
  }

  private _handleBackgroundChanged = () => {
    this.lastSettingsEntry = settingsEntry();
    this.requestUpdate();
  };

  /**
   * A section chosen in the Settings window: the entry is REPLACED, stamp and
   * all, so Back closes the window rather than walking back through every
   * section visited. `replaceState` fires no `hashchange`, so the re-render is
   * asked for here.
   */
  private _handleSettingsCategory = (e: CustomEvent<{ category: string }>) => {
    history.replaceState(history.state, '', settingsHash(e.detail.category));
    this.lastHash = window.location.hash;
    this.requestUpdate();
  };

  /**
   * Close, or Escape: back to the page beneath, the way Back would go. A
   * stamped entry walks back over its depth, and the page sees its own URL
   * again, unchanged. A direct load has no entry behind it, and is replaced
   * with the Inbox's, whose `hashchange` re-routes.
   */
  private _closeSettings = () => {
    const entry = settingsEntry();
    if (entry?.background && entry.depth > 0 && entry.origin !== null) {
      history.go(-entry.depth);
      return;
    }
    window.location.replace(entry?.background ?? '#/');
  };

  /** The Settings window, while the URL names it. */
  private settingsWindow() {
    if (!isSettingsHash(window.location.hash)) return nothing;
    return html`
      <settings-window
        .category=${settingsCategoryOf(window.location.hash)}
        @settings-category=${this._handleSettingsCategory}
        @settings-close=${this._closeSettings}
      ></settings-window>
    `;
  }

  /** One persistent notification tree follows the top modal without restarting deadlines. */
  private renderToasts() {
    // Persistent live regions accompany the actions inside the top modal's
    // live subtree. Their styles travel too, across shadow-root boundaries.
    return html`
      <style>    /* Read out, never seen. Not display: none or visibility: hidden, either of
       which takes the node out of the accessibility tree, where a live region
       has to stay. */
    .toast-announce {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

    .toast-stack {
      position: fixed;
      bottom: 24px;
      inset-inline-start: 24px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 8px;
      z-index: 50000;
      pointer-events: none;
    }
      </style>
      <div class="toast-announce" role="status" aria-live="polite" >${this.politeAnnouncement}</div>
      <div class="toast-announce" role="alert" aria-live="assertive" >${this.assertiveAnnouncement}</div>
      <div class="toast-stack" >
        ${repeat(this.toasts, toast => toast.id, toast => html`
          <alps-toast
            .i18nStore=${this.i18nStore}
            .show=${toast.show}
            .message=${toast.message}
            .actionLabel=${toast.actionLabel}
            .onAction=${toast.actionFn}
            .onDismiss=${toast.dismissFn}
            .timeout=${toast.timeout}
            .expiresAt=${toast.expiresAt}
            @dismiss=${() => this._handleDismissToast(toast.id)}
          ></alps-toast>
        `)}
      </div>
    `;
  }

  private openShortcuts = () => {
    this.shortcutsOpen = true;
  };

  private handleShortcutHelp = (e: KeyboardEvent) => {
    if (e.key !== '?' || this.shortcutsOpen || this.isOffline || this.attachmentPreview) return;
    if (this.settingsStore.getState().keyboardShortcuts === false || !characterShortcutAllowed(e)) return;
    if (routePath(window.location.hash).startsWith('/login') || isSettingsHash(window.location.hash)) return;
    e.preventDefault();
    this.openShortcuts();
  };

  render() {
    if (this.pendingDomain) {
      return html`<alps-loader full-height .text=${this.i18nStore.t('settings.loading')}></alps-loader>`;
    }
    // One closing behind an upload is hidden, and takes no room in the row.
    const shown = this.activeComposers.filter(c => !c.closing);
    const totalOpen = shown.filter(c => !c.minimized).length;
    const totalMinimized = shown.filter(c => c.minimized).length;
    let openIndex = 0;
    let minimizedIndex = 0;

    // Settings, over the page: the page stays the same element, dimmed (the
    // window's backdrop) and inert, in a stacking context of its own at 0, so
    // its header (20000 inside it) is under the window and the composers.
    this.place(this.router.render());
    const settings = this.settingsWindow();
    const behind = settings !== nothing;

    return html`
      <div @change-tab=${this.changeTab} class="route-view ${behind ? 'behind-window' : ''}" ?inert=${behind}>${this.routeSlots[0]}${this.routeSlots[1]}</div>
      ${settings}
      ${this.shortcutsOpen ? html`
        <keyboard-shortcuts-dialog
          .calendar=${matchesTabRoute(window.location.hash, 'calendar')}
          @cancel=${() => { this.shortcutsOpen = false; }}
        ></keyboard-shortcuts-dialog>
      ` : nothing}

      <!-- Keyed by composer: a window's element is that composer's for its
           whole life. By position, closing the first of three handed the
           second window's element to the third composer, and a send counting
           down in it went on to send the wrong message. -->
      ${!this.composerReady ? '' : repeat(this.activeComposers, (composer) => composer.id, (composer, index) => {
        const isMinimized = composer.minimized;
        const currentOpenIndex = isMinimized || composer.closing ? 0 : openIndex++;
        const currentMinimizedIndex = isMinimized && !composer.closing ? minimizedIndex++ : 0;

        return html`
          <alps-floating-composer
            .instance=${this.composeStore.getComposer(composer.id) ?? composer}
            .index=${index}
            .totalOpen=${totalOpen}
            .totalMinimized=${totalMinimized}
            .openIndex=${currentOpenIndex}
            .minimizedIndex=${currentMinimizedIndex}
          ></alps-floating-composer>
        `;
      })}
      

      ${this.attachmentPreview ? html`
        <alps-attachment-preview
          .attachments=${this.attachmentPreview.attachments}
          .mailbox=${this.attachmentPreview.mailbox}
          .messageUid=${this.attachmentPreview.messageUid}
          .activeIndex=${this.attachmentPreview.index}
          @close=${() => { this.attachmentPreview = null; }}
        ></alps-attachment-preview>
      ` : ''}

      ${this.isOffline ? html`
        <ui-modal heading=${this.i18nStore.t('offline.title')} .dismissible=${false} width="400px">
          <div class="offline">
            <div class="offline-icon">${renderIcon('wifiSlash')}</div>
            <div class="offline-title">
              ${this.i18nStore.t('offline.description')}
            </div>
            <div class="offline-detail">
              ${this.i18nStore.t('offline.tryingAgain', { count: this.offlineCountdown })}
            </div>
          </div>
        </ui-modal>
      ` : ''}
    `;
  }
}
