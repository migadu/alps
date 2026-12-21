import { canDragEvent, movedEventTimes, movedTaskDue, stopEventDrag, type CalendarMove, type RescheduleEvent } from './calendar-drag';
import { CalendarPushController } from './calendar-push';
import { changedPushEvents, pushEventKey } from './calendar-push-highlight';
import { isCalDAVNotConfigured } from './dav-state';
import { invitationService, pendingInvitationCount, type InvitationInboxItem } from './invitation-service';
import '../../../frontend/src/components/alps-banner';
import '../../../frontend/src/components/alps-initial-loader';
import { endBoot, isBooting } from '../../../frontend/src/utils/boot-splash';
import { announcePageReady, pageShown } from '../../../frontend/src/utils/page-ready';
import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { keyed } from 'lit/directives/keyed.js';
import { repeat } from 'lit/directives/repeat.js';
import { consume, provide } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { activeUsername, CALENDAR_VIEW_CHOICES, calendarDefaultView, calendarLastUsedView, calendarDisplayZone, settingsContext, SettingsStore } from '../../../frontend/src/store/settings-store';
import { calendarService, taskTellsSomeone, tellsSomeone, calendarColors, textOnCalendarColor, calendarRangeFilter, eventMoveTargets, EventWallTimeError, holdsEvents, holdsTasks, type CalendarCreation, isAllDayEvent, isDefaultCalendarPath, localDateKey, SERIES_NOTIFY_UNAVAILABLE, SPLIT_COPY_CHANGED, taskChips, weekStart } from './calendar-service';
import { inputOf, tasksService, type TaskData } from './tasks-service';
import { announceCalendarMailSubmission } from './invitation-service';
import type { CalendarData, CalendarImportProgress, CalendarImportResult, CalendarQuota, CalendarShareAction, CalendarSharee, CalendarShareInvitation, EventData } from './calendar-service';
import { calendarItemHash, eventLinkFrom, linksTo, linkToEvent, type CalendarItem, type EventLink } from './event-links';
import { closeSidebarPeek, SIDEBAR_WIDTH_MIN, sidebarLayoutStyles } from '../../../frontend/src/components/alps-sidebar';
import '../../../frontend/src/components/alps-sidebar';
import '../../../frontend/src/components/alps-sidebar-strip';
import { sectionHeadingStyles } from '../../../frontend/src/components/alps-sidebar-heading';
import type { AppHeader } from '../../../frontend/src/components/app-header';
import type { AlpsToggle } from '../../../frontend/src/components/alps-toggle';
import '../../../frontend/src/components/alps-toggle';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-toolbar';
import '../../../frontend/src/components/alps-create-button';
import '../../../frontend/src/components/alps-input';
import './calendar-event-editor';
import type { CalendarEventEditor } from './calendar-event-editor';
import './event-panel';
import type { EditScope, EventPanel } from './event-panel';
import './calendar-share-dialog';
import './calendar-storage-dialog';
import { renderImportCounts, renderImportProgress } from './calendar-import-modal';
import '../../../frontend/src/components/alps-select';
import type { AlpsInput } from '../../../frontend/src/components/alps-input';
import './task-panel';
import type { TaskPanel } from './task-panel';
import './calendar-zone-picker';
import type { ZoneChoice } from './calendar-zone-picker';

// Import our modular view components
import './calendar-mini-month';
import './calendar-day-view';
import './calendar-week-view';
import './calendar-month-view';
import './calendar-year-view';
import './calendar-list-view';
import './alps-sidebar-calendar';
import '../../../frontend/src/components/alps-nav-buttons';
import '../../../frontend/src/components/ui-prompt';
import type { PromptField } from '../../../frontend/src/components/ui-prompt';
import '../../../frontend/src/components/ui-confirm';
import { HttpStatusError, isGone, isVersionConflict, outcomeUnknown } from '../../../frontend/src/utils/fetch-utils';
import { AlpsPopup, popupStyles } from '../../../frontend/src/components/alps-popup';
import { renderIcon } from '../../../frontend/src/utils/ui';
import { isSettingsHash, matchesTabRoute } from '../../../frontend/src/utils/routes';
import { pageHash, updateSettingsBackground } from '../../../frontend/src/utils/settings-history';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { checkboxStyles } from '../../../frontend/src/utils/checkbox-styles';
import { browserCalendarZone, calendarZoneContext, loadCalendarZone, type CalendarZone } from '../../../frontend/src/utils/calendar-zone';
import { CALENDAR_VIEW_SHORTCUTS, characterShortcutAllowed } from '../../../frontend/src/utils/keyboard-shortcuts';
import { isolatedCaption, isolatedEmail, isolatedSentence } from '../../../frontend/src/utils/bidi';
import { deepActiveElement, focusIsLost, hasFocusWithin } from '../../../frontend/src/utils/active-element';

type EditableCalendarProperty = 'description' | 'color';
type CalendarSharingTarget = { calendar: CalendarData; sharees: CalendarSharee[] };
const VIEW_MODES = [...CALENDAR_VIEW_CHOICES, 'agenda'] as const;
type ViewMode = typeof VIEW_MODES[number];
const AGENDA_DAYS = 7;
const SUPPORTED_TIME_ZONES = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];

function sevenDayRange(date: Date) {
    const year = date.getFullYear(), month = date.getMonth(), day = date.getDate();
    return {
        start: new Date(year, month, day),
        end: new Date(year, month, day + AGENDA_DAYS),
    };
}

type SearchDates = { from: string; to: string };
type SearchScope = SearchDates | 'all';

function defaultSearchDates(): SearchDates {
    const now = new Date();
    const year = now.getFullYear(), month = now.getMonth(), day = now.getDate();
    return {
        from: localDateKey(new Date(year, month - 3, day)),
        to: localDateKey(new Date(year, month + 3, day)),
    };
}

function searchWindow({ from, to }: SearchDates) {
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(from) || !datePattern.test(to)) return;
    const gap = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
    if (!Number.isFinite(gap) || gap < 0 || gap >= 366 * 86_400_000) return;
    const start = new Date(`${from}T00:00:00`);
    const last = new Date(`${to}T00:00:00`);
    if (start.getFullYear() < 2 || localDateKey(start) !== from || localDateKey(last) !== to) return;
    const end = new Date(last);
    end.setDate(last.getDate() + 1);
    end.setHours(0, 0, 0, 0);
    if (end.getUTCFullYear() > 9999) return;
    return { start, last, end };
}

interface CalendarImportJob {
    calendar: CalendarData;
    progress?: CalendarImportProgress;
    result?: CalendarImportResult;
    errorKey?: string;
}

interface CalendarSlot {
    date: Date;
    allDay: boolean;
    hour?: number;
}

/** An edit open in the panel beside the calendar. */
interface CalendarEdit {
    /** The event or occurrence edited, as it opened; none for a new event. */
    event?: EventData;
    /** Whether the edit is of the occurrence, not the whole series. */
    occurrence: boolean;
    /** Whether it is of this occurrence and the ones after it. */
    following: boolean;
    /** The original selection survives switching between Event and Task. */
    slot?: CalendarSlot;
    /** Set when the same calendar slot is opened as a new task. */
    taskDue?: Pick<TaskData, 'due' | 'allDay'>;
    /** Focus stays on the Event/Task switch after toggling between editors. */
    fromSwitch?: boolean;
    /** The calendar target that opened this creation flow, preserved across switches. */
    opener?: HTMLElement | null;
}

type ToolbarSubmenu = 'zone' | 'invitations';

/** An event dropped on the calendar, in the scope chosen, whose save waits on a question. */
interface PendingMove {
    event: EventData;
    occurrence: boolean;
    following: boolean;
    move: CalendarMove;
    /** Whether to tell the guests, or, the server unable to, whether to save without. */
    ask?: 'notify' | 'refused';
}

/** A task dropped on the calendar, whose save waits on whether to tell its assignees. */
interface PendingTaskMove {
    task: TaskData;
    due: string;
}

type OccurrenceScope = { event: EventData } & (
    | { action: 'move'; move: CalendarMove }
    | { action: 'delete' }
    | { action: 'respond'; status: string }
);

const scopeLabels = {
    move: { heading: 'calendar.editEvent', occurrence: 'calendar.editOccurrence', following: 'calendar.editFollowing', series: 'calendar.editSeries' },
    delete: { heading: 'calendar.deleteEvent', occurrence: 'calendar.deleteOccurrence', following: 'calendar.deleteFollowing', series: 'calendar.deleteSeries' },
    respond: { heading: 'invitations.yourAnswer', occurrence: 'calendar.answerOccurrence', following: undefined, series: 'calendar.answerSeries' },
};
const SIDEBAR_WIDTH_DEFAULT = 250;
const SIDEBAR_WIDTH_MAX = 500;

const SIDEBAR_COLLAPSE_THRESHOLD = 120;

const SHOW_TASKS_KEY = 'alps.calendar.showTasks';
const SHOW_COMPLETED_KEY = 'alps.calendar.showCompletedTasks';

// Match the limits on calendar paths in the account's settings record.
const MAX_HIDDEN_CALENDARS = 200;
const MAX_HIDDEN_CALENDAR_BYTES = 8 * 1024;
const MAX_CALENDAR_ORDER = 200;
const MAX_CALENDAR_ORDER_BYTES = 8 * 1024;
const pathEncoder = new TextEncoder();

function newestHiddenCalendars(paths: string[]): string[] {
    const kept: string[] = [];
    let bytes = 0;
    for (let i = paths.length - 1; i >= 0 && kept.length < MAX_HIDDEN_CALENDARS; i--) {
        const length = pathEncoder.encode(paths[i]).length;
        if (bytes + length > MAX_HIDDEN_CALENDAR_BYTES) continue;
        bytes += length;
        kept.push(paths[i]);
    }
    return kept.reverse();
}

/**
 * The saved sidebar order with `moved` put just before or just after
 * `neighbour`, for a listing that may lack delegated calendars. A saved
 * calendar missing from `listed` keeps its place, to be back there when it is
 * listed again; a listed one without a place follows the saved ones, where the
 * sidebar shows it. Missing calendars that would not fit the account's
 * settings record are left out, the last ones first. If the listed calendars
 * alone do not fit, there is no order we can store in settings.
 */
function calendarOrderAround(saved: readonly string[], listed: readonly string[],
    moved: string, neighbour: string, direction: -1 | 1): string[] | undefined {
    const shown = new Set(listed);
    let count = shown.size;
    let bytes = listed.reduce((sum, path) => sum + pathEncoder.encode(path).length, 0);
    if (count > MAX_CALENDAR_ORDER || bytes > MAX_CALENDAR_ORDER_BYTES) return undefined;

    const placed = new Set(saved);
    const order = [...saved, ...listed.filter(path => !placed.has(path))].filter(path => path !== moved);
    order.splice(order.indexOf(neighbour) + (direction > 0 ? 1 : 0), 0, moved);
    return order.filter(path => {
        if (shown.has(path)) return true;
        const length = pathEncoder.encode(path).length;
        if (count >= MAX_CALENDAR_ORDER || bytes + length > MAX_CALENDAR_ORDER_BYTES) return false;
        count++;
        bytes += length;
        return true;
    });
}

function localDay(year: number, month: number, day: number): Date {
    // Date's multi-argument constructor treats years 0–99 as 1900–1999.
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date;
}

function dateFromPicker(value: string): Date | undefined {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const [year, month, day] = value.split('-').map(Number);
    if (!year) return;
    const date = localDay(year, month, day);
    if (localDateKey(date) === value) return date;
}

function readTaskSwitch(key: string, fallback: boolean): boolean {
    try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : value === 'true';
    } catch {
        return fallback;
    }
}

function writeTaskSwitch(key: string, show: boolean) {
    try {
        localStorage.setItem(key, String(show));
    } catch {
        // Storage refused (a private window): the choice lasts this visit.
    }
}

type DeletableEvent = Pick<EventData, 'path' | 'readOnly' | 'etag' | 'task' | 'seriesMaster' | 'role' | 'attendees' | 'status' | 'ended'>;

@customElement('calendar-page')
export class CalendarPage extends LitElement {
    private push = new CalendarPushController(this, paths => void this.fetchData(paths), key => this.i18nStore?.t(key));

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    @consume({ context: settingsContext })
    settingsStore!: SettingsStore;

    @state() calendars: CalendarData[] = [];
    @state() private calendarHomeQuota?: CalendarQuota;
    @state() private storageDialogCalendarPath?: string;
    private storageDialogTrigger?: HTMLButtonElement;
    @state() private savingCalendarOrder = false;
    @state() private savingCalendarFreeBusy = false;
    @state() private calendarOrderAnnouncement = '';
    @state() private importTarget?: CalendarData;
    @state() private importJob?: CalendarImportJob;
    @state() private showImportJob = false;
    @state() events: EventData[] = [];
    @provide({ context: calendarZoneContext })
    @state() private displayZone = browserCalendarZone;
    /** A toolbar choice overrides the saved display zone until it is reset. */
    @state() private toolbarDisplayZoneOverride?: string;
    /** The toolbar's zone choices, kept until the zones or the language that name them change. */
    private toolbarZoneChoices?: { key: string; choices: ZoneChoice[] };
    /** The saved display zone last read, so that a new one is told from a repeat. */
    private savedDisplayZoneSeen?: string;
    /** The display zone drawn, or being loaded to be drawn. */
    private requestedDisplayZone = '';
    /** The display zone drawn, by the name the settings give it. */
    private appliedDisplayZone = '';
    private displayZoneLoad = 0;
    private initialBrowserDate = false;
    @state() private invitationCount?: number;
    /** The invitations waiting for an answer, as last read. */
    @state() private pendingInvitations: InvitationInboxItem[] = [];
    /** A list of them is open, and they are being read again. */
    @state() private invitationsUpdating = false;
    private invitationCountSeq = 0;
    @state() private pushUpdatedEvents = new Set<string>();
    private pushHighlightTimer?: ReturnType<typeof setTimeout>;
    private loadedEventWindow?: string;
    @state() currentDate: Date = new Date();
    @state() viewMode: ViewMode = 'month';
    @state() loading = true;
    @state() isSpinning = false;
    /** See ReadyingPage (`utils/page-ready`). */
    pageReady = false;
    /** The boot's splash, over the page the app loaded on until its first view lands. */
    @state() private showInitialLoader = false;

    /** The edit open in the panel: of the event the address names, or of a
     * new event or task, which no address names. */
    @state() private panelEdit?: CalendarEdit;
    @state() private eventToMove?: EventData;
    @state() private moveCalendarPath = '';
    @state() private moveScope: '' | 'series' | 'following' = '';
    @state() private moveError = '';
    @state() private moving = false;
    /** The event the address names: open in the panel beside the calendar,
     * and with `edit` in the editor too. */
    @state() private eventLink?: EventLink;
    /** The event the address names, which an edit open beside the calendar
     * waits on the user to leave for: see followAddress. */
    private addressEvent?: EventLink;
    /** That event, once the calendar or a read of the link has it. */
    @state() private linkedEvent?: EventData;
    /** The link could not be read: the event is gone, or not the user's to see. */
    @state() private eventLinkFailed = false;
    /** The read of the link under way, if one is. */
    private linkedRead?: AbortController;
    @state() private scopeChoice?: OccurrenceScope;
    @state() private pendingMove?: PendingMove;
    @state() private pendingTaskMove?: PendingTaskMove;
    /** What is open beside the toolbar's menu: the zones or the invitations. */
    @state() private toolbarSubmenu?: ToolbarSubmenu;
    /** The invitations beside the title are open. */
    @state() private invitationsOpen = false;
    @state() private resendChoice?: { event: EventData; recipient: string };
    @state() private hiddenCalendarPaths = new Set<string>();
    /** The paths of the event calendars the last read listed. */
    private listedCalendarPaths = new Set<string>();
    /** Whether the last read may have left out delegated calendars. */
    private calendarListingPartial = false;
    @state() private showTasks = readTaskSwitch(SHOW_TASKS_KEY, true);
    @state() private showCompletedTasks = readTaskSwitch(SHOW_COMPLETED_KEY, false);
    /** The task open in the panel beside the calendar, and whether it is being edited. */
    @state() private openTask?: TaskData;
    @state() private taskPanelEditing = false;
    /** The task the address names, opened once the calendar has its chip. */
    private addressTask = '';
    /**
     * Whether the address naming the open event or task is an entry pushed
     * over the calendar's by opening it here: closing it then goes Back to
     * the calendar's, so that a phone's Back and the panel's own close agree,
     * and the panel leaves no entry behind that Back would open again.
     */
    private itemEntry = false;
    /** The address that entry has. */
    private itemEntryHash = '';
    /** A tick from the panel on its way to the server. */
    @state() private completingTask = '';
    /** All collections that can hold tasks, including task-only lists. */
    @state() private taskLists: CalendarData[] = [];
    @state() searchQuery = '';
    @state() private searchScope?: SearchScope;
    @state() private searchDateFields?: PromptField[];

    @state() private sidebarWidth = 250;
    @state() private sidebarCollapsed = false;
    @state() private isMobile = window.innerWidth <= 768;
    @state() private mobileSidebarOpen = false;
    @state() private shareInvitations: CalendarShareInvitation[] = [];
    @state() private respondingToShare = false;
    private shareInvitationsRead?: AbortController;
    private linkedCalendar?: string;
    private pendingCalendarFocus?: { path: string; show: boolean };
    @state() private promptOpen = false;
    @state() private promptFields: PromptField[] = [];
    @state() private promptBusy = false;
    @state() private promptErrors: Record<string, string> = {};

    private syncIntervalTimer: ReturnType<typeof setInterval> | null = null;
    /** Counts the reads fetchData starts. A navigation, the periodic refresh
     * and a save each start one, and they can overlap: only the latest may
     * draw its answer, end the loading or say that it failed, so an earlier
     * view that answers late does not replace the one on screen, and its
     * failure, which says nothing about that view, is not reported. Leaving
     * the page counts too (disconnectedCallback). */
    private fetchSeq = 0;
    /** Set when a bare `#/calendar` opened before the account settings finished loading. */
    private awaitingDefaultView = false;
    @state() private promptMode: 'add' | 'rename' | EditableCalendarProperty | null = null;
    @state() private promptTarget: CalendarData | null = null;
    @state() private calendarToDelete: any = null;
    @state() private eventToDelete?: DeletableEvent & { deleteOccurrenceId?: string; deleteFollowing?: boolean };
    /** Who tells guests about changes, as the calendar listing says: the server, or alps by email. */
    @state() private scheduling: 'server' | 'email' = 'email';
    @state() private activeKebabMenu: string | null = null;
    @state() private sharingMenu?: CalendarSharingTarget;
    @state() private sharingDialog?: CalendarSharingTarget;
    private sharingProbe = 0;
    @state() private isSidebarDragging = false;

