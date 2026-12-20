import { browserCalendarZone, calendarZoneContext, nextCalendarDay } from '../../../frontend/src/utils/calendar-zone';
import type { EventTimes } from './calendar-drag';
import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { calendarDisplayZone, calendarEventDuration, settingsContext, type SettingsStore } from '../../../frontend/src/store/settings-store';
import { addressOfPerson, calendarService, EVENT_CLASSIFICATIONS, EventWallTimeError, holdsEvents, isAllDayEvent, localDateKey, meetingWebHref, personFromAddress, SERIES_NOTIFY_UNAVAILABLE, SeriesZoneUnsupported, SPLIT_COPY_CHANGED, tellsSomeone, writableCalendars } from './calendar-service';
import { announceCalendarMailSubmission, statusKey, type CalendarResourceType } from './invitation-service';
import { HttpStatusError, isGone, isVersionConflict } from '../../../frontend/src/utils/fetch-utils';
import type { AvailabilityInput, AvailabilityResult, EventData, CalendarData, DirectorySuggestion, EventEditField, EventInput, EventResolution, Reminder, RepeatRule, SeriesZoneOccurrence, SeriesZonePreview } from './calendar-service';
import { eventDifferences, guardedResolution } from './event-conflict';
import './calendar-reminder-editor';
import type { CalendarReminderEditor } from './calendar-reminder-editor';
import '../../../frontend/src/components/ui-modal';
import '../../../frontend/src/components/alps-detail-panel';
import '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-textarea';
import type { AlpsInput } from '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-select';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-address-input';
import type { AlpsAddressInput } from '../../../frontend/src/components/alps-address-input';
import '../../../frontend/src/components/ui-confirm';
import { isolatedCaption, isolatedSentence } from '../../../frontend/src/utils/bidi';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { TimeFormatController } from '../../../frontend/src/utils/time-format-controller';
import { calendarTimeEntry } from './calendar-time-entry';
import { UnsavedEditHold } from '../../../frontend/src/utils/kept-edits';
import { checkboxStyles } from '../../../frontend/src/utils/checkbox-styles';

type TimeField = 'start' | 'end';

interface SeriesZoneDraft {
    timeZone: string;
    wallTime: string;
    preview?: SeriesZonePreview;
    error?: string;
}

const namedTimeZones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];

const repeatFrequencies = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const;
const weekdays = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;
const repeatLimit = 9999;

function sameRepeat(next: RepeatRule, original?: RepeatRule): boolean {
    return next.frequency === original?.frequency && next.interval === original.interval
        && next.count === original.count && next.untilDate === original.untilDate
        && (next.weekdays ?? []).join(',') === (original.weekdays ?? []).join(',');
}

type ConflictChoice = 'draft' | 'latest';

interface ConflictReview {
    draft: EventInput;
    latest?: EventData;
    choices: Partial<Record<EventEditField, ConflictChoice>>;
    loading?: boolean;
    error?: string;
}

/** The instant as the server takes it, or the value itself if it names none. */
function instant(value: string): string {
    const date = new Date(value);
    return Number.isNaN(+date) ? value : date.toISOString();
}

function strongVersion(etag?: string): etag is string {
    const version = etag?.replace(/^"|"$/g, '');
    return !!version && !version.startsWith('W/');
}

/**
 * An event's editor, in the narrow panel beside the calendar where the event
 * is read (see EventPanel). It opens on `event`, or on a new event from
 * `initialDate`, `initialHour` and `initialAllDay`; the page draws a new
 * editor for every edit begun.
 *
 * As in the task panel, the toolbar names what is edited, and Save or Cancel
 * at the panel's foot end the edit; there is no close button. Escape and a
 * phone's back arrow do what Cancel does. Leaving an edit with changes not
 * yet saved asks first (see confirmLeave).
 *
 * Sends `saved` once the event is stored, with the `path` it is stored at
 * (none when the version stored was kept as it was), `cancel-edit` once the
 * edit is left without saving, and `conflict` when the server refused a save
 * because the event changed or went elsewhere.
 */
@customElement('calendar-event-editor')
export class CalendarEventEditor extends LitElement {
    @consume({ context: calendarZoneContext, subscribe: true })
    @state() private displayZone = browserCalendarZone;

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;
    @consume({ context: settingsContext })
    settingsStore!: SettingsStore;

