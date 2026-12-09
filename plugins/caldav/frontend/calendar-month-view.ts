import { calendarDragStyles, canDragEvent, dropEvent, enterEventDrop, leaveEventDrop, startEventDrag, stopEventDrag } from './calendar-drag';
import { browserCalendarZone, calendarZoneContext, nextCalendarDay } from '../../../frontend/src/utils/calendar-zone';
import { renderIcon } from '../../../frontend/src/utils/ui';
import { TimeFormatController } from '../../../frontend/src/utils/time-format-controller';
import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { EventData } from './calendar-service';
import { calendarRangeFilter, isAllDayEvent, openTaskChip, textOnCalendarColor, weekNumber } from './calendar-service';
import { pushHighlightStyles } from './calendar-push-highlight';
import '../../../frontend/src/components/alps-popup';
import '../../../frontend/src/components/alps-icon-btn';
import './calendar-event-preview';
import './calendar-week-number';
import './calendar-event-state';

import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';

@customElement('calendar-month-view')
export class CalendarMonthView extends LitElement {
    private clock = new TimeFormatController(this);

    @consume({ context: calendarZoneContext, subscribe: true })
    @state() private displayZone = browserCalendarZone;

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;
    @property({ type: Object }) date!: Date;
    @property({ type: Array }) events: EventData[] = [];
    @property({ attribute: false }) createAllowed = true;
    @property({ type: Number }) weekStart = 1;
    @property({ type: Boolean, reflect: true }) compact = false;

    private getFirstDayOfWeek(): number {
        return this.weekStart ?? 1;
    }

    static styles = [calendarDragStyles, css`
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
            width: 100%;
            background-color: var(--bg-primary, #ffffff);
        }

        .month-view {
            display: flex;
            flex-direction: column;
            height: 100%;
        }

        .month-header, .month-grid {
            grid-template-columns: 2rem repeat(7, minmax(0, 1fr));
        }

        .month-header {
            display: grid;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            background: var(--bg-primary, #ffffff);
        }

        .month-header-cell {
            text-align: end;
            padding: 8px 12px;
            font-size: 13px;
            font-weight: 500;
            color: var(--text-secondary, #4b5563);
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }
        .month-header-cell:last-child { border-inline-end: none; }
        .week-number-header {
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }

        .month-grid {
            flex: 1;
            display: grid;
            grid-auto-rows: 1fr;
            background: var(--border-color, #e5e7eb);
            gap: 1px;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
        }

        .month-grid calendar-week-number {
            background-color: var(--bg-primary, #ffffff);
            padding-block-start: 8px;
        }

        .month-cell {
            background-color: var(--bg-primary, #ffffff);
            padding: 4px;
            display: flex;
            flex-direction: column;
            gap: 2px;
            overflow: hidden;
        }
        .month-cell.other-month {
            background-color: var(--bg-secondary, #f9fafb);
            opacity: 0.7;
        }

        .month-cell-header {
            display: flex;
            align-items: center;
            flex-shrink: 0;
            gap: 2px;
        }

        .more-events {
            min-inline-size: 0;
            min-block-size: 24px;
            padding-inline: 4px;
            border: 0;
            background: transparent;
            color: var(--text-secondary, #4b5563);
            font: inherit;
            font-size: 11px;
            text-align: start;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
        }

        .more-events:is(:hover, :focus-visible) {
            text-decoration: underline;
        }

        :host([compact]) .month-header-cell {
            padding-block: 8px;
            padding-inline: 2px;
            text-align: center;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        :host([compact]) .month-cell {
            align-items: center;
            padding-inline: 2px;
        }

        :host([compact]) .date-number {
            margin-inline-start: 0;
            margin-block-end: 0;
        }

        .day-count {
            flex: 1;
            inline-size: 100%;
            min-block-size: 28px;
            padding: 0;
            border: 0;
            border-radius: 4px;
            background: var(--bg-secondary, #f9fafb);
            color: var(--text-primary);
            font: inherit;
            font-weight: 600;
            cursor: pointer;
        }

        .day-count:is(:hover, :focus-visible) {
            outline: 2px solid var(--accent-color, #2563eb);
            outline-offset: -2px;
        }

        .date-number {
            margin-inline-start: auto;
            color: inherit;
            background: transparent;
            border: 0;
            font-family: inherit;
            font-size: 13px;
            font-weight: 500;
            margin-bottom: 4px;
            padding: 2px 6px;
            border-radius: 12px;
        }
        button.date-number { cursor: pointer; }
        .date-number:focus-visible {
            outline: 2px solid currentColor;
            outline-offset: -2px;
        }
        .date-number.today {
            background-color: var(--error, #ef4444);
            color: #ffffff;
        }
        @media (forced-colors: active) {
            .date-number.today {
                outline: 2px solid CanvasText;
                outline-offset: -2px;
            }
        }

        .task-chip {
            display: block;
            width: 100%;
        }
        .event-chip {
            display: flex;
            align-items: baseline;
            gap: 4px;
            inline-size: 100%;
            border: 0;
            font-family: inherit;
            text-align: start;
            background-color: var(--accent-fill, #2563eb);
            color: #ffffff;
            font-size: 11px;
            padding: 2px 6px;
            border-radius: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            box-shadow: 0 1px 2px rgba(0,0,0,0.1);
            opacity: 0.9;
        }
        .event-chip-title {
            min-inline-size: 0;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .event-chip-time {
            flex: none;
            font-weight: 600;
        }
        /* An invitation the user declined stays in view, so it can be taken
           back, but reads as not happening. */
        .declined {
            opacity: 0.55;
            text-decoration: line-through;
        }

        .event-chip:hover {
            opacity: 1;
        }
        .event-chip:focus-visible {
            outline: 2px solid currentColor;
            outline-offset: -2px;
        }
        /* A task's chip: outlined in its calendar's colour, marked with a check,
           so it does not read as an all-day event. Doubled to outrank the
           all-day chip's own background. */
        .event-chip.event-chip.task {
            display: flex;
            align-items: center;
            gap: 4px;
            background-color: var(--bg-primary, #ffffff);
            color: var(--text-primary, #111827);
            border: 1px solid;
            border-inline-start-width: 3px;
            box-shadow: none;
        }
        .event-chip.task svg {
            flex-shrink: 0;
            width: 12px;
            height: 12px;
            fill: currentColor;
        }
        .event-chip.all-day {
            background-color: #f59e0b;
        }
    `, pushHighlightStyles];

