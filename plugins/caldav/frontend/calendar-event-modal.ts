import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { calendarEventDuration, settingsContext, type SettingsStore } from '../../../frontend/src/store/settings-store';
import { addressOfPerson, calendarService, EVENT_CLASSIFICATIONS, isAllDayEvent, meetingWebHref, personFromAddress, tellsSomeone, writableCalendars } from './calendar-service';
import { statusKey } from './invitation-service';
import { isGone, isVersionConflict } from '../../../frontend/src/utils/fetch-utils';
import type { EventData, CalendarData, Reminder } from './calendar-service';
import './calendar-reminder-editor';
import type { CalendarReminderEditor } from './calendar-reminder-editor';
import '../../../frontend/src/components/ui-modal';
import '../../../frontend/src/components/alps-input';
import type { AlpsInput } from '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-select';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-address-input';
import type { AlpsAddressInput } from '../../../frontend/src/components/alps-address-input';
import '../../../frontend/src/components/ui-confirm';
import { modalButtonStyles } from '../../../frontend/src/components/ui-modal';
import { isolatedCaption, isolatedSentence } from '../../../frontend/src/utils/bidi';
import { motionStyles } from '../../../frontend/src/utils/motion';

@customElement('calendar-event-modal')
export class CalendarEventModal extends LitElement {
    @consume({ context: i18nContext })
    i18nStore!: I18nStore;
    @consume({ context: settingsContext })
    settingsStore!: SettingsStore;

    @property({ type: Object }) event?: EventData;
    @property({ type: Boolean }) editingSeries = false;
    @property({ type: Boolean }) editingOccurrence = false;
    @property({ type: Object }) initialDate?: Date;
    /** What the click that opened the editor meant, when the view knows: a day
     * cell or the all-day strip says true, a time slot says false. */
    @property({ type: Boolean }) initialAllDay?: boolean;
    @property({ type: Array }) calendars: CalendarData[] = [];
    @property({ type: Boolean }) open = false;
    /** Who tells the guests about a change: the calendar server, or alps by email. */
    @property({ type: String }) scheduling: 'server' | 'email' = 'email';

    @state() summary = '';
    @state() location = '';
    @state() conferenceLink = '';
    @state() classification = '';
    @state() calendarPath = '';
    @state() description = '';
    @state() startDate = '';
    @state() startTime = '';
    @state() endDate = '';
    @state() endTime = '';
    @state() isAllDay = false;
    @state() isSaving = false;
    @state() rruleFreq = '';
    @state() originalRRule = '';
    @state() reminders: Reminder[] = [];
    private remindersChanged = false;
    /** The guest list, as the address field spells it. */
    @state() attendees: string[] = [];
    /** Asking whether to email the guests the changes. */
    @state() askNotify = false;

    static styles = [
        motionStyles,
        modalButtonStyles,
        css`
            .form-group {
                margin-bottom: 16px;
            }
            .form-group label {
                display: block;
                font-size: 14px;
                font-weight: 500;
                margin-bottom: 6px;
                color: var(--text-primary, #111827);
            }
            .form-row {
                display: flex;
                gap: 12px;
            }
            .form-row > div {
                flex: 1;
            }
            alps-input {
                width: 100%;
            }
            textarea {
                width: 100%;
                box-sizing: border-box;
                padding: 8px 12px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 4px;
                font-family: inherit;
                font-size: 14px;
                resize: vertical;
                min-height: 80px;
                background: var(--bg-primary, #ffffff);
                color: var(--text-primary, #111827);
            }
            /* The transparent outline paints nothing here; forced colors,
               which drop the border colour and the shadow, give it a system
               colour. */
            textarea:focus {
                outline: 2px solid transparent;
                border-color: var(--accent-color, #2563eb);
                box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
            }
        `
    ];