    @property({ type: Object }) event?: EventData;
    @property({ attribute: false }) initialFocus: 'title' | 'creation' = 'title';
    @property({ attribute: false }) returnFocusTo?: HTMLElement | null;
    @state() private hasCreation = false;
    /** The zone shown by the fields and the exact instants they were drawn from. */
    private fieldZone = browserCalendarZone;
    private drawn?: { fields: EventTimes & { allDay: boolean }; times: EventTimes };
    private hasTimedFields = false;
    @property({ type: Boolean }) editingSeries = false;
    @property({ type: Boolean }) editingOccurrence = false;
    @property({ type: Boolean }) editingFollowing = false;
    @property({ type: Object }) initialDate?: Date;
    @property({ attribute: false }) initialHour?: number;
    /** What the click that opened the editor meant, when the view knows: a day
     * cell or the all-day strip says true, a time slot says false. */
    @property({ type: Boolean }) initialAllDay?: boolean;
    @property({ type: Array }) calendars: CalendarData[] = [];
    @property({ type: String }) defaultEventCalendar = '';
    /** A back arrow in the toolbar, for a phone, where the panel takes the screen. */
    @property({ type: Boolean }) back = false;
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
    @state() private timeDrafts: Partial<Record<TimeField, string>> = {};
    @state() private invalidTimes: Partial<Record<TimeField, boolean>> = {};
    @state() private announcedTimeError?: TimeField;
    @state() isAllDay = false;
    @state() isSaving = false;
    @state() rruleFreq = '';
    @state() originalRRule = '';
    @state() private repeatInterval = '1';
    @state() private repeatDays: string[] = [];
    @state() private repeatEnd: 'never' | 'count' | 'until' = 'never';
    @state() private repeatCount = '1';
    @state() private repeatUntil = '';
    @state() private creationZone = 'UTC';
    private browserZone = 'UTC';
    private creationZoneOptions: { value: string; label: string }[] = [];
    @state() private conversion?: SeriesZoneDraft;
    private openedRepeat?: RepeatRule;
    @state() reminders: Reminder[] = [];
    private remindersChanged = false;
    /** The guest list, as the address field spells it. */
    @state() attendees: string[] = [];
    @state() private resourceTypes = new Map<string, CalendarResourceType>();
    /** Asking whether to email the guests the changes. */
    @state() askNotify = false;
    /** A save the server could not send to the guests, kept to retry without sending. */
    @state() private notifyRefused?: { resolution?: EventResolution };
    private calendarChosen = false;
    @state() private conflict?: ConflictReview;
    private clock = new TimeFormatController(this);
    /** The guests' availability for the guests and times it was read for. */
    @state() private availability?: { key: string; result: AvailabilityResult };
    private availabilityRead?: AbortController;
    /** The guests and times whose availability is being read, or was. */
    private availabilityKey?: string;
    private availabilityTimer?: ReturnType<typeof setTimeout>;
    /** How long after the guests or the times last changed their availability is read. */
    static availabilityDelay = 600;
    /** Asking whether to discard unsaved changes; see confirmLeave. */
    @state() private askDiscard = false;
    private answerDiscard?: (discard: boolean) => void;
    /** Saved: the page takes the editor away, and nothing here is saved again. */
    @state() private finished = false;
    /** The form as it opened, to tell whether anything was changed. */
    private opened = '';
    /** An unsaved edit holds automatic reloads back, and the browser asks
     * before the tab goes. */
    readonly unsavedEdit = new UnsavedEditHold(this, () => this.dirty);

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
            .actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                width: 100%;
            }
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
            .form-group.all-day {
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .form-group.all-day label {
                margin-bottom: 0;
                cursor: pointer;
            }
            .form-row {
                display: flex;
                gap: 12px;
            }
            .form-row > div {
                flex: 1;
                min-inline-size: 0;
            }
            .time-announcement {
                position: absolute;
                inline-size: 1px;
                block-size: 1px;
                overflow: hidden;
                clip-path: inset(50%);
            }
            .repeat-options fieldset {
                border: 0;
                padding: 0;
                margin-inline: 0;
                min-inline-size: 0;
            }
            .repeat-options legend {
                font-size: 14px;
                font-weight: 500;
                margin-block-end: 6px;
            }
            .repeat-options .number {
                inline-size: 7rem;
                max-inline-size: 100%;
            }
            .repeat-days {
                display: flex;
                flex-wrap: wrap;
                gap: 0 12px;
            }
            .repeat-choice {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            .repeat-choice label {
                display: inline-flex;
                align-items: center;
                margin-block-end: 0;
                min-block-size: 2rem;
            }
            .repeat-zone, .times-zone {
                font-size: 0.875rem;
                color: var(--text-secondary, #4b5563);
            }
            .times-zone {
                margin-block: 0 16px;
            }
            alps-input {
                width: 100%;
            }
            .conflict-review { margin-block-end: 12px; }
            .conflict-review h3 { font-size: 15px; margin-block: 0 8px; }
            .conflict-review .buttons { display: flex; flex-wrap: wrap; gap: 8px; }
            .conflict-field { margin-block: 12px; }
            .conflict-field label { font-weight: 600; }
            .conflict-field dl { margin-block: 4px 8px; }
            .conflict-field dt { color: var(--text-secondary); font-size: 13px; }
            .conflict-field dd {
                margin-inline-start: 0;
                margin-block-end: 4px;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }
        `
    ];

    willUpdate() {
        if (!this.hasUpdated) {
            this.hasCreation = [...this.children].some(el => el.getAttribute('slot') === 'creation');
            this.start();
            return;
        }
        if (this.fieldZone === this.displayZone || !this.event || this.event.floating || !this.startDate || !this.endDate) return;

        // An all-day event's dates are the same in every zone, and so is the
        // 00:00 kept behind them for when it is made timed: the zone follows
        // with nothing to redraw. If the editor has shown timed fields, keep
        // their zone until it can redraw their instants in the new zone.
        if (this.isAllDay) {
            if (!this.hasTimedFields) this.fieldZone = this.displayZone;
            return;
        }

        // Keep pending text and its zone label together. Committing the
        // last draft requests another update, which can redraw both fields.
        if (this.timeDrafts.start !== undefined || this.timeDrafts.end !== undefined) return;
        // The same times, spelled in another zone: not a change of the user's.
        const untouched = this.formState() === this.opened;
        const times = this.formTimes();
        this.fieldZone = this.displayZone;
        this.showTimes(times);
        this.drawn = { fields: this.timeFields(), times };
        if (untouched) this.opened = this.formState();
    }

    /** Fills the form from the event, or for a new one from where it was asked for. */
    private start() {
        this.fieldZone = this.displayZone;
        const pad = (n: number) => n.toString().padStart(2, '0');
        this.calendarChosen = false;

        this.askNotify = false;
        this.notifyRefused = undefined;
        this.conversion = undefined;
        this.conflict = undefined;
        this.timeDrafts = {};
        this.invalidTimes = {};
        this.announcedTimeError = undefined;
        this.browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        this.creationZone = calendarDisplayZone(this.settingsStore?.getState().calendarDisplayZone) || this.browserZone;
        this.creationZoneOptions = [...new Set([this.creationZone, this.browserZone, 'UTC', ...namedTimeZones])].sort()
            .map(zone => ({ value: zone, label: zone }));
        this.resetRepeat();
        this.attendees = (this.event?.attendees ?? []).map(addressOfPerson);
        const types = new Map<string, CalendarResourceType>();
        for (const attendee of this.event?.attendees ?? []) {
            if (attendee.userType) types.set(attendee.email.toLowerCase(), attendee.userType);
        }
        this.resourceTypes = types;
        this.conferenceLink = this.event?.conferenceLink ?? '';
        this.classification = this.event?.classification ?? '';
        this.reminders = this.event?.reminders ?? [];
        this.remindersChanged = false;
        if (this.event) {
            const dates = this.event;
            this.summary = this.event.summary || '';
            this.location = this.event.location || '';
            this.description = this.event.description || '';
            this.calendarPath = this.event.calendarPath || (this.calendars.length > 0 ? this.calendars[0].path : '');
            const isAllDay = isAllDayEvent(this.event);
            this.isAllDay = isAllDay;

            if (isAllDay) {
                const start = new Date(dates.start);
                this.startDate = `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}-${pad(start.getUTCDate())}`;
                this.startTime = '00:00';

                const end = new Date(dates.end);
                end.setUTCDate(end.getUTCDate() - 1);
                this.endDate = `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`;
                // An event another client wrote with no length would
                // otherwise open ending the day before it starts.
                if (this.endDate < this.startDate) this.endDate = this.startDate;
                this.endTime = '00:00';
            } else if (this.event.floating) {
                this.startDate = dates.start.slice(0, 10);
                this.startTime = dates.start.slice(11, 16);
                this.endDate = dates.end.slice(0, 10);
                this.endTime = dates.end.slice(11, 16);
            } else {
                this.showTimes(dates);
            }
        } else {
            this.summary = '';
            this.location = '';
            this.description = '';
            this.calendarPath = this.initialCalendarPath();
            const now = new Date();
            let day = this.initialDate ?? this.displayZone.date(now);

            // Stated by the view that was clicked. A midnight start is only the
            // fallback for a caller that does not say; read on its own, it made
            // the 00:00 row of the week and day grids open the all-day form.
            const isFullDayClick = this.initialAllDay !== undefined
                ? this.initialAllDay
                : this.initialDate && this.initialHour === undefined && day.getHours() === 0 && day.getMinutes() === 0;

            if (isFullDayClick) {
                this.isAllDay = true;
                this.startDate = localDateKey(day);
                this.startTime = '00:00';
                this.endDate = this.startDate;
                this.endTime = '00:00';
            } else {
                this.isAllDay = false;
                const minutesPerDay = 24 * 60;
                const clock = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
                const start = this.initialDate
                    ? (this.initialHour ?? day.getHours()) * 60 + (this.initialHour === undefined ? day.getMinutes() : 0)
                    : (Math.floor(this.displayZone.minutes(now) / 60) + 1) * 60;
                if (start >= minutesPerDay) day = nextCalendarDay(day);
                const end = start % minutesPerDay + calendarEventDuration(this.settingsStore?.getState().calendarEventDuration);
                this.startDate = localDateKey(day);
                this.startTime = clock(start);
                this.endDate = localDateKey(end >= minutesPerDay ? nextCalendarDay(day) : day);
                this.endTime = clock(end);
            }
        }
        const timed = !!this.event && !this.isAllDay && !this.event.floating;
        const shown = timed ? { start: instant(this.event!.start), end: instant(this.event!.end) } : undefined;
        this.drawn = shown && { fields: this.timeFields(), times: shown };
        this.hasTimedFields = !this.isAllDay;
        this.opened = this.formState();
    }

    connectedCallback() {
        super.connectedCallback();
        if (!this.hasAttribute('role')) this.setAttribute('role', 'region');
    }

    /** An edit begun starts in the title, or keeps focus on the creation switch after toggling. */
    firstUpdated() {
        if (this.initialFocus === 'creation') {
            this.focusCreation();
            return;
        }
        const summary = this.renderRoot.querySelector<AlpsInput>('#event-summary');
        // Once the field has drawn the input it hands the focus to.
        if (summary) void summary.updateComplete.then(() => summary.focus());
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

    updated(changedProperties: Map<string, any>) {
        const label = this.event ? this.event.summary || this.i18nStore?.t('calendar.noTitle') : this.i18nStore?.t('calendar.newEvent');
        if (label && this.getAttribute('aria-label') !== label) this.setAttribute('aria-label', label);
        if (!this.event && (changedProperties.has('calendars') || changedProperties.has('defaultEventCalendar'))) {
            if (!this.calendarChosen || !this.canSaveToCalendar) {
                this.calendarChosen = false;
                this.calendarPath = this.initialCalendarPath();
            }
        }
        if (changedProperties.has('conflict')) {
            const previous = changedProperties.get('conflict') as ConflictReview | undefined;
            if (this.conflict && (!previous || Boolean(previous.latest) !== Boolean(this.conflict.latest))) {
                this.renderRoot.querySelector<HTMLElement>('#event-conflict-heading')?.focus();
            }
        }
        this.followAvailability();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        clearTimeout(this.availabilityTimer);
        this.availabilityRead?.abort();
        this.availabilityKey = undefined;
        this.availability = undefined;
    }

    /**
     * The guests' availability is read by itself, a moment after the guests or
     * the times last changed, and shown on their pills. A change makes what was
     * read stale, so it goes at once.
     */
    private followAvailability() {
        const input = this.readsAvailability ? this.availabilityInput() : undefined;
        const key = input && JSON.stringify(input);
        if (key === this.availabilityKey) return;
        this.availabilityKey = key;
        clearTimeout(this.availabilityTimer);
        this.availabilityRead?.abort();
        if (this.availability) this.availability = undefined;
        if (!input || !key) return;
        this.availabilityTimer = setTimeout(() => void this.readAvailability(input, key),
            (this.constructor as typeof CalendarEventEditor).availabilityDelay);
    }

    private get readsAvailability(): boolean {
        return this.canChangeGuests && !(!this.editingOccurrence && this.event?.seriesDetailsOnly);
    }

    private async readAvailability(input: AvailabilityInput, key: string) {
        const request = new AbortController();
        this.availabilityRead = request;
        try {
            const result = await calendarService.checkAvailability(input, request.signal);
            if (!request.signal.aborted) this.availability = { key, result };
        } catch {
            // A hint, not an answer: none is shown when it cannot be read.
        }
    }

    /** Free or Busy, for a guest whose availability the calendar server gave. */
    private availabilityNote(email: string): string | undefined {
        const result = this.availability?.key === this.availabilityKey ? this.availability?.result : undefined;
        if (result?.status !== 'ok') return undefined;
        const status = result.guests?.find(guest => guest.email.toLowerCase() === email)?.status;
        return status === 'free' || status === 'busy' ? this.i18nStore?.t(`calendar.availability.${status}`) : undefined;
    }

    /** What the form holds, to compare with what it opened with. The
     * calendar counts once it is picked: until then it follows the list. */
    private formState(): string {
        return JSON.stringify([
            this.summary, this.location, this.conferenceLink, this.classification, this.description,
            this.calendarChosen && this.calendarPath, this.startDate, this.startTime, this.endDate, this.endTime,
            this.timeDrafts, this.isAllDay, this.rruleFreq, this.repeatInterval, this.repeatDays, this.repeatEnd,
            this.repeatCount, this.repeatUntil, this.creationZone, this.reminders, this.attendees,
        ]);
    }

    /** Whether the form holds a change not yet saved. */
    get dirty(): boolean {
        if (!this.hasUpdated || this.finished) return false;
        const typed = this.shadowRoot?.querySelector<AlpsAddressInput>('alps-address-input.guests')?.hasPendingAddress ?? false;
        return typed || this.formState() !== this.opened;
    }

    /**
     * Whether the edit may be left: at once when nothing is unsaved, and
     * otherwise once the user agrees to discard the changes. Not while a save
     * is on its way, which the page would otherwise lose track of.
     *
     * The page asks before it opens another event or task, or follows the
     * address elsewhere; the editor asks before its own Cancel and back.
     */
    confirmLeave(): Promise<boolean> {
        if (this.isSaving) return Promise.resolve(false);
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

    /** Cancel, Escape and a phone's back arrow: out of the edit, once nothing
     * the user wants is lost. */
    private handleCancel = async () => {
        if (await this.confirmLeave()) this.dispatchEvent(new CustomEvent('cancel-edit'));
    };

    /**
     * Draws a timed event's start and end in the display zone, as the grid,
     * the preview and the new-event editor show times, and as formTimes
     * reads them.
     */
    private showTimes(times: EventTimes) {
        const pad = (n: number) => n.toString().padStart(2, '0');
        const zone = this.fieldZone;
        const start = new Date(times.start);
        const end = new Date(times.end);
        this.startDate = localDateKey(zone.date(start));
        this.endDate = localDateKey(zone.date(end));
        const clock = (instant: Date) => {
            const minutes = zone.minutes(instant);
            return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
        };
        this.startTime = clock(start);
        this.endTime = clock(end);
    }

    private timeFields(): EventTimes & { allDay: boolean } {
        return { ...this.wallTimes(), allDay: this.isAllDay };
    }

    private availabilityInput(): AvailabilityInput | undefined {
        const emails = this.attendees.map(address => personFromAddress(address)?.email.toLowerCase())
            .filter((email): email is string => !!email);
        if (emails.length === 0 || !this.startDate || !this.endDate) return undefined;
        const attendees = [...new Set(emails)].map(email => ({ email }));
        if (this.creatingTimedEvent) {
            const { start, end } = this.wallTimes();
            if (!(start < end)) return undefined;
            return { start, end, timeZone: this.creationZone, attendees };
        }
        let start: Date;
        let end: Date;
        if (this.isAllDay) {
            start = this.fieldZone.startOfDay(new Date(`${this.startDate}T00:00:00`));
            end = this.fieldZone.startOfDay(nextCalendarDay(new Date(`${this.endDate}T00:00:00`)));
        } else {
            const times = this.formTimes();
            start = this.fieldZone.parseEventTime(times.start, this.event?.floating);
            end = this.fieldZone.parseEventTime(times.end, this.event?.floating);
        }
        if (!(start < end)) return undefined;
        return { start: start.toISOString(), end: end.toISOString(), attendees };
    }

    /** The form's start and end, as the server takes them. */
    private formTimes(): EventTimes {
        const { start, end } = this.wallTimes();
        const drawn = this.drawn?.fields.allDay === this.isAllDay ? this.drawn : undefined;
        if (this.isAllDay) {
            if (drawn && drawn.fields.start === start && drawn.fields.end === end) return { ...drawn.times };
            const endD = new Date(`${this.endDate}T00:00:00.000Z`);
            endD.setUTCDate(endD.getUTCDate() + 1);
            return { start: `${this.startDate}T00:00:00.000Z`, end: endD.toISOString() };
        }
        if (this.event?.floating) {
            const { start: stored, end: storedEnd } = this.event;
            return {
                start: stored.slice(0, 16) === start ? stored : `${start}:00`,
                end: storedEnd.slice(0, 16) === end ? storedEnd : `${end}:00`,
            };
        }
        const inZone = (date: string, time: string) => {
            const [hour, minute] = (time || '00:00').split(':').map(Number);
            return this.fieldZone.atTime(new Date(`${date}T00:00:00`), hour, minute).toISOString();
        };
        // The fields show minutes. An untouched endpoint keeps its seconds
        // and the original instance of a repeated clock hour.
        return {
            start: drawn && drawn.fields.start === start ? drawn.times.start : inZone(this.startDate, this.startTime),
            end: drawn && drawn.fields.end === end ? drawn.times.end : inZone(this.endDate, this.endTime),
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
        if (change.isAllDay === false) this.hasTimedFields = true;
        if (this.startDate && this.endDate < this.startDate) this.endDate = this.startDate;
        if (!this.isAllDay && this.startDate && this.endDate === this.startDate
            && this.startTime && this.endTime && this.endTime < this.startTime) {
            this.endTime = this.startTime;
            if (this.timeDrafts.end !== undefined || this.invalidTimes.end) {
                this.timeDrafts = { ...this.timeDrafts, end: undefined };
                this.invalidTimes = { ...this.invalidTimes, end: false };
                if (this.announcedTimeError === 'end') this.announcedTimeError = undefined;
            }
        }
    }

    private get timeEntry() {
        return calendarTimeEntry(this.i18nStore?.getIntlLanguage?.(), this.clock.hour12);
    }

    private updateTimeDraft(field: TimeField, value: string) {
        this.timeDrafts = { ...this.timeDrafts, [field]: value };
        if (this.invalidTimes[field] && this.timeEntry.parse(value)) {
            this.invalidTimes = { ...this.invalidTimes, [field]: false };
            if (this.announcedTimeError === field) this.announcedTimeError = undefined;
        }
    }

    private commitTime(field: TimeField): boolean {
        const draft = this.timeDrafts[field];
        if (draft === undefined) return true;
        const time = this.timeEntry.parse(draft);
        this.invalidTimes = { ...this.invalidTimes, [field]: time === undefined };
        if (time === undefined) return false;
        this.timeDrafts = { ...this.timeDrafts, [field]: undefined };
        if (field === 'start') this.setStart({ startTime: time });
        else this.endTime = time;
        return true;
    }

    private timeLabel(field: TimeField) {
        return this.i18nStore?.t(field === 'start' ? 'calendar.startTime' : 'calendar.endTime');
    }

    private renderTimeField(field: TimeField, time: string, entry: ReturnType<typeof calendarTimeEntry>, disabled = false) {
        const id = `event-${field}-time`;
        const example = entry.format('13:15');
        return html`
            <div class="form-group">
                <label for=${id}>${this.i18nStore?.t('calendar.time')}</label>
                <alps-input
                    id=${id}
                    label=${this.timeLabel(field)}
                    input-dir="ltr"
                    input-mode=${this.clock.hour12 ? 'text' : 'decimal'}
                    placeholder=${example}
                    ?disabled=${disabled}
                    .errorMessage=${this.invalidTimes[field] ? this.i18nStore?.t('calendar.invalidTime', { example }) : ''}
                    .value=${this.timeDrafts[field] ?? entry.format(time)}
                    required
                    @input=${(e: Event) => this.updateTimeDraft(field, (e.target as HTMLInputElement).value)}
                    @change=${() => {
                        this.announcedTimeError = this.commitTime(field) ? undefined : field;
                    }}
                ></alps-input>
            </div>
        `;
    }

    /** Whether the form ends before it starts, which no event can. */
    private endsBeforeStart(): boolean {
        if (this.isAllDay) return this.endDate < this.startDate;
        if (this.creatingTimedEvent || this.event?.floating) {
            const { start, end } = this.wallTimes();
            return end < start;
        }
        const { start, end } = this.formTimes();
        return new Date(end).getTime() < new Date(start).getTime();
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

    private get canChangeGuests(): boolean {
        return !this.othersMeeting && (!this.editingOccurrence || (!this.editingFollowing && this.event?.role === 'organizer'));
    }

    private writableEventCalendars(): CalendarData[] {
        return writableCalendars(this.calendars.filter(holdsEvents));
    }

    private initialCalendarPath(): string {
        const calendars = this.writableEventCalendars();
        return calendars.find(calendar => calendar.path === this.defaultEventCalendar)?.path ?? calendars[0]?.path ?? '';
    }

    private get canSaveToCalendar(): boolean {
        const calendar = this.calendars.find(c => c.path === this.calendarPath);
        return this.event ? !this.event.readOnly && !calendar?.readOnly : !!calendar && !calendar.readOnly && holdsEvents(calendar);
    }

    private get followingRepeatSource(): EventData | undefined {
        if (this.editingFollowing && this.event?.canMoveFollowing) return this.event.seriesMaster;
        return undefined;
    }

    private resetRepeat() {
        const source = this.followingRepeatSource ?? this.event;
        const preset = repeatFrequencies.find(frequency => source?.rrule === `FREQ=${frequency}`);
        this.openedRepeat = source?.repeat ?? (preset ? { frequency: preset, interval: 1 } : undefined);
        const rule = this.openedRepeat;
        this.rruleFreq = rule?.frequency ?? (source?.rrule ? 'CUSTOM' : '');
        this.repeatInterval = String(rule?.interval ?? 1);
        this.repeatDays = rule?.weekdays ?? [];
        this.repeatEnd = rule?.untilDate ? 'until' : rule?.count ? 'count' : 'never';
        this.repeatCount = String(rule?.count ?? 1);
        this.repeatUntil = rule?.untilDate ?? '';
    }

    private repeatDraft(): RepeatRule | undefined {
        const frequency = repeatFrequencies.find(value => value === this.rruleFreq);
        if (!frequency || (this.editingOccurrence && !this.followingRepeatSource)) return undefined;
        const draft: RepeatRule = { frequency, interval: Number(this.repeatInterval) };
        const selected = weekdays.filter(day => this.repeatDays.includes(day));
        if (frequency === 'WEEKLY' && selected.length) draft.weekdays = selected;
        if (this.repeatEnd === 'count') draft.count = Number(this.repeatCount);
        if (this.repeatEnd === 'until') draft.untilDate = this.repeatUntil;
        return draft;
    }

    private replacesFollowingRepeat(draft = this.repeatDraft()): boolean {
        return Boolean(this.followingRepeatSource && this.rruleFreq !== 'CUSTOM'
            && (draft ? !sameRepeat(draft, this.openedRepeat) : this.followingRepeatSource.rrule));
    }

    private get creatingTimedEvent(): boolean {
        return !this.event && !this.isAllDay;
    }

    private wallTimes() {
        return {
            start: `${this.startDate}T${this.startTime || '00:00'}`,
            end: `${this.endDate}T${this.endTime || '00:00'}`,
        };
    }

    private validRepeat(): boolean {
        // Each field reports its own number and date bounds, without a form
        // around them to submit.
        for (const field of this.shadowRoot!.querySelectorAll<AlpsInput>('.repeat-options alps-input')) {
            if (!field.reportValidity()) {
                field.focus();
                return false;
            }
        }
        return true;
    }

    private resourceLabel(type: CalendarResourceType) {
        return this.i18nStore?.t(type === 'ROOM' ? 'calendar.attendeeRoom' : 'calendar.attendeeResource') ?? '';
    }

    private suggestGuests = async (query: string) =>
        (await calendarService.directorySuggestions(query)).map(suggestion => ({
            ...suggestion,
            description: suggestion.userType ? this.resourceLabel(suggestion.userType) : undefined,
        }));

    private setGuestAddresses(addresses: string[]) {
        this.attendees = addresses;
        const emails = new Set(addresses.map(address => personFromAddress(address)?.email.toLowerCase()));
        this.resourceTypes = new Map([...this.resourceTypes].filter(([email]) => emails.has(email)));
    }

    private selectGuest = (e: CustomEvent<DirectorySuggestion>) => {
        const { address, userType } = e.detail;
        if (userType) this.resourceTypes = new Map(this.resourceTypes).set(address.toLowerCase(), userType);
    };

    private guestPayload() {
        return this.attendees.flatMap(address => {
            const guest = personFromAddress(address);
            return guest ? [{ ...guest, userType: this.resourceTypes.get(guest.email.toLowerCase()) }] : [];
        });
    }

    private async handleSave() {
        if (this.conflict || this.isSaving || this.finished) return;
        // A guest typed and not yet a pill is one the user means to invite,
        // whether or not the press on Save took the focus from the field.
        this.shadowRoot?.querySelector<AlpsAddressInput>('alps-address-input.guests')?.commitPending();
        if (!this.summary.trim() || !this.startDate || !this.endDate) return;
        if (!this.isAllDay) {
            const startOK = this.commitTime('start');
            const endOK = this.commitTime('end');
            if (!startOK || !endOK) {
                await this.updateComplete;
                this.renderRoot.querySelector<HTMLElement>(startOK ? '#event-end-time' : '#event-start-time')?.focus();
                return;
            }
        }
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
        if ((!this.editingFollowing || this.replacesFollowingRepeat()) && !this.validRepeat()) return;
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
        const ended = this.editingFollowing ? this.event?.seriesMaster?.ended : this.event?.ended;
        const staysOver = !!ended && new Date(this.formTimes().end) <= new Date();
        if (this.event?.path && !this.othersMeeting && tellsSomeone({ ...this.event, ended: staysOver }, this.scheduling)) {
            this.askNotify = true;
            return;
        }
        await this.save();
    }

    private draftInput(notify?: boolean): EventInput {
        const detailsOnly = !this.editingOccurrence && this.event?.seriesDetailsOnly;
        const storedTimes = detailsOnly ? this.event : undefined;
        const draft = detailsOnly ? undefined : this.repeatDraft();
        const timeZone = this.creatingTimedEvent ? this.creationZone : undefined;
        const sameDateType = !draft?.untilDate || this.isAllDay === (this.event ? isAllDayEvent(this.event) : false);
        const preserveRule = detailsOnly || (!this.editingOccurrence && (this.rruleFreq === 'CUSTOM'
            || (draft && sameDateType && sameRepeat(draft, this.openedRepeat))));
        const replaceRepeat = this.replacesFollowingRepeat(draft);
        const repeatDraft = (this.editingFollowing ? replaceRepeat : !preserveRule) ? draft : undefined;
        // The server interprets the native input's local fields and can
        // reject a skipped or repeated time without a browser guess.
        const { start, end } = storedTimes ?? (timeZone ? this.wallTimes() : this.formTimes());
        const link = this.conferenceLink.trim();
        return {
            summary: this.summary,
            location: this.location,
            conferenceLink: this.othersMeeting || link === (this.event?.conferenceLink ?? '')
                ? undefined
                : link ? meetingWebHref(link) : '',
            classification: this.classification === (this.event?.classification ?? '') ? undefined : this.classification,
            description: this.description,
            start,
            end,
            timeZone,
            allDay: storedTimes ? isAllDayEvent(storedTimes) : this.isAllDay,
            calendarPath: this.calendarPath,
            rrule: preserveRule ? this.event?.rrule : undefined,
            repeatDraft,
            recurrenceId: this.editingOccurrence ? this.event?.recurrenceId : undefined,
            following: this.editingFollowing || undefined,
            replaceRepeat: replaceRepeat || undefined,
            reminders: this.remindersChanged ? this.reminders : undefined,
            // The version this editor opened; see EventData.etag.
            etag: this.event?.etag,
            // The organizer's copy supplies their meeting's guest list.
            attendees: this.canChangeGuests && !detailsOnly
                ? this.guestPayload()
                : undefined,
            notify,
            lang: this.i18nStore?.getLanguage?.(),
        };
    }

    private saveWithoutSending() {
        const resolution = this.notifyRefused?.resolution;
        this.notifyRefused = undefined;
        void this.save(false, resolution && { ...resolution, notify: false });
    }

    private finishSave(path?: string) {
        this.finished = true;
        this.dispatchEvent(new CustomEvent('saved', { detail: { path } }));
    }

    private async save(notify?: boolean, resolution?: EventResolution) {
        this.askNotify = false;
        if (!this.canSaveToCalendar || this.finished) return;
        this.isSaving = true;
        let draft = this.conflict?.draft;

        try {
            draft ??= this.draftInput(notify);
            const payload = resolution ?? draft;

            const saved = this.event && this.event.path
                ? await calendarService.updateEvent(this.event.path, payload)
                : await calendarService.createEvent(draft);

            announceCalendarMailSubmission(saved, key => this.i18nStore?.t(key));
            this.finishSave(saved.path);
        } catch (e) {
            if (this.event?.path && draft && isVersionConflict(e)) {
                this.conflict = { draft, choices: {} };
                this.dispatchEvent(new CustomEvent('conflict'));
                return;
            }
            if (e instanceof HttpStatusError && e.message === SERIES_NOTIFY_UNAVAILABLE) {
                this.notifyRefused = { resolution };
                return;
            }
            const gone = isGone(e);
            const badWallTime = e instanceof EventWallTimeError;
            const repeatUnconfirmed = e instanceof HttpStatusError && e.message === 'calendar_repeat_unconfirmed';
            const copyChanged = e instanceof HttpStatusError && e.message === SPLIT_COPY_CHANGED;
            const invalidRepeat = Boolean((resolution ?? draft)?.repeatDraft) && e instanceof HttpStatusError && e.status === 400;
            if (!gone && !badWallTime && !invalidRepeat && !repeatUnconfirmed && !copyChanged) console.error('Failed to save event', e);
            if (gone || repeatUnconfirmed || copyChanged) {
                this.conflict = undefined;
                this.dispatchEvent(new CustomEvent('conflict'));
            }
            const key = gone ? 'calendar.deletedElsewhere'
                : badWallTime ? 'calendar.eventWallTimeInvalid'
                : repeatUnconfirmed ? 'calendar.repeatChangeUnconfirmed'
                : copyChanged ? 'calendar.splitCopyChanged'
                : invalidRepeat ? 'calendar.repeatInvalid' : 'calendar.saveEventFailed';
            window.dispatchEvent(new CustomEvent('show-toast', {
                detail: { message: this.i18nStore?.t(key), type: 'error', duration: 8000 }
            }));
        } finally {
            this.isSaving = false;
        }
    }

    private openConversion() {
        this.conversion = {
            timeZone: this.browserZone === 'UTC' ? '' : this.browserZone,
            wallTime: this.browserZone === 'UTC' ? '' : this.localClock(this.event!.start, this.browserZone),
        };
    }

    private localClock(instant: string, timeZone: string): string {
        const clock = new Intl.DateTimeFormat('en-GB', {
            hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone,
        });
        return clock.format(new Date(instant));
    }

    private async convertSeries(apply: boolean) {
        const event = this.event;
        const draft = this.conversion;
        if (!event?.etag || !draft?.timeZone || (apply && !draft.preview) || this.isSaving) return;
        this.isSaving = true;
        const input = {
            etag: event.etag, timeZone: draft.timeZone, wallTime: draft.wallTime,
            lang: this.i18nStore?.getLanguage?.(),
        };
        try {
            if (apply) {
                const saved = await calendarService.convertSeriesZone(event.path, input, true);
                if (saved.sendFailed) {
                    window.dispatchEvent(new CustomEvent('show-toast', {
                        detail: { message: this.i18nStore?.t('invitations.notTold'), type: 'error', duration: 8000 }
                    }));
                }
                this.finishSave(event.path);
            } else {
                const preview = await calendarService.convertSeriesZone(event.path, input, false);
                this.conversion = { timeZone: preview.timeZone, wallTime: preview.wallTime, preview };
            }
        } catch (error) {
            const gone = isGone(error);
            const conflict = gone || isVersionConflict(error);
            if (conflict) this.dispatchEvent(new CustomEvent('conflict'));
            const key = gone ? 'calendar.deletedElsewhere'
                : conflict ? 'calendar.saveConflict'
                : error instanceof SeriesZoneUnsupported ? 'calendar.seriesZoneUnsupported'
                : error instanceof EventWallTimeError ? 'calendar.repeatWallTimeInvalid' : 'calendar.saveEventFailed';
            this.conversion = { ...draft, preview: undefined, error: this.i18nStore?.t(key) };
        } finally {
            this.isSaving = false;
        }
    }

    private renderConversion(draft: SeriesZoneDraft) {
        const t = (key: string) => this.i18nStore?.t(key);
        const close = () => { if (!this.isSaving) this.conversion = undefined; };
        const sample = (items: SeriesZoneOccurrence[], zone: string) => {
            let dateTime: Intl.DateTimeFormat | undefined;
            try {
                dateTime = new Intl.DateTimeFormat(this.i18nStore?.getLanguage?.(), {
                    dateStyle: 'medium', timeStyle: 'short', timeZone: zone,
                });
            } catch {
                // A server may have a zone name the browser does not recognize.
                // Each wire value still carries its UTC designator.
            }
            return html`<ul>${items.map(item => html`
                <li><bdi>${dateTime?.formatRange(new Date(item.start), new Date(item.end)) ?? `${item.start} – ${item.end}`}</bdi></li>
            `)}</ul>`;
        };
        return html`
            <ui-modal .heading=${t('calendar.convertSeriesZone') ?? ''} .dismissible=${!this.isSaving} @cancel=${close}>
                <div class="zone-conversion">
                    <div class="form-group">
                        <label for="series-target-zone">${t('calendar.repeatTimeZone')}</label>
                        <alps-input id="series-target-zone" input-dir="ltr" label=${t('calendar.repeatTimeZone') ?? ''}
                            .suggestions=${namedTimeZones} .value=${draft.timeZone}
                            ?disabled=${this.isSaving} @input=${(event: Event) => {
                                this.conversion = { timeZone: (event.target as AlpsInput).value, wallTime: '' };
                            }}></alps-input>
                    </div>
                    <div class="form-group">
                        <label for="series-wall-time">${t('calendar.startTime')}</label>
                        <alps-input id="series-wall-time" type="time" step="1" label=${t('calendar.startTime') ?? ''}
                            .value=${draft.wallTime} ?disabled=${this.isSaving} @input=${(event: Event) => {
                                this.conversion = { timeZone: draft.timeZone, wallTime: (event.target as AlpsInput).value };
                            }}></alps-input>
                    </div>
                    ${draft.error ? html`<p role="alert">${draft.error}</p>` : ''}
                    ${draft.preview ? html`
                        <h3>${t('calendar.seriesZoneBefore')}</h3>
                        ${sample(draft.preview.before, draft.preview.timeZone)}
                        <h3>${t('calendar.seriesZoneAfter')}</h3>
                        ${sample(draft.preview.after, draft.preview.timeZone)}
                        ${this.event?.attendees?.length && !this.event.ended ? html`<p>${t('calendar.seriesZoneNotify')}</p>` : ''}
                    ` : ''}
                </div>
                <alps-button slot="actions" variant="text" @click=${close} ?disabled=${this.isSaving}>
                    ${t('general.cancel')}
                </alps-button>
                ${draft.preview ? html`
                    <alps-button slot="actions" variant="primary" @click=${() => this.convertSeries(true)}
                        ?disabled=${this.isSaving} ?spinning=${this.isSaving}>${t('calendar.confirmSeriesZone')}</alps-button>
                ` : html`
                    <alps-button slot="actions" variant="primary" @click=${() => this.convertSeries(false)}
                        ?disabled=${this.isSaving || !draft.timeZone} ?spinning=${this.isSaving}>${t('calendar.previewSeriesZone')}</alps-button>
                `}
            </ui-modal>
        `;
    }

    private renderRepeatOptions() {
        if (!this.rruleFreq || this.rruleFreq === 'CUSTOM') return '';
        return html`
            <div class="repeat-options">
                <div class="form-group">
                    <label for="event-repeat-interval">${this.i18nStore?.t('calendar.repeatInterval')}</label>
                    <alps-input id="event-repeat-interval" class="number" type="number" min="1" max=${repeatLimit} required
                        label=${this.i18nStore?.t('calendar.repeatInterval') ?? ''} .value=${this.repeatInterval}
                        @input=${(e: Event) => this.repeatInterval = (e.target as AlpsInput).value}></alps-input>
                </div>
                ${this.rruleFreq === 'WEEKLY' ? html`
                    <fieldset class="form-group">
                        <legend>${this.i18nStore?.t('calendar.repeatOn')}</legend>
                        <div class="repeat-days">
                            ${weekdays.map((day, index) => html`
                                <div class="repeat-choice">
                                    <input id="event-repeat-${day}" name="repeatWeekdays" value=${day} type="checkbox"
                                        .checked=${this.repeatDays.includes(day)} @change=${(e: Event) => {
                                            this.repeatDays = (e.target as HTMLInputElement).checked
                                                ? [...this.repeatDays, day] : this.repeatDays.filter(value => value !== day);
                                        }}>
                                    <label for="event-repeat-${day}">${this.i18nStore?.t(`calendar.daysShort.${(index + 1) % 7}`)}</label>
                                </div>
                            `)}
                        </div>
                    </fieldset>
                ` : ''}
                <fieldset class="form-group">
                    <legend>${this.i18nStore?.t('calendar.repeatEnds')}</legend>
                    ${([
                        ['never', 'calendar.repeatForever'],
                        ['count', 'calendar.repeatAfter'],
                        ['until', 'calendar.repeatUntil'],
                    ] as const).map(([value, label]) => html`
                        <div class="repeat-choice">
                            <input id="event-repeat-end-${value}" name="repeatEnd" value=${value} type="radio"
                                .checked=${this.repeatEnd === value} @change=${() => this.repeatEnd = value}>
                            <label for="event-repeat-end-${value}">${this.i18nStore?.t(label)}</label>
                        </div>
                    `)}
                    ${this.repeatEnd === 'count' ? html`
                        <label for="event-repeat-count">${this.i18nStore?.t('calendar.repeatCount')}</label>
                        <alps-input id="event-repeat-count" class="number" type="number" min="1" max=${repeatLimit} required
                            label=${this.i18nStore?.t('calendar.repeatCount') ?? ''} .value=${this.repeatCount}
                            @input=${(e: Event) => this.repeatCount = (e.target as AlpsInput).value}></alps-input>
                    ` : this.repeatEnd === 'until' ? html`
                        <label for="event-repeat-until">${this.i18nStore?.t('calendar.repeatLastDate')}</label>
                        <alps-input id="event-repeat-until" type="date" required min=${this.isAllDay ? this.startDate : ''}
                            label=${this.i18nStore?.t('calendar.repeatLastDate') ?? ''} .value=${this.repeatUntil}
                            @input=${(e: Event) => this.repeatUntil = (e.target as AlpsInput).value}></alps-input>
                    ` : ''}
                </fieldset>
                ${!this.isAllDay && !this.creatingTimedEvent && !this.event?.floating && (this.rruleFreq === 'WEEKLY' || this.repeatEnd === 'until') ? html`
                    <p class="repeat-zone">${isolatedSentence(this.i18nStore, 'calendar.repeatZone', {
                        zone: html`<bdi>${(this.followingRepeatSource ?? this.event)?.repeatZone || 'UTC'}</bdi>`,
                    })}</p>
                ` : ''}
            </div>
        `;
    }

    private async reviewLatest() {
        const event = this.event;
        const conflict = this.conflict;
        if (!event?.path || !conflict || conflict.loading) return;
        const pending = { ...conflict, loading: true, error: undefined };
        this.conflict = pending;
        try {
            const latest = await calendarService.fetchEvent(event.path, conflict.draft.recurrenceId);
            if (!this.isConnected || this.conflict !== pending) return;
            this.conflict = latest.uid === event.uid && latest.recurrenceId === conflict.draft.recurrenceId
                ? { draft: conflict.draft, latest, choices: {} }
                : { draft: conflict.draft, choices: {}, error: 'calendar.deletedElsewhere' };
        } catch (error) {
            if (!this.isConnected || this.conflict !== pending) return;
            this.conflict = { ...conflict, loading: false, error: isGone(error) ? 'calendar.deletedElsewhere' : 'calendar.conflict.reviewFailed' };
        }
    }

    private differences(conflict: ConflictReview) {
        return conflict.latest ? eventDifferences(conflict.draft, conflict.latest,
            this.i18nStore?.getIntlLanguage?.(), this.i18nStore?.t('calendar.allDay'),
            { zone: this.fieldZone, i18nStore: this.i18nStore, opened: this.event }) : [];
    }

    private async saveResolution() {
        const conflict = this.conflict;
        const latest = conflict?.latest;
        if (!conflict || !latest || this.isSaving) return;
        const fields = this.differences(conflict);
        if (fields.some(({ key }) => !conflict.choices[key])) return;
        const fromDraft = fields.filter(({ key }) => conflict.choices[key] === 'draft').map(({ key }) => key);
        if (fromDraft.length === 0) this.finishSave();
        else if (!latest.readOnly && strongVersion(latest.etag)) {
            await this.save(undefined, guardedResolution(conflict.draft, latest.etag, fromDraft));
        }
    }

    private renderConflict(conflict: ConflictReview) {
        const t = (key: string) => this.i18nStore?.t(key) ?? key;
        const fields = this.differences(conflict);
        const canWrite = !conflict.latest?.readOnly && strongVersion(conflict.latest?.etag);
        return html`<section class="conflict-review" aria-labelledby="event-conflict-heading">
            <h3 id="event-conflict-heading" tabindex="-1">${t('calendar.conflict.title')}</h3>
            ${conflict.latest ? html`
                ${fields.map(field => html`<div class="conflict-field">
                    <label for=${`event-resolution-${field.key}`}>${t(field.label)}</label>
                    <dl>
                        <dt>${t('calendar.conflict.draft')}</dt><dd dir="auto">${field.draft || t('calendar.conflict.empty')}</dd>
                        <dt>${t('calendar.conflict.latest')}</dt><dd dir="auto">${field.latest || t('calendar.conflict.empty')}</dd>
                    </dl>
                    <alps-select id=${`event-resolution-${field.key}`} data-conflict-field=${field.key}
                        label=${t(field.label)} .value=${conflict.choices[field.key] ?? ''} ?disabled=${this.isSaving}
                        .options=${[
                            { value: '', label: t('calendar.conflict.choose'), disabled: true },
                            { value: 'draft', label: t('calendar.conflict.keepDraft'), disabled: !canWrite },
                            { value: 'latest', label: t('calendar.conflict.keepLatest') },
                        ]}
                        @change=${(event: Event) => {
                            const value = (event.target as HTMLSelectElement).value as ConflictChoice;
                            this.conflict = { ...conflict, choices: { ...conflict.choices, [field.key]: value } };
                        }}
                    ></alps-select>
                </div>`)}
                ${fields.length ? '' : html`<p>${t('calendar.conflict.same')}</p>`}
                ${canWrite ? '' : html`<p>${t(conflict.latest.readOnly ? 'calendar.readOnly' : 'calendar.conflict.needsVersion')}</p>`}
            ` : html`
                <p role="alert">${t(conflict.error ?? 'calendar.saveConflict')}</p>
                <div class="buttons">
                    <alps-button class="review-latest" @click=${this.reviewLatest} ?disabled=${conflict.loading ?? false}
                        ?spinning=${conflict.loading ?? false}>${t('calendar.conflict.reviewLatest')}</alps-button>
                </div>
            `}
        </section>`;
    }

    render() {
        const detailsOnly = !this.editingOccurrence && !!this.event?.seriesDetailsOnly;
        const heading = this.editingFollowing ? 'calendar.editFollowing' : this.editingOccurrence ? 'calendar.editOccurrence'
            : this.editingSeries ? 'calendar.editSeries' : this.event ? 'calendar.editEvent' : 'calendar.newEvent';
        const choices = this.event ? this.calendars : this.writableEventCalendars();
        const timeEntry = this.timeEntry;
        const timeAnnouncement = this.announcedTimeError && this.i18nStore?.t('calendar.invalidTime', {
            example: timeEntry.format('13:15'),
        });

        const guestNotes = new Map(this.event?.attendees?.map(guest => [
            guest.email.toLowerCase(),
            this.i18nStore?.t(`invitations.statuses.${statusKey(guest.status)}`) ?? '',
        ]));
        for (const [email, type] of this.resourceTypes) {
            const label = this.resourceLabel(type);
            const status = guestNotes.get(email);
            guestNotes.set(email, status ? `${label} · ${status}` : label);
        }
        for (const address of this.attendees) {
            const email = personFromAddress(address)?.email.toLowerCase();
            const free = email && this.availabilityNote(email);
            if (!email || !free) continue;
            const note = guestNotes.get(email);
            guestNotes.set(email, note ? `${note} · ${free}` : free);
        }

        const classifications = Array.from(EVENT_CLASSIFICATIONS, ([value, key]) => ({
            value, label: this.i18nStore?.t(key) ?? key,
        }));
        const originalClass = this.event?.classification;
        if (originalClass && !EVENT_CLASSIFICATIONS.has(originalClass)) {
            classifications.push({ value: originalClass, label: originalClass });
        }

        return html`
            <alps-detail-panel ?back=${this.back} backLabel=${this.i18nStore?.t('general.cancel') ?? ''}
                .returnFocusTo=${this.returnFocusTo}
                @panel-back=${this.handleCancel} @panel-escape=${this.handleCancel}>
                <h2 slot="actions" class=${!this.event && this.hasCreation ? 'heading visually-hidden' : 'heading'}>${this.i18nStore?.t(heading)}</h2>
                ${this.event ? nothing : html`<slot name="creation" slot="center" @slotchange=${this.handleCreationChange}></slot>`}
                ${this.conflict ? this.renderConflict(this.conflict) : ''}
                <div ?hidden=${!!this.conflict}>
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
                            @change=${(event: Event) => {
                                this.calendarChosen = true;
                                this.calendarPath = (event.target as HTMLSelectElement).value;
                            }}
                            ?disabled=${!!this.event}
                        ></alps-select>
                    </div>
                ` : ''}

                ${this.othersMeeting ? html`
                    <div class="form-group organized-by">
                        ${isolatedSentence(this.i18nStore, 'invitations.organizedBy', {
                            name: this.event?.organizer ? isolatedCaption(this.event.organizer.name, this.event.organizer.email) : '',
                        })}
                    </div>
                ` : this.canChangeGuests ? html`
                    <div class="form-group">
                        <label for="event-guests">${this.i18nStore?.t('invitations.guests')}</label>
                        <alps-address-input
                            id="event-guests"
                            class="guests"
                            outlined
                            contact-groups
                            .extraSuggestions=${this.suggestGuests}
                            label=${this.i18nStore?.t('invitations.guests')}
                            .addresses=${this.attendees}
                            .addressNotes=${guestNotes}
                            ?disabled=${detailsOnly}
                            @addresses-changed=${(e: CustomEvent) => this.setGuestAddresses(e.detail.addresses)}
                            @suggestion-selected=${this.selectGuest}
                        ></alps-address-input>
                    </div>
                ` : ''}

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-start-date">${this.i18nStore?.t('calendar.startDate')}</label>
                        <alps-input 
                            id="event-start-date"
                            label=${this.i18nStore?.t('calendar.startDate')}
                            type="date"
                            ?disabled=${detailsOnly}
                            .value=${this.startDate} 
                            @input=${(e: any) => this.setStart({ startDate: e.target.value })}
                        ></alps-input>
                    </div>
                    ${this.isAllDay ? '' : this.renderTimeField('start', this.startTime, timeEntry, detailsOnly)}
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-end-date">${this.i18nStore?.t('calendar.endDate')}</label>
                        <alps-input 
                            id="event-end-date"
                            label=${this.i18nStore?.t('calendar.endDate')}
                            type="date"
                            ?disabled=${detailsOnly}
                            .value=${this.endDate} 
                            @input=${(e: any) => this.endDate = e.target.value}
                        ></alps-input>
                    </div>
                    ${this.isAllDay ? '' : this.renderTimeField('end', this.endTime, timeEntry, detailsOnly)}
                </div>
                <div role="status" class="time-announcement">
                    ${!this.isAllDay && this.announcedTimeError && timeAnnouncement
                        ? html`<span>${this.timeLabel(this.announcedTimeError)}</span> ${timeAnnouncement}`
                        : ''}
                </div>

                ${this.event && !this.isAllDay && !this.event.floating ? html`
                    <!-- The zone the times are in, as a new event names its own; said again when it changes. -->
                    <p class="times-zone" aria-live="polite">${isolatedSentence(this.i18nStore, 'calendar.timesZone', {
                        zone: html`<bdi>${this.fieldZone.name || this.browserZone}</bdi>`,
                    })}</p>
                ` : ''}

                ${this.creatingTimedEvent ? html`
                    <div class="form-group">
                        <label for="event-time-zone">${this.i18nStore?.t('calendar.eventTimeZone')}</label>
                        <alps-select id="event-time-zone" label=${this.i18nStore?.t('calendar.eventTimeZone') ?? ''}
                            .value=${this.creationZone}
                            .options=${this.creationZoneOptions}
                            @change=${(e: Event) => this.creationZone = (e.target as HTMLSelectElement).value}></alps-select>
                    </div>
                ` : ''}

                <div class="form-group all-day">
                    <input type="checkbox" id="allday-checkbox" .checked=${this.isAllDay}
                        ?disabled=${detailsOnly || this.editingFollowing || (this.editingOccurrence && this.event?.role === 'organizer')}
                        @change=${(e: any) => this.setStart({ isAllDay: e.target.checked })}>
                    <label for="allday-checkbox">${this.i18nStore?.t('calendar.allDay')}</label>
                </div>

                ${!this.editingOccurrence || this.followingRepeatSource ? html`<div class="form-group">
                    <label for="event-repeat">${this.i18nStore?.t('calendar.repeat')}</label>
                    <alps-select
                        id="event-repeat"
                        label=${this.i18nStore?.t('calendar.repeat')}
                        ?disabled=${detailsOnly}
                        .value=${this.rruleFreq}
                        .options=${[
                            { value: '', label: this.i18nStore?.t('calendar.repeatNone') },
                            { value: 'DAILY', label: this.i18nStore?.t('calendar.repeatDaily') },
                            { value: 'WEEKLY', label: this.i18nStore?.t('calendar.repeatWeekly') },
                            { value: 'MONTHLY', label: this.i18nStore?.t('calendar.repeatMonthly') },
                            { value: 'YEARLY', label: this.i18nStore?.t('calendar.repeatYearly') },
                            ...((this.followingRepeatSource ?? this.event)?.rrule && !this.openedRepeat ? [{ value: 'CUSTOM', label: this.i18nStore?.t('calendar.repeatCustom') }] : [])
                        ]}
                        @change=${(e: any) => this.rruleFreq = e.target.value}
                    ></alps-select>
                </div>
                ${detailsOnly ? '' : this.renderRepeatOptions()}
                ${!detailsOnly && this.event?.utcRepeat && this.event.etag && this.canSaveToCalendar && !this.othersMeeting ? html`
                    <alps-button variant="text" @click=${this.openConversion} ?disabled=${this.isSaving}>
                        ${this.i18nStore?.t('calendar.convertSeriesZone')}
                    </alps-button>
                ` : ''}` : ''}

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
                    <alps-textarea
                        id="event-description"
                        label=${this.i18nStore?.t('calendar.description') ?? ''}
                        .value=${this.description}
                        @input=${(e: Event) => this.description = (e.target as HTMLTextAreaElement).value}
                        placeholder=${this.i18nStore?.t('calendar.addDescription') ?? ''}
                    ></alps-textarea>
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
                </div>

                <div slot="footer" class="actions">
                    <alps-button class="cancel" variant="text" @click=${this.handleCancel} ?disabled=${this.isSaving || this.finished}>
                        ${this.i18nStore?.t('general.cancel')}
                    </alps-button>
                    ${this.conflict ? html`
                        <alps-button variant="text" @click=${() => { this.conflict = undefined; }} ?disabled=${this.isSaving}>
                            ${this.i18nStore?.t('calendar.conflict.back')}
                        </alps-button>
                        ${this.conflict.latest ? html`<alps-button class="conflict-save" variant="primary" @click=${this.saveResolution}
                            ?disabled=${this.isSaving || this.differences(this.conflict).some(({ key }) => !this.conflict?.choices[key])}
                            ?spinning=${this.isSaving}>${this.i18nStore?.t('calendar.conflict.save')}</alps-button>` : ''}
                    ` : html`<alps-button class="save" variant="primary" @click=${this.handleSave} ?disabled=${this.isSaving || this.finished || !this.summary || !this.canSaveToCalendar} ?spinning=${this.isSaving}>
                        ${this.i18nStore?.t('general.save')}
                    </alps-button>`}
                </div>
            </alps-detail-panel>

            ${this.conversion ? this.renderConversion(this.conversion) : ''}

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

            ${this.notifyRefused ? html`
                <ui-confirm
                    heading=${this.i18nStore?.t('invitations.notifyUnavailableTitle')}
                    message=${this.i18nStore?.t('invitations.notifyUnavailable')}
                    confirmText=${this.i18nStore?.t('invitations.saveWithoutSending')}
                    @confirm=${this.saveWithoutSending}
                    @cancel=${() => { this.notifyRefused = undefined; }}
                ></ui-confirm>
            ` : ''}

            ${this.askDiscard ? html`
                <!-- The title and buttons are the task panel's, which ask the same. -->
                <ui-confirm
                    class="discard"
                    heading=${this.i18nStore?.t('tasks.discardTitle')}
                    message=${this.i18nStore?.t('calendar.discardMessage')}
                    confirmText=${this.i18nStore?.t('tasks.discard')}
                    cancelText=${this.i18nStore?.t('tasks.keepEditing')}
                    isDanger
                    @confirm=${() => this.settleDiscard(true)}
                    @cancel=${() => this.settleDiscard(false)}
                ></ui-confirm>
            ` : ''}
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'calendar-event-editor': CalendarEventEditor;
    }
}
