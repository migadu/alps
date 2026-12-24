import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { formatDateList, formatSize, getMailboxLabel, renderIcon, bimiAvatarUrlFor, mayShowBimiLogo } from '../utils/ui';
import { FLAG_SEEN, FLAG_FLAGGED, FLAG_ANSWERED, FLAG_FORWARDED, getMessageTags } from '../utils/flags';
import { messageSync } from '../services/message-sync';
import { mailboxOperations } from '../services/mailbox-operations';
import { fetchAuthVerdicts, VERDICT_BATCH, type AuthVerdict } from '../services/auth-verdicts';
import { fetchPreviews, PREVIEW_BATCH } from '../services/message-previews';
import { fetchWithTimeout, foregroundSettled } from '../utils/fetch-utils';
import { addressKey } from '../utils/identities';
import { mailboxOf, messageKey } from '../utils/message-key';
import { addressText, addressWarning, displayAddress, mixedScriptStyles } from '../utils/address-display';
import { ALL_MAILBOXES, encodeMailboxPath, specialMailboxName } from '../utils/folders';
import { MESSAGE_DRAG_TYPE, type MessageDrag } from '../utils/message-drag';
import { consume } from '@lit/context';
import { ownAddress, settingsContext, SettingsStore } from '../store/settings-store';
import { i18nContext, I18nStore } from '../store/i18n-store';
import './alps-avatar';
import './alps-tag';
import './alps-pagination';
import './alps-icon-btn';
import './alps-toolbar';
import './alps-banner';
import './ui-confirm';
import './alps-loader';
import { repeat } from 'lit/directives/repeat.js';
import { motionStyles, scrollOptions } from '../utils/motion';
import { checkboxStyles } from '../utils/checkbox-styles';

/** The filter bar's own toggles, which narrow a FOLDER rather than search it. */
const FILTER_TOGGLES = new Set(['is:starred', 'is:unread']);

/** How many sender verdicts the list keeps across folder switches; a switch
 * past it starts over. */
const MAX_KEPT_VERDICTS = 5000;

/**
 * Moves whenever the account signed in may have changed, and the list's
 * verdicts with it: they are keyed by mailbox and UID and no account, and
 * INBOX and UID 1 are in every account. On `user-logged-in` as well as on
 * `session-cleared`: a switch to a linked account that asks for its second
 * factor ends nothing, and the sign-in its "Back to Login" leads to comes
 * back to the same mail page. That page is off the document meanwhile, so the
 * list could not hear either event itself.
 */
let signIns = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('session-cleared', () => {
    signIns++;
  });
  window.addEventListener('user-logged-in', () => {
    signIns++;
  });
}

@customElement('alps-message-list')
export class MessageList extends LitElement {
  @consume({ context: settingsContext })
  settingsStore!: SettingsStore;

  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @property({ type: Array }) messages: any[] = [];
  @property({ type: String }) currentMailbox = '';
  /** The folder list, which says what a folder is called: see `getMailboxLabel`. */
  @property({ type: Array }) mailboxes: any[] = [];
  // Special-use role of the current mailbox ('drafts'|'sent'|...), resolved by the
  // parent from IMAP attributes so Gmail's "[Gmail]/Sent Mail" etc. are recognized.
  @property({ type: String }) currentMailboxRole = '';
  /**
   * The folder the ROWS were read from. It trails `currentMailbox` while a
   * folder switch loads: the previous folder's rows stay up, dimmed, until
   * the new listing replaces them, and each is drawn by the rules of the
   * folder it came from. '' is the folder on screen.
   */
  @property({ type: String }) listedMailbox = '';
  /** The accepted listing's UID epoch: the same UID may name another message after it changes. */
  @property({ type: Number }) listedUIDValidity = 0;
  /** `listedMailbox`'s role, resolved by the parent as `currentMailboxRole` is. */
  @property({ type: String }) listedMailboxRole = '';
  @property({ type: Boolean }) loading = false;
  @property({ type: Object }) selectedMessage: any = null;
  @property({ type: String }) layoutMode = 'vertical';
  @property({ type: Boolean }) isMobile = false;
  @property({ type: Boolean }) sidebarCollapsed = false;
  @property({ type: Number }) currentPage = 0;
  /** The page the rows came from, which is what the pager counts from —
   * `currentPage` has already moved to the one being fetched. */
  @property({ type: Number }) listedPage = 0;
  @property({ type: Number }) totalMessages = 0;
  @property({ type: Number }) messagesPerPage = 50;
  @property({ type: String }) filterQuery = '';
  @property({ type: String }) sortOrder = 'desc';

  @property({ type: String }) densityMode: 'loose' | 'normal' | 'compact' | 'ultra-compact' = 'compact';
  /** Off, rows draw no avatars, and no verdicts are asked for: a verdict only picks an avatar's logo. */
  @property({ type: Boolean }) showSenderAvatars = true;
  /** Off, rows draw no previews, and the ones a listing left pending are not asked for. */
  @property({ type: Boolean }) showMessagePreviews = true;

  /**
   * The checked messages, by {@link messageKey}. A search across every folder
   * lists messages from several, and two of its rows can carry the same UID.
   */
  @property({ type: Object }) selectedMessages = new Set<string>();
  /**
   * Every message the folder holds that the listing's query matches is
   * selected, not only the rows on this page. The page owns what that means;
   * the list says so, and offers the way in and the way out.
   */
  @property({ type: Boolean }) selectAllMatching = false;
  /** How many messages that is, the rows the user unchecked already taken off. */
  @property({ type: Number }) matchingCount = 0;
  @property({ type: Boolean }) syncing = false;
  /** The last listing failed: say so, rather than claim the folder is empty. */
  @property({ type: Boolean }) loadFailed = false;
  /** It failed because the mail server is limiting searches, which is said instead. */
  @property({ type: Boolean }) loadLimited = false;
  @state() private isSpinning = false;
  @state() private isScrolled = false;
  @state() private isAtBottom = false;
  /** How far the rows were scrolled, for when the list is put back in the
   * document (see connectedCallback). */
  private scrolledTo = 0;
  private selectionScrollTimer: ReturnType<typeof setTimeout> | null = null;
  @state() private focusedIndex = -1;
  @state() private showEmptyConfirm = false;
  /**
   * An empty is in flight.
   *
   * Emptying a folder can take minutes (see `mailboxOperations.emptyMailbox`),
   * and for all that time the only sign of it was an info toast that scrolls
   * away. The control that started it says so instead — it spins, and it
   * refuses a second press, which is the press that sends a second full
   * SELECT/STORE/EXPUNGE over a folder already being emptied.
   */
  @state() private emptying = false;
  @state() private expandedThreads = new Set<string>();
  /**
   * What the list shows of an expanded thread's older messages that its page
   * does not carry, by key. A threaded listing gives them with their flags and
   * envelope, not their structure, so whether one has attachments is read
   * from the conversation when the thread is first expanded (see
   * readMembers).
   */
  @state() private memberDetails = new Map<string, { HasAttachments: boolean }>();
  /** The threads whose conversation has been asked for, by key. */
  private membersAsked = new Set<string>();
  private membersSignIn = signIns;
  private membersNeedRead = false;
  /** The messages a drag out of the list is carrying, by key; their rows are
   * dimmed until it ends. Null when nothing is being dragged. */
  @state() private draggingKeys: string[] | null = null;
  // Verdicts for listed messages and the earlier messages of expanded threads,
  // keyed by mailbox and UID, as answered under that mailbox's scope. Listings
  // carry none: a mail server reads the header from each stored message, and
  // for older mail that took seconds per page. They are asked for after the
  // list shows, a batch at a time and one request at a time so other requests
  // reach the mail server in between, only for messages that could show a
  // logo, and once each: a reload asks only about messages not asked about.
  // A new scope means the mailbox's UIDs name other messages, and that
  // mailbox's answers are dropped.
  //
  // The answers outlive a folder switch, in memory only: a message's headers
  // never change, and going back to a folder asked about every row again. They
  // are drawn again once an answer in that folder has shown its scope is still
  // the one they were answered under (verdictsConfirmed).
  @state() private verdicts = new Map<string, AuthVerdict>();
  private verdictScopes = new Map<string, string>();
  private verdictsAsked = new Set<string>();
  private verdictsConfirmed = new Set<string>();
  /** The sign-in the verdicts were answered in (see signIns). */
  private verdictsSignIn = signIns;
  private verdictGeneration = 0;
  private verdictsRunning = false;
  private verdictsRerun = false;
  // Previews of the rows a listing marked PreviewPending: the mail server had
  // none to hand, since it would have had to fetch the message's body to say.
  // They are asked for after the list shows, a few at a time and one request
  // at a time, and each once per visit to a folder: a message the server still
  // gives none for is not asked about again until the folder is shown again.
  // The session keeps the answers on the server too, so the next listing
  // carries them; the list keeps only the folder shown.
  @state() private previews = new Map<string, string>();
  private previewScopes = new Map<string, string>();
  private previewsAsked = new Set<string>();
  /** The sign-in the previews were answered in (see signIns). */
  private previewsSignIn = signIns;
  private previewGeneration = 0;
  private previewsRunning = false;
  private previewsRerun = false;
  /** The mail server said it offers no previews: nothing more is asked. */
  private previewsUnsupported = false;
  private _shouldScrollToTop = false;
  // The highest UID each mailbox had on screen when the user asked to check for
  // new mail, held until that check's answer lands; null when none is waiting.
  // A thread's row carries the thread's highest UID, so a reply to it counts.
  private _uidsBeforeCheck: Map<string, number> | null = null;
  // The row of the first message that check found, to be scrolled to once drawn.
  private _arrivedIndex = -1;

