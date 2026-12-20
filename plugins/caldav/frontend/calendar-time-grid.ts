import { calendarDragStyles, canDragEvent, dropEvent, enterEventDrop, leaveEventDrop, startEventDrag, stopEventDrag } from './calendar-drag';
import { browserCalendarZone, calendarZoneContext, nextCalendarDay, type CalendarZone } from '../../../frontend/src/utils/calendar-zone';
import { TimeFormatController } from '../../../frontend/src/utils/time-format-controller';
import { renderIcon } from '../../../frontend/src/utils/ui';
import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { CalendarCreation, EventData } from './calendar-service';
import { calendarRangeFilter, isAllDayEvent, openChip, textOnCalendarColor } from './calendar-service';
import { pushHighlightStyles } from './calendar-push-highlight';
import '../../../frontend/src/components/alps-icon-btn';
import './calendar-week-number';
import './calendar-event-state';

import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { motionStyles } from '../../../frontend/src/utils/motion';

function timedEventBounds(event: EventData, dayStart: Date, dayEnd: Date, zone: CalendarZone) {
    const start = zone.parseEventTime(event.start, event.floating);
    const end = zone.parseEventTime(event.end, event.floating);
    const renderStart = start < dayStart ? dayStart : start;
    const renderEnd = end > dayEnd ? dayEnd : end;
    const endOfGrid = 24 * 48;

    // Both ends follow the wall clock on the grid, including a skipped hour.
    // An event continuing from another day reaches the corresponding edge.
    const y = (date: Date) => zone.minutes(date) / 60 * 48;
    const top = start <= dayStart ? 0 : y(renderStart);
    const bottom = end >= dayEnd ? endOfGrid : y(renderEnd);
    // An event can end at an earlier wall time inside an hour that repeats.
    const height = bottom <= top && renderEnd > renderStart
        ? (renderEnd.getTime() - renderStart.getTime()) / 3_600_000 * 48
        : bottom - top;
    return { event, start, end, top, height: Math.min(Math.max(height, 20), endOfGrid - top) };
}

function layoutTimedEvents(events: EventData[], dayStart: Date, dayEnd: Date, zone: CalendarZone) {
    type PositionedEvent = ReturnType<typeof timedEventBounds> & { column: number };
    type Group = { bottom: number; columnEnds: number[]; events: PositionedEvent[] };
    const groups: Group[] = [];
    let group: Group | undefined;
    const bounds = events.map(event => timedEventBounds(event, dayStart, dayEnd, zone))
        .sort((a, b) => a.top - b.top || b.height - a.height);

    for (const event of bounds) {
        // Use the displayed boxes. A short event's minimum height and repeated
        // wall times can make boxes overlap even when the actual times don't.
        if (!group || event.top >= group.bottom) {
            group = { bottom: 0, columnEnds: [], events: [] };
            groups.push(group);
        }
        const freeColumn = group.columnEnds.findIndex(bottom => bottom <= event.top);
        const column = freeColumn === -1 ? group.columnEnds.length : freeColumn;
        const bottom = event.top + event.height;
        group.columnEnds[column] = bottom;
        group.bottom = Math.max(group.bottom, bottom);
        group.events.push({ ...event, column });
    }

    return groups.flatMap(({ columnEnds, events }) =>
        events.map(event => ({ ...event, columns: columnEnds.length })));
}

@customElement('calendar-time-grid')
export class CalendarTimeGrid extends LitElement {
    private clock = new TimeFormatController(this);

    @consume({ context: calendarZoneContext, subscribe: true })
    @state() private displayZone = browserCalendarZone;

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;
    @property({ type: Array }) days: Date[] = [];
    @property({ type: Number }) weekNumber?: number;
    @property({ type: Array }) events: EventData[] = [];
    @property({ attribute: false }) createAllowed: CalendarCreation = 'event';
    @state() private scrolled = false;
    @state() private keyboardSlot?: { day: number; hour: number };
    /** The clock behind the now-line. It also decides which column is today,
     *  so the line cannot sit in a column the header no longer marks. */
    @state() private now = new Date();

