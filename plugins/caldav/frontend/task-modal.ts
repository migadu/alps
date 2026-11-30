import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { isGone, isVersionConflict } from '../../../frontend/src/utils/fetch-utils';
import '../../../frontend/src/components/ui-modal';
import '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-select';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-address-input';
import type { AlpsAddressInput } from '../../../frontend/src/components/alps-address-input';
import '../../../frontend/src/components/ui-confirm';
import { modalButtonStyles } from '../../../frontend/src/components/ui-modal';
import { dueOf, tasksService } from './tasks-service';
import type { Reminder } from './calendar-service';
import type { AlpsInput } from '../../../frontend/src/components/alps-input';
import './calendar-reminder-editor';
import type { CalendarReminderEditor } from './calendar-reminder-editor';
import { addressOfPerson, personFromAddress, taskTellsSomeone, writableCalendars } from './calendar-service';
import { statusKey } from './invitation-service';
import { isolatedCaption, isolatedSentence } from '../../../frontend/src/utils/bidi';
import type { TaskData, TaskInput, TaskList, TaskStatus } from './tasks-service';
import { motionStyles } from '../../../frontend/src/utils/motion';

const PRESETS = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const;

/** Which repeat choice a stored rule is: a preset the form writes, or CUSTOM
 * for any rule it did not, which is then kept as it is. */