    static styles = [
        motionStyles,
        checkboxStyles,
        sidebarLayoutStyles,
        sectionHeadingStyles,
        popupStyles,
        css`
        :host {
            display: flex;
            flex-direction: column;
            width: 100%;
            height: 100%;
        }

        .app-container.collapsed .main-content {
            box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) calc(-4px * var(--ui-inline-direction, 1)) 0 var(--edge-shadow-blur, 4px) -2px;
            z-index: 25;
            border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
            position: relative;
        }

        .layout {
            display: flex;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background-color: var(--bg-primary, #ffffff);
        }

        .sidebar-content {
            flex: 1;
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }

        .sidebar-scroll-content {
            padding: 16px;
            display: flex;
            flex-direction: column;
            height: 100%;
            box-sizing: border-box;
            gap: 24px;
        }

        alps-sidebar-content[strip] .sidebar-scroll-content {
            padding-inline: 8px;
        }
        alps-sidebar-content[strip] .calendars-list {
            overflow: hidden;
        }
        alps-sidebar-content[strip] .calendar-item,
        alps-sidebar-content[strip] .calendar-control {
            justify-content: flex-start;
            margin-inline-start: 0;
        }
        alps-sidebar-content[strip] .calendar-item {
            padding-inline: 16px;
        }
        alps-sidebar-content[strip] .calendar-checkbox {
            margin-inline-end: 0;
        }
        alps-sidebar-content[strip] .calendar-control > span,
        alps-sidebar-content[strip] .calendar-item > :not(.calendar-control, .calendar-checkbox, .popup-open, .storage-open),
        alps-sidebar-content[strip] alps-sidebar-calendar {
            display: none;
        }

        .calendars-list {
            flex: 1;
            overflow-y: auto;
        }

        .calendar-item {
            display: flex;
            align-items: center;
            position: relative;
            min-block-size: 36px;
            padding: 3px 8px;
            box-sizing: border-box;
            border-radius: var(--radius-md, 6px);
            cursor: pointer;
            color: var(--text-primary);
            margin-bottom: 2px;
            user-select: none;
            transition: background 0.15s;
        }

        /* As a folder in the mail sidebar is, on any ground. */
        .calendar-item:hover {
            background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
        }

        @media (pointer: coarse) {
            .calendar-item {
                min-block-size: 44px;
            }
        }

        .tasks-toggle {
            position: relative;
        }

        .task-switch-input {
            position: absolute;
            inset: 0;
            inline-size: 100%;
            block-size: 100%;
            margin: 0;
            opacity: 0;
            cursor: pointer;
        }

        .tasks-toggle:has(.task-switch-input:focus-visible) {
            outline: 2px solid var(--accent-color, #005A9E);
            outline-offset: -2px;
        }

        .completed-toggle {
            margin-inline-start: 24px;
        }

        .calendar-order-status {
            position: absolute;
            inline-size: 1px;
            block-size: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }

        /* The part of the row that is its checkbox: the box and the name. The
           row's menu sits beside it, not in it. */
        .calendar-control {
            display: flex;
            align-items: center;
            flex: 1;
            min-width: 0;
            border-radius: var(--radius-sm, 4px);
        }

        .calendar-item span {
            font-size: 14px;
            color: var(--text-primary, #111827);
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .calendar-item .calendar-lock,
        .calendar-item .calendar-default {
            flex: none;
            margin-inline-start: 8px;
            color: var(--text-secondary, #4b5563);
        }

        .calendar-lock svg,
        .calendar-default svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
        }

        .calendar-item .calendar-description {
            display: block;
            font-size: 12px;
            color: var(--text-secondary, #4b5563);
        }
        /* Drawn in the calendar's colour, the legend for its events.
           Forced colors would paint the box and its fill in system colours
           and lose the colour: kept. The check says whether it is on. */
        .calendar-checkbox {
            forced-color-adjust: none;
            width: 16px;
            height: 16px;
            border-radius: var(--radius-sm, 4px);
            border: 2px solid var(--cal-color);
            display: flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
            background-color: transparent;
            margin-inline-end: 8px;
            flex-shrink: 0;
        }

        .calendar-checkbox.checked {
            background-color: var(--cal-color);
        }

        /* Tasks have no calendar colour of their own. */
        .calendar-checkbox.tasks {
            flex: none;
            forced-color-adjust: auto;
            --cal-color: var(--text-secondary, #4b5563);
        }

        @media (forced-colors: active) {
            .calendar-checkbox.tasks {
                border-color: CanvasText;
                background-color: Canvas;
            }
            .calendar-checkbox.tasks.checked {
                forced-color-adjust: none;
                border-color: Highlight;
                background-color: Highlight;
                --cal-text: HighlightText;
            }
        }

        .calendar-checkbox svg {
            width: 12px;
            height: 12px;
            color: var(--cal-text, #fff);
            fill: currentColor;
        }

        .sidebar-footer-btn {
            background: transparent;
            border: none;
            color: var(--text-primary);
            font-weight: 500;
            font-size: 14px;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 8px;
            border-radius: var(--radius-md, 6px);
            width: 100%;
        }

        .sidebar-footer-btn:hover {
            background-color: var(--border-color, #e5e7eb);
        }

        .sidebar-footer-btn svg {
            width: 18px;
            height: 18px;
            color: var(--text-secondary, #4b5563);
        }

        .calendar-actions {
            display: none;
            align-items: center;
            margin-inline-start: auto;
            margin-inline-end: -4px;
        }

        @media (hover: hover) {
            .calendar-item:hover .calendar-actions {
                display: flex;
            }
        }
        @media (hover: none) {
            .calendar-actions { display: flex; }
        }
        /* Shown while the keyboard is in its row, so that Tab reaches the
           menu from the calendar's checkbox: a button inside display: none is
           no Tab stop, and so it could never take the focus that shows it.
           Not while a click has put the focus on the checkbox: a click leaves
           the row as it was. */
        .calendar-item:focus-within:not(:has(.calendar-control:focus:not(:focus-visible))) .calendar-actions {
            display: flex;
        }
        .calendar-actions:focus-within,
        .calendar-actions.popup-open,
        .calendar-actions.storage-open {
            display: flex;
        }

        .main-content {
            flex: 1;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            background-color: var(--bg-primary, #ffffff);
            justify-content: center;
            /* The toolbar fits itself to the room the calendar has, which an
               event or task open beside it takes a part of. */
            container: calendar-main / inline-size;
        }

        /* The event or task open beside the calendar, the whole height of
           it: the panel's toolbar in line with the calendar's. */
        task-panel, event-panel, calendar-event-editor {
            flex: 0 0 var(--task-panel-width, 340px);
            min-width: 0;
            container: calendar-panel / inline-size;
            border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
            /* A pane beside the calendar, in the tone a theme gives one. */
            --detail-bg: var(--pane-bg, var(--bg-primary, #ffffff));
        }
        /* On a phone the open event or task takes the calendar's place. */
        .layout.mobile task-panel, .layout.mobile event-panel, .layout.mobile calendar-event-editor {
            flex: 1;
            border-inline-start: none;
        }
        .layout.mobile.panel-open .main-content {
            display: none;
        }

        @container calendar-panel (inline-size <= 360px) {
            alps-toggle[slot="creation"] {
                --toggle-padding-inline: 8px;
            }
        }

        .share-invitations {
            flex: none;
            max-block-size: min(38vh, 320px);
            overflow: auto;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
            padding: 12px 16px;
        }

        .share-invitations h2 {
            font-size: 16px;
            margin: 0;
        }

        .share-invitations ul {
            list-style: none;
            margin: 8px 0 0;
            padding: 0;
        }

        .share-invitations li, .share-invitation-actions {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
        }

        .share-invitations li + li {
            margin-block-start: 8px;
        }

        .share-invitation-details {
            flex: 1;
            min-inline-size: min(100%, 180px);
            overflow-wrap: anywhere;
        }

        .share-invitation-details small + small {
            margin-inline-start: 8px;
        }

        .toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            height: 57px;
            padding: 0 24px;
            box-sizing: border-box;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            flex-shrink: 0;
            background: var(--bg-primary, #ffffff);
        }

        .toolbar-left {
            flex: 1;
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }

        /* The button's padding hangs into the toolbar's, so its text lines up
           with the rest. The heading, not the button, takes the margin: the
           button may fill the heading, and no more. */
        .toolbar-left h2 {
            min-inline-size: 0;
            margin: 0;
            margin-inline-start: -6px;
            font-size: 24px;
            font-weight: 600;
        }

        /* The title opens Go to date. Block boxes down to the button, so a
           long title ends in an ellipsis rather than pushing the rest out. */
        .title alps-popup {
            display: block;
            min-inline-size: 0;
        }

        /* The shared button at the heading's size, which 1em follows. */
        .title-button {
            --btn-font-size: 1em;
            --btn-padding: 1px 5px;
            --btn-gap: 6px;
        }

        .title-text {
            min-inline-size: 0;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            font-weight: 600;
            color: var(--text-primary, #111827);
        }

        .title-icon {
            display: none;
            flex: none;
            color: var(--text-muted);
        }

        .title-icon svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
        }

        .toolbar-left .sub-title {
            font-weight: 300;
            color: var(--text-secondary, #4b5563);
        }

        .toolbar-center {
            flex: 1;
            display: flex;
            justify-content: center;
        }

        .toolbar-right {
            flex: 1;
            display: flex;
            justify-content: flex-end;
            align-items: center;
            gap: 8px;
        }

        .view-select {
            display: none;
            inline-size: 9rem;
        }

        /* Beside an open event or task, or in a narrow window, the toolbar has
           less room than the title, the views and the buttons take in a row:
           the views become a list to pick from, and the title gives way. */
        @container calendar-main (max-width: 880px) {
            .toolbar {
                padding: 0 16px;
                gap: 12px;
            }
            .toolbar-left h2 {
                font-size: 20px;
            }
            .toolbar-center, .toolbar-right {
                flex: none;
            }
            .view-toggle {
                display: none;
            }
            .view-select {
                display: block;
            }
        }
        @container calendar-main (max-width: 600px) {
            .toolbar {
                padding: 0 12px;
                gap: 8px;
            }
            .toolbar-left h2 {
                font-size: 18px;
            }
            .toolbar-right {
                gap: 2px;
            }
            .view-select {
                inline-size: 7rem;
            }
        }
        /* The zone chip gives up its name before the title gives up any of its
           own: the clock alone, the zone in its name and in the menu. */
        @container calendar-main (max-width: 1240px) {
            .zone-chip::part(chip-name) {
                display: none;
            }
        }
        /* No room left for the title: it is still the heading screen readers
           find, and the name of Go to date, which a calendar icon stands for. */
        @container calendar-main (max-width: 480px) {
            .toolbar-left {
                flex: none;
            }
            .title-text {
                position: absolute;
                inline-size: 1px;
                block-size: 1px;
                overflow: hidden;
                clip-path: inset(50%);
            }
            .title-button::part(caret) {
                display: none;
            }
            .title-icon {
                display: flex;
            }
            .zone-chip {
                display: none;
            }
        }

        /* Invitations waiting for an answer, beside the title. */
        /* A compact alps-button, the height of the toolbar's other controls. */
        .invitations-pill {
            flex: none;
            --btn-padding: 5px 10px;
            --btn-gap: 6px;
            --btn-font-size: 13px;
        }

        .invitation-count {
            font-weight: 600;
            font-variant-numeric: tabular-nums;
        }

        /* The zones and the invitations open beside the menu, from its items. */
        .toolbar-submenu {
            display: block;
        }

        /* The toolbar's popups, each as wide as its content wants and no wider
           than the window. Where a submenu has no room beside the menu for
           its --popup-size, it opens below the item. */
        .jump-date-popup, .invitations-popup, .toolbar-submenu {
            --popup-width: min(var(--popup-size), calc(100vw - 24px));
            --popup-min-width: 0;
            --popup-max-width: calc(100vw - 24px);
        }

        .jump-date-popup {
            --popup-size: 22rem;
        }

        .invitations-popup, .toolbar-submenu.invitation-list {
            --popup-size: 20rem;
        }

        .toolbar-submenu[data-submenu="zone"] {
            --popup-size: 18rem;
        }

        /* What an item is at: the zone in use, On or Off, how many wait. */
        .toolbar-menu .item-end {
            flex: none;
            margin-inline-start: 8px;
        }

        .toolbar-menu .item-detail {
            max-inline-size: 10rem;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            font-size: 12px;
            color: var(--text-muted, #6b7280);
        }

        .toolbar-menu .item-count {
            font-size: 12px;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            color: var(--btn-primary-bg, #2563eb);
        }

        /* Live updates while they change: busy, not dimmed. */
        .toolbar-menu .calendar-push[aria-disabled="true"] {
            opacity: 1;
            cursor: progress;
        }

        /* The invitations waiting for an answer, as links in a menu. */
        .invitation-list .menu-status {
            margin: 0;
            padding: 8px 16px;
            font-size: 13px;
            color: var(--text-muted, #6b7280);
        }

        .invitation-list .menu-status[hidden] {
            display: none;
        }

        .invitation-list .invitation-item {
            text-decoration: none;
        }

        .invitation-list .invitation-item .item-text {
            display: flex;
            flex-direction: column;
            min-inline-size: 0;
        }

        .invitation-list .invitation-title,
        .invitation-list .invitation-meta {
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }

        .invitation-list .invitation-meta {
            font-size: 12px;
            color: var(--text-muted, #6b7280);
        }

        .jump-date-form {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            align-items: end;
            gap: 8px;
            padding: 12px;
            color: var(--text-primary);
        }
        .jump-date-form alps-input { min-inline-size: 0; }
        .jump-date-form alps-button { align-self: end; }

        .mobile-bottom-header {
            height: 57px;
            box-sizing: border-box;
            padding: 0 12px;
            border-top: 1px solid var(--border-color, #e5e7eb);
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--bg-primary, #ffffff);
            flex-shrink: 0;
            position: relative;
            z-index: 10;
            box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
        }

        .mobile-bottom-actions {
            display: flex;
            width: 100%;
        }

        @media (max-width: 768px) {
            .toolbar {
                padding: 0 12px;
            }
            .toolbar-left {
                flex: 1;
                min-width: 0;
            }
            .toolbar-left h2 {
                font-size: 18px;
            }
            .toolbar-left h2 .sub-title {
                display: none;
            }
            .toolbar-right {
                flex: unset;
                gap: 4px;
            }
        }

        .search-dates {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            padding: 4px 16px;
            color: var(--text-secondary);
        }

        /* A toggle: the shared button, pressed while every date is searched. */
        .search-scope {
          --btn-padding: 6px 10px;
        }

        .calendar-body {
            flex: 1;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            position: relative;
        }
    `];

    private _lastWeekStart = 1;

    private async applyDisplayZone(name: string) {
        if (name === this.requestedDisplayZone) return;
        this.requestedDisplayZone = name;
        const load = ++this.displayZoneLoad;
        let selected: CalendarZone;
        try {
            // Without a native Temporal, this fetches the zone's code.
            selected = await loadCalendarZone(name);
        } catch (e) {
            if (load !== this.displayZoneLoad) return;
            // The calendar stays in the zone it is drawn in, and the next
            // change of settings or return to the page asks again.
            if (this.toolbarDisplayZoneOverride === name) this.toolbarDisplayZoneOverride = undefined;
            this.requestedDisplayZone = this.appliedDisplayZone;
            console.error('Failed to load the calendar display time zone', e);
            this.reportFailure('calendar.loadFailed');
            return;
        }
        // Leaving the page ends the load (disconnectedCallback).
        if (load !== this.displayZoneLoad) return;
        this.displayZone = selected;
        this.appliedDisplayZone = name;
        if (this.initialBrowserDate) {
            this.currentDate = selected.date(new Date());
            this.initialBrowserDate = false;
            if (!isSettingsHash(window.location.hash)) {
                const base = this.hashFor(this.viewMode, this.currentDate, this.searchQuery, this.searchScope, this.linkedCalendar);
                history.replaceState(history.state, '', calendarItemHash(base, this.openItem));
            }
        }
        void this.fetchData();
    }

    private getConfiguredDisplayZone() {
        return calendarDisplayZone(this.settingsStore?.getState().calendarDisplayZone);
    }

    private getToolbarDisplayZone() {
        return this.toolbarDisplayZoneOverride ?? this.getConfiguredDisplayZone();
    }

    /**
     * The browser's zone choice, which names the zone it stands for, then UTC,
     * the browser's and the saved zone, then every other zone the browser
     * knows, sorted. Rendering reads it often, so the list of some 400 zones
     * is built again only when its inputs change.
     */
    private getToolbarZoneChoices(browserZoneName: string) {
        const configuredZone = this.getConfiguredDisplayZone();
        const browserLabel = this.i18nStore?.t('calendar.browserZone') ?? '';
        const key = [configuredZone, browserZoneName, browserLabel].join('\n');
        if (this.toolbarZoneChoices?.key !== key) {
            const first = [...new Set(['UTC', browserZoneName, configuredZone].filter(Boolean))];
            const rest = SUPPORTED_TIME_ZONES.filter(zone => !first.includes(zone)).sort();
            this.toolbarZoneChoices = {
                key,
                choices: [
                    { value: '', label: browserLabel, detail: browserZoneName },
                    ...[...first, ...rest].map(zone => ({ value: zone, label: zone })),
                ],
            };
        }
        return this.toolbarZoneChoices.choices;
    }

    private handleToolbarDisplayZoneChange = (event: CustomEvent<{ zone: string }>) => {
        const selected = event.detail.zone;
        const configured = this.getConfiguredDisplayZone();
        this.toolbarDisplayZoneOverride = selected === configured ? undefined : selected;
        void this.applyDisplayZone(selected);
    };

    private _handleSettingsChange = () => {
        if (this.settingsStore) {
            const state = this.settingsStore.getState();
            this.sidebarCollapsed = state.sidebarCollapsed;
            this.hiddenCalendarPaths = new Set(state.hiddenCalendars);
            if (this.settingsStore.recordRead) {
                const zone = calendarDisplayZone(state.calendarDisplayZone);
                // A zone saved in Settings is the user's latest word and ends
                // the toolbar's choice, as does saving the zone it chose.
                if (this.savedDisplayZoneSeen !== undefined && zone !== this.savedDisplayZoneSeen) {
                    this.toolbarDisplayZoneOverride = undefined;
                }
                this.savedDisplayZoneSeen = zone;
                if (this.toolbarDisplayZoneOverride === zone) this.toolbarDisplayZoneOverride = undefined;
                const activeZone = this.toolbarDisplayZoneOverride ?? zone;
                if (!activeZone) this.initialBrowserDate = false;
                void this.applyDisplayZone(activeZone);
            }

            const weekStart = this.getFirstDayOfWeek();
            const weekStartChanged = weekStart !== this._lastWeekStart;
            this._lastWeekStart = weekStart;

            // Manage background sync interval based on checkMailInterval (in minutes)
            if (this.syncIntervalTimer) {
                clearInterval(this.syncIntervalTimer);
                this.syncIntervalTimer = null;
            }
            if (state.checkMailInterval && state.checkMailInterval > 0) {
                const ms = state.checkMailInterval * 60 * 1000;
                this.syncIntervalTimer = setInterval(() => {
                    void this.fetchData();
                    void this.refreshInvitationCount();
                }, ms);
            }
            let defaultViewApplied = false;
            if (this.awaitingDefaultView && this.settingsStore.recordRead) {
                this.awaitingDefaultView = false;
                const choice = calendarDefaultView(state.calendarDefaultView);
                const preferred = choice === 'last-used' ? calendarLastUsedView(state.calendarLastUsedView) : choice;
                if (this.viewMode !== preferred) {
                    this.viewMode = preferred;
                    if (!isSettingsHash(window.location.hash)) {
                        const base = this.hashFor(this.viewMode, this.currentDate, this.searchQuery, this.searchScope, this.linkedCalendar);
                        history.replaceState(history.state, '', calendarItemHash(base, this.openItem));
                    }
                    defaultViewApplied = true;
                }
            }
            if (defaultViewApplied || (weekStartChanged && this.viewMode === 'week')) {
                void this.fetchData();
            }
            if (this.settingsStore.recordRead && !this.awaitingDefaultView) this.rememberCalendarView();
            this.requestUpdate();
        }
    };

    private getFirstDayOfWeek(): number {
        return this.settingsStore?.getState()?.weekStart ?? 1;
    }

    async connectedCallback() {
        super.connectedCallback();
        const hash = pageHash() ?? '';
        const bareRoute = /^#\/calendar\/?(?:\?|$)/.test(hash);
        this.initialBrowserDate = bareRoute;
        this.showInitialLoader = isBooting();
        if (bareRoute) {
            const state = this.settingsStore?.getState();
            const choice = calendarDefaultView(state?.calendarDefaultView);
            this.viewMode = choice === 'last-used' ? calendarLastUsedView(state?.calendarLastUsedView) : choice;
            this.awaitingDefaultView = Boolean(this.settingsStore && !this.settingsStore.recordRead);
        } else {
            this.awaitingDefaultView = false;
        }
        window.addEventListener('resize', this.handleResize);
        window.addEventListener('hashchange', this.handleHashChange);
        document.addEventListener('keydown', this.handleShortcut);
        if (this.settingsStore) {
            this._lastWeekStart = this.getFirstDayOfWeek();
            this.settingsStore.addEventListener('change', this._handleSettingsChange);
            this._handleSettingsChange();
        }
        this.parseHash(hash);
        void this.refreshInvitationCount();
        await this.fetchData();
    }