    updated(changedProperties: Map<string, any>) {
        if (changedProperties.has('open') && this.open) {
            const pad = (n: number) => n.toString().padStart(2, '0');
            
            this.askNotify = false;
            this.attendees = (this.event?.attendees ?? []).map(addressOfPerson);
            this.conferenceLink = this.event?.conferenceLink ?? '';
            this.classification = this.event?.classification ?? '';
            this.reminders = this.event?.reminders ?? [];
            this.remindersChanged = false;
            if (this.event) {
                this.summary = this.event.summary || '';
                this.location = this.event.location || '';
                this.description = this.event.description || '';
                this.calendarPath = this.event.calendarPath || (this.calendars.length > 0 ? this.calendars[0].path : '');
                const isAllDay = isAllDayEvent(this.event);
                this.isAllDay = isAllDay;
                
                if (this.event.rrule) {
                    this.originalRRule = this.event.rrule;
                    if (this.event.rrule === 'FREQ=DAILY') this.rruleFreq = 'DAILY';
                    else if (this.event.rrule === 'FREQ=WEEKLY') this.rruleFreq = 'WEEKLY';
                    else if (this.event.rrule === 'FREQ=MONTHLY') this.rruleFreq = 'MONTHLY';
                    else if (this.event.rrule === 'FREQ=YEARLY') this.rruleFreq = 'YEARLY';
                    else this.rruleFreq = 'CUSTOM';
                } else {
                    this.originalRRule = '';
                    this.rruleFreq = '';
                }

                if (isAllDay) {
                    const start = new Date(this.event.start);
                    this.startDate = `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}-${pad(start.getUTCDate())}`;
                    this.startTime = '00:00';

                    const end = new Date(this.event.end);
                    end.setUTCDate(end.getUTCDate() - 1);
                    this.endDate = `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`;
                    // An event another client wrote with no length would
                    // otherwise open ending the day before it starts.
                    if (this.endDate < this.startDate) this.endDate = this.startDate;
                    this.endTime = '00:00';
                } else {
                    const start = new Date(this.event.start);
                    this.startDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
                    this.startTime = `${pad(start.getHours())}:${pad(start.getMinutes())}`;

                    const end = new Date(this.event.end);
                    this.endDate = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
                    this.endTime = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
                }
            } else {
                this.summary = '';
                this.location = '';
                this.description = '';
                this.originalRRule = '';
                this.rruleFreq = '';
                this.calendarPath = writableCalendars(this.calendars)[0]?.path ?? '';
                const start = this.initialDate ? new Date(this.initialDate) : new Date();
                
                // Stated by the view that was clicked. A midnight start is only the
                // fallback for a caller that does not say; read on its own, it made
                // the 00:00 row of the week and day grids open the all-day form.
                const isFullDayClick = this.initialAllDay !== undefined
                    ? this.initialAllDay
                    : this.initialDate && start.getHours() === 0 && start.getMinutes() === 0;
                
                if (isFullDayClick) {
                    this.isAllDay = true;
                    this.startDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
                    this.startTime = '00:00';
                    this.endDate = this.startDate;
                    this.endTime = '00:00';
                } else {
                    this.isAllDay = false;
                    if (!this.initialDate) {
                        start.setMinutes(0, 0, 0);
                        start.setHours(start.getHours() + 1);
                    }
                    this.startDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
                    this.startTime = `${pad(start.getHours())}:${pad(start.getMinutes())}`;

                    const minutes = calendarEventDuration(this.settingsStore?.getState().calendarEventDuration);
                    const end = new Date(start.getTime() + minutes * 60_000);
                    this.endDate = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
                    this.endTime = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
                }
            }
        } else if (this.open && !this.event && changedProperties.has('calendars') && !this.canSaveToCalendar) {
            this.calendarPath = writableCalendars(this.calendars)[0]?.path ?? '';
        }
    }

    private handleCancel() {
        this.open = false;
        this.dispatchEvent(new CustomEvent('close'));
    }

    /** The form's start and end, as the server takes them. */
    private formTimes(): { startISO: string; endISO: string } {
        if (this.isAllDay) {
            const endD = new Date(`${this.endDate}T00:00:00.000Z`);
            endD.setUTCDate(endD.getUTCDate() + 1);
            return { startISO: `${this.startDate}T00:00:00.000Z`, endISO: endD.toISOString() };
        }
        return {
            startISO: new Date(`${this.startDate}T${this.startTime || '00:00'}`).toISOString(),
            endISO: new Date(`${this.endDate}T${this.endTime || '00:00'}`).toISOString(),
        };
    }

