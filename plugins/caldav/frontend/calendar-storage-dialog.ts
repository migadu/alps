import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import type { AlpsButton } from '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-button';
import type { UIModal } from '../../../frontend/src/components/ui-modal';
import '../../../frontend/src/components/ui-modal';
import '../../../frontend/src/components/alps-loader';
import { formatSize } from '../../../frontend/src/utils/ui';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { calendarService, holdsEvents, type CalendarData, type CalendarQuota, type CalendarStorageResult } from './calendar-service';
import { eventLinkHash } from './event-links';

@customElement('calendar-storage-dialog')
export class CalendarStorageDialog extends LitElement {
    @consume({ context: i18nContext, subscribe: true })
    @property({ attribute: false })
    i18nStore?: I18nStore;
    @property({ attribute: false }) calendar!: CalendarData;
    @property({ attribute: false }) homeQuota?: CalendarQuota;
    @property({ type: String }) baseHash = '#/calendar';
    @state() private items?: CalendarStorageResult;
    @state() private failed = false;
    private read?: AbortController;
    private loadedPath?: string;
    private closing = false;

    static styles = [motionStyles, css`
        .storage-content {
            max-block-size: min(60vh, 480px);
            overflow-y: auto;
            overflow-wrap: anywhere;
        }

        .calendar-name {
            margin-block: 0 12px;
            color: var(--text-primary, #111827);
            font-weight: 500;
        }

        .storage-scopes,
        .storage-items {
            list-style: none;
            margin: 0;
            padding: 0;
        }

        .storage-scopes li + li {
            margin-block-start: 12px;
            padding-block-start: 12px;
            border-block-start: 1px solid var(--border-color, #e5e7eb);
        }

        .storage-scope-name {
            color: var(--text-primary, #111827);
            font-weight: 500;
        }

        .storage-scopes dl {
            margin-block: 4px 0;
        }

        .storage-scopes dl > div {
            display: flex;
            justify-content: space-between;
            column-gap: 12px;
        }

        .storage-scopes dd {
            margin: 0;
            white-space: nowrap;
            color: var(--text-primary, #111827);
        }

        .storage-section {
            margin-block-start: 16px;
        }

        .storage-section:first-child {
            margin-block-start: 0;
        }

        .storage-heading {
            margin-block: 0 8px;
            font-size: 0.875rem;
            font-weight: 600;
            color: var(--text-primary, #111827);
        }

        .status p {
            margin-block: 0 8px;
            color: var(--text-secondary, #4b5563);
        }

        .storage-items li {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 12px;
            padding-block: 6px;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
        }

        .storage-items li:last-child {
            border-block-end: none;
        }

        .storage-items a {
            color: var(--text-primary, #111827);
            flex: 1;
            min-inline-size: 0;
            overflow-wrap: anywhere;
        }

        .storage-size {
            color: var(--text-secondary, #4b5563);
            white-space: nowrap;
            flex-shrink: 0;
            font-size: 0.8125rem;
        }
    `];

    private t(key: string) {
        return this.i18nStore?.t(key) ?? '';
    }

    disconnectedCallback() {
        this.read?.abort();
        this.read = undefined;
        super.disconnectedCallback();
    }

    async firstUpdated() {
        const modal = this.renderRoot.querySelector<UIModal>('ui-modal');
        const button = this.renderRoot.querySelector<AlpsButton>('alps-button[slot="actions"]');
        await Promise.all([modal?.updateComplete, button?.updateComplete]);
        if (!this.isConnected || this.closing) return;
        button?.shadowRoot?.querySelector('button')?.focus();
    }

    // Before rendering, so the first render for another calendar already shows
    // it loading rather than the previous calendar's events.
    willUpdate() {
        if (this.calendar?.path && this.calendar.path !== this.loadedPath) {
            void this.loadItems();
        }
    }