    private nowTimer?: number;

    connectedCallback() {
        super.connectedCallback();
        this.now = new Date();
        this.nowTimer = window.setInterval(() => { this.now = new Date(); }, 60_000);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (this.nowTimer !== undefined) {
            clearInterval(this.nowTimer);
            this.nowTimer = undefined;
        }
    }

    static styles = [motionStyles, calendarDragStyles, css`
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
            width: 100%;
            background-color: var(--bg-primary, #ffffff);
        }

        .time-grid-container {
            display: flex;
            flex-direction: column;
            height: 100%;
        }

        .header-wrapper {
            position: sticky;
            top: 0;
            z-index: 10;
            background: var(--bg-primary, #ffffff);
            transition: box-shadow 0.2s ease;
        }

        .header-wrapper.scrolled {
            box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
        }

        .time-grid-header {
            display: flex;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            background: var(--bg-primary, #ffffff);
        }

        .time-axis-spacer {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 60px;
            flex-shrink: 0;
            box-sizing: border-box;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }

        .time-grid-days {
            flex: 1;
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
        }

        .time-grid-day-header {
            padding: 8px;
            text-align: center;
            box-sizing: border-box;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
        }
        .time-grid-day-header:last-child { border-inline-end: none; }

        .time-grid-day-name {
            font-size: 11px;
            font-weight: 500;
            color: var(--text-secondary, #4b5563);
            text-transform: uppercase;
        }
        .time-grid-day-number {
            font-size: 20px;
            font-weight: 400;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: var(--round-radius, 50%);
            color: var(--text-primary, #111827);
        }
        .time-grid-day-number.today {
            background-color: var(--error, #ef4444);
            color: #ffffff;
        }
        @media (forced-colors: active) {
            .time-grid-day-number.today {
                outline: 2px solid CanvasText;
                outline-offset: -2px;
            }
        }

        .all-day-row {
            display: flex;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            min-height: 24px;
            background: var(--bg-primary, #ffffff);
        }

        .all-day-label {
            width: 60px;
            flex-shrink: 0;
            font-size: 11px;
            color: var(--text-muted, #6b7280);
            padding: 4px 8px;
            box-sizing: border-box;
            text-align: end;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }

        .all-day-content {
            flex: 1;
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
        }
        .all-day-cell {
            position: relative;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            padding: 2px;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .all-day-cell:last-child { border-inline-end: none; }
        .all-day-cell.creatable, .time-column.creatable { cursor: pointer; }
        .all-day-create {
            position: absolute;
            inset: 0;
        }

        .time-grid-scroll {
            flex: 1;
            overflow-y: auto;
            overflow-x: hidden;
            position: relative;
        }

        .time-grid-body {
            display: flex;
            position: relative;
            min-height: 1152px; /* 24 hours * 48px */
            padding-top: 12px;
            padding-bottom: 24px;
        }

        .time-axis {
            width: 60px;
            flex-shrink: 0;
            box-sizing: border-box;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            position: relative;
        }

        /* --hour is the label's hour of the day, 48px apart. */
        .time-label {
            position: absolute;
            top: calc(var(--hour) * 48px);
            inset-inline-end: 8px;
            font-size: 11px;
            color: var(--text-muted, #6b7280);
            transform: translateY(-50%);
        }

        .time-grid-columns {
            flex: 1;
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
            position: relative;
            background-image: linear-gradient(to bottom, var(--border-color, #e5e7eb) 1px, transparent 1px);
            background-size: 100% 48px; /* 48px per hour */
        }

        .time-column {
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            position: relative;
        }
        .time-column:last-child { border-inline-end: none; }

        /* The timed grid provides keyboard targets on the same hour lines.
           The pointer continues to hit the existing columns and event blocks. */
        .time-slot-grid {
            position: absolute;
            inset: 0;
            z-index: 4;
            pointer-events: none;
        }
        .time-slot-row {
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
            block-size: 48px;
        }
        .time-slot-button, .all-day-create {
            display: block;
            inline-size: 100%;
            block-size: 100%;
            background: transparent;
            border: 0;
            pointer-events: none;
        }
        .time-slot-button:focus-visible, .all-day-create:focus-visible {
            outline: 2px solid var(--text-primary, #111827);
            outline-offset: -2px;
        }

        /* Where an event sits in its day: its hours, and its share of the
           column beside the events it overlaps. */
        .time-event-place {
            position: absolute;
            top: var(--event-top);
            height: var(--event-height);
            inset-inline-start: var(--event-start);
            inline-size: var(--event-width);
            padding-inline: min(2px, calc(var(--event-width) / 4));
            box-sizing: border-box;
            display: block;
            z-index: 5;
        }
        .time-event, .event-chip {
            border: 0;
            font-family: inherit;
            text-align: start;
        }
        .event-chip {
            display: block;
        }
        .time-event:focus-visible, .event-chip:focus-visible {
            outline: 2px solid currentColor;
            outline-offset: -2px;
        }
        .time-event {
            position: relative;
            display: flex;
            align-items: baseline;
            gap: 4px;
            width: 100%;
            height: 100%;
            background-color: var(--event-color, rgba(37, 99, 235, 0.9));
            border-color: var(--event-color, currentColor);
            color: var(--event-text, #ffffff);
            border-radius: var(--radius-sm, 4px);
            padding: 4px 6px;
            font-size: 11px;
            overflow: hidden;
            box-shadow: var(--lift-shadow, 0 1px 3px rgba(0,0,0,0.1));
            cursor: pointer;
            box-sizing: border-box;
        }
        .time-event:hover {
            background-color: var(--event-color, var(--accent-fill, #2563eb));
        }
        .time-event-title {
            flex: 1;
            display: block;
            font-weight: 500;
            margin-bottom: 2px;
        }
        .time-event-hours {
            max-inline-size: 65%;
        }
        .time-event-title, .time-event-hours {
            min-inline-size: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        /* --event-color and --event-text: the calendar's colour, and the text
           that reads on it. A task's chip takes only the outline. */
        .event-chip {
            inline-size: 100%;
            background-color: var(--event-color, #f59e0b);
            color: var(--event-text, #ffffff);
            font-size: 11px;
            padding: 2px 6px;
            border-radius: var(--radius-sm, 4px);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            box-shadow: var(--lift-shadow, 0 1px 2px rgba(0,0,0,0.1));
            opacity: 0.9;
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
        /* A task's chip: outlined in its calendar's colour, marked with a check,
           so it does not read as an all-day event. Doubled to outrank the
           all-day chip's own background. */
        .event-chip.event-chip.task {
            display: flex;
            align-items: center;
            gap: 4px;
            background-color: var(--bg-primary, #ffffff);
            color: var(--text-primary, #111827);
            border: 1px solid var(--event-color, currentColor);
            border-inline-start-width: 3px;
            box-shadow: none;
        }
        .event-chip.task svg {
            flex-shrink: 0;
            width: 12px;
            height: 12px;
            fill: currentColor;
        }

        .now-line {
            position: absolute;
            top: var(--now-top);
            left: 0;
            right: 0;
            border-top: 2px solid var(--error, #ef4444);
            /* Above the event popups (z-index 5), so an event cannot bury it. */
            z-index: 6;
            pointer-events: none;
        }
        .now-line::before {
            content: '';
            position: absolute;
            inset-inline-start: 0;
            /* The padding box starts below the 2px border, so -5px centers the
               8px dot on the line. */
            top: -5px;
            width: 8px;
            height: 8px;
            border-radius: var(--round-radius, 50%);
            background-color: var(--error, #ef4444);
        }
    `, pushHighlightStyles];