  static styles = [motionStyles, checkboxStyles, mixedScriptStyles, css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    
    .list-header {
      padding: 0 12px;
      gap: 12px;
      background: var(--pane-bg, var(--bg-primary, #fff));
      overflow: hidden;
    }

    /* The bulk actions are more buttons than the list's own tools, so they
       stand closer together in a narrow list. */
    .list-header.has-bulk-actions {
      column-gap: clamp(4px, 2%, 12px);
    }

    .select-all-checkbox {
      cursor: pointer;
    }
    
    .current-mailbox-label {
      font-weight: 600;
      font-size: 14px;
      color: var(--text-color);
      margin-inline-start: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .mailbox-badge {
      display: inline-flex;
      align-items: center;
      background: var(--bg-tertiary, #f3f4f6);
      color: var(--text-secondary, #4b5563);
      font-size: 10px;
      font-weight: 500;
      padding: 1px 6px;
      border-radius: var(--radius-sm, 4px);
      border: 1px solid var(--border-color, #e5e7eb);
      margin-inline-end: 6px;
      flex-shrink: 0;
      text-transform: capitalize;
    }
    
    .list-content {
      flex: 1;
      overflow-y: auto;
      margin-bottom: -1px;
      position: relative;
      z-index: 1;
    }

    .message-item {
      padding: 12px;
      border-bottom: 1px solid var(--border-color);
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 16px;
      transition: background 0.15s, padding 0.2s, gap 0.2s;
    }

    /* What a drag is carrying, left in place until the drop files it. */
    .message-item.is-dragging {
      opacity: 0.4;
    }

    /* Density: Loose */
    :host(.density-loose) .message-item {
      padding-block: 16px;
      padding-inline: 0 12px;
      gap: 16px;
    }
    :host(.density-loose) .message-preview {
      -webkit-line-clamp: 3;
    }
    :host(.density-loose) .checkbox-col {
      margin-top: -16px;
      margin-bottom: -16px;
    }

    /* Density: Compact */
    :host(.density-compact) .message-item {
      padding-block: 8px;
      padding-inline: 0 12px;
      gap: 12px;
    }
    :host(.density-compact) .message-header-row {
      margin-bottom: 2px;
    }
    :host(.density-compact) .message-subject {
      font-size: 13px;
      margin-bottom: 2px;
    }
    :host(.density-compact) .message-preview {
      font-size: 12px;
      -webkit-line-clamp: 1;
    }
    :host(.density-compact) .checkbox-col {
      margin-top: -8px;
      margin-bottom: -8px;
    }

    /* Density: Ultra-compact. Size the columns against the list pane,
       which can be narrow even on a wide screen. */
    :host(.density-ultra-compact) .message-item {
      padding-block: 4px;
      padding-inline: 0 12px;
      gap: clamp(4px, 1.25%, 12px);
    }
    :host(.density-ultra-compact) .star-btn {
      flex: none;
    }
    /* A share of the row, so the subjects start together, within limits that
       follow the size of the text. */
    :host(.density-ultra-compact) .message-sender {
      flex: 0 0 clamp(5em, 22%, 16em);
    }
    :host(.density-ultra-compact) .message-subject-row {
      flex: 1 1 0;
      min-width: 0;
      margin: 0;
      gap: 4px;
    }
    /* Reserve room beside the badges, then give the preview only what
       the subject leaves. A late preview never shortens the subject. */
    :host(.density-ultra-compact) .subject-and-preview {
      display: flex;
      align-items: center;
      flex: 1 1 0;
      font-size: 13px;
      min-width: min(50%, 8em);
    }
    :host(.density-ultra-compact) .message-subject {
      flex: 0 1 auto;
      font-size: 13px;
      min-width: 0;
      margin: 0;
    }
    :host(.density-ultra-compact) .preview-inline {
      container: preview-inline / inline-size;
      display: flex;
      align-items: center;
      gap: 4px;
      flex: 1 1 0;
      min-width: 0;
      overflow: hidden;
    }
    :host(.density-ultra-compact) .preview-sep {
      flex: none;
      margin-inline-start: 4px;
      color: var(--text-muted);
      font-size: 13px;
    }
    :host(.density-ultra-compact) .message-preview {
      display: block;
      -webkit-line-clamp: unset;
      flex: 1 1 0;
      min-width: 0;
      font-size: 13px;
      font-weight: 400;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: match-parent;
    }
    @container preview-inline (inline-size < 2.5em) {
      :host(.density-ultra-compact) .preview-sep,
      :host(.density-ultra-compact) .message-preview {
        display: none;
      }
    }
    :host(.density-ultra-compact) .indicators-wrapper,
    :host(.density-ultra-compact) .tag-pills,
    :host(.density-ultra-compact) .mailbox-badge {
      margin: 0;
    }
    :host(.density-ultra-compact) .tag-pills {
      flex-shrink: 1;
      min-width: 0;
      overflow: hidden;
    }
    :host(.density-ultra-compact) .mailbox-badge {
      display: block;
      flex-shrink: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    :host(.density-ultra-compact) .message-date {
      margin-inline-start: 0;
    }
    :host(.density-ultra-compact) .checkbox-col {
      margin-top: -4px;
      margin-bottom: -4px;
    }

    @media (max-width: 768px) {
      :host(.density-ultra-compact) .message-item {
        padding-block: 12px;
      }
      :host(.density-ultra-compact) .checkbox-col {
        margin-block: -12px;
      }
      :host(.density-compact) .message-item {
        padding: 12px;
      }
      :host(.density-loose) .message-item {
        padding: 16px 12px;
      }
    }

    .message-item:hover {
      background: var(--hover-color);
    }

    .message-item.unread {
      background: var(--bg-unread, rgba(234, 179, 8, 0.08));
    }

    .message-item.unread:hover {
      background: var(--bg-unread-hover, rgba(234, 179, 8, 0.12));
    }

    .message-item.starred .message-sender,
    .message-item.starred .message-subject {
      color: var(--accent-color);
      font-weight: 600;
    }

    .message-item.active {
      background: var(--bg-selected);
    }

    .message-item.active.unread {
      background: var(--bg-selected);
    }

    .message-item.active .message-preview,
    .message-item.active .message-date {
      color: var(--text-muted);
    }

    .list-content:focus {
      outline: none;
    }

    .list-content:focus-within .message-item.focused {
      outline: 2px solid var(--accent-color);
      outline-offset: -2px;
      z-index: 10;
      position: relative;
    }

    .message-item.unread .message-sender {
      font-weight: 700;
    }

    .message-item.unread .message-subject {
      font-weight: 700;
      color: var(--text-color);
    }

    .message-item.active.unread .message-subject {
      color: var(--text-color);
    }

    .message-details {
      flex: 1;
      min-width: 0;
    }

    .message-header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }

    .message-sender {
      font-weight: 450;
      color: var(--text-sender-read, #202020);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    .message-date {
      font-family: var(--font-label);
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      margin-inline-start: 8px;
      text-align: end;
      flex-shrink: 0;
    }

    .message-size {
      font-family: var(--font-label);
      font-size: 11px;
      color: var(--text-muted);
      white-space: nowrap;
      margin-inline-start: 8px;
      text-align: end;
      flex-shrink: 0;
    }

    .avatar-stack {
      display: flex;
      align-items: center;
      position: relative;
      flex-shrink: 0;
    }
    
    /* The first sender on top, and each after it below. */
    .avatar-wrapper {
      z-index: var(--stack, auto);
      position: relative;
      border: 2px solid var(--pane-bg, var(--bg-primary, #fff));
      border-radius: var(--round-radius, 50%);
      background: var(--pane-bg, var(--bg-primary, #fff));
      display: flex;
      align-items: center;
      justify-content: center;
      transition: border-color 0.15s, background-color 0.15s;
    }

    .message-item.active .avatar-wrapper {
      border-color: var(--bg-selected);
      background: var(--bg-selected);
    }
    
    .message-item.active.unread .avatar-wrapper {
      border-color: var(--bg-selected);
      background: var(--bg-selected);
    }

    .message-item.unread .avatar-wrapper {
      border-color: var(--bg-unread, rgba(234, 179, 8, 0.08));
      background: var(--bg-unread, rgba(234, 179, 8, 0.08));
    }

    .message-item:hover .avatar-wrapper {
      border-color: var(--hover-color);
      background: var(--hover-color);
    }

    .avatar-wrapper:not(:first-child) {
      margin-inline-start: -8px;
    }

    .extra-count {
      width: var(--avatar-size);
      height: var(--avatar-size);
      z-index: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text-muted);
      font-size: 11px;
      font-weight: 500;
      background: var(--bg-secondary, #f3f4f6) !important;
      border-radius: var(--round-radius, 50%);
      box-sizing: content-box;
    }

    .attachment-col {
      width: 20px;
      display: flex;
      justify-content: center;
      align-items: center;
      flex-shrink: 0;
    }

    .message-subject {
      font-size: 14px;
      margin-bottom: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .message-preview {
      font-size: 13px;
      color: var(--text-muted);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted);
    }

    .empty-state.load-error {
      flex-direction: column;
      gap: 12px;
    }

    .loading-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      gap: 12px;
      color: var(--text-muted);
    }

    .header-divider {
      width: 1px;
      height: 20px;
      background: var(--border-color);
      margin: 0 4px;
    }

    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }



    .message-checkbox, .select-all-checkbox {
      cursor: pointer;
      opacity: 0.4;
      transition: opacity 0.2s;
    }

    .checkbox-col {
      display: flex;
      align-items: center;
      justify-content: center;
      padding-inline-start: 12px;
      padding-inline-end: 6px;
      align-self: stretch;
      cursor: pointer;
    }

    .message-item:hover .message-checkbox,
    .message-checkbox:checked,
    .select-all-checkbox:hover,
    .select-all-checkbox:checked {
      opacity: 1;
    }

    .star-btn {
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
      opacity: 0.3;
      color: var(--text-muted);
    }
    .star-btn:hover,    
    .star-btn.starred {
      opacity: 1;
    }
    .star-btn.starred {
      color: var(--accent-color);
    }
    .star-btn:hover {
      transform: scale(1.1);
    }
    
    .indicator-icon {
      display: flex;
      color: var(--text-muted);
    }
    .indicator-icon svg {
      width: 18px;
      height: 18px;
    }

    .message-indicators {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .message-header-inner {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
      margin-inline-end: 12px;
    }

    .message-header-inner .star-btn {
      flex-shrink: 0;
    }

    .message-subject-row {
      display: flex;
      align-items: center;
      margin-bottom: 4px;
      overflow: hidden;
    }

    .message-subject-row .message-subject {
      margin-bottom: 0;
      flex: 1;
    }

    .indicators-wrapper {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-inline-end: 6px;
      flex-shrink: 0;
    }

    .tag-pills {
      display: flex;
      flex-wrap: nowrap;
      gap: 4px;
      margin-inline-end: 6px;
      overflow: hidden;
      flex-shrink: 0;
      align-items: center;
    }

    .mobile-bottom-header {
      height: 57px;
      box-sizing: border-box;
      padding: 0 12px;
      border-top: 1px solid var(--border-color);
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--bg-primary);
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
      transition: box-shadow 0.2s ease;
    }

    .mobile-bottom-header.at-bottom {
      box-shadow: none;
    }

    .mobile-bottom-actions {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .loading-overlay {
      opacity: 0.5;
      pointer-events: none;
      transition: opacity 0.2s ease-in-out;
    }

    .thread-count-caret-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--border-color, #e5e7eb);
      color: var(--text-muted, #4b5563);
      font-size: 10px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: var(--radius-lg, 8px);
      line-height: 1;
      flex-shrink: 0;
    }
    
    .message-item.unread .thread-count-caret-badge {
      background: var(--accent-fill, #eab308);
      color: #fff;
    }

    .caret-col {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      width: 44px;
      height: 100%;
      cursor: pointer;
      color: var(--text-muted);
      opacity: 0.6;
      transition: opacity 0.2s, color 0.2s;
      flex-shrink: 0;
    }
    .caret-col:hover {
      opacity: 1;
      color: var(--text-color);
    }
    .caret-col.empty {
      cursor: default;
      opacity: 0;
      pointer-events: none;
    }
    .caret-col svg {
      width: 14px;
      height: 14px;
    }

    .message-item.sub-message-item {
      background: var(--bg-secondary, #fafafa);
    }
    .message-item.sub-message-item.first-sub-item {
      box-shadow: inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
    }
    .message-item.sub-message-item.last-sub-item {
      box-shadow: inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
    }
    .message-item.sub-message-item.first-sub-item.last-sub-item {
      box-shadow: inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px,
                  inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
    }
    .message-item.sub-message-item:hover {
      background: var(--hover-color);
    }
    .message-item.sub-message-item.active {
      background: var(--bg-selected);
    }
  `];

  private get visibleMessages(): any[] {
    return this.visibleIn(this.messages);
  }

  /** The rows `messages` shows, an expanded thread's messages under its row. */
  private visibleIn(messages: any[] | undefined, expanded = this.expandedThreads): any[] {
    const list: any[] = [];
    for (const msg of messages || []) {
      list.push(msg);
      if (msg.SubMessages && msg.SubMessages.length > 0 && expanded.has(String(msg.UID))) {
        list.push(...msg.SubMessages);
      }
    }
    return list;
  }

  /**
   * Another folder is shown: stops any request still asking for verdicts, and
   * keeps the answers, undrawn until each folder's scope is confirmed again.
   * What was asked and not answered is asked again on the way back.
   */
  private leaveVerdicts() {
    this.verdictGeneration++;
    this.verdictsConfirmed = new Set();
    if (this.verdicts.size > MAX_KEPT_VERDICTS) {
      this.verdicts = new Map();
      this.verdictScopes = new Map();
    }
    this.verdictsAsked = new Set([...this.verdictsAsked].filter((key) => this.verdicts.has(key)));
  }

  /**
   * Another sign-in since the verdicts were answered: drops every one of them,
   * and stops any request still asking, whose answer is about the messages of
   * the account signed in when it was asked.
   */
  private forgetVerdicts() {
    this.verdictGeneration++;
    this.verdictsSignIn = signIns;
    this.verdicts = new Map();
    this.verdictScopes = new Map();
    this.verdictsAsked = new Set();
    this.verdictsConfirmed = new Set();
  }

  /** The mailbox a listed message is in: its own, since a search across mailboxes lists several. */
  private mailboxOf(msg: any): string {
    return mailboxOf(msg, this.currentMailbox);
  }

  private keyOf(msg: any): string {
    return messageKey(this.mailboxOf(msg), msg?.UID);
  }

  /** Asks about the messages not asked about yet; one run at a time. */
  private async refreshVerdicts() {
    if (this.verdictsRunning) {
      this.verdictsRerun = true;
      return;
    }
    this.verdictsRunning = true;
    try {
      await this.askVerdicts();
    } finally {
      this.verdictsRunning = false;
      if (this.verdictsRerun) {
        this.verdictsRerun = false;
        this.refreshVerdicts();
      }
    }
  }

  /** Whether rows draw avatars: a verdict picks an avatar's logo and nothing else. */
  private get drawsAvatars(): boolean {
    return this.showSenderAvatars && this.densityMode !== 'ultra-compact';
  }

  private async askVerdicts() {
    const shown = this.currentMailbox;
    if (!shown || !this.drawsAvatars) return;
    const generation = this.verdictGeneration;
    const signIn = signIns;
    const current = () => shown === this.currentMailbox && generation === this.verdictGeneration && signIn === signIns;

    // Each message is asked about in its own mailbox. A row from another
    // mailbox than the one shown belongs to the previous folder, still on
    // screen until the new folder's list arrives, and asking the new folder
    // about its UID would answer for a different message.
    const byMailbox = new Map<string, string[]>();
    // A message per mailbox whose kept answer can confirm the scope, for a
    // mailbox with nothing new to ask about.
    const confirmers = new Map<string, string>();
    const consider = (msg: any) => {
      const uid = msg?.UID == null ? '' : String(msg.UID);
      const mailbox = this.mailboxOf(msg);
      if (!uid || (shown !== '*' && mailbox !== shown)) return;
      const key = messageKey(mailbox, uid);
      if (!mayShowBimiLogo(msg)) return;
      if (this.verdictsAsked.has(key)) {
        if (!this.verdictsConfirmed.has(mailbox) && this.verdicts.has(key) && !confirmers.has(mailbox)) confirmers.set(mailbox, uid);
        return;
      }
      this.verdictsAsked.add(key);
      if (!byMailbox.has(mailbox)) byMailbox.set(mailbox, []);
      byMailbox.get(mailbox)!.push(uid);
    };
    for (const msg of this.messages || []) {
      consider(msg);
      if (msg?.SubMessages?.length && this.isThreadExpanded(String(msg.UID))) msg.SubMessages.forEach(consider);
    }
    // One message asked again is enough to learn whether the kept answers
    // still stand: the scope comes with every answer.
    for (const [mailbox, uid] of confirmers) {
      if (!byMailbox.has(mailbox)) byMailbox.set(mailbox, [uid]);
    }

    const queue: { mailbox: string; uid: string }[] = [];
    for (const [mailbox, uids] of byMailbox) for (const uid of uids) queue.push({ mailbox, uid });
    const unask = (from: number) => {
      for (const q of queue.slice(from)) this.verdictsAsked.delete(messageKey(q.mailbox, q.uid));
    };

    let i = 0;
    while (i < queue.length) {
      // Nothing is sent while a request the user waits on is out either, a
      // message being opened above all: on the session's one connection to
      // the mail server, it would wait behind the batch.
      await foregroundSettled();
      if (!current()) return;
      // A folder's list is loading. Its request waits behind every verdict
      // request sent before it, so nothing more is sent until the list has
      // arrived; the rest is asked for then.
      if (this.loading) {
        unask(i);
        return;
      }
      const mailbox = queue[i].mailbox;
      let j = i;
      while (j < queue.length && j - i < VERDICT_BATCH && queue[j].mailbox === mailbox) j++;
      const batch = queue.slice(i, j).map((q) => q.uid);

      let answer;
      try {
        answer = await fetchAuthVerdicts(mailbox, batch);
      } catch {
        // The rows keep their initials, and the next reload asks again.
        if (current()) unask(i);
        return;
      }
      if (!current()) return;

      const next = new Map(this.verdicts);
      const known = this.verdictScopes.get(mailbox);
      let startOver = false;
      if (answer.scope && known && answer.scope !== known) {
        // The mailbox's UIDs now name other messages, so its earlier answers
        // were for messages that are gone. Keep this answer and ask again.
        const prefix = messageKey(mailbox, '');
        for (const key of [...next.keys()]) if (key.startsWith(prefix)) next.delete(key);
        for (const key of [...this.verdictsAsked]) if (key.startsWith(prefix)) this.verdictsAsked.delete(key);
        for (const uid of batch) this.verdictsAsked.add(messageKey(mailbox, uid));
        unask(j);
        startOver = true;
      }
      if (answer.scope) this.verdictScopes.set(mailbox, answer.scope);
      this.verdictsConfirmed.add(mailbox);
      for (const [uid, verdict] of answer.verdicts) next.set(messageKey(mailbox, uid), verdict);
      this.verdicts = next;
      if (startOver) {
        this.verdictsRerun = true;
        return;
      }
      i = j;
    }
  }

  /** msg with the verdict answered for it, if one has arrived under its mailbox's current scope. */
  private withVerdict(msg: any): any {
    const mailbox = this.mailboxOf(msg);
    if (!this.verdictsConfirmed.has(mailbox)) return msg;
    const verdict = this.verdicts.get(messageKey(mailbox, String(msg?.UID)));
    return verdict ? { ...msg, ...verdict } : msg;
  }

  /**
   * Another folder is shown, another account signed in, or previews were turned
   * off: drops the previews and stops any request still asking for them.
   */
  private forgetPreviews() {
    this.previewGeneration++;
    this.previewsSignIn = signIns;
    this.previews = new Map();
    this.previewScopes = new Map();
    this.previewsAsked = new Set();
    this.previewsUnsupported = false;
  }

  /** Each row carries its own epoch, including in a search across folders. */
  private previewScopeOf(msg: any): string {
    return msg?.PreviewScope || (this.currentMailbox !== '*' && this.listedUIDValidity ? String(this.listedUIDValidity) : '');
  }

  /** Asks for the pending previews not asked for yet; one run at a time. */
  private async refreshPreviews() {
    if (this.previewsRunning) {
      this.previewsRerun = true;
      return;
    }
    this.previewsRunning = true;
    try {
      await this.askPreviews();
    } finally {
      this.previewsRunning = false;
      if (this.previewsRerun) {
        this.previewsRerun = false;
        this.refreshPreviews();
      }
    }
  }

  private async askPreviews() {
    const shown = this.currentMailbox;
    if (!shown || !this.showMessagePreviews || this.previewsUnsupported) return;
    const generation = this.previewGeneration;
    const signIn = signIns;
    const current = () => shown === this.currentMailbox && generation === this.previewGeneration && signIn === signIns;

    // Each message is asked about in its own mailbox, and only a row of the
    // folder shown: one from the previous folder, still on screen until the
    // new list arrives, would be asked about under the wrong mailbox.
    const byMailbox = new Map<string, string[]>();
    for (const msg of this.messages || []) {
      const uid = msg?.UID == null ? '' : String(msg.UID);
      const mailbox = this.mailboxOf(msg);
      if (!uid || !msg.PreviewPending || (shown !== '*' && mailbox !== shown)) continue;
      const scope = this.previewScopeOf(msg);
      if (scope) this.previewScopes.set(mailbox, scope);
      const key = messageKey(mailbox, uid);
      if (this.previewsAsked.has(key)) continue;
      this.previewsAsked.add(key);
      if (!byMailbox.has(mailbox)) byMailbox.set(mailbox, []);
      byMailbox.get(mailbox)!.push(uid);
    }
    const queue: { mailbox: string; uid: string }[] = [];
    for (const [mailbox, uids] of byMailbox) for (const uid of uids) queue.push({ mailbox, uid });
    const unask = (from: number) => {
      for (const q of queue.slice(from)) this.previewsAsked.delete(messageKey(q.mailbox, q.uid));
    };

    let i = 0;
    while (i < queue.length) {
      // As for verdicts: nothing is sent while a request the user waits on is
      // out, nor while a folder's list is loading, which would wait behind it.
      await foregroundSettled();
      if (!current()) return;
      if (this.loading) {
        unask(i);
        return;
      }
      const mailbox = queue[i].mailbox;
      let j = i;
      while (j < queue.length && j - i < PREVIEW_BATCH && queue[j].mailbox === mailbox) j++;
      const batch = queue.slice(i, j).map((q) => q.uid);

      let answer;
      try {
        answer = await fetchPreviews(mailbox, batch);
      } catch {
        // The rows stay without a preview, and the next reload asks again.
        if (current()) unask(i);
        return;
      }
      if (!current()) return;
      if (!answer.supported) {
        this.previewsUnsupported = true;
        return;
      }
      const known = this.previewScopes.get(mailbox);
      if (answer.scope && known && answer.scope !== known) {
        // The mailbox's UIDs now name other messages: drop its previews. The
        // next listing marks again what is pending.
        const prefix = messageKey(mailbox, '');
        this.previews = new Map([...this.previews].filter(([key]) => !key.startsWith(prefix)));
        return;
      }
      if (answer.scope) this.previewScopes.set(mailbox, answer.scope);
      if (answer.previews.size > 0) {
        const next = new Map(this.previews);
        for (const [uid, text] of answer.previews) next.set(messageKey(mailbox, uid), text);
        this.previews = next;
      }
      i = j;
    }
  }

  /** The preview a row shows: the listing's own, or one asked for since. */
  private previewOf(msg: any): string {
    if (!this.showMessagePreviews) return '';
    if (typeof msg?.Preview === 'string' && msg.Preview) return msg.Preview;
    return this.previews.get(this.keyOf(msg)) ?? '';
  }

  /** A row's preview line, under the subject. Its text is the message's, so its direction is its own. */
  private renderPreview(msg: any) {
    const preview = this.previewOf(msg);
    return preview ? html`<div class="message-preview" dir="auto">${preview}</div>` : nothing;
  }

  private isThreadExpanded(uid: string): boolean {
    return this.expandedThreads.has(uid);
  }

  private toggleThreadCollapse(e: Event, uid: string) {
    e.stopPropagation();
    const newSet = new Set(this.expandedThreads);
    if (newSet.has(uid)) {
      newSet.delete(uid);
    } else {
      newSet.add(uid);
      this.readMembers(uid);
    }
    this.expandedThreads = newSet;
  }

  private forgetMembers() {
    this.memberDetails = new Map();
    this.membersAsked = new Set();
    this.membersSignIn = signIns;
    this.membersNeedRead = true;
  }

  /**
   * Asks, once, for the conversation of the thread row uid names, when its
   * older messages came without their structure, and keeps what each one's row
   * shows from it. A failed read is asked again the next time the thread opens.
   */
  private async readMembers(uid: string) {
    if (!this.isConnected || !this.rowsAreCurrent || this.loading) return;
    if (this.membersSignIn !== signIns) this.forgetMembers();
    const row = this.messages?.find((m: any) => String(m.UID) === uid);
    if (!row?.SubMessages?.some((sub: any) => !sub.BodyStructure)) return;
    const key = this.keyOf(row);
    if (this.membersAsked.has(key)) return;
    const asked = this.membersAsked;
    const signIn = signIns;
    asked.add(key);
    try {
      const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(this.mailboxOf(row))}/messages/${row.UID}/thread`);
      if (!res.ok) throw new Error(`answered ${res.status}`);
      const data = await res.json();
      // The same key can be asked again after a folder visit, sign-in or
      // UIDVALIDITY change. Only the collection that started this read owns it.
      if (!this.isConnected || this.membersAsked !== asked || signIns !== signIn) return;
      const details = new Map(this.memberDetails);
      for (const m of Array.isArray(data?.Messages) ? data.Messages : []) {
        details.set(this.keyOf(m), { HasAttachments: !!m.HasAttachments });
      }
      this.memberDetails = details;
    } catch {
      asked.delete(key);
    }
  }

  /**
   * The messages a row stands for, by key. A collapsed thread is ONE row for
   * the whole conversation, so checking it checks every message in it; it used
   * to check the newest alone, and "Mark as read" or "Delete" from the selection
   * bar then left the rest of the thread where it was, under a row that looked
   * handled. Expanded, every message has a row of its own and the top row is its
   * message.
   */
  private rowKeys(msg: any): string[] {
    const own = this.keyOf(msg);
    if (!msg.SubMessages?.length || this.isThreadExpanded(String(msg.UID))) return [own];
    return [own, ...msg.SubMessages.map((sub: any) => this.keyOf(sub))];
  }

  /** The messages a row stands for — {@link rowKeys}, as the messages themselves. */
  private rowMessages(msg: any): any[] {
    if (!msg.SubMessages?.length || this.isThreadExpanded(String(msg.UID))) return [msg];
    return [msg, ...msg.SubMessages];
  }

  /** How much of a row is checked: a collapsed thread can be checked in part. */
  private rowSelection(msg: any): 'all' | 'some' | 'none' {
    const keys = this.rowKeys(msg);
    const checked = keys.filter(key => this.selectedMessages.has(key)).length;
    return checked === 0 ? 'none' : checked === keys.length ? 'all' : 'some';
  }

  /** Checks a row, or clears it when all of it already is. Part-checked, it fills. */
  private toggleRow(msg: any) {
    const keys = this.rowKeys(msg);
    const clear = this.rowSelection(msg) === 'all';
    const newSet = new Set(this.selectedMessages);
    for (const key of keys) {
      if (clear) newSet.delete(key);
      else newSet.add(key);
    }
    this.setSelection(newSet);
  }

  /** Every message on this page, whether or not its thread is expanded. */
  private get pageKeys(): string[] {
    const keys: string[] = [];
    for (const msg of this.messages || []) {
      keys.push(this.keyOf(msg));
      for (const sub of msg.SubMessages || []) keys.push(this.keyOf(sub));
    }
    return keys;
  }

  /** Whether the toolbar carries the page's bulk actions: while anything is
   * selected, where no reading pane beside the list does. */
  private get showsBulkActions(): boolean {
    return this.layoutMode === 'full' && !this.isMobile && (this.selectAllMatching || this.selectedMessages.size > 0);
  }

  private get allOnPageSelected(): boolean {
    const keys = this.pageKeys;
    return keys.length > 0 && keys.every(key => this.selectedMessages.has(key));
  }

  /**
   * Whether there is a whole folder to offer: more messages than this page
   * holds, and a folder to search. A search across every folder is not one —
   * see the badge each row carries there — so it is not offered.
   */
  private get canSelectAllMatching(): boolean {
    return this.currentMailbox !== '*' && this.totalMessages > this.pageKeys.length;
  }

  private handleSelectAll(e: Event) {
    const checked = (e.target as HTMLInputElement).checked;
    // Clearing the box while the whole folder is selected ends that, rather
    // than unchecking this page of it and leaving the rest selected unseen.
    if (!checked && this.selectAllMatching) {
      this.dispatchEvent(new CustomEvent('clear-selection'));
      return;
    }
    // Collapsed threads included: "all" is every message listed here, not every
    // row, or a thread would again be taken by its newest message alone.
    this.setSelection(checked ? new Set(this.pageKeys) : new Set());
  }

  /** Takes a new selection, and tells the page. */
  private setSelection(keys: Set<string>) {
    this.selectedMessages = keys;
    this.dispatchEvent(new CustomEvent('selection-changed', { detail: { selectedKeys: keys } }));
  }

  /** Whether msg is the open message: the same UID in the same folder. */
  private isOpen(msg: any): boolean {
    return !!this.selectedMessage && this.keyOf(this.selectedMessage) === this.keyOf(msg);
  }

  // Settings can change while this list remains open. Build the lookup once
  // for the whole list, including the members of expanded threads.
  @state() private ownAddresses = new Set<string>();
  private subscribedSettings?: SettingsStore;

  private syncSettingsSubscription() {
    if (this.subscribedSettings === this.settingsStore) return;
    this.subscribedSettings?.removeEventListener('change', this.syncOwnAddresses);
    this.subscribedSettings = this.settingsStore;
    this.subscribedSettings?.addEventListener('change', this.syncOwnAddresses);
    this.syncOwnAddresses();
  }

  private syncOwnAddresses = () => {
    const settings = this.settingsStore?.getState();
    const addresses = [ownAddress(settings), ...(settings?.identities ?? []).map(identity => identity.address)];
    const next = new Set(addresses.filter(Boolean).map(addressKey));
    if (next.size !== this.ownAddresses.size || [...next].some(key => !this.ownAddresses.has(key))) {
      this.ownAddresses = next;
    }
  };

  connectedCallback() {
    super.connectedCallback();
    this.syncSettingsSubscription();
    this.syncOwnAddresses();
    if (this.membersNeedRead) this.requestUpdate();
    messageSync.addEventListener('sync-start', this.handleSyncStart);
    messageSync.addEventListener('sync-success', this.handleSyncEnd);
    messageSync.addEventListener('sync-error', this.handleSyncEnd);
    messageSync.addEventListener('sync-unchanged', this.handleSyncEnd);
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.i18nStore?.addEventListener('change', this._handleStoreChange);
      // The mailbox page is kept while another tab shows, out of the
      // document, and an element out of the document loses its scroll
      // offset: coming back from Calendar put the rows back at the top. They
      // go back to where the user left them.
      const rows = this.renderRoot.querySelector<HTMLElement>('.list-content');
      if (rows && this.scrolledTo > 0) rows.scrollTop = this.scrolledTo;
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.selectionScrollTimer !== null) {
      clearTimeout(this.selectionScrollTimer);
      this.selectionScrollTimer = null;
    }
    // A list that leaves the page mid-drag would keep its window listeners
    // until some later drag ended.
    this.endDrag();
    this.forgetMembers();
    messageSync.removeEventListener('sync-start', this.handleSyncStart);
    messageSync.removeEventListener('sync-success', this.handleSyncEnd);
    messageSync.removeEventListener('sync-error', this.handleSyncEnd);
    messageSync.removeEventListener('sync-unchanged', this.handleSyncEnd);
    this.i18nStore?.removeEventListener('change', this._handleStoreChange);
    this.subscribedSettings?.removeEventListener('change', this.syncOwnAddresses);
    this.subscribedSettings = undefined;
  }

  private _handleStoreChange = () => {
    this.requestUpdate();
  };

  private handleSyncStart = () => {
    this.syncing = true;
    this.isSpinning = true;
  };

  private handleSyncEnd = () => {
    this.syncing = false;
  };

  willUpdate(changedProperties: Map<string, any>) {
    super.willUpdate(changedProperties);
    if (this.isConnected) this.syncSettingsSubscription();
    if (this.verdictsSignIn !== signIns) {
      this.forgetVerdicts();
    } else if (changedProperties.has('currentMailbox')) {
      this.leaveVerdicts();
    }
    if (this.membersSignIn !== signIns || changedProperties.has('currentMailbox') || changedProperties.has('listedUIDValidity')) {
      this.forgetMembers();
    }
    if (this.previewsSignIn !== signIns || changedProperties.has('currentMailbox') || changedProperties.has('listedUIDValidity') ||
      (changedProperties.has('showMessagePreviews') && !this.showMessagePreviews)) {
      this.forgetPreviews();
    } else if (changedProperties.has('messages') && this.messages.some((msg) => {
      const known = this.previewScopes.get(this.mailboxOf(msg));
      const scope = this.previewScopeOf(msg);
      return known && scope && known !== scope;
    })) {
      // Search results have no single listedUIDValidity. A new epoch in any
      // row also invalidates in-flight answers and lets its UIDs be asked anew.
      this.forgetPreviews();
    }
    // An expanded row can survive a replacement listing or reconnect. Read its
    // current members when they arrive, without fetching the dimmed old folder.
    if (this.isConnected && (this.membersNeedRead || changedProperties.has('messages') || changedProperties.has('loading'))) {
      this.membersNeedRead = false;
      for (const uid of this.expandedThreads) this.readMembers(uid);
    }
    if (changedProperties.has('currentMailbox') ||
      changedProperties.has('currentPage') ||
      changedProperties.has('filterQuery') ||
      changedProperties.has('sortOrder')) {
      // A whole-folder selection outlives the page it was made on — that is
      // what it is for — and the mail page ends it when the folder or the
      // query changes. Clearing it here would report every row of the new page
      // as unchecked, which the page would take for exceptions.
      if (!this.selectAllMatching && this.selectedMessages.size > 0) this.setSelection(new Set());
      // The previous listing's row means nothing in this one: the first arrow
      // key went to row N of the folder left behind instead of the first row.
      this.focusedIndex = -1;
      this._shouldScrollToTop = true;
      // Another listing altogether, already shown from its top.
      this._uidsBeforeCheck = null;
    }

    const messagesChanged = changedProperties.has('messages');
    const previousFocusedRow = messagesChanged && this.focusedIndex >= 0
      ? this.visibleIn(changedProperties.get('messages'), changedProperties.get('expandedThreads'))[this.focusedIndex]
      : undefined;

    // The check's answer. The sync ends whether it succeeded or not, and on
    // success the new listing arrives in the same update. `syncing`, not
    // `loading`: a check over a list that is already current runs in the
    // background, so the rows never dim and `loading` never moves.
    if (this._uidsBeforeCheck && changedProperties.has('syncing') && !this.syncing) {
      const before = this._uidsBeforeCheck;
      this._uidsBeforeCheck = null;
      if (changedProperties.has('messages')) {
        // Higher than anything held, not merely absent: after a delete the next
        // page's first messages move up into this one, and they are not new.
        const idx = (this.messages || []).findIndex(m => Number(m.UID) > (before.get(this.mailboxOf(m)) ?? 0));
        if (idx !== -1) this._arrivedIndex = this.visibleMessages.indexOf(this.messages[idx]);
      }
    }

    // Every dragged row has left the list, so the drag is over as far as the
    // list can tell, whether or not its dragend ever arrives (see endDrag).
    if (changedProperties.has('messages') && this.draggingKeys) {
      const listed = new Set(this.pageKeys);
      if (!this.draggingKeys.some(key => listed.has(key))) this.endDrag();
    }

    if (changedProperties.has('selectedMessage') || messagesChanged) {
      if (messagesChanged && this.messages) {
        if (!this.selectAllMatching && this.selectedMessages.size > 0) {
          const listed = new Set(this.pageKeys);
          const kept = new Set([...this.selectedMessages].filter(key => listed.has(key)));
          if (kept.size !== this.selectedMessages.size) this.setSelection(kept);
        }
      }

      if (this.selectedMessage && this.messages) {
        let expandedChanged = false;
        const newSet = new Set(this.expandedThreads);
        for (const m of this.messages) {
          if (m.SubMessages && m.SubMessages.some((s: any) => this.isOpen(s))) {
            const uid = String(m.UID);
            if (!newSet.has(uid)) {
              newSet.add(uid);
              this.readMembers(uid);
              expandedChanged = true;
            }
          }
        }
        if (expandedChanged) {
          this.expandedThreads = newSet;
        }
      }

      // Keep the cursor on the same message after accounting for any new
      // rows, including the open conversation's just-expanded members.
      const visible = this.visibleMessages;
      if (previousFocusedRow) {
        const key = this.keyOf(previousFocusedRow);
        const idx = visible.findIndex(m => this.keyOf(m) === key);
        if (idx !== -1) this.focusedIndex = idx;
      }

      if (this.selectedMessage) {
        // Opening another message aligns the cursor with it. A fresh copy of
        // the same open message, or a flag change elsewhere in the list, must
        // leave the user's keyboard cursor where they put it.
        const previous = changedProperties.get('selectedMessage');
        const openedAnother = changedProperties.has('selectedMessage') && !(previous && this.isOpen(previous));
        // A direct opening can name its message before the listing arrives.
        const firstCursor = this.focusedIndex < 0 && messagesChanged;
        if ((openedAnother || firstCursor) && visible.length > 0) {
          const idx = visible.findIndex(m => this.isOpen(m));
          if (idx !== -1) {
            this.focusedIndex = idx;
          }
        }
      }

      // Filing away the last row leaves the previous row under the cursor;
      // elsewhere the next row naturally takes the vacated index.
      if (messagesChanged && this.focusedIndex >= visible.length) {
        this.focusedIndex = visible.length - 1;
      }
    }
  }

  private handleSpinIteration = () => {
    if (!this.syncing) {
      this.isSpinning = false;
    }
  };

  private checkScrollState(target: HTMLElement) {
    if (!target) return;
    const scrolled = target.scrollTop > 0;
    if (this.isScrolled !== scrolled) {
      this.isScrolled = scrolled;
      this.dispatchEvent(new CustomEvent('list-scrolled', { detail: { scrolled } }));
    }

    const atBottom = target.scrollHeight <= target.clientHeight || Math.ceil(target.scrollTop + target.clientHeight) >= target.scrollHeight;
    if (this.isAtBottom !== atBottom) {
      this.isAtBottom = atBottom;
    }
  }

  private handleScroll = (e: Event) => {
    this.scrolledTo = (e.target as HTMLElement).scrollTop;
    this.checkScrollState(e.target as HTMLElement);
  };

  updated(changedProperties: Map<string, any>) {
    super.updated(changedProperties);
    if (changedProperties.has('messages') || changedProperties.has('expandedThreads') || changedProperties.has('currentMailbox') ||
      changedProperties.has('showSenderAvatars') || changedProperties.has('densityMode') ||
      (changedProperties.has('loading') && !this.loading)) {
      this.refreshVerdicts();
    }
    if (changedProperties.has('messages') || changedProperties.has('currentMailbox') || changedProperties.has('densityMode') ||
      changedProperties.has('showMessagePreviews') || (changedProperties.has('loading') && !this.loading)) {
      this.refreshPreviews();
    }
    if (changedProperties.has('densityMode')) {
      this.classList.remove('density-loose', 'density-normal', 'density-compact', 'density-ultra-compact');
      this.classList.add(`density-${this.densityMode}`);
    }
    if (changedProperties.has('syncing') && this.syncing) {
      this.isSpinning = true;
    }
    // Only when another message is opened. The page hands down a fresh copy of
    // the open one whenever its flags may have changed, which is on every sync
    // and every star or read toggle, and each copy scrolled the list back to it:
    // mail that a check had just brought in at the top was scrolled away from.
    const previous = changedProperties.get('selectedMessage');
    if (changedProperties.has('selectedMessage') && this.selectedMessage && !(previous && this.isOpen(previous))) {
      if (this.selectionScrollTimer !== null) clearTimeout(this.selectionScrollTimer);
      this.selectionScrollTimer = setTimeout(() => {
        this.selectionScrollTimer = null;
        if (!this.isConnected) return;
        const listContent = this.renderRoot.querySelector('.list-content');
        const activeItem = listContent?.querySelector('.message-item.active');
        if (activeItem) {
          activeItem.scrollIntoView(scrollOptions({ behavior: 'smooth', block: 'center' }));
        }
      }, 50);
    }
    if (this._shouldScrollToTop && (changedProperties.has('messages') || (changedProperties.has('loading') && !this.loading))) {
      const listContent = this.renderRoot.querySelector('.list-content');
      if (listContent) {
        listContent.scrollTop = 0;
      }
      this._shouldScrollToTop = false;
    }
    if (this._arrivedIndex !== -1) {
      const idx = this._arrivedIndex;
      this._arrivedIndex = -1;
      const listContent = this.renderRoot.querySelector('.list-content');
      if (idx === 0) {
        // From the very top, so a banner above the first row shows too.
        if (listContent) listContent.scrollTop = 0;
      } else {
        // Newest-first puts new mail at the top; other orders may not.
        listContent?.querySelectorAll('.message-item')[idx]?.scrollIntoView({ block: 'nearest' });
      }
    }
    const listContent = this.renderRoot.querySelector('.list-content') as HTMLElement;
    if (listContent) {
      requestAnimationFrame(() => {
        this.checkScrollState(listContent);
      });
    }
  }

  /** The check-for-new-mail button: asks the page to sync, remembering what was listed. */
  private checkForNew() {
    const highest = new Map<string, number>();
    for (const m of this.messages || []) {
      const mailbox = this.mailboxOf(m);
      highest.set(mailbox, Math.max(highest.get(mailbox) ?? 0, Number(m.UID) || 0));
    }
    this._uidsBeforeCheck = highest;
    this.dispatchEvent(new CustomEvent('refresh'));
  }

  private selectMessage(msg: any) {
    if (this.selectedMessages.size > 0) this.setSelection(new Set());
    this.dispatchEvent(new CustomEvent('select-message', {
      detail: { message: msg }
    }));
  }

  /** Moves the keyboard cursor one row down (1) or up (-1), and shows the row. */
  private moveCursor(direction: 1 | -1) {
    const visible = this.visibleMessages;
    this.focusedIndex = direction > 0
      ? Math.min(visible.length - 1, this.focusedIndex + 1)
      : Math.max(0, this.focusedIndex - 1);
    this.scrollToFocused();
  }

  /**
   * An arrow key pressed outside the list, which the page passes on: the
   * cursor moves, and focus goes into the list so the next key, Enter
   * included, is the list's own.
   */
  step(direction: 1 | -1) {
    if (this.visibleMessages.length === 0) return;
    this.takeFocus();
    this.moveCursor(direction);
  }

  /** Focus goes into the list, so the arrows, Enter and Space are its own. */
  takeFocus() {
    this.renderRoot.querySelector<HTMLElement>('.list-content')?.focus({ preventScroll: true });
  }

  /**
   * The message to open once the open one leaves along with every message
   * `leaving` names: the nearest row on the side `direction` gives (1 below,
   * -1 above) that stays, or failing that the nearest on the other side. Rows
   * as the user sees them: an expanded thread has a row for each message,
   * while a collapsed thread represents all its messages in one row.
   * Null when no row represents the open message or nothing stays.
   */
  rowAfterRemoving(leaving: Iterable<string>, direction: 1 | -1): string | null {
    const visible = this.visibleMessages;
    const from = visible.findIndex(m => this.rowMessages(m).some(member => this.isOpen(member)));
    if (from === -1) return null;
    const gone = new Set(leaving);
    for (const step of [direction, -direction]) {
      for (let i = from + step; i >= 0 && i < visible.length; i += step) {
        const key = this.keyOf(visible[i]);
        if (!gone.has(key)) return key;
      }
    }
    return null;
  }

  /** The same row the pointer would star, including hidden thread members. */
  get focusedStarRow() {
    const face = this.visibleMessages[this.focusedIndex];
    return face ? { face, messages: this.rowMessages(face) } : undefined;
  }

  /** The keyboard cursor's operand, with the same thread scope as its checkbox. */
  get focusedRowKeys(): string[] {
    const message = this.visibleMessages[this.focusedIndex];
    return message ? this.rowKeys(message) : [];
  }

  private handleKeyDown(e: KeyboardEvent) {
    const visible = this.visibleMessages;
    if (!visible || visible.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.moveCursor(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.moveCursor(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.focusedIndex >= 0 && this.focusedIndex < visible.length) {
        this.selectMessage(visible[this.focusedIndex]);
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      if (this.focusedIndex >= 0 && this.focusedIndex < visible.length) {
        this.toggleRow(visible[this.focusedIndex]);

        this.focusedIndex = Math.min(visible.length - 1, this.focusedIndex + 1);
        this.scrollToFocused();
      }
    }
  }

  /**
   * What the confirmation asks, which is about the WHOLE folder.
   *
   * This control used to be disabled whenever anything was checked, on the
   * reasoning that "delete the three I picked" and "delete all four hundred"
   * must not be confused. What it produced was a dead button with no
   * explanation: the way to reach it was to work out that the checkboxes were
   * the obstacle and undo them one by one, and a disabled alps-button swallows
   * the press that would have asked why.
   *
   * The ambiguity is real, so it is answered where the decision is actually
   * taken. The button stays live; the dialog names the folder, the count it
   * would discard, and — when something is checked — says that the checked
   * messages are part of it and not the whole of it. A user who meant to
   * delete only their selection reads that and cancels.
   */
  /**
   * Whether the listing on screen is counted in CONVERSATIONS.
   *
   * A threaded listing is paged and counted in thread groups, so the folder's
   * total is a number of conversations and calling it a number of messages
   * understates a folder by however much its mail is grouped.
   *
   * Read off the rows rather than off the threading SETTING: the server drops
   * threading by itself on a mailbox too large to thread, and then the setting
   * says one thing while the listing is the other. `ThreadCount` is omitted
   * from a row the server did not thread, and is at least 1 on one it did.
   */
  private get countsConversations(): boolean {
    return this.messages.some((msg: any) => (msg?.ThreadCount ?? 0) > 0);
  }

  /**
   * What the folder on screen is called, as the sidebar and the header call it.
   *
   * The Delete All banner, its confirmation and the toasts after it printed
   * the IMAP path itself. The last sentence before a delete that cannot be
   * undone read "Trash" beside a sidebar saying "Papierkorb", and "INBOX.Trash"
   * or "[Gmail]/Spam" on a server that files its folders under a prefix. The
   * path is still what the request names.
   */
  private get folderTitle(): string {
    return getMailboxLabel(this.currentMailbox, this.i18nStore, this.mailboxes);
  }

  private get emptyConfirmMessage(): string {
    const folder = this.folderTitle;
    const count = this.totalMessages;
    const key = this.countsConversations
      ? 'messageList.emptyMailboxConfirmConversations'
      : 'messageList.emptyMailboxConfirm';
    const message = this.i18nStore?.t(key, { folder, count })
      || (this.countsConversations
        ? `Are you sure you want to permanently delete all ${count} conversations in ${folder}, and every message in them? This action cannot be undone.`
        : `Are you sure you want to permanently delete all ${count} messages in ${folder}? This action cannot be undone.`);

    const selected = this.selectedMessages.size;
    if (selected === 0) return message;

    const note = this.i18nStore?.t('messageList.emptyMailboxSelectionNote', { count: selected })
      || `This includes the ${selected} messages you have checked.`;
    return `${message} ${note}`;
  }

  private toast(type: 'info' | 'success' | 'error', message: string) {
    this.dispatchEvent(new CustomEvent('toast', {
      detail: { type, message },
      bubbles: true,
      composed: true
    }));
  }

  /**
   * Empties the folder on screen, and reports what actually happened to it.
   *
   * Four outcomes, not two. A folder the server found EMPTY is not an emptying
   * — it is this request having nothing to do — and saying "emptied
   * successfully" over a list that still shows mail is how a stale count used
   * to pass for a delete. A TIMEOUT is not a failure either: the expunge
   * carries on upstream, so the message says to look again rather than to try
   * again, and the service has already re-read the folder.
   */
  private async handleEmptyMailbox() {
    if (this.emptying) return;
    this.showEmptyConfirm = false;
    this.emptying = true;
    const folder = this.currentMailbox;
    // Named now: the user may be in another folder by the time this answers.
    // Every report names it, from the first to the last: these said "mailbox",
    // which to a user is the whole account, not the Trash they just emptied.
    const title = this.folderTitle;
    this.toast('info', this.i18nStore?.t('messageList.emptyingMailbox', { folder: title }) || `Emptying ${title}...`);

    try {
      const outcome = await mailboxOperations.emptyMailbox(folder);

      if (outcome.ok && outcome.discarded === 0) {
        this.toast('info', this.i18nStore?.t('messageList.mailboxAlreadyEmpty', { folder: title })
          || `${title} was already empty — nothing was deleted.`);
      } else if (outcome.ok) {
        this.toast('success', this.i18nStore?.t('messageList.mailboxEmptied', { folder: title }) || `${title} emptied.`);
      } else if (outcome.reason === 'timeout') {
        this.toast('error', this.i18nStore?.t('messageList.emptyMailboxSlow', { folder: title })
          || `Still emptying ${title}. The server is working on it — check the folder again in a moment.`);
      } else if (outcome.reason !== 'auth') {
        // `auth` is silent: the session has ended, the shell says so, and a
        // second notice beside it sends the user looking for a fault they
        // do not have.
        this.toast('error', this.i18nStore?.t('messageList.emptyMailboxFailed', { folder: title }) || `Failed to empty ${title}.`);
      }
    } finally {
      this.emptying = false;
    }
  }

  private scrollToFocused() {
    this.updateComplete.then(() => {
      const el = this.renderRoot.querySelector('.message-item.focused') as HTMLElement;
      if (el) {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  /**
   * Is the folder on screen one whose whole contents may be discarded?
   *
   * By ROLE, resolved from the IMAP special-use attribute upstream in
   * mailbox-page and handed down as `currentMailboxRole`. This used to be
   * `/^(trash|junk|spam|deleted items)$/i` against the folder's NAME, which the
   * rest of this codebase goes out of its way not to do — `mailboxRole()`
   * carries a comment about Gmail's `[Gmail]/Trash` for exactly this reason.
   *
   * The name test failed in both directions. On Gmail, or any server with
   * localized folder names (Papierkorb, Corbeille, Otpad), the role is right and
   * the name is not, so the banner never appeared and the user could not empty
   * their trash from the list at all. And a user's own folder happening to be
   * called "Spam" got a "Delete All Now" button for messages the server would
   * then refuse to delete — handleEmptyMailbox does resolve the role properly.
   *
   * The English names are a fallback for servers that advertise no special-use
   * attributes, and that fallback lives in one place — `mailboxRoleByName`, which
   * only guesses a role by name when the server has not assigned it. A second
   * name test here would re-open the override it now prevents.
   *
   * Only the Trash or the Junk the sidebar draws as one, though. Of two folders
   * with the role (an Exchange "Deleted Items" and a "Trash" on a server
   * without special-use attributes, two folders marked \Junk), the other is
   * drawn as an ordinary folder under its own name, and it offered to delete
   * everything in it for good all the same. Its role is still handed down as
   * it is: a second \Sent folder holds sent mail, and its rows name the
   * recipients.
   */
  private get isDiscardableFolder(): boolean {
    const role = this.currentMailboxRole;
    if (role !== 'trash' && role !== 'junk') return false;
    return (specialMailboxName(role, this.mailboxes) ?? this.currentMailbox) === this.currentMailbox;
  }

  /**
   * Whether the rows on screen were read from the folder on screen.
   *
   * False for the length of a folder switch. The Delete All banner reports on
   * the rows and their count, and during a switch into Trash or Junk it showed
   * "N total messages in Trash, Delete All Now" over the previous folder's
   * rows and with that folder's count, until the real listing replaced both.
   */
  private get rowsAreCurrent(): boolean {
    return !this.listedMailbox || this.listedMailbox === this.currentMailbox;
  }

  /**
   * The folder a row is drawn by: the one it was read from.
   *
   * Everything inside a row reads these; the caption, the banners and the
   * actions above the rows read `currentMailbox`. Drawn by the folder just
   * clicked, the Inbox rows kept up during a switch to Sent named their
   * recipients, which is the user, for the length of the read, and Sent rows
   * on the way into the Inbox turned from recipients into the user's own name.
   */
  private get rowMailbox(): string {
    return this.rowsAreCurrent ? this.currentMailbox : this.listedMailbox;
  }

  private get rowRole(): string {
    return this.rowsAreCurrent ? this.currentMailboxRole : this.listedMailboxRole;
  }

  private renderMessageItem(msg: any, reserveCaret: boolean, subIndex = -1, subCount = 0) {
    const isSubMessage = subIndex >= 0;
    const isFirstSub = subIndex === 0;
    const isLastSub = isSubMessage && subIndex === subCount - 1;
    // The cursor is on a row of the listing, so it is decided before an older
    // message is filled in below. The filled-in copy is in no listing: looked
    // up, it was found nowhere, which matched "no cursor yet" and outlined every
    // older message of the thread, and lost the cursor from the one it was on.
    const focused = this.focusedIndex >= 0 && this.visibleMessages[this.focusedIndex] === msg;
    if (isSubMessage) {
      const details = this.memberDetails.get(this.keyOf(msg));
      if (details) msg = { ...msg, ...details };
    }
    // Role only. OR-ing the names in here let a user folder called "Sent" show
    // recipients even where the server's own Sent is "[Gmail]/Sent Mail".
    const rowRole = this.rowRole;
    const isDraftOrSent = rowRole === 'drafts' || rowRole === 'sent';
    const showsFolder = this.rowMailbox === ALL_MAILBOXES;

    let rawContacts: any[] = [];
    if (isDraftOrSent) {
      rawContacts = [...(msg.Envelope?.To || []), ...(msg.Envelope?.Cc || [])];
      if (!rawContacts.length) rawContacts = msg.Envelope?.From || [];
    } else {
      rawContacts = [...(msg.Envelope?.From || []), ...(msg.Envelope?.To || []), ...(msg.Envelope?.Cc || [])];
    }

    const seenEmails = new Set<string>();
    const allContacts: any[] = [];
    for (const c of rawContacts) {
      const email = c.Mailbox && c.Host ? `${c.Mailbox}@${c.Host}`.toLowerCase() : '';
      const canonical = email ? addressKey(email) : '';
      if (canonical && this.ownAddresses.has(canonical)) continue;
      const key = canonical || c.Name || 'unknown';
      if (key !== 'unknown' && !seenEmails.has(key)) {
        seenEmails.add(key);
        allContacts.push(c);
      } else if (key === 'unknown') {
        allContacts.push(c);
      }
    }

    // Mail between two of the user's own addresses still needs one name and avatar.
    if (!allContacts.length) allContacts.push(rawContacts[0] ?? {});

    // The reader's noRecipients string, which every locale defines. The list used
    // a noRecipient key of its own that no locale defines, and t() answers a
    // missing path with the path itself, so a draft with no recipients was listed
    // under the raw key. An audit of literal t() calls cannot see a key that
    // reaches t() through a variable, as this one does.
    const fallbackKey = isDraftOrSent ? 'messageReader.noRecipients' : 'messageList.unknownSender';

    // Each name in an isolate of its own. Joined into one string, a direction
    // override in one name reversed every name after it.
    //
    // An address that may not be the one it looks like is warned about, and
    // shown beside the sender's name, which alone would hide what the warning
    // is about. The title keeps the address as the message carries it.
    const senderCaption = allContacts.map((c, i) => {
      const addr = c.Mailbox && c.Host ? `${c.Mailbox}@${c.Host}` : '';
      const caption = c.Name
        ? html`<bdi>${c.Name}</bdi>${addr && displayAddress(addr).warning ? html` &lt;${addressText(addr)}&gt;` : ''}`
        : addr
          ? addressText(addr)
          : (this.i18nStore?.t(fallbackKey)) || this.i18nStore?.t('messageList.unknown');
      return html`${i ? ', ' : ''}<span title=${addr || nothing}>${caption}${addressWarning(addr, this.i18nStore)}</span>`;
    });

    const maxAvatars = this.isMobile ? 1 : 3;
    const displayAvatars = allContacts.slice(0, maxAvatars);
    const extraCount = allContacts.length - maxAvatars;
    const totalRendered = displayAvatars.length + (extraCount > 0 ? 1 : 0);

    const subject = msg.Envelope?.Subject || (this.i18nStore?.t('messageList.noSubject'));
    const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
    const hourFormat = String(this.settingsStore?.getState()?.hourFormat || 'auto');
    const dateStr = msg.Envelope?.Date ? formatDateList(msg.Envelope.Date, dateFormat, hourFormat) : '';
    const msgSize = msg.RFC822Size || msg.Size;
    const sizeStr = msgSize ? formatSize(msgSize, this.i18nStore) : '';

    const hasSubMessages = msg.SubMessages && msg.SubMessages.length > 0;
    const expanded = this.isThreadExpanded(String(msg.UID));
    const rowSelection = this.rowSelection(msg);

    const unseen = (m: any) => !m?.Flags || !m.Flags.includes(FLAG_SEEN);
    // A collapsed thread is one row for the whole conversation, so it is unread
    // while ANY of it is — as a thread row is in other mail clients. It showed
    // the newest message's state alone, so an older message marked unread, or
    // never read, left no trace on the list until the thread was expanded.
    // Expanded, every message has its own row and says so for itself.
    const isUnseen = unseen(msg) || (!isSubMessage && !!hasSubMessages && !expanded && msg.SubMessages.some(unseen));
    // The star follows the same rule as the bold above. A star is how a
    // conversation is kept in sight, and one put on an older message — from the
    // open conversation, or before its reply arrived — vanished from the list
    // the moment the thread collapsed over it. Expanded, each row shows its own.
    const isStarred = this.rowMessages(msg).some((m: any) => m.Flags?.includes(FLAG_FLAGGED));
    const isAnswered = msg.Flags && msg.Flags.includes(FLAG_ANSWERED);
    const isForwarded = msg.Flags && msg.Flags.includes(FLAG_FORWARDED);

    const customTags = getMessageTags(msg.Flags, this.i18nStore);
    const avatarSize = this.densityMode === 'loose' ? 48 : this.densityMode === 'compact' ? 24 : 40;

    if (this.densityMode === 'ultra-compact') {
      const preview = this.previewOf(msg);
      return html`
      <div class="message-item ${isSubMessage ? 'sub-message-item' : ''} ${isFirstSub ? 'first-sub-item' : ''} ${isLastSub ? 'last-sub-item' : ''} ${(this.selectedMessages.size === 0 && this.isOpen(msg)) || rowSelection !== 'none' ? 'active' : ''} ${isUnseen ? 'unread' : ''} ${isStarred ? 'starred' : ''} ${focused ? 'focused' : ''} ${this.isDragged(msg) ? 'is-dragging' : ''}"
        draggable=${this.isMobile ? 'false' : 'true'}
        @dragstart=${(e: DragEvent) => this.handleDragStart(e, msg)}
        @dragend=${this.endDrag}
        @click=${() => this.selectMessage(msg)}>
        <div class="checkbox-col" @click=${(e: Event) => {
          e.stopPropagation();
          this.toggleRow(msg);
        }}>
          <input type="checkbox" class="message-checkbox" 
            .checked=${rowSelection === 'all'}
            .indeterminate=${rowSelection === 'some'}
            @click=${(e: Event) => e.stopPropagation()}
            @change=${(e: Event) => { e.stopPropagation(); this.toggleRow(msg); }}>
        </div>

        <div @click=${(e: Event) => this.toggleStar(e, msg)} class="star-btn ${isStarred ? 'starred' : ''}">
          ${renderIcon(isStarred ? 'starFourFill' : 'starFour')}
        </div>

        <!-- Caret Toggle Button -->
        ${!isSubMessage && hasSubMessages ? html`
          <div class="caret-col" @click=${(e: Event) => this.toggleThreadCollapse(e, String(msg.UID))}>
            ${renderIcon(expanded ? 'caretDown' : 'caretRight')}
            <span class="thread-count-caret-badge" title="${msg.ThreadCount} messages">${msg.ThreadCount}</span>
          </div>
        ` : reserveCaret ? html`<div class="caret-col empty"></div>` : ''}

        <div class="message-sender">${senderCaption}</div>
        <div class="message-subject-row">
          <div class="subject-and-preview">
            <div class="message-subject" dir="auto">${subject}</div>
            ${preview ? html`
              <div class="preview-inline">
                <span class="preview-sep" aria-hidden="true">–</span>
                <div class="message-preview" dir="auto">${preview}</div>
              </div>
            ` : nothing}
          </div>
          ${isAnswered || isForwarded ? html`
            <div class="indicators-wrapper">
              ${isAnswered ? html`<div class="indicator-icon" title=${this.i18nStore?.t('messageList.replied')}>${renderIcon('arrowBendUpLeft')}</div>` : ''}
              ${isForwarded ? html`<div class="indicator-icon" title=${this.i18nStore?.t('messageList.forwarded')}>${renderIcon('arrowBendUpRight')}</div>` : ''}
            </div>
          ` : ''}
          ${customTags.length > 0 ? html`
            <div class="tag-pills">
              ${customTags.map(tag => html`
                <alps-tag .name=${tag.name} .color=${tag.color}></alps-tag>
              `)}
            </div>
          ` : ''}
          ${showsFolder && msg.Mailbox ? html`
            <span class="mailbox-badge" title="Folder: ${msg.Mailbox}">${msg.Mailbox}</span>
          ` : ''}
        </div>
        <div class="message-indicators">
          <div class="attachment-col">
            ${msg.HasAttachments ? html`<div class="indicator-icon" title=${this.i18nStore?.t('messageList.hasAttachments')}>${renderIcon('paperclipHorizontal')}</div>` : ''}
          </div>
          <div class="message-date"><bdi>${dateStr}</bdi></div>
        </div>
      </div>
      `;
    }

    return html`
    <div class="message-item ${isSubMessage ? 'sub-message-item' : ''} ${isFirstSub ? 'first-sub-item' : ''} ${isLastSub ? 'last-sub-item' : ''} ${(this.selectedMessages.size === 0 && this.isOpen(msg)) || rowSelection !== 'none' ? 'active' : ''} ${isUnseen ? 'unread' : ''} ${isStarred ? 'starred' : ''} ${focused ? 'focused' : ''} ${this.isDragged(msg) ? 'is-dragging' : ''}"
        draggable=${this.isMobile ? 'false' : 'true'}
        @dragstart=${(e: DragEvent) => this.handleDragStart(e, msg)}
        @dragend=${this.endDrag}
        @click=${() => this.selectMessage(msg)}>
      <div class="checkbox-col" @click=${(e: Event) => {
        e.stopPropagation();
        this.toggleRow(msg);
      }}>
        <input type="checkbox" class="message-checkbox" 
          .checked=${rowSelection === 'all'}
          .indeterminate=${rowSelection === 'some'}
          @click=${(e: Event) => e.stopPropagation()}
          @change=${(e: Event) => { e.stopPropagation(); this.toggleRow(msg); }}>
      </div>

      <!-- Caret Toggle Button -->
      ${!isSubMessage && hasSubMessages ? html`
        <div class="caret-col" @click=${(e: Event) => this.toggleThreadCollapse(e, String(msg.UID))}>
          ${renderIcon(expanded ? 'caretDown' : 'caretRight')}
          <span class="thread-count-caret-badge" title="${msg.ThreadCount} messages">${msg.ThreadCount}</span>
        </div>
      ` : isSubMessage ? html`<div class="caret-col empty"></div>` : ''}

      ${this.showSenderAvatars ? html`
        <div class="avatar-stack" style="--avatar-size: ${avatarSize}px">
          ${displayAvatars.map((c, idx) => {
            const addr = c.Mailbox && c.Host ? `${c.Mailbox}@${c.Host}` : '';
            const name = c.Name || addr || (this.i18nStore?.t(fallbackKey)) || this.i18nStore?.t('messageList.unknown');
            const bimiUrl = bimiAvatarUrlFor(this.withVerdict(msg), c);
            return html`
              <div class="avatar-wrapper" style="--stack: ${totalRendered - idx}">
                <alps-avatar .name=${name} .email=${addr} .size=${avatarSize} .src=${bimiUrl}></alps-avatar>
              </div>
            `;
          })}
          ${extraCount > 0 ? html`
            <div class="avatar-wrapper extra-count">
              +${extraCount}
            </div>
          ` : ''}
        </div>
      ` : ''}
      <div class="message-details">
        <div class="message-header-row">
          <div class="message-header-inner">
            <div class="message-sender">${senderCaption}</div>
            <div @click=${(e: Event) => this.toggleStar(e, msg)} class="star-btn ${isStarred ? 'starred' : ''}">
              ${renderIcon(isStarred ? 'starFourFill' : 'starFour')}
            </div>
          </div>
          <div class="message-indicators">
            <div class="attachment-col">
              ${msg.HasAttachments ? html`<div class="indicator-icon" title=${this.i18nStore?.t('messageList.hasAttachments')}>${renderIcon('paperclipHorizontal')}</div>` : ''}
            </div>
            <div class="message-date"><bdi>${dateStr}</bdi></div>
          </div>
        </div>
        <div class="message-subject-row">
          ${isAnswered || isForwarded ? html`
            <div class="indicators-wrapper">
              ${isAnswered ? html`<div class="indicator-icon" title=${this.i18nStore?.t('messageList.replied')}>${renderIcon('arrowBendUpLeft')}</div>` : ''}
              ${isForwarded ? html`<div class="indicator-icon" title=${this.i18nStore?.t('messageList.forwarded')}>${renderIcon('arrowBendUpRight')}</div>` : ''}
            </div>
          ` : ''}
          ${customTags.length > 0 ? html`
            <div class="tag-pills">
              ${customTags.map(tag => html`
                <alps-tag .name=${tag.name} .color=${tag.color}></alps-tag>
              `)}
            </div>
          ` : ''}
          ${showsFolder && msg.Mailbox ? html`
            <span class="mailbox-badge" title="Folder: ${msg.Mailbox}">${msg.Mailbox}</span>
          ` : ''}
          <div class="message-subject" dir="auto">
            ${subject}
          </div>
          ${sizeStr ? html`<div class="message-size"><bdi>${sizeStr}</bdi></div>` : ''}
        </div>
        ${this.renderPreview(msg)}
      </div>
    </div>
    `;
  }

  /**
   * A row dragged towards a folder in the sidebar.
   *
   * It carries the checked rows when it is one of them, as the selection bar
   * would act on them, and otherwise what the row stands for: the whole
   * conversation when it is collapsed, each message under its own key and so
   * from its own folder. The drop is the folder list's to decide.
   *
   * Rows are draggable on a desktop layout only. On a phone the sidebar is
   * shut while the list is up, so there is nowhere to drop, and a long press
   * that began a drag would be taken from scrolling.
   */
  private handleDragStart(e: DragEvent, msg: any) {
    const data = e.dataTransfer;
    if (!data) return;
    const own = this.rowKeys(msg);
    const selection = own.some(key => this.selectedMessages.has(key));
    const keys = selection ? [...this.selectedMessages] : own;
    const drag: MessageDrag = { keys, selection };
    // A whole-folder selection is more than the page holds; say how much.
    const count = selection && this.selectAllMatching ? this.matchingCount : keys.length;
    const caption = count > 1
      ? this.i18nStore?.t('messageList.dragCount', { count }) || `${count}`
      : msg.Envelope?.Subject || this.i18nStore?.t('messageList.noSubject') || '';

    data.setData(MESSAGE_DRAG_TYPE, JSON.stringify(drag));
    // Plain text as well, which some browsers need before they start a drag
    // at all; dropped into another application it is only the caption.
    data.setData('text/plain', caption);
    data.effectAllowed = 'copyMove';
    this.setDragImage(data, caption);

    this.draggingKeys = keys;
    window.addEventListener('drop', this.endDrag, true);
    window.addEventListener('dragend', this.endDrag, true);
  }

  /**
   * What follows the pointer: a pill saying what is being carried, rather than
   * a picture of the one row the drag started on, which for a selection of
   * twenty showed one message. The browser takes its picture of the element
   * at once, so it is in the document only for this turn.
   */
  private setDragImage(data: DataTransfer, caption: string) {
    if (typeof data.setDragImage !== 'function') return;
    const pill = document.createElement('div');
    pill.textContent = caption;
    Object.assign(pill.style, {
      position: 'absolute',
      top: '-1000px',
      left: '-1000px',
      maxWidth: '280px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      padding: '6px 12px',
      borderRadius: 'var(--pill-radius, 16px)',
      background: 'var(--accent-fill, #005A9E)',
      color: '#fff',
      font: '500 13px/1.4 var(--font-base, sans-serif)',
      boxShadow: 'var(--raised-shadow, 0 4px 12px rgba(0, 0, 0, 0.18))',
      pointerEvents: 'none',
    });
    pill.style.setProperty('corner-shape', 'var(--pill-corner-shape, round)');
    pill.dir = 'auto';
    document.body.appendChild(pill);
    data.setDragImage(pill, 15, 15);
    setTimeout(() => pill.remove(), 0);
  }

  /**
   * Undims the dragged rows however the drag ends.
   *
   * The row's own dragend is not enough. A drop that moves the messages takes
   * their rows off the list while the drag is still finishing, and an event
   * fired at a node that has left the document reaches no listener. The drop
   * itself reaches the window, and a drag abandoned after its rows left the
   * list is caught in willUpdate.
   */
  private endDrag = () => {
    this.draggingKeys = null;
    window.removeEventListener('drop', this.endDrag, true);
    window.removeEventListener('dragend', this.endDrag, true);
  };

  /** Whether a row is part of the drag in progress. */
  private isDragged(msg: any): boolean {
    return !!this.draggingKeys && this.rowKeys(msg).some(key => this.draggingKeys!.includes(key));
  }

  /**
   * `messages` is what the row stands for — the whole thread when it is
   * collapsed — because only the list knows which threads are. The star the row
   * shows is theirs together, so whoever answers this has to be able to clear it
   * from wherever in the thread it actually is.
   */
  private toggleStar(e: Event, msg: any) {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('toggle-star-message', {
      detail: { message: msg, messages: this.rowMessages(msg) },
    }));
  }

  /** A query the user typed, as opposed to one of the toolbar's own toggles.
   * Only the former makes the count a claim about a search. */
  private get isTextSearch(): boolean {
    return this.filterQuery !== '' && !FILTER_TOGGLES.has(this.filterQuery);
  }

  render() {
    // A threaded listing can consist entirely of single messages. Only
    // reserve the column when at least one row actually draws a caret.
    const reserveCaret = this.densityMode === 'ultra-compact' && this.messages.some(msg => msg.SubMessages?.length);
    return html`
      ${!this.isMobile ? html`
        <alps-toolbar class="list-header ${this.showsBulkActions ? 'has-bulk-actions' : ''}" ?scrolled=${this.isScrolled}>
          <input type="checkbox" class="select-all-checkbox" title=${this.i18nStore?.t('messageList.selectAll')}
            .checked=${this.allOnPageSelected}
            @change=${this.handleSelectAll}>
          <!-- The page puts the bulk actions here while rows are checked and no
               reading pane is beside the list to carry them. -->
          <slot name="bulk-actions">
            <alps-icon-btn 
              title=${this.i18nStore?.t('messageList.checkNew')}
              @click=${() => this.checkForNew()}
              @animationiteration=${this.handleSpinIteration}
              ?spinning=${this.isSpinning}
              icon="arrowsClockwise"
            ></alps-icon-btn>
            <div class="header-divider"></div>
            <alps-icon-btn 
              title=${this.sortOrder === 'asc' ? (this.i18nStore?.t('messageList.sortDesc')) : (this.i18nStore?.t('messageList.sortAsc'))}
              @click=${() => this.dispatchEvent(new CustomEvent('toggle-sort'))} 
              icon=${this.sortOrder === 'asc' ? 'sortAscending' : 'sortDescending'}
            ></alps-icon-btn>
            <alps-icon-btn 
              @click=${() => this.dispatchEvent(new CustomEvent('toggle-filter-starred'))} 
              title=${this.i18nStore?.t('messageList.filterStarred')}
              icon=${this.filterQuery === 'is:starred' ? 'starFourFill' : 'starFour'}
              ?active=${this.filterQuery === 'is:starred'}
            ></alps-icon-btn>
            <alps-icon-btn 
              @click=${() => this.dispatchEvent(new CustomEvent('toggle-filter-unread'))} 
              title=${this.i18nStore?.t('messageList.filterUnread')}
              icon="envelopeUnread"
              ?active=${this.filterQuery === 'is:unread'}
            ></alps-icon-btn>
            ${this.sidebarCollapsed ? html`
              <div class="current-mailbox-label">
                ${this.folderTitle}
              </div>
            ` : ''}
          </slot>
          <alps-pagination 
            ?shrinks=${this.showsBulkActions}
            .currentPage=${this.listedPage} 
            .totalItems=${this.totalMessages} 
            .itemsPerPage=${this.messagesPerPage}
            .currentCount=${this.messages.length}
            .isSearch=${this.isTextSearch}>
          </alps-pagination>
        </alps-toolbar>
      ` : ''}
      <div class="list-content ${this.loading && this.messages.length > 0 ? 'loading-overlay' : ''}" tabindex="0" @scroll=${this.handleScroll} @keydown=${this.handleKeyDown}>
        ${this.filterQuery ? html`
          <alps-banner>
            <span>${this.i18nStore?.t('messageList.searchResultsFor')} <strong>${this.filterQuery}</strong></span>
            ${this.currentMailbox !== '*' && this.settingsStore?.getState()?.hasESearchCapability ? html`
              <alps-button slot="action" variant="normal" @click=${() => this.dispatchEvent(new CustomEvent('search-submit', { detail: { value: this.filterQuery, global: true }, bubbles: true, composed: true }))}>
                ${this.i18nStore?.t('messageList.searchAllMailboxes') || 'Search All Mailboxes'}
              </alps-button>
            ` : ''}
            <alps-button slot="action" variant="normal" @click=${() => this.dispatchEvent(new CustomEvent('clear-search'))}>
              ${this.i18nStore?.t('messageList.clearSearch')}
            </alps-button>
          </alps-banner>
        ` : ''}
        ${this.selectAllMatching ? html`
          <alps-banner>
            <span>${this.i18nStore?.t('messageList.allMatchingSelected', { count: this.matchingCount, folder: this.folderTitle })}</span>
            <alps-button slot="action" variant="normal" @click=${() => this.dispatchEvent(new CustomEvent('clear-selection'))}>
              ${this.i18nStore?.t('messageList.clearSelection')}
            </alps-button>
          </alps-banner>
        ` : this.selectedMessages.size > 0 && this.allOnPageSelected && this.canSelectAllMatching ? html`
          <alps-banner>
            <span>${this.i18nStore?.t('messageList.allOnPageSelected', { count: this.pageKeys.length })}</span>
            <alps-button slot="action" variant="normal" @click=${() => this.dispatchEvent(new CustomEvent('select-all-matching'))}>
              ${this.i18nStore?.t('messageList.selectAllMatching', { count: this.totalMessages, folder: this.folderTitle })}
            </alps-button>
          </alps-banner>
        ` : ''}
        ${!this.filterQuery && this.isDiscardableFolder && this.totalMessages > 0 && this.rowsAreCurrent ? html`
          <alps-banner variant="warning">
            <span>${this.i18nStore?.t(
              this.countsConversations ? 'messageList.totalConversationsIn' : 'messageList.totalMessagesIn',
              { count: this.totalMessages, folder: this.folderTitle },
            ) || `${this.totalMessages} total ${this.countsConversations ? 'conversations' : 'messages'} in ${this.folderTitle}`}</span>
            <alps-button slot="action" variant="normal"
              ?spinning=${this.emptying}
              @click=${() => this.showEmptyConfirm = true}>
              ${this.i18nStore?.t('messageList.deleteAllNow') || 'Delete All Now'}
            </alps-button>
          </alps-banner>
        ` : ''}
        ${this.loading && this.messages.length === 0 ? html`
          <alps-loader full-height .text=${this.i18nStore?.t('messageList.loading') || 'Loading...'}></alps-loader>
        ` :
        this.messages.length === 0 && this.loadFailed ? html`<div class="empty-state load-error">
          <div>${this.i18nStore?.t(this.loadLimited ? 'messageList.searchLimited' : 'messageList.loadError')}</div>
          <alps-button variant="normal" @click=${() => this.checkForNew()}>
            ${this.i18nStore?.t('messageList.loadErrorRetry')}
          </alps-button>
        </div>` :
        this.messages.length === 0 ? html`<div class="empty-state">${this.i18nStore?.t('messageList.noMessages')}</div>` :
          repeat(this.messages, msg => this.keyOf(msg), msg => html`
            ${this.renderMessageItem(msg, reserveCaret)}
            ${msg.SubMessages && msg.SubMessages.length > 0 && this.isThreadExpanded(String(msg.UID)) ? 
              msg.SubMessages.map((subMsg: any, idx: number) => this.renderMessageItem(subMsg, reserveCaret, idx, msg.SubMessages.length)) : ''}
          `)}
      </div>
      ${this.isMobile && this.messages.length > 0 ? html`
        <div class="mobile-bottom-header ${this.isAtBottom ? 'at-bottom' : ''}">
          ${this.selectedMessages.size > 0 ? html`
            <slot name="mobile-bulk-actions"></slot>
          ` : html`
            <div class="mobile-bottom-actions">
              <input type="checkbox" class="select-all-checkbox" title=${this.i18nStore?.t('messageList.selectAll')}
                .checked=${this.allOnPageSelected}
                @change=${this.handleSelectAll}>
              <alps-icon-btn 
                title=${this.i18nStore?.t('messageList.checkNew')}
                @click=${() => this.checkForNew()}
                @animationiteration=${this.handleSpinIteration}
                ?spinning=${this.isSpinning}
                icon="arrowsClockwise"
              ></alps-icon-btn>
              <div class="header-divider"></div>
              <alps-icon-btn 
                title=${this.sortOrder === 'asc' ? (this.i18nStore?.t('messageList.sortDesc')) : (this.i18nStore?.t('messageList.sortAsc'))}
                @click=${() => this.dispatchEvent(new CustomEvent('toggle-sort'))} 
                icon=${this.sortOrder === 'asc' ? 'sortAscending' : 'sortDescending'}
              ></alps-icon-btn>
              <alps-icon-btn 
                @click=${() => this.dispatchEvent(new CustomEvent('toggle-filter-starred'))} 
                title=${this.i18nStore?.t('messageList.filterStarred')}
                icon=${this.filterQuery === 'is:starred' ? 'starFourFill' : 'starFour'}
                ?active=${this.filterQuery === 'is:starred'}
              ></alps-icon-btn>
              <alps-icon-btn 
                @click=${() => this.dispatchEvent(new CustomEvent('toggle-filter-unread'))} 
                title=${this.i18nStore?.t('messageList.filterUnread')}
                icon="envelopeUnread"
                ?active=${this.filterQuery === 'is:unread'}
              ></alps-icon-btn>
            </div>

            <alps-pagination 
              .currentPage=${this.listedPage} 
              .totalItems=${this.totalMessages} 
              .itemsPerPage=${this.messagesPerPage}
              .currentCount=${this.messages.length}
              .isSearch=${this.isTextSearch}>
            </alps-pagination>
          `}
        </div>
      ` : ''}
      ${this.showEmptyConfirm ? html`
        <ui-confirm
          heading=${this.i18nStore?.t('messageList.emptyMailboxTitle', { folder: this.folderTitle }) || `Empty ${this.folderTitle}`}
          message=${this.emptyConfirmMessage}
          confirmText=${this.i18nStore?.t('messageList.deleteAllNow') || 'Delete All Now'}
          .isDanger=${true}
          @confirm=${this.handleEmptyMailbox}
          @cancel=${() => this.showEmptyConfirm = false}
        ></ui-confirm>
      ` : ''}
    `;
  }
}