    private getMonthGrid() {
        const year = this.date.getFullYear();
        const month = this.date.getMonth();
        // Counted, not walked. The cursor this replaced carried state from cell to
        // cell: in the zones that move their clocks at midnight (Santiago, Havana,
        // Asuncion) `new Date(y, m, d)` on that day is 01:00, and `setDate(+1)`
        // keeps the wall clock, so the extra hour rode into every later cell.
        // September 2024 in Santiago lost its whole last row: 01:00 on the 30th
        // failed `current <= lastDay` with the grid at exactly 35 cells, and no
        // cell after the 8th could equal today's midnight for the highlight. Each
        // cell is now built from its own integer, which Date normalises in or out
        // of range, so a missing midnight can only affect its own cell.
        const firstDayOfWeek = this.getFirstDayOfWeek();
        const dayOfWeek = new Date(year, month, 1).getDay();
        const offset = (dayOfWeek - firstDayOfWeek + 7) % 7;
        const firstCell = 1 - offset;
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cellCount = Math.ceil((daysInMonth + offset) / 7) * 7;

        const grid: Date[] = [];
        for (let i = 0; i < cellCount; i++) {
            grid.push(new Date(year, month, firstCell + i));
        }
        return grid;
    }

    private getEventsForDate(date: Date, includeAllDay: boolean) {
        const overlaps = calendarRangeFilter(date, nextCalendarDay(date), this.displayZone);
        return this.events?.filter(event => isAllDayEvent(event) === includeAllDay && overlaps(event)) ?? [];
    }

    private handleCellClick(date: Date) {
        this.dispatchEvent(new CustomEvent('create-event', {
            detail: { date, allDay: true },
            bubbles: true,
            composed: true
        }));
    }

    private showDayEvents(event: MouseEvent, date: Date) {
        event.stopPropagation();
        this.dispatchEvent(new CustomEvent('show-day-events', {
            detail: { date },
            bubbles: true,
            composed: true,
        }));
    }




