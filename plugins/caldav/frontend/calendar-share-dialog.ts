import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import '../../../frontend/src/components/ui-confirm';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-icon-btn';
import { HttpStatusError } from '../../../frontend/src/utils/fetch-utils';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { calendarService, type CalendarData, type CalendarShareAccess, type CalendarShareChange, type CalendarSharee } from './calendar-service';

const statusKeys: Record<NonNullable<CalendarSharee['status']>, string> = {
    accepted: 'invitations.statuses.accepted',
    declined: 'invitations.statuses.declined',
    pending: 'invitations.statuses.needsAction',
    invalid: 'calendar.sharing.invalid',
};

@customElement('calendar-share-dialog')
export class CalendarShareDialog extends LitElement {
    @consume({ context: i18nContext }) i18nStore?: I18nStore;
    @property({ attribute: false }) calendar!: CalendarData;
    @property({ attribute: false }) sharees: CalendarSharee[] = [];
    @state() private busy = false;
    @state() private errorKey = '';
    @state() private confirmed = false;
    @state() private revoking?: CalendarSharee;

    static styles = [motionStyles, css`
        form {
            display: grid;
            gap: 8px;
        }

        input, select {
            padding: 6px 8px;
            min-inline-size: 0;
            font: inherit;
            color: var(--text-primary, #111827);
            background: var(--bg-primary, #fff);
            border: 1px solid var(--border-color, #e5e7eb);
            border-radius: 6px;
        }

        form .grant {
            justify-self: start;
        }

        .access {
            margin-block-start: 16px;
        }

        ul {
            padding: 0;
            list-style: none;
            margin: 0;
        }

        li {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
            padding-block: 8px;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
        }

        .sharee {
            flex: 1;
            overflow-wrap: anywhere;
        }

        .status, .error {
            margin-block: 8px 0;
        }

        .status:empty, .error:empty {
            margin: 0;
        }

        .status, .share-state {
            color: var(--text-secondary, #4b5563);
        }

        .error {
            color: var(--error, #c0392b);
        }
    `];

    private t(key: string, params?: Record<string, string>) {
        return this.i18nStore?.t(key, params) ?? '';
    }

    private nameOf(sharee: CalendarSharee) {
        return sharee.name || sharee.href.replace(/^mailto:/i, '');
    }

    private close() {
        if (!this.busy) {
            this.dispatchEvent(new CustomEvent('close-calendar-sharing', { bubbles: true, composed: true }));
        }
    }

    private async change(change: CalendarShareChange): Promise<boolean> {
        if (this.busy) return false;
        this.busy = true;
        this.errorKey = '';
        this.confirmed = false;
        try {
            const result = await calendarService.changeCalendarSharing(this.calendar.path, change);
            this.sharees = result.sharees;
            this.confirmed = true;
            return true;
        } catch (error) {
            const status = error instanceof HttpStatusError ? error.status : 0;
            this.errorKey = status === 400 ? 'folderShare.errorInvalidAddress'
                : status === 403 ? 'calendar.sharing.refused'
                : status === 502 ? 'calendar.sharing.unconfirmed' : 'folderShare.errorGeneric';
            return false;
        } finally {
            this.busy = false;
        }
    }

    private async grant(event: SubmitEvent) {
        event.preventDefault();
        const form = event.currentTarget as HTMLFormElement;
        const input = new FormData(form);
        const email = String(input.get('email') ?? '').trim();
        const access = String(input.get('access') ?? '') as CalendarShareAccess;
        if (await this.change({ email, access })) form.reset();
    }

    private revoke() {
        const sharee = this.revoking;
        this.revoking = undefined;
        if (sharee) void this.change({ href: sharee.href, access: 'no-access' });
    }

    private accessOptions(access: CalendarShareAccess = 'read') {
        return html`
            <option value="read" ?selected=${access === 'read'}>${this.t('folderShare.levelRead')}</option>
            <option value="read-write" ?selected=${access === 'read-write'}>${this.t('calendar.sharing.readWrite')}</option>
        `;
    }

    render() {
        return html`
            <ui-modal
                heading=${this.t('folderShare.title', { folder: this.calendar.name })}
                width="520px"
                ?dismissible=${!this.busy}
                @cancel=${this.close}
            >
                <form @submit=${this.grant} aria-busy=${this.busy}>
                    <label for="calendar-share-email">${this.t('folderShare.address')}</label>
                    <input type="email" name="email" id="calendar-share-email" required ?disabled=${this.busy}>
                    <label for="calendar-share-access">${this.t('folderShare.level')}</label>
                    <select name="access" id="calendar-share-access" ?disabled=${this.busy}>${this.accessOptions()}</select>
                    <alps-button type="submit" class="grant" variant="primary" ?disabled=${this.busy}>${this.t('folderShare.grant')}</alps-button>
                </form>
                <div class="access">
                    <h4 id="calendar-share-heading">${this.t('folderShare.currentAccess')}</h4>
                    ${this.sharees.length ? html`
                        <ul role="list" aria-labelledby="calendar-share-heading">
                            ${this.sharees.map(sharee => html`
                                <li>
                                    <div class="sharee">
                                        <bdi>${this.nameOf(sharee)}</bdi>
                                        ${sharee.status ? html`<div class="share-state">${this.t(statusKeys[sharee.status])}</div>` : nothing}
                                    </div>
                                    <select aria-label=${this.t('folderShare.levelFor', { who: this.nameOf(sharee) })}
                                        .value=${live(sharee.access)} ?disabled=${this.busy}
                                        @change=${(event: Event) => void this.change({
                                            href: sharee.href, access: (event.currentTarget as HTMLSelectElement).value as CalendarShareAccess,
                                        })}>
                                        ${this.accessOptions(sharee.access)}
                                    </select>
                                    <alps-icon-btn class="revoke" icon="trash" ?disabled=${this.busy}
                                        title=${this.t('folderShare.revokeFor', { who: this.nameOf(sharee) })}
                                        @click=${() => { this.revoking = sharee; }}></alps-icon-btn>
                                </li>
                            `)}
                        </ul>
                    ` : html`<p>${this.t('folderShare.noneYet')}</p>`}
                </div>
                <p class="status" role="status">${this.confirmed ? this.t('calendar.sharing.updated') : nothing}</p>
                <p class="error" role="alert">${this.errorKey ? this.t(this.errorKey) : nothing}</p>
                <alps-button slot="actions" variant="normal" ?disabled=${this.busy}
                    @click=${this.close}>${this.t('folderShare.done')}</alps-button>
            </ui-modal>
            ${this.revoking ? html`
                <ui-confirm
                    heading=${this.t('folderShare.revokeTitle')}
                    message=${this.t('folderShare.revokeMessage', { who: this.nameOf(this.revoking), folder: this.calendar.name })}
                    confirmText=${this.t('folderShare.revoke')}
                    ?isDanger=${true}
                    @cancel=${() => { this.revoking = undefined; }}
                    @confirm=${this.revoke}
                ></ui-confirm>
            ` : nothing}
        `;
    }
}
