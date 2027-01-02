import { signatureFrom, signatureText, type Signature } from '../utils/signature';
import { createContext } from '@lit/context';
import { THEME_BUNDLES, themeFamily } from './themes';
import { setIconSet } from '../utils/ui';
import { domainConfigured, domainImage } from '../utils/branding';
import { Logger } from '../utils/logger';
import { DEFAULT_MAX_IDENTITIES, identitiesFrom, sameAddress, type Identity } from '../utils/identities';
import { trustedSendersStore } from './trusted-senders-store';

/**
 * Where the signed-in username is recorded for code that needs it before, or
 * outside, the settings store instance.
 *
 * The per-user settings live under `alps_settings_${username}`, which is
 * unreadable without already knowing the username — and the username itself is
 * one of the fields inside it. This key breaks that circle. It holds an address
 * the user typed into this browser themselves; nothing secret.
 */
const ACTIVE_USER_KEY = 'alps_active_user';
let sessionClearSeq = 0;


export type ThemeMode = 'light' | 'dark' | 'auto';
export type LayoutMode = 'vertical' | 'horizontal' | 'full';
export type DensityMode = 'loose' | 'normal' | 'compact' | 'ultra-compact';

const DEFAULT_CALENDAR_EVENT_DURATION = 60;

/** The initial duration of a new timed event, in whole minutes. */
export function calendarEventDuration(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 24 * 60
    ? value
    : DEFAULT_CALENDAR_EVENT_DURATION;
}

export const CALENDAR_VIEW_CHOICES = ['day', 'week', 'month', 'year'] as const;
export type CalendarView = typeof CALENDAR_VIEW_CHOICES[number];
export type CalendarLastUsedView = CalendarView | 'agenda';
export type CalendarDefaultView = CalendarView | 'last-used';

export const CALENDAR_DEFAULT_VIEW_CHOICES = [...CALENDAR_VIEW_CHOICES, 'last-used'] as const;

export function calendarLastUsedView(value: unknown): CalendarLastUsedView {
  return value === 'agenda' || CALENDAR_VIEW_CHOICES.some(view => view === value)
    ? value as CalendarLastUsedView
    : 'month';
}

export function calendarDisplayZone(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 64) return '';
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return value;
  } catch {
    return '';
  }
}

export function calendarDefaultView(value: unknown): CalendarDefaultView {
  return value === 'last-used' ? value : CALENDAR_VIEW_CHOICES.find(view => view === value) ?? 'month';
}

/**
 * What the reader shows once the open message is deleted or moved away: the
 * row below it in the list, the row above it, or nothing, which is the list.
 */
export const AFTER_REMOVE_CHOICES = ['next', 'previous', 'list'] as const;
export type AfterRemove = typeof AFTER_REMOVE_CHOICES[number];

export function afterRemove(value: unknown): AfterRemove {
  return AFTER_REMOVE_CHOICES.find(choice => choice === value) ?? 'next';
}

export interface SettingsState {
  themeMode: ThemeMode;
  colorFamily: string;
  layoutMode: LayoutMode;
  densityMode: DensityMode;
  sidebarCollapsed: boolean;

  checkMailInterval: number;
  autoLogout: number;
  desktopNotifications: boolean;
  soundNotifications: boolean;

  name: string;
  signature: Signature;
  replyTo: string;
  bccMyself: boolean;
  /** A reply starts from the address of the user's the original was sent to
   * even when `identities` does not list it; see replySender. */
  replyFromReceived: boolean;
  /** The other addresses the user sends from, in the order the composer
   * offers them; see utils/identities. */
  identities: Identity[];

  messagesPerPage: number;
  preferredView: 'html' | 'text';
  markReadTimeout: number;
  /** `trusted` loads it from the trusted senders (see trusted-senders-store). */
  showRemoteContent: 'always' | 'ask' | 'trusted';
  composeFormat: 'html' | 'text';
  /** A new message window opens maximized, where the screen has room for the choice. */
  composeMaximized: boolean;
  undoTimeout: number;
  afterRemove: AfterRemove;

  /** A language code, or `auto` for the browser's (see resolveLanguage). */
  language: string;
  /** `auto` is the browser's clock, and the date format's `auto` its date. */
  hourFormat: '12' | '24' | 'auto';
  dateFormat: string;
  weekStart: number;
  calendarEventDuration: number;
  calendarDefaultView: CalendarDefaultView;
  calendarLastUsedView: CalendarLastUsedView;
  defaultEventCalendar: string;
  calendarDisplayZone: string;
  sortOrder: 'asc' | 'desc';
  messageSortCriteria: 'uid' | 'date';
  loginUsername?: string;
  /**
   * The user's email address, as the server works it out at sign-in. It is
   * the login unless that is a bare user name, which is no address to send
   * from or to recognise as the user's: see {@link ownAddress}.
   */
  loginAddress?: string;
  maxAttachmentMiB: number;
  /** How many identities the account may keep (the server's max_identities). */
  maxIdentities: number;
  enableThreading: boolean;
  themeIframeContent: boolean;
  /** Pictures beside senders. A sender's verification is drawn either way. */
  showSenderAvatars: boolean;
  /** The start of each message in the list, where the mail server gives one. */
  showMessagePreviews: boolean;
  /** Character shortcuts (q, z and ?); keyboard navigation is always available. */
  keyboardShortcuts: boolean;
  hasThreadCapability?: boolean;
  hasESearchCapability?: boolean;
  /** Set by the deployment, never written to account preferences. */
  allowCustomFrom?: boolean;
  /** The server pushes news of new mail to the mail page (see services/mail-push). */
  pushNewMail?: boolean;
  /** The release the server was built as (v1.2.1), or '' when it names none. */
  serverVersion?: string;
  customMailboxOrder?: string[];
  /** Calendar sidebar order for a server that does not store it. */
  calendarOrder: string[];
  /**
   * The folders unsubscribed from here, oldest first, which the sidebar puts
   * behind More while the server still lists them unsubscribed. The server
   * caps the list, and refuses a save past the caps with every setting it
   * carries; see utils/unsubscribed-folders, which keeps it within them.
   */
  unsubscribedFolders: string[];
  /** The CalDAV calendar paths the account hides in Calendar, oldest first. */
  hiddenCalendars: string[];
}

const DEFAULT_SETTINGS: SettingsState = {
  themeMode: 'auto',
  colorFamily: 'default',
  layoutMode: 'vertical',
  densityMode: 'compact',
  sidebarCollapsed: false,
  enableThreading: true,
  themeIframeContent: false,
  showSenderAvatars: true,
  showMessagePreviews: true,
  keyboardShortcuts: true,
  
  checkMailInterval: 5,
  autoLogout: 30,
  desktopNotifications: false,
  soundNotifications: true,

  name: '',
  signature: '',
  replyTo: '',
  bccMyself: false,
  replyFromReceived: false,
  identities: [],

  messagesPerPage: 50,
  preferredView: 'html',
  markReadTimeout: 0,
  showRemoteContent: 'ask',
  composeFormat: 'html',
  composeMaximized: false,
  undoTimeout: 0,
  afterRemove: 'next',

  // The browser's, until the user chooses: alps in the browser's language,
  // times on its clock and dates in its order.
  language: 'auto',
  hourFormat: 'auto',
  dateFormat: 'auto',
  weekStart: 1,
  calendarEventDuration: DEFAULT_CALENDAR_EVENT_DURATION,
  calendarDefaultView: 'month',
  calendarLastUsedView: 'month',
  defaultEventCalendar: '',
  calendarDisplayZone: '',
  sortOrder: 'desc',
  messageSortCriteria: 'date',
  maxAttachmentMiB: 32,
  maxIdentities: DEFAULT_MAX_IDENTITIES,
  customMailboxOrder: [],
  calendarOrder: [],
  unsubscribedFolders: [],
  hiddenCalendars: []
};