    private getEventsForDate(date: Date, includeAllDay: boolean) {
        const overlaps = calendarRangeFilter(date, nextCalendarDay(date), this.displayZone);
        return this.events?.filter(event => isAllDayEvent(event) === includeAllDay && overlaps(event)) ?? [];
    }

    private pointerMinutes(event: DragEvent): number {
        const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
        return (event.clientY - bounds.top) * 60 / 48;
    }

    private handleColumnClick(e: MouseEvent, date: Date) {
        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        const y = e.clientY - rect.top;
        this.createTimedEvent(date, Math.floor(y / 48));
    }

    private createTimedEvent(date: Date, hour: number) {
        this.dispatchEvent(new CustomEvent('create-event', {
            // Keep the civil hour so the editor can reject a skipped or repeated slot.
            detail: { date, hour: Math.max(0, Math.min(23, hour)), allDay: false },
            bubbles: true,
            composed: true
        }));
    }

    private handleAllDayCellClick(date: Date) {
        const newDate = new Date(date);
        newDate.setHours(0, 0, 0, 0);

        this.dispatchEvent(new CustomEvent('create-event', {
            detail: { date: newDate, allDay: true },
            bubbles: true,
            composed: true
        }));
    }

    private handleSlotKey(event: KeyboardEvent, day: number, hour: number) {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const inline = getComputedStyle(this).direction === 'rtl' ? -1 : 1;
        switch (event.key) {
            case 'ArrowLeft': day -= inline; break;
            case 'ArrowRight': day += inline; break;
            case 'ArrowUp': hour--; break;
            case 'ArrowDown': hour++; break;
            default: return;
        }

        const next = this.renderRoot.querySelector<HTMLButtonElement>(`button[data-slot="${day}-${hour}"]`);
        if (!next || next.getClientRects().length === 0) return;
        event.preventDefault();
        this.keyboardSlot = { day, hour };
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        // The sticky date and all-day header may cover a slot the browser
        // otherwise considers in view.
        const scroller = this.renderRoot.querySelector<HTMLElement>('.time-grid-scroll')!;
        const header = this.renderRoot.querySelector<HTMLElement>('.header-wrapper')!;
        const hidden = header.getBoundingClientRect().bottom - next.getBoundingClientRect().top;
        if (hidden > 0) scroller.scrollTop -= hidden;
    }




