import { html, nothing, type ReactiveController, type ReactiveControllerHost } from 'lit';
import { fetchWithTimeout } from '../../../frontend/src/utils/fetch-utils';
import '../../../frontend/src/components/alps-icon-btn';
import { renderIcon } from '../../../frontend/src/utils/ui';

const pushNamespace = 'https://bitfire.at/webdav-push';
const retryDelay = 60_000;
const localOptIn = new Set<string>();

type Translate = (key: string) => string | undefined;
type PushCollection = { path: string; topic: string; vapidKey: string };
type Discovery = { scope: string; collections: PushCollection[] };
type Registration = { key: string; topics: Set<string>; expires: number };

function optedIn(scope: string): boolean {
    try {
        return localStorage.getItem(`alps.calendarPush.${scope}`) === 'enabled';
    } catch {
        return localOptIn.has(scope);
    }
}

function rememberOptIn(scope: string, enabled: boolean): void {
    if (enabled) localOptIn.add(scope);
    else localOptIn.delete(scope);
    try {
        if (enabled) localStorage.setItem(`alps.calendarPush.${scope}`, 'enabled');
        else localStorage.removeItem(`alps.calendarPush.${scope}`);
    } catch {
        // The choice still applies for this page if browser storage is refused.
    }
}

function accountScope(scope: string): string {
    return `/calendar-push/${scope}/`;
}

function waitForActivation(registration: ServiceWorkerRegistration): Promise<void> {
    if (registration.active?.state === 'activated') return Promise.resolve();
    const worker = registration.installing ?? registration.waiting ?? registration.active;
    return new Promise((resolve, reject) => {
        if (!worker) return reject(new Error('The calendar push worker did not install'));
        const timeout = setTimeout(() => finish(new Error('The calendar push worker did not activate')), 8_000);
        const finish = (error?: Error) => {
            clearTimeout(timeout);
            worker.removeEventListener('statechange', onState);
            if (error) reject(error);
            else resolve();
        };
        const onState = () => {
            if (worker.state === 'activated') finish();
            if (worker.state === 'redundant') finish(new Error('The calendar push worker failed to activate'));
        };
        worker.addEventListener('statechange', onState);
        onState();
    });
}

function contentTopic(payload: string): string | undefined {
    const root = new DOMParser().parseFromString(payload, 'application/xml').documentElement;
    if (root.localName !== 'push-message' || root.namespaceURI !== pushNamespace) return;
    const children = [...root.children].filter(child => child.namespaceURI === pushNamespace);
    if (!children.some(child => child.localName === 'content-update')) return;
    const topics = children.filter(child => child.localName === 'topic');
    if (topics.length === 1) return topics[0].textContent?.trim();
}

/** Live updates augment each view's normal polling. All routing stays in the
 * signed-in view, which accepts only topics registered for its account. */
export class CalendarPushController implements ReactiveController {
    private supported = false;
    private discovery?: Discovery;
    private pending?: Promise<void>;
    private generation = 0;
    private changing = false;
    private renewalTimer?: ReturnType<typeof setTimeout>;
    private refreshTimer?: ReturnType<typeof setTimeout>;
    private refreshPaths = new Set<string>();
    private registrations = new Map<string, Registration>();

    private host: ReactiveControllerHost;
    private refresh: (paths: ReadonlySet<string>) => void;
    private t: Translate;

    constructor(host: ReactiveControllerHost, refresh: (paths: ReadonlySet<string>) => void, translate: Translate) {
        this.host = host;
        this.refresh = refresh;
        this.t = translate;
        host.addController(this);
    }

    hostConnected(): void {
        this.supported = window.isSecureContext && 'Notification' in window && 'PushManager' in window &&
            'serviceWorker' in navigator && !!globalThis.crypto?.subtle;
        if (!this.supported) return;
        navigator.serviceWorker.addEventListener('message', this.onMessage);
        window.addEventListener('online', this.onOnline);
        window.addEventListener('storage', this.onStorage);
        document.addEventListener('visibilitychange', this.onVisibility);
        void this.sync();
    }

    hostDisconnected(): void {
        if (!this.supported) return;
        this.generation++;
        this.discovery = undefined;
        this.pending = undefined;
        this.changing = false;
        this.registrations.clear();
        clearTimeout(this.renewalTimer);
        this.clearRefresh();
        navigator.serviceWorker.removeEventListener('message', this.onMessage);
        window.removeEventListener('online', this.onOnline);
        window.removeEventListener('storage', this.onStorage);
        document.removeEventListener('visibilitychange', this.onVisibility);
    }