    /**
     * Sets the start, and takes the end along when the start moves past it:
     * the end date up to the start date and, on that one day, the end time up
     * to the start time. Left behind, the end made an event that finishes
     * before it begins.
     */
    private setStart(change: { startDate?: string; startTime?: string; isAllDay?: boolean }) {
        Object.assign(this, change);
        if (this.startDate && this.endDate < this.startDate) this.endDate = this.startDate;
        if (!this.isAllDay && this.startDate && this.endDate === this.startDate
            && this.startTime && this.endTime && this.endTime < this.startTime) {
            this.endTime = this.startTime;
        }
    }

    /** Whether the form ends before it starts, which no event can. */
    private endsBeforeStart(): boolean {
        if (this.isAllDay) return this.endDate < this.startDate;
        const { startISO, endISO } = this.formTimes();
        return new Date(endISO).getTime() < new Date(startISO).getTime();
    }

    /**
     * Someone else's meeting: its guest list is its organizer's. That is one
     * the user is invited to, and also a colleague's in a calendar shared
     * with the user, which names an organizer and not the user at all; the
     * server keeps the guests of both as they are, whatever is sent.
     */
    private get othersMeeting(): boolean {
        const event = this.event;
        return event?.role === 'attendee' || (!!event?.organizer && event.role !== 'organizer');
    }

    private get canSaveToCalendar(): boolean {
        const calendar = this.calendars.find(c => c.path === this.calendarPath);
        return this.event ? !this.event.readOnly && !calendar?.readOnly : !!calendar && !calendar.readOnly;
    }

    private async handleSave() {
        // A guest typed and not yet a pill is one the user means to invite,
        // whether or not the press on Save took the focus from the field.
        this.shadowRoot?.querySelector<AlpsAddressInput>('alps-address-input.guests')?.commitPending();
        if (!this.summary.trim() || !this.startDate || !this.endDate) return;
        const link = this.conferenceLink.trim();
        const linkInput = this.shadowRoot?.querySelector<AlpsInput>('#event-conference-link');
        if (linkInput) {
            linkInput.setCustomValidity(link && !meetingWebHref(link)
                ? this.i18nStore.t('calendar.invalidMeetingLink', { http: 'http://', https: 'https://' })
                : '');
            if (!linkInput.reportValidity()) return;
        }
        const reminderEditor = this.shadowRoot?.querySelector<CalendarReminderEditor>('calendar-reminder-editor');
        if (reminderEditor && !reminderEditor.reportValidity()) return;
        // Said here, in the user's words: the server refuses an event that
        // ends before it starts with a failure that does not say why, or
        // quietly makes an all-day one a single day.
        if (this.endsBeforeStart()) {
            window.dispatchEvent(new CustomEvent('show-toast', {
                detail: { message: this.i18nStore?.t('calendar.endBeforeStart'), type: 'error', duration: 8000 }
            }));
            return;
        }
        if (!this.canSaveToCalendar) return;
        // A change to a meeting that already has guests is theirs to hear about
        // or not; a new meeting's guests are invited, which is what adding them
        // asked for.
        // An event that is over, and stays over, tells nobody: moved to a time
        // still to come, it is news again.
        const staysOver = !!this.event?.ended && new Date(this.formTimes().endISO) <= new Date();
        if (this.event?.path && !this.othersMeeting && tellsSomeone({ ...this.event, ended: staysOver }, this.scheduling)) {
            this.askNotify = true;
            return;
        }
        await this.save();
    }

