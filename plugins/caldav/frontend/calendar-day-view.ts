import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { CalendarCreation, EventData } from './calendar-service';
import './calendar-time-grid';

@customElement('calendar-day-view')
export class CalendarDayView extends LitElement {
    @property({ type: Object }) date!: Date;
    @property({ type: Array }) events: EventData[] = [];
    @property({ attribute: false }) createAllowed: CalendarCreation = 'event';

    static styles = css`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
        }
    `;

    render() {
        return html`
            <calendar-time-grid 
                .days=${[this.date]} 
                .events=${this.events}
                .createAllowed=${this.createAllowed}
            ></calendar-time-grid>
        `;
    }
}
