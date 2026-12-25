import { CalendarPushController } from './calendar-push';
import { isCalDAVNotConfigured } from './dav-state';
import '../../../frontend/src/components/alps-banner';
import '../../../frontend/src/components/alps-color-dot';
import '../../../frontend/src/components/alps-initial-loader';
import { endBoot, isBooting } from '../../../frontend/src/utils/boot-splash';
import { announcePageReady } from '../../../frontend/src/utils/page-ready';
import { LitElement, html, css, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { settingsContext, SettingsStore } from '../../../frontend/src/store/settings-store';
import { closeSidebarPeek, SIDEBAR_WIDTH_MIN, sidebarLayoutStyles } from '../../../frontend/src/components/alps-sidebar';
import '../../../frontend/src/components/alps-sidebar';
import '../../../frontend/src/components/alps-sidebar-strip';
import { sectionHeadingStyles } from '../../../frontend/src/components/alps-sidebar-heading';
import '../../../frontend/src/components/alps-toolbar';
import '../../../frontend/src/components/alps-create-button';
import '../../../frontend/src/components/alps-icon-btn';
import { popupStyles, type AlpsPopup } from '../../../frontend/src/components/alps-popup';
import '../../../frontend/src/components/ui-prompt';
import '../../../frontend/src/components/ui-confirm';
import { isolatedSentence } from '../../../frontend/src/utils/bidi';
import { renderIcon } from '../../../frontend/src/utils/ui';
import { isGone, isSessionExpiry } from '../../../frontend/src/utils/fetch-utils';
import { isSettingsHash } from '../../../frontend/src/utils/routes';
import { pageHash, updateSettingsBackground } from '../../../frontend/src/utils/settings-history';
import { taskTellsSomeone, calendarService, calendarColors, holdsEvents, isDefaultCalendarPath, writableCalendars } from './calendar-service';
import { formatDue, inSmartList, isClosed, scopeOf, tasksService } from './tasks-service';
import type { SmartList, TaskData, TaskList, TaskScope } from './tasks-service';
import './tasks-list';
import './task-panel';
import type { TaskPanel } from './task-panel';
import { motionStyles } from '../../../frontend/src/utils/motion';

const SIDEBAR_WIDTH_DEFAULT = 250;
const SIDEBAR_WIDTH_MAX = 500;
const SIDEBAR_COLLAPSE_THRESHOLD = 120;

const SMART_LISTS: Array<{ id: SmartList; icon: string; label: string }> = [
    { id: 'all', icon: 'listBullets', label: 'tasks.allTasks' },
    { id: 'today', icon: 'calendarBlank', label: 'tasks.today' },
    { id: 'upcoming', icon: 'calendar', label: 'tasks.upcoming' },
    { id: 'undated', icon: 'tray', label: 'tasks.undated' },
    { id: 'completed', icon: 'checkCircle', label: 'tasks.completed' },
];

/**
 * The Tasks tab: the VTODOs in every calendar that takes them.
 *
 * `#/tasks/<list>` names the sidebar list; `?list=` narrows it to one calendar
 * and `?q=` searches. The open work and the finished work are loaded
 * separately (see wantedScope), since finished work only grows and most views
 * never show it.
 *
 * A task opens in a narrow panel beside the list, to be read and then edited
 * (see TaskPanel); on a phone the panel takes the list's place. The address
 * names the open task, `?task=`, so that Back closes it (see
 * showTaskInAddress) and a link opens it.
 */
@customElement('tasks-page')
export class TasksPage extends LitElement {
    private push = new CalendarPushController(this, () => void this.fetchTasks(), key => this.i18nStore?.t(key));

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    @consume({ context: settingsContext })
    settingsStore!: SettingsStore;

    @state() tasks: TaskData[] = [];
    @state() lists: TaskList[] = [];
    @state() selectedList: SmartList = 'all';
    @state() selectedCalendar = '';
    @state() searchQuery = '';
    @state() loading = true;
    /** See ReadyingPage (`utils/page-ready`). */
    pageReady = false;
    /** The boot's splash, over the page the app loaded on until its first list lands. */
    @state() private showInitialLoader = false;
    /** Which tasks `tasks` holds: 'active', 'closed', or 'all' for a search. */
    @state() loadedScope = '';
    @state() pendingPaths: Set<string> = new Set();
    /** See TasksList.settling. */
    @state() settling: Set<string> = new Set();
    /** Whether the panel is open: on `openTask`, or on a new task when there is none. */
    @state() panelOpen = false;
    /** The task in the panel, kept as the list reads it again unless it is being edited. */
    @state() openTask?: TaskData;
    /** The panel holds the form. */
    @state() panelEditing = false;
    /** The task the address names, opened once the list has it. */
    private addressTask = '';
    /**
     * Whether the address naming the open task is an entry pushed over the
     * list's by opening it here: closing it then goes Back to the list's, so
     * that a phone's Back and the panel's own back arrow agree, and the panel
     * leaves no entry behind that Back would open again.
     */
    private taskEntry = false;
    /** The address that entry has. */
    private taskEntryHash = '';
    @state() taskToDelete: TaskData | null = null;
    /** Who tells assignees about changes, as the listing says: the server, or alps by email. */
    @state() scheduling: 'server' | 'email' = 'email';
    @state() private isSpinning = false;
    @state() private listPromptOpen = false;
    @state() private listPromptBusy = false;
    @state() private listPromptErrors: Record<string, string> = {};
    @state() private listToRename: TaskList | null = null;
    @state() private listToDelete: TaskList | null = null;
    @state() private sidebarWidth = SIDEBAR_WIDTH_DEFAULT;
    @state() private sidebarCollapsed = false;
    @state() private isSidebarDragging = false;
    @state() private isMobile = window.innerWidth <= 768;
    @state() private mobileSidebarOpen = false;

    private syncTimer: ReturnType<typeof setInterval> | null = null;
    /** Bumped by every read. Only the newest read's answer is painted. */
    /** The colour each list is drawn in, as of the last read; see calendarColors. */
    private colorOf = calendarColors([]);
    private readEpoch = 0;
    /** Bumped by every local write; see fetchTasks. */
    private mutationEpoch = 0;

    static styles = [
        motionStyles,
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
                position: relative;
                z-index: 25;
                border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
                box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) calc(-4px * var(--ui-inline-direction, 1)) 0 var(--edge-shadow-blur, 4px) -2px;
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
                display: flex;
                flex-direction: column;
                overflow: hidden;
            }
            .sidebar-scroll-content {
                display: flex;
                flex-direction: column;
                gap: 24px;
                height: 100%;
                padding: 16px;
                box-sizing: border-box;
                overflow-y: auto;
            }
            alps-sidebar-content[strip] .sidebar-scroll-content {
                padding-inline: 8px;
                overflow: hidden;
            }
            alps-sidebar-content[strip] .nav-item {
                justify-content: flex-start;
                padding-inline: 15px;
            }
            alps-sidebar-content[strip] .nav-item > span,
            alps-sidebar-content[strip] .task-list-row > alps-popup:not([open]) {
                display: none;
            }
            .nav-item {
                display: flex;
                align-items: center;
                gap: 10px;
                width: 100%;
                height: 36px;
                margin-bottom: 2px;
                padding: 0 8px;
                box-sizing: border-box;
                border: none;
                border-radius: var(--radius-md, 6px);
                background: transparent;
                color: var(--text-primary, #111827);
                font-family: inherit;
                font-size: 14px;
                text-align: start;
                cursor: pointer;
                user-select: none;
            }
            /* Marked as a folder in the mail sidebar is, on any ground. */
            .nav-item:hover {
                background: var(--hover-color, rgba(0, 0, 0, 0.05));
            }
            .nav-item.active {
                background: var(--bg-selected, #eff6ff);
                color: var(--accent-hover, #1d4ed8);
                font-weight: 600;
            }
            .nav-item svg {
                flex-shrink: 0;
                width: 18px;
                height: 18px;
                fill: currentColor;
                color: var(--text-secondary, #4b5563);
            }
            .nav-item .label {
                flex: 1;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .nav-item .count {
                font-size: 12px;
                color: var(--text-muted, #6b7280);
            }
            .task-list .list-delegation {
                display: block;
                overflow: hidden;
                text-overflow: ellipsis;
                font-size: 12px;
                color: var(--text-secondary, #4b5563);
            }
            .task-list-row {
                display: flex;
                align-items: center;
                border-radius: var(--radius-md, 6px);
                margin-block-end: 2px;
            }
            .task-list-row:has(.active) {
                background: var(--bg-selected, #eff6ff);
            }
            .task-list-row .task-list {
                flex: 1;
                min-inline-size: 0;
                margin-block-end: 0;
            }
            .task-list-row .delete-list,
            .task-list-row .delete-list svg {
                color: var(--error, #ef4444);
            }
            /* A list's colour, the one its tasks' dots wear. */
            .list-dot {
                --color-dot-size: 10px;
                margin: 0 4px;
            }
            .main-content {
                flex: 1;
                display: flex;
                flex-direction: column;
                overflow: hidden;
                background-color: var(--bg-primary, #ffffff);
            }
            .toolbar {
                display: flex;
                flex-shrink: 0;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                height: 57px;
                padding: 0 24px;
                box-sizing: border-box;
                border-bottom: 1px solid var(--border-color, #e5e7eb);
            }
            .toolbar-actions {
                display: flex;
                align-items: center;
                gap: 8px;
            }

            .toolbar h2 {
                margin: 0;
                overflow: hidden;
                font-size: 24px;
                font-weight: 600;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .toolbar .sub-title {
                font-weight: 300;
                color: var(--text-secondary, #4b5563);
            }
            task-panel {
                flex: 0 0 var(--task-panel-width, 340px);
                min-width: 0;
                border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
                /* A pane beside the list, in the tone a theme gives one. */
                --detail-bg: var(--pane-bg, var(--bg-primary, #ffffff));
            }
            /* On a phone the open task takes the list's place, as a contact does. */
            .layout.mobile task-panel {
                flex: 1;
                border-inline-start: none;
            }
            .layout.mobile.panel-open .main-content {
                display: none;
            }
            @media (max-width: 768px) {
                .toolbar {
                    padding: 0 12px;
                }
                .toolbar h2 {
                    font-size: 18px;
                }
            }
        `,
    ];

    private handleSettingsChange = () => {
        if (!this.settingsStore) return;
        const settings = this.settingsStore.getState();
        this.sidebarCollapsed = settings.sidebarCollapsed;
        if (this.syncTimer) {
            clearInterval(this.syncTimer);
            this.syncTimer = null;
        }
        if (settings.checkMailInterval && settings.checkMailInterval > 0) {
            this.syncTimer = setInterval(() => void this.fetchTasks(), settings.checkMailInterval * 60 * 1000);
        }
        this.requestUpdate();
    };

    private handleResize = () => {
        this.isMobile = window.innerWidth <= 768;
    };

    private handleHashChange = () => {
        // Back or Forward elsewhere, or a link: the entry beneath is not known.
        if (window.location.hash !== this.taskEntryHash) this.taskEntry = false;
        if (this.parseHash()) void this.fetchTasks();
        if (window.location.hash.startsWith('#/tasks')) void this.followAddress();
    };

    connectedCallback() {
        super.connectedCallback();
        this.showInitialLoader = isBooting();
        window.addEventListener('resize', this.handleResize);
        window.addEventListener('hashchange', this.handleHashChange);
        if (this.settingsStore) {
            this.settingsStore.addEventListener('change', this.handleSettingsChange);
            this.handleSettingsChange();
        }
        this.parseHash(pageHash() ?? '');
        void this.fetchTasks();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        window.removeEventListener('resize', this.handleResize);
        window.removeEventListener('hashchange', this.handleHashChange);
        // Away, the history beneath the open task's entry is not this page's to know.
        this.taskEntry = false;
        this.settingsStore?.removeEventListener('change', this.handleSettingsChange);
        if (this.syncTimer) {
            clearInterval(this.syncTimer);
            this.syncTimer = null;
        }
    }

    /** The tasks the current view needs loaded. A search looks through both halves:
     * a task already done is one of the things people search for. */
    get wantedScope(): string {
        return this.searchQuery ? 'all' : scopeOf(this.selectedList);
    }

    /** Reads the view from the address, and reports whether it needs tasks not yet loaded. */
    parseHash(hash: string = window.location.hash): boolean {
        if (!hash.startsWith('#/tasks')) return false;
        const [path, query = ''] = hash.slice(1).split('?');
        const segment = path.split('/')[2] ?? '';
        const params = new URLSearchParams(query);
        const calendar = params.get('list') ?? '';
        const search = params.get('q') ?? '';
        this.addressTask = params.get('task') ?? '';
        let list = segment as SmartList;
        if (!SMART_LISTS.some(smart => smart.id === segment)) {
            // A bare `#/tasks`, which is what the Tasks tab sets, or a list this
            // page does not have, is completed IN PLACE to All. Assigning the
            // hash pushed a second entry, and Back onto the bare one ran this
            // again and pushed All forward, so Back could never leave the page.
            // `replaceState` fires no `hashchange`, so the view is read here,
            // and the caller fetches on the answer as the event would have.
            list = 'all';
            // The Tasks tab, back to a panel left open: it stays open.
            if (!this.addressTask) this.addressTask = this.openTaskPath;
            if (!isSettingsHash(window.location.hash)) {
                history.replaceState(history.state, '', this.hashFor(list, calendar, search, this.addressTask));
            }
        }
        if (list !== this.selectedList || calendar !== this.selectedCalendar || search !== this.searchQuery) {
            this.settling = new Set();
        }
        this.selectedList = list;
        this.selectedCalendar = calendar;
        this.searchQuery = search;
        return this.wantedScope !== this.loadedScope;
    }

    /** The address of a view: the list, then the calendar, the search and the open task. */
    private hashFor(list: SmartList, calendar: string, query: string, task = ''): string {
        const params = new URLSearchParams();
        if (calendar) params.set('list', calendar);
        if (query) params.set('q', query);
        if (task) params.set('task', task);
        const search = params.toString();
        return `#/tasks/${list}${search ? `?${search}` : ''}`;
    }

    /** Goes to a view. The user's own move, so a history entry; completing a
     * bare address is not (see parseHash). Not while the Settings window is
     * open over the page: the URL is the window's, and assigning it would
     * close the window. The open task stays open beside it. */
    navigate(list: SmartList, calendar = this.selectedCalendar, query = this.searchQuery) {
        this.writeHash(this.hashFor(list, calendar, query, this.openTaskPath), 'push');
    }

    /** The open task's path, when the panel shows one that is stored. */
    private get openTaskPath(): string {
        return this.panelOpen && this.openTask ? this.openTask.path : '';
    }

    /**
     * Puts `hash` in the address bar: as an entry Back returns from, or in
     * place of the one there, which fires no `hashchange`, so it is read here.
     */
    private writeHash(hash: string, entry: 'push' | 'replace') {
        if (updateSettingsBackground(hash)) {
            if (this.parseHash(hash)) void this.fetchTasks();
            return;
        }
        if (window.location.hash === hash) return;
        if (entry === 'push') {
            window.location.hash = hash;
            return;
        }
        history.replaceState(history.state, '', hash);
        if (this.parseHash(hash)) void this.fetchTasks();
    }

    /**
     * Names the open task in the address. Opened over the list, it has an
     * entry of its own, which Back closes; another task opened in its place
     * takes the same entry, so that Back does not walk through every task read.
     */
    private showTaskInAddress(path: string) {
        this.addressTask = path;
        const hash = this.hashFor(this.selectedList, this.selectedCalendar, this.searchQuery, path);
        if (this.taskEntry) {
            this.writeHash(hash, 'replace');
            this.taskEntryHash = hash;
            return;
        }
        this.writeHash(hash, 'push');
        this.taskEntry = window.location.hash === hash;
        this.taskEntryHash = hash;
    }

    /**
     * Opens or closes the panel as the address now says: Back, Forward, or a
     * link. A changed edit is asked about first, and kept, the address goes
     * back to naming its task. A new task's panel is in no address, and stays.
     */
    private async followAddress() {
        const wanted = this.addressTask;
        const open = this.openTaskPath;
        if (wanted === open || (!wanted && !open)) return;
        const task = wanted ? this.tasks.find(t => t.path === wanted) : undefined;
        if (wanted && !task) {
            // Not loaded yet, which fetchTasks follows up; or not there at all.
            if (!this.loading) this.writeHash(this.hashFor(this.selectedList, this.selectedCalendar, this.searchQuery, open), 'replace');
            return;
        }
        if (!await this.leavePanel()) {
            this.writeHash(this.hashFor(this.selectedList, this.selectedCalendar, this.searchQuery, open), 'replace');
            return;
        }
        if (this.addressTask !== wanted) return;
        if (task) {
            this.openTask = task;
            this.panelEditing = false;
            this.panelOpen = true;
        } else {
            this.closePanel('none');
        }
    }

    @state() private notConfigured = false;

    async fetchTasks() {
        const epoch = ++this.readEpoch;
        this.notConfigured = false;
        const mutations = this.mutationEpoch;
        const scope = this.wantedScope;
        this.loading = true;
        this.isSpinning = true;
        try {
            const listing = await tasksService.fetchTasks(scope === 'all' ? undefined : (scope as TaskScope));
            if (epoch !== this.readEpoch) return;
            if (mutations !== this.mutationEpoch) {
                // A tick or a save landed while this read was on its way, and
                // the answer may predate it: painted, it would undo the change
                // on screen. Read again instead.
                void this.fetchTasks();
                return;
            }
            this.colorOf = calendarColors(listing.calendars);
            this.lists = listing.calendars.map(list => ({ ...list, color: this.colorOf(list.path) }));
            this.tasks = listing.tasks.map(task => ({ ...task, color: this.colorOf(task.calendarPath) }));
            this.followOpenTask();
            this.loadedScope = scope;
            this.scheduling = listing.scheduling === 'server' ? 'server' : 'email';
            this.settling = new Set();
            if (listing.failedCalendars > 0) this.toast('tasks.someListsFailed', undefined, 'error');
            // The task a link or Back named, now that the list has it, or not.
            this.loading = false;
            void this.followAddress();
        } catch (e) {
            if (epoch !== this.readEpoch) return;
            if (isCalDAVNotConfigured(e)) {
                this.notConfigured = true;
                this.tasks = [];
                this.lists = [];
                return;
            }
            console.error('Failed to load tasks', e);
            this.failed('tasks.loadFailed', e);
        } finally {
            if (epoch === this.readEpoch) {
                this.loading = false;
                this.firstListLanded();
            }
        }
    }

    /**
     * The page has its first list, read or failed: the shell may show it, and
     * a boot on it is over, as on Mail and Contacts.
     */
    private firstListLanded() {
        if (this.pageReady) return;
        this.pageReady = true;
        announcePageReady(this);
        if (this.showInitialLoader) {
            this.showInitialLoader = false;
            endBoot();
        }
    }

    /** Whether the current view shows a task, apart from rows left settling. */
    shows(task: TaskData, now: Date = new Date()): boolean {
        if (this.selectedCalendar && task.calendarPath !== this.selectedCalendar) return false;
        const query = this.searchQuery.trim().toLowerCase();
        if (query) {
            return task.title.toLowerCase().includes(query) || (task.description ?? '').toLowerCase().includes(query);
        }
        return inSmartList(task, this.selectedList, now);
    }

    get visibleTasks(): TaskData[] {
        const now = new Date();
        return this.tasks.filter(task => this.shows(task, now) || this.settling.has(task.path));
    }

    /** A sidebar list's size, when the tasks it counts are loaded; null when not. */
    countFor(list: SmartList): number | null {
        if (this.loadedScope !== 'all' && this.loadedScope !== scopeOf(list)) return null;
        const now = new Date();
        return this.tasks.filter(task => (!this.selectedCalendar || task.calendarPath === this.selectedCalendar) && inSmartList(task, list, now)).length;
    }

    private replaceTask(path: string, task: TaskData) {
        this.mutationEpoch++;
        const row = { ...task, color: this.colorOf(task.calendarPath) };
        this.tasks = this.tasks.map(t => (t.path === path ? row : t));
        this.followOpenTask();
    }

    /**
     * The panel's task as the list now has it. Not while it is edited: the
     * edit is saved against the version it began from, so that a change made
     * elsewhere meanwhile is refused (412), not overwritten. A task the list
     * no longer holds, ticked off out of this view, stays as it was.
     */
    private followOpenTask() {
        const open = this.openTask;
        if (!open || this.panelEditing) return;
        this.openTask = this.tasks.find(task => task.path === open.path) ?? open;
    }

    async handleToggleComplete(task: TaskData, done: boolean) {
        if (task.readOnly || this.pendingPaths.has(task.path)) return;
        this.pendingPaths = new Set(this.pendingPaths).add(task.path);
        this.settling = new Set(this.settling).add(task.path);
        this.replaceTask(task.path, { ...task, status: done ? 'completed' : 'needs-action' });
        try {
            const saved = await tasksService.completeTask(task.path, done, this.i18nStore?.getLanguage?.());
            this.replaceTask(task.path, saved);
            // On a task assigned to the user the tick was their answer.
            if (saved.sendFailed) this.toast('invitations.notTold', undefined, 'error');
            if (done && !isClosed(saved)) {
                // It repeats: ticked off, it moved to its next occurrence instead.
                this.toast('tasks.movedToNext', { date: this.formatDue(saved) });
            }
        } catch (e) {
            // This row back as it was, and nothing else: a snapshot of the whole
            // list would also undo whatever changed while the tick was in flight.
            this.replaceTask(task.path, task);
            if (isGone(e)) {
                // Deleted on another device: the list read again drops it.
                this.failed('tasks.deletedElsewhere', e);
                void this.fetchTasks();
            } else {
                console.error('Failed to update task', e);
                this.failed('tasks.completeFailed', e);
            }
        } finally {
            const pending = new Set(this.pendingPaths);
            pending.delete(task.path);
            this.pendingPaths = pending;
        }
    }

    handleSaved(e: CustomEvent<{ task: TaskData; created: boolean }>) {
        const { task, created } = e.detail;
        this.mutationEpoch++;
        const row = { ...task, color: this.colorOf(task.calendarPath) };
        this.tasks = created ? [row, ...this.tasks] : this.tasks.map(t => (t.path === row.path ? row : t));
        // The panel stays, on the task as saved, which a new one's address now names.
        this.openTask = row;
        this.panelEditing = false;
        if (this.shows(row)) {
            if (created) this.showTaskInAddress(row.path);
            return;
        }
        if (created) {
            // A new task the view hides the moment it is saved reads as a save
            // that failed, such as an undated task added from Today. The view
            // moves to where the task is; the task keeps what was typed.
            const calendar = this.selectedCalendar === row.calendarPath ? this.selectedCalendar : '';
            this.navigate(isClosed(row) ? 'completed' : 'all', calendar, '');
        } else {
            // An edit that takes a task out of the view leaves it in place, as a
            // tick does, until the view is next loaded.
            this.settling = new Set(this.settling).add(row.path);
        }
    }

    async confirmDelete(notify = true) {
        const task = this.taskToDelete;
        if (!task || task.readOnly) return;
        this.taskToDelete = null;
        try {
            const removed = await tasksService.deleteTask(task.path, { notify, lang: this.i18nStore?.getLanguage?.() });
            if (removed?.sendFailed) this.toast('invitations.notTold', undefined, 'error');
            this.mutationEpoch++;
            this.tasks = this.tasks.filter(t => t.path !== task.path);
            if (this.openTask?.path === task.path) this.closePanel();
        } catch (e) {
            console.error('Failed to delete task', e);
            this.failed('tasks.deleteFailed', e);
        }
    }

    private openListPrompt(list: TaskList | null = null) {
        this.listToRename = list;
        this.listPromptErrors = {};
        this.listPromptOpen = true;
    }

    private async handleListPromptSubmit(e: CustomEvent) {
        const name = String(e.detail?.name ?? '').trim();
        const list = this.listToRename;
        if (!name || name === list?.name) {
            this.listPromptOpen = false;
            return;
        }
        this.listPromptBusy = true;
        try {
            if (list) {
                await calendarService.renameCalendar(list.path, name);
                this.mutationEpoch++;
                this.lists = this.lists.map(current => current.path === list.path ? { ...current, name } : current);
            } else {
                await calendarService.createCalendar(name, ['VTODO']);
            }
            this.listPromptOpen = false;
            await this.fetchTasks();
        } catch (err) {
            if (!isSessionExpiry(err)) {
                const key = list ? 'tasks.renameListFailed' : 'tasks.createListFailed';
                this.listPromptErrors = { name: this.i18nStore?.t(key) ?? key };
            }
        } finally {
            this.listPromptBusy = false;
        }
    }

    private closeListMenu(e: Event) {
        (e.currentTarget as HTMLElement).closest<AlpsPopup>('alps-popup')?.close();
    }

    private async confirmDeleteList() {
        const list = this.listToDelete;
        if (!list) return;
        this.listToDelete = null;
        const username = this.username;
        try {
            await calendarService.deleteCalendar(list.path);
            if (this.username !== username) return;
            this.mutationEpoch++;
            this.lists = this.lists.filter(current => current.path !== list.path);
            this.tasks = this.tasks.filter(task => task.calendarPath !== list.path);
            if (this.openTask?.calendarPath === list.path) this.closePanel();
            if (!this.isConnected) return;
            if (this.selectedCalendar === list.path && pageHash()?.startsWith('#/tasks')) {
                // The selected list went away. Keep the current view and
                // search, and replace the deleted selection in the address.
                const hash = this.hashFor(this.selectedList, '', this.searchQuery);
                if (!updateSettingsBackground(hash)) history.replaceState(history.state, '', hash);
                this.parseHash(hash);
            }
            await this.fetchTasks();
        } catch (err) {
            this.failed('tasks.deleteListFailed', err);
        }
    }

    private get canCreateTask(): boolean {
        return this.lists.some(list => !list.readOnly);
    }

    /** Whether the panel's task may be left: see TaskPanel.confirmLeave. */
    private async leavePanel(): Promise<boolean> {
        const panel = this.renderRoot?.querySelector<TaskPanel>('task-panel');
        return panel ? panel.confirmLeave() : true;
    }

    leaveNewItem() {
        if (!this.panelOpen || !this.panelEditing || this.openTask) return;
        return this.leavePanel().then(left => {
            if (left) this.closePanel('none');
            return left;
        });
    }

    private async openCreate() {
        if (!this.canCreateTask) return;
        this.mobileSidebarOpen = false;
        if (!await this.leavePanel()) return;
        if (this.panelOpen && this.panelEditing && !this.openTask) {
            // A new task already being written, and its changes let go: a
            // fresh panel, as the form begins again only when it opens.
            this.panelOpen = false;
            await this.updateComplete;
        }
        this.openTask = undefined;
        this.panelEditing = true;
        this.panelOpen = true;
    }

    private async openPanel(task: TaskData) {
        if (this.panelOpen && this.openTask?.path === task.path) return;
        if (!await this.leavePanel()) return;
        this.openTask = task;
        this.panelEditing = false;
        this.panelOpen = true;
        this.showTaskInAddress(task.path);
    }

    /**
     * `address` says how the address lets go of the task: `back` to the
     * list's entry beneath when opening the task pushed it, for a close the
     * user asked for; `replace` in place, for one the page makes, as on a
     * deletion; `none` when the address has already moved on.
     */
    private closePanel(address: 'back' | 'replace' | 'none' = 'replace') {
        const named = this.openTaskPath !== '' && this.addressTask === this.openTaskPath;
        this.panelOpen = false;
        this.panelEditing = false;
        this.openTask = undefined;
        if (!named || address === 'none') return;
        this.addressTask = '';
        if (address === 'back' && this.taskEntry) {
            this.taskEntry = false;
            history.back();
            return;
        }
        this.taskEntry = false;
        this.writeHash(this.hashFor(this.selectedList, this.selectedCalendar, this.searchQuery), 'replace');
    }

    /** An edit left unsaved: back to the task as it reads now, or, for a new one, closed. */
    private cancelEdit() {
        if (!this.openTask) {
            this.closePanel();
            return;
        }
        this.panelEditing = false;
        this.followOpenTask();
    }

    private selectList(list: SmartList) {
        this.mobileSidebarOpen = false;
        closeSidebarPeek(this.renderRoot);
        this.navigate(list, this.selectedCalendar, '');
    }

    private selectCalendar(path: string) {
        this.mobileSidebarOpen = false;
        closeSidebarPeek(this.renderRoot);
        this.navigate(this.selectedList, this.selectedCalendar === path ? '' : path, this.searchQuery);
    }

    private formatDue(task: TaskData): string {
        return formatDue(task, new Date(), this.i18nStore?.t('tasks.today') ?? 'Today', this.i18nStore?.getIntlLanguage?.(), this.settingsStore?.getState().hourFormat);
    }

    /** Says an action failed, unless the session ending is why: that has its
     * own notice already. */
    private failed(key: string, error: unknown) {
        if (!isSessionExpiry(error)) this.toast(key, undefined, 'error');
    }

    /** `type` is 'error' for a failure, which the shell reads out at once. */
    private toast(key: string, params?: Record<string, string | number>, type?: 'error') {
        window.dispatchEvent(new CustomEvent('show-toast', {
            detail: { message: this.i18nStore?.t(key, params), type, duration: 5000 },
        }));
    }

    private handleSidebarResize(e: CustomEvent) {
        const width = e.detail.newWidth;
        const collapse = width < SIDEBAR_COLLAPSE_THRESHOLD;
        if (collapse !== this.sidebarCollapsed) {
            this.sidebarCollapsed = collapse;
            this.settingsStore?.updateSettings({ sidebarCollapsed: collapse });
        }
        this.sidebarWidth = collapse ? SIDEBAR_WIDTH_DEFAULT : Math.min(Math.max(width, SIDEBAR_WIDTH_MIN), SIDEBAR_WIDTH_MAX);
    }

    private get username() {
        return this.settingsStore?.getState().loginUsername || '';
    }

    render() {
        const t = (key: string) => this.i18nStore?.t(key) ?? key;
        const current = SMART_LISTS.find(list => list.id === this.selectedList) ?? SMART_LISTS[0];
        const calendarName = this.lists.find(list => list.path === this.selectedCalendar)?.name ?? '';
        // A new task goes to the list the page is narrowed to, or else to the
        // account's default calendar, as one made in Calendar does.
        const defaultList = writableCalendars(this.lists).find(list => list.path === this.selectedCalendar)?.path
            ?? this.settingsStore?.getState().defaultEventCalendar ?? '';

        return html`
            <alps-initial-loader ?hidden=${!this.showInitialLoader}></alps-initial-loader>
            <app-header
                currentTab="tasks"
                .username=${this.username}
                .isMobile=${this.isMobile}
                .searchQuery=${this.searchQuery}
                @toggle-sidebar=${() => { this.mobileSidebarOpen = !this.mobileSidebarOpen; }}
                @search-submit=${(e: CustomEvent) => this.navigate(this.selectedList, this.selectedCalendar, e.detail.value)}
            ></app-header>
            <div
                class="app-container ${this.sidebarCollapsed && !this.isMobile ? 'collapsed' : ''} ${this.isSidebarDragging ? 'dragging' : ''}"
                style="${!this.sidebarCollapsed && !this.isMobile ? `--sidebar-width: ${this.sidebarWidth}px;` : ''}"
            >
                <div class="layout ${this.isMobile ? 'mobile' : ''} ${this.panelOpen ? 'panel-open' : ''}">
                    <alps-sidebar
                        class="${this.isMobile ? 'mobile-sidebar' : 'desktop-sidebar'} ${this.mobileSidebarOpen ? 'open' : ''}"
                        .isMobile=${this.isMobile}
                        .isOpen=${this.mobileSidebarOpen}
                        .collapsed=${this.sidebarCollapsed && !this.isMobile}
                        .width=${this.sidebarWidth}
                        @toggle-collapse=${() => {
                            this.sidebarCollapsed = !this.sidebarCollapsed;
                            this.settingsStore?.updateSettings({ sidebarCollapsed: this.sidebarCollapsed });
                        }}
                        @sidebar-resize=${this.handleSidebarResize}
                        @drag-start=${() => { this.isSidebarDragging = true; }}
                        @drag-end=${() => { this.isSidebarDragging = false; }}
                        @close-sidebar=${() => { this.mobileSidebarOpen = false; }}
                    >
                        <alps-sidebar-frame class="sidebar-wrapper">
                            <alps-toolbar class="sidebar-header">
                                <alps-create-button
                                    icon="plusBold"
                                    ?disabled=${!this.canCreateTask}
                                    @click=${() => this.openCreate()}
                                >${t('tasks.addTask')}</alps-create-button>
                            </alps-toolbar>
                            <!-- A navigation landmark named for the tab. The
                                 smart lists inside are a plain group: an
                                 unnamed navigation of their own, nested in it,
                                 left the task lists outside. -->
                            <alps-sidebar-content class="sidebar-content" role="navigation" aria-label=${t('navigation.tasks')}>
                                <div class="sidebar-scroll-content">
                                    <div class="smart-lists">
                                        ${SMART_LISTS.map(list => {
                                            const count = this.countFor(list.id);
                                            // Two rows are current at once: the view open
                                            // (the page) and, below, the list it is
                                            // narrowed to.
                                            const open = list.id === this.selectedList && !this.searchQuery;
                                            return html`
                                                <button
                                                    class="nav-item smart-list ${open ? 'active' : ''}"
                                                    data-list=${list.id}
                                                    aria-current=${open ? 'page' : nothing}
                                                    title=${t(list.label)}
                                                    @click=${() => this.selectList(list.id)}
                                                >
                                                    ${renderIcon(list.icon)}
                                                    <span class="label">${t(list.label)}</span>
                                                    ${count ? html`<span class="count">${count}</span>` : ''}
                                                </button>
                                            `;
                                        })}
                                    </div>
                                    ${this.lists.length > 0 ? html`
                                        <div class="calendar-lists">
                                            <alps-sidebar-heading heading=${t('tasks.lists')}></alps-sidebar-heading>
                                            ${this.lists.map(list => html`
                                                <div class="task-list-row">
                                                    <button
                                                        type="button"
                                                        class="nav-item task-list ${list.path === this.selectedCalendar ? 'active' : ''}"
                                                        data-path=${list.path}
                                                        aria-current=${list.path === this.selectedCalendar ? 'true' : nothing}
                                                        @click=${() => this.selectCalendar(list.path)}
                                                    >
                                                        <alps-color-dot class="list-dot" color=${list.color}></alps-color-dot>
                                                        <span class="label">
                                                            <bdi>${list.name}</bdi>
                                                            ${list.delegated ? html`<span class="list-delegation">${t('calendar.delegated')}</span>` : nothing}
                                                        </span>
                                                        ${list.readOnly ? html`
                                                            <span role="img" aria-label=${t('calendar.readOnly')} title=${t('calendar.readOnly')}>${renderIcon('lock')}</span>
                                                        ` : nothing}
                                                    </button>
                                                    ${list.readOnly || list.delegated ? nothing : html`
                                                        <alps-popup align="end" position="bottom">
                                                            <alps-icon-btn slot="trigger" icon="dotsThreeCircleVertical" title=${t('general.moreOptions')}></alps-icon-btn>
                                                            <button type="button" class="dropdown-item" @click=${(e: Event) => {
                                                                this.closeListMenu(e);
                                                                this.openListPrompt(list);
                                                            }}>
                                                                ${renderIcon('pen')} <span>${t('calendar.rename')}</span>
                                                            </button>
                                                            ${isDefaultCalendarPath(list.path) ? nothing : html`
                                                                <button type="button" class="dropdown-item delete-list" @click=${(e: Event) => {
                                                                    this.closeListMenu(e);
                                                                    this.listToDelete = list;
                                                                }}>
                                                                    ${renderIcon('trash')} <span>${t('tasks.delete')}</span>
                                                                </button>
                                                            `}
                                                        </alps-popup>
                                                    `}
                                                </div>
                                            `)}
                                        </div>
                                    ` : ''}
                                </div>
                            </alps-sidebar-content>
                        </alps-sidebar-frame>
                        <alps-icon-btn
                            slot="footer-actions"
                            icon="folderPlus"
                            title=${t('tasks.newList')}
                            @click=${() => this.openListPrompt()}
                        ></alps-icon-btn>
                    </alps-sidebar>

                    <div class="main-content">
                        ${this.notConfigured ? html`<alps-banner role="status">${t('calendar.notConfigured')}</alps-banner>` : ''}
                        <div class="toolbar">
                            <h2>
                                ${this.searchQuery ? t('tasks.searchResults') : t(current.label)}
                                ${calendarName ? html`<span class="sub-title"><bdi>${calendarName}</bdi></span>` : ''}
                            </h2>
                            <div class="toolbar-actions">
                                ${this.push.render()}
                                <alps-icon-btn
                                    icon="arrowsClockwise"
                                    title=${t('mailboxPage.refresh')}
                                    ?spinning=${this.isSpinning}
                                    @animationiteration=${() => { if (!this.loading) this.isSpinning = false; }}
                                    @click=${() => void this.fetchTasks()}
                                ></alps-icon-btn>
                            </div>
                        </div>
                        <tasks-list
                            .tasks=${this.visibleTasks}
                            .pendingPaths=${this.pendingPaths}
                            .settling=${this.settling}
                            openPath=${this.panelOpen ? this.openTask?.path ?? '' : ''}
                            ?searching=${!!this.searchQuery}
                            ?loading=${this.loading}
                            @toggle-complete=${(e: CustomEvent) => void this.handleToggleComplete(e.detail.task, e.detail.done)}
                            @open-task=${(e: CustomEvent) => void this.openPanel(e.detail.task)}
                        ></tasks-list>
                    </div>

                    ${this.panelOpen ? html`
                        <task-panel
                            .task=${this.openTask}
                            ?editing=${this.panelEditing}
                            ?back=${this.isMobile}
                            ?pending=${!!this.openTask && this.pendingPaths.has(this.openTask.path)}
                            .lists=${this.lists}
                            .defaultList=${defaultList}
                            .scheduling=${this.scheduling}
                            @edit=${() => { this.panelEditing = true; }}
                            @cancel-edit=${() => this.cancelEdit()}
                            @close=${() => this.closePanel('back')}
                            @saved=${this.handleSaved}
                            @conflict=${() => void this.fetchTasks()}
                            @toggle-complete=${(e: CustomEvent) => void this.handleToggleComplete(e.detail.task, e.detail.done)}
                            @delete=${(e: CustomEvent) => { this.taskToDelete = e.detail.task; }}
                        ></task-panel>
                    ` : nothing}
                </div>
            </div>

            ${this.listPromptOpen ? html`
                <ui-prompt
                    heading=${t(this.listToRename ? 'tasks.renameList' : 'tasks.newList')}
                    .fields=${[{ id: 'name', label: t('tasks.listName'), value: this.listToRename?.name, autofocus: true }]}
                    .busy=${this.listPromptBusy}
                    .errors=${this.listPromptErrors}
                    @submit=${this.handleListPromptSubmit}
                    @cancel=${() => { this.listPromptOpen = false; }}
                ></ui-prompt>
            ` : ''}

            ${this.listToDelete ? html`
                <ui-confirm
                    heading=${t('tasks.deleteList')}
                    confirmText=${t('tasks.delete')}
                    isDanger
                    @confirm=${() => void this.confirmDeleteList()}
                    @cancel=${() => { this.listToDelete = null; }}
                >${isolatedSentence(this.i18nStore, holdsEvents(this.listToDelete) ? 'tasks.deleteMixedListConfirm' : 'tasks.deleteListConfirm', {
                    name: html`<bdi>${this.listToDelete.name}</bdi>`,
                })}</ui-confirm>
            ` : ''}

            ${this.taskToDelete && taskTellsSomeone(this.taskToDelete, this.scheduling) ? html`
                <ui-confirm
                    class="delete-assigned"
                    heading=${t('tasks.deleteTask')}
                    message=${t(this.taskToDelete.role === 'organizer' ? 'tasks.deleteTellAssignees' : 'tasks.deleteTellAssigner')}
                    confirmText=${t('invitations.deleteAndTell')}
                    secondaryText=${t('invitations.deleteOnly')}
                    isDanger
                    @confirm=${() => void this.confirmDelete(true)}
                    @secondary=${() => void this.confirmDelete(false)}
                    @cancel=${() => { this.taskToDelete = null; }}
                ></ui-confirm>
            ` : this.taskToDelete ? html`
                <ui-confirm
                    heading=${t('tasks.deleteTask')}
                    message=${t('tasks.deleteTaskConfirm')}
                    confirmText=${t('tasks.delete')}
                    isDanger
                    @confirm=${() => void this.confirmDelete()}
                    @cancel=${() => { this.taskToDelete = null; }}
                ></ui-confirm>
            ` : ''}
        `;
    }
}