    private async save(notify?: boolean) {
        this.askNotify = false;
        if (!this.canSaveToCalendar) return;
        this.isSaving = true;

        try {
            const { startISO, endISO } = this.formTimes();
            const link = this.conferenceLink.trim();

            let rruleStr: string | undefined = undefined;
            if (this.rruleFreq === 'CUSTOM') {
                rruleStr = this.originalRRule;
            } else if (this.rruleFreq) {
                rruleStr = `FREQ=${this.rruleFreq}`;
            }

            const payload = {
                summary: this.summary,
                location: this.location,
                conferenceLink: this.othersMeeting || link === (this.event?.conferenceLink ?? '')
                    ? undefined
                    : link ? meetingWebHref(link) : '',
                classification: this.classification === (this.event?.classification ?? '') ? undefined : this.classification,
                description: this.description,
                start: startISO,
                end: endISO,
                allDay: this.isAllDay,
                calendarPath: this.calendarPath,
                rrule: this.editingOccurrence ? undefined : rruleStr,
                recurrenceId: this.editingOccurrence ? this.event?.recurrenceId : undefined,
                reminders: this.remindersChanged ? this.reminders : undefined,
                // The version this editor opened; see EventData.etag.
                etag: this.event?.etag,
                // Left out for someone else's meeting, whose list stays as it is.
                attendees: this.othersMeeting || this.editingOccurrence
                    ? undefined
                    : this.attendees.map(personFromAddress).filter((p): p is NonNullable<typeof p> => p !== null),
                notify,
                lang: this.i18nStore?.getLanguage?.()
            };

            const saved = this.event && this.event.path
                ? await calendarService.updateEvent(this.event.path, payload)
                : await calendarService.createEvent(payload);

            if (saved?.sendFailed) {
                window.dispatchEvent(new CustomEvent('show-toast', {
                    detail: { message: this.i18nStore?.t('invitations.notTold'), type: 'error', duration: 8000 }
                }));
            }
            this.open = false;
            this.dispatchEvent(new CustomEvent('saved'));
        } catch (e) {
            // Refused rather than failed: the event was saved elsewhere while
            // this editor was open, or deleted there. "Could not be saved"
            // invites pressing Save again; the page re-reads instead, so
            // reopening shows what the other device wrote, and the typed edit
            // stays here until closed.
            const gone = isGone(e);
            const conflict = gone || isVersionConflict(e);
            if (!gone) console.error('Failed to save event', e);
            if (conflict) this.dispatchEvent(new CustomEvent('conflict'));
            const key = gone ? 'calendar.deletedElsewhere' : conflict ? 'calendar.saveConflict' : 'calendar.saveEventFailed';
            window.dispatchEvent(new CustomEvent('show-toast', {
                detail: { message: this.i18nStore?.t(key), type: 'error', duration: 8000 }
            }));
        } finally {
            this.isSaving = false;
        }
    }