    render() {
        const grid = this.getMonthGrid();
        const locale = this.i18nStore?.getIntlLanguage?.();
        const clock = new Intl.DateTimeFormat(locale, {
            hour: '2-digit', minute: '2-digit', hour12: this.clock.hour12,
            timeZone: this.displayZone.name,
        });
        const dayLabel = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
        const countLabel = new Intl.NumberFormat(locale);
        const firstDayOfWeek = this.getFirstDayOfWeek();
        const dayNames = Array.from({length: 7}, (_, i) => {
            const dayIndex = (firstDayOfWeek + i) % 7;
            return this.i18nStore?.t(`calendar.daysShort.${dayIndex}`);
        });
        const today = this.displayZone.date(new Date());
        today.setHours(0,0,0,0);

        return html`
            <div class="month-view">
                <div class="month-header">
                    <div class="week-number-header" aria-hidden="true"></div>
                    ${dayNames.map(n => html`<div class="month-header-cell">${n}</div>`)}
                </div>
                <div class="month-grid">
                    ${grid.map((d, index) => {
                        const isOtherMonth = d.getMonth() !== this.date.getMonth();
                        const isToday = d.getTime() === today.getTime();
                        const dayEvents = this.getEventsForDate(d, true).concat(this.getEventsForDate(d, false));
                        const countId = `day-count-${d.getTime()}`;
                        return html`
                            ${index % 7 === 0 ? html`
                                <calendar-week-number .value=${weekNumber(d)} .i18nStore=${this.i18nStore}></calendar-week-number>
                            ` : nothing}
                            <div class="month-cell ${isOtherMonth ? 'other-month' : ''}"
                                @click=${this.createAllowed ? () => this.handleCellClick(d) : nothing}
                                @dragover=${(event: DragEvent) => enterEventDrop(event, 'day')}
                                @dragleave=${leaveEventDrop}
                                @drop=${(event: DragEvent) => dropEvent(event, d, 'day')}
                                style=${this.createAllowed ? 'cursor: pointer;' : nothing}>
                                <div class="month-cell-header">
                                    ${!this.compact && dayEvents.length > 4 ? html`
                                        <button type="button" class="more-events" @click=${(event: MouseEvent) => this.showDayEvents(event, d)}>
                                            ${this.i18nStore?.t('calendar.moreEvents', { count: dayEvents.length - 4 })}
                                        </button>
                                    ` : ''}
                                    ${this.createAllowed ? html`
                                        <button type="button" class="date-number ${isToday ? 'today' : ''}"
                                            aria-label=${this.i18nStore?.t('calendar.addEventOn', { date: dayLabel.format(d) })}
                                            @click=${(event: MouseEvent) => { event.stopPropagation(); this.handleCellClick(d); }}>
                                            ${d.getDate()}
                                        </button>
                                    ` : html`<span class="date-number ${isToday ? 'today' : ''}">${d.getDate()}</span>`}
                                </div>
                                ${this.compact && dayEvents.length > 0 ? html`
                                    <button type="button" class="day-count"
                                        aria-label=${this.i18nStore?.t('calendar.showEventsForDay', { date: dayLabel.format(d) })}
                                        aria-describedby=${countId}
                                        @click=${(event: MouseEvent) => this.showDayEvents(event, d)}
                                    ><span id=${countId}>${countLabel.format(dayEvents.length)}</span></button>
                                ` : ''}
                                ${this.compact ? '' : dayEvents.slice(0, 4).map(e => {
                                    const chip = html`
                                        <button type="button" slot=${e.task ? nothing : 'trigger'}
                                            @click=${e.task ? () => openTaskChip(this, e.task!) : nothing}
                                            class="event-chip ${isAllDayEvent(e) ? 'all-day' : ''} ${e.task ? 'task' : ''} ${e.status === 'declined' ? 'declined' : ''}"
                                            draggable=${canDragEvent(e) ? 'true' : 'false'}
                                            @dragstart=${(event: DragEvent) => startEventDrag(event, e, d)} @dragend=${stopEventDrag}
                                            ?data-push-updated=${e.pushUpdated}
                                            style=${e.task ? `border-color: ${e.color}` : e.color ? `background-color: ${e.color}; color: ${textOnCalendarColor(e.color)}` : ''}
                                            title="${e.summary || (this.i18nStore?.t('calendar.noTitle'))}">
                                            ${e.task ? renderIcon('checkCircle') : html`
                                                <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                            `}<bdi class="event-chip-title">${e.summary || (this.i18nStore?.t('calendar.noTitle'))}</bdi>
                                            ${!isAllDayEvent(e) ? html`
                                                <bdi class="event-chip-time">${clock.formatRange(
                                                    this.displayZone.parseEventTime(e.start, e.floating),
                                                    this.displayZone.parseEventTime(e.end, e.floating),
                                                )}</bdi>
                                            ` : ''}
                                        </button>`;
                                    return e.task ? html`
                                        <div class="task-chip" @click=${(ev: Event) => ev.stopPropagation()}>${chip}</div>
                                    ` : html`
                                        <alps-popup align="start" position="bottom" style="width: 100%; display: block;" @click=${(ev: Event) => ev.stopPropagation()}>
                                            ${chip}
                                            <calendar-event-preview .event=${e}></calendar-event-preview>
                                        </alps-popup>
                                    `;
                                })}
                            </div>
                        `;
                    })}
                </div>
            </div>
        `;
    }
}
