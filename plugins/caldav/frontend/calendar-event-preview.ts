import { browserCalendarZone, calendarZoneContext } from '../../../frontend/src/utils/calendar-zone';
import { TimeFormatController } from '../../../frontend/src/utils/time-format-controller';
import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { EventData } from './calendar-service';
import '../../../frontend/src/components/alps-icon-btn';
import type { AlpsPopup } from '../../../frontend/src/components/alps-popup';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { EVENT_CLASSIFICATIONS, isAllDayEvent, meetingWebHref } from './calendar-service';
import { dueOf, type TaskData } from './tasks-service';
import { statusKey } from './invitation-service';
import './calendar-event-state';
import '../../../frontend/src/components/alps-button';
import { isolatedCaption, stripBidiControls } from '../../../frontend/src/utils/bidi';
import { pageHash } from '../../../frontend/src/utils/settings-history';
import { eventLinkHash, linkToEvent } from './event-links';

function schedulingStatusLabel(code: string): string | undefined {
    switch (code) {
        case '1.0': return 'invitations.schedulePending';
        case '1.1': return 'invitations.scheduleSent';
        case '1.2': return 'invitations.scheduleDelivered';
    }
    if (code.startsWith('2.')) return 'invitations.scheduleProcessed';
    if (/^[345]\./.test(code)) return 'invitations.scheduleError';
    return undefined;
}

@customElement('calendar-event-preview')
export class CalendarEventPreview extends LitElement {
    private clock = new TimeFormatController(this);

    @consume({ context: calendarZoneContext, subscribe: true })
    @state() private displayZone = browserCalendarZone;

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;
    @property({ type: Object }) event!: EventData;
    @property({ type: Boolean }) showActions = true;

    static styles = css`
        :host {
            display: block;
            padding: 12px;
            min-width: 280px;
            max-width: 320px;
            white-space: normal;
            cursor: default;
            box-sizing: border-box;
            background: var(--bg-primary, #ffffff);
            border-radius: 8px;
        }

        .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            padding: 4px 4px 12px 4px;
        }

        .title-container {
            display: flex;
            gap: 12px;
            align-items: flex-start;
        }

        /* The event's calendar, by its colour. Drawn by its background
           alone, which forced colors repaint as the page: kept. */
        .color-dot {
            width: 12px;
            height: 12px;
            border-radius: 50%;
            margin-top: 5px;
            flex-shrink: 0;
            forced-color-adjust: none;
        }

        .title {
            margin: 0;
            font-size: 16px;
            font-weight: 600;
            color: var(--text-primary, #111827);
            word-break: break-word;
            line-height: 1.4;
        }

        .edit-btn {
            color: var(--text-secondary, #6b7280);
            margin-inline-start: 12px;
            flex-shrink: 0;
        }

        .card {
            background: var(--bg-secondary, #f3f4f6);
            border-radius: 8px;
            padding: 12px;
            margin-bottom: 8px;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        .card:last-child {
            margin-bottom: 0;
        }

        .card-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 13px;
            font-weight: 500;
            color: var(--text-primary, #111827);
        }

        .card-row svg {
            width: 18px;
            height: 18px;
            fill: currentColor;
            color: var(--text-muted, #9ca3af);
        }

        .card-text {
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
            margin-inline-start: 22px;
            line-height: 1.4;
        }

        .card-label {
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: var(--text-muted, #9ca3af);
            margin-bottom: 2px;
        }

        .description-text {
            font-size: 13px;
            color: var(--text-primary, #111827);
            white-space: pre-wrap;
            line-height: 1.5;
        }

        .event-links a {
            color: var(--accent-color, #005a9e);
            align-self: flex-start;
            font-size: 13px;
        }

        .conference-link {
            font-weight: 600;
        }

        .date-primary {
            font-size: 14px;
            font-weight: 500;
            color: var(--text-primary, #111827);
        }

        .date-secondary {
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
        }

        .people {
            list-style: none;
            margin: 0;
            padding: 0;
            font-size: 13px;
            color: var(--text-primary, #111827);
        }

        .people li {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            line-height: 1.6;
        }

        .person {
            min-inline-size: 0;
            overflow-wrap: anywhere;
        }

        .scheduling-status {
            display: flex;
            flex-wrap: wrap;
            column-gap: 4px;
            margin-block-end: 4px;
            color: var(--text-secondary, #4b5563);
            font-size: 12px;
        }

        .people .status {
            color: var(--text-muted, #9ca3af);
            white-space: nowrap;
        }

        .guest-resend {
            display: block;
            border: 0;
            border-radius: 2px;
            padding: 2px 0;
            background: transparent;
            color: var(--accent-color, #005a9e);
            font: inherit;
            text-align: start;
            text-decoration: underline;
            cursor: pointer;
        }

        .answers {
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
            margin-top: 4px;
        }

        .answers alps-button {
            --btn-padding: 4px 10px;
            --btn-font-size: 12px;
        }
    `;