    private handleScroll(e: Event) {
        const target = e.target as HTMLElement;
        this.scrolled = target.scrollTop > 0;
    }

    protected updated(changed: PropertyValues<this>) {
        if (!changed.has('days') || !this.days.length) return;
        const previous = changed.get('days');
        if (previous?.length === this.days.length &&
            this.days.every((day, i) => day.toDateString() === previous[i].toDateString())) return;

        // The day and week views reuse the same scroll container on navigation.
        // Position it once per date range, leaving minutes and data refreshes
        // free to update without moving someone who has scrolled elsewhere.
        const scroll = this.renderRoot.querySelector<HTMLElement>('.time-grid-scroll');
        const line = this.renderRoot.querySelector<HTMLElement>('.now-line');
        if (scroll) scroll.scrollTop = line ? Math.max(0, line.offsetTop - 2 * 48) : 0;
    }

    render() {
        const hours = Array.from({length: 24}, (_, i) => i);
        const locale = this.i18nStore?.getIntlLanguage?.();
        const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
        const timeOptions: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: this.clock.hour12 };
        const clock = new Intl.DateTimeFormat(locale, { ...timeOptions, timeZone: this.displayZone.name });
        const axisClock = new Intl.DateTimeFormat(locale, { ...timeOptions, timeZone: 'UTC' });
        const dateLabels = this.days.map(date => fullDate.format(date));
        const hourLabels = hours.map(hour => axisClock.format(new Date(Date.UTC(2000, 0, 1, hour))));
        const today = this.displayZone.date(new Date(this.now));
        today.setHours(0,0,0,0);
        const todayColumn = this.days.findIndex(date => date.toDateString() === today.toDateString());
        const rawTabStop = this.keyboardSlot ?? { day: Math.max(todayColumn, 0), hour: todayColumn === -1 ? 0 : Math.floor(this.displayZone.minutes(this.now) / 60) };
        const tabStop = { day: Math.min(rawTabStop.day, Math.max(this.days.length - 1, 0)), hour: rawTabStop.hour };

