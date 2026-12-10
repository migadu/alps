import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import '../../../frontend/src/components/alps-detail-panel';
import '../../../frontend/src/components/alps-icon-btn';
import './calendar-event-preview';
import type { EventData } from './calendar-service';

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
 * the panel says it is opening it, or, with `failed`, that it cannot.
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

    static styles = css`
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
    `;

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

    private send(type: 'edit' | 'delete' | 'move' | 'close') {
        this.dispatchEvent(new CustomEvent(type, { detail: { event: this.event } }));
    }

    private renderActions(e: EventData) {
        const t = (key: string) => this.t(key);
        // A series the user can change only whole says so on each button.
        const seriesEditOnly = e.seriesMaster && !e.canEditOccurrence && !e.canEditFollowing;
        const canDeleteFollowing = e.role === 'organizer' ? !!e.canCancelFollowing : !!(e.canEditOccurrence || e.canEditFollowing);
        const seriesDeleteOnly = e.seriesMaster && !e.canEditOccurrence && !e.canCancelOccurrence && !canDeleteFollowing;
        return html`
            <alps-icon-btn slot="actions" class="delete-btn" icon="trash"
                title=${t(seriesDeleteOnly ? 'calendar.deleteSeries' : 'calendar.deleteEvent')}
                @click=${() => this.send('delete')}></alps-icon-btn>
            ${e.canMove ? html`
                <alps-icon-btn slot="actions" class="move-btn" icon="folder"
                    title=${t(e.seriesMaster && !e.canMoveFollowing ? 'calendar.moveSeries' : 'calendar.moveEvent')}
                    @click=${() => this.send('move')}></alps-icon-btn>
            ` : nothing}
            <alps-icon-btn slot="end" class="edit-btn" icon="pen"
                title=${t(seriesEditOnly ? 'calendar.editSeries' : 'calendar.editEvent')}
                @click=${() => this.send('edit')}></alps-icon-btn>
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
                    : html`<p role="status">${t('calendar.loadingEventLink')}</p>`}
            </alps-detail-panel>
        `;
    }
}
