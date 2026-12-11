import { browserCalendarZone, calendarZoneContext, nextCalendarDay } from '../../../frontend/src/utils/calendar-zone';
import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { calendarRangeFilter } from './calendar-service';
import type { EventData } from './calendar-service';

@customElement('calendar-mini-month')
export class CalendarMiniMonth extends LitElement {
    @consume({ context: calendarZoneContext, subscribe: true })
    @state() private displayZone = browserCalendarZone;

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;
    @property({ type: Number }) year!: number;
    @property({ type: Number }) month!: number;
    @property({ type: Array }) events: EventData[] = [];
    @property({ type: Boolean }) showTitle = false;
    @property({ type: Number }) weekStart = 1;

    private getFirstDayOfWeek(): number {
        return this.weekStart ?? 1;
    }
    
    // An optional date to treat as the "current" selection
    @property({ type: Object }) currentDate?: Date;

    /** The day the arrow keys last moved to, or the one last picked, which
     * holds the month's one Tab stop while it is on the grid. */
    @state() private focusDay: Date | null = null;

    /** Whether one of the days had the focus when this update began. */
    private dayHadFocus = false;

    static styles = css`
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
        }

        .year-month-title {
            color: var(--error, #ef4444);
            font-size: var(--mini-month-title-size, 16px);
            font-weight: 500;
            margin-bottom: 12px;
        }

        /* Rows share the height the sidebar gives them; the year view sets
           them a size of their own. */
        .mini-grid {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            grid-template-rows: var(--mini-month-head-row, 1fr);
            grid-auto-rows: var(--mini-month-row, 1fr);
            gap: 2px;
            text-align: center;
            font-size: var(--mini-month-font-size, 12px);
            color: var(--text-secondary, #4b5563);
            flex: 1;
        }

        .mini-day-name {
            color: var(--text-muted, #6b7280);
            font-size: var(--mini-month-day-size, 11px);
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .mini-day {
            border-radius: var(--radius-sm, 4px);
            cursor: pointer;
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .day-num {
            position: relative;
            line-height: 1;
        }

        .mini-day.weekend {
            opacity: 0.65;
        }
        /* After the weekend's, which it overrides: a day of another month is
           the faintest, whichever day of the week it is. */
        .mini-day.other-month {
            opacity: 0.3;
        }

        .mini-day:hover {
            background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
        }

        .mini-day.today {
            background-color: var(--error, #ef4444);
            color: #ffffff;
        }

        .mini-day.has-event .day-num::after {
            content: '';
            position: absolute;
            bottom: -4px;
            left: 50%;
            transform: translateX(-50%);
            width: 4px;
            height: 4px;
            border-radius: var(--round-radius, 50%);
            background-color: var(--text-secondary, #4b5563);
        }
        .mini-day.today.has-event .day-num::after {
            background-color: #ffffff;
        }
        /* The mark that a day has events is drawn by its background alone,
           which forced colors repaint as the page: there it takes the text's
           system colour. */
        @media (forced-colors: active) {
            .mini-day.has-event .day-num::after,
            .mini-day.today.has-event .day-num::after {
                forced-color-adjust: none;
                background-color: CanvasText;
            }
            .mini-day.today {
                outline: 2px solid CanvasText;
                outline-offset: -2px;
            }
        }
    `;

    private getMonthGrid() {
        // Counted rather than walked, for the reason given in the month view's
        // getMonthGrid: a day cursor gains an hour at a midnight DST start and
        // then drops the month's last day and the today highlight.
        const firstDayOfWeek = this.getFirstDayOfWeek();
        const dayOfWeek = new Date(this.year, this.month, 1).getDay();
        const offset = (dayOfWeek - firstDayOfWeek + 7) % 7;
        const firstCell = 1 - offset;
        const daysInMonth = new Date(this.year, this.month + 1, 0).getDate();
        const cellCount = Math.ceil((daysInMonth + offset) / 7) * 7;

        const grid: Date[] = [];
        for (let i = 0; i < cellCount; i++) {
            grid.push(new Date(this.year, this.month, firstCell + i));
        }
        return grid;
    }

    private hasEventsForDate(date: Date) {
        return this.events?.some(calendarRangeFilter(date, nextCalendarDay(date), this.displayZone)) ?? false;
    }

    private handleDateClick(d: Date) {
        this.focusDay = d;
        this.dispatchEvent(new CustomEvent('date-selected', {
            detail: { date: d },
            bubbles: true,
            composed: true
        }));
    }