        return html`
            <div class="time-grid-container">
                <div class="time-grid-scroll" @scroll=${this.handleScroll}>
                    <div class="header-wrapper ${this.scrolled ? 'scrolled' : ''}">
                        <div class="time-grid-header">
                            <div class="time-axis-spacer">
                                ${this.weekNumber !== undefined ? html`
                                    <calendar-week-number .value=${this.weekNumber} .i18nStore=${this.i18nStore}></calendar-week-number>
                                ` : nothing}
                            </div>
                            <div class="time-grid-days">
                                ${this.days.map(d => {
                                    const isToday = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
                                    return html`
                                        <div class="time-grid-day-header">
                                            <span class="time-grid-day-name">${this.i18nStore?.t(`calendar.daysShort.${d.getDay()}`)}</span>
                                            <span class="time-grid-day-number ${isToday ? 'today' : ''}">${d.getDate()}</span>
                                        </div>
                                    `;
                                })}
                            </div>
                        </div>

                        <div class="all-day-row">
                            <div class="all-day-label">${this.i18nStore?.t('calendar.allDay')?.toLowerCase()}</div>
                            <div class="all-day-content">
                                ${this.days.map((d, day) => {
                                    const allDayEvents = this.getEventsForDate(d, true);
                                    return html`
                                        <div class="all-day-cell ${this.createAllowed ? 'creatable' : ''}"
                                            @click=${this.createAllowed ? () => this.handleAllDayCellClick(d) : nothing}
                                            @dragover=${(event: DragEvent) => enterEventDrop(event, 'all-day')}
                                            @dragleave=${leaveEventDrop}
                                            @drop=${(event: DragEvent) => dropEvent(event, d, 'all-day')}>
                                            ${this.createAllowed ? html`
                                                <button type="button" class="all-day-create"
                                                    aria-description=${this.createAllowed === 'both' ? this.i18nStore?.t('tasks.addTask') : nothing}
                                                    aria-label=${this.createAllowed === 'task'
                                                        ? [this.i18nStore?.t('tasks.addTask'), dateLabels[day]].join(' ')
                                                        : this.i18nStore?.t('calendar.addEventOn', { date: dateLabels[day] })}
                                                    @click=${(event: MouseEvent) => { event.stopPropagation(); this.handleAllDayCellClick(d); }}></button>
                                            ` : nothing}
                                            ${allDayEvents.map(e => html`
                                                    <button type="button"
                                                        @click=${(event: Event) => openChip(this, e, event)}
                                                        class="event-chip ${e.task ? 'task' : ''} ${e.status === 'declined' ? 'declined' : ''}"
                                                        draggable=${canDragEvent(e) ? 'true' : 'false'}
                                                        @dragstart=${(event: DragEvent) => startEventDrag(event, e, d)} @dragend=${stopEventDrag}
                                                        ?data-push-updated=${e.pushUpdated}
                                                        style=${e.color ? `--event-color: ${e.color}; --event-text: ${textOnCalendarColor(e.color)}` : nothing}
                                                        title="${e.summary || (this.i18nStore?.t('calendar.noTitle'))}">
                                                        ${e.task ? renderIcon('checkCircle') : html`
                                                            <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                        `}<bdi>${e.summary || (this.i18nStore?.t('calendar.noTitle'))}</bdi>
                                                    </button>
                                            `)}
                                        </div>
                                    `;
                                })}
                            </div>
                        </div>
                    </div>

                    <div class="time-grid-body">
                        <div class="time-axis">
                            ${hours.map(h => html`
                                <div class="time-label" style="--hour: ${h}">${hourLabels[h]}</div>
                            `)}
                        </div>
                        <div class="time-grid-columns">
                            ${this.createAllowed ? html`<div class="time-slot-grid" role="grid" aria-label=${this.i18nStore?.t(this.createAllowed === 'task' ? 'tasks.addTask' : 'calendar.addEvent')}>
                                ${hours.map(hour => html`
                                    <div class="time-slot-row" role="row">
                                        ${this.days.map((date, day) => html`
                                            <div role="gridcell">
                                                <button type="button" class="time-slot-button"
                                                    data-slot="${day}-${hour}"
                                                    tabindex=${day === tabStop.day && hour === tabStop.hour ? 0 : -1}
                                                    aria-description=${this.createAllowed === 'both' ? this.i18nStore?.t('tasks.addTask') : nothing}
                                                    aria-label=${this.createAllowed === 'task'
                                                        ? [this.i18nStore?.t('tasks.addTask'), dateLabels[day], hourLabels[hour]].join(' ')
                                                        : this.i18nStore?.t('calendar.addEventAt', { date: dateLabels[day], time: hourLabels[hour] })}
                                                    @keydown=${(event: KeyboardEvent) => this.handleSlotKey(event, day, hour)}
                                                    @click=${() => this.createTimedEvent(date, hour)}></button>
                                            </div>
                                        `)}
                                    </div>
                                `)}
                            </div>` : nothing}
                            ${this.days.map(d => {
                                const timedEvents = this.getEventsForDate(d, false);
                                const dayStart = this.displayZone.startOfDay(d);
                                const dayEnd = this.displayZone.startOfDay(nextCalendarDay(d));
                                const isToday = d.toDateString() === today.toDateString();

                                return html`
                                    <div class="time-column ${this.createAllowed ? 'creatable' : ''}"
                                        @click=${this.createAllowed ? (e: MouseEvent) => this.handleColumnClick(e, d) : nothing}
                                        @dragover=${(event: DragEvent) => enterEventDrop(event, 'timed')}
                                        @dragleave=${leaveEventDrop}
                                        @drop=${(event: DragEvent) => dropEvent(event, d, 'timed', this.pointerMinutes(event))}>
                                        ${isToday ? html`
                                            <div class="now-line" style="--now-top: ${this.displayZone.minutes(this.now) / 60 * 48}px"></div>
                                        ` : ''}
                                        ${layoutTimedEvents(timedEvents, dayStart, dayEnd, this.displayZone).map(({ event: e, start, end, top, height, column, columns }) => html`
                                                <div class="time-event-place"
                                                    style="--event-top: ${top}px; --event-height: ${height}px; --event-start: ${column * 100 / columns}%; --event-width: ${100 / columns}%;">
                                                    <button type="button"
                                                        class="time-event ${e.status === 'declined' ? 'declined' : ''}"
                                                        @click=${(event: Event) => openChip(this, e, event)}
                                                        draggable=${canDragEvent(e) ? 'true' : 'false'}
                                                        @dragstart=${(event: DragEvent) => startEventDrag(event, e, d, this.pointerMinutes(event))}
                                                        @dragend=${stopEventDrag}
                                                        ?data-push-updated=${e.pushUpdated}
                                                        style=${e.color ? `--event-color: ${e.color}; --event-text: ${textOnCalendarColor(e.color)}` : nothing}
                                                        title="${e.summary || (this.i18nStore?.t('calendar.noTitle'))}">
                                                        <span class="time-event-title">
                                                            <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                            <bdi>${e.summary || (this.i18nStore?.t('calendar.noTitle'))}</bdi>
                                                        </span>
                                                        <bdi class="time-event-hours">${end >= start ? clock.formatRange(start, end) : clock.format(start)}</bdi>
                                                    </button>
                                                </div>
                                            `)}
                                    </div>
                                `;
                            })}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
}
