import { LitElement, html, css, nothing } from 'lit';
import type { PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { isGone, isVersionConflict } from '../../../frontend/src/utils/fetch-utils';
import '../../../frontend/src/components/alps-detail-panel';
import '../../../frontend/src/components/alps-icon-btn';
import '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-textarea';
import '../../../frontend/src/components/alps-select';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-address-input';
import type { AlpsAddressInput } from '../../../frontend/src/components/alps-address-input';
import '../../../frontend/src/components/ui-confirm';
import './task-details';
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
import { focusIsLost, hasFocusWithin } from '../../../frontend/src/utils/active-element';
import type { AlpsIconBtn } from '../../../frontend/src/components/alps-icon-btn';
import { UnsavedEditHold } from '../../../frontend/src/utils/kept-edits';
import { checkboxStyles } from '../../../frontend/src/utils/checkbox-styles';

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
 * One task, in a narrow panel beside the list or calendar it was opened from.
 *
 * A task opens to be read, with the bin and the pen in the toolbar and the box
 * that ticks it off beside its title. The pen, or the page for a new task, sets
 * `editing`, and the panel holds the form instead, which Save or Cancel at its
 * foot ends; the close button is there only while the task is read. On a
 * phone, where the panel takes the screen, `back` puts an arrow in its place.
 *
 * The page keeps which task is open and whether it is edited. The panel fires
 * `edit` for the pen, `cancel-edit` and `close` when an edit is left or the
 * panel is closed (each once unsaved changes are discarded, see confirmLeave),
 * `saved` with the task as stored and whether it was created, `delete` with the
 * task when asked to delete it, `conflict` when the server refused an edit
 * because the task changed elsewhere, and `toggle-complete` from the box.
 */
@customElement('task-panel')
export class TaskPanel extends LitElement {
    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    /** The task shown; none for a new one. */
    @property({ attribute: false }) task?: TaskData;
    /** The form, in place of the task as it reads. */
    @property({ type: Boolean }) editing = false;
    /** A back arrow in place of the close button, for a phone. */
    @property({ type: Boolean }) back = false;
    /** A tick on its way to the server: the box waits for it. */
    @property({ type: Boolean }) pending = false;
    @property({ type: Array }) lists: TaskList[] = [];
    /** Due date selected in Calendar, before the user edits the new task. */
    @property({ attribute: false }) initialDue?: Pick<TaskData, 'due' | 'allDay'>;
    @property({ attribute: false }) initialFocus: 'title' | 'creation' = 'title';
    @property({ attribute: false }) returnFocusTo?: HTMLElement | null;
    /** Where a new task goes unless another list is picked: the first writable
     * list when this one is not among them. */
    @property({ type: String }) defaultList = '';
    /** Who tells assignees about a change: the calendar server, or alps by email. */
    @property({ type: String }) scheduling: 'server' | 'email' = 'email';

    @state() private hasCreation = false;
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
    /** Asking whether to discard unsaved changes; see confirmLeave. */
    @state() askDiscard = false;
    /** Save was pressed without a title: the field says so until one is typed. */
    @state() titleMissing = false;
    /** An unsaved edit holds automatic reloads back, and the browser asks
     * before the tab goes. */
    readonly unsavedEdit = new UnsavedEditHold(this, () => this.dirty);
    /** Whether the form was drawn last time; see willUpdate. */
    private formWasShown = false;
    private listChosen = false;
    /** The edit ended with the focus in it, on Save or Cancel or a field. */
    private focusToPen = false;
    private answerDiscard?: (discard: boolean) => void;
    /** The form as it opened, to tell whether anything was changed. */
    private opened = '';
    @state() reminders: Reminder[] = [];
    private remindersChanged = false;

    private originalRRule = '';
    /** The due fields as the task opened, to tell an untouched due date. */
    private openedDue = { date: '', time: '', allDay: true };

    static styles = [
        motionStyles,
        checkboxStyles,
        css`
            :host {
                display: block;
                height: 100%;
                min-height: 0;
            }
            alps-detail-panel {
                --detail-panel-padding: 20px 16px;
            }
            .heading {
                margin: 0;
                overflow: hidden;
                font-size: 16px;
                font-weight: 600;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .visually-hidden {
                position: absolute;
                inline-size: 1px;
                block-size: 1px;
                padding: 0;
                margin: -1px;
                overflow: hidden;
                clip-path: inset(50%);
                white-space: nowrap;
                border: 0;
            }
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
                justify-content: flex-end;
                gap: 8px;
                width: 100%;
            }
        `,
    ];

    willUpdate(changed: PropertyValues<this>) {
        if (!this.hasUpdated) {
            this.hasCreation = [...this.children].some(el => el.getAttribute('slot') === 'creation');
        }
        // An edit ending takes the button or field that had the focus away
        // with it: the pen takes it then, to edit again from where the edit
        // began. Not when the focus is somewhere else, the list's say.
        if (this.formWasShown && !this.formShown) this.focusToPen = hasFocusWithin(this) || focusIsLost();
        // A new form for every edit begun, and for another task: the page
        // leaves the one being edited first (see confirmLeave). The same task
        // read again, by the page's refresh, keeps what was typed.
        const another = changed.has('task') && changed.get('task')?.path !== this.task?.path;
        if (this.editing && (changed.has('editing') || another || changed.has('initialDue'))) this.reset();
        else if (this.editing && !this.task && (changed.has('lists') || changed.has('defaultList'))) {
            if (!this.listChosen || !this.canSaveToList) {
                const wasDirty = this.dirty;
                this.listChosen = false;
                this.calendarPath = this.newTaskList();
                if (!wasDirty) this.opened = this.formState();
            }
        }
    }

    protected updated(changed: PropertyValues<this>) {
        const heading = this.task ? this.task.title || this.t('tasks.untitled') : this.t('tasks.newTask');
        if (this.getAttribute('aria-label') !== heading) this.setAttribute('aria-label', heading);
        // An edit begun starts in the title, or keeps focus on the creation switch after toggling.
        if (changed.has('editing') && this.editing && this.formShown) {
            if (this.initialFocus === 'creation') {
                this.focusCreation();
            } else {
                const title = this.shadowRoot?.querySelector<AlpsInput>('#task-title');
                // Once the field has drawn the input it hands the focus to.
                if (title) void title.updateComplete.then(() => title.focus());
            }
        }
        this.formWasShown = this.formShown;
        if (this.focusToPen) {
            this.focusToPen = false;
            const button = this.shadowRoot?.querySelector<AlpsIconBtn>('.edit-btn, .close-btn');
            if (button) void button.updateComplete.then(() => button.focus());
        }
    }

    connectedCallback() {
        super.connectedCallback();
        if (!this.hasAttribute('role')) this.setAttribute('role', 'region');
    }

    private handleCreationChange = (event: Event) => {
        this.hasCreation = (event.target as HTMLSlotElement).assignedElements({ flatten: true }).length > 0;
    };

    private async focusCreation() {
        const frame = this.renderRoot.querySelector<LitElement>('alps-detail-panel');
        const creation = this.renderRoot.querySelector<HTMLSlotElement>('slot[name="creation"]')?.assignedElements()[0] as (HTMLElement & { updateComplete?: Promise<unknown> }) | undefined;
        if (!creation) return;
        await frame?.updateComplete;
        await creation.updateComplete;
        if (this.isConnected && creation.isConnected) creation.focus();
    }

    private t(key: string): string {
        return this.i18nStore?.t(key) ?? key;
    }

    private newTaskList(): string {
        const choices = writableCalendars(this.lists);
        return (choices.find(list => list.path === this.defaultList) ?? choices[0])?.path ?? '';
    }

    private get readOnly(): boolean {
        const task = this.task;
        return !!task && (task.readOnly === true || this.lists.some(list => list.path === task.calendarPath && list.readOnly));
    }

    /** Whether the form is shown: a task that cannot be changed is only read. */
    private get formShown(): boolean {
        return this.editing && !this.readOnly;
    }

    private get canSaveToList(): boolean {
        return this.task ? !this.readOnly : this.lists.some(list => list.path === this.calendarPath && !list.readOnly);
    }

    private reset() {
        const task = this.task;
        this.listChosen = false;
        this.title = task?.title ?? '';
        this.titleMissing = false;
        this.description = task?.description ?? '';
        this.status = task?.status ?? 'needs-action';
        this.priority = task?.priority ?? 0;
        this.percent = task?.percentComplete ?? 0;
        this.calendarPath = task?.calendarPath || this.newTaskList();
        this.originalRRule = task?.rrule ?? '';
        this.repeat = repeatOf(this.originalRRule);
        this.dueDate = '';
        this.dueTime = '';
        const source = task ?? this.initialDue;
        this.allDay = source?.due ? source.allDay : true;
        const due = source ? dueOf(source) : null;
        if (due) {
            this.dueDate = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`;
            if (!this.allDay) this.dueTime = `${pad(due.getHours())}:${pad(due.getMinutes())}`;
        }
        this.openedDue = { date: this.dueDate, time: this.dueTime, allDay: this.allDay };
        this.attendees = (task?.attendees ?? []).map(addressOfPerson);
        this.askNotify = false;
        this.reminders = task?.reminders ?? [];
        this.remindersChanged = false;
        this.opened = this.formState();
    }

    /** What the form holds, to compare with what it opened with. */
    private formState(): string {
        return JSON.stringify([
            this.title, this.description, this.dueDate, this.dueTime, this.allDay, this.status, this.priority,
            this.percent, this.repeat, this.calendarPath, this.attendees, this.reminders,
        ]);
    }

    /** Whether the form holds a change not yet saved. */
    get dirty(): boolean {
        if (!this.formShown) return false;
        const typed = this.shadowRoot?.querySelector<AlpsAddressInput>('alps-address-input.assignees')?.hasPendingAddress ?? false;
        return typed || this.formState() !== this.opened;
    }

    /**
     * Whether the edit may be left: at once when nothing is unsaved, and
     * otherwise once the user agrees to discard the changes. Not while a save
     * is on its way, which the page would otherwise lose track of.
     *
     * The page asks before it opens another task or closes the panel; the
     * panel asks before its own Cancel, close and back.
     */
    confirmLeave(): Promise<boolean> {
        if (this.saving) return Promise.resolve(false);
        if (!this.dirty) return Promise.resolve(true);
        this.answerDiscard?.(false);
        this.askDiscard = true;
        return new Promise(resolve => { this.answerDiscard = resolve; });
    }

    private settleDiscard(discard: boolean) {
        this.askDiscard = false;
        const answer = this.answerDiscard;
        this.answerDiscard = undefined;
        answer?.(discard);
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
        const source = this.task ?? this.initialDue;
        if (source && untouched) {
            // As read, to the second and in its own offset: rebuilt from the
            // form, a time with seconds would come back changed, and the server
            // would rewrite a date nobody touched.
            due = source.due ?? '';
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

    private async close() {
        if (await this.confirmLeave()) this.dispatchEvent(new CustomEvent('close'));
    }

    private async cancelEdit() {
        if (await this.confirmLeave()) this.dispatchEvent(new CustomEvent('cancel-edit'));
    }

    /**
     * The phone's back arrow and Escape: out of an edit, as Cancel does, and
     * then out of the panel. A new task has no stored task to go back to, and
     * its Cancel closes the panel.
     */
    private handleBack() {
        void (this.formShown ? this.cancelEdit() : this.close());
    }

    private requestDelete() {
        if (this.readOnly) return;
        this.dispatchEvent(new CustomEvent('delete', { detail: { task: this.task } }));
    }

    async handleSave() {
        // As in the event editor: an assignee typed and not yet a pill is
        // saved with the task, wherever the focus is.
        this.shadowRoot?.querySelector<AlpsAddressInput>('alps-address-input.assignees')?.commitPending();
        if (this.saving || !this.calendarPath || !this.canSaveToList) return;
        if (!this.title.trim()) {
            this.titleMissing = true;
            this.shadowRoot?.querySelector<AlpsInput>('#task-title')?.focus();
            return;
        }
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
        const t = (key: string) => this.t(key);
        const task = this.task;
        const readOnly = this.readOnly;
        const editing = this.formShown;
        return html`
            <alps-detail-panel ?back=${this.back} backLabel=${t('tasks.back')}
                .returnFocusTo=${this.returnFocusTo}
                @panel-back=${this.handleBack} @panel-escape=${this.handleBack}>
                ${editing ? html`
                    <h2 slot="actions" class=${!task && this.hasCreation ? 'heading visually-hidden' : 'heading'}>${t(task ? 'tasks.editTask' : 'tasks.newTask')}</h2>
                    ${task ? nothing : html`<slot name="creation" slot="center" @slotchange=${this.handleCreationChange}></slot>`}
                ` : task && !readOnly ? html`
                    <alps-icon-btn slot="actions" class="delete-btn" icon="trash" title=${t('tasks.deleteTask')} @click=${this.requestDelete}></alps-icon-btn>
                ` : nothing}
                ${!editing && task && !readOnly ? html`
                    <alps-icon-btn slot="end" class="edit-btn" icon="pen" title=${t('tasks.editTask')}
                        @click=${() => this.dispatchEvent(new CustomEvent('edit'))}></alps-icon-btn>
                ` : nothing}
                ${this.back || editing ? nothing : html`
                    <alps-icon-btn slot="end" class="close-btn" icon="x" title=${t('general.close')}
                        @click=${this.close}></alps-icon-btn>
                `}
                ${editing ? this.renderForm() : html`
                    <task-details
                        .i18nStore=${this.i18nStore}
                        .task=${task}
                        .lists=${this.lists}
                        ?readOnly=${readOnly}
                        ?pending=${this.pending}
                        @toggle-complete=${(e: CustomEvent) => this.dispatchEvent(new CustomEvent('toggle-complete', { detail: e.detail }))}
                    ></task-details>
                `}
            </alps-detail-panel>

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

            ${this.askDiscard ? html`
                <ui-confirm
                    class="discard"
                    heading=${t('tasks.discardTitle')}
                    message=${t('tasks.discardMessage')}
                    confirmText=${t('tasks.discard')}
                    cancelText=${t('tasks.keepEditing')}
                    isDanger
                    @confirm=${() => this.settleDiscard(true)}
                    @cancel=${() => this.settleDiscard(false)}
                ></ui-confirm>
            ` : ''}
        `;
    }

    /** The form, with Save and Cancel at the panel's foot. */
    private renderForm() {
        const t = (key: string) => this.t(key);
        const hasDue = !!this.dueDate;
        const task = this.task;
        const choices = writableCalendars(this.lists);

        return html`
                <div class="form-group">
                    <!-- Each label names its field: a bare one was tied to nothing. -->
                    <label for="task-title">${t('tasks.titleField')}</label>
                    <alps-input
                        id="task-title"
                        label=${t('tasks.titleField')}
                        class="title-input"
                        required
                        .value=${this.title}
                        .errorMessage=${this.titleMissing ? t('tasks.titleRequired') : undefined}
                        placeholder=${t('tasks.titlePlaceholder')}
                        @input=${(e: Event) => {
                            this.title = (e.target as HTMLInputElement).value;
                            if (this.title.trim()) this.titleMissing = false;
                        }}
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
                            @change=${(e: Event) => {
                                this.listChosen = true;
                                this.calendarPath = (e.target as HTMLSelectElement).value;
                            }}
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
                            <alps-input
                                id="task-percent"
                                type="number"
                                min="0"
                                max="100"
                                step="1"
                                label=${t('tasks.percentComplete')}
                                .value=${String(this.status === 'completed' ? 100 : this.percent)}
                                ?disabled=${this.status === 'completed'}
                                @change=${(e: Event) => {
                                    const raw = Number((e.target as AlpsInput).value);
                                    this.percent = Math.max(0, Math.min(100, Math.round(raw || 0)));
                                }}
                            ></alps-input>
                        </div>
                    ` : ''}
                    <div class="form-group">
                        <label for="task-repeat">${t('tasks.repeat')}</label>
                        ${hasDue ? html`
                            <alps-select
                                id="task-repeat"
                                class="repeat-select"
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
                    <alps-textarea
                        id="task-notes"
                        label=${t('tasks.notes')}
                        .value=${this.description}
                        placeholder=${t('tasks.addNotes')}
                        @input=${(e: Event) => { this.description = (e.target as HTMLTextAreaElement).value; }}
                    ></alps-textarea>
                </div>

                <calendar-reminder-editor .taskMode=${true}
                    .i18nStore=${this.i18nStore}
                    .canAdd=${hasDue}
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
                            outlined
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

                <div slot="footer" class="actions">
                    <alps-button class="cancel" variant="text" ?disabled=${this.saving} @click=${this.cancelEdit}>${t('general.cancel')}</alps-button>
                    <alps-button
                        class="save"
                        variant="primary"
                        ?disabled=${!this.calendarPath || !this.canSaveToList}
                        ?busy=${this.saving}
                        @click=${this.handleSave}
                    >${t('general.save')}</alps-button>
                </div>
        `;
    }
}