    /** The switch, a button in the Tasks toolbar. */
    render() {
        const enabled = this.enabled();
        if (enabled === undefined) return nothing;
        return html`<alps-icon-btn class="calendar-push" icon="arrowsLeftRight"
            title=${this.t(enabled ? 'calendar.push.disable' : 'calendar.push.enable') ?? ''}
            .active=${enabled} .disabled=${this.changing} @click=${this.toggle}></alps-icon-btn>`;
    }

    /**
     * The switch, an item of the Calendar toolbar's menu: Live updates, with
     * On or Off at its end, as Time zone names its zone. It takes effect at
     * once, and the menu stays open on it. Refused notifications take the item
     * away, and the focus goes to the menu's first item.
     */
    renderMenuItem() {
        const enabled = this.enabled();
        if (enabled === undefined) return nothing;
        return html`<button type="button" class="dropdown-item calendar-push" aria-pressed=${enabled}
            aria-disabled=${this.changing ? 'true' : nothing}
            @click=${async (click: Event) => {
                const menu = (click.currentTarget as HTMLElement).closest('alps-popup');
                await this.toggle();
                await this.host.updateComplete;
                if (menu && !menu.querySelector('.calendar-push')) menu.querySelector<HTMLElement>('.dropdown-item')?.focus();
            }}>${renderIcon('arrowsLeftRight')}<span class="item-text">${this.t('calendar.menuLiveUpdates')}</span><span
                class="item-end item-detail" aria-hidden="true">${this.t(enabled ? 'calendar.menuOn' : 'calendar.menuOff')}</span></button>`;
    }

    /** Whether this browser gets live updates, or nothing when it cannot. */
    private enabled(): boolean | undefined {
        const scope = this.discovery?.scope;
        if (!scope || !this.discovery?.collections.length || Notification.permission === 'denied') return undefined;
        return optedIn(scope) && Notification.permission === 'granted';
    }

    private onOnline = () => { void this.sync(); };
    private onVisibility = () => { if (document.visibilityState === 'visible') void this.sync(); };
    private onStorage = (event: StorageEvent) => {
        const scope = this.discovery?.scope;
        if (!scope || event.key !== `alps.calendarPush.${scope}`) return;
        if (!optedIn(scope)) {
            this.registrations.clear();
            this.clearRefresh();
        }
        this.host.requestUpdate();
        if (optedIn(scope)) void this.sync();
    };

    private onMessage = (event: MessageEvent) => {
        const data = event.data;
        const registration = this.registrations.get(data?.scope);
        if (!registration || !this.discovery || !optedIn(this.discovery.scope) || Notification.permission !== 'granted') return;
        if (data.type === 'alps-calendar-push-renew') {
            void this.sync();
            return;
        }
        if (data.type !== 'alps-calendar-push' || typeof data.payload !== 'string' || data.payload.length > 65536 ||
            Date.now() >= registration.expires) return;
        const topic = contentTopic(data.payload);
        if (!topic || !registration.topics.has(topic)) return;
        const collections = this.discovery.collections.filter(c => c.topic === topic && c.vapidKey === registration.key);
        if (!collections.length) return;
        for (const collection of collections) this.refreshPaths.add(collection.path);
        if (this.refreshTimer !== undefined) return;
        const scope = this.discovery.scope;
        this.refreshTimer = setTimeout(() => {
            const paths = this.refreshPaths;
            this.clearRefresh();
            if (this.discovery?.scope === scope && optedIn(scope)) this.refresh(paths);
        }, 100);
    };

    private clearRefresh(): void {
        clearTimeout(this.refreshTimer);
        this.refreshTimer = undefined;
        this.refreshPaths = new Set();
    }

    private toggle = async () => {
        const scope = this.discovery?.scope;
        if (!scope || this.changing) return;
        const generation = this.generation;
        this.changing = true;
        this.host.requestUpdate();
        try {
            if (optedIn(scope) && Notification.permission === 'granted') {
                rememberOptIn(scope, false);
                this.registrations.clear();
                clearTimeout(this.renewalTimer);
                this.clearRefresh();
                await this.pending;
                const prefix = new URL(accountScope(scope), location.origin).href;
                const registrations = await navigator.serviceWorker.getRegistrations();
                await Promise.all(registrations.filter(reg => reg.scope.startsWith(prefix)).map(async reg => {
                    try {
                        const subscription = await reg.pushManager.getSubscription();
                        await subscription?.unsubscribe();
                    } finally {
                        await reg.unregister();
                    }
                }));
            } else {
                const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
                if (!this.current(generation, scope) || permission !== 'granted') return;
                rememberOptIn(scope, true);
                await this.pending;
                await this.sync();
                if (this.current(generation, scope) && !this.registrations.size) this.showFailure();
            }
        } catch {
            if (generation === this.generation) this.showFailure();
        } finally {
            if (generation === this.generation) {
                this.changing = false;
                this.host.requestUpdate();
            }
        }
    };

