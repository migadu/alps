import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { I18nStore } from '../../../frontend/src/store/i18n-store';
import { renderIcon } from '../../../frontend/src/utils/ui';
import { isolatedCaption, isolatedSentence } from '../../../frontend/src/utils/bidi';
import { TimeFormatController } from '../../../frontend/src/utils/time-format-controller';
import { taskReminderLabel } from './calendar-reminder-editor';
import { statusKey } from './invitation-service';
import { dueOf, groupOf, priorityBand } from './tasks-service';
import type { TaskData, TaskList, TaskStatus } from './tasks-service';

const STATUS_LABELS: Record<TaskStatus, string> = {
    'needs-action': 'tasks.statuses.needsAction',
    'in-process': 'tasks.statuses.inProcess',
    completed: 'tasks.statuses.completed',
    cancelled: 'tasks.statuses.cancelled',
};

const REPEAT_LABELS: Record<string, string> = {
    'FREQ=DAILY': 'calendar.repeatDaily',
    'FREQ=WEEKLY': 'calendar.repeatWeekly',
    'FREQ=MONTHLY': 'calendar.repeatMonthly',
    'FREQ=YEARLY': 'calendar.repeatYearly',
};

/**
 * A task as it reads in the panel before anyone edits it: its title beside
 * the box that ticks it off, the list it is in, and each detail it has, under
 * the small label a contact's details have.
 *
 * It writes nothing: the box fires `toggle-complete` with the task and
 * whether it is now done, and the page does the rest.
 */
@customElement('task-details')
export class TaskDetails extends LitElement {
    private clock = new TimeFormatController(this);

    @property({ attribute: false }) i18nStore?: I18nStore;
    @property({ attribute: false }) task?: TaskData;
    /** The lists, to name the one the task is in. */
    @property({ attribute: false }) lists: TaskList[] = [];
    /** Nothing about the task can be changed here, its box included. */
    @property({ type: Boolean }) readOnly = false;
    /** A tick on its way to the server: the box waits for it. */
    @property({ type: Boolean }) pending = false;
    /** The clock that tells an overdue task; the current time when unset. */
    @property({ attribute: false }) now?: Date;

    static styles = css`
        :host {
            display: block;
            color: var(--text-primary, #111827);
        }
        .header {
            display: flex;
            align-items: flex-start;
            gap: 12px;
        }
        .check {
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 22px;
            height: 22px;
            margin-top: 3px;
            padding: 0;
            border: 2px solid var(--text-muted, #9ca3af);
            border-radius: 50%;
            background: transparent;
            color: #fff;
            cursor: pointer;
        }
        .check:hover:not(:disabled) {
            border-color: var(--accent-color, #2563eb);
        }
        .check:disabled {
            cursor: default;
            opacity: 0.5;
        }
        .check.pending {
            cursor: progress;
        }
        .done .check {
            background: var(--accent-fill, #2563eb);
            border-color: var(--accent-fill, #2563eb);
        }
        .check svg {
            width: 12px;
            height: 12px;
            fill: currentColor;
        }
        h2 {
            flex: 1;
            min-width: 0;
            margin: 0;
            font-size: 20px;
            font-weight: 600;
            line-height: 1.4;
            overflow-wrap: anywhere;
        }
        .done h2,
        .cancelled h2 {
            text-decoration: line-through;
            color: var(--text-muted, #6b7280);
        }
        .list {
            display: flex;
            align-items: center;
            gap: 8px;
            margin: 6px 0 0;
            padding-inline-start: 34px;
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
        }
        /* The list's colour, as the rows draw it: by its background alone,
           which forced colors repaint as the page. Kept. */
        .dot {
            flex-shrink: 0;
            width: 8px;
            height: 8px;
            border-radius: 50%;
            forced-color-adjust: none;
        }
        .read-only {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-top: 16px;
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
        }
        .read-only svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
        }
        .details {
            display: flex;
            flex-direction: column;
            gap: 16px;
            margin-top: 24px;
        }
        .detail-group {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .detail-group:not(:last-child) {
            padding-bottom: 16px;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
        }
        .group-label {
            font-size: 11px;
            color: var(--text-muted, #9ca3af);
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .group-value {
            font-size: 14px;
            overflow-wrap: anywhere;
        }
        .group-value.overdue {
            color: var(--error, #ef4444);
            font-weight: 500;
        }
        .notes {
            white-space: pre-wrap;
        }
        .priority.high {
            color: var(--error, #ef4444);
        }
        .priority.medium {
            color: #d97706;
        }
        .assigned .label {
            font-weight: 500;
        }
    `;

    private t(key: string, params?: Record<string, unknown>): string {
        return this.i18nStore?.t(key, params) ?? key;
    }