type ServerField = { ui?: true; name: string; value: (s: SettingsState) => unknown };

/**
 * Where each setting is kept in the account's record on the server.
 *
 * A save sends only the settings that changed, each under its name here. It
 * used to send the whole record, which put this browser's copy of every other
 * setting over whatever another browser had saved since this one loaded, so
 * the last browser to change anything undid the others' changes. Settings not
 * listed stay in this browser: the sidebar's state, and what the server
 * reports rather than keeps.
 */
const SERVER_FIELDS: { [K in keyof SettingsState]?: ServerField } = {
  themeMode: { ui: true, name: 'themeMode', value: s => s.themeMode },
  colorFamily: { ui: true, name: 'colorFamily', value: s => s.colorFamily },
  layoutMode: { ui: true, name: 'layoutMode', value: s => s.layoutMode },
  // Read from the account's record at sign-in, and never saved to it until now.
  densityMode: { ui: true, name: 'densityMode', value: s => s.densityMode },
  enableThreading: { ui: true, name: 'enableThreading', value: s => s.enableThreading },
  themeIframeContent: { ui: true, name: 'themeIframeContent', value: s => s.themeIframeContent },
  showSenderAvatars: { ui: true, name: 'showSenderAvatars', value: s => s.showSenderAvatars },
  showMessagePreviews: { ui: true, name: 'showMessagePreviews', value: s => s.showMessagePreviews },
  keyboardShortcuts: { ui: true, name: 'keyboardShortcuts', value: s => s.keyboardShortcuts },
  customMailboxOrder: { ui: true, name: 'customMailboxOrder', value: s => s.customMailboxOrder },
  calendarOrder: { ui: true, name: 'calendarOrder', value: s => s.calendarOrder },
  unsubscribedFolders: { ui: true, name: 'unsubscribedFolders', value: s => s.unsubscribedFolders },
  hiddenCalendars: { ui: true, name: 'hiddenCalendars', value: s => s.hiddenCalendars },
  checkMailInterval: { name: 'check_mail_interval', value: s => Number(s.checkMailInterval) || 0 },
  autoLogout: { name: 'auto_logout', value: s => Number(s.autoLogout) || 0 },
  desktopNotifications: { name: 'desktop_notifications', value: s => Boolean(s.desktopNotifications) },
  soundNotifications: { name: 'sound_notifications', value: s => Boolean(s.soundNotifications) },
  name: { name: 'from', value: s => s.name },
  signature: { name: 'signature', value: s => signatureText(s.signature) },
  replyTo: { name: 'reply_to', value: s => s.replyTo },
  bccMyself: { name: 'bcc_myself', value: s => Boolean(s.bccMyself) },
  replyFromReceived: { name: 'reply_from_received', value: s => Boolean(s.replyFromReceived) },
  identities: { name: 'identities', value: s => s.identities },
  messagesPerPage: { name: 'messages_per_page', value: s => Number(s.messagesPerPage) || 50 },
  preferredView: { name: 'preferred_view', value: s => s.preferredView },
  markReadTimeout: { name: 'mark_read_timeout', value: s => Number(s.markReadTimeout) || 0 },
  showRemoteContent: { name: 'show_remote_content', value: s => s.showRemoteContent },
  composeFormat: { name: 'compose_format', value: s => s.composeFormat },
  composeMaximized: { name: 'compose_maximized', value: s => Boolean(s.composeMaximized) },
  undoTimeout: { name: 'undo_timeout', value: s => Number(s.undoTimeout) || 0 },
  afterRemove: { name: 'after_remove', value: s => afterRemove(s.afterRemove) },
  language: { name: 'language', value: s => s.language },
  hourFormat: { name: 'hour_format', value: s => s.hourFormat },
  dateFormat: { name: 'date_format', value: s => s.dateFormat },
  // Only 0 (Sunday) and 1 (Monday) exist; anything else, including the NaN
  // that ?? would let through, saves as the Monday default.
  weekStart: { name: 'week_start', value: s => (Number(s.weekStart) === 0 ? 0 : 1) },
  calendarEventDuration: { name: 'calendar_event_duration', value: s => calendarEventDuration(s.calendarEventDuration) },
  calendarDefaultView: { name: 'calendar_default_view', value: s => calendarDefaultView(s.calendarDefaultView) },
  calendarLastUsedView: { name: 'calendar_last_used_view', value: s => calendarLastUsedView(s.calendarLastUsedView) },
  defaultEventCalendar: { name: 'default_event_calendar', value: s => s.defaultEventCalendar },
  calendarDisplayZone: { name: 'calendar_display_zone', value: s => calendarDisplayZone(s.calendarDisplayZone) },
  sortOrder: { name: 'sort_order', value: s => s.sortOrder },
  messageSortCriteria: { name: 'message_sort_criteria', value: s => s.messageSortCriteria },
};

type ServerKey = keyof typeof SERVER_FIELDS;

const isServerKey = (key: string): key is ServerKey => key in SERVER_FIELDS;

/** `keys` of `state`, as `PUT /settings` takes them. */
function serverFields(state: SettingsState, keys: Iterable<ServerKey>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const key of keys) {
    const field = SERVER_FIELDS[key]!;
    if (field.ui) {
      const ui = (body.ui ??= {}) as Record<string, unknown>;
      ui[field.name] = field.value(state);
    } else {
      body[field.name] = field.value(state);
      if (key === 'signature' && typeof state.signature !== 'string') {
        body.signature_html = state.signature.html;
      }
    }
  }
  return body;
}

/** `key`'s value in the account's record as `GET /settings` gives it. */
function recordValue(record: Record<string, any>, key: ServerKey): unknown {
  if (key === 'signature') return signatureFrom(record);
  const field = SERVER_FIELDS[key]!;
  return field.ui ? record.ui?.[field.name] : record[field.name];
}

/** Settings are JSON by construction, so their JSON is their identity. */
function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * A change made in this browser that the server is not known to have taken.
 *
 * `base` is the setting's value in the account's record when the change was
 * made, which is what lets a later load tell "nobody else has touched this"
 * from "another browser has saved its own value since". It is missing when
 * the record had not been read.
 */
interface Unsaved {
  value: unknown;
  base?: unknown;
  /** A preceding write that may have landed without its answer reaching us. */
  previous?: unknown;
}

/** How long a save that failed waits before it is tried again, by attempt; the
 * last one repeats. A server that names its own wait (`Retry-After`) is
 * believed when it asks for longer. */
const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 300_000];

/** How a save ended: taken; refused, which the same request would be again;
 * worth another try, after the wait the server asked for if it named one; or
 * answered after its session ended, which is nobody's business now. */
type SaveOutcome = 'saved' | 'refused' | 'invalid-reply-to' | 'ended' | { retryAfterMs: number | null };