    private async loadItems() {
        this.read?.abort();
        this.loadedPath = this.calendar.path;
        this.items = undefined;
        this.failed = false;
        if (!holdsEvents(this.calendar)) {
            this.read = undefined;
            return;
        }
        const request = new AbortController();
        this.read = request;
        try {
            const items = await calendarService.fetchStorageItems(request.signal, this.calendar.path);
            if (!request.signal.aborted) this.items = items;
        } catch {
            if (!request.signal.aborted) this.failed = true;
        } finally {
            if (this.read === request) this.read = undefined;
        }
    }

    private close() {
        if (this.closing) return;
        this.closing = true;
        this.renderRoot.querySelector<UIModal>('ui-modal')?.close();
        this.dispatchEvent(new CustomEvent('close-calendar-storage', { bubbles: true, composed: true }));
    }

    private handleEventLinkClick = (event: MouseEvent) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        this.close();
    };

    private renderScope(name: string, quota: CalendarQuota) {
        return html`
            <li>
                <div class="storage-scope-name"><bdi>${name}</bdi></div>
                <dl>
                    ${quota.usedBytes !== undefined ? html`
                        <div>
                            <dt>${this.t('calendar.storage.used')}</dt>
                            <dd><bdi>${formatSize(quota.usedBytes, this.i18nStore)}</bdi></dd>
                        </div>
                    ` : nothing}
                    ${quota.availableBytes !== undefined ? html`
                        <div>
                            <dt>${this.t('calendar.storage.available')}</dt>
                            <dd><bdi>${formatSize(quota.availableBytes, this.i18nStore)}</bdi></dd>
                        </div>
                    ` : nothing}
                </dl>
            </li>
        `;
    }

    render() {
        const calendar = this.calendar;
        if (!calendar) return nothing;
        const showHomeQuota = !calendar.delegated && this.homeQuota !== undefined;
        const hasQuota = Boolean(calendar.quota || showHomeQuota);
        const listing = this.items;
        const status = this.failed ? 'failed' : !listing ? 'loading'
            : listing.partial ? 'partial' : listing.items.length ? undefined : 'unavailable';
        return html`
            <ui-modal
                heading=${this.t('calendar.storage.title')}
                width="480px"
                dismissible
                @cancel=${this.close}
            >
                <div class="storage-content">
                    ${!calendar.quota ? html`<p class="calendar-name"><bdi>${calendar.name}</bdi></p>` : nothing}
                    ${hasQuota ? html`
                        <ul class="storage-scopes" role="list">
                            ${calendar.quota ? this.renderScope(calendar.name, calendar.quota) : nothing}
                            ${showHomeQuota ? this.renderScope(this.t('calendar.storage.home'), this.homeQuota!) : nothing}
                        </ul>
                    ` : nothing}
                    ${holdsEvents(calendar) ? html`
                        <div class="storage-section">
                            <h4 class="storage-heading">${this.t('calendar.storage.largest')}</h4>
                            <div class="status" role="status">${status === 'loading'
                                ? html`<alps-loader role="none" .text=${this.t('calendar.storage.loading')}></alps-loader>`
                                : status ? html`<p>${this.t(`calendar.storage.${status}`)}</p>` : nothing}</div>
                            ${listing?.items.length ? html`
                                <ol class="storage-items" role="list">
                                    ${listing.items.map(item => html`
                                        <li>
                                            <a href=${eventLinkHash(this.baseHash, { path: item.path, uid: item.uid, edit: false })}
                                                @click=${this.handleEventLinkClick}>
                                                <bdi>${item.summary || this.t('tasks.untitled')}</bdi>
                                            </a>
                                            <span class="storage-size"><bdi>${formatSize(item.bytes, this.i18nStore)}</bdi></span>
                                        </li>
                                    `)}
                                </ol>
                            ` : nothing}
                        </div>
                    ` : nothing}
                </div>
                <alps-button slot="actions" variant="normal"
                    @click=${this.close}>${this.t('general.close')}</alps-button>
            </ui-modal>
        `;
    }
}