    private formatEventDate(event: EventData) {
        const dateStr = event.start;
        const isAllDay = isAllDayEvent(event);
        let d: Date;
        if (isAllDay) {
            d = new Date(dateStr.split('T')[0] + 'T00:00:00');
        } else {
            d = this.displayZone.date(this.displayZone.parseEventTime(dateStr, event.floating));
        }
        return `${this.i18nStore?.t(`calendar.days.${d.getDay()}`)}, ${this.i18nStore?.t(`calendar.monthsShort.${d.getMonth()}`)} ${d.getDate()}, ${d.getFullYear()}`;
    }

    private formatEventTimeRange(event: EventData) {
        const s = this.displayZone.parseEventTime(event.start, event.floating);
        const e = this.displayZone.parseEventTime(event.end, event.floating);
        const isAllDay = isAllDayEvent(event);
        if (isAllDay) return this.i18nStore?.t('calendar.allDay');
        
        const timeOptions: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: this.clock.hour12, timeZone: this.displayZone.name };
        const endDate = this.displayZone.date(e);
        if (this.displayZone.date(s).toDateString() === endDate.toDateString()) {
            return `${s.toLocaleTimeString(undefined, timeOptions)} - ${e.toLocaleTimeString(undefined, timeOptions)}`;
        }
        return `${s.toLocaleTimeString(undefined, timeOptions)} - ${this.i18nStore?.t(`calendar.monthsShort.${endDate.getMonth()}`)} ${endDate.getDate()} ${e.toLocaleTimeString(undefined, timeOptions)}`;
    }

    private handleEdit(ev: Event) {
        ev.stopPropagation();
        const popup = this.closest('alps-popup') as any;
        if (popup) popup.close();
        
        setTimeout(() => {
            this.dispatchEvent(new CustomEvent('edit-event', {
                detail: { event: this.event },
                bubbles: true,
                composed: true
            }));
        }, 10);
    }

    private handleDelete(ev: Event) {
        ev.stopPropagation();
        const popup = this.closest('alps-popup') as any;
        if (popup) popup.close();
        
        setTimeout(() => {
            this.dispatchEvent(new CustomEvent('delete-event', {
                detail: { event: this.event },
                bubbles: true,
                composed: true
            }));
        }, 10);
    }

    private handleMove(ev: Event) {
        ev.stopPropagation();
        const popup = this.closest('alps-popup') as AlpsPopup | null;
        popup?.close();
        this.dispatchEvent(new CustomEvent('move-event', {
            detail: { event: this.event },
            bubbles: true,
            composed: true,
        }));
    }

    /** Ticks off the task a chip stands for; the calendar page does the writing. */
    private handleComplete(ev: Event) {
        ev.stopPropagation();
        const popup = this.closest('alps-popup') as any;
        if (popup) popup.close();

        setTimeout(() => {
            this.dispatchEvent(new CustomEvent('complete-task', {
                detail: { task: this.event.task },
                bubbles: true,
                composed: true
            }));
        }, 10);
    }

    /** Answers an invitation the calendar holds; the calendar page does the writing. */
    private handleRespond(ev: Event, status: string) {
        ev.stopPropagation();
        const popup = this.closest('alps-popup') as any;
        if (popup) popup.close();

        setTimeout(() => {
            this.dispatchEvent(new CustomEvent('respond-event', {
                detail: { event: this.event, status },
                bubbles: true,
                composed: true
            }));
        }, 10);
    }

    private handleResend(ev: Event, recipient: string) {
        ev.stopPropagation();
        this.dispatchEvent(new CustomEvent('resend-invitation', {
            detail: { event: this.event, recipient },
            bubbles: true,
            composed: true,
        }));
        this.closest<HTMLElement & { close(): void }>('alps-popup')?.close();
    }

    /** An invitation can be answered from an occurrence still to come. */
    private answerable(e: EventData): boolean {
        return this.showActions && !e.readOnly && !e.ended && new Date(e.end) > new Date();
    }

    /** Who a meeting involves, and the user's own answer when they are invited. */
    private renderMeeting(e: EventData) {
        if (!e.organizer && !e.attendees?.length) return '';
        const t = (key: string) => this.i18nStore?.t(key);
        // An iCalendar CN is the organizer's text, and isolated so an override
        // in it cannot reverse the answer shown after it.
        const name = (p: { name?: string; email: string }) => isolatedCaption(p.name, p.email);
        const answer = (status: string, label: string) => html`
            <alps-button
                class="answer-${status}"
                variant=${e.status === status ? 'primary' : 'normal'}
                aria-pressed=${e.status === status ? 'true' : 'false'}
                @click=${(ev: Event) => this.handleRespond(ev, status)}
            >${t(label)}</alps-button>
        `;
        return html`
            <div class="card meeting">
                ${e.organizer ? html`
                    <div class="card-label">${t('invitations.organizer')}</div>
                    <div class="description-text">${name(e.organizer)}</div>
                ` : ''}
                ${e.attendees?.length ? html`
                    <div class="card-label">${t('invitations.guests')}</div>
                    <ul class="people">
                        ${e.attendees.map(a => html`<li>
                            <div class="person">
                                <span>${name(a)}</span>
                                ${a.schedulingStatuses?.length ? html`<div class="scheduling-status">
                                    <span>${t('invitations.schedulingStatus')}</span>
                                    ${a.schedulingStatuses.map(code => {
                                        const key = schedulingStatusLabel(code);
                                        return key ? html`<span>${t(key)} <bdi>(${code})</bdi></span>` : html`<bdi>${code}</bdi>`;
                                    })}
                                </div>` : ''}
                                ${a.canResend && e.role === 'organizer' && this.answerable(e) ? html`
                                    <button type="button" class="guest-resend"
                                        aria-label=${this.i18nStore?.t('invitations.resendTo', { recipient: stripBidiControls(a.email) })}
                                        @click=${(event: Event) => this.handleResend(event, a.email)}>
                                        ${t('invitations.resend')}
                                    </button>
                                ` : ''}
                            </div>
                            <span class="status">${t(`invitations.statuses.${statusKey(a.status)}`)}</span>
                        </li>`)}
                    </ul>
                ` : ''}
                ${e.role === 'attendee' ? html`
                    <div class="card-label">${t('invitations.yourAnswer')}</div>
                    ${this.answerable(e) ? html`
                        <div class="answers">
                            ${answer('accepted', 'invitations.accept')}
                            ${answer('tentative', 'invitations.maybe')}
                            ${answer('declined', 'invitations.decline')}
                        </div>
                    ` : html`<div class="description-text answer-status">${t(`invitations.statuses.${statusKey(e.status)}`)}</div>`}
                ` : ''}
            </div>
        `;
    }

    private renderTask(task: TaskData) {
        const e = this.event;
        const due = dueOf(task);
        return html`
            <div class="header">
                <div class="title-container">
                    <div class="color-dot" style="background-color: ${e.color || 'var(--accent-color, #2563eb)'}"></div>
                    <h3 class="title"><bdi>${task.title || (this.i18nStore?.t('tasks.untitled'))}</bdi></h3>
                </div>
                ${task.readOnly ? '' : html`<div style="display: flex; gap: 4px;">
                    <alps-icon-btn class="complete-btn" icon="checkCircle" title=${this.i18nStore?.t('tasks.markDone')} @click=${this.handleComplete}></alps-icon-btn>
                    <alps-icon-btn class="edit-btn" icon="pen" title=${this.i18nStore?.t('tasks.editTask')} @click=${this.handleEdit}></alps-icon-btn>
                    <alps-icon-btn class="delete-btn" icon="trash" title=${this.i18nStore?.t('tasks.deleteTask')} @click=${this.handleDelete} style="color: var(--error, #ef4444);"></alps-icon-btn>
                </div>`}
            </div>

            <div class="card">
                <div class="card-label">${this.i18nStore?.t('tasks.due')}</div>
                <div class="date-primary">${this.formatEventDate(e)}</div>
                ${due && !task.allDay ? html`<div class="date-secondary">${due.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: this.clock.hour12, timeZone: this.displayZone.name })}</div>` : ''}
            </div>

            ${task.description ? html`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t('tasks.notes')}</div>
                <div class="description-text" dir="auto">${task.description}</div>
            </div>` : ''}
        `;
    }

    render() {
        if (!this.event) return html``;
        if (this.event.task) return this.renderTask(this.event.task);

        const e = this.event;
        const seriesEditOnly = e.seriesMaster && !e.canEditOccurrence && !e.canEditFollowing;
        const canDeleteFollowing = e.role === 'organizer' ? !!e.canCancelFollowing : !!(e.canEditOccurrence || e.canEditFollowing);
        const seriesDeleteOnly = e.seriesMaster && !e.canEditOccurrence && !e.canCancelOccurrence && !canDeleteFollowing;
        const conferenceLink = meetingWebHref(e.conferenceLink);
        const eventLink = meetingWebHref(e.eventUrl);
        const classificationKey = EVENT_CLASSIFICATIONS.get(e.classification ?? '');
        return html`
            <div class="header">
                <div class="title-container">
                    <div class="color-dot" style="background-color: ${e.color || 'var(--accent-color, #2563eb)'}"></div>
                    <h3 class="title"><bdi>${e.summary || (this.i18nStore?.t('calendar.noTitle'))}</bdi></h3>
                </div>
                ${!this.showActions || e.readOnly ? '' : html`<div style="display: flex; gap: 4px;">
                    <alps-icon-btn class="edit-btn" icon="pen" title=${this.i18nStore?.t(seriesEditOnly ? 'calendar.editSeries' : 'calendar.editEvent')} @click=${this.handleEdit}></alps-icon-btn>
                    ${e.canMove ? html`<alps-icon-btn icon="folder" title=${this.i18nStore?.t(e.seriesMaster && !e.canMoveFollowing ? 'calendar.moveSeries' : 'calendar.moveEvent')} @click=${this.handleMove}></alps-icon-btn>` : ''}
                    <alps-icon-btn class="delete-btn" icon="trash" title=${this.i18nStore?.t(seriesDeleteOnly ? 'calendar.deleteSeries' : 'calendar.deleteEvent')} @click=${this.handleDelete} style="color: var(--error, #ef4444);"></alps-icon-btn>
                </div>`}
            </div>

            <div class="card">
                <calendar-event-state .event=${e} .i18nStore=${this.i18nStore} show-label></calendar-event-state>
                <div class="date-primary">${this.formatEventDate(e)}</div>
                <div class="date-secondary">${this.formatEventTimeRange(e)}</div>
            </div>

            ${conferenceLink || eventLink ? html`
                <div class="card event-links">
                    ${conferenceLink ? html`<a class="conference-link" href=${conferenceLink} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t('calendar.joinMeeting')}</a>` : ''}
                    ${eventLink && eventLink !== conferenceLink ? html`<a class="event-link" href=${eventLink} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t('calendar.eventLink')}</a>` : ''}
                </div>
            ` : ''}

            ${this.renderMeeting(e)}

            ${e.location ? html`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t('calendar.location')}</div>
                <div class="description-text" dir="auto">${e.location}</div>
            </div>` : ''}

            ${e.description ? html`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t('calendar.notes')}</div>
                <div class="description-text" dir="auto">${e.description}</div>
            </div>` : ''}

            ${e.classification ? html`
                <div class="card classification">
                    <div class="card-label">${this.i18nStore?.t('calendar.classification')}</div>
                    <div class="description-text"><bdi>${classificationKey ? this.i18nStore?.t(classificationKey) : e.classification}</bdi></div>
                </div>
            ` : ''}

            ${this.showActions && e.path && e.uid ? html`
                <div class="card event-links">
                    <a href=${eventLinkHash(pageHash() ?? '#/calendar', linkToEvent(e))}
                        @click=${(event: MouseEvent) => this.followEventLink(event)}
                    >${this.i18nStore?.t('calendar.openEventLink')}</a>
                </div>
            ` : ''}
        `;
    }

    private followEventLink(event: MouseEvent) {
        event.stopPropagation();
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        (this.closest('alps-popup') as AlpsPopup | null)?.close();
    }
}