/** `Retry-After` in milliseconds: seconds, or a date. */
function retryAfterMs(response: Response): number | null {
  const header = response.headers.get('Retry-After');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(header);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

/** Not under the `alps_settings_` prefix, which is followed by a username. */
const unsavedKeyFor = (username: string) => `alps_unsaved_settings_${username}`;

function readUnsaved(username: string): Map<ServerKey, Unsaved> {
  const unsaved = new Map<ServerKey, Unsaved>();
  try {
    const stored = localStorage.getItem(unsavedKeyFor(username));
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [key, entry] of Object.entries(parsed)) {
        if (isServerKey(key) && entry && typeof entry === 'object' && 'value' in entry) {
          unsaved.set(key, entry as Unsaved);
        }
      }
    }
  } catch (e) {
    Logger.error('Failed to read unsaved settings', e);
  }
  return unsaved;
}

export class SettingsStore extends EventTarget {
  private state: SettingsState;
  private domainSettings = domainConfigured();
  // The shell waits for this account's first settings response only when
  // the deployment enables domain configuration.
  ready: Promise<void> = Promise.resolve();
  branding: { name?: string; logo?: string; favicon?: string; support_url?: string; accent_color?: string } = {};

  private setBranding(value: typeof this.branding = {}) {
    this.branding = value;
    document.querySelector('link[data-domain-icon]')?.remove();
    if (value.favicon) {
      const icon = document.createElement('link');
      icon.rel = 'icon';
      icon.dataset.domainIcon = '';
      icon.href = domainImage(value.favicon);
      document.head.append(icon);
    }
  }

  clearBranding() {
    this.setBranding();
    this.applyTheme();
    this.notify();
  }

  private initialFetchCompleted = false;
  /** The last read of the server record failed, so saving stays blocked until a
   * read succeeds; see _saveBackendSettings. */
  private settingsReadFailed = false;
  private rereadInFlight = false;
  /** Settings changed in this browser that the server has not yet taken. A read
   * of the record keeps these over the server's values, and a save sends them
   * and nothing else.
   *
   * Kept in localStorage as well ({@link unsavedKeyFor}), and a setting leaves
   * only when a save that carried its current value is answered. It lived in
   * memory alone, so a save that failed, or one cut off by closing the tab,
   * was lost on reload: the next read let the server's value win, and the
   * change was undone in the browser that made it. */
  private unsaved = new Map<ServerKey, Unsaved>();
  /** The account's record as last read, and as since saved, in this session. */
  private record: Record<string, any> | null = null;
  /** The retry of a save that failed, if one is waiting, and how many saves
   * have failed in a row; see {@link retryLater}. */
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  /**
   * Moves when a session ends and when another begins. Signing out and in
   * again does not reload the page, so a read of `/session` or `/settings`
   * still out at that moment answers into the next session: it put the
   * previous account's name, signature and reply-to into the next account's
   * settings and saved them under its name, or the previous username back
   * into the store. A read takes this before it asks, and applies its answer
   * only if it has not moved.
   */
  private epoch = 0;
  private announcedUser: string | null = activeUsername();
  private announcedClearSeq = sessionClearSeq;

