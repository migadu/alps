import { browserCalendarZone, calendarZoneContext } from '../../../frontend/src/utils/calendar-zone';
import { TimeFormatController } from '../../../frontend/src/utils/time-format-controller';
import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import type { TaskData } from './tasks-service';
import type { EventData } from './calendar-service';
import { eventDisplayDate, isAllDayEvent, openChip } from './calendar-service';
import { pushHighlightStyles } from './calendar-push-highlight';
import '../../../frontend/src/components/alps-color-dot';
import '../../../frontend/src/components/alps-round-checkbox';
import './calendar-event-state';
import { motionStyles } from '../../../frontend/src/utils/motion';

@customElement('calendar-list-view')
export class CalendarListView extends LitElement {
    private clock = new TimeFormatController(this);

    @consume({ context: calendarZoneContext, subscribe: true })
    @state() private displayZone = browserCalendarZone;

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;
    @property({ type: Array }) events: EventData[] = [];
    @property({ attribute: false }) emptyLabel?: string;

    @property({ attribute: false }) completingTask = '';
    @property({ type: Boolean }) editing = false;

    static styles = [motionStyles, css`
        :host {
            display: flex;
            flex-direction: column;
            width: 100%;
            height: 100%;
            overflow-y: auto;
            background-color: var(--bg-primary, #ffffff);
            padding: 16px;
            box-sizing: border-box;
        }

        .list-container {
            max-width: 800px;
            margin: 0 auto;
            width: 100%;
            padding: 0;
            list-style: none;
            container-type: inline-size;
        }

        .no-results {
            text-align: center;
            color: var(--text-muted, #6b7280);
            padding: 40px;
            font-size: 16px;
        }

        li {
            display: flex;
            align-items: center;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
        }

        .list-container:has(alps-round-checkbox) li {
            display: grid;
            grid-template-columns: 24px minmax(0, 1fr);
        }

        .event-item {
            grid-column: 2;
            display: flex;
            padding: 16px;
            border: 0;
            box-sizing: border-box;
            background: transparent;
            inline-size: 100%;
            color: inherit;
            font: inherit;
            text-align: start;
            cursor: pointer;
            transition: background-color 0.15s;
            align-items: flex-start;
            gap: 16px;
        }

        .event-item.completed .event-title bdi {
            color: var(--text-secondary, #4b5563);
            text-decoration: line-through;
        }

        /* An invitation the user declined stays in view, so it can be taken
           back, but reads as not happening. */
        .event-item.declined .event-title {
            opacity: 0.55;
            text-decoration: line-through;
        }

        .event-item:hover {
            background-color: var(--bg-tertiary, #f3f4f6);
        }

        .event-date {
            width: 100px;
            flex-shrink: 0;
            display: flex;
            flex-direction: column;
        }

        .date-day {
            font-size: 18px;
            font-weight: 600;
            color: var(--text-primary);
        }

        .date-month {
            font-size: 14px;
            color: var(--text-secondary);
        }

        .date-time {
            font-size: 12px;
            color: var(--text-muted);
            margin-top: 4px;
        }

        .event-details {
            flex: 1;
            min-width: 0;
        }

        .event-title {
            font-size: 16px;
            font-weight: 500;
            color: var(--text-primary);
            margin: 0 0 4px 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .event-location {
            font-size: 14px;
            color: var(--text-secondary);
            display: flex;
            align-items: center;
            gap: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        @container (max-width: 380px) {
            .event-item {
                gap: 12px;
                padding-block: 12px;
                padding-inline: 4px;
            }

            .event-date { inline-size: 4.5rem; }
            .event-title bdi { white-space: normal; overflow-wrap: anywhere; }
        }
    `, pushHighlightStyles];

    private taskCheckbox(task: TaskData) {
        const done = task.status === 'completed';
        const action = this.i18nStore?.t(done ? 'tasks.markNotDone' : 'tasks.markDone');
        return html`
            <alps-round-checkbox
                ?checked=${done}
                ?disabled=${task.readOnly || this.editing || !!this.completingTask}
                ?pending=${this.completingTask === task.path}
                label=${`${action} — ${task.title || this.i18nStore?.t('tasks.untitled')}`}
                @click=${() => this.dispatchEvent(new CustomEvent('toggle-complete', { detail: { task, done: !done } }))}
            ></alps-round-checkbox>
        `;
    }

    render() {
        if (this.events.length === 0) {
            return html`
                <div class="list-container">
                    <div class="no-results">${this.emptyLabel ?? this.i18nStore?.t('calendar.noResults')}</div>
                </div>
            `;
        }

        // Sort events chronologically
        const sortedEvents = this.events.map(event => {
            const allDay = isAllDayEvent(event);
            const instant = allDay ? eventDisplayDate(event.start, true) : this.displayZone.parseEventTime(event.start, event.floating);
            return { event, allDay, instant, date: allDay ? instant : this.displayZone.date(instant) };
        }).sort((a, b) => +a.date - +b.date || +a.instant - +b.instant);

        return html`
            <ol class="list-container" role="list">
                ${sortedEvents.map(({ event, allDay, instant, date: startDate }) => html`
                        <li>
                            ${event.task ? this.taskCheckbox(event.task) : nothing}
                            <button type="button" class="event-item ${event.status === 'declined' ? 'declined' : ''} ${event.task?.status === 'completed' ? 'completed' : ''}"
                                @click=${(click: Event) => openChip(this, event, click)}
                                ?data-push-updated=${event.pushUpdated}>
                                <span class="event-date">
                                    <span class="date-day">${startDate.getDate()}</span>
                                    <span class="date-month">${this.i18nStore?.t(`calendar.monthsShort.${startDate.getMonth()}`)} ${startDate.getFullYear()}</span>
                                    <span class="date-time">
                                        ${allDay ? this.i18nStore?.t('calendar.allDay') : instant.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: this.clock.hour12, timeZone: this.displayZone.name })}
                                    </span>
                                </span>
                                <span class="event-details">
                                    <span class="event-title">
                                        <alps-color-dot color=${event.color || '#2563eb'}></alps-color-dot>
                                        ${event.task ? nothing : html`<calendar-event-state .event=${event} .i18nStore=${this.i18nStore}></calendar-event-state>`}
                                        <bdi>${event.summary || (this.i18nStore?.t('calendar.noTitle'))}</bdi>
                                    </span>
                                    ${event.location ? html`
                                        <span class="event-location">
                                            📍 ${event.location}
                                        </span>
                                    ` : ''}
                                </span>
                            </button>
                        </li>
                `)}
            </ol>
        `;
    }
}
