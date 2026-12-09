import { consume } from '@lit/context';
import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import '../../../frontend/src/components/alps-button';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { isolatedCaption } from '../../../frontend/src/utils/bidi';
import { isGone, isSessionExpiry, isVersionConflict } from '../../../frontend/src/utils/fetch-utils';
import { calendarService } from './calendar-service';
import './calendar-invitation-banner';
import { isCalDAVNotConfigured } from './dav-state';
import { invitationService, pendingInvitationCount, type InvitationInboxItem, type InvitationInboxView } from './invitation-service';

@customElement('calendar-invitations-page')
export class CalendarInvitationsPage extends LitElement {
    @consume({ context: i18nContext, subscribe: true }) i18nStore?: I18nStore;
    @property({ type: Boolean, reflect: true }) compact = false;
    @state() private view?: InvitationInboxView;
    @state() private loading = true;
    @state() private responding = false;
    @state() private loadError = '';
    @state() private answerNotice = '';
    @state() private reviewedMessages = new Set<string>();
    private generation = 0;

    static styles = css`
        :host {
            display: block;
            height: 100%;
            overflow: auto;
            background: var(--bg-primary);
            color: var(--text-primary);
        }
        :host([compact]) {
            --btn-font-size: 13px;
            --btn-padding: 6px 10px;
            font-family: var(--font-base, 'Inter', sans-serif);
            font-size: 14px;
            line-height: 1.45;
            height: auto;
            max-height: min(65vh, 36rem);
            overflow: auto;
        }
        section {
            max-inline-size: 52rem;
            margin-inline: auto;
            padding: 1rem;
        }
        :host([compact]) section {
            max-inline-size: none;
            padding: .75rem;
        }
        header, .row, .actions {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: .625rem;
        }
        header, .row {
            justify-content: space-between;
        }
        h1 {
            margin-block: .75rem;
            font-size: 1.5rem;
        }
        :host([compact]) h1 {
            margin-block: .125rem .5rem;
            font-size: 1rem;
            line-height: 1.4;
        }
        a {
            color: var(--accent-color);
        }
        ul {
            list-style: none;
            padding-inline-start: 0;
        }
        li {
            border-block-start: 1px solid var(--border-color);
            padding-block: .75rem;
        }
        details {
            margin-block-start: .625rem;
        }
        summary {
            inline-size: fit-content;
            color: var(--accent-color);
            cursor: pointer;
        }
        .summary {
            margin: 0;
            font-size: 1rem;
            overflow-wrap: anywhere;
        }
        :host([compact]) .summary { font-size: .875rem; line-height: 1.4; }
        .meta {
            color: var(--text-secondary);
            margin-block: .25rem 0;
        }
        :host([compact]) .meta,
        :host([compact]) [role="status"] { font-size: .8125rem; }
        :host([compact]) [role="status"] p { margin-block: .25rem; }
    `;

    connectedCallback(): void {
        super.connectedCallback();
        this.view = undefined;
        this.answerNotice = '';
        this.responding = false;
        this.reviewedMessages = new Set();
        if (!this.compact) void this.load();
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this.generation++;
    }

    private async load() {
        const generation = ++this.generation;
        this.loading = true;
        this.loadError = '';
        try {
            const view = await invitationService.fetchInbox();
            if (generation === this.generation) this.view = view;
        } catch (error) {
            if (generation === this.generation && !isSessionExpiry(error)) {
                this.loadError = isCalDAVNotConfigured(error) ? 'calendar.notConfigured' : 'invitations.inboxFailed';
            }
        } finally {
            if (generation === this.generation) this.loading = false;
        }
    }

    refresh() { void this.load(); }

    private async respond(item: InvitationInboxItem, status: string) {
        if (!item.copy || this.responding || this.loading) return;
        const generation = this.generation;
        this.responding = true;
        this.answerNotice = '';
        try {
            const copy = item.copy;
            await calendarService.respondToEvent({ ...copy, task: item.kind === 'task' ? copy : undefined }, status, this.i18nStore?.getLanguage());
            if (generation !== this.generation) return;
            this.answerNotice = 'invitations.saved';
            this.renderRoot.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
            this.dispatchEvent(new Event('invitations-updated', { bubbles: true, composed: true }));
        } catch (error) {
            if (generation !== this.generation || isSessionExpiry(error)) return;
            this.answerNotice = isGone(error) ? 'calendar.deletedElsewhere'
                : isVersionConflict(error) ? 'invitations.inboxChanged' : 'invitations.answerFailed';
        } finally {
            if (generation === this.generation) {
                this.responding = false;
                void this.load();
            }
        }
    }