  constructor() {
    super();
    this.state = this.loadSettings();
    this.applyTheme();

    // Watch for system theme changes if set to auto. Announced, as every
    // theme the store applies is: what paints itself in the theme outside the
    // app's stylesheet, a message's frame, follows only what it is told.
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (this.state.themeMode === 'auto') {
        this.applyTheme();
        this.notify();
      }
    });

    window.addEventListener('session-cleared', () => {
      this.beginEpoch();
      this.setBranding();
      this.announcedUser = null;
      this.initialFetchCompleted = false;
      this.settingsReadFailed = false;
      this.unsaved.clear();
      this.record = null;
      this.cancelRetry();
      this.failures = 0;
      this.state = this.loadSettings();
      this.applyTheme();
      this.notify();
    });

    window.addEventListener('user-logged-in', (e: Event) => {
      const username = (e as CustomEvent).detail?.username;
      this.beginEpoch();
      this.cancelRetry();
      this.failures = 0;
      this.setBranding();
      this.ready = this.initializeSession(username);
    });

    // The push service found push turned off since the settings were read
    // (see services/mail-push).
    window.addEventListener('mail-push-off', () => {
      if (this.state.pushNewMail) void this.updateSettings({ pushNewMail: false });
    });

    // Back online is the best moment there is to retry: whatever the back-off
    // had worked up to, its reason has probably just gone.
    window.addEventListener('online', () => {
      if (this.unsaved.size === 0 || !this.initialFetchCompleted) return;
      this.cancelRetry();
      void this._saveBackendSettings();
    });

    window.addEventListener('pagehide', this.flushSignature);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.ready = this.initializeSession();
  }

  private handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') this.flushSignature();
  };

  private beginEpoch() {
    this.epoch++;
    // The pending request still owns its slot, but none of its values
    // can serve as the previous write for a different session.
    this.saveInFlight?.clear();
    this.cancelSignatureTimer();
    this.signatureStatus = 'idle';
  }

  private async initializeSession(knownUsername?: string) {
    const epoch = this.epoch;
    this.initialFetchCompleted = false;
    this.record = null;

    if (knownUsername) {
      this.state.loginUsername = knownUsername;
      this.rememberActiveUser(knownUsername);
      const userSettings = this.loadSettings(knownUsername);
      this.state = { ...this.state, ...userSettings, loginUsername: knownUsername };
      this.adoptUnsaved(knownUsername);
      this.applyTheme();
      this.notify();
    }

    const isLoggedIn = document.cookie.split(';').some(c => c.trim().startsWith('alps_logged_in=1'))
      || !!this.state.loginUsername
      || !!activeUsername();
    const hasLoginToken = document.cookie.split(';').some(c => c.trim().startsWith('alps_has_login_token=1'));
    
    if (!isLoggedIn && !hasLoginToken) {
      await this._fetchBackendSettings();
      return;
    }

    if (!knownUsername) {
      try {
        const response = await fetch('/session');
        if (epoch !== this.epoch) return;
        if (response.ok) {
          const data = await response.json();
          if (epoch !== this.epoch) return;
          const username = data.Username || data.username;
          const address: string | undefined = data.Address || undefined;
          if (username) {
            this.state.loginUsername = username;
            this.rememberActiveUser(username);
            const userSettings = this.loadSettings(username);
            this.state = { ...this.state, ...userSettings, loginUsername: username, loginAddress: address };
            this.adoptUnsaved(username);
            this.applyTheme();
            this.notify();
          }
        }
      } catch (e) {
        Logger.error('Failed to fetch session username during initialization', e);
      }
    }

    await this._fetchBackendSettings();
    // The shell can open once the read settles. An outstanding edit or a
    // language save must not keep it waiting for a second round trip.
    if (epoch === this.epoch && this.initialFetchCompleted && this.unsaved.size > 0) {
      void this._saveBackendSettings();
    }
  }

  /**
   * Takes up what `username` left unsaved in this browser: a save that failed,
   * or a tab closed before one was answered. The read that follows decides
   * which of it still stands, and sends that.
   */
  private adoptUnsaved(username: string) {
    const stored = readUnsaved(username);
    if (stored.size === 0) return;
    const state = this.state as unknown as Record<string, unknown>;
    for (const [key, entry] of stored) {
      if (this.unsaved.has(key)) continue;
      this.unsaved.set(key, entry);
      state[key] = entry.value;
    }
    this.saveSettings();
  }

  /**
   * Writes the unsaved settings through to localStorage, minus `forgotten`.
   *
   * Read, changed and written rather than overwritten: another tab of the same
   * user keeps its own unsaved settings under the same key, and only that tab
   * may remove them.
   */
  private storeUnsaved(forgotten: ServerKey[] = []) {
    const username = this.state.loginUsername;
    if (!username) return;
    const stored = readUnsaved(username);
    for (const key of forgotten) stored.delete(key);
    for (const [key, entry] of this.unsaved) stored.set(key, entry);
    try {
      if (stored.size === 0) {
        localStorage.removeItem(unsavedKeyFor(username));
      } else {
        localStorage.setItem(unsavedKeyFor(username), JSON.stringify(Object.fromEntries(stored)));
      }
    } catch (e) {
      Logger.error('Failed to record unsaved settings', e);
    }
  }

  /** `key` has been changed here, and the server has yet to take it. A setting
   * already unsaved keeps its base: that is still the last value the record
   * was seen to hold. */
  private markUnsaved(key: ServerKey) {
    const value = this.state[key];
    const entry = this.unsaved.get(key);
    if (entry) {
      // If the tab goes away before the answer, either the old base or
      // the value in flight can legitimately be on the server next time.
      if (this.saveInFlight?.has(key)) entry.previous = this.saveInFlight.get(key);
      entry.value = value;
    } else if (this.record) {
      this.unsaved.set(key, { value, base: recordValue(this.record, key) ?? null });
    } else {
      this.unsaved.set(key, { value });
    }
  }

  /**
   * Drops the unsaved settings the account's record has moved past, and
   * re-bases the rest on it.
   *
   * An unsaved change can be seconds old (a reload after a failed save) or
   * weeks old (a laptop opened again), and this browser cannot tell which.
   * What it can tell is whether the record still holds the value the change
   * was made from. If it does, nobody has touched the setting since and the
   * change stands. If it holds anything else, another browser has saved that
   * setting since, unless it matches our preceding write. That write may
   * have landed just before this tab closed, with a newer edit still queued.
   */
  private yieldToRecord(record: Record<string, any>) {
    if (this.unsaved.size === 0) return;
    const superseded: ServerKey[] = [];
    for (const [key, entry] of this.unsaved) {
      const current = recordValue(record, key) ?? null;
      // Older versions recorded an omitted empty signature as null.
      const base = key === 'signature' ? entry.base ?? '' : entry.base;
      const ourWrite = 'previous' in entry && sameValue(current, entry.previous);
      if ('base' in entry && !sameValue(current, base) && !ourWrite) {
        superseded.push(key);
      } else {
        entry.base = current;
      }
    }
    for (const key of superseded) this.unsaved.delete(key);
    this.storeUnsaved(superseded);
  }

  private loadSettings(username?: string): SettingsState {
    const userKey = username ? `alps_settings_${username}` : null;
    const storedUser = userKey ? localStorage.getItem(userKey) : null;
    
    let userSettings: Partial<SettingsState> = {};
    if (storedUser) {
      try {
        userSettings = JSON.parse(storedUser);
      } catch (e) {
        Logger.error('Failed to parse user settings', e);
      }
    }

    const storedGlobal = localStorage.getItem('alps_settings');
    let globalSettings: Partial<SettingsState> = {};
    if (storedGlobal) {
      try {
        globalSettings = JSON.parse(storedGlobal);
      } catch (e) {
        Logger.error('Failed to parse global settings', e);
      }
    }

    // Merge default, global and user settings.
    // If username is specified, we inherit global settings (including language)
    // if the user doesn't have a user-specific value set yet.
    const mergedState: SettingsState = {
      ...DEFAULT_SETTINGS,
      themeMode: userSettings.themeMode ?? globalSettings.themeMode ?? DEFAULT_SETTINGS.themeMode,
      colorFamily: userSettings.colorFamily ?? globalSettings.colorFamily ?? DEFAULT_SETTINGS.colorFamily,
      layoutMode: userSettings.layoutMode ?? globalSettings.layoutMode ?? DEFAULT_SETTINGS.layoutMode,
      densityMode: userSettings.densityMode ?? globalSettings.densityMode ?? DEFAULT_SETTINGS.densityMode,
      enableThreading: userSettings.enableThreading ?? globalSettings.enableThreading ?? DEFAULT_SETTINGS.enableThreading,
      themeIframeContent: userSettings.themeIframeContent ?? globalSettings.themeIframeContent ?? DEFAULT_SETTINGS.themeIframeContent,
      showSenderAvatars: userSettings.showSenderAvatars ?? globalSettings.showSenderAvatars ?? DEFAULT_SETTINGS.showSenderAvatars,
      showMessagePreviews: userSettings.showMessagePreviews ?? globalSettings.showMessagePreviews ?? DEFAULT_SETTINGS.showMessagePreviews,
      keyboardShortcuts: userSettings.keyboardShortcuts ?? globalSettings.keyboardShortcuts ?? DEFAULT_SETTINGS.keyboardShortcuts,
      customMailboxOrder: userSettings.customMailboxOrder ?? globalSettings.customMailboxOrder ?? DEFAULT_SETTINGS.customMailboxOrder,
      language: userSettings.language ?? globalSettings.language ?? DEFAULT_SETTINGS.language,
      loginUsername: username,
      // Optional account data must also overwrite the previous user's value.
      loginAddress: userSettings.loginAddress
    };

    // Merge other user settings that might exist in userSettings
    if (storedUser) {
      Object.assign(mergedState, userSettings);
    }
    mergedState.calendarEventDuration = calendarEventDuration(mergedState.calendarEventDuration);
    mergedState.calendarDefaultView = calendarDefaultView(mergedState.calendarDefaultView);
    mergedState.calendarLastUsedView = calendarLastUsedView(mergedState.calendarLastUsedView);
    mergedState.calendarDisplayZone = calendarDisplayZone(mergedState.calendarDisplayZone);

    return mergedState;
  }

  private saveSettings(choices: Partial<SettingsState> = {}) {
    const username = this.state.loginUsername || activeUsername();
    if (username) {
      if (!this.state.loginUsername) {
        this.state.loginUsername = username;
      }
      // Save full settings to user-specific key
      localStorage.setItem(`alps_settings_${username}`, JSON.stringify(this.state));
      this.rememberActiveUser(username);
    }
    
    // A domain's values belong to the account, including after the first
    // save makes them indistinguishable from ordinary saved preferences.
    // Only choices made here may change what sign-in and other accounts see.
    const browser = this.domainSettings ? readUserSettings(null) : this.state;
    const globalSettings = {
      themeMode: choices.themeMode ?? browser.themeMode,
      colorFamily: choices.colorFamily ?? browser.colorFamily,
      language: choices.language ?? browser.language,
      layoutMode: choices.layoutMode ?? browser.layoutMode,
      densityMode: choices.densityMode ?? browser.densityMode,
      enableThreading: choices.enableThreading ?? browser.enableThreading,
      themeIframeContent: this.state.themeIframeContent,
      showSenderAvatars: this.state.showSenderAvatars,
      showMessagePreviews: this.state.showMessagePreviews,
      keyboardShortcuts: this.state.keyboardShortcuts
    };
    localStorage.setItem('alps_settings', JSON.stringify(globalSettings));
  }

  private notify() {
    this.dispatchEvent(new CustomEvent('change'));
  }

  getState(): SettingsState {
    return this.state;
  }

  /**
   * Whether this session has read the account's record. Until it has, the
   * state is this browser's copy, and a change worked out from it is saved
   * over the account's values when the record arrives.
   */
  get recordRead(): boolean {
    return this.initialFetchCompleted;
  }

  signatureStatus: 'idle' | 'saving' | 'saved' | 'failed' = 'idle';
  private signatureTimer: ReturnType<typeof setTimeout> | null = null;

  private cancelSignatureTimer() {
    if (this.signatureTimer !== null) clearTimeout(this.signatureTimer);
    this.signatureTimer = null;
  }

  /** Persist each edit synchronously. Only the network write waits for a
   * pause or blur. A new document can recover even if pagehide never runs. */
  editSignature(signature: Signature) {
    if (sameValue(signature, this.state.signature)) return;
    this.state = { ...this.state, signature };
    this.saveSettings();
    this.markUnsaved('signature');
    this.storeUnsaved();
    this.cancelSignatureTimer();
    this.signatureTimer = setTimeout(this.flushSignature, 500);
    this.signatureStatus = 'saving';
    // Other pages need not render again on each keystroke.
    this.dispatchEvent(new Event('signature-change'));
  }

  flushSignature = () => {
    if (this.signatureTimer === null) return;
    this.cancelSignatureTimer();
    void this._saveBackendSettings();
  };

  async updateSettings(updates: Partial<SettingsState>) {
    const oldUsername = this.state.loginUsername;
    const newUsername = updates.loginUsername;
    
    // Username changed or set: the change applies over that user's record.
    const before = newUsername !== undefined && newUsername !== oldUsername
      ? (oldUsername === undefined
          ? { ...this.loadSettings(newUsername), ...this.state }
          : this.loadSettings(newUsername))
      : this.state;
    this.state = { ...before, ...updates };

    this.saveSettings(updates);

    if (updates.themeMode !== undefined || updates.colorFamily !== undefined) {
      this.applyTheme();
    }
    
    this.notify();

    // Only what the server keeps, and only what this call changed: a control
    // that sets the value it already shows has nothing to say to the server.
    const changed = Object.keys(updates).filter(
      (key): key is ServerKey => isServerKey(key)
        && JSON.stringify(before[key]) !== JSON.stringify(this.state[key]),
    );
    if (changed.length > 0) {
      for (const key of changed) this.markUnsaved(key);
      this.storeUnsaved();
      return this._saveBackendSettings();
    }
  }

  private async _fetchBackendSettings() {
    const isLoggedIn = document.cookie.split(';').some(c => c.trim().startsWith('alps_logged_in=1'))
      || !!this.state.loginUsername
      || !!activeUsername();
    const hasLoginToken = document.cookie.split(';').some(c => c.trim().startsWith('alps_has_login_token=1'));
    
    if (!isLoggedIn && !hasLoginToken) {
      if (!window.location.hash.startsWith('#/login')) {
        window.dispatchEvent(new CustomEvent('auth-error'));
      }
      this.initialFetchCompleted = true;
      return;
    }

    const epoch = this.epoch;
    let needLanguage = false;
    let readOk = false;

    try {
      const response = await fetch('/settings');
      // Ahead of the 401 too: the previous session's refusal is no reason to
      // send the next one to the sign-in page.
      if (epoch !== this.epoch) return;
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent('auth-error'));
        return;
      }
      if (response.ok) {
        const data = await response.json();
        if (epoch !== this.epoch) return;
        readOk = true;
        const updates: Partial<SettingsState> = {};
        
        if (data.MaxAttachmentMiB !== undefined) {
          updates.maxAttachmentMiB = data.MaxAttachmentMiB;
        }
        if (Number.isInteger(data.MaxIdentities) && data.MaxIdentities > 0) {
          updates.maxIdentities = data.MaxIdentities;
        }

        updates.allowCustomFrom = data.AllowCustomFrom === true;
        if (data.HasThreadCapability !== undefined) {
          updates.hasThreadCapability = data.HasThreadCapability;
          if (data.HasThreadCapability === false) {
            updates.enableThreading = false;
          }
        }

        if (data.HasESearchCapability !== undefined) {
          updates.hasESearchCapability = data.HasESearchCapability;
        }

        if (data.PushNewMail !== undefined) {
          updates.pushNewMail = data.PushNewMail === true;
        }

        if (data.Version !== undefined) {
          updates.serverVersion = typeof data.Version === 'string' ? data.Version : '';
        }

        if (data && data.Settings) {
          this.setBranding(data.Branding);
          // null for a saved record or disabled defaults, {} when no field
          // was supplied. Neither an omitted theme nor a failed request
          // should override a browser choice with the server's fallback.
          const inherited = data.DomainDefaults;
          if (inherited) this.domainSettings = true;
          const s = data.Settings;
          updates.calendarOrder = Array.isArray(s.ui?.calendarOrder)
            ? s.ui.calendarOrder.filter((path: unknown): path is string => typeof path === 'string')
            : [];
          
          if (s.ui) {
            const ui = s.ui;
            if (ui.themeMode && (inherited?.mode || ui.themeMode !== 'auto' || !this.state.themeMode || this.state.themeMode === 'auto')) {
              updates.themeMode = ui.themeMode as ThemeMode;
            }
            if (ui.colorFamily && (inherited?.theme || ui.colorFamily !== 'default' || !this.state.colorFamily || this.state.colorFamily === 'default')) {
              updates.colorFamily = ui.colorFamily;
            }
            if (ui.layoutMode) updates.layoutMode = ui.layoutMode as LayoutMode;
            if (ui.densityMode) updates.densityMode = ui.densityMode as DensityMode;
            if (ui.sidebarCollapsed !== undefined) updates.sidebarCollapsed = ui.sidebarCollapsed;
            if (ui.enableThreading !== undefined && data.HasThreadCapability !== false) {
              updates.enableThreading = ui.enableThreading;
            }
            if (ui.themeIframeContent !== undefined) updates.themeIframeContent = ui.themeIframeContent;
            if (ui.showSenderAvatars !== undefined) updates.showSenderAvatars = ui.showSenderAvatars;
            if (ui.showMessagePreviews !== undefined) updates.showMessagePreviews = ui.showMessagePreviews;
            if (ui.keyboardShortcuts !== undefined) updates.keyboardShortcuts = ui.keyboardShortcuts;
            if (ui.customMailboxOrder !== undefined) updates.customMailboxOrder = ui.customMailboxOrder;
            // Missing is empty: the server leaves an empty list out of the
            // record, and this browser's copy is older than the record.
            updates.unsubscribedFolders = Array.isArray(ui.unsubscribedFolders)
              ? ui.unsubscribedFolders.filter((name: unknown): name is string => typeof name === 'string')
              : [];
          }
          const hiddenCalendars = s.ui?.hiddenCalendars;
          updates.hiddenCalendars = Array.isArray(hiddenCalendars)
            ? hiddenCalendars.filter((path: unknown): path is string => typeof path === 'string')
            : [];

          if (s.check_mail_interval !== undefined && s.check_mail_interval !== 0) updates.checkMailInterval = s.check_mail_interval;
          if (s.auto_logout !== undefined) updates.autoLogout = s.auto_logout;
          if (s.desktop_notifications !== undefined) updates.desktopNotifications = s.desktop_notifications;
          if (s.sound_notifications !== undefined) updates.soundNotifications = s.sound_notifications;
          if (s.from !== undefined) updates.name = s.from;
          // The server omits cleared signatures. Replace any cached copy.
          updates.signature = signatureFrom(s);
          if (s.reply_to !== undefined) updates.replyTo = s.reply_to;
          if (s.bcc_myself !== undefined) updates.bccMyself = s.bcc_myself;
          // Left out by the server when off, as composeMaximized is.
          updates.replyFromReceived = Boolean(s.reply_from_received);
          // Missing is empty, as the folders unsubscribed here are.
          updates.identities = identitiesFrom(s.identities);
          if (s.messages_per_page !== undefined && s.messages_per_page !== 0) updates.messagesPerPage = s.messages_per_page;
          if (s.preferred_view !== undefined && s.preferred_view !== "") updates.preferredView = s.preferred_view;
          if (s.mark_read_timeout !== undefined) updates.markReadTimeout = s.mark_read_timeout;
          if (s.show_remote_content !== undefined && s.show_remote_content !== "") updates.showRemoteContent = s.show_remote_content;
          if (s.compose_format !== undefined && s.compose_format !== "") updates.composeFormat = s.compose_format;
          // Left out by the server when off, and off is what another browser may have just chosen.
          updates.composeMaximized = Boolean(s.compose_maximized);
          if (s.undo_timeout !== undefined) updates.undoTimeout = s.undo_timeout;
          updates.afterRemove = afterRemove(s.after_remove);
          if (s.language !== undefined && s.language !== "") updates.language = s.language;
          if (s.hour_format !== undefined && s.hour_format !== "") updates.hourFormat = s.hour_format;
          if (s.date_format !== undefined && s.date_format !== "") updates.dateFormat = s.date_format;
          if (s.week_start !== undefined) updates.weekStart = Number(s.week_start) === 0 ? 0 : 1;
          updates.calendarEventDuration = calendarEventDuration(s.calendar_event_duration);
          updates.calendarDefaultView = calendarDefaultView(s.calendar_default_view);
          updates.calendarLastUsedView = calendarLastUsedView(s.calendar_last_used_view);
          updates.defaultEventCalendar = typeof s.default_event_calendar === 'string' ? s.default_event_calendar : '';
          updates.calendarDisplayZone = calendarDisplayZone(s.calendar_display_zone);
          if (s.sort_order !== undefined && s.sort_order !== "") updates.sortOrder = s.sort_order;
          if (s.message_sort_criteria !== undefined && s.message_sort_criteria !== "") updates.messageSortCriteria = s.message_sort_criteria;
          
          // An account that has never saved a language gets the one chosen
          // in this browser, so that another browser signs in to it in the
          // same language. Only the language: this used to save the whole
          // record, so a read that came back short put this browser's
          // settings over the account's. A browser that has chosen none
          // shows its own language, and so does every other browser the
          // account signs in on: there is nothing to save, and the account
          // stays `auto`.
          if (!inherited && !s.language && this.state.language && this.state.language !== 'auto') {
            needLanguage = true;
          }

          // What was changed here and not yet saved wins over the server's copy
          // of those keys, unless the server's copy has moved since; everything
          // else is the server's.
          this.record = s;
          this.yieldToRecord(s);
          for (const key of this.unsaved.keys()) {
            delete (updates as Record<string, unknown>)[key];
          }

          if (Object.keys(updates).length > 0) {
            const currentUsername = this.state.loginUsername || activeUsername();
            this.state = { ...this.state, ...updates };
            if (currentUsername && !this.state.loginUsername) {
              this.state.loginUsername = currentUsername;
            }
            this.saveSettings();
            this.applyTheme();
            // Consumers see the authoritative record with this change.
            this.initialFetchCompleted = true;
            this.notify();
          }
        }
      }
    } catch (e) {
      Logger.error('Failed to fetch backend settings', e);
    } finally {
      // Only a record actually READ unblocks saving: a change made before it is
      // kept here, and is saved over the server's values once they are in. A
      // read for an ended session says nothing about the current one's record.
      if (epoch === this.epoch) {
        this.initialFetchCompleted = readOk;
        this.settingsReadFailed = !readOk;
      }
    }
    if (epoch !== this.epoch) return;

    // Read with the settings, so that it is in when the first message opens.
    if (readOk && this.state.showRemoteContent === 'trusted') {
      trustedSendersStore.load().catch(e => Logger.error('Failed to read the trusted senders', e));
    }

    if (needLanguage && !this.unsaved.has('language')) {
      this.markUnsaved('language');
      this.storeUnsaved();
    }
  }

  /**
   * Sends the unsaved settings, one request at a time, ending on the latest
   * values.
   *
   * `updateSettings` calls this on EVERY change. Toggling quickly, or dragging a
   * slider, used to put several writes in flight at once, and the last response
   * is not necessarily the last request, so the server could settle on an older
   * value than the one on screen.
   *
   * A change arriving mid-flight sets `savePending` rather than racing, and the
   * trailing save reads the values when it runs, so intermediate values are
   * coalesced away. A setting stays unsaved until a save that carried its
   * current value is answered, so a save that fails leaves its settings for
   * the next one, and so does a reload. The next one is not left to the next
   * change, which may never come: a save that failed is tried again by
   * itself ({@link retryLater}).
   */
  private saveInFlight: Map<ServerKey, unknown> | null = null;
  private savePending = false;

  private async _saveBackendSettings() {
    if (!this.initialFetchCompleted) {
      // Nothing is sent before the record has been read: the read would put the
      // server's values over the ones on screen, and a server that could not
      // answer it will hardly take a write. If that read failed, a change is the
      // moment to try it again. Only save what survives the fresh read.
      if (!this.settingsReadFailed || this.rereadInFlight) return;
      const epoch = this.epoch;
      this.rereadInFlight = true;
      try {
        await this._fetchBackendSettings();
      } finally {
        this.rereadInFlight = false;
      }
      if (epoch !== this.epoch) return;
      if (!this.initialFetchCompleted) {
        if (this.unsaved.has('signature')) {
          this.signatureStatus = 'failed';
          this.dispatchEvent(new Event('signature-change'));
        }
        this.reportSaveFailure();
        return;
      }
    }
    if (this.saveInFlight) {
      this.savePending = true;
      return;
    }
    const keys = [...this.unsaved.keys()];
    if (keys.length === 0) return;
    const epoch = this.epoch;
    const body = serverFields(this.state, keys);
    const sent = new Map(keys.map(key => [key, this.state[key]]));
    this.saveInFlight = sent;
    if (sent.has('signature')) {
      this.cancelSignatureTimer();
      this.signatureStatus = 'saving';
      this.dispatchEvent(new Event('signature-change'));
    }
    try {
      const outcome = await this._putBackendSettings(body, epoch);
      // An answer for a session that has ended is not this one's to act on.
      if (outcome === 'ended' || epoch !== this.epoch) return;
      if (outcome === 'saved') {
        this.failures = 0;
        this.cancelRetry();
        this.noteSaved(body);
      } else if (typeof outcome === 'object') {
        // Said once for a run of failures, not once for every retry of it.
        if (this.failures === 0) this.reportSaveFailure();
        if (sent.has('signature')) {
          this.signatureStatus = 'failed';
          this.dispatchEvent(new Event('signature-change'));
        }
        this.retryLater(outcome.retryAfterMs);
        return;
      } else {
        this.reportSaveFailure(outcome === 'invalid-reply-to' ? 'settings.identity.identityInvalid' : 'settings.saveFailed');
        if (outcome === 'invalid-reply-to' && this.state.replyTo === sent.get('replyTo')) {
          this.state = { ...this.state, replyTo: this.record?.reply_to ?? '' };
          this.saveSettings();
          this.notify();
        }
      }
      // Taken, or refused outright, which the same values would be again.
      // A refused setting kept unsaved went with every later save and had it
      // refused too, and, now that unsaved settings outlive a reload, with
      // every load as well.
      const settled: ServerKey[] = [];
      for (const key of keys) {
        const entry = this.unsaved.get(key);
        if (!entry) continue;
        if (outcome === 'invalid-reply-to') {
          if (key !== 'replyTo') { this.savePending = true; continue; }
          if (this.state.replyTo === (this.record?.reply_to ?? '')) { settled.push(key); continue; }
        }
        if (sameValue(this.state[key], sent.get(key))) {
          settled.push(key);
        } else if (outcome === 'saved' && this.record) {
          // Changed again while the save was out: the value it carried is
          // now the record's, and the one the newer change is made from.
          entry.base = recordValue(this.record, key) ?? null;
          delete entry.previous;
        }
      }
      for (const key of settled) this.unsaved.delete(key);
      this.storeUnsaved(settled);
      if (settled.includes('signature')) {
        this.signatureStatus = outcome === 'saved' ? 'saved' : 'failed';
        if (outcome !== 'saved') {
          this.state = { ...this.state, signature: signatureFrom(this.record ?? {}) };
          this.saveSettings();
        }
        this.notify();
      }
      // Said once the server has the values, for what reads them there rather
      // than here: a mail listing is threaded and paged by the account's
      // record (mailbox-page).
      if (outcome === 'saved') {
        this.dispatchEvent(new CustomEvent('saved', { detail: { keys } }));
      }
    } finally {
      this.saveInFlight = null;
      if (this.savePending) {
        this.savePending = false;
        void this._saveBackendSettings();
      }
    }
  }

  /**
   * Tries a failed save again, later and by itself.
   *
   * The change is on screen already, and nothing tells the user it is not on
   * the server, so nothing should depend on their happening to change another
   * setting. Backed off, because the usual reason is a server or a network
   * that is down.
   */
  private retryLater(retryAfterMs: number | null) {
    this.cancelRetry();
    if (this.unsaved.size === 0) return;
    const backoff = RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length - 1)];
    this.failures++;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this._saveBackendSettings();
    }, Math.max(backoff, retryAfterMs ?? 0));
  }

  private cancelRetry() {
    if (!this.retryTimer) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  /** What a save put in the account's record, which is now the value a change
   * to those settings is made from. */
  private noteSaved(body: Record<string, any>) {
    if (!this.record) return;
    if ('signature' in body) delete this.record.signature_html;
    for (const [name, value] of Object.entries(body)) {
      if (name === 'ui') {
        this.record.ui = { ...(this.record.ui ?? {}), ...value };
      } else {
        this.record[name] = value;
      }
    }
  }

  /** How the save ended; see {@link SaveOutcome}. */
  private async _putBackendSettings(body: Record<string, unknown>, epoch: number): Promise<SaveOutcome> {
    try {
      const response = await fetch('/settings', {
        method: 'PUT',
        // Keepalive has a small shared body budget. A combined settings
        // patch can exceed it, so only use it for a signature on its own.
        keepalive: 'signature' in body && Object.keys(body).every(k => k === 'signature' || k === 'signature_html'),
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body)
      });
      if (epoch !== this.epoch) return 'ended';
      
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent('auth-error'));
        return 'ended';
      }

      // `response.ok` was never consulted. A 400, a 413 or a 500 passed through
      // here in silence, so a setting the server refused stayed switched on in
      // the UI — local state and localStorage having been written first — until
      // the next sign-in somewhere else handed back the old value with no
      // explanation. The one write in this app the user watches most closely
      // was also the only one that could fail without saying so.
      if (!response.ok) {
        Logger.error('Failed to save backend settings', response.status);
        if (response.status === 400 && Object.hasOwn(body, 'reply_to')) {
          const error = await response.json().catch(() => ({}));
          if (error.error === 'invalid_reply_to') return 'invalid-reply-to';
        }
        // Worth another try: a server in trouble, a timeout, a rate limit. Not
        // worth one: a refusal of these values, too large or malformed, which
        // the same request would get again.
        const transient = response.status >= 500 || response.status === 408 || response.status === 429;
        return transient ? { retryAfterMs: retryAfterMs(response) } : 'refused';
      }
      return 'saved';
    } catch (e) {
      // No answer at all: offline, or the connection dropped.
      Logger.error('Failed to save backend settings', e);
      return epoch === this.epoch ? { retryAfterMs: null } : 'ended';
    }
  }

  /** Announced on the window rather than returned, because `updateSettings` is
   * called from a dozen controls that do not await it. */
  private reportSaveFailure(key = 'settings.saveFailed') {
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: {
        message: this.translate(key, key === 'settings.identity.identityInvalid' ? 'Enter an email address, like name@example.com.' : 'Could not save that setting — it may not survive signing out'),
        type: 'error',
        duration: 6000
      }
    }));
  }

  /**
   * The I18nStore, handed in by app-root at boot.
   *
   * alps provides stores through Lit context, which a store that is not a
   * component cannot consume — the same constraint that made
   * `attachment-utils` take its refusal string as a parameter. An explicit
   * setter is the honest version: no module-level singleton, and the fallback
   * below is a real fallback rather than the only path.
   */
  private i18n: { t(key: string): string } | null = null;

  setI18n(store: { t(key: string): string }) {
    this.i18n = store;
  }

  private translate(key: string, fallback: string): string {
    return this.i18n?.t(key) || fallback;
  }

  private applyTheme() {
    let isDark = false;
    if (this.state.themeMode === 'dark') {
      isDark = true;
    } else if (this.state.themeMode === 'auto') {
      isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    if (isDark) {
      document.body.classList.add('theme-dark');
    } else {
      document.body.classList.remove('theme-dark');
    }
    // What the browser draws itself — form controls, date pickers, scrollbars,
    // the canvas — follows `color-scheme`, not the theme's colours. Set on the
    // root, it reaches every shadow root, and `light-dark()` follows it.
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';

    // Apply color family theme variables
    const theme = THEME_BUNDLES[`${themeFamily(this.state.colorFamily)}-${isDark ? 'dark' : 'light'}`];

    if (theme) {
      // Clear what the last theme set first: a token one theme sets and the
      // next leaves out would otherwise stay, a Migadu font in Nord.
      const root = document.documentElement.style;
      for (const name of this.themeProperties) root.removeProperty(name);
      const values: Record<string, string> = { ...theme.colors, ...theme.tokens };
      if (this.branding.accent_color) {
        const accent = this.branding.accent_color;
        values['accent-color'] = accent;
        values['accent-fill'] = accent;
        values['accent-hover'] = isDark
          ? `color-mix(in oklab, ${accent}, white 18%)`
          : `color-mix(in oklab, ${accent}, black 14%)`;
        values['accent-fill-hover'] = values['accent-hover'];
        values['accent-light'] = isDark
          ? `color-mix(in oklab, ${accent} 24%, ${theme.colors['bg-primary']})`
          : `color-mix(in oklab, ${accent} 14%, ${theme.colors['bg-primary']})`;
      }
      this.themeProperties = Object.keys(values).map(key => `--${key}`);
      for (const [key, value] of Object.entries(values)) {
        root.setProperty(`--${key}`, value);
      }
      setIconSet(theme.icons ?? 'default');
    }
  }

  private themeProperties: string[] = [];

  // The login belongs to this tab's session. Pass it directly to the
  // composer even if storage is full or another tab already wrote it.
  private rememberActiveUser(username: string) {
    try {
      if (localStorage.getItem(ACTIVE_USER_KEY) !== username) {
        localStorage.setItem(ACTIVE_USER_KEY, username);
      }
    } catch (e) {
      Logger.error('Failed to record the active user', e);
    }
    if (this.announcedUser === username && this.announcedClearSeq === sessionClearSeq) return;
    this.announcedUser = username;
    this.announcedClearSeq = sessionClearSeq;
    window.dispatchEvent(new CustomEvent('alps-active-user-changed', { detail: { username } }));
  }
}

