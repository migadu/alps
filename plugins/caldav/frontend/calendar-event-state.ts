import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { I18nStore } from '../../../frontend/src/store/i18n-store';
import type { EventData } from './calendar-service';

function marker(event?: EventData) {
    if (event?.task?.status === 'completed') return { glyph: '✓', label: 'tasks.statuses.completed' };
    if (!event || event.task) return;
    if (event.eventState === 'cancelled') return { glyph: '×', label: 'invitations.kinds.cancelled' };
    if (event.eventState === 'tentative' || (event.role === 'attendee' && event.status === 'tentative')) {
        return { glyph: '≈', label: 'invitations.statuses.tentative' };
    }
    if (event.role === 'attendee' && (!event.status || event.status === 'needs-action')) {
        return { glyph: '?', label: 'invitations.statuses.needsAction' };
    }
}

@customElement('calendar-event-state')
export class CalendarEventState extends LitElement {
    @property({ attribute: false }) event?: EventData;
    @property({ attribute: false }) i18nStore?: I18nStore;
    @property({ type: Boolean, attribute: 'show-label' }) showLabel = false;

    static styles = css`
        .badge {
            display: inline-flex;
            align-items: center;
            gap: .35em;
            margin-inline-end: .3em;
            white-space: nowrap;
        }

        .glyph.completed {
            background: var(--text-secondary, #4b5563);
            color: var(--bg-primary, #fff);
            border-color: transparent;
        }

        @media (forced-colors: active) {
            .glyph.completed {
                forced-color-adjust: none;
                background: CanvasText;
                color: Canvas;
                border-color: CanvasText;
            }
        }

        .glyph {
            display: inline-grid;
            place-items: center;
            inline-size: 1em;
            block-size: 1em;
            border: 1px solid currentColor;
            border-radius: var(--round-radius, 50%);
            font-weight: 600;
            line-height: 1;
        }
    `;

    render() {
        const status = marker(this.event);
        if (!status) return nothing;
        const label = this.i18nStore?.t(status.label);
        return html`
            <span class="badge" role="img" aria-label=${label ?? ''} title=${label ?? ''}>
                <span class="glyph ${this.event?.task ? 'completed' : ''}" aria-hidden="true">${status.glyph}</span>
                ${this.showLabel ? html`<span>${label}</span>` : nothing}
            </span>
        `;
    }
}