    private renderEmailReview(uid: string) {
        return keyed(uid, html`
            <details @toggle=${(event: Event) => {
                if ((event.currentTarget as HTMLDetailsElement).open && !this.reviewedMessages.has(uid)) {
                    this.reviewedMessages = new Set(this.reviewedMessages).add(uid);
                }
            }}>
                <summary>${this.i18nStore?.t('invitations.inboxReview')}</summary>
                ${this.reviewedMessages.has(uid) ? html`
                    <calendar-invitation-banner inbox mailbox="INBOX" .uid=${uid}
                        @invitation-saved=${(event: CustomEvent<string>) => {
                            this.answerNotice = event.detail;
                            this.renderRoot.querySelector('h1')?.focus({ preventScroll: true });
                            this.dispatchEvent(new Event('invitations-updated', { bubbles: true, composed: true }));
                            void this.load();
                        }}
                    ></calendar-invitation-banner>
                ` : nothing}
            </details>
        `);
    }

    private renderItem(item: InvitationInboxItem) {
        const t = (key: string) => this.i18nStore?.t(key);
        const title = item.summary || t('calendar.noTitle');
        const kind = item.method === 'cancel' ? 'cancelled' : item.method === 'reply' ? 'reply'
            : item.state === 'update' ? 'updated' : 'invitation';
        const answer = (status: string, label: string) => html`
            <alps-button ?disabled=${this.responding || this.loading}
                @click=${() => this.respond(item, status)}>${t(label)}</alps-button>
        `;
        return html`
            <li>
                <div class="row">
                    <div>
                        <h2 class="summary">${item.messageUid
                            ? html`<a href=${`#/mailbox/INBOX?${new URLSearchParams({ uid: item.messageUid })}`}><bdi>${title}</bdi></a>`
                            : html`<bdi>${title}</bdi>`}</h2>
                        <p class="meta">${t(`invitations.kinds.${kind}`)}${item.person ? html` · ${isolatedCaption(item.person.name, item.person.email)}` : ''}</p>
                        ${item.source === 'server' ? html`<p class="meta">${t('invitations.inboxServerItem')}</p>` : ''}
                        ${item.state === 'unsupported' ? html`<p class="meta">${t('invitations.states.unsupported')}</p>` : ''}
                    </div>
                    ${item.source === 'server' && item.canRespond && item.copy ? html`<div class="actions">
                        ${answer('accepted', 'invitations.accept')}
                        ${answer('tentative', 'invitations.maybe')}
                        ${answer('declined', 'invitations.decline')}
                    </div>` : ''}
                </div>
                ${item.source === 'email' && item.method === 'request' && item.messageUid
                    ? this.renderEmailReview(item.messageUid) : nothing}
            </li>
        `;
    }

    render() {
        const t = (key: string, params?: Record<string, unknown>) => this.i18nStore?.t(key, params);
        const partial = this.view?.mailFailed || this.view?.serverFailed || this.view?.calendarError;
        const pending = pendingInvitationCount(this.view?.items ?? []);
        const status = this.loading ? 'messageList.loading' : this.loadError || (partial ? 'invitations.inboxPartial'
            : this.view?.items.length ? '' : 'invitations.inboxEmpty');
        return html`<section aria-labelledby="inbox-title">
            ${this.compact ? nothing : html`<header>
                <a href="#/calendar">${t('navigation.calendar')}</a>
                <alps-button ?disabled=${this.loading || this.responding} @click=${() => this.load()}>${t('mailboxPage.refresh')}</alps-button>
            </header>`}
            <h1 id="inbox-title" tabindex="-1">${t('invitations.inboxTitle')}</h1>
            <div role="status">
                ${this.answerNotice ? html`<p>${t(this.answerNotice)}</p>` : ''}
                ${this.view?.items.length ? html`<p>${t('invitations.inboxPending', { count: pending })}</p>` : ''}
                ${status ? html`<p>${t(status)}</p>` : ''}
                ${this.view?.mailLimited ? html`<p>${t('invitations.inboxMailLimited')}</p>` : ''}
            </div>
            ${this.view?.items.length ? html`<ul>${this.view.items.map(item => this.renderItem(item))}</ul>` : ''}
        </section>`;
    }
}