    private showFailure(): void {
        window.dispatchEvent(new CustomEvent('show-toast', { detail: {
            i18nKey: 'calendar.push.failed', type: 'error', duration: 5000,
        } }));
    }

    private current(generation: number, scope: string): boolean {
        return generation === this.generation && scope === this.discovery?.scope;
    }

    private sync(): Promise<void> {
        if (this.pending) return this.pending;
        const generation = this.generation;
        const pending = this.discoverAndRenew(generation).catch(() => {
            if (generation === this.generation && this.discovery && optedIn(this.discovery.scope)) {
                this.schedule(retryDelay);
            }
        }).finally(() => {
            if (this.pending === pending) this.pending = undefined;
            if (generation === this.generation) this.host.requestUpdate();
        });
        this.pending = pending;
        return pending;
    }

    private async discoverAndRenew(generation: number): Promise<void> {
        const res = await fetchWithTimeout('/calendar/push', { cache: 'no-store' }, undefined, { background: true });
        if (!res.ok) throw new Error('Calendar push discovery failed');
        const discovery: Discovery = await res.json();
        if (generation !== this.generation || !/^[\w-]+$/.test(discovery.scope)) return;
        if (this.discovery?.scope !== discovery.scope) {
            this.registrations.clear();
            this.clearRefresh();
        }
        this.discovery = discovery;
        if (!discovery.collections.length || !optedIn(discovery.scope) || Notification.permission !== 'granted') return;
        const keys = new Set(discovery.collections.map(collection => collection.vapidKey));
        const refreshed = await Promise.allSettled([...keys].map(key => this.register(discovery, key, generation)));
        if (!this.current(generation, discovery.scope) || !optedIn(discovery.scope)) return;
        let delay = Infinity;
        for (const result of refreshed) {
            if (result.status === 'rejected') {
                delay = Math.min(delay, retryDelay);
            } else if (result.value) {
                const { scope, registration } = result.value;
                this.registrations.set(scope, registration);
                const ttl = registration.expires - Date.now();
                delay = Math.min(delay, Math.max(1_000, ttl - Math.min(60_000, ttl / 4)));
            }
        }
        if (Number.isFinite(delay)) this.schedule(delay);
    }

    private schedule(delay: number): void {
        clearTimeout(this.renewalTimer);
        this.renewalTimer = setTimeout(() => void this.sync(), delay);
    }

    private async register(discovery: Discovery, vapidKey: string, generation: number) {
        const scope = discovery.scope;
        const valid = () => this.current(generation, scope) && optedIn(scope);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(vapidKey));
        const keyID = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
        if (!valid()) return;
        const title = this.t('calendar.push.updated');
        if (!title) throw new Error('The calendar push notification title is unavailable');
        const url = new URL('/calendar-push-worker.js', location.origin);
        url.searchParams.set('title', title);
        const worker = await navigator.serviceWorker.register(url, { scope: `${accountScope(scope)}${keyID}/` });
        await waitForActivation(worker);
        if (!valid()) return;
        let subscription = await worker.pushManager.getSubscription();
        if (subscription?.expirationTime != null && subscription.expirationTime <= Date.now()) {
            await subscription.unsubscribe();
            subscription = null;
        }
        if (!valid()) return;
        subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKey });
        const { p256dh, auth } = subscription.toJSON().keys ?? {};
        if (!p256dh || !auth) throw new Error('The browser did not supply Web Push keys');
        if (!valid()) return;
        const res = await fetchWithTimeout('/calendar/push', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scope, endpoint: subscription.endpoint, p256dh, auth, vapidKey }),
        }, undefined, { background: true });
        if (!res.ok) throw new Error('The calendar server did not register Web Push');
        const result: { topics: string[]; expires: string } = await res.json();
        const advertised = new Set(discovery.collections.filter(c => c.vapidKey === vapidKey).map(c => c.topic));
        const topics = new Set(result.topics.filter(topic => advertised.has(topic)));
        const expires = Math.min(Date.parse(result.expires), subscription.expirationTime ?? Infinity);
        if (!topics.size || !(expires > Date.now())) throw new Error('The calendar Web Push registration is unavailable');
        return { scope: worker.scope, registration: { key: vapidKey, topics, expires } };
    }
}