function repeatOf(rrule: string): string {
    if (!rrule) return '';
    const preset = PRESETS.find(freq => rrule === `FREQ=${freq}`);
    return preset ?? 'CUSTOM';
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Creates or edits one task.
 *
 * Fires `saved` with the task as stored (and whether it was created), `delete`
 * with the task when asked to delete it, `conflict` when the server refused an
 * edit because the task changed elsewhere, and `close`.
 */
@customElement('task-modal')
export class TaskModal extends LitElement {
    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    @property({ type: Boolean }) open = false;
    /** The task being edited; none for a new one. */
    @property({ attribute: false }) task?: TaskData;
    @property({ type: Array }) lists: TaskList[] = [];
    /** Where a new task goes unless another list is picked. */
    @property({ type: String }) defaultList = '';
    /** Who tells assignees about a change: the calendar server, or alps by email. */
    @property({ type: String }) scheduling: 'server' | 'email' = 'email';

    @state() title = '';
    @state() description = '';
    @state() dueDate = '';
    @state() dueTime = '';
    @state() allDay = true;
    @state() status: TaskStatus = 'needs-action';
    @state() priority = 0;
    @state() percent = 0;
    @state() repeat = '';
    @state() calendarPath = '';
    @state() saving = false;
    /** Whom the task is assigned to, as the address field spells them. */
    @state() attendees: string[] = [];
    /** Asking whether to email the assignees the changes. */
    @state() askNotify = false;
    @state() reminders: Reminder[] = [];
    private remindersChanged = false;

    private originalRRule = '';
    /** The due fields as the task opened, to tell an untouched due date. */
    private openedDue = { date: '', time: '', allDay: true };

    static styles = [
        motionStyles,
        modalButtonStyles,
        css`
            .form-group {
                margin-bottom: 16px;
                flex: 1;
            }
            .form-group label {
                display: block;
                margin-bottom: 6px;
                font-size: 14px;
                font-weight: 500;
                color: var(--text-primary, #111827);
            }
            .form-row {
                display: flex;
                gap: 12px;
            }
            alps-input,
            alps-select {
                width: 100%;
            }
            .checkbox {
                display: flex;
                align-items: center;
                gap: 8px;
                margin: -8px 0 16px;
                font-size: 14px;
                cursor: pointer;
            }
            input.number,
            textarea {
                width: 100%;
                box-sizing: border-box;
                padding: 8px 12px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 4px;
                background: var(--bg-primary, #ffffff);
                color: var(--text-primary, #111827);
                font-family: inherit;
                font-size: 14px;
            }
            textarea {
                min-height: 80px;
                resize: vertical;
            }
            /* The transparent outline paints nothing here; forced colors,
               which drop the border colour and the shadow, give it a system
               colour. */
            input.number:focus,
            textarea:focus {
                outline: 2px solid transparent;
                border-color: var(--accent-color, #2563eb);
                box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
            }
            .hint {
                font-size: 13px;
                color: var(--text-muted, #6b7280);
            }
            .assigned {
                margin-bottom: 16px;
                font-size: 13px;
                color: var(--text-secondary, #4b5563);
                overflow-wrap: anywhere;
            }
            .assigned .label {
                font-weight: 500;
            }
            .actions {
                display: flex;
                gap: 8px;
                width: 100%;
            }
            .actions .delete {
                margin-inline-end: auto;
            }
        `,
    ];

    willUpdate(changed: Map<string, unknown>) {
        if (changed.has('open') && this.open) this.reset();
        else if (this.open && !this.task && changed.has('lists') && !this.canSaveToList) {
            this.calendarPath = this.newTaskList();
        }
    }

    private newTaskList(): string {
        const choices = writableCalendars(this.lists);
        return (choices.find(list => list.path === this.defaultList) ?? choices[0])?.path ?? '';
    }

    private get readOnly(): boolean {
        const task = this.task;
        return !!task && (task.readOnly === true || this.lists.some(list => list.path === task.calendarPath && list.readOnly));
    }

    private get canSaveToList(): boolean {
        return this.task ? !this.readOnly : this.lists.some(list => list.path === this.calendarPath && !list.readOnly);
    }

    private reset() {
        const task = this.task;
        this.title = task?.title ?? '';
        this.description = task?.description ?? '';
        this.status = task?.status ?? 'needs-action';
        this.priority = task?.priority ?? 0;
        this.percent = task?.percentComplete ?? 0;
        this.calendarPath = task?.calendarPath || this.newTaskList();
        this.originalRRule = task?.rrule ?? '';
        this.repeat = repeatOf(this.originalRRule);
        this.dueDate = '';
        this.dueTime = '';
        this.allDay = task?.due ? task.allDay : true;
        const due = task ? dueOf(task) : null;
        if (due) {
            this.dueDate = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`;
            if (!this.allDay) this.dueTime = `${pad(due.getHours())}:${pad(due.getMinutes())}`;
        }
        this.openedDue = { date: this.dueDate, time: this.dueTime, allDay: this.allDay };
        this.attendees = (task?.attendees ?? []).map(addressOfPerson);
        this.askNotify = false;
        this.reminders = task?.reminders ?? [];
        this.remindersChanged = false;
    }

    private get remindersNeedDue(): boolean {
        return !!this.task?.otherDueReminders || (this.reminders.length > 0 && (!!this.openedDue.date || this.remindersChanged));
    }

    /** A task someone else assigned: whom it is assigned to is theirs to say. */
    private get assignedToUser(): boolean {
        return this.task?.role === 'attendee';
    }

    /** The form as the server takes it. */
    input(): TaskInput {
        let due = '';
        const untouched = this.dueDate === this.openedDue.date && this.dueTime === this.openedDue.time && this.allDay === this.openedDue.allDay;
        if (this.task && untouched) {
            // As read, to the second and in its own offset: rebuilt from the
            // form, a time with seconds would come back changed, and the server
            // would rewrite a date nobody touched.
            due = this.task.due ?? '';
        } else if (this.dueDate) {
            due = this.allDay
                ? `${this.dueDate}T00:00:00Z`
                : new Date(`${this.dueDate}T${this.dueTime || '09:00'}`).toISOString();
        }
        // A rule needs a date to repeat from; the form offers none without one.
        const rrule = !due ? '' : this.repeat === 'CUSTOM' ? this.originalRRule : this.repeat ? `FREQ=${this.repeat}` : '';
        return {
            title: this.title.trim(),
            description: this.description,
            due,
            allDay: this.allDay,
            status: this.status,
            percentComplete: this.status === 'completed' ? 100 : this.percent,
            priority: this.priority,
            rrule,
            calendarPath: this.calendarPath,
            etag: this.task?.etag,
            reminders: this.remindersChanged ? this.reminders : undefined,
        };
    }

    private setStatus(status: TaskStatus) {
        // Reopening a finished task does not leave it at 100 percent.
        if (this.status === 'completed' && status !== 'completed' && this.percent >= 100) this.percent = 0;
        this.status = status;
    }

    private close() {
        this.open = false;
        this.dispatchEvent(new CustomEvent('close'));
    }

    private requestDelete() {
        if (this.readOnly) return;
        this.dispatchEvent(new CustomEvent('delete', { detail: { task: this.task } }));
    }

    async handleSave() {
        // As in the event editor: an assignee typed and not yet a pill is
        // saved with the task, wherever the focus is.
        this.shadowRoot?.querySelector<AlpsAddressInput>('alps-address-input.assignees')?.commitPending();
        if (this.saving || !this.title.trim() || !this.calendarPath || !this.canSaveToList) return;
        if (this.remindersNeedDue && !this.dueDate) {
            this.shadowRoot?.querySelector<AlpsInput>('#task-due')?.reportValidity();
            return;
        }
        const reminderEditor = this.shadowRoot?.querySelector<CalendarReminderEditor>('calendar-reminder-editor');
        if (reminderEditor && !reminderEditor.reportValidity()) return;
        // As in the event editor: a change to a task already assigned is the
        // assignees' to hear about or not; a new assignment is sent.
        if (this.task?.role === 'organizer' && taskTellsSomeone(this.task, this.scheduling)) {
            this.askNotify = true;
            return;
        }
        await this.save();
    }

    private async save(notify?: boolean) {
        this.askNotify = false;
        if (!this.canSaveToList) return;
        this.saving = true;
        try {
            const created = !this.task;
            const input: TaskInput = {
                ...this.input(),
                attendees: this.assignedToUser
                    ? undefined
                    : this.attendees.map(personFromAddress).filter((p): p is NonNullable<typeof p> => p !== null),
                notify,
                lang: this.i18nStore?.getLanguage?.(),
            };
            const saved = this.task
                ? await tasksService.updateTask(this.task.path, input)
                : await tasksService.createTask(input);
            if (saved?.sendFailed) {
                window.dispatchEvent(new CustomEvent('show-toast', {
                    detail: { message: this.i18nStore?.t('invitations.notTold'), type: 'error', duration: 8000 },
                }));
            }
            this.open = false;
            this.dispatchEvent(new CustomEvent('saved', { detail: { task: saved, created } }));
        } catch (e) {
            // Refused, not failed: see the event editor, which answers the same
            // refusals the same way.
            const gone = isGone(e);
            const conflict = gone || isVersionConflict(e);
            if (!gone) console.error('Failed to save task', e);
            if (conflict) this.dispatchEvent(new CustomEvent('conflict'));
            const key = gone ? 'tasks.deletedElsewhere' : conflict ? 'tasks.saveConflict' : 'tasks.saveFailed';
            window.dispatchEvent(new CustomEvent('show-toast', {
                detail: { message: this.i18nStore?.t(key), type: 'error', duration: 8000 },
            }));
        } finally {
            this.saving = false;
        }
    }

    private priorityOptions() {
        const t = (key: string) => this.i18nStore?.t(key) ?? key;
        const options = [
            { value: '0', label: t('tasks.priorities.none') },
            { value: '1', label: t('tasks.priorities.high') },
            { value: '5', label: t('tasks.priorities.medium') },
            { value: '9', label: t('tasks.priorities.low') },
        ];
        // A priority another client wrote between the presets stays selectable
        // as itself, under its band's name, so opening the task does not change it.
        if (!options.some(option => option.value === String(this.priority))) {
            const band = this.priority <= 4 ? 'tasks.priorities.high' : this.priority === 5 ? 'tasks.priorities.medium' : 'tasks.priorities.low';
            options.push({ value: String(this.priority), label: t(band) });
        }
        return options;
    }

    render() {
        if (!this.open) return html``;
        const t = (key: string) => this.i18nStore?.t(key) ?? key;
        const hasDue = !!this.dueDate;
        const task = this.task;
        const readOnly = this.readOnly;
        const choices = writableCalendars(this.lists);

        return html`
            <ui-modal
                heading=${t(readOnly ? 'calendar.readOnly' : task ? 'tasks.editTask' : 'tasks.newTask')}
                width="460px"
                ?dismissible=${!this.saving}
                @cancel=${this.close}
            >
                <div class="form-group">
                    <!-- Each label names its field: a bare one was tied to nothing. -->
                    <label for="task-title">${t('tasks.titleField')}</label>
                    <alps-input
                        id="task-title"
                        label=${t('tasks.titleField')}
                        class="title-input"
                        ?disabled=${readOnly}
                        .value=${this.title}
                        placeholder=${t('tasks.titlePlaceholder')}
                        @input=${(e: Event) => { this.title = (e.target as HTMLInputElement).value; }}
                    ></alps-input>
                </div>

                ${!task && choices.length > 1 ? html`
                    <div class="form-group">
                        <label for="task-list">${t('tasks.list')}</label>
                        <alps-select
                            id="task-list"
                            class="list-select"
                            label=${t('tasks.list')}
                            .value=${this.calendarPath}
                            .options=${choices.map(list => ({ value: list.path, label: list.name }))}
                            @change=${(e: Event) => { this.calendarPath = (e.target as HTMLSelectElement).value; }}
                        ></alps-select>
                    </div>
                ` : ''}

                <div class="form-row">
                    <div class="form-group">
                        <label for="task-due">${t('tasks.due')}</label>
                        <alps-input
                            id="task-due"
                            label=${t('tasks.due')}
                            class="due-date"
                            ?disabled=${readOnly}
                            type="date"
                            ?required=${this.remindersNeedDue}
                            .value=${this.dueDate}
                            @input=${(e: Event) => { this.dueDate = (e.target as HTMLInputElement).value; }}
                        ></alps-input>
                    </div>
                    ${hasDue && !this.allDay ? html`
                        <div class="form-group">
                            <label for="task-time">${t('tasks.time')}</label>
                            <alps-input
                                id="task-time"
                                label=${t('tasks.time')}
                                class="due-time"
                                ?disabled=${readOnly}
                                type="time"
                                .value=${this.dueTime}
                                @input=${(e: Event) => { this.dueTime = (e.target as HTMLInputElement).value; }}
                            ></alps-input>
                        </div>
                    ` : ''}
                </div>
                ${hasDue ? html`
                    <label class="checkbox">
                        <input
                            class="all-day"
                            type="checkbox"
                            ?disabled=${readOnly}
                            .checked=${this.allDay}
                            @change=${(e: Event) => {
                                this.allDay = (e.target as HTMLInputElement).checked;
                                if (!this.allDay && !this.dueTime) this.dueTime = '09:00';
                            }}
                        />
                        ${t('tasks.allDay')}
                    </label>
                ` : ''}

                <div class="form-row">
                    ${task ? html`
                        <div class="form-group">
                            <label for="task-status">${t('tasks.status')}</label>
                            <alps-select
                                id="task-status"
                                class="status-select"
                                ?disabled=${readOnly}
                                label=${t('tasks.status')}
                                .value=${this.status}
                                .options=${[
                                    { value: 'needs-action', label: t('tasks.statuses.needsAction') },
                                    { value: 'in-process', label: t('tasks.statuses.inProcess') },
                                    { value: 'completed', label: t('tasks.statuses.completed') },
                                    { value: 'cancelled', label: t('tasks.statuses.cancelled') },
                                ]}
                                @change=${(e: Event) => this.setStatus((e.target as HTMLSelectElement).value as TaskStatus)}
                            ></alps-select>
                        </div>
                    ` : ''}
                    <div class="form-group">
                        <label for="task-priority">${t('tasks.priority')}</label>
                        <alps-select
                            id="task-priority"
                            class="priority-select"
                            ?disabled=${readOnly}
                            label=${t('tasks.priority')}
                            .value=${String(this.priority)}
                            .options=${this.priorityOptions()}
                            @change=${(e: Event) => { this.priority = Number((e.target as HTMLSelectElement).value); }}
                        ></alps-select>
                    </div>
                </div>

                <div class="form-row">
                    ${task ? html`
                        <div class="form-group">
                            <label for="task-percent">${t('tasks.percentComplete')}</label>
                            <input
                                id="task-percent"
                                class="number"
                                type="number"
                                min="0"
                                max="100"
                                step="1"
                                .value=${String(this.status === 'completed' ? 100 : this.percent)}
                                ?disabled=${readOnly || this.status === 'completed'}
                                @change=${(e: Event) => {
                                    const raw = Number((e.target as HTMLInputElement).value);
                                    this.percent = Math.max(0, Math.min(100, Math.round(raw || 0)));
                                }}
                            />
                        </div>
                    ` : ''}
                    <div class="form-group">
                        <label for="task-repeat">${t('tasks.repeat')}</label>
                        ${hasDue ? html`
                            <alps-select
                                id="task-repeat"
                                class="repeat-select"
                                ?disabled=${readOnly}
                                label=${t('tasks.repeat')}
                                .value=${this.repeat}
                                .options=${[
                                    { value: '', label: t('calendar.repeatNone') },
                                    { value: 'DAILY', label: t('calendar.repeatDaily') },
                                    { value: 'WEEKLY', label: t('calendar.repeatWeekly') },
                                    { value: 'MONTHLY', label: t('calendar.repeatMonthly') },
                                    { value: 'YEARLY', label: t('calendar.repeatYearly') },
                                    ...(this.repeat === 'CUSTOM' ? [{ value: 'CUSTOM', label: t('calendar.repeatCustom') }] : []),
                                ]}
                                @change=${(e: Event) => { this.repeat = (e.target as HTMLSelectElement).value; }}
                            ></alps-select>
                        ` : html`<div class="hint">${t('tasks.repeatNeedsDue')}</div>`}
                    </div>
                </div>

                <div class="form-group">
                    <label for="task-notes">${t('tasks.notes')}</label>
                    <textarea dir="auto"
                        id="task-notes"
                        ?readonly=${readOnly}
                        .value=${this.description}
                        placeholder=${t('tasks.addNotes')}
                        @input=${(e: Event) => { this.description = (e.target as HTMLTextAreaElement).value; }}
                    ></textarea>
                </div>

                <calendar-reminder-editor .taskMode=${true}
                    .i18nStore=${this.i18nStore}
                    .canAdd=${hasDue}
                    ?disabled=${readOnly}
                    .reminders=${this.reminders}
                    .otherReminders=${task?.otherReminders ?? false}
                    @reminders-changed=${(event: CustomEvent<Reminder[]>) => {
                        this.reminders = event.detail;
                        this.remindersChanged = true;
                    }}
                ></calendar-reminder-editor>

                ${this.assignedToUser ? html`
                    <div class="assigned">
                        <div><span class="label">${t('tasks.assignedBy')}</span> ${task?.organizer ? isolatedCaption(task.organizer.name, task.organizer.email) : ''}</div>
                    </div>
                ` : html`
                    <div class="form-group">
                        <label for="task-assignees">${t('tasks.assignTo')}</label>
                        <alps-address-input
                            id="task-assignees"
                            class="assignees"
                            ?disabled=${readOnly}
                            label=${t('tasks.assignTo')}
                            .addresses=${this.attendees}
                            @addresses-changed=${(e: CustomEvent) => { this.attendees = e.detail.addresses; }}
                        ></alps-address-input>
                    </div>
                    ${task?.role === 'organizer' && task.attendees?.length ? html`
                        <div class="assigned answers">
                            ${task.attendees.map(a => html`<div>${isolatedSentence(this.i18nStore, 'tasks.assigneeAnswer', { name: isolatedCaption(a.name, a.email), status: t(`invitations.statuses.${statusKey(a.status)}`) })}</div>`)}
                        </div>
                    ` : ''}
                `}

                <div slot="actions" class="actions">
                    ${task && !readOnly ? html`
                        <alps-button class="delete" variant="danger" ?disabled=${this.saving} @click=${this.requestDelete}>
                            ${t('tasks.delete')}
                        </alps-button>
                    ` : ''}
                    <alps-button variant="text" ?disabled=${this.saving} @click=${this.close}>${t(readOnly ? 'general.close' : 'general.cancel')}</alps-button>
                    ${readOnly ? '' : html`<alps-button
                        class="save"
                        variant="primary"
                        ?disabled=${this.saving || !this.title.trim() || !this.calendarPath || !this.canSaveToList}
                        ?spinning=${this.saving}
                        @click=${this.handleSave}
                    >${t('general.save')}</alps-button>`}
                </div>
            </ui-modal>

            ${this.askNotify ? html`
                <ui-confirm
                    heading=${t('invitations.notifyTitle')}
                    message=${t('tasks.notifyChanges')}
                    confirmText=${t('invitations.send')}
                    secondaryText=${t('invitations.dontSend')}
                    @confirm=${() => this.save(true)}
                    @secondary=${() => this.save(false)}
                    @cancel=${() => { this.askNotify = false; }}
                ></ui-confirm>
            ` : ''}
        `;
    }
}