export const settingsContext = createContext<SettingsStore>('settings-store');

export function activeUsername(): string | null {
  try {
    return localStorage.getItem(ACTIVE_USER_KEY);
  } catch {
    return null;
  }
}

/**
 * The user's own email address: the one the server gave, or the login until
 * it has. A login can be a bare user name, and "BCC myself" or telling the
 * user's own address apart in a reply needs the address it stands for.
 */
export function ownAddress(state: Partial<Pick<SettingsState, 'loginAddress' | 'loginUsername'>> | null | undefined): string {
  return state?.loginAddress || state?.loginUsername || '';
}

/**
 * Whether the server knows no address for the login: it gave the login, a
 * bare user name, as the address. Until it has given one, nothing says that
 * the login does not stand for an address.
 */
export function lacksAddress(state: Partial<Pick<SettingsState, 'loginAddress'>> | null | undefined): boolean {
  return !!state?.loginAddress && !state.loginAddress.includes('@');
}

/**
 * The saved address that stands in for the account where it has none of its
 * own: the first one. Nothing can be sent from the login itself.
 */
export function standInSender(state: Partial<Pick<SettingsState, 'loginAddress' | 'identities'>> | null | undefined): Identity | null {
  return lacksAddress(state) ? state?.identities?.[0] ?? null : null;
}