    render() {
        if (!this.open) return html``;
        const heading = this.editingOccurrence ? 'calendar.editOccurrence'
            : this.editingSeries ? 'calendar.editSeries' : this.event ? 'calendar.editEvent' : 'calendar.newEvent';
        const choices = this.event ? this.calendars : writableCalendars(this.calendars);

        const guestNotes = new Map(this.event?.attendees?.map(guest => [
            guest.email.toLowerCase(),
            this.i18nStore?.t(`invitations.statuses.${statusKey(guest.status)}`) ?? '',
        ]));

        const classifications = Array.from(EVENT_CLASSIFICATIONS, ([value, key]) => ({
            value, label: this.i18nStore?.t(key) ?? key,
        }));
        const originalClass = this.event?.classification;
        if (originalClass && !EVENT_CLASSIFICATIONS.has(originalClass)) {
            classifications.push({ value: originalClass, label: originalClass });
        }

        return html`
            <ui-modal 
                heading="${this.i18nStore?.t(heading)}"
                width="450px"
                ?dismissible=${!this.isSaving}
                @cancel=${this.handleCancel}
            >
                <div class="form-group">
                    <!-- Each label names its field: a bare one was tied to nothing. -->
                    <label for="event-summary">${this.i18nStore?.t('calendar.summary')}</label>
                    <alps-input 
                        id="event-summary"
                        label=${this.i18nStore?.t('calendar.summary')}
                        .value=${this.summary} 
                        @input=${(e: any) => this.summary = e.target.value}
                        placeholder=${this.i18nStore?.t('calendar.eventTitle')}
                    ></alps-input>
                </div>

                ${choices.length > 1 ? html`
                    <div class="form-group">
                        <label for="event-calendar">${this.i18nStore?.t('calendar.calendar')}</label>
                        <alps-select
                            id="event-calendar"
                            label=${this.i18nStore?.t('calendar.calendar')}
                            .value=${this.calendarPath}
                            .options=${choices.map(c => ({ value: c.path, label: c.name }))}
                            @change=${(e: Event) => { this.calendarPath = (e.target as HTMLSelectElement).value; }}
                            ?disabled=${!!this.event}
                        ></alps-select>
                    </div>
                ` : ''}

                ${this.editingOccurrence ? '' : this.othersMeeting ? html`
                    <div class="form-group organized-by">
                        ${isolatedSentence(this.i18nStore, 'invitations.organizedBy', {
                            name: this.event?.organizer ? isolatedCaption(this.event.organizer.name, this.event.organizer.email) : '',
                        })}
                    </div>
                ` : html`
                    <div class="form-group">
                        <label for="event-guests">${this.i18nStore?.t('invitations.guests')}</label>
                        <alps-address-input
                            id="event-guests"
                            class="guests"
                            label=${this.i18nStore?.t('invitations.guests')}
                            .addresses=${this.attendees}
                            .addressNotes=${guestNotes}
                            @addresses-changed=${(e: CustomEvent) => { this.attendees = e.detail.addresses; }}
                        ></alps-address-input>
                    </div>
                `}

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-start-date">${this.i18nStore?.t('calendar.startDate')}</label>
                        <alps-input 
                            id="event-start-date"
                            label=${this.i18nStore?.t('calendar.startDate')}
                            type="date"
                            .value=${this.startDate} 
                            @input=${(e: any) => this.setStart({ startDate: e.target.value })}
                        ></alps-input>
                    </div>
                    ${!this.isAllDay ? html`
                    <div class="form-group">
                        <label for="event-start-time">${this.i18nStore?.t('calendar.time')}</label>
                        <!-- Named "Start time", though its label reads "Time": so is the end's. -->
                        <alps-input 
                            id="event-start-time"
                            label=${this.i18nStore?.t('calendar.startTime')}
                            type="time"
                            .value=${this.startTime} 
                            @input=${(e: any) => this.setStart({ startTime: e.target.value })}
                        ></alps-input>
                    </div>
                    ` : ''}
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-end-date">${this.i18nStore?.t('calendar.endDate')}</label>
                        <alps-input 
                            id="event-end-date"
                            label=${this.i18nStore?.t('calendar.endDate')}
                            type="date"
                            .value=${this.endDate} 
                            @input=${(e: any) => this.endDate = e.target.value}
                        ></alps-input>
                    </div>
                    ${!this.isAllDay ? html`
                    <div class="form-group">
                        <label for="event-end-time">${this.i18nStore?.t('calendar.time')}</label>
                        <alps-input 
                            id="event-end-time"
                            label=${this.i18nStore?.t('calendar.endTime')}
                            type="time"
                            .value=${this.endTime} 
                            @input=${(e: any) => this.endTime = e.target.value}
                        ></alps-input>
                    </div>
                    ` : ''}
                </div>

                <div class="form-group" style="display: flex; align-items: center; gap: 8px;">
                    <input type="checkbox" id="allday-checkbox" .checked=${this.isAllDay} @change=${(e: any) => this.setStart({ isAllDay: e.target.checked })}>
                    <label for="allday-checkbox" style="margin-bottom: 0; cursor: pointer;">${this.i18nStore?.t('calendar.allDay')}</label>
                </div>

                ${!this.editingOccurrence ? html`<div class="form-group">
                    <label for="event-repeat">${this.i18nStore?.t('calendar.repeat')}</label>
                    <alps-select
                        id="event-repeat"
                        label=${this.i18nStore?.t('calendar.repeat')}
                        .value=${this.rruleFreq}
                        .options=${[
                            { value: '', label: this.i18nStore?.t('calendar.repeatNone') },
                            { value: 'DAILY', label: this.i18nStore?.t('calendar.repeatDaily') },
                            { value: 'WEEKLY', label: this.i18nStore?.t('calendar.repeatWeekly') },
                            { value: 'MONTHLY', label: this.i18nStore?.t('calendar.repeatMonthly') },
                            { value: 'YEARLY', label: this.i18nStore?.t('calendar.repeatYearly') },
                            ...(this.rruleFreq === 'CUSTOM' ? [{ value: 'CUSTOM', label: this.i18nStore?.t('calendar.repeatCustom') }] : [])
                        ]}
                        @change=${(e: any) => this.rruleFreq = e.target.value}
                    ></alps-select>
                </div>` : ''}

                <div class="form-group">
                    <label for="event-location">${this.i18nStore?.t('calendar.location')}</label>
                    <alps-input 
                        id="event-location"
                        label=${this.i18nStore?.t('calendar.location')}
                        .value=${this.location} 
                        @input=${(e: any) => this.location = e.target.value}
                        placeholder=${this.i18nStore?.t('calendar.addLocation')}
                    ></alps-input>
                </div>

                ${this.othersMeeting ? '' : html`
                    <div class="form-group">
                        <label for="event-conference-link">${this.i18nStore?.t('calendar.meetingLink')}</label>
                        <alps-input
                            id="event-conference-link"
                            type="url"
                            label=${this.i18nStore?.t('calendar.meetingLink')}
                            .value=${this.conferenceLink}
                            @input=${(e: Event) => {
                                const input = e.currentTarget as AlpsInput;
                                input.setCustomValidity('');
                                this.conferenceLink = input.value;
                            }}
                        ></alps-input>
                    </div>
                `}

                <div class="form-group">
                    <label for="event-description">${this.i18nStore?.t('calendar.description')}</label>
                    <textarea dir="auto" 
                        id="event-description"
                        .value=${this.description} 
                        @input=${(e: any) => this.description = e.target.value}
                        placeholder=${this.i18nStore?.t('calendar.addDescription')}
                    ></textarea>
                </div>

                <div class="form-group">
                    <label for="event-classification">${this.i18nStore?.t('calendar.classification')}</label>
                    <alps-select
                        id="event-classification"
                        label=${this.i18nStore?.t('calendar.classification')}
                        .value=${this.classification}
                        .options=${classifications}
                        @change=${(e: Event) => this.classification = (e.target as HTMLSelectElement).value}
                    ></alps-select>
                </div>

                <calendar-reminder-editor
                    .i18nStore=${this.i18nStore}
                    .reminders=${this.reminders}
                    .otherReminders=${this.event?.otherReminders ?? false}
                    @reminders-changed=${(event: CustomEvent<Reminder[]>) => {
                        this.reminders = event.detail;
                        this.remindersChanged = true;
                    }}
                ></calendar-reminder-editor>

                <div slot="actions">
                    <alps-button variant="text" @click=${this.handleCancel} ?disabled=${this.isSaving}>
                        ${this.i18nStore?.t('general.cancel')}
                    </alps-button>
                    <alps-button variant="primary" @click=${this.handleSave} ?disabled=${this.isSaving || !this.summary || !this.canSaveToCalendar} ?spinning=${this.isSaving}>
                        ${this.i18nStore?.t('general.save')}
                    </alps-button>
                </div>
            </ui-modal>

            ${this.askNotify ? html`
                <ui-confirm
                    heading=${this.i18nStore?.t('invitations.notifyTitle')}
                    message=${this.i18nStore?.t('invitations.notifyChanges')}
                    confirmText=${this.i18nStore?.t('invitations.send')}
                    secondaryText=${this.i18nStore?.t('invitations.dontSend')}
                    @confirm=${() => this.save(true)}
                    @secondary=${() => this.save(false)}
                    @cancel=${() => { this.askNotify = false; }}
                ></ui-confirm>
            ` : ''}
        `;
    }
}