    /**
     * The day that is the month's one Tab stop: the one the arrow keys moved
     * to or the one last picked, else the day selected, else today, else the
     * 1st. Every day a Tab stop would be some forty in the sidebar, and some
     * five hundred in the year view, before the keyboard got past them.
     */
    private tabStop(grid: Date[]): Date {
        const onGrid = (d: Date | null | undefined) => !!d && grid.some(g => g.getTime() === d.getTime());
        if (onGrid(this.focusDay)) return this.focusDay!;
        const today = this.displayZone.date(new Date());
        today.setHours(0, 0, 0, 0);
        for (const d of [this.currentDate, today]) {
            if (d && d.getFullYear() === this.year && d.getMonth() === this.month) {
                return new Date(this.year, this.month, d.getDate());
            }
        }
        return new Date(this.year, this.month, 1);
    }

    /** A day answers Enter and Space as a button does, Space once while it
     * is held; the arrow keys move to the day before or after, or a week up
     * or down. */
    private handleDayKeyDown(e: KeyboardEvent, d: Date, grid: Date[]) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (e.key === ' ' && e.repeat) return;
            this.handleDateClick(d);
            return;
        }
        // A right-to-left week runs from right to left, so there the left
        // arrow is the next day.
        const forward = getComputedStyle(this).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
        const back = forward === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
        const step = e.key === back ? -1 : e.key === forward ? 1 : e.key === 'ArrowUp' ? -7 : e.key === 'ArrowDown' ? 7 : 0;
        if (!step) return;
        e.preventDefault();
        const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step);
        if (!grid.some(g => g.getTime() === next.getTime())) return;
        this.focusDay = next;
        void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.mini-day[tabindex="0"]')?.focus());
    }

    willUpdate(changed: PropertyValues<this>) {
        // Another month, or another day selected, puts the Tab stop on the day
        // selected again, not on the day the arrows last reached.
        const previous = changed.get('currentDate') as Date | undefined;
        if (changed.has('year') || changed.has('month')
            || (changed.has('currentDate') && previous?.getTime() !== this.currentDate?.getTime())) {
            this.focusDay = null;
        }
        this.dayHadFocus = !!(this.renderRoot as ShadowRoot | undefined)?.activeElement?.classList.contains('mini-day');
    }

    updated(changed: PropertyValues<this>) {
        // The days are drawn by position. When another month is shown, the day
        // that had the focus shows another date and is no Tab stop, or is gone
        // where the new month has fewer weeks. That happens when a day is
        // picked from the next or previous month's edge, and the view follows
        // it there: the focus goes to the Tab stop, which is that day.
        if (this.dayHadFocus && (changed.has('year') || changed.has('month'))) {
            this.renderRoot.querySelector<HTMLElement>('.mini-day[tabindex="0"]')?.focus();
        }
    }

    render() {
        const grid = this.getMonthGrid();
        const firstDayOfWeek = this.getFirstDayOfWeek();
        const dayNames = Array.from({length: 7}, (_, i) => {
            const dayIndex = (firstDayOfWeek + i) % 7;
            return this.i18nStore?.t(`calendar.daysNarrow.${dayIndex}`);
        });
        const today = this.displayZone.date(new Date());
        today.setHours(0,0,0,0);
        const tabStop = this.tabStop(grid).getTime();
        const fullDate = new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(), { dateStyle: 'full' });

        // Optional title if showTitle is true
        const monthName = this.i18nStore?.t(`calendar.months.${this.month}`);

        return html`
            ${this.showTitle ? html`<div class="year-month-title">${monthName}</div>` : ''}
            <div class="mini-grid">
                ${dayNames.map(n => html`<div class="mini-day-name">${n}</div>`)}
                ${grid.map(d => {
                    const isOtherMonth = d.getMonth() !== this.month;
                    const isToday = d.getTime() === today.getTime();
                    const hasEvent = this.hasEventsForDate(d);
                    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                    
                    return html`
                        <div 
                            class="mini-day ${isToday ? 'today' : ''} ${hasEvent ? 'has-event' : ''} ${isWeekend ? 'weekend' : ''} ${isOtherMonth ? 'other-month' : ''}"
                            role="button"
                            tabindex=${d.getTime() === tabStop ? '0' : '-1'}
                            aria-label=${fullDate.format(d)}
                            aria-current=${isToday ? 'date' : nothing}
                            @click=${() => this.handleDateClick(d)}
                            @keydown=${(e: KeyboardEvent) => this.handleDayKeyDown(e, d, grid)}
                        >
                            <span class="day-num">${d.getDate()}</span>
                        </div>
                    `;
                })}
            </div>
        `;
    }
}
