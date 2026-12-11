import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import '../../../frontend/src/components/alps-detail-panel';
import { popupStyles, type AlpsPopup } from '../../../frontend/src/components/alps-popup';
import { motionStyles } from '../../../frontend/src/utils/motion';
import '../../../frontend/src/components/alps-icon-btn';
import type { AlpsIconBtn } from '../../../frontend/src/components/alps-icon-btn';
import './calendar-event-preview';
import '../../../frontend/src/components/alps-loader';
import type { EventData } from './calendar-service';

/** Which occurrences of a series an edit is of. */
export type EditScope = 'occurrence' | 'following' | 'series';

const SCOPE_LABELS: Record<EditScope, string> = {
    occurrence: 'calendar.editOccurrence',
    following: 'calendar.editFollowing',
    series: 'calendar.editSeries',
};

/** The occurrences an edit of `e` can be of, when there is a choice: none
 * for an event that is not an occurrence, or one only its series changes. */
export function editScopes(e: EventData): EditScope[] {
    if (!(e.canEditOccurrence || e.canEditFollowing) || !e.recurrenceId || !e.etag) return [];
    return [
        ...(e.canEditOccurrence ? ['occurrence' as const] : []),
        ...(e.canEditFollowing ? ['following' as const] : []),
        'series',
    ];
}

/**
 * One event, in the narrow panel beside the calendar, where the task panel
 * holds a task.
 *
 * The event reads there with what its invitation asks of the user (see
 * CalendarEventPreview). The toolbar has the bin, the folder that moves the
 * event to another calendar, and the pen; an event the user cannot change has
 * none of them, and says it is read-only. The close button ends the toolbar.
 * On a phone, where the panel takes the screen, `back` puts an arrow at its
 * start instead.
 *
 * The page keeps which event is open, in the address. The panel fires `edit`,
 * `delete` and `move` with the event, and `close` for the close button, the
 * back arrow and Escape. Until the page has the event, `event` is unset and
 * the panel says it is opening it, or, with `failed`, that it cannot. The pen
 * opens the event's editor (see CalendarEventEditor) in the panel's place; on
 * an occurrence of a series it is a menu of what to edit, and `edit` carries
 * the `scope` chosen.
 */
@customElement('event-panel')
export class EventPanel extends LitElement {
    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    /** The event shown; none while it is read. */
    @property({ attribute: false }) event?: EventData;
    /** The event could not be read: it is gone, or not the user's to see. */
    @property({ type: Boolean }) failed = false;
    /** A back arrow in place of the close button, for a phone. */
    @property({ type: Boolean }) back = false;

    static styles = [motionStyles, popupStyles, css`
        :host {
            display: block;
            height: 100%;
            min-height: 0;
        }
        alps-detail-panel {
            --detail-panel-padding: 20px 16px;
        }
        .read-only {
            margin: 12px 4px 0;
            color: var(--text-secondary, #4b5563);
            font-size: 13px;
        }
    `];

    connectedCallback() {
        super.connectedCallback();
        if (!this.hasAttribute('role')) this.setAttribute('role', 'region');
    }

    protected updated() {
        const label = this.event ? this.event.summary || this.t('calendar.noTitle') : this.t('calendar.loadingEventLink');
        if (this.getAttribute('aria-label') !== label) this.setAttribute('aria-label', label);
    }

    private t(key: string): string {
        return this.i18nStore?.t(key) ?? key;
    }

    /** The focus on the pen, once drawn, as an edit ends with the focus in
     * it: to edit again from where the edit began. An event that cannot be
     * changed has the close button, or on a phone the back arrow. */
    async focusPen() {
        await this.updateComplete;
        const button = this.renderRoot.querySelector<AlpsIconBtn>('.edit-btn, .close-btn');
        if (button) {
            await button.updateComplete;
            button.focus();
        }
    }

    private send(type: 'edit' | 'delete' | 'move' | 'close') {
        this.dispatchEvent(new CustomEvent(type, { detail: { event: this.event } }));
    }

    private edit(click: Event, scope: EditScope) {
        (click.currentTarget as HTMLElement).closest<AlpsPopup>('alps-popup')?.close();
        this.dispatchEvent(new CustomEvent('edit', { detail: { event: this.event, scope } }));
    }

    private renderActions(e: EventData) {
        const t = (key: string) => this.t(key);
        // A series the user can change only whole says so on each button.
        const seriesEditOnly = e.seriesMaster && !e.canEditOccurrence && !e.canEditFollowing;
        const canDeleteFollowing = e.role === 'organizer' ? !!e.canCancelFollowing : !!(e.canEditOccurrence || e.canEditFollowing);
        const seriesDeleteOnly = e.seriesMaster && !e.canEditOccurrence && !e.canCancelOccurrence && !canDeleteFollowing;
        const scopes = editScopes(e);
        return html`
            <alps-icon-btn slot="actions" class="delete-btn" icon="trash"
                title=${t(seriesDeleteOnly ? 'calendar.deleteSeries' : 'calendar.deleteEvent')}
                @click=${() => this.send('delete')}></alps-icon-btn>
            ${e.canMove ? html`
                <alps-icon-btn slot="actions" class="move-btn" icon="folder"
                    title=${t(e.seriesMaster && !e.canMoveFollowing ? 'calendar.moveSeries' : 'calendar.moveEvent')}
                    @click=${() => this.send('move')}></alps-icon-btn>
            ` : nothing}
            ${scopes.length ? html`
                <!-- What to edit is asked here, by the pen: the panel keeps the edit beside the calendar. -->
                <alps-popup slot="end" class="edit-menu" align="end" position="bottom">
                    <alps-icon-btn slot="trigger" class="edit-btn" icon="pen" title=${t('calendar.editEvent')}></alps-icon-btn>
                    ${scopes.map(scope => html`
                        <button type="button" class="dropdown-item" data-scope=${scope} @click=${(click: Event) => this.edit(click, scope)}>
                            <span class="item-text">${t(SCOPE_LABELS[scope])}</span>
                        </button>
                    `)}
                </alps-popup>
            ` : html`
                <alps-icon-btn slot="end" class="edit-btn" icon="pen"
                    title=${t(seriesEditOnly ? 'calendar.editSeries' : 'calendar.editEvent')}
                    @click=${() => this.send('edit')}></alps-icon-btn>
            `}
        `;
    }

    render() {
        const t = (key: string) => this.t(key);
        const e = this.event;
        return html`
            <alps-detail-panel ?back=${this.back} backLabel=${t('calendar.backToCalendar')}
                @panel-back=${() => this.send('close')} @panel-escape=${() => this.send('close')}>
                ${e && !e.readOnly ? this.renderActions(e) : nothing}
                ${this.back ? nothing : html`
                    <alps-icon-btn slot="end" class="close-btn" icon="x" title=${t('general.close')}
                        @click=${() => this.send('close')}></alps-icon-btn>
                `}
                ${e ? html`
                    <calendar-event-preview .event=${e}></calendar-event-preview>
                    ${e.readOnly ? html`<p class="read-only">${t('calendar.readOnly')}</p>` : nothing}
                ` : this.failed
                    ? html`<p role="alert">${t('calendar.eventLinkUnavailable')}</p>`
                    : html`<alps-loader .text=${t('calendar.loadingEventLink')}></alps-loader>`}
            </alps-detail-panel>
        `;
    }
}
