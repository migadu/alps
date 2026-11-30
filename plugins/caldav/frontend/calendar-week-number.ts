import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { I18nStore } from '../../../frontend/src/store/i18n-store';

@customElement('calendar-week-number')
export class CalendarWeekNumber extends LitElement {
    @property({ attribute: false }) i18nStore?: I18nStore;
    @property({ type: Number }) value = 0;

    static styles = css`
        :host {
            display: block;
            color: var(--text-secondary, #4b5563);
            font-size: 11px;
            text-align: center;
        }

        .week-number-label {
            position: absolute;
            inline-size: 1px;
            block-size: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
    `;

    render() {
        const number = new Intl.NumberFormat(this.i18nStore?.getLanguage?.()).format(this.value);
        const label = this.i18nStore?.t('calendar.weekNumber', { number });
        return html`
            <span class="week-number-label">${label}</span>
            <bdi class="week-number-value" aria-hidden="true" title=${label ?? ''}>${number}</bdi>
        `;
    }
}