    disconnectedCallback() {
        stopEventDrag();
        super.disconnectedCallback();
        // The event or task open beside the calendar stays open, as the page
        // does, and an event still being read is read again on the way back
        // (followLinkedEvent). Away, the history beneath its entry is not
        // this page's to know.
        this.linkedRead?.abort();
        this.linkedRead = undefined;
        this.itemEntry = false;
        this.storageDialogCalendarPath = undefined;
        this.storageDialogTrigger = undefined;
        this.shareInvitationsRead?.abort();
        this.shareInvitationsRead = undefined;
        this.sharingProbe++;
        this.sharingMenu = undefined;
        window.removeEventListener('resize', this.handleResize);
        window.removeEventListener('hashchange', this.handleHashChange);
        document.removeEventListener('keydown', this.handleShortcut);
        if (this.settingsStore) {
            this.settingsStore.removeEventListener('change', this._handleSettingsChange);
        }
        if (this.syncIntervalTimer) {
            clearInterval(this.syncIntervalTimer);
            this.syncIntervalTimer = null;
        }
        // Leaving ends the page's reads. One still in flight stayed the latest,
        // so it wrote its answer into a page no longer on screen and, when it
        // failed, put its toast over Mail or Settings. The page is kept, and
        // coming back starts a read of its own (connectedCallback), which ends
        // the loading this one leaves set.
        this.awaitingDefaultView = false;
        // A display zone still loading is not drawn into a page off screen.
        // Coming back asks for it again.
        this.displayZoneLoad++;
        this.requestedDisplayZone = this.appliedDisplayZone;
        this.fetchSeq++;
        this.invitationCountSeq++;
        this.invitationCount = undefined;
        this.pendingInvitations = [];
        // The invitations' list closes as the page goes, without a
        // popup-close (AlpsPopup's teardown is not a close). Left open here,
        // it kept the pill, counting none, after the last was answered away.
        this.invitationsOpen = false;
        this.loadedEventWindow = undefined;
        this.clearPushHighlights();
    }

    private async refreshInvitationCount(useRecent = true) {
        const account = activeUsername();
        if (!this.isConnected || !account) return;
        const seq = ++this.invitationCountSeq;
        try {
            const inbox = await invitationService.fetchInbox({ useRecent });
            if (seq === this.invitationCountSeq && account === activeUsername()) {
                this.invitationCount = pendingInvitationCount(inbox.items);
                this.pendingInvitations = inbox.items.filter(item => item.canRespond);
            }
        } catch {
            if (seq === this.invitationCountSeq) {
                this.invitationCount = undefined;
                this.pendingInvitations = [];
            }
        }
    }

    /** A list of the invitations opened: they are read again, and it says so meanwhile. */
    private async updateInvitations() {
        this.invitationsUpdating = true;
        try {
            await this.refreshInvitationCount(false);
        } finally {
            this.invitationsUpdating = false;
        }
    }

