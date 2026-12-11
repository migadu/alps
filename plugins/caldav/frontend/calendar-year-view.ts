import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { EventData } from './calendar-service';
import './calendar-mini-month';

@customElement('calendar-year-view')
export class CalendarYearView extends LitElement {
    @property({ type: Number }) year!: number;
    @property({ type: Array }) events: EventData[] = [];
    @property({ type: Number }) weekStart?: number;

    /**
     * Twelve months in up to four columns, as many as the view's own width
     * holds: beside an open event or task, or with the sidebar open, it has
     * less room than the window. The type and the rows are a fixed size, so
     * a month of six weeks is one row longer, not squeezed, and the months
     * start at the top of their row.
     */
    static styles = css`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
            background-color: var(--bg-primary, #ffffff);
            container: year-view / inline-size;
        }

        .year-view {
            display: grid;
            grid-template-columns: repeat(var(--year-columns, 1), minmax(0, 1fr));
            align-content: start;
            gap: 40px 32px;
            padding: 32px 40px;
            overflow-y: auto;
            height: 100%;
            width: 100%;
            box-sizing: border-box;

            --mini-month-title-size: 17px;
            --mini-month-font-size: 13px;
            --mini-month-day-size: 11px;
            --mini-month-head-row: 24px;
            --mini-month-row: 30px;
        }

        calendar-mini-month {
            justify-self: center;
            inline-size: 100%;
            max-inline-size: 17rem;
        }

        @container year-view (min-width: 480px) {
            .year-view { --year-columns: 2; }
        }

        @container year-view (min-width: 760px) {
            .year-view { --year-columns: 3; }
        }

        @container year-view (min-width: 1000px) {
            .year-view { --year-columns: 4; }
        }

        @container year-view (max-width: 600px) {
            .year-view { padding: 24px 16px; }
        }
    `;

    render() {
        const months = Array.from({length: 12}, (_, i) => i);
        return html`
            <div class="year-view">
                ${months.map(month => html`
                    <calendar-mini-month 
                        .year=${this.year} 
                        .month=${month} 
                        .events=${this.events}
                        .showTitle=${true}
                        .weekStart=${this.weekStart}
                    ></calendar-mini-month>
                `)}
            </div>
        `;
    }
}