    private toggle() {
        const task = this.task;
        if (!task || this.readOnly || this.pending) return;
        this.dispatchEvent(new CustomEvent('toggle-complete', { detail: { task, done: task.status !== 'completed' } }));
    }

    /** The due date in full, with its time unless it is due all day. */
    private formatDue(due: Date, allDay: boolean): string {
        const locale = this.i18nStore?.getIntlLanguage?.();
        return allDay
            ? due.toLocaleDateString(locale, { dateStyle: 'full' })
            : due.toLocaleString(locale, { dateStyle: 'full', timeStyle: 'short', hour12: this.clock.hour12 });
    }

    private group(label: string, value: unknown, className = '') {
        return html`
            <div class="detail-group">
                <div class="group-label">${label}</div>
                <div class="group-value ${className}">${value}</div>
            </div>
        `;
    }

    private renderStatus(task: TaskData) {
        const percent = task.percentComplete ?? 0;
        const showPercent = task.status !== 'completed' && task.status !== 'cancelled' && percent > 0;
        if (task.status === 'needs-action' && !showPercent) return nothing;
        const locale = this.i18nStore?.getIntlLanguage?.();
        const status = this.t(STATUS_LABELS[task.status] ?? STATUS_LABELS['needs-action']);
        const amount = new Intl.NumberFormat(locale, { style: 'percent' }).format(percent / 100);
        return this.group(this.t('tasks.status'), showPercent ? `${status} · ${amount}` : status);
    }

    private renderAssignment(task: TaskData) {
        if (task.role === 'attendee' && task.organizer) {
            return html`
                <div class="detail-group assigned">
                    <div class="group-value"><span class="label">${this.t('tasks.assignedBy')}</span> ${isolatedCaption(task.organizer.name, task.organizer.email)}</div>
                </div>
            `;
        }
        if (!task.attendees?.length) return nothing;
        return html`
            <div class="detail-group assigned">
                <div class="group-value label">${this.t('tasks.assignedTo')}</div>
                <div class="group-value answers">
                    ${task.attendees.map(person => html`<div>${task.role === 'organizer'
                        ? isolatedSentence(this.i18nStore, 'tasks.assigneeAnswer', {
                            name: isolatedCaption(person.name, person.email),
                            status: this.t(`invitations.statuses.${statusKey(person.status)}`),
                        })
                        : isolatedCaption(person.name, person.email)}</div>`)}
                </div>
            </div>
        `;
    }

    render() {
        const task = this.task;
        if (!task) return nothing;
        const done = task.status === 'completed';
        const due = dueOf(task);
        const overdue = !!due && groupOf(task, this.now ?? new Date()) === 'overdue';
        const band = priorityBand(task.priority);
        const list = this.lists.find(candidate => candidate.path === task.calendarPath);
        const repeat = task.rrule ? REPEAT_LABELS[task.rrule] ?? 'calendar.repeatCustom' : '';
        const reminders = due ? task.reminders ?? [] : [];

        return html`
            <div class="header ${done ? 'done' : ''} ${task.status === 'cancelled' ? 'cancelled' : ''}">
                <button
                    class="check ${this.pending ? 'pending' : ''}"
                    role="checkbox"
                    aria-checked=${done ? 'true' : 'false'}
                    aria-label=${this.t(done ? 'tasks.markNotDone' : 'tasks.markDone')}
                    ?disabled=${this.readOnly || this.pending}
                    @click=${this.toggle}
                >${done ? renderIcon('check') : nothing}</button>
                <h2><bdi>${task.title || this.t('tasks.untitled')}</bdi></h2>
            </div>
            ${list ? html`
                <div class="list">
                    <span class="dot" style="background: ${task.color ?? list.color ?? 'transparent'}"></span>
                    <bdi>${list.name}</bdi>
                </div>
            ` : nothing}
            ${this.readOnly ? html`<div class="read-only">${renderIcon('lock')}<span>${this.t('calendar.readOnly')}</span></div>` : nothing}

            <div class="details">
                ${due ? this.group(this.t('tasks.due'), this.formatDue(due, task.allDay), overdue ? 'overdue' : '') : nothing}
                ${repeat ? this.group(this.t('tasks.repeat'), this.t(repeat)) : nothing}
                ${band ? this.group(this.t('tasks.priority'), html`<span class="priority ${band}">${this.t(`tasks.priorities.${band}`)}</span>`) : nothing}
                ${this.renderStatus(task)}
                ${reminders.length ? this.group(
                    this.t('calendar.reminders.title'),
                    reminders.map(reminder => html`<div>${taskReminderLabel(reminder, this.i18nStore)}</div>`),
                ) : nothing}
                ${this.renderAssignment(task)}
                ${task.description ? this.group(this.t('tasks.notes'), html`<div class="notes" dir="auto">${task.description}</div>`) : nothing}
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'task-details': TaskDetails;
    }
}