    /**
     * The invitations waiting for an answer, each a link to where it is
     * answered: its message, or the invitation inbox for one the calendar
     * server holds. Those already read stay while they are read again.
     */
    private renderInvitationList() {
        const t = (key: string, params?: Record<string, unknown>) => this.i18nStore?.t(key, params) ?? '';
        const status = this.invitationsUpdating ? t('calendar.menuUpdating')
            : this.invitationCount === undefined ? t('invitations.inboxFailed')
            : this.pendingInvitations.length ? '' : t('invitations.inboxEmpty');
        return html`
            <p class="menu-status" role="status" ?hidden=${!status}>${status}</p>
            ${this.pendingInvitations.map(item => {
                const kind = item.state === 'update' ? 'updated' : 'invitation';
                const href = item.messageUid ? `#/mailbox/INBOX?${new URLSearchParams({ uid: item.messageUid })}` : '#/calendar/invitations';
                return html`<a class="dropdown-item invitation-item" href=${href}>
                    <span class="item-text">
                        <bdi class="invitation-title">${item.summary || t('calendar.noTitle')}</bdi>
                        <span class="invitation-meta">${t(`invitations.kinds.${kind}`)}${item.person ? html` · ${isolatedCaption(item.person.name, item.person.email)}` : ''}</span>
                    </span>
                </a>`;
            })}
        `;
    }

    /** Says a write failed. Deleting a calendar, deleting an event and saving a
     * calendar all reported failure to the console only, so the UI went on
     * showing the state the user had asked for. */
    private reportFailure(key: string) {
        window.dispatchEvent(new CustomEvent('show-toast', {
            detail: { message: this.i18nStore?.t(key), type: 'error', duration: 5000 }
        }));
    }

    private parseHash(hash: string = window.location.hash) {
        if (!hash.startsWith('#/calendar')) return false;

        const path = hash.substring(1);
        const [pathStr, queryStr] = path.split('?');
        const parts = pathStr.split('/');
        
        let changed = false;

        if (parts.length >= 3) {
            const mode = parts[2] as ViewMode;
            if (VIEW_MODES.includes(mode)) {
                this.awaitingDefaultView = false;
                if (this.viewMode !== mode) {
                    this.viewMode = mode;
                    changed = true;
                }
            }
        }

        if (parts.length >= 4) {
            const dateStr = parts[3];
            let newDate = new Date(this.currentDate);
            if (this.viewMode === 'year') {
                const y = parseInt(dateStr, 10);
                if (!isNaN(y)) newDate.setFullYear(y);
            } else if (this.viewMode === 'month') {
                const [y, m] = dateStr.split('-');
                if (y && m) {
                    // Constructed, not set field by field. setMonth on the 29th–31st
                    // rolls into the following month when the target month is
                    // shorter — January 31 becomes "April 31", which is May 1 —
                    // before setDate(1) runs, so a link to April opened May on the
                    // last days of a long month.
                    newDate = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
                }
            } else {
                const [y, m, d] = dateStr.split('-');
                if (y && m && d) {
                    // As above: set field by field from the 31st, February 15
                    // became March 15.
                    newDate = localDay(parseInt(y, 10), parseInt(m, 10), parseInt(d, 10));
                }
            }
            
            if (newDate.getFullYear() !== this.currentDate.getFullYear() ||
                newDate.getMonth() !== this.currentDate.getMonth() ||
                newDate.getDate() !== this.currentDate.getDate()) {
                this.currentDate = newDate;
                changed = true;
            }
        }
        
        const params = new URLSearchParams(queryStr);
        const linkedCalendar = params.get('cal') || undefined;
        if (this.linkedCalendar !== linkedCalendar) {
            this.linkedCalendar = linkedCalendar;
            this.pendingCalendarFocus = linkedCalendar ? { path: linkedCalendar, show: false } : undefined;
            changed = true;
        }
        const query = params.get('q') ?? '';
        const picked = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
        const scope = query && params.get('scope') === 'all' ? 'all'
            : query && searchWindow(picked) ? picked : undefined;
        const bare = pathStr === '/calendar' || pathStr === '/calendar/';
        let eventLink = eventLinkFrom(params);
        let task = eventLink ? '' : params.get('task') ?? '';
        // The Calendar tab, back to an event or a task left open: it stays open.
        const open = bare && !eventLink && !task ? this.openItem : undefined;
        if (open && 'task' in open) task = open.task;
        else if (open) eventLink = open.event;
        this.addressTask = task;
        this.addressEvent = eventLink;
        // An edit open beside the calendar is left only once the user agrees:
        // see followAddress.
        if (!this.panelEdit || this.addressKeepsEditor()) this.syncEventLink(eventLink);
        if (this.searchQuery !== query) {
            this.searchQuery = query;
            changed = true;
        }
        if (this.searchScope !== scope && (this.searchScope === 'all' || scope === 'all' ||
            this.searchScope?.from !== scope?.from || this.searchScope?.to !== scope?.to)) {
            this.searchScope = scope;
            changed = true;
        }

        if (this.settingsStore?.recordRead && !this.awaitingDefaultView) this.rememberCalendarView();

        // A bare `#/calendar`, which is what the Calendar tab sets, is completed
        // IN PLACE with the view and date the page is showing. That is not a
        // place the user went, so it must not be a history entry. Assigning the
        // hash made it one: Back returned to the bare URL, whose `hashchange`
        // ran this again and pushed the view forward, and Back could never
        // leave the calendar. `replaceState` fires no `hashchange`, so the
        // caller fetches on `changed` as the event would have.
        if (!isSettingsHash(window.location.hash) && bare) {
            const base = this.hashFor(this.viewMode, this.currentDate, this.searchQuery, this.searchScope, linkedCalendar);
            history.replaceState(history.state, '', calendarItemHash(base, eventLink ? { event: eventLink } : task ? { task } : undefined));
        }

        return changed;
    }

    private handleHashChange = () => {
        this.initialBrowserDate = false;
        // Back or Forward elsewhere, or a link: the entry beneath is not known.
        if (window.location.hash !== this.itemEntryHash) this.itemEntry = false;
        if (this.parseHash()) {
            this.fetchData();
        }
        if (window.location.hash.startsWith('#/calendar')) void this.followAddress();
    };

    /**
     * Saves the displayed view while the account's default is Last used. A
     * fixed default has no use for it, so changing views then writes nothing.
     */
    private rememberCalendarView() {
        const store = this.settingsStore;
        if (!store?.recordRead) return;
        const state = store.getState();
        if (calendarDefaultView(state.calendarDefaultView) !== 'last-used') return;
        const lastUsed = calendarLastUsedView(state.calendarLastUsedView);
        if (lastUsed !== this.viewMode) {
            void store.updateSettings({ calendarLastUsedView: this.viewMode });
        }
    }

    /** The event or task open beside the calendar, as the address names it. */
    private get openItem(): CalendarItem | undefined {
        if (this.openTask) return { task: this.openTask.path };
        if (this.eventLink) return { event: this.eventLink };
        return undefined;
    }

    /** The event the link names, when the calendar has it loaded. */
    private loadedEvent(link: EventLink): EventData | undefined {
        return this.events.find(event => linksTo(link, event));
    }

    private syncEventLink(link?: EventLink) {
        if (JSON.stringify(link) === JSON.stringify(this.eventLink)) return;
        const before = this.eventLink;
        this.eventLink = link;
        // The editor opened or closed over the same event: it stays as read.
        if (link && before && this.linkedEvent && link.path === before.path && link.uid === before.uid
            && link.occurrence === before.occurrence) return;
        this.linkedRead?.abort();
        this.linkedRead = undefined;
        this.linkedEvent = link && this.loadedEvent(link);
        this.eventLinkFailed = false;
        if (link && !this.linkedEvent) void this.readEventLink(link);
    }

    /**
     * Reads the event a link names. `quiet` while the panel shows the event
     * already, read again: only an answer that it is gone takes it away, not
     * a read that failed on the way.
     */
    private async readEventLink(link: EventLink, quiet = false) {
        this.linkedRead?.abort();
        const request = new AbortController();
        this.linkedRead = request;
        try {
            const event = await calendarService.fetchLinkedEvent(link, request.signal);
            if (request.signal.aborted) return;
            this.linkedEvent = event;
            this.eventLinkFailed = false;
            // Moved to another calendar, where the server found it by its
            // UID: the address follows it.
            if (event.path !== link.path && this.eventLink === link) {
                this.eventLink = { ...link, path: event.path };
                this.replaceAddress(calendarItemHash(this.viewHash(), { event: this.eventLink }));
            }
        } catch (error) {
            if (request.signal.aborted) return;
            if (!quiet || isGone(error)) {
                this.linkedEvent = undefined;
                this.eventLinkFailed = true;
            }
        } finally {
            if (this.linkedRead === request) this.linkedRead = undefined;
        }
    }

    /**
     * The open event as the calendar now has it, after a read: changed,
     * answered, or moved elsewhere. One the calendar does not show, being
     * on another date, is read again from its link. A link that failed stays
     * failed until it is opened again. Not while the editor has it: the edit
     * is saved against the version it began from, so that a change made
     * elsewhere is refused, not overwritten.
     */
    private followLinkedEvent() {
        const link = this.eventLink;
        if (!link || this.panelEdit || this.eventLinkFailed) return;
        const loaded = this.loadedEvent(link);
        if (loaded) {
            this.linkedRead?.abort();
            this.linkedRead = undefined;
            this.linkedEvent = loaded;
            return;
        }
        if (this.linkedEvent || !this.linkedRead) void this.readEventLink(link, !!this.linkedEvent);
    }

    /** The address of the view on screen, with nothing open beside it. */
    private viewHash(): string {
        return this.hashFor(this.viewMode, this.currentDate, this.searchQuery, this.searchScope);
    }

    /**
     * Puts `hash` in the address bar: as an entry Back returns from, or in
     * place of the one there, which fires no `hashchange`, so it is read here.
     * Not while the Settings window is open over the page: the URL is the
     * window's, and the page's address waits beneath it.
     */
    private writeHash(hash: string, entry: 'push' | 'replace') {
        if (updateSettingsBackground(hash)) {
            if (this.parseHash(hash)) void this.fetchData();
            return;
        }
        if (window.location.hash === hash) return;
        if (entry === 'push') {
            window.location.hash = hash;
            return;
        }
        history.replaceState(history.state, '', hash);
        if (this.parseHash(hash)) void this.fetchData();
    }

    /** Puts `hash` in place of the address, which stays the item's own entry if it was. */
    private replaceAddress(hash: string) {
        const entry = this.itemEntry && window.location.hash === this.itemEntryHash;
        this.writeHash(hash, 'replace');
        if (entry) this.itemEntryHash = window.location.hash;
    }

    /**
     * Names the open event or task in the address. Opened over the calendar,
     * it has an entry of its own, which Back closes; another opened in its
     * place takes the same entry, so that Back does not walk through every
     * event read.
     */
    private showItemInAddress(item: CalendarItem) {
        const hash = calendarItemHash(this.viewHash(), item);
        if (this.itemEntry && window.location.hash === this.itemEntryHash) {
            this.writeHash(hash, 'replace');
            this.itemEntryHash = hash;
            return;
        }
        this.writeHash(hash, 'push');
        this.itemEntry = window.location.hash === hash;
        this.itemEntryHash = hash;
    }

    /**
     * Opens an event in the panel beside the calendar, in place of the event
     * or task open there; an edit is left only if the user agrees. The event
     * open already, being read or edited, stays as it is.
     */
    private async openEventPanel(event: EventData) {
        if (!this.openTask && this.eventLink && linksTo(this.eventLink, event)) return;
        if (!await this.leavePanel()) return;
        this.showEvent(event);
    }

    /** Puts `event` in the panel to be read, and names it in the address. */
    private showEvent(event: EventData) {
        const link = linkToEvent(event);
        this.openTask = undefined;
        this.taskPanelEditing = false;
        this.addressTask = '';
        this.panelEdit = undefined;
        this.linkedRead?.abort();
        this.linkedRead = undefined;
        this.eventLink = link;
        this.linkedEvent = event;
        this.eventLinkFailed = false;
        this.showItemInAddress({ event: link });
    }

    // Both a new event and a task created from a calendar slot use panelEdit.
    leaveNewItem() {
        if (!this.panelEdit || this.panelEdit.event) return;
        return this.leavePanel().then(left => {
            if (left) this.closePanel('none');
            return left;
        });
    }

    /** Whether the panel may go: it has no edit the user wants to keep. */
    private leavePanel(): Promise<boolean> {
        const panel = this.renderRoot?.querySelector<TaskPanel | CalendarEventEditor>('task-panel, calendar-event-editor');
        return panel ? panel.confirmLeave() : Promise.resolve(true);
    }

    /**
     * Whether the address still names what the editor has open: the event
     * edited, or nothing for a new event. An address that drops the `edit=1`
     * the editor was opened from, as Back from it does, does not.
     */
    private addressKeepsEditor(): boolean {
        const wanted = this.addressEvent;
        const open = this.eventLink;
        if (this.addressTask) return false;
        if (!open) return !wanted;
        return !!wanted && wanted.path === open.path && wanted.uid === open.uid
            && wanted.occurrence === open.occurrence && (wanted.edit || !open.edit);
    }

    /**
     * Closes the panel, and the address lets go of what it held: `back` to
     * the calendar's entry beneath when opening it pushed one, for a close
     * the user asked for; `replace` in place, for one the page makes, as on a
     * deletion; `none` when the address has already moved on.
     */
    private closePanel(address: 'back' | 'replace' | 'none' = 'replace') {
        const named = !!this.openItem;
        this.openTask = undefined;
        this.taskPanelEditing = false;
        this.panelEdit = undefined;
        this.addressTask = '';
        this.linkedRead?.abort();
        this.linkedRead = undefined;
        this.eventLink = undefined;
        this.linkedEvent = undefined;
        this.eventLinkFailed = false;
        if (!named || address === 'none') return;
        if (address === 'back' && this.itemEntry && window.location.hash === this.itemEntryHash) {
            this.itemEntry = false;
            history.back();
            return;
        }
        this.itemEntry = false;
        this.writeHash(this.viewHash(), 'replace');
    }

    /**
     * Opens or closes the panel as the address now says: Back, Forward, or a
     * link. A changed edit is asked about first, and kept, the address goes
     * back to naming what is edited. A task the calendar has no chip for,
     * once it has read (`read`, or no read under way), leaves the address.
     */
    private async followAddress(read = false) {
        if (this.panelEdit && !this.addressKeepsEditor()) {
            if (!await this.leavePanel()) {
                this.replaceAddress(calendarItemHash(this.viewHash(), this.openItem));
                return;
            }
            if (this.panelEdit && !this.addressKeepsEditor()) {
                this.panelEdit = undefined;
                this.syncEventLink(this.addressEvent);
            }
        }
        const wanted = this.addressTask;
        const open = this.openTask?.path ?? '';
        if (wanted === open) return;
        if (open) {
            if (!await this.leavePanel()) {
                this.replaceAddress(calendarItemHash(this.viewHash(), { task: open }));
                return;
            }
            if (this.addressTask !== wanted) return;
            this.openTask = undefined;
            this.taskPanelEditing = false;
        }
        if (!wanted) return;
        const chip = this.events.find(event => event.task?.path === wanted);
        if (chip?.task) {
            this.openTask = { ...chip.task, color: chip.color };
            this.taskPanelEditing = false;
        } else if (read || !this.loading) {
            this.addressTask = '';
            this.replaceAddress(calendarItemHash(this.viewHash(), this.openItem));
        }
    }

    /** An edit the address asked for (`edit=1`) ends: the address names the event, to be read. */
    private leaveEditLink() {
        const link = this.eventLink;
        if (!link?.edit) return;
        this.replaceAddress(calendarItemHash(this.viewHash(), { event: { ...link, edit: false } }));
    }

    /** The address of a view: its mode, the date as that mode spells it, and
     * the search. */
    private hashFor(mode: ViewMode, date: Date, query: string = '', scope?: SearchScope, calendarPath?: string): string {
        const day = localDateKey(date);
        const period = mode === 'year' ? day.slice(0, -6) : mode === 'month' ? day.slice(0, -3) : day;
        let hash = `#/calendar/${mode}/${period}`;

        if (query) {
            hash += `?q=${encodeURIComponent(query)}`;
            if (scope === 'all') hash += '&scope=all';
            else if (scope) hash += `&from=${scope.from}&to=${scope.to}`;
        }
        if (calendarPath) hash += `${query ? '&' : '?'}cal=${encodeURIComponent(calendarPath)}`;
        return hash;
    }

    /** Goes to a view. Another view, date or search is the user's own move, so
     * it is a history entry, the one Back returns from; completing a bare
     * address is not (see parseHash).
     *
     * Not while the Settings window is open over the page: the URL is the
     * window's, and assigning it would close the window. */
    private navigate(mode: ViewMode, date: Date, query: string = '', scope?: SearchScope) {
        this.initialBrowserDate = false;
        this.awaitingDefaultView = false;
        // The event or task open beside the calendar stays open.
        const hash = calendarItemHash(this.hashFor(mode, date, query, scope), this.openItem);
        if (updateSettingsBackground(hash)) {
            if (this.parseHash(hash)) this.fetchData();
            return;
        }
        if (window.location.hash !== hash) {
            window.location.hash = hash;
        } else {
            this.fetchData();
        }
    }

    private handleResize = () => {
        this.isMobile = window.innerWidth <= 768;
    };

    @state() private notConfigured = false;

    private async fetchData(pushPaths?: ReadonlySet<string>) {
        // A page not on screen reads nothing. A save or delete that finishes
        // after the user has left still asks for a read, and that read's
        // failure was put over Mail or Settings. Coming back reads afresh
        // (connectedCallback).
        if (!this.isConnected) return;
        const seq = ++this.fetchSeq;
        this.notConfigured = false;
        this.loading = true;
        this.isSpinning = true;
        // Alongside the events, and apart from them: tasks that fail to load
        // leave the calendar's own events on screen, and say so separately.
        // Not during a search, whose results are events.
        const tasksLoad = this.showTasks && !this.searchQuery
            ? tasksService.fetchTasks(this.showCompletedTasks ? undefined : 'active').catch(err => {
                if (isCalDAVNotConfigured(err)) {
                    if (seq === this.fetchSeq) this.notConfigured = true;
                    return null;
                }
                console.error('Failed to load tasks for the calendar', err);
                if (seq === this.fetchSeq) this.reportFailure('tasks.loadFailed');
                return null;
            })
            : Promise.resolve(null);
        try {
            let start, end;
            const year = this.currentDate.getFullYear();
            const month = this.currentDate.getMonth();

            if (this.viewMode === 'year') {
                start = new Date(year, 0, 1);
                // The start of the day AFTER the last one drawn, as the week arm
                // does. Ending at 31 December 00:00 dropped that day's timed events.
                end = new Date(year + 1, 0, 1);
            } else if (this.viewMode === 'month') {
                start = new Date(year, month, 1);
                end = new Date(year, month + 1, 0);
                start.setDate(start.getDate() - 14);
                end.setDate(end.getDate() + 14);
            } else if (this.viewMode === 'week') {
                start = weekStart(this.currentDate, this.getFirstDayOfWeek());
                end = new Date(start);
                end.setDate(start.getDate() + 7);
            } else if (this.viewMode === 'agenda') {
                ({ start, end } = sevenDayRange(this.currentDate));
            } else {
                start = new Date(this.currentDate);
                start.setHours(0, 0, 0, 0);
                end = new Date(start);
                end.setDate(end.getDate() + 1);
            }

            const rangeStart = this.displayZone.startOfDay(start);
            const rangeEnd = this.displayZone.startOfDay(end);
            const searchRange = this.currentSearchWindow();
            const wallWindow = searchRange ?? { start, end };
            const searchWindow = searchRange && {
                start: this.displayZone.startOfDay(searchRange.start),
                end: this.displayZone.startOfDay(searchRange.end),
            };
            const allDatesZone = this.searchScope === 'all'
                ? this.displayZone.name ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
                : undefined;
            const eventWindow = JSON.stringify([this.viewMode, rangeStart, rangeEnd, this.searchQuery, this.searchScope, searchWindow, allDatesZone]);
            // The list and the events are read together: the events do not
            // need the list, and one after the other the page waited two
            // round trips for its first view. The list is still taken first.
            const eventsLoad = calendarService.fetchEvents(rangeStart, rangeEnd, this.searchQuery, { searchWindow, wallWindow, allDatesZone });
            // Awaited below unless the list fails first, which the catch reports.
            eventsLoad.catch(() => {});
            const calRes = await calendarService.fetchCalendars();
            if (seq !== this.fetchSeq) return;
            void this.loadShareInvitations(seq);
            this.scheduling = calRes.scheduling === 'server' ? 'server' : 'email';
            const evRes = await eventsLoad;
            if (seq !== this.fetchSeq) return;
            if ((evRes.failedCalendars ?? 0) > 0) this.reportFailure('calendar.someCalendarsFailed');
            const tasks = (await tasksLoad)?.tasks ?? [];
            if (seq !== this.fetchSeq) return;
            // Every calendar listed, the task lists among them: a task's chip
            // is drawn in its list's colour.
            const colorOf = calendarColors(calRes.calendars);
            const chips = taskChips(tasks, { zone: this.displayZone, includeCompleted: this.showCompletedTasks });
            const events = [...(evRes.events ?? []), ...chips].map(event => {
                const seriesMaster = evRes.series?.[event.path];
                const source = seriesMaster ?? event;
                const version = source.etag?.replace(/^"|"$/g, '');
                return {
                    ...event,
                    seriesMaster,
                    color: event.color || colorOf(event.calendarPath || event.path),
                    canMove: !source.task && !source.readOnly && !!version && !version.startsWith('W/')
                        && eventMoveTargets(source, calRes.calendars).length > 0,
                };
            });
            if (this.loadedEventWindow !== eventWindow || evRes.failedCalendars) {
                this.clearPushHighlights();
            } else if (pushPaths) {
                this.highlightPushChanges(events, pushPaths);
            }
            this.loadedEventWindow = evRes.failedCalendars ? undefined : eventWindow;
            this.events = events;
            this.taskLists = calRes.calendars.filter(holdsTasks).map((c: CalendarData) => ({ ...c, color: colorOf(c.path) }));
            this.followOpenTask();
            this.followLinkedEvent();
            void this.followAddress(true);

            this.calendars = calRes.calendars.filter(holdsEvents).map((c: any) => ({
                ...c,
                color: colorOf(c.path)
            }));
            this.calendarHomeQuota = calRes.quota;

            this.listedCalendarPaths = new Set(this.calendars.map(c => c.path));
            this.calendarListingPartial = !!calRes.partial;
            // A newly listed calendar starts visible. Forget one that is no
            // longer listed so it also comes back visible if it is recreated.
            // Wait for the account's settings so a stale local copy cannot
            // overwrite them while the first read is still in flight. A
            // partial listing may lack delegated calendars that still exist,
            // so it forgets none.
            if ((!this.settingsStore || this.settingsStore.recordRead) && !calRes.partial) {
                const kept = [...this.hiddenCalendarPaths].filter(path => this.listedCalendarPaths.has(path));
                if (kept.length < this.hiddenCalendarPaths.size) this.saveHiddenCalendars(kept);
            }
            const target = this.pendingCalendarFocus;
            if (target) {
                // The view is drawn: the page may be shown, which the focus waits for.
                this.firstViewLanded();
                await this.focusCalendar(target, seq);
                if (seq === this.fetchSeq && this.pendingCalendarFocus === target) this.pendingCalendarFocus = undefined;
            }
        } catch (e) {
            if (isCalDAVNotConfigured(e)) {
                if (seq === this.fetchSeq) {
                    this.notConfigured = true;
                    this.events = [];
                    this.loadedEventWindow = undefined;
                    this.clearPushHighlights();
                    this.calendars = [];
                    this.listedCalendarPaths = new Set();
                    this.calendarListingPartial = false;
                    this.calendarHomeQuota = undefined;
                }
                return;
            }
            console.error(e);
            // Said, not stored: `error` was written here and rendered nowhere, so a
            // calendar that failed to load simply showed no events.
            if (seq === this.fetchSeq) this.reportFailure('calendar.loadFailed');
        } finally {
            if (seq === this.fetchSeq) {
                this.loading = false;
                this.firstViewLanded();
            }
        }
    }

    /**
     * The page has its first view, read or failed: the shell may show it, and
     * a boot on it is over, as on Mail and Contacts.
     */
    private firstViewLanded() {
        if (this.pageReady) return;
        this.pageReady = true;
        announcePageReady(this);
        if (this.showInitialLoader) {
            this.showInitialLoader = false;
            endBoot();
        }
    }

    private highlightPushChanges(events: EventData[], pushPaths: ReadonlySet<string>): void {
        const changed = changedPushEvents(this.events, events.filter(event => this.isShown(event)), pushPaths);
        if (!changed.size) return;
        this.pushUpdatedEvents = changed;
        clearTimeout(this.pushHighlightTimer);
        this.pushHighlightTimer = setTimeout(() => this.clearPushHighlights(), 1500);
    }

    private clearPushHighlights(): void {
        clearTimeout(this.pushHighlightTimer);
        this.pushHighlightTimer = undefined;
        if (this.pushUpdatedEvents.size) this.pushUpdatedEvents = new Set();
    }

    private handleSpinIteration = () => {
        if (!this.loading) {
            this.isSpinning = false;
        }
    };

    private handleShortcut = (e: KeyboardEvent) => {
        const hash = window.location.hash;
        if (!matchesTabRoute(hash, 'calendar') || !characterShortcutAllowed(e)) return;
        // Let the editors handle their own keys, including checkboxes and buttons.
        if (e.composedPath().some(node => node instanceof HTMLElement && (node.localName === 'calendar-event-editor' || node.localName === 'task-panel'))) return;
        if (e.shiftKey && e.key !== '/') return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            if (e.composedPath().some(node => node instanceof HTMLElement && node.tabIndex >= 0)) return;
            const forward = getComputedStyle(this).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
            e.preventDefault();
            // A previous key can change the URL before its hashchange is delivered.
            this.parseHash(hash);
            this.changeDate(e.key === forward ? 1 : -1);
            return;
        }
        if (this.settingsStore?.getState().keyboardShortcuts === false) return;
        const view = CALENDAR_VIEW_SHORTCUTS.find(([key]) => key === e.key)?.[1];
        if (view) {
            this.parseHash(hash);
            this.setViewMode(view);
        } else if (e.key === 't') {
            this.goToToday();
        } else if (e.key === 'c' && this.canCreateEvent) {
            this.openNewItem();
        } else if (e.key === '/') {
            this.renderRoot.querySelector<AppHeader>('app-header')?.focusSearch();
        } else {
            return;
        }
        e.preventDefault();
    };

    private changeDate(offset: number, forceMode?: string) {
        let d = new Date(this.currentDate);
        const mode = (forceMode || this.viewMode) as ViewMode;
        if (mode === 'year' || mode === 'month') {
            // Constructed, with the day clamped to the target month. setMonth and
            // setFullYear keep the day of the month, and a day the target month
            // does not have rolls into the month after it: "next" from 31 January
            // opened March, and "previous" from 31 March stayed in March.
            const months = mode === 'year' ? offset * 12 : offset;
            const lastDay = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
            d = new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), lastDay));
        } else if (mode === 'week' || mode === 'agenda') {
            d.setDate(d.getDate() + offset * (mode === 'agenda' ? AGENDA_DAYS : 7));
        } else {
            d.setDate(d.getDate() + offset);
        }
        this.navigate(mode, d);
    }

    private get canCreateEvent(): boolean {
        return this.calendars.some(calendar => !calendar.readOnly);
    }

    private get canCreateTask(): boolean {
        return this.taskLists.some(list => !list.readOnly);
    }

    private get creation(): CalendarCreation {
        const tasks = this.canCreateTask;
        if (this.canCreateEvent) return tasks ? 'both' : 'event';
        return tasks ? 'task' : false;
    }

    /** A date opens an event by default. Add Event and its shortcut always open an event. */
    private async openNewItem(slot?: CalendarSlot, kind: 'event' | 'task' = slot && !this.canCreateEvent ? 'task' : 'event', fromSwitch = false) {
        if (kind === 'event' && !this.canCreateEvent) return;
        if (kind === 'task' && (!slot || !this.canCreateTask)) return;
        if (this.isMobile) this.mobileSidebarOpen = false;
        const active = deepActiveElement();
        const opener = fromSwitch && this.panelEdit?.opener !== undefined
            ? this.panelEdit.opener
            : active instanceof HTMLElement && !focusIsLost() ? active : null;
        if (!await this.leavePanel()) return;
        this.closePanel('back');
        const edit: CalendarEdit = { occurrence: false, following: false, slot, fromSwitch, opener };
        if (kind === 'task' && slot) {
            const { date, allDay, hour } = slot;
            // A date is a civil day. A selected hour is an instant in the
            // calendar's display zone, shown on the device clock in Tasks.
            edit.taskDue = hour === undefined || allDay
                ? { allDay: true, due: `${localDateKey(date)}T00:00:00Z` }
                : { allDay: false, due: this.displayZone.atTime(date, hour, 0).toISOString() };
        }
        this.panelEdit = edit;
    }

    private creationSwitch(edit?: CalendarEdit) {
        if (!edit?.slot || this.creation !== 'both') return nothing;
        const value = edit.taskDue ? 'task' : 'event';
        return html`
            <alps-toggle slot="creation" .label=${this.i18nStore?.t('calendar.createKind')}
                .options=${[
                    { value: 'event', label: this.i18nStore?.t('invitations.kinds.event') },
                    { value: 'task', label: this.i18nStore?.t('invitations.kinds.task') },
                ]}
                .value=${value}
                @change=${(event: CustomEvent<{ value: 'event' | 'task' }>) => {
                    // Keep the current selection while the editor asks about unsaved changes.
                    (event.currentTarget as AlpsToggle).value = value;
                    void this.openNewItem(edit.slot, event.detail.value, true);
                }}
            ></alps-toggle>
        `;
    }

    /**
     * Opens an event's editor in the panel beside the calendar, from its pen.
     * An edit open there is left first, only if the user agrees. An
     * occurrence of a series is edited in the `scope` the pen's menu chose.
     */
    private async openEventEditor(event: EventData, scope?: EditScope) {
        if (event.readOnly) return;
        if (event.task) {
            void this.openTaskPanel(event.task, true);
            return;
        }
        if (!await this.leavePanel()) return;
        this.showEventEditor(event, !!scope && scope !== 'series' && !!event.recurrenceId, scope === 'following');
    }

    /**
     * A drop on the calendar moves the event there, with no editor: the new
     * times are saved alone, and the panel then reads the event where it
     * went. An occurrence of a series asks which occurrences move first. An
     * edit open beside the calendar is left first, only if the user agrees.
     * A task's chip moves the date the task is due.
     */
    private async rescheduleEvent(event: EventData, move: CalendarMove) {
        if (!canDragEvent(event)) return;
        const due = event.task && movedTaskDue(event.task, move, this.displayZone);
        if (event.task ? !due : !movedEventTimes(event, event, move, this.displayZone)) return;
        if (!await this.leavePanel()) return;
        if (this.panelEdit?.taskDue) this.closePanel();
        else if (this.panelEdit) this.leaveEventEditor();
        if (this.taskPanelEditing) {
            this.taskPanelEditing = false;
            this.followOpenTask();
        }
        if (event.task && due) {
            void this.saveTaskMove({ task: event.task, due });
            return;
        }
        if ((event.canEditOccurrence || event.canEditFollowing) && event.recurrenceId) {
            this.scopeChoice = { event, action: 'move', move };
            return;
        }
        void this.saveMove({ event, occurrence: false, following: false, move });
    }

    /**
     * Saves the times a drop proposed, for the event or for the occurrences
     * in the scope chosen, and nothing else of it: what else it holds stays
     * as stored. A meeting's guests are asked about first, as the editor asks.
     * The chip moves at once; the panel reads the event once it is stored.
     */
    private async saveMove(drop: PendingMove, notify?: boolean) {
        this.pendingMove = undefined;
        const { event, occurrence, following, move } = drop;
        const edited = occurrence ? event : event.seriesMaster ?? event;
        // A series that keeps its times saves them as stored: the move would
        // be reported done and change nothing.
        if (!occurrence && edited.seriesDetailsOnly) {
            this.reportFailure('calendar.seriesCannotMove');
            return;
        }
        const times = movedEventTimes(edited, event, move, this.displayZone);
        // Where the chip dropped lands, the occurrence the panel then reads.
        const landed = movedEventTimes(event, event, move, this.displayZone);
        if (!times || !landed || !edited.etag) return;
        if (notify === undefined) {
            // An event that is over, and stays over, tells nobody.
            const ended = following ? event.seriesMaster?.ended : edited.ended;
            const staysOver = !!ended && new Date(times.end) <= new Date();
            if (tellsSomeone({ ...edited, ended: staysOver }, this.scheduling)) {
                this.pendingMove = { ...drop, ask: 'notify' };
                return;
            }
        }
        const dropped = (e: EventData) => e === event || (e.path === event.path && e.uid === event.uid
            && e.recurrenceId === event.recurrenceId && e.start === event.start && !e.task);
        this.events = this.events.map(e => dropped(e) ? { ...e, ...landed } : e);
        try {
            const saved = await calendarService.updateEvent(edited.path, {
                etag: edited.etag,
                resolveFields: ['time'],
                start: times.start,
                end: times.end,
                allDay: isAllDayEvent(edited),
                recurrenceId: occurrence ? edited.recurrenceId : undefined,
                following: following || undefined,
                notify,
                lang: this.i18nStore?.getLanguage?.(),
            });
            announceCalendarMailSubmission(saved, key => this.i18nStore?.t(key));
            await this.fetchData();
            // Occurrences moved from this one on are a series of their own,
            // stored at another path.
            const path = saved.path || edited.path;
            const stored = this.events.filter(e => e.path === path && !e.task)
                .sort((a, b) => Math.abs(Date.parse(a.start) - Date.parse(landed.start)) - Math.abs(Date.parse(b.start) - Date.parse(landed.start)))[0]
                ?? await calendarService.fetchEvent(path).catch(() => undefined);
            // An edit opened meanwhile stays.
            if (stored && !this.panelEdit && !this.taskPanelEditing) this.showEvent(stored);
        } catch (error) {
            if (error instanceof HttpStatusError && error.message === SERIES_NOTIFY_UNAVAILABLE) {
                this.pendingMove = { ...drop, ask: 'refused' };
            } else {
                const gone = isGone(error);
                const conflict = isVersionConflict(error);
                const badWallTime = error instanceof EventWallTimeError;
                const copyChanged = error instanceof HttpStatusError && error.message === SPLIT_COPY_CHANGED;
                if (!gone && !conflict && !badWallTime && !copyChanged) console.error('Failed to move event', error);
                this.reportFailure(gone ? 'calendar.deletedElsewhere'
                    : conflict ? 'calendar.moveChangedElsewhere'
                    : badWallTime ? 'calendar.eventWallTimeInvalid'
                    : copyChanged ? 'calendar.splitCopyChanged' : 'calendar.saveEventFailed');
            }
            await this.fetchData();
        }
    }

    /**
     * Saves the due date a drop gave a task, and the rest of it as it was
     * read. The people it is assigned to are asked about first, as the editor
     * asks. The chip moves at once; the panel reads the task once it is stored.
     */
    private async saveTaskMove(drop: PendingTaskMove, notify?: boolean) {
        this.pendingTaskMove = undefined;
        const { task, due } = drop;
        if (notify === undefined && taskTellsSomeone(task, this.scheduling)) {
            this.pendingTaskMove = drop;
            return;
        }
        const [landed] = taskChips([{ ...task, due }], { zone: this.displayZone, includeCompleted: true });
        this.events = this.events.map(e => e.task?.path === task.path ? { ...e, ...landed } : e);
        try {
            const saved = await tasksService.updateTask(task.path, {
                ...inputOf(task), due, notify, lang: this.i18nStore?.getLanguage?.(),
            });
            if (saved.sendFailed) this.reportFailure('invitations.notTold');
            await this.fetchData();
            // An edit opened meanwhile stays.
            if (!this.panelEdit && !this.taskPanelEditing) await this.openTaskPanel(saved);
        } catch (error) {
            const gone = isGone(error);
            const conflict = isVersionConflict(error);
            if (!gone && !conflict) console.error('Failed to move task', error);
            this.reportFailure(gone ? 'tasks.deletedElsewhere' : conflict ? 'tasks.moveChangedElsewhere' : 'tasks.saveFailed');
            await this.fetchData();
        }
    }

    private openMoveModal(event: EventData) {
        if (!event.canMove) return;
        this.eventToMove = event;
        this.moveCalendarPath = '';
        this.moveScope = '';
        this.moveError = '';
    }

    private async moveEvent() {
        const selected = this.eventToMove;
        const event = selected?.seriesMaster ?? selected;
        if (!event?.etag || this.moving || !eventMoveTargets(event, this.calendars).some(c => c.path === this.moveCalendarPath)) return;
        const allowsFollowing = selected?.canMoveFollowing && !!selected.recurrenceId;
        if (allowsFollowing && !this.moveScope) return;
        const recurrenceId = this.moveScope === 'following' ? selected?.recurrenceId : undefined;
        if (this.moveScope === 'following' && (!allowsFollowing || !recurrenceId)) return;
        this.moveError = '';
        this.moving = true;
        try {
            await calendarService.moveEvent(event.path, this.moveCalendarPath, event.etag, recurrenceId);
            this.eventToMove = undefined;
            // The occurrences from this one on are a new series now, which
            // the link to this one does not reach. A whole event moved is
            // followed to its calendar (followLinkedEvent).
            if (recurrenceId && this.linkedEvent?.path === event.path) this.closePanel();
            void this.fetchData();
        } catch (error) {
            if (isVersionConflict(error)) {
                this.moveError = 'calendar.moveConflict';
                void this.fetchData();
            } else if (isGone(error)) {
                this.moveError = 'calendar.deletedElsewhere';
                void this.fetchData();
            } else if (error instanceof HttpStatusError && error.status === 409 && error.message === 'calendar_move_unconfirmed') {
                this.moveError = 'calendar.moveUnconfirmed';
                void this.fetchData();
            } else if (error instanceof HttpStatusError && error.status === 409 && error.message === SPLIT_COPY_CHANGED) {
                this.moveError = 'calendar.splitCopyChanged';
                void this.fetchData();
            } else if (error instanceof HttpStatusError && error.status === 501) {
                this.moveError = 'calendar.moveUnsupported';
            } else {
                this.moveError = 'calendar.moveFailed';
            }
        } finally {
            this.moving = false;
        }
    }

    private showEventEditor(event: EventData, occurrence: boolean, following = false) {
        if (this.openTask || !this.eventLink || !linksTo(this.eventLink, event)) this.showEvent(event);
        this.panelEdit = { event, occurrence, following };
    }

    /** Whether the edit ends with the focus in the editor: it goes to the pen then. */
    private editorHasFocus(): boolean {
        const editor = this.renderRoot.querySelector('calendar-event-editor');
        return !!editor && (hasFocusWithin(editor) || focusIsLost());
    }

    /** The focus on the event panel's pen, once the panel is drawn again. */
    private async focusEventPen() {
        await this.updateComplete;
        await this.renderRoot.querySelector<EventPanel>('event-panel')?.focusPen();
    }

    /** The editor was left without saving: the event it opened on is read
     * again, and a new event's panel closes. */
    private leaveEventEditor = () => {
        const refocus = this.editorHasFocus();
        this.panelEdit = undefined;
        this.leaveEditLink();
        this.followLinkedEvent();
        if (refocus) void this.focusEventPen();
    };

    /**
     * The editor saved, and the panel reads the event as stored: the
     * calendar's copy once it is read again (see followLinkedEvent). A new
     * event, and occurrences that became a series of their own, are stored
     * at another path, where the panel finds them; until then the editor
     * stays, saved.
     */
    private handleEventSaved = async (e: CustomEvent<{ path?: string }>) => {
        const edit = this.panelEdit;
        if (!edit) return;
        const refocus = this.editorHasFocus();
        const path = e.detail?.path;
        if (!path || path === edit.event?.path) {
            this.panelEdit = undefined;
            this.leaveEditLink();
            if (refocus) void this.focusEventPen();
            await this.fetchData();
            return;
        }
        await this.fetchData();
        const stored = this.events.filter(event => event.path === path && !event.task)
            .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())[0]
            ?? await calendarService.fetchEvent(path).catch(() => undefined);
        if (this.panelEdit !== edit) return;
        if (!stored) {
            this.closePanel();
            return;
        }
        this.showEvent(stored);
        if (refocus) void this.focusEventPen();
    };

    /** A link with `edit=1` opens its event in the editor, once the page has the event. */
    protected willUpdate(changed: PropertyValues<this>) {
        super.willUpdate(changed);
        const event = this.linkedEvent;
        if (this.eventLink?.edit && event && !event.readOnly && !this.panelEdit && !this.openTask) {
            const following = !event.canEditOccurrence && !!event.canEditFollowing;
            this.panelEdit = { event, occurrence: !!event.canEditOccurrence || following, following };
        }
    }

    /** Does the period currently on screen include `date`? */
    private viewShows(date: Date): boolean {
        const anchor = this.currentDate;
        if (this.viewMode === 'year') return date.getFullYear() === anchor.getFullYear();
        if (this.viewMode === 'month') {
            return date.getFullYear() === anchor.getFullYear() && date.getMonth() === anchor.getMonth();
        }
        if (this.viewMode === 'week') {
            const start = weekStart(anchor, this.getFirstDayOfWeek());
            const end = new Date(start);
            end.setDate(start.getDate() + 7);
            return date >= start && date < end;
        }
        if (this.viewMode === 'agenda') {
            const { start, end } = sevenDayRange(anchor);
            return date >= start && date < end;
        }
        return date.toDateString() === anchor.toDateString();
    }

    /**
     * The day a view switch lands on.
     *
     * In month and year view `currentDate` is not a day the user chose: those
     * hashes carry no day-of-month, so parseHash anchors it to the 1st. Handing
     * that anchor straight to Day view opened the 1st of the month while the user
     * was looking at the CURRENT month — on first visit too, since #/calendar
     * redirects to this month. Today wins whenever the period being left contains
     * it; otherwise the anchor stands, so switching to Day from a month the user
     * navigated to keeps that month instead of jumping back to now.
     */
    private dayForViewSwitch(mode: ViewMode): Date {
        if (mode === 'day' || mode === 'week' || mode === 'agenda') {
            const today = this.displayZone.date(new Date());
            if (this.viewShows(today)) return today;
        }
        return this.currentDate;
    }

    /**
     * The Today button: today's own day, in Day view.
     *
     * Today in the view already on screen only moved a month or a year to the
     * period holding today, where today is one cell among many and still has
     * to be found; the button is asked for a day.
     */
    private goToToday() {
        this.navigate('day', this.displayZone.date(new Date()));
    }

    /**
     * The toolbar's menu, in short words, each item saying its state: Time
     * zone and the zone in use, Live updates On or Off, Invitations and how
     * many wait, or None. The zones and the invitations open beside the menu,
     * and their items end with a caret, as an item that opens a submenu does.
     * With none waiting, Invitations is dimmed and opens nothing; it keeps its
     * place in the keys' order, as a disabled menu item does.
     */
    private renderToolbarMenu(choices: ZoneChoice[], description: string) {
        const t = (key: string) => this.i18nStore?.t(key) ?? '';
        const zone = this.getToolbarDisplayZone();
        const zoneName = zone ? choices.find(choice => choice.value === zone)?.label ?? zone : t('calendar.menuBrowserZone');
        const open = this.toolbarSubmenu;
        return html`
            <alps-popup class="toolbar-menu" align="end" position="bottom">
                <alps-icon-btn slot="trigger" class="toolbar-menu-btn" icon="dotsThreeVertical" title=${t('general.moreOptions')}></alps-icon-btn>
                <alps-popup class="toolbar-submenu" data-submenu="zone"
                    @popup-close=${this.closeToolbarSubmenu}>
                    <button type="button" slot="trigger" class="dropdown-item" data-view="zone" aria-haspopup="dialog"
                        @click=${this.openToolbarSubmenu}>
                        ${renderIcon('clock')}<span class="item-text">${t('calendar.menuTimeZone')}</span>
                        <bdi class="item-end item-detail">${zoneName}</bdi>
                        <span class="submenu-caret" aria-hidden="true">${renderIcon('caretRight')}</span>
                    </button>
                    ${open === 'zone' ? html`
                        <calendar-zone-picker inline .value=${zone} .choices=${choices}
                            label=${t('calendar.displayZone')} description=${description} empty=${t('calendar.noZones')}
                            @zone-change=${this.chooseToolbarZone}></calendar-zone-picker>
                    ` : ''}
                </alps-popup>
                ${this.push.renderMenuItem()}
                <alps-popup class="toolbar-submenu invitation-list" data-submenu="invitations"
                    @popup-close=${this.closeToolbarSubmenu}>
                    <button type="button" slot="trigger" class="dropdown-item" data-view="invitations"
                        aria-disabled=${this.invitationCount === 0 ? 'true' : nothing}
                        @click=${this.openToolbarSubmenu}>
                        ${renderIcon('tray')}<span class="item-text">${t('calendar.menuInvitations')}</span>
                        ${this.invitationCount ? html`<span class="item-end item-count">${this.invitationCount.toLocaleString(this.i18nStore?.getIntlLanguage?.())}</span>`
                            : this.invitationCount === 0 ? html`<span class="item-end item-detail">${t('calendar.menuNone')}</span>` : ''}
                        <span class="submenu-caret" aria-hidden="true">${renderIcon('caretRight')}</span>
                    </button>
                    ${open === 'invitations' ? this.renderInvitationList() : ''}
                </alps-popup>
            </alps-popup>
        `;
    }

    /**
     * Opens the zones or the invitations beside the menu: on the side away
     * from the window's edge where there is room, else below the item, as on
     * a phone. They are drawn before the popup opens, so it is placed for
     * their size.
     */
    private openToolbarSubmenu = async (click: Event) => {
        const item = click.currentTarget as HTMLElement;
        const submenu = item.closest<AlpsPopup>('alps-popup.toolbar-submenu');
        if (!submenu || submenu.openState) return;
        // Not the popup's own toggle: it opens once its content is drawn.
        click.stopPropagation();
        if (item.getAttribute('aria-disabled') === 'true') return;
        const which = submenu.dataset.submenu as ToolbarSubmenu;
        const rect = item.getBoundingClientRect();
        const room = getComputedStyle(item).direction === 'rtl' ? window.innerWidth - rect.right : rect.left;
        const needed = parseFloat(getComputedStyle(submenu).getPropertyValue('--popup-size'))
            * parseFloat(getComputedStyle(document.documentElement).fontSize) + 12;
        const beside = room >= needed;
        submenu.position = beside ? 'inline-start' : 'bottom';
        submenu.align = beside ? 'top' : 'end';
        this.toolbarSubmenu = which;
        if (which === 'invitations') void this.updateInvitations();
        await this.updateComplete;
        const picker = submenu.querySelector<LitElement>('calendar-zone-picker');
        await picker?.updateComplete;
        // Where Escape gives the focus back to, a click in Safari not having put it there.
        item.focus();
        submenu.open();
        await submenu.updateComplete;
        picker?.focus();
    };

    /** The zones or the invitations closed, not a popup inside them. */
    private closeToolbarSubmenu = (event: Event) => {
        if (event.composedPath()[0] !== event.currentTarget) return;
        const which = (event.currentTarget as HTMLElement).dataset.submenu;
        if (this.toolbarSubmenu === which) this.toolbarSubmenu = undefined;
    };

    /** A zone chosen in the menu, or in the chip beside the title, which both close. */
    private chooseToolbarZone = async (event: CustomEvent<{ zone: string }>) => {
        this.renderRoot.querySelector<AlpsPopup>('.toolbar-menu')?.close();
        this.handleToolbarDisplayZoneChange(event);
        await this.keepToolbarFocus();
    };

    private openInvitations = (event: Event) => {
        if (event.composedPath()[0] !== event.currentTarget) return;
        this.invitationsOpen = true;
        void this.updateInvitations();
    };

    /** The pill stays while its invitations are open, the last one answered too. */
    private closeInvitations = async (event: Event) => {
        if (event.composedPath()[0] !== event.currentTarget) return;
        this.invitationsOpen = false;
        await this.keepToolbarFocus();
    };

    /**
     * The pill beside the title, or the zone chip, went with the focus on it:
     * none left to answer, or the saved zone in use again. The focus goes to
     * the toolbar's menu, where they are now.
     */
    private async keepToolbarFocus() {
        await this.updateComplete;
        if (focusIsLost()) this.renderRoot.querySelector<HTMLElement>('.toolbar-menu-btn')?.focus();
    }

    private focusJumpDate = async () => {
        const popup = this.renderRoot.querySelector<AlpsPopup>('.jump-date-popup');
        const input = this.renderRoot.querySelector<AlpsInput>('.jump-date-form alps-input');
        if (!input || !popup) return;
        input.value = localDateKey(this.currentDate);
        // `popup-open` fires before AlpsPopup has rendered its open state and
        // shown its popover. A hidden input cannot take focus, so wait for the
        // popup and field updates before focusing it.
        await popup.updateComplete;
        await input.updateComplete;
        input.focus();
    }

    private submitJumpDate(event: SubmitEvent) {
        event.preventDefault();
        const input = (event.currentTarget as HTMLFormElement).querySelector<AlpsInput>('alps-input[name="date"]');
        if (!input?.reportValidity()) return;
        const value = input.value;
        const date = dateFromPicker(value);
        if (!date) return;
        this.renderRoot.querySelector<AlpsPopup>('.jump-date-popup')?.close();
        this.handleDateSelected(date);
    }

    private setViewMode(mode: ViewMode) {
        this.navigate(mode, this.dayForViewSwitch(mode));
    }

    private handleDateSelected(date: Date) {
        this.navigate('day', date);
        // A day picked here, from the sidebar's mini calendar or the year
        // view, opens the day view: shut the sidebar's hover overlay, and on a
        // phone its drawer, as choosing a folder in Mail does, instead of
        // leaving either over the day view.
        closeSidebarPeek(this.renderRoot);
        if (this.isMobile) {
            this.mobileSidebarOpen = false;
        }
    }

    private handleAddCalendar() {
        this.promptFields = [{ id: 'name', label: this.i18nStore?.t('calendar.calendarName'), autofocus: true }];
        this.promptMode = 'add';
        this.promptOpen = true;
    }

    private handleRenameCalendar(calendar: CalendarData) {
        this.promptFields = [{ id: 'name', label: this.i18nStore?.t('calendar.calendarName'), value: calendar.name, autofocus: true }];
        this.promptMode = 'rename';
        this.promptTarget = calendar;
        this.promptOpen = true;
    }

    private handleEditCalendarProperty(calendar: CalendarData, property: EditableCalendarProperty) {
        this.promptFields = [{
            id: property,
            label: this.i18nStore?.t(`calendar.${property}`),
            value: calendar[property],
            autofocus: true,
            ...(property === 'color' ? { type: 'color' } : { multiline: true }),
        }];
        this.promptMode = property;
        this.promptTarget = calendar;
        this.promptErrors = {};
        this.promptOpen = true;
    }

    private async saveCalendarProperty(calendar: CalendarData, property: EditableCalendarProperty, value: string) {
        if (property === 'description' && value === calendar.description) {
            this.promptOpen = false;
            return;
        }
        this.promptBusy = true;
        try {
            await calendarService.updateCalendar(calendar.path, { [property]: value });
            this.promptOpen = false;
            await this.fetchData();
        } catch {
            this.promptErrors = { [property]: this.i18nStore?.t('calendar.saveCalendarFailed') ?? '' };
        } finally {
            this.promptBusy = false;
        }
    }

    private async handleExportCalendar(calendar: CalendarData) {
        const account = this.username;
        try {
            const data = await calendarService.exportCalendar(calendar.path);
            if (this.username !== account) return;
            const url = URL.createObjectURL(data);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${calendar.name.trim() || 'calendar'}.ics`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 0);
        } catch {
            if (this.isConnected && account === this.username) this.reportFailure('calendar.exportFailed');
        }
    }

    private handleDeleteCalendar(calendar: any) {
        this.calendarToDelete = calendar;
    }

    private async _executeDeleteCalendar() {
        if (!this.calendarToDelete) return;
        const calendar = this.calendarToDelete;
        const username = this.username;
        this.calendarToDelete = null;

        try {
            await calendarService.deleteCalendar(calendar.path);
            this.calendars = this.calendars.filter(c => c.path !== calendar.path);
            this.taskLists = this.taskLists.filter(c => c.path !== calendar.path);
            this.listedCalendarPaths.delete(calendar.path);
            // The event or task open beside the calendar went with it. Left
            // open, the panel read its link again and showed it as gone.
            const collection = calendar.path.endsWith('/') ? calendar.path : `${calendar.path}/`;
            const inDeleted = (path?: string) => !!path && path.startsWith(collection);
            if (inDeleted(this.eventLink?.path) || inDeleted(this.openTask?.path)) this.closePanel();
            if (this.username === username && this.hiddenCalendarPaths.has(calendar.path)
                && (!this.settingsStore || this.settingsStore.recordRead)) {
                this.saveHiddenCalendars([...this.hiddenCalendarPaths].filter(path => path !== calendar.path));
            }
            // Read again whether or not its box was checked. A read already in
            // flight, a periodic refresh say, can still list the calendar, and
            // as the latest read it put an unchecked calendar back in the
            // sidebar after its delete. The new read makes that one stale and
            // ends the loading it leaves set.
            await this.fetchData();
        } catch (err) {
            console.error('Failed to delete calendar', err);
            this.reportFailure('calendar.deleteCalendarFailed');
        }
    }

    private async _executeDeleteEvent(notify = true) {
        const pending = this.eventToDelete;
        this.eventToDelete = undefined;
        if (!pending || pending.readOnly) return;
        await this.deleteSelectedEvent(pending, notify, pending.deleteOccurrenceId, pending.deleteFollowing);
    }

    private askDeleteEvent(event: EventData) {
        if (event.readOnly) return;
        const canDeleteFollowing = event.role === 'organizer' ? !!event.canCancelFollowing : !!(event.canEditOccurrence || event.canEditFollowing);
        if ((event.canEditOccurrence || event.canCancelOccurrence || canDeleteFollowing) && event.recurrenceId && event.etag) {
            this.scopeChoice = { event, action: 'delete' };
        } else {
            this.eventToDelete = event;
        }
    }

    private askRespondToEvent(event: EventData, status: string) {
        if (event.readOnly) return;
        if (event.seriesMaster) {
            this.scopeChoice = { event, action: 'respond', status };
        } else {
            void this.respondToEvent(event, status);
        }
    }

    private chooseScope(occurrence: boolean, following = false) {
        const choice = this.scopeChoice;
        this.scopeChoice = undefined;
        if (!choice || (occurrence && !choice.event.recurrenceId)) return;
        if (choice.action === 'move') {
            void this.saveMove({ event: choice.event, occurrence, following, move: choice.move });
        } else if (choice.action === 'respond') {
            void this.respondToEvent(choice.event, choice.status, occurrence ? choice.event.recurrenceId : undefined);
        } else if (!occurrence) {
            this.eventToDelete = choice.event;
        } else if (choice.event.canCancelOccurrence || (following && choice.event.canCancelFollowing)) {
            this.eventToDelete = { ...choice.event, deleteOccurrenceId: choice.event.recurrenceId, deleteFollowing: following };
        } else {
            void this.deleteSelectedEvent(choice.event, false, choice.event.recurrenceId, following);
        }
    }

    private async deleteSelectedEvent(event: DeletableEvent, notify: boolean, recurrenceId?: string, following = false) {
        try {
            if (event.task) {
                const removed = await tasksService.deleteTask(event.task.path, { notify, lang: this.i18nStore?.getLanguage?.() });
                if (removed?.sendFailed) this.reportFailure('invitations.notTold');
                if (this.openTask?.path === event.task.path) this.closePanel();
            } else {
                const removed = await calendarService.deleteEvent(event.path, {
                    notify,
                    lang: this.i18nStore?.getLanguage?.(),
                    ...(recurrenceId ? { recurrenceId, etag: event.etag, following } : {}),
                });
                announceCalendarMailSubmission(removed, key => this.i18nStore?.t(key));
                if (this.eventLink && this.linkedEvent?.path === event.path) this.closePanel();
            }
            await this.fetchData();
        } catch (err) {
            if (recurrenceId && (isGone(err) || isVersionConflict(err))) {
                this.reportFailure(isGone(err) ? 'calendar.deletedElsewhere' : 'calendar.saveConflict');
                await this.fetchData();
            } else {
                console.error('Failed to delete event', err);
                this.reportFailure(event.task ? 'tasks.deleteFailed' : 'calendar.deleteEventFailed');
            }
        }
    }

    /**
     * Whether an event, or a task's chip, is drawn.
     *
     * A task in a calendar listed here follows that calendar's box as its events
     * do. A task in a list that holds only tasks has no box here, and follows
     * the Tasks switch alone.
     */
    private isShown(event: EventData): boolean {
        const listed = this.listedCalendarPaths.has(event.calendarPath);
        const shown = !this.hiddenCalendarPaths.has(event.calendarPath);
        if (!event.task) return listed && shown;
        return this.showTasks && (!listed || shown)
            && (this.showCompletedTasks || event.task.status !== 'completed');
    }

    private toggleTasks() {
        this.showTasks = !this.showTasks;
        writeTaskSwitch(SHOW_TASKS_KEY, this.showTasks);
        void this.fetchData();
    }

    private toggleCompletedTasks() {
        this.showCompletedTasks = !this.showCompletedTasks;
        writeTaskSwitch(SHOW_COMPLETED_KEY, this.showCompletedTasks);
        void this.fetchData();
    }

    /** Answers an invitation from its event in the calendar. */
    private async respondToEvent(event: EventData, status: string, recurrenceId?: string) {
        if (event.readOnly) return;
        try {
            const saved = await calendarService.respondToEvent(event, status, this.i18nStore?.getLanguage?.(), recurrenceId);
            if (saved.sendFailed) this.reportFailure('invitations.sendFailed');
            void this.refreshInvitationCount();
            await this.fetchData();
        } catch (err) {
            if (isGone(err)) {
                this.reportFailure(event.task ? 'tasks.deletedElsewhere' : 'calendar.deletedElsewhere');
                await this.fetchData();
                return;
            }
            console.error('Failed to answer the invitation', err);
            const conflict = isVersionConflict(err);
            this.reportFailure(conflict ? 'invitations.changedElsewhere' : 'invitations.answerFailed');
            if (conflict) await this.fetchData();
        }
    }

    private askToResend(detail: { event: EventData; recipient: string }) {
        if (detail.event.readOnly || !detail.event.etag) return;
        this.resendChoice = detail;
    }

    private async resendInvitation() {
        const choice = this.resendChoice;
        this.resendChoice = undefined;
        if (!choice?.event.etag) return;
        try {
            await calendarService.resendInvitation(choice.event.path, choice.event.etag, choice.recipient);
            if (!this.isConnected) return;
            window.dispatchEvent(new CustomEvent('show-toast', {
                detail: { message: this.i18nStore?.t('invitations.resendRequested'), type: 'success', duration: 5000 },
            }));
            await this.fetchData();
        } catch (error) {
            if (!this.isConnected) return;
            this.reportFailure(isVersionConflict(error) ? 'invitations.changedElsewhere' : 'invitations.resendFailed');
            await this.fetchData();
        }
    }

    /** Ticks a task off, or back on, from Agenda or the panel. */
    private async completeTask(task: TaskData, done = true) {
        if (task.readOnly || this.completingTask) return;
        this.completingTask = task.path;
        try {
            const saved = await tasksService.completeTask(task.path, done, this.i18nStore?.getLanguage?.());
            if (saved?.sendFailed) this.reportFailure('invitations.notTold');
            // Done, its chip goes from the calendar; the panel shows it done.
            if (this.openTask?.path === task.path && !this.taskPanelEditing) this.openTask = { ...saved, color: this.openTask.color };
            await this.fetchData();
        } catch (err) {
            if (isGone(err)) {
                this.reportFailure('tasks.deletedElsewhere');
                if (this.openTask?.path === task.path) this.closePanel();
                await this.fetchData();
                return;
            }
            console.error('Failed to update task', err);
            this.reportFailure('tasks.completeFailed');
        } finally {
            this.completingTask = '';
        }
    }

    /**
     * Opens a task in the panel beside the calendar: to be read from its
     * chip, and to be edited when it was asked for. The event or task open
     * before is left first, unsaved changes discarded only if the user agrees.
     */
    private async openTaskPanel(task: TaskData, editing = false) {
        if (this.openTask?.path === task.path && this.taskPanelEditing) return;
        if (!await this.leavePanel()) return;
        const chip = this.events.find(event => event.task?.path === task.path);
        this.linkedRead?.abort();
        this.linkedRead = undefined;
        this.eventLink = undefined;
        this.linkedEvent = undefined;
        this.eventLinkFailed = false;
        this.panelEdit = undefined;
        this.openTask = { ...task, color: task.color ?? chip?.color };
        this.taskPanelEditing = editing && !task.readOnly;
        this.addressTask = task.path;
        this.showItemInAddress({ task: task.path });
    }

    /**
     * The panel's task as the calendar now has it. Not while it is edited:
     * the edit is saved against the version it began from, so that a change
     * made elsewhere is refused, not overwritten. A hidden task has no chip,
     * so the panel keeps the last version it received.
     */
    private followOpenTask() {
        const open = this.openTask;
        if (!open || this.taskPanelEditing) return;
        const chip = this.events.find(event => event.task?.path === open.path);
        if (chip?.task) this.openTask = { ...chip.task, color: chip.color };
    }

    private renderTaskSwitch(name: string, label: string, checked: boolean, toggle: () => void) {
        return html`
            <label class="calendar-item tasks-toggle ${name}">
                <input type="checkbox"
                    class="task-switch-input"
                    .checked=${checked}
                    @change=${toggle}
                    @keydown=${(event: KeyboardEvent) => {
                        if (event.key === 'Enter' && !event.repeat) {
                            event.preventDefault();
                            (event.currentTarget as HTMLInputElement).click();
                        }
                    }}
                >
                <span class="calendar-checkbox tasks ${checked ? 'checked' : ''}" aria-hidden="true">
                    ${checked ? renderIcon('check') : nothing}
                </span>
                <span>${this.i18nStore?.t(label)}</span>
            </label>
        `;
    }

    /** Calendar and task checkboxes answer Space and Enter,
     * once per press: a key held down would show and hide the calendar
     * over and over, and Tasks would fetch the tasks each time. */
    private handleCheckboxKeyDown(e: KeyboardEvent, toggle: () => void) {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (e.repeat) return;
        toggle();
    }

    private saveHiddenCalendars(paths: string[]) {
        this.hiddenCalendarPaths = new Set(paths);
        void this.settingsStore?.updateSettings({ hiddenCalendars: paths });
    }

    private toggleCalendar(path: string) {
        const paths = [...this.hiddenCalendarPaths];
        this.saveHiddenCalendars(this.hiddenCalendarPaths.has(path)
            ? paths.filter(hidden => hidden !== path)
            : newestHiddenCalendars([...paths, path]));
    }

    private async handlePromptSubmit(e: CustomEvent) {
        if ((this.promptMode === 'description' || this.promptMode === 'color') && this.promptTarget) {
            await this.saveCalendarProperty(this.promptTarget, this.promptMode, e.detail[this.promptMode]);
            return;
        }
        this.promptOpen = false;
        const name = e.detail.name;
        if (!name) return;
        try {
            if (this.promptMode === 'add') {
                // Checked by the read that follows, the first to list it.
                await calendarService.createCalendar(name);
            } else if (this.promptMode === 'rename' && this.promptTarget) {
                await calendarService.renameCalendar(this.promptTarget.path, name);
            }
            await this.fetchData();
        } catch (err) {
            console.error('Failed to save calendar', err);
            this.reportFailure('calendar.saveCalendarFailed');
        }
    }

    private handlePromptCancel() {
        this.promptOpen = false;
    }

    private get orderedCalendars(): CalendarData[] {
        const fallback = this.settingsStore?.getState().calendarOrder;
        if (!fallback?.length) return this.calendars;
        const position = new Map(fallback.map((path, index) => [path, index]));
        return this.calendars.slice().sort((a, b) =>
            (position.get(a.path) ?? fallback.length) - (position.get(b.path) ?? fallback.length)
        );
    }

    private get calendarOrderBlocked(): boolean {
        // A partial listing cannot replace the order read from the account
        // with the copy this browser had before that read.
        return this.savingCalendarOrder || (this.calendarListingPartial && !this.settingsStore?.recordRead);
    }

    private async moveCalendar(event: MouseEvent, calendar: CalendarData, direction: -1 | 1) {
        if (this.calendarOrderBlocked) return;
        const ordered = [...this.orderedCalendars];
        const from = ordered.findIndex(c => c.path === calendar.path);
        const to = from + direction;
        if (from < 0 || to < 0 || to >= ordered.length) return;
        const popup = (event.currentTarget as HTMLButtonElement).closest<AlpsPopup>('alps-popup');
        const trigger = popup?.querySelector('[slot="trigger"]')?.shadowRoot?.querySelector('button');
        const keyboard = event.detail === 0;
        popup?.close();
        const neighbour = ordered[to].path;
        [ordered[from], ordered[to]] = [ordered[to], ordered[from]];
        const paths = ordered.map(c => c.path);
        // A partial listing may lack delegated calendars, even when it shows
        // none. Only the account's settings can keep their places, and a
        // calendar not listed keeps its own there.
        const partial = this.calendarListingPartial;
        const saved = this.settingsStore?.getState().calendarOrder ?? [];
        const order = partial
            ? calendarOrderAround(saved, paths, calendar.path, neighbour, direction)
            : paths;
        this.savingCalendarOrder = true;
        this.calendarOrderAnnouncement = '';
        try {
            // A delegate can arrange this sidebar in their own account settings.
            // An oversized owned listing can use the CalDAV order if there is
            // no saved order that might contain unlisted calendars.
            const persisted = (!partial || (!order && saved.length === 0)) && !ordered.some(c => c.delegated)
                && (await calendarService.reorderCalendars(paths)).persisted;
            if (!persisted && !order) {
                this.reportFailure('calendar.saveCalendarFailed');
                return;
            }
            if (persisted) this.calendars = ordered;
            if (!partial || !persisted) {
                await this.settingsStore?.updateSettings({ calendarOrder: persisted ? [] : order });
            }
            this.calendarOrderAnnouncement = `${calendar.name}, ${to + 1} / ${ordered.length}`;
            if (persisted) void this.fetchData();
        } catch {
            this.reportFailure('calendar.saveCalendarFailed');
        } finally {
            this.savingCalendarOrder = false;
            await this.updateComplete;
            if (keyboard) trigger?.focus({ preventScroll: true });
        }
    }

    private async toggleCalendarFreeBusy(event: MouseEvent, calendar: CalendarData) {
        if (calendar.includeInFreeBusy === undefined || calendar.readOnly || calendar.delegated || this.savingCalendarFreeBusy) return;
        (event.currentTarget as HTMLButtonElement).closest<AlpsPopup>('alps-popup')?.close();
        this.savingCalendarFreeBusy = true;
        try {
            const { includeInFreeBusy } = await calendarService.setCalendarFreeBusy(calendar.path, !calendar.includeInFreeBusy);
            this.calendars = this.calendars.map(c => c.path === calendar.path ? { ...c, includeInFreeBusy } : c);
            void this.fetchData();
        } catch {
            this.reportFailure('calendar.saveCalendarFailed');
        } finally {
            this.savingCalendarFreeBusy = false;
        }
    }

    private get importPending() {
        return !!this.importJob && !this.importJob.result && !this.importJob.errorKey;
    }

    // The Calendar page is retained by the app while another tab is shown.
    // Its request and report belong here, independently of the dialog.
    private async startImport(event: CustomEvent<File>) {
        const calendar = this.importTarget;
        if (!calendar || this.importPending) return;
        this.importJob = { calendar };
        this.showImportJob = true;
        try {
            const result = await calendarService.importCalendar(calendar.path, event.detail, progress => {
                this.importJob = { calendar, progress };
            });
            this.importJob = { calendar, result };
            if (result.imported && this.isConnected) void this.fetchData();
        } catch (error) {
            const status = error instanceof HttpStatusError ? error.status : 0;
            const errorKey = status === 400 ? 'calendar.import.invalidFile'
                : status === 413 ? 'calendar.import.tooLarge'
                : status === 429 ? 'calendar.import.busy' : 'calendar.import.failed';
            this.importJob = { calendar, progress: this.importJob?.progress, errorKey };
            if (this.isConnected && outcomeUnknown(error)) void this.fetchData();
        }
    }

    private renderImportStatus() {
        const job = this.importJob;
        if (!job) return '';
        const t = (key: string) => this.i18nStore?.t(key);
        const { result, progress, errorKey } = job;
        const status = errorKey ? t(errorKey) : result ? renderImportCounts(this.i18nStore, result)
            : renderImportProgress(this.i18nStore, progress);
        return html`
            <alps-banner variant=${errorKey ? 'error' : 'info'}>
                <span role="status">${status}</span>
                <alps-button slot="action" variant="text" @click=${() => {
                    this.importTarget = job.calendar;
                    this.showImportJob = true;
                }}>${t('calendar.import.progressTitle')}</alps-button>
                ${this.importPending ? '' : html`
                    <alps-icon-btn slot="action" icon="x" title=${t('toast.dismiss')}
                        @click=${() => { this.importJob = undefined; }}></alps-icon-btn>
                `}
            </alps-banner>
        `;
    }

    private async loadShareInvitations(seq: number) {
        this.shareInvitationsRead?.abort();
        const request = new AbortController();
        this.shareInvitationsRead = request;
        try {
            const invitations = await calendarService.fetchShareInvitations(request.signal);
            if (seq === this.fetchSeq && !request.signal.aborted) this.shareInvitations = invitations;
        } catch {
            // An unavailable notification collection need not interrupt browsing events.
        } finally {
            if (this.shareInvitationsRead === request) this.shareInvitationsRead = undefined;
        }
    }

    private async respondToCalendarShare(invite: CalendarShareInvitation, action: CalendarShareAction) {
        if (this.respondingToShare) return;
        this.respondingToShare = true;
        try {
            const { calendarPath } = await calendarService.respondToShare(invite.path, action);
            this.shareInvitations = this.shareInvitations.filter(item => item.path !== invite.path);
            if (calendarPath && this.isConnected && !isSettingsHash(window.location.hash)) {
                this.linkedCalendar = calendarPath;
                this.pendingCalendarFocus = { path: calendarPath, show: true };
                const hash = this.hashFor(this.viewMode, this.currentDate, this.searchQuery, this.searchScope, calendarPath);
                history.replaceState(history.state, '', hash);
            }
            await this.fetchData();
        } catch (error) {
            if (!this.isConnected) return;
            if (!isGone(error)) this.reportFailure('calendar.shareReplyFailed');
            await this.fetchData();
        } finally {
            this.respondingToShare = false;
        }
    }

    private async focusCalendar({ path, show }: { path: string; show: boolean }, seq: number) {
        const comparable = path.replace(/\/+$/, '');
        const calendar = this.calendars.find(item => item.path.replace(/\/+$/, '') === comparable);
        if (!calendar) return;
        if (show && this.hiddenCalendarPaths.has(calendar.path)) this.toggleCalendar(calendar.path);
        this.sidebarCollapsed = false;
        if (this.isMobile) this.mobileSidebarOpen = true;
        await this.updateComplete;
        // A page still out of sight, behind the one it replaces, cannot take focus.
        await pageShown(this);
        if (seq !== this.fetchSeq) return;
        const rows = this.renderRoot.querySelectorAll<HTMLElement>('.calendar-control[data-calendar-path]');
        Array.from(rows).find(row => row.dataset.calendarPath === calendar.path)?.focus();
    }

    private renderShareInvitations() {
        if (this.shareInvitations.length === 0) return '';
        const t = (key: string, replacements?: Record<string, string>) => this.i18nStore?.t(key, replacements);
        return html`
            <section class="share-invitations" aria-labelledby="calendar-shares-heading" aria-busy=${this.respondingToShare}>
                <h2 id="calendar-shares-heading">${t('calendar.shareInvitations')}</h2>
                <ul>
                    ${repeat(this.shareInvitations, invite => invite.path, invite => html`
                        <li aria-label=${invite.name || t('invitations.calendar')}>
                            <div class="share-invitation-details">
                                <strong><bdi>${invite.name || t('invitations.calendar')}</bdi></strong><br>
                                <small>${t(invite.access === 'read' ? 'calendar.readOnly' : 'calendar.shareWriteAccess')}</small>
                                ${invite.owner ? html`<small><bdi>${t('calendar.shareFrom', { owner: invite.owner })}</bdi></small>` : ''}
                            </div>
                            <div class="share-invitation-actions">
                                <alps-button variant="primary" ?disabled=${this.respondingToShare} @click=${() => this.respondToCalendarShare(invite, 'accept')}>${t('invitations.accept')}</alps-button>
                                <alps-button ?disabled=${this.respondingToShare} @click=${() => this.respondToCalendarShare(invite, 'decline')}>${t('invitations.decline')}</alps-button>
                                <alps-button variant="text" ?disabled=${this.respondingToShare} @click=${() => this.respondToCalendarShare(invite, 'dismiss')}>${t('toast.dismiss')}</alps-button>
                            </div>
                        </li>
                    `)}
                </ul>
            </section>
        `;
    }

    get username() {
        return this.settingsStore?.getState().loginUsername || '';
    }

    private openSearchDates() {
        const dates = this.searchScope === 'all' ? defaultSearchDates() : this.searchScope ?? defaultSearchDates();
        this.searchDateFields = [
            { id: 'from', label: this.i18nStore?.t('calendar.startDate'), value: dates.from, type: 'date', autofocus: true },
            {
                id: 'to', label: this.i18nStore?.t('calendar.endDate'), value: dates.to, type: 'date',
                validate: (_value, values) => searchWindow({ from: values.from, to: values.to })
                    ? undefined : this.i18nStore?.t('calendar.invalidSearchDates'),
            },
        ];
    }

    private applySearchDates(event: CustomEvent<SearchDates>) {
        if (!searchWindow(event.detail)) return;
        this.searchDateFields = undefined;
        this.navigate(this.viewMode, this.currentDate, this.searchQuery, event.detail);
    }

    private currentSearchWindow() {
        if (!this.searchQuery || this.searchScope === 'all') return;
        return searchWindow(this.searchScope ?? defaultSearchDates());
    }

    private async openCalendarActions(calendar: CalendarData) {
        this.activeKebabMenu = calendar.path;
        this.sharingMenu = undefined;
        const probe = ++this.sharingProbe;
        if (calendar.readOnly || calendar.delegated) return;
        try {
            const state = await calendarService.fetchCalendarSharing(calendar.path);
            if (state.available && probe === this.sharingProbe) {
                this.sharingMenu = { calendar, sharees: state.sharees };
            }
        } catch {
            // A failed capability read leaves the sharing action out of the menu.
        }
    }

    private closeCalendarActions(calendar: CalendarData) {
        if (this.activeKebabMenu === calendar.path) {
            this.activeKebabMenu = null;
            this.sharingProbe++;
            this.sharingMenu = undefined;
        }
    }

    private openCalendarSharing(event: Event) {
        const target = this.sharingMenu;
        (event.currentTarget as HTMLElement).closest<AlpsPopup>('alps-popup')?.close();
        this.sharingDialog = target;
    }

    private openCalendarStorage(event: Event, calendar: CalendarData) {
        const popup = (event.currentTarget as HTMLButtonElement).closest<AlpsPopup>('alps-popup');
        // The command disappears with its menu. Remember the row's persistent trigger.
        this.storageDialogTrigger = popup?.querySelector('[slot="trigger"]')?.shadowRoot?.querySelector('button') ?? undefined;
        this.storageDialogCalendarPath = calendar.path;
        popup?.close();
    }

    private closeCalendarStorage() {
        // The open dialog keeps this row's trigger visible until focus is restored.
        this.storageDialogTrigger?.focus({ preventScroll: true });
        this.storageDialogTrigger = undefined;
        this.storageDialogCalendarPath = undefined;
    }

    private renderCalendarMenu(
        c: CalendarData,
        index: number,
        orderedCalendars: CalendarData[],
        ownCalendarCount: number,
        defaultEventCalendar: string,
    ) {
        const manageOwned = !c.readOnly && !c.delegated;
        const sections = [
            [
                !c.readOnly && this.settingsStore ? html`
                    <button type="button" class="dropdown-item" @click=${(event: Event) => {
                        const trigger = event.currentTarget as HTMLElement;
                        (trigger.closest('alps-popup') as AlpsPopup | null)?.close();
                        void this.settingsStore.updateSettings({
                            defaultEventCalendar: c.path === defaultEventCalendar ? '' : c.path,
                        });
                    }}>
                        ${renderIcon(c.path === defaultEventCalendar ? 'starFour' : 'starFourFill')}
                        <span class="item-text">${this.i18nStore?.t(c.path === defaultEventCalendar
                            ? 'calendar.clearDefaultForNewEvents' : 'calendar.setDefaultForNewEvents')}</span>
                    </button>
                ` : null,
                ...(manageOwned ? [
                    html`
                        <button type="button" class="dropdown-item" @click=${(e: Event) => {
                            const popup = (e.target as HTMLElement).closest('alps-popup') as any;
                            if (popup) popup.close();
                            this.handleRenameCalendar(c);
                        }}>
                            ${renderIcon('pen')} <span class="item-text">${this.i18nStore?.t('calendar.rename')}</span>
                        </button>
                    `,
                    html`
                        <button type="button" class="dropdown-item" @click=${(e: Event) => {
                            const popup = (e.currentTarget as HTMLElement).closest('alps-popup') as any;
                            popup?.close();
                            this.handleEditCalendarProperty(c, 'description');
                        }}>
                            ${renderIcon('fileText')} <span class="item-text">${this.i18nStore?.t('calendar.description')}</span>
                        </button>
                    `,
                    html`
                        <button type="button" class="dropdown-item" @click=${(e: Event) => {
                            const popup = (e.currentTarget as HTMLElement).closest('alps-popup') as any;
                            popup?.close();
                            this.handleEditCalendarProperty(c, 'color');
                        }}>
                            ${renderIcon('palette')} <span class="item-text">${this.i18nStore?.t('calendar.color')}</span>
                        </button>
                    `,
                ] : []),
            ],
            [
                !c.readOnly ? html`
                    <button type="button" class="dropdown-item" ?disabled=${this.importPending} @click=${(e: Event) => {
                        (e.currentTarget as HTMLElement).closest<AlpsPopup>('alps-popup')?.close();
                        this.importTarget = c;
                        this.showImportJob = false;
                    }}>
                        ${renderIcon('file')} <span class="item-text">${this.i18nStore?.t('calendar.import.title')}</span>
                    </button>
                ` : null,
                html`
                    <button type="button" class="dropdown-item" @click=${(e: Event) => {
                        const popup = (e.currentTarget as HTMLElement).closest('alps-popup') as (HTMLElement & { close(): void }) | null;
                        popup?.close();
                        void this.handleExportCalendar(c);
                    }}>
                        ${renderIcon('downloadSimple')} <span class="item-text">${this.i18nStore?.t('calendar.exportCalendar')}</span>
                    </button>
                `,
                html`
                    <button type="button" class="dropdown-item" @click=${(e: Event) => this.openCalendarStorage(e, c)}>
                        ${renderIcon('archiveBox')} <span class="item-text">${this.i18nStore?.t('calendar.storage.title')}</span>
                    </button>
                `,
            ],
            orderedCalendars.length > 1 ? [
                html`
                    <button type="button" class="dropdown-item" ?disabled=${this.calendarOrderBlocked || index === 0}
                        @click=${(event: MouseEvent) => this.moveCalendar(event, c, -1)}>
                        ${renderIcon('caretUp')} <span class="item-text">${this.i18nStore?.t('folderList.moveUp')}</span>
                    </button>
                `,
                html`
                    <button type="button" class="dropdown-item" ?disabled=${this.calendarOrderBlocked || index === orderedCalendars.length - 1}
                        @click=${(event: MouseEvent) => this.moveCalendar(event, c, 1)}>
                        ${renderIcon('caretDown')} <span class="item-text">${this.i18nStore?.t('folderList.moveDown')}</span>
                    </button>
                `,
            ] : [],
            [
                manageOwned && c.includeInFreeBusy !== undefined ? html`
                    <button type="button" class="dropdown-item" aria-pressed=${c.includeInFreeBusy}
                        ?disabled=${this.savingCalendarFreeBusy}
                        @click=${(event: MouseEvent) => this.toggleCalendarFreeBusy(event, c)}>
                        ${renderIcon(c.includeInFreeBusy ? 'check' : 'minus')}
                        <span class="item-text">${this.i18nStore?.t('calendar.includeInFreeBusy')}</span>
                    </button>
                ` : null,
                manageOwned && this.sharingMenu?.calendar.path === c.path ? html`
                    <button type="button" class="dropdown-item" @click=${this.openCalendarSharing}>
                        ${renderIcon('userPlus')} <span class="item-text">${this.i18nStore?.t('folderList.share')}</span>
                    </button>
                ` : null,
            ],
            manageOwned && ownCalendarCount > 1 && !isDefaultCalendarPath(c.path) ? [
                html`
                    <button type="button" class="dropdown-item text-danger" @click=${(e: Event) => {
                        const popup = (e.target as HTMLElement).closest('alps-popup') as any;
                        if (popup) popup.close();
                        this.handleDeleteCalendar(c);
                    }}>
                        ${renderIcon('trash')} <span class="item-text">${this.i18nStore?.t('calendar.delete')}</span>
                    </button>
                `,
            ] : [],
        ];

        // Keep section and item positions stable as sharing options load so
        // Lit keeps the focused button in the menu.
        let hasPreviousSection = false;
        return sections.map(section => {
            if (!section.some(Boolean)) return nothing;
            const divider = hasPreviousSection ? html`<hr class="dropdown-divider">` : nothing;
            hasPreviousSection = true;
            return html`${divider}${section}`;
        });
    }

    render() {
        const orderedCalendars = this.orderedCalendars;
        const browserZoneName = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const timeZoneChoices = this.getToolbarZoneChoices(browserZoneName);
        const timeZoneDescription = this.i18nStore?.t('calendar.displayZoneIs', { zone: this.displayZone.name || browserZoneName }) ?? '';
        const ownCalendarCount = orderedCalendars.filter(calendar => !calendar.delegated).length;
        const choice = this.scopeChoice;
        const labels = choice && scopeLabels[choice.action];
        const deletingOccurrence = choice?.action === 'delete';
        const respondOnlySeries = choice?.action === 'respond' && !choice.event.canRespondOccurrence;
        const canTargetSingle = choice?.action === 'delete'
            ? !!(choice.event.canEditOccurrence || choice.event.canCancelOccurrence)
            : !!choice?.event.canEditOccurrence;
        const canTargetFollowing = choice?.action === 'delete'
            ? (choice.event.role === 'organizer' ? !!choice.event.canCancelFollowing : !!(choice.event.canEditOccurrence || choice.event.canEditFollowing))
            : !!choice?.event.canEditFollowing;
        const followingOnly = choice != null && choice.action !== 'respond' && !canTargetSingle;
        // A drag on a series that keeps its times is offered only the scopes
        // that can move it.
        const seriesFixed = choice?.action === 'move' && !!(choice.event.seriesMaster ?? choice.event).seriesDetailsOnly;
        const showFollowingExtra = choice != null && choice.action !== 'respond'
            && !followingOnly && canTargetFollowing;
        const deleteOne = this.eventToDelete?.deleteOccurrenceId;
        const deleteFollowing = this.eventToDelete?.deleteFollowing;
        const deletingSeries = !deleteOne && this.eventToDelete?.seriesMaster;
        const deleteTarget = deletingSeries || this.eventToDelete;
        const deleteHeading = deleteTarget?.task ? 'tasks.deleteTask'
            : deleteFollowing ? 'calendar.deleteFollowing'
            : deleteOne ? 'calendar.deleteOccurrence'
            : deletingSeries ? 'calendar.deleteSeries' : 'calendar.deleteEvent';
        const rangeEnded = deleteTarget?.seriesMaster?.ended ?? deleteTarget?.ended;
        const tellsDeleteGuests = deleteFollowing && this.scheduling !== 'server' && !rangeEnded;
        const monthName = this.i18nStore?.t(`calendar.months.${this.currentDate.getMonth()}`);
        const promptHeading = this.promptMode === 'add' ? 'calendar.addCalendar'
            : this.promptMode === 'rename' ? 'calendar.renameCalendar' : `calendar.${this.promptMode}`;
        const year = this.currentDate.getFullYear();
        const firstDay = this.getFirstDayOfWeek();
        let listRange: ReturnType<typeof sevenDayRange> | undefined;
        if (!this.searchQuery) {
            if (this.viewMode === 'agenda') listRange = sevenDayRange(this.currentDate);
            if (this.viewMode === 'week' && this.isMobile) listRange = sevenDayRange(weekStart(this.currentDate, firstDay));
        }
        const viewOptions = VIEW_MODES.map(value => ({ value, label: this.i18nStore?.t(`calendar.${value}`) }));
        let title = '';
        if (this.searchQuery) {
            title = this.i18nStore?.t('calendar.searchResults');
        } else if (listRange) {
            const format = new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(), { month: 'short', day: 'numeric', year: 'numeric' });
            title = format.formatRange(listRange.start, new Date(+listRange.end - 1));
        } else if (this.viewMode === 'year') {
            title = year.toString();
        } else if (this.viewMode === 'day') {
            title = `${this.currentDate.getDate()} ${monthName}`;
        } else {
            title = monthName;
        }

        const withinList = listRange && calendarRangeFilter(listRange.start, listRange.end, this.displayZone);
        const visibleEvents = this.events.filter(e => this.isShown(e) && (!withinList || withinList(e)))
            .map(event => this.pushUpdatedEvents.has(pushEventKey(event)) ? { ...event, pushUpdated: true } : event);
        const dateWindow = this.currentSearchWindow();
        const defaultEventCalendar = this.settingsStore?.getState()?.defaultEventCalendar ?? '';
        const defaultCalendarLabel = this.i18nStore?.t('calendar.defaultForNewEvents');
        const creation = this.creation;
        const edit = this.panelEdit;
        const edited = edit?.event && (edit.occurrence ? edit.event : edit.event.seriesMaster ?? edit.event);

        return html`
            <alps-initial-loader ?hidden=${!this.showInitialLoader}></alps-initial-loader>
            <app-header 
                currentTab="calendar"
                .username=${this.username}
                .isMobile=${this.isMobile}
                .searchQuery=${this.searchQuery}
                @toggle-sidebar=${() => this.mobileSidebarOpen = !this.mobileSidebarOpen}
                @search-submit=${(e: CustomEvent) => { this.navigate(this.viewMode, this.currentDate, e.detail.value, this.searchScope); }}
            ></app-header>
            <div class="app-container ${this.sidebarCollapsed && !this.isMobile ? 'collapsed' : ''} ${this.isSidebarDragging ? 'dragging' : ''}" style="${!this.sidebarCollapsed && !this.isMobile ? `--sidebar-width: ${this.sidebarWidth}px;` : ''}">
                <div class="layout ${this.isMobile ? 'mobile' : ''} ${this.openTask || this.eventLink || edit ? 'panel-open' : ''}">
                    <alps-sidebar 
                        class="${this.isMobile ? 'mobile-sidebar' : 'desktop-sidebar'} ${this.mobileSidebarOpen ? 'open' : ''}"
                        .isMobile=${this.isMobile}
                        .isOpen=${this.mobileSidebarOpen}
                        .collapsed=${this.sidebarCollapsed && !this.isMobile}
                        .width=${this.sidebarWidth}
                        @toggle-collapse=${() => {
                const newState = !this.sidebarCollapsed;
                this.sidebarCollapsed = newState;
                if (this.settingsStore) {
                    this.settingsStore.updateSettings({ sidebarCollapsed: newState });
                }
            }}
                        @sidebar-resize=${(e: CustomEvent) => {
                const newWidth = e.detail.newWidth;
                if (newWidth < SIDEBAR_COLLAPSE_THRESHOLD) {
                    if (!this.sidebarCollapsed) {
                        this.sidebarCollapsed = true;
                        if (this.settingsStore) this.settingsStore.updateSettings({ sidebarCollapsed: true });
                    }
                    this.sidebarWidth = SIDEBAR_WIDTH_DEFAULT;
                } else {
                    if (this.sidebarCollapsed) {
                        this.sidebarCollapsed = false;
                        if (this.settingsStore) this.settingsStore.updateSettings({ sidebarCollapsed: false });
                    }
                    this.sidebarWidth = Math.min(Math.max(newWidth, SIDEBAR_WIDTH_MIN), SIDEBAR_WIDTH_MAX);
                }
            }}
                        @drag-start=${() => this.isSidebarDragging = true}
                        @drag-end=${() => this.isSidebarDragging = false}
                        @close-sidebar=${() => this.mobileSidebarOpen = false}
                    >
                    <alps-sidebar-frame class="sidebar-wrapper">
                        <alps-toolbar class="sidebar-header">
                            <alps-create-button 
                                icon="calendarPlus" 
                                ?disabled=${!this.canCreateEvent}
                                @click=${() => this.openNewItem()}
                            >${this.i18nStore?.t('calendar.addEvent')}</alps-create-button>
                        </alps-toolbar>
                        <alps-sidebar-content class="sidebar-content">
                            <div class="sidebar-scroll-content">
                                <div class="calendars-list">
                                    <alps-sidebar-heading heading=${this.i18nStore?.t('calendar.myCalendars') ?? ''}></alps-sidebar-heading>
                                    <span class="calendar-order-status" role="status">${this.calendarOrderAnnouncement}</span>
                                    ${repeat(orderedCalendars, c => c.path, (c, index) => html`
                                        <div class="calendar-item" @click=${() => this.toggleCalendar(c.path)}>
                                            <!-- The calendar's checkbox: one Tab stop, named by
                                                 the calendar. Not the whole row, which also
                                                 holds the calendar's menu. -->
                                            <div class="calendar-control"
                                                role="checkbox"
                                                tabindex="0"
                                                data-calendar-path=${c.path}
                                                aria-label=${c.name}
                                                aria-describedby=${ifDefined(c.description || c.delegated ? `calendar-description-${index}` : undefined)}
                                                aria-checked=${this.hiddenCalendarPaths.has(c.path) ? 'false' : 'true'}
                                                @keydown=${(e: KeyboardEvent) => this.handleCheckboxKeyDown(e, () => this.toggleCalendar(c.path))}
                                            >
                                                <div class="calendar-checkbox ${this.hiddenCalendarPaths.has(c.path) ? '' : 'checked'}" style="--cal-color: ${c.color}; --cal-text: ${textOnCalendarColor(c.color)}">
                                                    ${this.hiddenCalendarPaths.has(c.path) ? '' : renderIcon('check')}
                                                </div>
                                                <span>
                                                    <bdi>${c.name}</bdi>
                                                    ${c.description || c.delegated ? html`
                                                        <span id=${`calendar-description-${index}`}>
                                                            ${c.description ? html`<span class="calendar-description" title=${c.description}><bdi>${c.description}</bdi></span>` : ''}
                                                            ${c.delegated ? html`<span class="calendar-description">${this.i18nStore?.t('calendar.delegated')}</span>` : ''}
                                                        </span>
                                                    ` : ''}
                                                </span>
                                                ${c.readOnly ? html`
                                                    <span class="calendar-lock" role="img" aria-label=${this.i18nStore?.t('calendar.readOnly')} title=${this.i18nStore?.t('calendar.readOnly')}>
                                                        ${renderIcon('lock')}
                                                    </span>
                                                ` : ''}
                                            </div>

                                            ${!c.readOnly && c.path === defaultEventCalendar ? html`
                                                <span class="calendar-default" role="img" aria-label=${defaultCalendarLabel} title=${defaultCalendarLabel}>
                                                    ${renderIcon('starFourFill')}
                                                </span>
                                            ` : ''}
                                            <div class="calendar-actions ${this.activeKebabMenu === c.path ? 'popup-open' : ''} ${this.storageDialogCalendarPath === c.path ? 'storage-open' : ''}" @click=${(e: Event) => e.stopPropagation()}>
                                                <alps-popup 
                                                    align="end" 
                                                    position="bottom"
                                                    @popup-open=${() => this.openCalendarActions(c)}
                                                    @popup-close=${() => this.closeCalendarActions(c)}
                                                >
                                                    <alps-icon-btn slot="trigger" class="kebab-btn" icon="dotsThreeCircleVertical" title=${this.i18nStore?.t('general.moreOptions')}></alps-icon-btn>
                                                    ${this.renderCalendarMenu(c, index, orderedCalendars, ownCalendarCount, defaultEventCalendar)}
                                                </alps-popup>
                                            </div>
                                        </div>
                                    `)}
                                    <div role="group" aria-label=${this.i18nStore?.t('tasks.title')}>
                                        ${this.renderTaskSwitch('active-toggle', 'tasks.title', this.showTasks, () => this.toggleTasks())}
                                        ${this.showTasks ? this.renderTaskSwitch('completed-toggle', 'tasks.completed', this.showCompletedTasks, () => this.toggleCompletedTasks()) : nothing}
                                    </div>
                                </div>

                                <alps-sidebar-calendar
                                    .selectedDate=${this.currentDate}
                                    .events=${visibleEvents}
                                    .weekStart=${this.getFirstDayOfWeek()}
                                    @date-selected=${(e: CustomEvent) => this.handleDateSelected(e.detail.date)}
                                ></alps-sidebar-calendar>
                            </div>
                        </alps-sidebar-content>
                    </alps-sidebar-frame>
                    <alps-icon-btn slot="footer-actions" icon="calendarPlus" title=${this.i18nStore?.t('calendar.addCalendar')} @click=${this.handleAddCalendar}></alps-icon-btn>
                </alps-sidebar>

                <div class="main-content">
                    ${this.notConfigured ? html`<alps-banner role="status">${this.i18nStore?.t('calendar.notConfigured')}</alps-banner>` : ''}
                    ${this.renderImportStatus()}
                    ${this.renderShareInvitations()}
                    <div class="toolbar">
                        <div class="toolbar-left">
                            <h2 class="title">
                                <alps-popup class="jump-date-popup" align="start" position="bottom"
                                    @popup-open=${this.focusJumpDate}>
                                    <alps-button slot="trigger" class="title-button" variant="text" caret haspopup="dialog"
                                        title=${this.i18nStore?.t('calendar.jumpToDate') ?? ''}>
                                        <span class="title-text">${title} <span class="sub-title">${this.viewMode !== 'year' && !listRange ? year : ''}</span></span>
                                        <span class="title-icon" aria-hidden="true">${renderIcon('calendarBlank')}</span>
                                    </alps-button>
                                    <form class="jump-date-form" role="dialog" aria-label=${this.i18nStore?.t('calendar.jumpToDate')}
                                        @submit=${this.submitJumpDate}>
                                        <alps-input inputId="calendar-jump-date" name="date" type="date"
                                            label=${this.i18nStore?.t('calendar.date')} required
                                            .value=${localDateKey(this.currentDate)}></alps-input>
                                        <alps-button type="submit" variant="primary">${this.i18nStore?.t('calendar.jumpToDateSubmit')}</alps-button>
                                    </form>
                                </alps-popup>
                            </h2>
                            ${this.invitationCount || this.invitationsOpen ? html`
                                <alps-popup class="invitations-popup invitation-list" align="start" position="bottom"
                                    @popup-open=${this.openInvitations}
                                    @popup-close=${this.closeInvitations}>
                                    <alps-button slot="trigger" class="invitations-pill" icon="tray"
                                        label=${this.i18nStore?.t('invitations.inboxPending', { count: this.invitationCount ?? 0 }) ?? ''}
                                        title=${this.i18nStore?.t('calendar.menuInvitations') ?? ''}><span
                                        class="invitation-count">${(this.invitationCount ?? 0).toLocaleString(this.i18nStore?.getIntlLanguage?.())}</span></alps-button>
                                    ${this.invitationsOpen ? this.renderInvitationList() : ''}
                                </alps-popup>
                            ` : ''}
                            ${this.toolbarDisplayZoneOverride === undefined ? '' : html`
                                <calendar-zone-picker class="zone-chip" .value=${this.getToolbarDisplayZone()} .choices=${timeZoneChoices}
                                    label=${this.i18nStore?.t('calendar.displayZone') ?? ''} description=${timeZoneDescription}
                                    empty=${this.i18nStore?.t('calendar.noZones') ?? ''}
                                    @zone-change=${this.chooseToolbarZone}></calendar-zone-picker>
                            `}
                        </div>
                        ${!this.isMobile ? html`
                        <div class="toolbar-center">
                            <alps-toggle class="view-toggle"
                                label=${this.i18nStore?.t('calendar.view')}
                                .options=${viewOptions}
                                .value=${this.viewMode}
                                @change=${(e: CustomEvent) => this.setViewMode(e.detail.value as any)}
                            ></alps-toggle>
                            <alps-select class="view-select"
                                label=${this.i18nStore?.t('calendar.view') ?? ''}
                                .options=${viewOptions}
                                .value=${this.viewMode}
                                @change=${(e: Event) => this.setViewMode((e.target as HTMLSelectElement).value as ViewMode)}
                            ></alps-select>
                        </div>
                        ` : ''}
                        <div class="toolbar-right">
                            <alps-icon-btn 
                                icon="arrowsClockwise" 
                                title="${this.i18nStore?.t('mailboxPage.refresh')}" 
                                ?spinning=${this.isSpinning}
                                @animationiteration=${this.handleSpinIteration}
                                @click=${() => { void this.fetchData(); void this.refreshInvitationCount(false); }}
                            ></alps-icon-btn>
                            ${this.renderToolbarMenu(timeZoneChoices, timeZoneDescription)}
                            <!-- The days last, at the edge, as the pages are in the mail list. -->
                            <alps-nav-buttons 
                                label="${this.i18nStore?.t('calendar.today')}"
                                @previous=${() => this.changeDate(-1)}
                                @center=${() => this.goToToday()}
                                @next=${() => this.changeDate(1)}
                            ></alps-nav-buttons>
                        </div>
                    </div>

                    ${this.searchQuery ? html`
                        <div class="search-dates">
                            <alps-button @click=${this.openSearchDates}>${this.i18nStore?.t('calendar.searchDates')}</alps-button>
                            <alps-button class="search-scope" variant="normal" .pressed=${this.searchScope === 'all'}
                                @click=${() => this.navigate(this.viewMode, this.currentDate, this.searchQuery, this.searchScope === 'all' ? undefined : 'all')}>${this.i18nStore?.t('calendar.searchAllDates')}</alps-button>
                            ${dateWindow ? html`
                                <bdi>${new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(), { dateStyle: 'medium' }).formatRange(dateWindow.start, dateWindow.last)}</bdi>
                            ` : ''}
                        </div>
                    ` : ''}
                    <div class="calendar-body"
                        @create-event=${(e: CustomEvent<CalendarSlot>) => void this.openNewItem(e.detail)}
                        @reschedule-event=${(event: CustomEvent<RescheduleEvent>) => void this.rescheduleEvent(event.detail.event, event.detail.move)}
                        @open-task=${(e: CustomEvent) => void this.openTaskPanel(e.detail.task)}
                        @open-event=${(e: CustomEvent) => void this.openEventPanel(e.detail.event)}>
                        ${this.searchQuery || listRange ? html`
                            <calendar-list-view
                                .events=${visibleEvents}
                                .completingTask=${this.completingTask}
                                .editing=${this.taskPanelEditing || !!edit}
                                @toggle-complete=${(e: CustomEvent) => void this.completeTask(e.detail.task, e.detail.done)}
                                .emptyLabel=${listRange ? this.i18nStore?.t('calendar.emptyAgenda') : undefined}
                            ></calendar-list-view>
                        ` : html`
                            ${this.viewMode === 'year' ? html`
                                <calendar-year-view 
                                .year=${year}
                                .events=${visibleEvents}
                                .weekStart=${this.getFirstDayOfWeek()}
                                @date-selected=${(e: CustomEvent) => this.handleDateSelected(e.detail.date)}
                            ></calendar-year-view>
                        ` : ''}
                        ${this.viewMode === 'month' ? html`
                            <calendar-month-view 
                                .date=${this.currentDate} 
                                .events=${visibleEvents}
                                .createAllowed=${creation}
                                .weekStart=${this.getFirstDayOfWeek()}
                                .compact=${this.isMobile}
                                @show-day-events=${(e: CustomEvent<{ date: Date }>) => this.navigate('agenda', e.detail.date)}
                            ></calendar-month-view>
                        ` : ''}
                        ${this.viewMode === 'week' ? html`
                            <calendar-week-view 
                                .date=${this.currentDate} 
                                .events=${visibleEvents}
                                .createAllowed=${creation}
                                .weekStart=${this.getFirstDayOfWeek()}
                            ></calendar-week-view>
                        ` : ''}
                            ${this.viewMode === 'day' ? html`
                                <calendar-day-view 
                                    .date=${this.currentDate} 
                                    .events=${visibleEvents}
                                    .createAllowed=${creation}
                                ></calendar-day-view>
                            ` : ''}
                        `}
                    </div>
                    ${this.isMobile ? html`
                        <div class="mobile-bottom-header">
                            <div class="mobile-bottom-actions">
                                <alps-toggle 
                                    full-width
                                    label=${this.i18nStore?.t('calendar.view')}
                                    .options=${viewOptions}
                                    .value=${this.viewMode}
                                    @change=${(e: CustomEvent) => this.setViewMode(e.detail.value as any)}
                                ></alps-toggle>
                            </div>
                        </div>
                    ` : ''}
                </div>
                ${this.openTask || edit?.taskDue ? html`
                    <task-panel
                        .initialDue=${edit?.taskDue}
                        .initialFocus=${edit?.taskDue && edit.fromSwitch ? 'creation' : 'title'}
                        .returnFocusTo=${edit?.taskDue ? edit.opener : undefined}
                        .task=${this.openTask}
                        ?editing=${!!edit?.taskDue || this.taskPanelEditing}
                        ?back=${this.isMobile}
                        ?pending=${this.completingTask === this.openTask?.path}
                        .lists=${this.taskLists}
                        .scheduling=${this.scheduling}
                        @edit=${() => { this.taskPanelEditing = true; }}
                        @cancel-edit=${() => {
                            if (edit?.taskDue) this.closePanel();
                            else { this.taskPanelEditing = false; this.followOpenTask(); }
                        }}
                        @close=${() => this.closePanel('back')}
                        @saved=${(e: CustomEvent<{ task: TaskData }>) => {
                            const task = e.detail.task;
                            this.openTask = { ...task, color: this.taskLists.find(list => list.path === task.calendarPath)?.color };
                            this.taskPanelEditing = false;
                            if (edit?.taskDue) {
                                this.panelEdit = undefined;
                                this.addressTask = task.path;
                                this.showItemInAddress({ task: task.path });
                            }
                            void this.fetchData();
                        }}
                        @conflict=${() => void this.fetchData()}
                        @toggle-complete=${(e: CustomEvent) => void this.completeTask(e.detail.task, e.detail.done)}
                        @delete=${(e: CustomEvent) => {
                            const task = e.detail.task as TaskData;
                            this.eventToDelete = { path: task.path, readOnly: task.readOnly, task };
                        }}
                    >${this.creationSwitch(edit)}</task-panel>
                ` : edit ? keyed(edit, html`
                    <calendar-event-editor
                        .event=${edited}
                        .editingSeries=${!edit.occurrence && !!edit.event?.seriesMaster}
                        .editingOccurrence=${edit.occurrence}
                        .editingFollowing=${edit.following}
                        .initialDate=${edit.slot?.date}
                        .initialHour=${edit.slot?.hour}
                        .initialAllDay=${edit.slot?.allDay}
                        .initialFocus=${edit.fromSwitch ? 'creation' : 'title'}
                        .returnFocusTo=${edit.opener}
                        .calendars=${this.calendars}
                        .defaultEventCalendar=${defaultEventCalendar}
                        .scheduling=${this.scheduling}
                        ?back=${this.isMobile}
                        @cancel-edit=${this.leaveEventEditor}
                        @saved=${this.handleEventSaved}
                        @conflict=${() => void this.fetchData()}
                    >${this.creationSwitch(edit)}</calendar-event-editor>
                `) : this.eventLink ? html`
                    <event-panel
                        .event=${this.linkedEvent}
                        ?failed=${this.eventLinkFailed}
                        ?back=${this.isMobile}
                        @edit=${(e: CustomEvent) => this.openEventEditor(e.detail.event, e.detail.scope)}
                        @delete=${(e: CustomEvent) => this.askDeleteEvent(e.detail.event)}
                        @move=${(e: CustomEvent) => this.openMoveModal(e.detail.event)}
                        @close=${() => this.closePanel('back')}
                        @respond-event=${(e: CustomEvent) => this.askRespondToEvent(e.detail.event, e.detail.status)}
                        @resend-invitation=${(e: CustomEvent) => this.askToResend(e.detail)}
                    ></event-panel>
                ` : nothing}
            </div>

            ${this.eventToMove ? this.renderMoveDialog(this.eventToMove) : ''}

            ${this.resendChoice ? html`
                <ui-confirm
                    .heading=${this.i18nStore?.t('invitations.resend') ?? ''}
                    .confirmText=${this.i18nStore?.t('invitations.resend') ?? ''}
                    @confirm=${() => void this.resendInvitation()}
                    @cancel=${() => this.resendChoice = undefined}
                >${isolatedSentence(this.i18nStore,
                    this.resendChoice.event.seriesMaster || this.resendChoice.event.rrule ? 'invitations.resendSeriesConfirm' : 'invitations.resendConfirm',
                    { recipient: isolatedEmail(this.resendChoice.recipient) })}</ui-confirm>
            ` : ''}

            ${labels ? html`
                <ui-confirm
                    .heading=${this.i18nStore?.t(labels.heading) ?? ''}
                    .message=${respondOnlySeries ? '' : this.i18nStore?.t(seriesFixed ? 'calendar.seriesCannotMove' : 'calendar.chooseOccurrenceScope') ?? ''}
                    .confirmText=${this.i18nStore?.t(respondOnlySeries ? labels.series : followingOnly ? labels.following! : labels.occurrence) ?? ''}
                    .secondaryText=${respondOnlySeries || seriesFixed ? undefined : this.i18nStore?.t(labels.series)}
                    .isDanger=${deletingOccurrence}
                    @confirm=${() => this.chooseScope(!respondOnlySeries, followingOnly)}
                    @secondary=${() => this.chooseScope(false)}
                    @cancel=${() => this.scopeChoice = undefined}
                >
                    ${showFollowingExtra && labels.following ? html`
                        <alps-button slot="extra-action" variant="text" @click=${() => this.chooseScope(true, true)}>
                            ${this.i18nStore?.t(labels.following)}
                        </alps-button>
                    ` : ''}
                </ui-confirm>
            ` : ''}

            ${this.pendingTaskMove ? html`
                <ui-confirm
                    class="move-notify"
                    heading=${this.i18nStore?.t('invitations.notifyTitle')}
                    message=${this.i18nStore?.t('tasks.notifyChanges')}
                    confirmText=${this.i18nStore?.t('invitations.send')}
                    secondaryText=${this.i18nStore?.t('invitations.dontSend')}
                    @confirm=${() => void this.saveTaskMove(this.pendingTaskMove!, true)}
                    @secondary=${() => void this.saveTaskMove(this.pendingTaskMove!, false)}
                    @cancel=${() => this.pendingTaskMove = undefined}
                ></ui-confirm>
            ` : ''}

            ${this.pendingMove?.ask === 'notify' ? html`
                <ui-confirm
                    class="move-notify"
                    heading=${this.i18nStore?.t('invitations.notifyTitle')}
                    message=${this.i18nStore?.t('invitations.notifyChanges')}
                    confirmText=${this.i18nStore?.t('invitations.send')}
                    secondaryText=${this.i18nStore?.t('invitations.dontSend')}
                    @confirm=${() => void this.saveMove(this.pendingMove!, true)}
                    @secondary=${() => void this.saveMove(this.pendingMove!, false)}
                    @cancel=${() => this.pendingMove = undefined}
                ></ui-confirm>
            ` : this.pendingMove?.ask === 'refused' ? html`
                <ui-confirm
                    class="move-notify"
                    heading=${this.i18nStore?.t('invitations.notifyUnavailableTitle')}
                    message=${this.i18nStore?.t('invitations.notifyUnavailable')}
                    confirmText=${this.i18nStore?.t('invitations.saveWithoutSending')}
                    @confirm=${() => void this.saveMove(this.pendingMove!, false)}
                    @cancel=${() => this.pendingMove = undefined}
                ></ui-confirm>
            ` : ''}

            ${this.searchDateFields ? html`
                <ui-prompt
                    .heading=${this.i18nStore?.t('calendar.searchDates')}
                    .confirmText=${this.i18nStore?.t('calendar.applySearchDates')}
                    .fields=${this.searchDateFields}
                    @submit=${this.applySearchDates}
                    @cancel=${() => this.searchDateFields = undefined}
                ></ui-prompt>
            ` : ''}

            ${this.importTarget ? html`
                <calendar-import-modal .calendar=${this.importTarget}
                    .importing=${this.showImportJob && this.importPending}
                    .progress=${this.showImportJob ? this.importJob?.progress : undefined}
                    .result=${this.showImportJob ? this.importJob?.result : undefined}
                    .errorKey=${this.showImportJob ? this.importJob?.errorKey ?? '' : ''}
                    @close-import=${() => { this.importTarget = undefined; }}
                    @start-import=${this.startImport}
                ></calendar-import-modal>
            ` : ''}

            ${this.sharingDialog ? html`
                <calendar-share-dialog .calendar=${this.sharingDialog.calendar} .sharees=${this.sharingDialog.sharees}
                    @close-calendar-sharing=${() => { this.sharingDialog = undefined; }}
                ></calendar-share-dialog>
            ` : ''}

            ${(() => {
                const storageCalendar = this.storageDialogCalendarPath
                    ? this.calendars.find(calendar => calendar.path === this.storageDialogCalendarPath)
                    : undefined;
                return storageCalendar ? html`
                    <calendar-storage-dialog
                        .i18nStore=${this.i18nStore}
                        .calendar=${storageCalendar}
                        .homeQuota=${this.calendarHomeQuota}
                        .baseHash=${this.hashFor(this.viewMode, this.currentDate, this.searchQuery, this.searchScope)}
                        @close-calendar-storage=${this.closeCalendarStorage}
                    ></calendar-storage-dialog>
                ` : '';
            })()}

            ${this.promptOpen ? html`
                <ui-prompt 
                    heading=${this.i18nStore?.t(promptHeading)}
                    .fields=${this.promptFields}
                    .busy=${this.promptBusy}
                    .errors=${this.promptErrors}
                    @submit=${this.handlePromptSubmit} 
                    @cancel=${this.handlePromptCancel}
                ></ui-prompt>
            ` : ''}

            ${this.calendarToDelete ? html`
                <ui-confirm
                    heading="${this.i18nStore?.t('calendar.deleteCalendar')}"
                    .message=${this.i18nStore?.t('calendar.deleteCalendarConfirm', { name: this.calendarToDelete.name }) ?? ''}
                    confirmText="${this.i18nStore?.t('calendar.delete')}"
                    isDanger
                    @confirm=${this._executeDeleteCalendar}
                    @cancel=${() => this.calendarToDelete = null}
                ></ui-confirm>
            ` : ''}

            ${deleteTarget && (deleteTarget.task ? taskTellsSomeone(deleteTarget.task, this.scheduling) : tellsDeleteGuests || tellsSomeone(deleteTarget, this.scheduling)) ? html`
                <ui-confirm
                    class="delete-meeting"
                    heading="${this.i18nStore?.t(deleteHeading)}"
                    message="${this.i18nStore?.t(deleteTarget.task
                        ? (deleteTarget.task.role === 'organizer' ? 'tasks.deleteTellAssignees' : 'tasks.deleteTellAssigner')
                        : (deleteTarget.role === 'organizer' ? 'invitations.deleteTellGuests' : 'invitations.deleteTellOrganizer'))}"
                    confirmText="${this.i18nStore?.t('invitations.deleteAndTell')}"
                    secondaryText="${this.i18nStore?.t('invitations.deleteOnly')}"
                    isDanger
                    @confirm=${() => this._executeDeleteEvent(true)}
                    @secondary=${() => this._executeDeleteEvent(false)}
                    @cancel=${() => this.eventToDelete = undefined}
                ></ui-confirm>
            ` : deleteTarget ? html`
                <ui-confirm
                    heading="${this.i18nStore?.t(deleteHeading)}"
                    .message=${this.i18nStore?.t(deleteTarget.task ? 'tasks.deleteTaskConfirm' : deletingSeries ? 'calendar.deleteSeriesConfirm' : 'calendar.deleteEventConfirm') ?? ''}
                    confirmText="${this.i18nStore?.t('calendar.delete')}"
                    isDanger
                    @confirm=${() => this._executeDeleteEvent()}
                    @cancel=${() => this.eventToDelete = undefined}
                ></ui-confirm>
            ` : ''}
        `;
    }

    private renderMoveDialog(event: EventData) {
        const t = (key: string) => this.i18nStore?.t(key) ?? '';
        const targets = eventMoveTargets(event.seriesMaster ?? event, this.calendars);
        const calendarLabel = t('calendar.calendar');
        const scopeLabel = t('calendar.chooseOccurrenceScope');
        const allowsFollowing = event.canMoveFollowing && !!event.recurrenceId;
        return html`<ui-modal class="move-event-modal" heading=${t(event.seriesMaster && !allowsFollowing ? 'calendar.moveSeries' : 'calendar.moveEvent')}
            ?dismissible=${!this.moving} @cancel=${() => { this.eventToMove = undefined; }}>
            ${allowsFollowing ? html`
                <label for="event-move-scope">${scopeLabel}</label>
                <alps-select id="event-move-scope" label=${scopeLabel} .value=${this.moveScope}
                    .options=${[
                        { value: '', label: '', disabled: true },
                        { value: 'series', label: t('calendar.moveSeries') },
                        { value: 'following', label: t('calendar.moveFollowing') },
                    ]} ?disabled=${this.moving}
                    @change=${(e: Event) => { this.moveScope = (e.target as HTMLSelectElement).value === 'following' ? 'following' : 'series'; }}>
                </alps-select>
            ` : ''}
            <label for="event-move-calendar">${calendarLabel}</label>
            <alps-select id="event-move-calendar" label=${calendarLabel} .value=${this.moveCalendarPath}
                .options=${[
                    { value: '', label: t('calendar.chooseMoveCalendar'), disabled: true },
                    ...targets.map(c => ({ value: c.path, label: c.name })),
                ]}
                @change=${(e: Event) => { this.moveCalendarPath = (e.target as HTMLSelectElement).value; }}
                ?disabled=${this.moving}
            ></alps-select>
            ${this.moveError ? html`<p role="alert">${t(this.moveError)}</p>` : ''}
            <div slot="actions">
                <alps-button variant="text" ?disabled=${this.moving} @click=${() => { this.eventToMove = undefined; }}>${t('general.cancel')}</alps-button>
                <alps-button variant="primary" ?disabled=${this.moving || (allowsFollowing && !this.moveScope) || !targets.some(c => c.path === this.moveCalendarPath)}
                    ?spinning=${this.moving} @click=${this.moveEvent}>${t('calendar.move')}</alps-button>
            </div>
        </ui-modal>`;
    }
}