/**
 * The saved addresses other than the account's own. One saved while the
 * account had none is its own once the server completes the login to it, and
 * the server refuses a list that holds that address.
 */
export function otherSenders(state: Partial<Pick<SettingsState, 'loginAddress' | 'loginUsername' | 'identities'>> | null | undefined): Identity[] {
  const own = ownAddress(state);
  return (state?.identities ?? []).filter(identity => !sameAddress(identity.address, own));
}

/**
 * The settings that actually apply right now.
 *
 * Callers outside this module used to hand-parse `localStorage['alps_settings']`
 * for fields like `signature`, `composeFormat`, `bccMyself` and `replyTo` — and
 * that key has held only the seven theme/layout values of `globalSettings`
 * since settings were split per user. Every one of those reads resolved to
 * `undefined` and fell back to a default, so four settings the UI offers, the
 * backend stores and this store loads had no effect whatsoever.
 *
 * Reads the per-user record first and falls back to the global one, which is
 * still the right answer before anyone has signed in.
 */
export function readUserSettings(username = activeUsername()): Partial<SettingsState> {
  const global = (() => {
    try {
      const raw = localStorage.getItem('alps_settings');
      return raw ? (JSON.parse(raw) as Partial<SettingsState>) : {};
    } catch {
      return {};
    }
  })();

  if (!username) return global;

  try {
    const raw = localStorage.getItem(`alps_settings_${username}`);
    if (!raw) return global;
    return { ...global, ...(JSON.parse(raw) as Partial<SettingsState>) };
  } catch {
    return global;
  }
}

// clearSessionSettings resets cached per-account settings to defaults (preserving
// cross-account UI preferences). By default it also clears the client-side auth
// detection cookies, which is what logout / session-expiry callers want. Account
// switching must pass clearAuthCookies=false: the switch response already installed
// a valid session for the new account, and deleting alps_logged_in / alps_has_login_token
// here would make the reloaded SPA believe it is logged out and bounce to #/login.
export function clearSessionSettings(clearAuthCookies: boolean = true) {
  sessionClearSeq++;
  document.querySelector('link[data-domain-icon]')?.remove();
  const stored = localStorage.getItem('alps_settings');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      const preserved: Partial<SettingsState> = {};
      
      if (parsed.themeMode) preserved.themeMode = parsed.themeMode;
      if (parsed.colorFamily) preserved.colorFamily = parsed.colorFamily;
      if (parsed.language) preserved.language = parsed.language;
      if (parsed.layoutMode) preserved.layoutMode = parsed.layoutMode;
      if (parsed.densityMode) preserved.densityMode = parsed.densityMode;
      if (parsed.enableThreading !== undefined) preserved.enableThreading = parsed.enableThreading;
      if (parsed.themeIframeContent !== undefined) preserved.themeIframeContent = parsed.themeIframeContent;
      if (parsed.showSenderAvatars !== undefined) preserved.showSenderAvatars = parsed.showSenderAvatars;
      if (parsed.showMessagePreviews !== undefined) preserved.showMessagePreviews = parsed.showMessagePreviews;
      if (parsed.keyboardShortcuts !== undefined) preserved.keyboardShortcuts = parsed.keyboardShortcuts;
      
      localStorage.setItem('alps_settings', JSON.stringify(preserved));
    } catch (e) {
      Logger.error('Failed to clear and preserve global settings', e);
      localStorage.removeItem('alps_settings');
    }
  }

  // The per-user record and the pointer to it go with the session. Leaving them
  // meant the next person to use this browser had the previous user's address
  // and preferences sitting in storage — and, before the compose store was
  // scoped, their unsent drafts alongside. So do the changes the server never
  // took: they are the same record's.
  try {
    const username = localStorage.getItem(ACTIVE_USER_KEY);
    if (username) localStorage.removeItem(`alps_settings_${username}`);
    if (username) localStorage.removeItem(unsavedKeyFor(username));
    // What the shell remembers of the account's DAV connections: see app-root.
    if (username) localStorage.removeItem(`alps_dav_active:${username}`);
    localStorage.removeItem(ACTIVE_USER_KEY);
  } catch (e) {
    Logger.error('Failed to clear the per-user settings record', e);
  }

  if (!clearAuthCookies) {
    return;
  }

  // Clear client-side authentication cookies to avoid loop requests on session expiry/restart
  const cookieSuffix = '; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict' + (window.location.protocol === 'https:' ? '; Secure' : '');
  document.cookie = 'alps_logged_in=' + cookieSuffix;
  document.cookie = 'alps_has_login_token=' + cookieSuffix;
}
