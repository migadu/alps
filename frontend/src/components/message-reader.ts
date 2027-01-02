import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import { FLAG_ANSWERED, FLAG_SEEN, FLAG_FLAGGED, FLAG_DRAFT, getMessageTags, getRemovableTags, removableTagsOf } from '../utils/flags';
import { ALL_MAILBOXES, FOLDER_INBOX, encodeMailboxPath, mailboxRoleByName, sentMailboxName } from '../utils/folders';
import { BACKGROUND_REQUEST, fetchWithTimeout } from '../utils/fetch-utils';
import { consume } from '@lit/context';
import { activeUsername, ownAddress, settingsContext, SettingsStore } from '../store/settings-store';
import { draftSender, replySender, senderForMessage } from '../utils/identities';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { renderIcon, formatFullDate, formatSize, bimiAvatarUrlFor } from '../utils/ui';
import './alps-recipient-pill';
import './alps-attachment-list';
import './alps-toolbar';
import './alps-loader';
import { popupStyles } from './alps-popup';
import './alps-popup';
import './alps-folder-selector-popup';
import './alps-icon-btn';
import './alps-button';
import './alps-avatar';
import './alps-sender-auth-badge';
import './alps-tag';
import { folderActions, messageActionsStyles, PREDEFINED_LABELS, renderMessageActions } from './message-actions';
import './alps-banner';
import { MessageCache, type CachedMessage } from '../utils/message-cache';
import { cidReferencesOf, sanitizeMessageHTML, sanitizeQuotedHTML } from '../utils/html-sanitizer';
import { formatAddrs, generateQuote } from '../utils/email-quote';
import { replyContext } from '../utils/reply-context';
import { carriedParts } from '../utils/attachment-utils';
import { composeContext, ComposeStore, type ComposerInstance } from '../store/compose-store';
import { Logger } from '../utils/logger';
import { mailboxOf, messageKey } from '../utils/message-key';
import { registry } from '../plugin-registry';
import { messageOperations, type FlagResult } from '../services/message-operations';
import { messageSync } from '../services/message-sync';
import { applyThemeToIframe as sharedApplyTheme, setupIframeSizing as sharedSetupSizing, htmlToPlainText } from '../utils/reader-utils';
import { renderLinkedText } from '../utils/linkify';
import { interceptMailtoClicks, openMailtoFromClick } from '../utils/mailto';
import './alps-thread-card';
import { motionStyles, scrollOptions } from '../utils/motion';
import { trustedSendersStore } from '../store/trusted-senders-store';
import { offersAlwaysLoad, remoteContentAllowed, senderAddressOf, trustedSenderName } from '../utils/remote-content';
import { addressText, mixedScriptStyles } from '../utils/address-display';
import { isolatedSentence } from '../utils/bidi';


/** What a plugin has a reply quote in place of the message as it was received. */
interface ReplyQuote {
  html?: string;
  /** The text, when there is no HTML. */
  text?: string;
  /** The images the HTML shows, as entries of the composer's attachments. */
  attachments?: any[];
}

interface ThreadMessageItem {
  message: any;
  content: string;
  mimeType: string;
  loading: boolean;
  attachments: any[];
  /** The message's HTML as it was received: what a quote or an edit starts
   * from, unless a plugin gave a reply another (see `quote`). */
  rawMessageHtml: string;
  /** The HTML shown in its place, before it is sanitized: a plugin may have
   * replaced a part of it, such as an encrypted block with its text. */
  shownHtml?: string;
  hasHtml: boolean;
  hasText: boolean;
  activeBanners: any[];
  /** What a plugin has a reply to it start with (see the reader:content hook). */
  replyWith?: Partial<ComposerInstance>;
  /** What a reply to it quotes instead, from the same hook. */
  quote?: ReplyQuote;
  allowRemoteResources: boolean;
  hasRemoteResources: boolean;
  /** Its body response, and with it the sender verdict, has arrived. */
  verdictKnown?: boolean;
  isSent: boolean;
  mailbox: string;
  expanded: boolean;
  /** The last read of its body failed: shown as an error with Try again. */
  loadFailed?: boolean;
  /** A draft saved again since its body was read, which is that of the draft
   * before: read again before it is edited. */
  stale?: boolean;
}

/** A message that has not been sent: a draft. */
function isUnsent(msg: any): boolean {
  return !!msg?.Flags?.includes(FLAG_DRAFT);
}

/**
 * How many unread messages a conversation OPENS with expanded.
 *
 * Expanding a card fetches its body and, for HTML mail, builds a sandboxed
 * frame that sizes itself. A mailing-list thread seen for the first time can be
 * unread from end to end, and opening it must not be that many of each. The
 * oldest unread are the ones taken, because that is where reading starts; the
 * rest stay collapsed and bold, and expanding one marks it read like any other.
 */
const UNREAD_EXPAND_LIMIT = 10;

/**
 * What the reader asks the page to do, on its `action` event.
 *
 * One message is named by `uid` AND `mailbox`, because a conversation holds
 * replies filed in Sent and a UID means nothing without its folder. `uids` is
 * the other operand: every message of the open conversation filed in the folder
 * being viewed. Neither set means the page's own answer — the checked rows, or
 * the open message.
 */
export interface ReaderActionDetail {
  action: string;
  /** A mailbox for moveTo/copyTo; a keyword for addTag/removeTag. */
  folder?: string;
  tags?: string[];
  /** The conversation's messages in the viewed folder. */
  uids?: string[];
  /** One named message, from a card's own menu. */
  uid?: string;
  mailbox?: string;
  /** For a card's Delete of the OPEN message: a message of the conversation,
   * in the viewed folder (in any, in a search of every folder), to stay on
   * once it is gone. */
  nextUid?: string;
  /** The folder `nextUid` is in. */
  nextMailbox?: string;
  /** Told whether a card's Delete happened, so the card goes only if it did.
   * Called once, and not at all when the user cancels a confirmation. */
  done?: (ok: boolean) => void;
}

@customElement('alps-message-reader')
export class MessageReader extends LitElement {
  @consume({ context: settingsContext })
  settingsStore!: SettingsStore;

  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @consume({ context: composeContext })
  composeStore!: ComposeStore;

  /** The addresses a reply must not be sent back to: the account's, the
   * Reply-To it asks answers to go to, and the other addresses the user
   * sends from. */
  private ownAddresses(): string[] {
    const state = this.settingsStore?.getState();
    return [
      ownAddress(state) || activeUsername() || '', state?.replyTo || '',
      ...(state?.identities ?? []).map(identity => identity.address),
    ].filter(Boolean);
  }

  /**
   * Which of the user's saved addresses a forward of `envelope`, or a new
   * message made from it, is sent from: the identity the message was sent
   * from, or the first it was addressed to, else the account (see
   * senderForMessage). A reply can start from others too: see answerFrom.
   */
  private senderFor(envelope: any): string | undefined {
    const state = this.settingsStore?.getState();
    return senderForMessage(envelope, ownAddress(state) || activeUsername() || '', state?.identities);
  }

  /**
   * What an answer to `msg`, in `mailbox`, is sent from, and the addresses it
   * is not sent to. An address the settings do not list is among them when it
   * is the answer's sender or, on a message in Sent, that message's: a Reply
   * All went to it as well, and a reply to such a sent message to it alone. A
   * forward is no answer, and starts from an address the user has saved.
   */
  private answerFrom(action: string, msg: any, mailbox: string): { sender: { from?: string; customFrom?: string }; self: string[] } {
    const envelope = msg?.Envelope;
    if (action === 'forward') return { sender: { from: this.senderFor(envelope) }, self: this.ownAddresses() };
    const state = this.settingsStore?.getState();
    const sent = this.isSentMailbox(mailbox);
    const sender = replySender(envelope, ownAddress(state) || activeUsername() || '', state?.identities, {
      sent, fromReceived: state?.replyFromReceived, allowCustomFrom: state?.allowCustomFrom,
    });
    const author = sent
      ? (envelope?.From ?? []).filter((a: any) => a?.Mailbox && a?.Host).map((a: any) => `${a.Mailbox}@${a.Host}`)
      : [];
    return { sender, self: [...this.ownAddresses(), ...author, ...(sender.customFrom ? [sender.customFrom] : [])] };
  }

  private isSentMailbox(mailbox: string): boolean {
    return mailbox.toLowerCase() === sentMailboxName(this.mailboxes).toLowerCase();
  }

  /**
   * Closes the "More" actions popup menu if it is currently open.
   */
  private _closePopup() {
    const popups = this.shadowRoot?.querySelectorAll('alps-popup');
    if (popups) {
      popups.forEach(p => (p as any).close());
    }
  }

  /**
   * The body a reply or a forward quotes: the message as it was received. A
   * reply quotes what a plugin gave for it instead, if one did, with `images`
   * to pick the ones the quote still shows. A forward does not: it opens
   * without what the plugin sets for a reply, such as the lock.
   */
  private quotedBody(
    action: 'reply' | 'replyAll' | 'forward',
    from: Pick<ThreadMessageItem, 'mimeType' | 'content' | 'rawMessageHtml' | 'hasHtml' | 'quote'>,
  ): { text: string; html: string; hasHtml: boolean; images?: (quotedHtml: string) => any[] } {
    const quote = action === 'forward' ? undefined : from.quote;
    if (quote) {
      const { html = '', text = '', attachments = [] } = quote;
      return {
        html, text: html ? htmlToPlainText(html) : text, hasHtml: !!html,
        images: quotedHtml => {
          const shown = cidReferencesOf(quotedHtml);
          return attachments.filter(a => shown.has(a.contentId));
        },
      };
    }
    const text = from.mimeType === 'text/plain' ? from.content : from.rawMessageHtml ? htmlToPlainText(from.rawMessageHtml) : '';
    return { text, html: from.rawMessageHtml, hasHtml: from.hasHtml };
  }

  /**
   * Handles user actions triggered from the toolbar or menus.
   * For compose actions (reply/forward), it gathers the message body and metadata,
   * generates a quoted reply block, and opens the composer.
   * 
   * @param action The specific action to perform (e.g., 'reply', 'archive', 'showPlaintext').
   * @param folder Optional folder name, used when moving a message to a specific folder.
   */
  private async _handleAction(action: string, folder?: string) {
    if (action === 'reply' || action === 'replyAll' || action === 'forward') {
      if (!this.message) return;
      this._closePopup();
      const current = this.bodyActionCurrent();
      const key = this.keyOf(this.message);
      // A body whose read failed is read again first, as Edit Draft reads it:
      // taken as it stood, a reply quoted nothing and a forward went out
      // without the original's text.
      const card = this.threadItems.find(i => this.itemKey(i) === key);
      if (card && !card.loading && card.loadFailed) void this.retryItemBody(card);
      if (this.bodyLoads.has(key)) {
        await this.loadedItem(key);
        // Another message was opened while this one's body was coming.
        if (!this.message || this.keyOf(this.message) !== key) return;
      }
      if (!current()) return;
      if (this.loadFailed) {
        this._sayBodyUnread();
        return;
      }

      // From the body on screen. An HTML message used to be asked for again in
      // its text view first, for a `RawText` that answer never carries: the
      // composer waited on a round trip whose result was always thrown away.
      const quoted = this.quotedBody(action, {
        mimeType: this.mimeType, content: this.content, rawMessageHtml: this.rawMessageHtml, hasHtml: this.hasHtml, quote: this.quote,
      });

      const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
      const hourFormat = String(this.settingsStore?.getState()?.hourFormat || 'auto');

      const { sender, self } = this.answerFrom(action, this.message, this.mailboxOfMessage(this.message));
      const { subject, to, cc, quotedText, quotedHtml } = generateQuote(
        action,
        this.message,
        quoted.text,
        quoted.html,
        quoted.hasHtml,
        dateFormat,
        hourFormat,
        self
      );

      // A forward carries the original's attachments; a reply does not. Both
      // carry the inline parts the quote shows: see inlinePartsOf.
      const attachments = quoted.images?.(quotedHtml)
        ?? carriedParts(action === 'forward' ? this.attachments : [], this.message.BodyStructure, quotedHtml);

      const reply = action === 'reply' || action === 'replyAll'
        ? { ...replyContext(this.message, this.message.Mailbox || this.mailbox), ...this.replyWith } : {};

      this.composeStore.openComposer({
        subject,
        to,
        cc,
        text: quotedText,
        html: quotedHtml,
        format: this.settingsStore?.getState()?.composeFormat || 'html',
        attachments: attachments,
        // The quote keeps the original's inline images, and the composer
        // shows them from the original's own parts.
        quoteSource: { mailbox: this.message.Mailbox || this.mailbox, uid: String(this.message.UID), structure: this.message.BodyStructure },
        ...sender,
        ...reply
      });
      return;
    }
    if (action === 'editAsNew') {
      this._closePopup();
      return this._handleEditDraft(undefined, true);
    }
    if (action === 'showPlaintext' || action === 'showHtml') {
      this.localPreferredView = action === 'showPlaintext' ? 'text' : 'html';
      this._closePopup();
      // The bodies in hand are read again in the other view, and the toggle
      // ends when they have been. It re-opened the message instead, without
      // waiting: the conversation collapsed to the open card and was asked for
      // again, and a read in the old view could land after the new one. A card
      // never expanded has no body to switch; one whose read failed is read
      // again, in the new view.
      await Promise.all(this.threadItems
        .filter(item => item.content || item.loading || item.loadFailed)
        .map(item => this.fetchItemBody(item)));
      return;
    }
    if (action === 'print') {
      const remoteParam = this.allowRemoteResources ? '&remote=1' : '';
      window.open('#/print?mailbox=' + encodeURIComponent(this.mailboxOfMessage(this.message)) + '&uid=' + this.message.UID + remoteParam, '_blank');
      this._closePopup();
      return;
    }
    this._closePopup();
    if (this.toolbarIsConversation) {
      // Above the cards, every verb is about the conversation — see
      // `toolbarIsConversation`. Deleting ONE message is the card's own Delete.
      if (action === 'markUnread') {
        const unread = this.unreadKeys;
        if (unread.length > 0) return void this.markMembersRead(unread);
        // All of it is read, so the toggle means "mark unread", and a
        // conversation is marked unread on the message the list opened.
      } else {
        this.dispatchEvent(new CustomEvent<ReaderActionDetail>('action', {
          detail: { action, folder, uids: this.conversationUids },
        }));
        return;
      }
    }
    this.dispatchEvent(new CustomEvent<ReaderActionDetail>('action', { detail: { action, folder } }));
  }

  /**
   * The open message is a draft, whether by its own flag or by the folder it
   * is read in. See {@link toolbarIsConversation} for why that matters.
   */
  private get openIsUnsent(): boolean {
    if (!this.message) return false;
    return isUnsent(this.message) || mailboxRoleByName(this.mailbox || '', this.mailboxes) === 'drafts';
  }

  /**
   * Whether the toolbar is about the CONVERSATION rather than one message.
   *
   * With a conversation on screen the header above the cards is a subject, not
   * a message, and a control up there cannot say which card it means. It used to
   * mean the "open" one — the message the URL names, which nothing on screen
   * marks — so Archive filed that one message out of a conversation of five,
   * and the rest stayed in the folder. The rule is positional now: what sits
   * above the cards acts on all of them, and what acts on one message is in that
   * message's own menu.
   *
   * "All of them" is the conversation's messages in the folder being viewed —
   * the thread the list row stands for. The replies shown from Sent stay where
   * they are: archiving a conversation out of the Inbox is not a reason to file
   * away what you sent.
   *
   * Four cases keep the toolbar they had. A single message is its own
   * conversation. A bulk selection makes the toolbar about the checked rows. A
   * draft, read among the messages it answers, is what the user came for —
   * "Discard draft" must go on meaning the draft. And a view that is not one
   * folder, such as a search across all of them, has no messages "in the
   * folder being viewed" for a conversation verb to take.
   */
  get toolbarIsConversation(): boolean {
    const isBulk = this.selectedCount > 0;
    return !isBulk && this.threadItems.length > 1 && !this.openIsUnsent && this.conversationItems.length > 0;
  }

  /** The conversation's messages filed in the folder being viewed. */
  private get conversationItems(): ThreadMessageItem[] {
    return this.threadItems.filter(item => item.message && item.mailbox === this.mailbox);
  }

  /** Their UIDs — the operand of every verb on the conversation's toolbar. */
  get conversationUids(): string[] {
    return this.conversationItems.map(item => String(item.message.UID));
  }

  /** The keys of the conversation's messages nobody has read yet. */
  private get unreadKeys(): string[] {
    return this.threadItems
      .filter(item => item.message && !item.message.Flags?.includes(FLAG_SEEN) && !isUnsent(item.message))
      .map(item => this.itemKey(item));
  }

  /** The explicit mark-read shortcut's operand, without the toolbar's unread toggle. */
  get markReadTargetKeys(): string[] {
    if (this.toolbarIsConversation) return this.unreadKeys;
    return this.message?.UID ? [this.keyOf(this.message)] : [];
  }

  /**
   * Which way the toolbar's read toggle points — true for "Mark as read" — by
   * what the toolbar is about: the checked rows, the conversation, or the open
   * message. Over a conversation it is "Mark as read" while ANY of it is unread,
   * because that is when the list shows the row bold.
   */
  get readToggleMarksRead(): boolean {
    if (this.selectedCount > 0) return this.allSelectedUnread;
    if (this.toolbarIsConversation) return this.unreadKeys.length > 0;
    return !this.message?.Flags?.includes(FLAG_SEEN);
  }

  /** Whether the tag is on what the toolbar is about: every checked row, every
   * message of the conversation in this folder, or the open message. */
  private hasTag(tag: string): boolean {
    const lower = tag.toLowerCase();
    const carries = (flags: string[] | undefined) => !!flags?.some((f: string) => f.toLowerCase() === lower);
    if (this.selectedCount > 0) return carries(this.commonTags);
    if (this.toolbarIsConversation) {
      const members = this.conversationItems;
      return members.length > 0 && members.every(item => carries(item.message.Flags));
    }
    return carries(this.message?.Flags);
  }

  private _handleTag(tag: string) {
    // The operand the toolbar is drawn for. render() shows the bulk toolbar, with
    // the checked rows' common tags, as soon as any row is checked, and the page
    // applies the action to those rows; deciding from the open message until MORE
    // than one was checked meant a click on a single checked row could do nothing.
    const uids = this.toolbarIsConversation ? this.conversationUids : undefined;
    this.dispatchEvent(new CustomEvent<ReaderActionDetail>('action', {
      detail: { action: this.hasTag(tag) ? 'removeTag' : 'addTag', folder: tag, uids },
    }));
  }

  private _handleRemoveAllTags() {
    const isBulk = this.selectedCount > 0; // the same operand as _handleTag

    let tags: string[];
    if (isBulk) {
      // Union of removable keywords across all selected messages, a checked
      // thread's older messages included.
      tags = removableTagsOf(this.messages
        .flatMap(m => [m, ...(m.SubMessages || [])])
        .filter(m => this.selectedKeys.has(this.keyOf(m))));
    } else if (this.toolbarIsConversation) {
      tags = removableTagsOf(this.conversationItems.map(item => item.message));
    } else {
      tags = getRemovableTags(this.message?.Flags);
    }

    if (tags.length === 0) return;
    const uids = !isBulk && this.toolbarIsConversation ? this.conversationUids : undefined;
    this.dispatchEvent(new CustomEvent<ReaderActionDetail>('action', { detail: { action: 'removeTag', tags, uids } }));
  }

  @state()
  private localPreferredView: 'html' | 'text' | null = null;

  @state()
  private hasHtml: boolean = false;

  @state()
  private hasText: boolean = false;

  @property({ type: String }) mailbox = FOLDER_INBOX;
  @property({ type: Object }) message: any = null;
  @property({ type: Array }) messages: any[] = [];
  /** The rows checked in the list, by {@link messageKey}. Under a whole-folder
   * selection these are the ones this page of it shows. */
  @property({ type: Object }) selectedKeys = new Set<string>();
  /** How many messages the selection holds: the checked rows, or a whole
   * folder the page is one listing of. What the toolbar is drawn for. */
  @property({ type: Number }) selectedCount = 0;
  @property({ type: Boolean }) allSelectedStarred = false;
  @property({ type: Boolean }) allSelectedUnread = false;
  @property({ type: Array }) commonTags: string[] = [];
  @property({ type: Boolean }) bulkProcessing = false;
  @property({ type: String }) layoutMode = 'vertical';
  @property({ type: Array }) mailboxes: any[] = [];

  @state() private content = '';
  @state() private mimeType = '';
  @state() private loading = false;
  /** The open message's body could not be read. See fetchItemBody. */
  @state() private loadFailed = false;
  @state() private activeBanners: any[] = [];
  private replyWith?: Partial<ComposerInstance>;
  private quote?: ReplyQuote;
  @state() private attachments: any[] = [];
  @state() private allowRemoteResources = false;
  @state() private hasRemoteResources = false;
  /** The cards whose sender is being added to the trusted senders. */
  @state() private addingSenders = new Set<string>();
  @state() private rawMessageHtml = '';
  private shownHtml = '';
  @state() private isScrolled = false;
  @state() private threadItems: ThreadMessageItem[] = [];
  @state() private _isThread = false;
  private _deferPropertySync = false;
  /**
   * The open message's conversation as the server has it: the thread in this
   * mailbox, and the replies filed in Sent, which the list cannot hold.
   */
  private _conversation: { key: string; messages: any[] } | null = null;
  private conversationGeneration = 0;
  /** Saves/deletes received while a conversation answer is on the wire. */
  private conversationReads = new Set<{
    key: string;
    generation: number;
    moves: Map<string, { uid: string; mailbox: string }>;
    removed: Set<string>;
    flags: Map<string, Map<string, 'add' | 'remove'>>;
  }>();

  /** The message the reader has already scrolled to, by key. Not `@state`: it
   * records what the DOM has done, and changing it must not schedule a render. */
  private scrolledToKey: string | null = null;
  /** The one pending scroll, so the last decision wins: an open scrolls to the
   * open card, and the conversation landing a moment later may know better. */
  private scrollTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * When each expanded, unread card is due to be marked read, by key — see
   * {@link syncReadTimers}. One map and one timer, so the cards a conversation
   * opens with expanded, which fall due together, go out as one write per folder.
   */
  private readDueAt = new Map<string, number>();
  private readTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Cards left unread by hand or after a refused mark-read stay unread while
   * open. Rendering them again must not automatically undo that choice or retry
   * the refused write. Opening the card again resumes automatic marking;
   * its menu and the toolbar can still mark it read by hand.
   */
  private readSuppressed = new Set<string>();
  /**
   * The messages of this conversation a card's Delete took away, by key. The
   * list holds them until it is read again, and every list change before
   * then put their cards back (see resolveThread).
   */
  private droppedKeys = new Set<string>();
  /** The card the page is about to open in place of the open one, which its
   * Delete took away (see stayOnCard). */
  private stayingOn: string | null = null;
  /** Refusals and their notice belong to this opening, including its requests. */
  private readGeneration = 0;
  private readRefusalSaid = false;

  private resetReadRefusals() {
    this.readGeneration++;
    this.readSuppressed.clear();
    this.readRefusalSaid = false;
  }

  private keyOf(msg: any): string {
    return messageKey(this.mailboxOfMessage(msg), msg?.UID);
  }

  /** The folder a message is in: its own, since a search across every folder
   * shows messages from several, and the viewed one otherwise. */
  private mailboxOfMessage(msg: any): string {
    return mailboxOf(msg, this.mailbox);
  }

  private itemKey(item: ThreadMessageItem): string {
    return messageKey(item.mailbox, item.message?.UID);
  }

  private isOpenItem(item: ThreadMessageItem): boolean {
    return !!this.message && this.itemKey(item) === this.keyOf(this.message);
  }

  /** The messages the list shows, which its flag events and updates are about. */
  private listedKeys(): Set<string> {
    const keys = new Set<string>();
    for (const m of this.messages || []) {
      keys.add(this.keyOf(m));
      for (const sub of m.SubMessages || []) keys.add(this.keyOf(sub));
    }
    return keys;
  }

  private cardId(item: ThreadMessageItem): string {
    return `thread-card-${encodeURIComponent(item.mailbox)}-${item.message?.UID}`;
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('external-message-flags-changed', this._handleExternalFlagsChanged);
    window.addEventListener('draft-discarded', this._handleDraftDiscarded);
    window.addEventListener('draft-autosaved', this._handleDraftAutosaved);
    trustedSendersStore.addEventListener('change', this._handleTrustedSendersChange);
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.settingsStore?.addEventListener('change', this._handleSettingsChange);
    });
  }

  disconnectedCallback() {
    this.conversationGeneration++;
    this.settingsStore?.removeEventListener('change', this._handleSettingsChange);
    trustedSendersStore.removeEventListener('change', this._handleTrustedSendersChange);
    window.removeEventListener('external-message-flags-changed', this._handleExternalFlagsChanged);
    // A timer that outlived the element would mark mail read for a reader
    // nobody is looking at.
    this.readDueAt.clear();
    this.resetReadRefusals();
    // Nor does a reader that has left the page go on reading bodies nobody
    // asked for. The queue is drained one at a time (see queueItemBody), so
    // what is left of it would keep a connection to the mail server busy for a
    // conversation that is no longer on screen. For a session without a
    // background connection (turned off, or refused by the mail server), that
    // is the session's own: the same competition the drop-on-open exists to
    // prevent, for an element that cannot even show what it reads.
    this.prefetchQueue = [];
    if (this.readTimer) clearTimeout(this.readTimer);
    this.readTimer = null;
    if (this.scrollTimer) clearTimeout(this.scrollTimer);
    this.scrollTimer = null;
    window.removeEventListener('draft-discarded', this._handleDraftDiscarded);
    window.removeEventListener('draft-autosaved', this._handleDraftAutosaved);
    super.disconnectedCallback();
  }

  /**
   * A draft was discarded from its composer — possibly one on screen here.
   *
   * The composer deletes it and the list re-syncs, and the re-sync takes the
   * row away but never closes the reader: the page keeps the open message
   * whether or not the new list still holds it. So Edit Draft, then Discard,
   * left the deleted draft open. A card for it goes here, as a card's own
   * Delete takes it; the open message closes the reader, as Back does.
   */
  private _handleDraftDiscarded = (e: Event) => {
    const detail = (e as CustomEvent<{ mailbox?: string; uid?: string }>).detail;
    if (!detail?.mailbox || !detail.uid || !this.message) return;
    const key = messageKey(detail.mailbox, detail.uid);
    for (const read of this.conversationReads) read.removed.add(key);
    if (this.threadItems.some(item => this.itemKey(item) === key)) this.dropCard(key);
    if (this.keyOf(this.message) === key) this.dispatchEvent(new CustomEvent('close'));
  };

  /**
   * A draft on screen here was saved again, which stores it under a new UID
   * and deletes the old one.
   *
   * The page follows the save in its list and in the open message, but the
   * conversation the server named and the cards drawn from it kept the old
   * UID. With the draft open, the conversation no longer matched it and
   * collapsed to the draft alone, the draft's card emptied until it was read
   * again; with another message open, the old draft came back as a second card
   * beside the list's new one; and a discard, named by the new UID, left the
   * card on screen. The draft is renumbered here, before the page's update
   * arrives, its card keeping what it has loaded.
   */
  private _handleDraftAutosaved = (e: Event) => {
    const detail = (e as CustomEvent<{ oldUid?: string; oldMailbox?: string; newUid?: string | number; mailbox?: string }>).detail;
    if (!detail?.oldUid || detail.newUid == null || !detail.mailbox) return;
    const mailbox = detail.mailbox;
    const uid = String(detail.newUid);
    const from = messageKey(detail.oldMailbox || mailbox, detail.oldUid);
    const to = messageKey(mailbox, uid);
    if (from === to) return;
    for (const read of this.conversationReads) {
      read.moves.set(from, { mailbox, uid });
      if (read.key === from) read.key = to;
    }
    const renumbered = (m: any) => ({ ...m, UID: uid, Mailbox: mailbox });

    if (this._conversation && (this._conversation.key === from || this._conversation.messages.some(m => this.keyOf(m) === from))) {
      this._conversation = {
        key: this._conversation.key === from ? to : this._conversation.key,
        messages: this._conversation.messages.map(m => (this.keyOf(m) === from ? renumbered(m) : m)),
      };
    }
    const readAgain: ThreadMessageItem[] = [];
    this.threadItems = this.threadItems.map(item => {
      if (this.itemKey(item) !== from) return item;
      const next = { ...item, mailbox, message: renumbered(item.message), stale: true };
      if (item.loading || this.bodyLoads.has(from)) readAgain.push(next);
      return next;
    });
    if (readAgain.length) {
      // An old response must not put the deleted UID back, or leave the new
      // card's loader waiting on a read keyed by a UID it no longer has.
      this.bodyReads.set(from, (this.bodyReads.get(from) ?? 0) + 1);
      this.bodyLoads.delete(from);
      this.prefetchQueue = this.prefetchQueue.filter(item => this.itemKey(item) !== from);
      const accountGeneration = MessageCache.generation();
      const openWasReplaced = !!this.message && this.keyOf(this.message) === from;
      for (const item of readAgain) {
        void this.fetchItemBody(item, !item.expanded, true).then(() => {
          // The first body may have been replaced before it could ask for
          // the conversation. Continue that opening from the saved draft.
          if (openWasReplaced && !this._conversation && this.isConnected
              && accountGeneration === MessageCache.generation()
              && this.message && this.keyOf(this.message) === to) void this.loadConversation(this.message);
        });
      }
    }
    if (this.scrolledToKey === from) this.scrolledToKey = to;
  };

  private _handleExternalFlagsChanged = (e: Event) => {
    const customE = e as CustomEvent;
    if (!customE.detail) return;
    const { keys, flag, action } = customE.detail;
    if (!this.threadItems || this.threadItems.length === 0) return;

    const named = new Set<string>(keys);
    for (const key of named) this.patchConversationFlag(key, flag, action);
    if (flag === FLAG_SEEN) {
      for (const key of named) {
        if (action === 'remove') this.readSuppressed.add(key);
        else this.readSuppressed.delete(key);
      }
    }
    let updated = false;
    for (let i = 0; i < this.threadItems.length; i++) {
      const item = this.threadItems[i];
      if (item.message && named.has(this.itemKey(item))) {
        const oldFlags = item.message.Flags || [];
        const hasFlag = oldFlags.includes(flag);
        if (action === 'add' && !hasFlag) {
          this.threadItems[i] = {
            ...item,
            message: {
              ...item.message,
              Flags: [...oldFlags, flag]
            }
          };
          updated = true;
        } else if (action === 'remove' && hasFlag) {
          this.threadItems[i] = {
            ...item,
            message: {
              ...item.message,
              Flags: oldFlags.filter((f: string) => f !== flag)
            }
          };
          updated = true;
        }
      }
    }

    if (updated) {
      this.threadItems = [...this.threadItems];
      this.requestUpdate();
      if (this.message && named.has(this.keyOf(this.message))) {
        const hasFlag = this.message.Flags?.includes(flag);
        if (action === 'add' && !hasFlag) {
          this.message.Flags = [...(this.message.Flags || []), flag];
        } else if (action === 'remove' && hasFlag) {
          this.message.Flags = this.message.Flags.filter((f: string) => f !== flag);
        }
        this.message = { ...this.message };
      }
    }
  };

  static styles = [
    motionStyles,
    popupStyles,
    messageActionsStyles,
    mixedScriptStyles,
    css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .toolbar {
      padding: 0 16px;
      gap: 12px;
      background: var(--bg-primary, #fff);
    }

    .desktop-attachments {
      display: block;
    }

    .mobile-attachments {
      display: none;
    }

    .toolbar-spacer {
      flex: 1;
    }

    .folder-selector {
      display: block;
      width: 100%;
    }

    .reader-header {
      padding: 16px;
      border-bottom: 1px solid var(--border-color);
    }

    .reader-subject {
      font-family: var(--font-heading);
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 20px;
      display: flow-root;
      word-break: break-word;
    }

    .tag-pills {
      float: inline-end;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-inline-start: 12px;
      margin-bottom: 4px;
    }

    .reader-meta {
      display: flex;
      flex-direction: column;
    }

    .reader-meta-avatar {
      width: 40px;
      height: 40px;
      border-radius: var(--round-radius, 50%);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-weight: 600;
      font-size: 14px;
      flex-shrink: 0;
    }

    .reader-sender-block {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }

    .reader-sender-left {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .avatar-container {
      display: inline-flex;
      flex-shrink: 0;
    }

    .reader-sender-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .reader-sender-line {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 8px;
    }

    .reader-sender-name {
      font-weight: 600;
      font-size: 14px;
      line-height: 1.2;
    }

    .reader-recipients-block {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .reader-recipients {
      display: flex;
      align-items: baseline;
    }

    .reader-recipients-label {
      font-size: 14px;
      font-weight: 600;
      color: var(--text-color);
      min-width: 40px;
      white-space: nowrap;
      text-align: end;
      margin-inline-end: 16px;
      line-height: 1.5;
      flex-shrink: 0;
    }

    .reader-recipients-list {
      line-height: 1.5;
      font-size: 14px;
      flex: 1;
      min-width: 0;
    }

    .reader-recipients-list alps-recipient-pill:not(:last-child)::after {
      content: ", ";
      color: var(--text-color);
      white-space: pre;
    }

    .reader-date {
      font-family: var(--font-label);
      font-size: 13px;
      color: var(--text-muted);
    }

    .desktop-date-container {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
    }

    .reader-size {
      font-family: var(--font-label);
      font-size: 11px;
      color: var(--text-muted);
      white-space: nowrap;
    }

    .mobile-date-container {
      display: none;
    }

    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    .empty-reader-state {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: var(--text-muted);
    }

    .empty-reader-state.bulk {
      gap: 16px;
    }

    /* Decoration, drawn as alps-icon-btn draws its icon, without the button. */
    .selection-icon {
      display: flex;
      padding: 6px;
    }

    .bulk-spinner-container {
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 8px;
    }

    .mobile-spacer {
      display: none;
    }

    .mobile-only {
      display: none;
    }

    .undisclosed-recipients {
      color: var(--text-muted);
      font-size: 14px;
      margin-top: 4px;
    }

    .reader-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: auto;
      min-height: 0;
    }

    .loading-overlay {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
    }

    .loading-state {
      display: flex;
      align-items: center;
      color: var(--text-muted);
    }

    .gpg-downloads {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0 12px;
    }

    .reader-content-wrapper {
      flex: 1;
      min-height: 0;
    }

    .reader-iframe {
      width: 100%;
      min-height: 100%;
      border: none;
      display: block;
    }

    .reader-empty-body {
      padding: 24px;
      color: var(--text-muted);
      font-style: italic;
      text-align: center;
    }

    .reader-text-wrapper {
      padding: 24px;
    }

    .reader-load-error {
      padding: 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      color: var(--text-muted);
      text-align: center;
    }

    /* A plain-text body has no markup to say which way it runs. Each
       paragraph takes the direction of its own first letter, so a Hebrew or
       Arabic line reads right to left beside English ones. */
    .reader-preformatted {
      white-space: pre-wrap;
      unicode-bidi: plaintext;
      font-family: inherit;
      margin: 0;
      color: inherit;
    }

    /* Links found in a plain-text body (utils/linkify.ts). A URL has no spaces
       to wrap at, so it may break anywhere rather than widen the pane. */
    .reader-preformatted a {
      color: var(--accent-color);
      overflow-wrap: anywhere;
    }

    @media (max-width: 768px) {
      .desktop-only {
        display: none !important;
      }

      .desktop-spacer {
        display: none !important;
      }

      .mobile-spacer {
        flex: 1;
        display: block;
      }

      .toolbar-separator.mobile-only {
        display: block;
      }

      .reader-recipients.mobile-only {
        display: flex;
      }

      .desktop-attachments {
        display: none;
      }

      .mobile-attachments {
        display: block;
        flex-shrink: 0;
      }

      .reader-header {
        padding: 16px;
      }

      .reader-text-wrapper {
        padding: 16px;
      }

      .desktop-date {
        display: none;
      }

      .mobile-date-container {
        display: flex;
        align-items: baseline;
        gap: 8px;
      }

      .mobile-date {
        display: block;
        font-weight: normal;
        font-size: 13px;
        line-height: 1.2;
        color: var(--text-primary);
      }

      .mobile-size {
        font-size: 11px;
        color: var(--text-muted);
        line-height: 1.2;
        margin-top: 2px;
        font-weight: normal;
      }
    }

    /* The messages, one under the other across the pane, each ending in its
       own rule (see alps-thread-card); this one stands above the first. */
    .thread-container {
      display: flex;
      flex-direction: column;
      border-block-start: 1px solid var(--border-color);
    }

    /* The subject, and at its end the button that opens every message. */
    .reader-header.thread-header-grouped {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      border-block-end: none;
      padding-block-end: 0;
    }

    .thread-header-grouped .reader-subject {
      flex: 1;
      min-inline-size: 0;
    }

    .thread-header-grouped .expand-all {
      flex: none;
      /* The button is taller than the subject's first line: centred on it. */
      margin-block-start: -4px;
    }

    /* Lined up with the messages above it, and wrapping rather than
       shrinking: three labels do not fit a narrow pane in German. */
    .conversation-reply {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding-block: 16px 24px;
      padding-inline: 16px;
    }
  `];

  /**
   * Lifecycle method called by Lit before the component updates.
   * Intercepts changes to the 'message' or 'mailbox' properties to determine if the local state
   * (like view preferences) should be reset and the message body re-fetched from the backend.
   * 
   * @param changedProperties Map of properties that changed and their previous values.
   */
  updated(changedProperties: Map<string, any>) {
    if (!changedProperties.has('message')) return;
    if (!this.message) {
      this.scrolledToKey = null;
      return;
    }
    // By the message's IDENTITY, not by the property having been reassigned.
    // The open message is handed down again after every flag change and every
    // body load, and scrolling each time took the pane back to the open card
    // from wherever the user was reading.
    const key = this.keyOf(this.message);
    if (key === this.scrolledToKey) return;
    this.scrolledToKey = key;
    this.scrollToCard(key);
  }

  /** Brings a card to the top of the pane after the render that put it there,
   * replacing whatever scroll was pending. */
  private scrollToCard(key: string) {
    if (this.scrollTimer) clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      this.scrollTimer = null;
      const item = this.threadItems.find(entry => this.itemKey(entry) === key);
      const el = item ? this.shadowRoot?.getElementById(this.cardId(item)) : null;
      if (el) {
        el.scrollIntoView(scrollOptions({ behavior: 'smooth', block: 'start' }));
      }
    }, 50);
  }

  willUpdate(changedProperties: Map<string, any>) {
    const messageChanged = changedProperties.has('message');
    const mailboxChanged = changedProperties.has('mailbox');
    const messagesListChanged = changedProperties.has('messages');

    if (messageChanged || mailboxChanged) {
      const oldMessage = changedProperties.get('message');
      const oldMailbox = changedProperties.has('mailbox') ? changedProperties.get('mailbox') : this.mailbox;

      if (!this.message) {
        this.stayingOn = null;
        this.resetReadRefusals();
        this.localPreferredView = null;
        this.content = '';
        this.mimeType = '';
        this.rawMessageHtml = '';
        this.shownHtml = '';
        this.loading = false;
        this.loadFailed = false;
        this.allowRemoteResources = false;
        this.hasRemoteResources = false;
        this.hasHtml = false;
        this.hasText = false;
        this.activeBanners = [];
        this.replyWith = undefined;
        this.quote = undefined;
        this.threadItems = [];
      } else {
        // By key, not UID: a search of all mailboxes lists the same UID from
        // several folders, and moving between two of them kept the first body.
        const isNewMessage = !oldMessage || this.keyOf(oldMessage) !== this.keyOf(this.message) || oldMailbox !== this.mailbox;

        // Asked about once, by the next message opened.
        const stayingOn = isNewMessage ? this.stayingOn : null;
        if (isNewMessage) this.stayingOn = null;
        if (stayingOn && stayingOn === this.keyOf(this.message) && oldMailbox === this.mailbox &&
            this.threadItems.some(item => this.itemKey(item) === stayingOn)) {
          this.stayOnCard(this.message);
        } else if (isNewMessage) {
          this.resetReadRefusals();
          this.localPreferredView = null;
          this.fetchMessageBody(this.message, this.message._isAutosaveUpdate);
        } else {
          // Message is same, but properties updated (e.g. flags), or message list changed.
          // The parent might pass down a list-level message that lacks BIMI state, so preserve it.
          if (oldMessage) {
            if (oldMessage.HasBimiPotential && !this.message.HasBimiPotential) {
              this.message = { ...this.message, HasBimiPotential: true };
            }
            if (oldMessage.HasBimiFailed && !this.message.HasBimiFailed) {
              this.message = { ...this.message, HasBimiFailed: true };
            }
          }
          this.resolveThread(this.message);

          if (this.message._isAutosaveUpdate && oldMessage && this.message !== oldMessage) {
            this.fetchMessageBody(this.message, true);
          }
        }
      }
    } else if (messagesListChanged && this.message) {
      // Message list changed, re-resolve thread synchronously to pick up any replies or changes.
      this.resolveThread(this.message);
    }

    // Last, so it sees the cards this update settled on. Everything that can
    // change the answer is reactive — the open message, which cards are
    // expanded, their flags, the checked rows — so this one call is every call.
    this.syncReadTimers();
  }

  /**
   * Reading a card marks it read — by the same setting, and after the same
   * delay, as opening a message does.
   *
   * It did not used to, at all. The page marks the OPEN message read and
   * nothing else, so every other message of a conversation stayed unread
   * however thoroughly it was read: expand it, read it, and its row in the list
   * was still bold.
   *
   * A reconcile rather than a call wherever a card opens, because the condition
   * has several moving parts — expanded, unread, not the open message, cards on
   * screen — and any of them can change on its own: a card collapsed before its
   * delay is up, rows checked so the cards give way to the selection. Asked
   * again after every update, none of them needs its own cancel.
   *
   * The open message is left to the page, whose timer it is: two timers on one
   * message would be two writes and two owners.
   */
  private syncReadTimers() {
    // A late flag rollback can still request a render after disconnection.
    if (!this.isConnected) return;
    const delaySec = this.settingsStore?.getState()?.markReadTimeout ?? 0;
    const isBulk = this.selectedCount > 0;
    // A card left unread is asked about afresh when it is next opened.
    for (const key of [...this.readSuppressed]) {
      if (!this.threadItems.some(item => item.expanded && this.itemKey(item) === key)) this.readSuppressed.delete(key);
    }
    const wanted = new Set<string>();
    // `< 0` is the setting's "never mark as read automatically".
    if (delaySec >= 0 && this.threadItems.length > 1 && !isBulk) {
      for (const item of this.threadItems) {
        if (!item.message || !item.expanded || this.isOpenItem(item)) continue;
        if (item.message.Flags?.includes(FLAG_SEEN) || isUnsent(item.message)) continue;
        if (this.readSuppressed.has(this.itemKey(item))) continue;
        wanted.add(this.itemKey(item));
      }
    }

    let changed = false;
    for (const key of [...this.readDueAt.keys()]) {
      if (!wanted.has(key)) changed = this.readDueAt.delete(key) || changed;
    }
    // Due from when the card OPENED: a card already waiting keeps its deadline,
    // or every unrelated render would push a half-read message's back.
    for (const key of wanted) {
      if (this.readDueAt.has(key)) continue;
      this.readDueAt.set(key, Date.now() + delaySec * 1000);
      changed = true;
    }
    if (changed) this.armReadTimer();
  }

  private armReadTimer() {
    if (this.readTimer) clearTimeout(this.readTimer);
    this.readTimer = null;
    if (this.readDueAt.size === 0) return;
    // Always a timer, even for "immediately": this runs inside an update, and a
    // write — with the events it sends the page — must not start mid-render.
    const wait = Math.max(0, Math.min(...this.readDueAt.values()) - Date.now());
    this.readTimer = setTimeout(() => this.flushReadDue(), wait);
  }

  private flushReadDue() {
    this.readTimer = null;
    const now = Date.now();
    const due = [...this.readDueAt].filter(([, at]) => at <= now).map(([key]) => key);
    for (const key of due) this.readDueAt.delete(key);
    // Asked of the cards as they are NOW: one may have been read elsewhere in
    // the meantime, or have left the conversation.
    const keys = due.filter((key) => {
      const item = this.threadItems.find((i) => this.itemKey(i) === key);
      return !!item && item.expanded && !item.message?.Flags?.includes(FLAG_SEEN) && !this.readSuppressed.has(key);
    });
    if (keys.length > 0) void this.markMembersRead(keys, false);
    this.armReadTimer();
  }

  /**
   * Sets or clears a flag on one message of the conversation, everywhere this
   * reader keeps a copy of it: its card, the conversation the server returned,
   * and the open message.
   *
   * All three, because `resolveThread` rebuilds the cards from the list's rows
   * and from that conversation on every list change. Painted on the card alone,
   * a message from Sent or from another page of the list went back to its old
   * flags the next time the list moved — and a card marked read went back to
   * unread, due to be marked read again.
   */
  /**
   * Sets or clears a flag on one message of the conversation the server
   * returned. The cards are rebuilt from it on every list change, and those
   * the list does not hold (replies from Sent, members on other pages) took
   * their flags from it: a change made on the card alone went back.
   */
  private patchConversationFlag(key: string, flag: string, action: 'add' | 'remove') {
    // A response already on the wire predates this paint too. Keep changes
    // only until that read settles, as with saved/deleted message identities.
    for (const read of this.conversationReads) {
      const flags = read.flags.get(key) ?? new Map();
      flags.set(flag, action);
      read.flags.set(key, flags);
    }
    if (!this._conversation) return;
    this._conversation = {
      ...this._conversation,
      messages: this._conversation.messages.map(m => {
        if (this.keyOf(m) !== key) return m;
        const flags: string[] = m.Flags || [];
        if ((action === 'add') === flags.includes(flag)) return m;
        return { ...m, Flags: action === 'add' ? [...flags, flag] : flags.filter((f: string) => f !== flag) };
      }),
    };
  }

  private patchMemberFlag(key: string, flag: string, action: 'add' | 'remove') {
    const apply = (msg: any) => {
      const flags: string[] = msg?.Flags || [];
      const has = flags.includes(flag);
      if ((action === 'add') === has) return msg;
      return { ...msg, Flags: action === 'add' ? [...flags, flag] : flags.filter((f: string) => f !== flag) };
    };
    const idx = this.threadItems.findIndex(item => this.itemKey(item) === key);
    if (idx !== -1) {
      const item = this.threadItems[idx];
      const message = apply(item.message);
      if (message !== item.message) {
        this.threadItems[idx] = { ...item, message };
        this.threadItems = [...this.threadItems];
      }
    }
    this.patchConversationFlag(key, flag, action);
    // In place, as the card's star does: the page owns this object, and a new
    // one assigned here would be the open message changing under it.
    if (this.message && this.keyOf(this.message) === key) {
      this.message.Flags = apply(this.message).Flags;
      this.requestUpdate();
    }
  }

  /**
   * Marks messages of the open conversation read: all of its unread for the
   * toolbar's "Mark as read", one for a card's own, and whichever have been read
   * for long enough (see {@link syncReadTimers}). One write per folder, since a
   * UID means nothing outside its own.
   *
   * A refused write leaves its cards unread, and is said: each time for a mark
   * asked for by hand, once per open message for the reader's own.
   */
  private async markMembersRead(keys: string[], byHand = true) {
    const generation = this.readGeneration;
    const named = new Set(keys);
    const byMailbox = new Map<string, string[]>();
    for (const item of this.threadItems) {
      if (!item.message || !named.has(this.itemKey(item))) continue;
      const uids = byMailbox.get(item.mailbox) ?? [];
      uids.push(String(item.message.UID));
      byMailbox.set(item.mailbox, uids);
    }
    const listed = this.listedKeys();
    const paint = (mailbox: string, uids: string[], action: 'add' | 'remove') => {
      for (const uid of uids) {
        const key = messageKey(mailbox, uid);
        // The list first, and only about a listed message — and it has to hear
        // before the patch below, which changes the open message in place: the
        // page shares that object with its row, and a row that already carries
        // the flag is one the page does not repaint.
        //
        // And only while this reader is still on the page. The write below is
        // awaited, so its revert can land after the element has gone, and an
        // event from an element with no ancestors bubbles to nobody: the paint
        // it would undo belongs to a list that stopped listening.
        if (listed.has(key) && this.isConnected) {
          this.dispatchEvent(new CustomEvent('message-flags-changed', {
            detail: { uid, mailbox, flag: FLAG_SEEN, action },
            bubbles: true,
            composed: true,
          }));
        }
        this.patchMemberFlag(key, FLAG_SEEN, action);
      }
    };

    let refused = false;
    await messageSync.afterWrites(async () => {
      await Promise.all([...byMailbox].map(async ([mailbox, uids]) => {
        for (const uid of uids) this.readSuppressed.delete(messageKey(mailbox, uid));
        paint(mailbox, uids, 'add');
        let result: FlagResult = { ok: false };
        try {
          result = await messageOperations.setFlag(mailbox, uids, [FLAG_SEEN], 'add');
        } catch (err) {
          Logger.error('Failed to mark conversation messages read', err);
        }
        // A response from a previous opening still rolls its own flags back,
        // but must not suppress this opening's attempts or failure notice.
        if (!result.ok && generation === this.readGeneration) {
          for (const uid of uids) {
            this.readSuppressed.add(messageKey(mailbox, uid));
          }
        }
        if (result.ok) return;
        paint(mailbox, uids, 'remove');
        // A session that ended is said by the sign-in screen it goes to.
        if (result.reason !== 'auth') refused = true;
      }));
    });
    if (refused) this.sayReadRefused(byHand, generation);
  }

  private sayReadRefused(byHand: boolean, generation: number) {
    if (!this.isConnected || generation !== this.readGeneration) return;
    if (!byHand) {
      if (this.readRefusalSaid) return;
      this.readRefusalSaid = true;
    }
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: { message: this.i18nStore?.t('toast.flagChangeFailed') || 'Could not update the messages', type: 'error', duration: 4000 },
    }));
  }

  /**
   * Expands the messages nobody has read, and says which one reading starts at.
   *
   * A conversation used to open with ONE card expanded — the open message — so
   * the mail not yet seen looked like the mail already read, apart from a bold
   * sender, and each had to be found and clicked.
   *
   * On the OPEN only, from the conversation's first answer. Mail that arrives in
   * a conversation already on screen stays collapsed: expanded, it would be
   * marked read by a reader sitting in a background tab. Nor for a draft read
   * among the messages it answers: the draft is what the user came for.
   *
   * Bounded — see {@link UNREAD_EXPAND_LIMIT}.
   */
  private expandUnreadOnOpen(): string | undefined {
    if (this.openIsUnsent) return undefined;
    const unread = this.threadItems.filter(item =>
      item.message && !item.message.Flags?.includes(FLAG_SEEN) && !isUnsent(item.message));
    let changed = false;
    for (const item of unread.slice(0, UNREAD_EXPAND_LIMIT)) {
      if (item.expanded) continue;
      item.expanded = true;
      changed = true;
      if (!item.content && !item.loading) {
        item.loading = true;
        // Queued, not fired: ten of these at once put the next thing the user
        // does behind ten answers (see queueItemBody).
        this.queueItemBody(item);
      }
    }
    if (changed) this.threadItems = [...this.threadItems];
    return unread[0] ? this.itemKey(unread[0]) : undefined;
  }

  /** The conversation has been read from the server (or could not be): open
   * the unread, and start where reading starts — which is not always the open
   * message, since a bold row can be bold for an OLD message. */
  private settleOpenedConversation() {
    if (!this.message || this.threadItems.length < 2) return;
    const firstUnread = this.expandUnreadOnOpen();
    if (firstUnread && firstUnread !== this.keyOf(this.message)) this.scrollToCard(firstUnread);
  }



  /**
   * Allows the loading of remote resources (such as tracking pixels or external images)
   * for the currently viewed message. Re-sanitizes the raw HTML with the restriction lifted.
   */
  private loadRemoteResources() {
    // Nothing is held back that may be loaded: see `blockRemote`.
    if (!this.hasRemoteResources) return;
    this.allowRemoteResources = true;
    // Guarded on `this.message`, not just the HTML. The banner this runs from
    // renders only alongside an open message, so it is true today — but that is
    // a promise about a render arm kept in another method, and the sanitizer
    // builds every `cid:` image URL out of this UID: broken, it silently mints
    // `/messages/undefined/raw?part=…` for each inline image.
    if (this.message && this.shownHtml) {
      // Reset BEFORE re-sanitizing, so the count reflects this pass. Left at
      // `true` from the blocked pass, the "load remote content" banner stayed
      // on screen after the user had already loaded it.
      this.hasRemoteResources = false;
      this.content = sanitizeMessageHTML(this.shownHtml, {
        mailbox: this.mailboxOfMessage(this.message),
        messageUid: this.message.UID,
        allowRemoteResources: this.allowRemoteResources,
        messageStructure: this.message.BodyStructure,
        onRemoteResourceBlocked: () => { this.hasRemoteResources = true; }
      });
      // Keep the conversation card for this message in step, or it goes on
      // showing the blocked copy behind the pane that just unblocked.
      const item = this.threadItems.find(entry => this.isOpenItem(entry));
      if (item) {
        item.allowRemoteResources = true;
        item.content = this.content;
        item.hasRemoteResources = this.hasRemoteResources;
        this.updateThreadItemReference(item);
      }
    }
  }

  private resolveThread(msg: any) {
    if (!msg) return;

    const enableThreading = this.settingsStore?.getState()?.enableThreading ?? true;
    let threadMessages: any[] = [];
    let rootMsg: any = null;

    if (enableThreading && this.messages && this.messages.length > 0) {
      // Find the thread root message that contains msg (either directly or in SubMessages)
      const found = this.messages.find(m => this.keyOf(m) === this.keyOf(msg));
      if (found) {
        rootMsg = found;
      } else {
        for (const m of this.messages) {
          if (m.SubMessages && m.SubMessages.find((s: any) => this.keyOf(s) === this.keyOf(msg))) {
            rootMsg = m;
            break;
          }
        }
      }
    }

    if (rootMsg) {
      threadMessages = [rootMsg, ...(rootMsg.SubMessages || [])];
      threadMessages.sort((a, b) => {
        const dateA = a.Envelope?.Date ? new Date(a.Envelope.Date).getTime() : 0;
        const dateB = b.Envelope?.Date ? new Date(b.Envelope.Date).getTime() : 0;
        return dateA - dateB;
      });
    } else {
      // The root is not in the list, and that is no reason to collapse a
      // conversation already on screen. This runs again on every list change —
      // a background poll, new mail sliding the thread onto the next page — and
      // rebuilding from [msg] there shrank an open, loaded conversation to its
      // one opened message while it was being read. A different message, or
      // threading switched off, still starts from [msg].
      const loaded = enableThreading && this.threadItems.length > 1 &&
        this.threadItems.some(item => this.itemKey(item) === this.keyOf(msg))
        ? this.threadItems.map(item => ({ ...item.message, Mailbox: item.mailbox }))
        : null;
      threadMessages = loaded ?? [msg];
    }

    if (enableThreading && this._conversation?.key === this.keyOf(msg)) {
      const have = new Set(threadMessages.map(m => this.keyOf(m)));
      const extra = this._conversation.messages.filter(m => !have.has(this.keyOf(m)));
      if (extra.length > 0) {
        threadMessages = [...threadMessages, ...extra];
        threadMessages.sort((a, b) => {
          const dateA = a.Envelope?.Date ? new Date(a.Envelope.Date).getTime() : 0;
          const dateB = b.Envelope?.Date ? new Date(b.Envelope.Date).getTime() : 0;
          return dateA - dateB;
        });
      }
    }

    // Neither a stale list nor a conversation answer may restore a card
    // this opening has already deleted.
    if (this.droppedKeys.size > 0) {
      threadMessages = threadMessages.filter(m => !this.droppedKeys.has(this.keyOf(m)));
    }

    this._isThread = enableThreading && threadMessages.length > 1;

    const sentMailbox = sentMailboxName(this.mailboxes);
    const oldItems = this.threadItems || [];

    this.threadItems = threadMessages.map(m => {
      const isCurrent = this.keyOf(m) === this.keyOf(msg);
      const existing = oldItems.find(item => this.itemKey(item) === this.keyOf(m));

      if (existing) {
        // Null is an answer, the server's for a message with no flags, as
        // liveFlags reads it; only flags not given at all keep the card's.
        const mergedMessage = { ...m, Flags: m.Flags !== undefined ? (m.Flags ?? []) : (existing.message.Flags ?? []) };
        if (existing.message.HasBimiPotential) mergedMessage.HasBimiPotential = true;
        if (existing.message.HasBimiFailed) mergedMessage.HasBimiFailed = true;
        return {
          ...existing,
          message: mergedMessage
        };
      }

      return {
        message: m,
        content: '',
        mimeType: '',
        loading: false,
        attachments: [],
        rawMessageHtml: '',
        hasHtml: false,
        hasText: false,
        activeBanners: [],
        // Its own until its body arrives (see fetchItemBody), never the open card's.
        allowRemoteResources: this.settingsStore?.getState().showRemoteContent === 'always',
        hasRemoteResources: false,
        isSent: (this.mailbox || '').toLowerCase() === sentMailbox.toLowerCase() || (m.Mailbox || '').toLowerCase() === sentMailbox.toLowerCase(),
        mailbox: m.Mailbox || this.mailbox,
        expanded: isCurrent
      };
    });
  }

  private async fetchMessageBody(msg: any, silent = false) {
    if (msg) {
      msg._isAutosaveUpdate = false;
    }
    if (this.message) {
      this.message._isAutosaveUpdate = false;
    }
    if (!silent) {
      this.conversationGeneration++;
      this.content = '';
      this.mimeType = '';
      this.rawMessageHtml = '';
      this.shownHtml = '';
      this.loading = true;
      this.loadFailed = false;
      this.activeBanners = [];
      this.replyWith = undefined;
      this.quote = undefined;
      this.allowRemoteResources = this.settingsStore?.getState().showRemoteContent === 'always';
      this.hasRemoteResources = false;
      this.threadItems = [];
      this._conversation = null;
      this.droppedKeys.clear();
    }

    const openingGeneration = this.conversationGeneration;
    this.resolveThread(msg);
    // Whatever the previous conversation had left to read is not this one's.
    this.prefetchQueue = [];

    // The BODY first, and the conversation only once it has come back.
    //
    // Both were asked for here at once, the conversation first, and the server
    // answers a session's requests ONE AT A TIME: it holds a single IMAP
    // connection under a lock (see DoMailWithContext). So the message the user
    // had just opened waited on the whole conversation being read — a THREAD
    // over the mailbox, a search through Sent, an envelope for every member —
    // before its own text was fetched. The cards were on screen throughout,
    // drawn from the list's row; what the reader was waiting for was the one
    // message they clicked.
    //
    // Issuing it first is not enough — measured, it still came back second: the
    // two race for that lock, and the body's route does more before it asks for
    // one. So the conversation waits for the body, which costs it one round trip
    // and costs the reader nothing. It only ever ADDS to what the row already
    // showed (replies filed in Sent, members on other pages); nothing on screen
    // is waiting for it.
    const primaryItem = this.threadItems.find(item => this.itemKey(item) === this.keyOf(msg)) || this.threadItems[0];
    if (primaryItem) {
      primaryItem.loading = !silent;
      primaryItem.expanded = true;
      this._deferPropertySync = false;

      const read = this.bodyLoads.get(this.itemKey(primaryItem)) ?? this.fetchItemBody(primaryItem, false, silent);
      read.then(() => {
        // A reader that has left the page paints nobody. The answer can land
        // after the element is gone — a body still in flight when the user
        // moved on, or one released as the page came down — and repainting for
        // it draws this conversation's cards into a document that may not be
        // there any more.
        if (!this.isConnected) return;
        if (!this.message || this.keyOf(this.message) !== this.keyOf(msg)) {
          return;
        }
        this.requestUpdate();
      });
      // Whether it arrived or failed: a body that never comes must not cost the
      // reader its conversation.
      if (!silent) read.catch(() => { }).then(() => {
        if (this.isConnected && openingGeneration === this.conversationGeneration
            && this.message && this.keyOf(this.message) === this.keyOf(msg)) void this.loadConversation(msg);
      });
      return;
    }

    if (!silent) this.loadConversation(msg);
  }

  /**
   * Reads the bodies this reader asked for on its own — the unread members a
   * conversation opens expanded — one at a time.
   *
   * Ten of them went out at once, and the server answers one at a time, so the
   * next thing the user did (opening another message, expanding a card) queued
   * behind all ten. One in flight leaves that reader waiting for one body, and
   * the queue itself is dropped the moment another message is opened, so a
   * conversation left behind stops competing with the one on screen.
   *
   * Only for bodies nobody asked for. A card the user expands is fetched
   * straight away, as it always was.
   */
  private prefetchQueue: ThreadMessageItem[] = [];
  private prefetching = false;

  private queueItemBody(item: ThreadMessageItem) {
    // A conversation whose answer lands after this reader has left the page
    // queues into nothing: `disconnectedCallback` empties the queue, and
    // without this a read in flight then re-filled it behind the clear.
    if (!this.isConnected) return;
    this.prefetchQueue.push(item);
    void this.drainPrefetch();
  }

  private async drainPrefetch() {
    if (this.prefetching) return;
    this.prefetching = true;
    try {
      while (this.prefetchQueue.length > 0) {
        const item = this.prefetchQueue.shift()!;
        // It may have been fetched since — by the user expanding it, or by a
        // re-resolve carrying the content over.
        if (item.content) continue;
        await this.fetchItemBody(item, true);
      }
    } finally {
      this.prefetching = false;
    }
  }

  /**
   * Asks the server for the open message's conversation, which holds what the
   * list cannot: the replies filed in Sent, and thread messages on other pages.
   * The cards already on screen stay as they are; the rest are added.
   */
  private async loadConversation(msg: any, opening = true) {
    const enableThreading = this.settingsStore?.getState()?.enableThreading ?? true;
    if (!enableThreading || !msg?.UID) return;
    const generation = ++this.conversationGeneration;
    const cacheGeneration = MessageCache.generation();
    const pending = { key: this.keyOf(msg), generation, moves: new Map<string, { uid: string; mailbox: string }>(), removed: new Set<string>(), flags: new Map<string, Map<string, 'add' | 'remove'>>() };
    this.conversationReads.add(pending);
    const renumbered = (message: any): any => {
      const seen = new Set<string>();
      let next = message;
      for (;;) {
        const key = this.keyOf(next);
        for (const [flag, action] of pending.flags.get(key) ?? []) {
          const flags: string[] = next.Flags ?? [];
          next = { ...next, Flags: action === 'add'
            ? (flags.includes(flag) ? flags : [...flags, flag])
            : flags.filter(f => f !== flag) };
        }
        const moved = pending.moves.get(key);
        if (!moved || seen.has(key)) return next;
        seen.add(key);
        next = { ...next, UID: moved.uid, Mailbox: moved.mailbox };
      }
    };
    const current = () => this.isConnected && generation === this.conversationGeneration
      && cacheGeneration === MessageCache.generation() && !!this.message
      && this.keyOf(this.message) === pending.key;
    const mailbox = msg.Mailbox || this.mailbox;
    if (opening && !this.mayHaveConversation(msg)) {
      this.conversationReads.delete(pending);
      if (current()) this.settleOpenedConversation();
      return;
    }
    try {
      const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/${msg.UID}/thread`);
      if (res.ok) {
        const data = await res.json();
        const messages = (Array.isArray(data?.Messages) ? data.Messages : [])
          .map(renumbered).filter((message: any) => !pending.removed.has(this.keyOf(message)));
        // Same reason as the body above: nothing on a page that has gone needs
        // its conversation resolved, and resolving it repaints.
        if (!current()) return;
        this._conversation = { key: pending.key, messages };
        if (messages.length > 1) {
          this.resolveThread(this.message);
          this.requestUpdate();
        }
      }
    } catch (e) {
      if (current()) Logger.error('Failed to load the conversation', e);
    } finally {
      this.conversationReads.delete(pending);
    }
    // With or without the server's answer: the cards the list gave are a
    // conversation too, and their unread should open all the same.
    if (opening && current()) this.settleOpenedConversation();
  }

  /**
   * Whether an opened message can have other members to read. Each one opened
   * asked for its conversation once its body had come, a THREAD over the
   * folder and a search through Sent, which its inline images waited behind.
   * One the listing threaded alone, which the user has not answered (the
   * answer would be in Sent) and which answers no other (its parent can be
   * anywhere), has no one else to find. Any other is asked for, and so is one
   * the listing did not thread. Its read, which brings References a row does
   * not carry, counts where it has landed: on the open message.
   */
  private mayHaveConversation(msg: any): boolean {
    // A failed read has not established the References a listing omits.
    // Keep the conversation available even when its opened body is unreadable.
    if (this.loadFailed) return true;
    const read = this.message && this.keyOf(this.message) === this.keyOf(msg) ? this.message : msg;
    if ((msg.ThreadCount ?? 0) !== 1) return true;
    if ((read.Flags ?? msg.Flags ?? []).includes(FLAG_ANSWERED)) return true;
    if (read.Envelope?.InReplyTo || msg.Envelope?.InReplyTo) return true;
    return Array.isArray(read.References) && read.References.length > 0;
  }

  /**
   * The flags a card holds now. A flag change replaces the card in the card
   * list rather than editing it, so a read that started before the change
   * still holds the card as it was: the one in the card list is looked up by
   * key.
   *
   * Null is an answer, not a gap: the server sends a message with no flags as
   * `Flags: null`, and read as unknown it let the read's own, older flags back
   * in. Undefined only when the card carries no flags at all.
   */
  private liveFlags(key: string, item: ThreadMessageItem): string[] | undefined {
    const live = this.threadItems.find(i => this.itemKey(i) === key) ?? item;
    if (!live.message || !('Flags' in live.message)) return undefined;
    return live.message.Flags ?? [];
  }

  private updateThreadItemReference(item: ThreadMessageItem) {
    if (!item.message) return;
    // The card list is what Lit renders from, so replacing its reference IS a
    // repaint. A reader off the page has no screen for it.
    if (!this.isConnected) return;
    const idx = this.threadItems.findIndex(i => this.itemKey(i) === this.itemKey(item));
    if (idx !== -1) {
      // Create a shallow copy to change the reference, reactively updating Lit child components
      this.threadItems[idx] = { ...item };
      this.threadItems = [...this.threadItems];
    }
  }

  /**
   * The latest body read started for each card, by message key: a read that
   * is no longer the latest for its card commits nothing.
   *
   * A card can be read twice at once. The Plaintext and HTML toggles read it
   * again in the other view while the first read may still be out, and the two
   * could finish in either order. A late HTML pass wrote its fields into the
   * card one at a time, painted the reader, and put its copy back into the
   * card list, all over the Plaintext the user had switched to since. By key,
   * not on the card, because a fresh open of the same message builds new cards
   * while the old ones' reads are still running.
   */
  private bodyReads = new Map<string, number>();

  /** The body read out for each card, by message key, until it lands. */
  private bodyLoads = new Map<string, Promise<void>>();

  /**
   * Waits for the card's body when a read of it is out, and answers the card
   * as it is then.
   *
   * Reply, Reply all, Forward and Edit draft are on screen while a body is
   * still being read, and they take their text and attachments from the body
   * the reader holds. Taken at once, a click before the body landed quoted
   * nothing, a forward lost the original's attachments, and an edited draft
   * opened empty, to be saved over the draft. The card is looked up again
   * after the wait: a read that lands puts a new copy of it in the list.
   */
  private async loadedItem(key: string): Promise<ThreadMessageItem | undefined> {
    let read: Promise<void> | undefined;
    // The latest read, should another start while this one is awaited.
    while ((read = this.bodyLoads.get(key))) await read;
    return this.threadItems.find(item => this.itemKey(item) === key);
  }

  /**
   * Reads the card at once when it shows its loader with no read of it out.
   *
   * That is one of the unread a conversation opens expanded, still waiting
   * its turn: it is marked loading when it is queued, and read only once the
   * queue comes to it (see queueItemBody). Reply, Reply all and Forward on
   * it found no read to wait for: the quote was empty, and a forward lost
   * the original's attachments. Asked for, it is read now, as a card the
   * user expands is, and the queue does not read it again.
   */
  private readWaitingCard(key: string) {
    if (this.bodyLoads.has(key)) return;
    const card = this.threadItems.find(item => this.itemKey(item) === key);
    if (!card?.loading || card.content) return;
    this.prefetchQueue = this.prefetchQueue.filter(item => this.itemKey(item) !== key);
    void this.fetchItemBody(card);
  }

  /**
   * Reads a card's body. `ahead` is a read nobody asked for (see
   * queueItemBody), which the server does on the session's background
   * connection, so the message the user opens next does not wait behind it.
   * `quiet` is one the user is not waiting for either, or will be asked about
   * separately: a plugin shows what it can without asking for a passphrase.
   */
  private async fetchItemBody(item: ThreadMessageItem, ahead = false, quiet = false) {
    if (!item.message) return;
    const msg = item.message;
    const mailbox = item.mailbox;
    const key = this.itemKey(item);
    const cacheGeneration = MessageCache.generation();
    const seq = (this.bodyReads.get(key) ?? 0) + 1;
    this.bodyReads.set(key, seq);
    const current = () => this.bodyReads.get(key) === seq
      && cacheGeneration === MessageCache.generation();
    let landed!: () => void;
    const inFlight = new Promise<void>(resolve => { landed = resolve; });
    this.bodyLoads.set(key, inFlight);

    const preferredView = this.localPreferredView || this.settingsStore?.getState()?.preferredView || 'html';
    // The account captured above guards painting as well as caching: a body
    // that answers after account teardown belongs to the previous reader.

    try {
      const cached = MessageCache.get(mailbox, msg.UID.toString(), preferredView);
      let read: Omit<CachedMessage, 'timestamp'>;
      // The body part could not be read, though the message's metadata was.
      let bodyFailed = false;
      if (cached) {
        read = cached;
      } else {
        const request = ahead ? BACKGROUND_REQUEST : {};
        const metadataRes = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/${msg.UID}?view=${preferredView}`, request);
        if (!current()) return;
        if (metadataRes.status === 401) {
          window.location.hash = '/login';
          return;
        }
        if (!metadataRes.ok) throw new Error('Failed to fetch metadata');
        const data = await metadataRes.json();
        if (!current()) return;

        let rawHtml: string | undefined;
        let rawText: string | undefined;
        const part = data.Part;
        // The answer carries the part's text. It was asked for again with
        // /raw, and the server answers a session's requests one at a time,
        // so the body waited for a second turn behind whatever else was
        // queued. /raw is still asked when the server could not decode it.
        if (part && typeof data.Body === 'string') {
          if ((part.MIMEType || part.MimeType || 'text/plain').toLowerCase() === 'text/html') rawHtml = data.Body;
          else rawText = data.Body;
        } else if (part) {
          // A message that is not multipart is named with no path when its
          // one part is not the text the server looks for first. Its body is
          // part 1, as the print page asks for it: "part=null" is refused.
          const partPathStr = Array.isArray(part.Path) && part.Path.length ? part.Path.join('.') : '1';
          const rawRes = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/${msg.UID}/raw?part=${partPathStr}&text=1`, request)
            .catch((e: unknown) => { Logger.error('Failed to fetch message body:', e); return null; });
          if (!current()) return;
          if (rawRes?.status === 401) {
            window.location.hash = '/login';
            return;
          }
          if (rawRes?.ok) {
            const raw = await rawRes.text();
            if (!current()) return;
            if ((part.MIMEType || part.MimeType || 'text/plain').toLowerCase() === 'text/html') rawHtml = raw;
            else rawText = raw;
          } else {
            // A failure, not a message without text. Skipped, it was shown as
            // one and cached as one, and every reopen for the next half hour
            // was served that empty body without asking the server again.
            // What the metadata said (the attachments, the flags) still holds.
            if (rawRes) Logger.error('Failed to fetch message body:', rawRes.status);
            bodyFailed = true;
          }
        }
        read = {
          Message: data.Message,
          Part: data.Part,
          Attachments: data.Attachments,
          RawHtml: rawHtml,
          RawText: rawText,
          HasHTML: !!data.HasHTML,
          HasText: !!data.HasText,
        };
      }

      // Worked out in full first, and only then given to the card: whatever
      // this read has not computed yet stays as the card had it, never half of
      // one view and half of the other.
      const message = read.Message ? { ...msg, ...read.Message } : msg;
      let hasHtml = !!read.HasHTML;
      const hasText = !!read.HasText;
      let mimeType = item.mimeType;
      let content = item.content;
      let rawMessageHtml = item.rawMessageHtml;
      let shownHtml = item.shownHtml;
      let activeBanners = item.activeBanners;
      let replyWith = item.replyWith;
      let quote = item.quote;
      let hasRemoteResources = item.hasRemoteResources;
      // Decided for this message once its own body response, with the
      // sender verdict, is in; a load the user asked for stays.
      const verdictKnown = !!read.Message;
      const allowRemote = item.allowRemoteResources || remoteContentAllowed({
        setting: this.settingsStore?.getState().showRemoteContent ?? 'ask',
        from: senderAddressOf(message),
        verdictKnown,
        verdictFailed: !!(read.Message?.HasBimiFailed || msg.HasBimiFailed),
        isTrusted: address => trustedSendersStore.has(address),
      });
      // Set by a plugin for a body it decrypted, in which nothing remote is
      // loaded: not for a user who always loads it, and not on request.
      let blockRemote = false;
      const sanitize = (html: string) => sanitizeMessageHTML(html, {
        mailbox: mailbox,
        messageUid: message?.UID,
        allowRemoteResources: allowRemote && !blockRemote,
        messageStructure: message?.BodyStructure,
        onRemoteResourceBlocked: () => { if (!blockRemote) hasRemoteResources = true; }
      });

      // An encrypted multipart has no readable outer body. Give its structure
      // to the enabled reader plugins without caching their output.
      const encrypted = !read.Part && message.BodyStructure?.Subtype?.toLowerCase() === 'encrypted';
      if ((read.Part || encrypted) && !bodyFailed) {
        mimeType = read.Part?.MIMEType || read.Part?.MimeType || 'text/plain';
        if (read.RawHtml !== undefined) {
          // Recomputed for THIS body: the sanitizer below is what raises it.
          hasRemoteResources = false;
          const payload: any = { content: read.RawHtml, isHtml: true, message, mailbox, quiet, banners: [], i18nStore: this.i18nStore };
          const hookResults = await registry.invokeHookAsync('reader:content', payload);
          if (!current()) return;
          rawMessageHtml = read.RawHtml;
          shownHtml = read.RawHtml;
          for (const res of hookResults) {
            if (res && typeof res === 'string') shownHtml = res;
          }
          activeBanners = payload.banners || [];
          blockRemote = !!payload.blockRemoteContent;
          replyWith = payload.replyWith;
          quote = payload.quote;
          content = sanitize(shownHtml);
        } else if (read.RawText !== undefined || encrypted) {
          // Plain text has nothing remote to load. Kept from an HTML pass, the
          // flag offered "Load remote content" over the text.
          hasRemoteResources = false;
          const payload: any = { content: read.RawText ?? '', isHtml: false, message, mailbox, preferredView, quiet, banners: [], i18nStore: this.i18nStore };
          const hookResults = await registry.invokeHookAsync('reader:content', payload);
          if (!current()) return;
          content = read.RawText ?? '';
          for (const res of hookResults) {
            if (typeof res === 'string') content = res;
          }
          activeBanners = payload.banners || [];
          blockRemote = !!payload.blockRemoteContent;
          replyWith = payload.replyWith;
          quote = payload.quote;
          if (payload.isHtml) {
            mimeType = 'text/html';
            if (encrypted) {
              // Keep decrypted mail in the sandbox. Remote requests cannot
              // be enabled for this body, even for a trusted sender.
              content = sanitizeMessageHTML(content, { mailbox, messageUid: message.UID, allowRemoteResources: false, inlineParts: payload.inlineParts });
            } else {
              hasHtml = true;
              content = sanitize(content);
            }
          }
        }
      }

      if (!cached && !bodyFailed && MessageCache.generation() === cacheGeneration) {
        MessageCache.set(mailbox, msg.UID.toString(), preferredView, { ...read, HasHTML: hasHtml, HasText: hasText });
      }

      item.attachments = read.Attachments || [];
      item.hasHtml = hasHtml;
      item.hasText = hasText;
      // Everything the read says about the message except its flags. Those are
      // what the server had when it answered, and a cached read is up to half an
      // hour old; the flags the card holds now are kept current by the message
      // list and by every flag change since, including one made while this read
      // was out. Reading a body leaves \Seen alone on the server, so its
      // flags can also predate the page's own mark-as-read. The read's flags
      // count only for a card that carries none.
      item.message = { ...message, Flags: this.liveFlags(key, item) ?? message.Flags };
      item.mimeType = mimeType;
      item.content = content;
      item.rawMessageHtml = rawMessageHtml;
      item.shownHtml = shownHtml;
      item.activeBanners = activeBanners;
      item.replyWith = replyWith;
      item.quote = quote;
      item.hasRemoteResources = hasRemoteResources;
      item.allowRemoteResources = allowRemote;
      item.verdictKnown = verdictKnown;
      item.loadFailed = bodyFailed;
      item.stale = false;
    } catch (e) {
      if (!current()) return;
      Logger.error('Failed to fetch message:', e);
      item.loadFailed = true;
    } finally {
      // Signalled first, so that nothing below can leave a waiter hanging.
      // The waiter resumes once this block has run, with the card and the
      // reader filled in (see loadedItem).
      if (this.bodyLoads.get(key) === inFlight) this.bodyLoads.delete(key);
      landed();
      // A read that was overtaken paints nothing and leaves the card list
      // alone: the newer read does both when it lands.
      if (current()) {
        item.loading = false;
        const live = this.threadItems.find(i => this.itemKey(i) === key);
        if (live) item.expanded = live.expanded;
        if (this.isConnected && !this._deferPropertySync && this.isOpenItem(item)) this.showOpenItem(item);
        this.updateThreadItemReference(item);
        // The list may have arrived while this read was out, after its
        // decision above and before the item could hear of it.
        this.loadIfTrusted(item);
      }
    }
  }

  private async toggleItemExpansion(item: ThreadMessageItem) {
    item.expanded = !item.expanded;
    this.updateThreadItemReference(item);

    if (item.expanded && !item.content && !item.loading) {
      item.loading = true;
      this.updateThreadItemReference(item);
      await this.fetchItemBody(item);
    }
  }

  /** Whether every message of the conversation is open: the header's button
   * then closes them all, and otherwise opens the rest. */
  private get allExpanded(): boolean {
    return this.threadItems.every(item => !item.message || item.expanded);
  }

  /**
   * Opens every message of the conversation, or closes them all.
   *
   * A long conversation was read one click per message. The bodies are read
   * one at a time (see queueItemBody): asked for together, a long thread put
   * whatever the user did next behind every one of them. The unread among
   * them are marked read as an expanded card is (see syncReadTimers).
   */
  private toggleAllExpansion() {
    const expand = !this.allExpanded;
    const dropped = new Set<string>();
    if (!expand) {
      for (const item of this.prefetchQueue) {
        const key = this.itemKey(item);
        if (!this.bodyLoads.has(key)) dropped.add(key);
      }
      this.prefetchQueue = [];
    }
    // A changed card is a new object: that is what its element draws from.
    this.threadItems = this.threadItems.map(item => {
      if (!item.message || item.expanded === expand) return item;
      const changed = { ...item, expanded: expand };
      if (!expand && dropped.has(this.itemKey(changed))) {
        changed.loading = false;
      }
      if (expand && !changed.content && !changed.loading) {
        changed.loading = true;
        changed.loadFailed = false;
        this.queueItemBody(changed);
      }
      return changed;
    });
  }

  /**
   * Reads a body again whose read failed. Nothing of the failed read was
   * cached, so this asks the server.
   */
  private async retryItemBody(item: ThreadMessageItem | undefined, quiet = false) {
    if (!item || item.loading) return;
    item.loading = true;
    item.loadFailed = false;
    this.updateThreadItemReference(item);
    if (this.isOpenItem(item)) {
      this.loading = true;
      this.loadFailed = false;
    }
    await this.fetchItemBody(item, false, quiet);
  }

  private loadRemoteResourcesForItem(item: ThreadMessageItem) {
    if (!item.hasRemoteResources) return;
    item.allowRemoteResources = true;
    if (item.message && item.shownHtml) {
      item.hasRemoteResources = false;
      item.content = sanitizeMessageHTML(item.shownHtml, {
        mailbox: item.mailbox,
        messageUid: item.message.UID,
        allowRemoteResources: item.allowRemoteResources,
        messageStructure: item.message.BodyStructure,
        onRemoteResourceBlocked: () => { item.hasRemoteResources = true; }
      });
      // The OPEN message, not `threadItems[0]`.
      //
      // Those are the same thing only when the message being read happens to be
      // first in its conversation. Otherwise loading remote content on the open
      // card updated the card and left the reader's own copy blocked, with its
      // banner still up — and, worse, a card that was NOT open could push its
      // content into the reader by being first.
      if (this.isOpenItem(item)) {
        this.content = item.content;
        this.allowRemoteResources = true;
        this.hasRemoteResources = item.hasRemoteResources;
      }
      this.updateThreadItemReference(item);
    }
  }

  /** Whether the item's remote-content banner offers "Always load from". */
  private offersAlwaysLoadFor(item: ThreadMessageItem | undefined): boolean {
    // Until the list is in, a listed sender would be offered it too.
    if (!item || !trustedSendersStore.getState().loaded) return false;
    return offersAlwaysLoad({
      setting: this.settingsStore?.getState().showRemoteContent ?? 'ask',
      from: senderAddressOf(item.message),
      verdictKnown: !!item.verdictKnown,
      verdictFailed: !!item.message?.HasBimiFailed,
      isTrusted: address => trustedSendersStore.has(address),
    });
  }

  /** Lists the item's sender as trusted, then loads its remote content. */
  private async alwaysLoadFrom(item: ThreadMessageItem) {
    const address = senderAddressOf(item.message);
    const key = this.itemKey(item);
    if (!address || this.addingSenders.has(key)) return;
    this.addingSenders = new Set(this.addingSenders).add(key);
    try {
      await trustedSendersStore.add({ address, name: trustedSenderName(item.message?.Envelope?.From?.[0]?.Name, address) });
    } catch (e) {
      const code = (e as Error).message;
      // Listed already, from another tab: read the list again.
      if (code === 'trusted_sender_exists') void trustedSendersStore.load().catch(() => { });
      else {
        Logger.error('Failed to add a trusted sender:', e);
        // The content still loads below; only the listing failed.
        window.dispatchEvent(new CustomEvent('show-toast', {
          detail: { i18nKey: code === 'trusted_senders_full' ? 'toast.trustedSendersFull' : 'toast.trustedSenderAddFailed', type: 'error' },
        }));
      }
    } finally {
      const adding = new Set(this.addingSenders);
      adding.delete(key);
      this.addingSenders = adding;
    }
    const live = this.threadItems.find(entry => this.itemKey(entry) === key);
    if (live) this.loadRemoteResourcesForItem(live);
  }

  private renderAlwaysLoadFrom(item: ThreadMessageItem | undefined) {
    const address = senderAddressOf(item?.message);
    if (!item || !address || !this.offersAlwaysLoadFor(item)) return '';
    // One span: the button lays its content out as flex items, which would drop the space.
    return html`<alps-button slot="action" variant="normal" ?busy=${this.addingSenders.has(this.itemKey(item))} @click=${() => this.alwaysLoadFrom(item)}><span>${isolatedSentence(this.i18nStore, 'messageReader.alwaysLoadFrom', { sender: addressText(address) })}</span></alps-button>`;
  }

  private async toggleItemStar(item: ThreadMessageItem) {
    if (!item.message) return;
    const isStarred = item.message.Flags?.includes(FLAG_FLAGGED);
    const op = isStarred ? 'remove' : 'add';

    if (isStarred) {
      item.message.Flags = item.message.Flags.filter((f: string) => f !== FLAG_FLAGGED);
    } else {
      item.message.Flags = [...(item.message.Flags || []), FLAG_FLAGGED];
    }
    this.updateThreadItemReference(item);
    // Where the cards are rebuilt from as well, or the star went back with
    // the next list change.
    const key = this.itemKey(item);
    this.patchConversationFlag(key, FLAG_FLAGGED, op);
    const undo = isStarred ? 'add' : 'remove';

    // Only a listed message is news to the list: a card from Sent is not one of its rows.
    const listed = this.listedKeys().has(this.itemKey(item));
    const tellList = (action: string) => {
      if (!listed) return;
      this.dispatchEvent(new CustomEvent('message-flags-changed', {
        detail: {
          uid: String(item.message.UID),
          mailbox: item.mailbox,
          flag: FLAG_FLAGGED,
          action
        },
        bubbles: true,
        composed: true
      }));
    };

    // Optimistically notify parent page to update flags in list view
    tellList(op);

    try {
      const { ok: success } = await messageOperations.setFlag(item.mailbox, [String(item.message.UID)], [FLAG_FLAGGED], op);
      if (!success) {
        if (isStarred) {
          item.message.Flags = [...(item.message.Flags || []), FLAG_FLAGGED];
        } else {
          item.message.Flags = item.message.Flags.filter((f: string) => f !== FLAG_FLAGGED);
        }
        this.updateThreadItemReference(item);
        this.patchConversationFlag(key, FLAG_FLAGGED, undo);

        // Revert parent view on failure
        tellList(undo);
      } else {
        if (this.isOpenItem(item)) {
          this.message.Flags = item.message.Flags;
          this.requestUpdate();
        }
      }
    } catch (err) {
      Logger.error('Failed to toggle star for thread item', err);
      if (isStarred) {
        item.message.Flags = [...(item.message.Flags || []), FLAG_FLAGGED];
      } else {
        item.message.Flags = item.message.Flags.filter((f: string) => f !== FLAG_FLAGGED);
      }
      this.updateThreadItemReference(item);
      this.patchConversationFlag(key, FLAG_FLAGGED, undo);

      // Revert parent view on failure
      tellList(undo);
    }
  }

  /**
   * A card's own Delete: ONE message of the conversation, whichever card it is.
   *
   * Carried out by the page, exactly as the toolbar's Delete was for a single
   * message — to Trash with an undo, or, where that would be a no-op (Trash,
   * Drafts, Junk), permanently after the page's own confirmation. It used to be
   * done here, and differently: a permanent delete, from any folder, behind the
   * browser's `confirm()`. With the toolbar's Delete now about the whole
   * conversation, that made the card the only way to delete one message and the
   * only delete that skipped Trash.
   *
   * It also asked the page for a second, unnamed delete when the card was the
   * first of the conversation, which the page carried out on the OPEN message —
   * a message nobody had asked to delete.
   *
   * The card goes when the page says it does, which is at once: the page does
   * not wait for the server, and brings the card back with {@link restoreCard}
   * if the server refuses.
   */
  private deleteItem(item: ThreadMessageItem) {
    if (!item.message) return;
    const key = this.itemKey(item);
    const isOpen = this.isOpenItem(item);
    // Where to stay if this is the message being read: the newest other message
    // of the conversation that the page can open, i.e. one in this folder, or
    // in any folder for a search of every folder, which is no one folder.
    const openable = this.mailbox === ALL_MAILBOXES
      ? this.threadItems.filter(other => other.message)
      : this.conversationItems;
    const next = isOpen
      ? [...openable].reverse().find(other => this.itemKey(other) !== key)
      : undefined;
    this.dispatchEvent(new CustomEvent<ReaderActionDetail>('action', {
      detail: {
        action: 'delete',
        uid: String(item.message.UID),
        mailbox: item.mailbox,
        nextUid: next ? String(next.message.UID) : undefined,
        nextMailbox: next?.mailbox,
        done: (ok: boolean) => {
          if (!ok) return;
          this.dropCard(key);
          if (next) this.stayingOn = this.itemKey(next);
        },
      },
    }));
  }

  /**
   * Opens another card of this conversation in place of the open one, which
   * that card's Delete took away: the page has opened the message it was told
   * to stay on. Opened as a new message, the conversation was thrown away and
   * read again, and the deleted card came back from the list, which holds it
   * until it is read again. The cards stay as they are, with what they have
   * read, and the conversation the server returned now answers for this one.
   */
  private stayOnCard(msg: any) {
    const key = this.keyOf(msg);
    let reading = false;
    for (const read of this.conversationReads) {
      if (read.generation !== this.conversationGeneration) continue;
      read.key = key;
      reading = true;
    }
    if (this._conversation) this._conversation = { ...this._conversation, key };
    this.resolveThread(msg);
    const item = this.threadItems.find(i => this.itemKey(i) === key);
    if (!item) return;
    item.expanded = true;
    if (item.loading || this.bodyLoads.has(key)) {
      // Its read is out, and shows here when it lands.
      this.loading = true;
    } else if (item.content) {
      this.showOpenItem(item);
    } else {
      item.loading = true;
      this.loading = true;
      void this.fetchItemBody(item);
    }
    this.updateThreadItemReference(item);
    if (!this._conversation && !reading) {
      // The deleted opening may still be reading its first body, before it
      // could ask for the conversation. Continue after this card's body,
      // unless another opening or account has taken over in the meantime.
      const generation = this.conversationGeneration;
      const account = MessageCache.generation();
      void (this.bodyLoads.get(key) ?? Promise.resolve()).then(() => {
        if (this.isConnected && generation === this.conversationGeneration
            && account === MessageCache.generation() && this.message
            && this.keyOf(this.message) === key) void this.loadConversation(this.message, false);
      });
    }
  }

  /** Shows the open card's body as the open message's. */
  private showOpenItem(item: ThreadMessageItem) {
    this.content = item.content;
    this.mimeType = item.mimeType;
    this.rawMessageHtml = item.rawMessageHtml;
    this.shownHtml = item.shownHtml ?? '';
    this.attachments = item.attachments;
    this.hasHtml = item.hasHtml;
    this.hasText = item.hasText;
    this.activeBanners = item.activeBanners;
    this.replyWith = item.replyWith;
    this.quote = item.quote;
    this.allowRemoteResources = item.allowRemoteResources;
    this.hasRemoteResources = item.hasRemoteResources;
    this.loadFailed = !!item.loadFailed;
    this.loading = false;
    this.message = { ...this.message, ...item.message };
  }

  /** Takes a deleted message's card off the conversation. */
  private dropCard(key: string) {
    this.droppedKeys.add(key);
    for (const read of this.conversationReads) read.removed.add(key);
    this.threadItems = this.threadItems.filter(i => this.itemKey(i) !== key);
    if (this._conversation) {
      this._conversation = {
        ...this._conversation,
        messages: this._conversation.messages.filter(m => this.keyOf(m) !== key),
      };
    }
    // One message left is no longer a conversation: collapsed, it would be a
    // lone closed card with nothing to read.
    if (this.threadItems.length === 1 && !this.threadItems[0].expanded) {
      const last = this.threadItems[0];
      last.expanded = true;
      if (!last.content && !last.loading) {
        last.loading = true;
        void this.fetchItemBody(last);
      }
    }
    this._isThread = this.threadItems.length > 1;
    this.requestUpdate();
  }

  /**
   * Reads the conversation from the server again, keeping the cards on screen.
   *
   * For the page's undo of a card's Delete: the message comes back under a new
   * UID, and nothing else would tell this reader it is part of the
   * conversation again until the conversation was reopened.
   */
  reloadConversation() {
    if (this.message) void this.loadConversation(this.message, false);
  }

  /**
   * A card's Delete that the server refused: the card comes back, read with
   * the conversation again. Nothing to do when this reader has gone on to
   * another conversation, which forgets the cards dropped from the last.
   */
  restoreCard(key: string) {
    if (!this.droppedKeys.delete(key)) return;
    for (const read of this.conversationReads) read.removed.delete(key);
    // The card it was to stay on, when this was the card being read: the page
    // returns to this one instead, perhaps before the other was ever opened.
    this.stayingOn = null;
    this.reloadConversation();
  }

  private async _handleActionForItem(action: string, item: ThreadMessageItem) {
    if (action === 'reply' || action === 'replyAll' || action === 'forward') {
      const current = this.bodyActionCurrent();
      const key = this.itemKey(item);
      this.readWaitingCard(key);
      // As from the toolbar: a body whose read failed is read again first.
      if (!item.loading && item.loadFailed) void this.retryItemBody(item);
      if (this.bodyLoads.has(key)) {
        const loaded = await this.loadedItem(key);
        // The card has left the conversation while its body was coming.
        if (!loaded) return;
        item = loaded;
      }
      if (!current()) return;
      if (item.loadFailed) {
        this._sayBodyUnread();
        return;
      }
      // From the card's body, as the toolbar's reply is (see _handleAction).
      const quoted = this.quotedBody(action, item);

      const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
      const hourFormat = String(this.settingsStore?.getState()?.hourFormat || 'auto');

      const { sender, self } = this.answerFrom(action, item.message, item.mailbox);
      const { subject, to, cc, quotedText, quotedHtml } = generateQuote(
        action,
        item.message,
        quoted.text,
        quoted.html,
        quoted.hasHtml,
        dateFormat,
        hourFormat,
        self
      );

      // A forward carries the original's attachments; a reply does not. Both
      // carry the inline parts the quote shows: see inlinePartsOf.
      const attachments = quoted.images?.(quotedHtml)
        ?? carriedParts(action === 'forward' ? item.attachments : [], item.message.BodyStructure, quotedHtml);

      const reply = action === 'reply' || action === 'replyAll'
        ? { ...replyContext(item.message, item.mailbox), ...item.replyWith } : {};

      this.composeStore.openComposer({
        subject,
        to,
        cc,
        text: quotedText,
        html: quotedHtml,
        format: this.settingsStore?.getState()?.composeFormat || 'html',
        attachments: attachments,
        // The quote keeps the original's inline images, and the composer
        // shows them from the original's own parts.
        quoteSource: { mailbox: item.mailbox, uid: String(item.message.UID), structure: item.message.BodyStructure },
        ...sender,
        ...reply
      });
      return;
    }
    if (action === 'editAsNew') {
      this.readWaitingCard(this.itemKey(item));
      return this._handleEditDraft(item, true);
    }
    // The card's read toggle. Marking read is this component's own write;
    // marking unread goes through the page to update the list as well.
    if (action === 'markRead') return void this.markMembersRead([this.itemKey(item)]);
    // These are the page's to carry out, and they name the card's message: the
    // page would otherwise act on the open one, which is how they worked while
    // they lived in the toolbar, and why they moved.
    if (action === 'markUnread' || action === 'downloadMessage' || action === 'showOriginal') {
      this.dispatchEvent(new CustomEvent<ReaderActionDetail>('action', {
        detail: { action, uid: String(item.message.UID), mailbox: item.mailbox },
      }));
      return;
    }
    if (action === 'showPlaintext') {
      this.localPreferredView = 'text';
      this.fetchItemBody(item);
      return;
    }
    if (action === 'showHtml') {
      this.localPreferredView = 'html';
      this.fetchItemBody(item);
      return;
    }
    if (action === 'print') {
      const remoteParam = item.allowRemoteResources ? '&remote=1' : '';
      window.open('#/print?mailbox=' + encodeURIComponent(item.mailbox) + '&uid=' + item.message.UID + remoteParam, '_blank');
      return;
    }
  }

  private applyThemeToIframe(iframe: HTMLIFrameElement) {
    const themeIframeContent = this.settingsStore?.getState()?.themeIframeContent ?? false;
    sharedApplyTheme(iframe, themeIframeContent);
  }

  private applyThemeToAllIframes() {
    const iframes = this.shadowRoot?.querySelectorAll('iframe.reader-iframe');
    if (iframes) {
      iframes.forEach(iframe => this.applyThemeToIframe(iframe as HTMLIFrameElement));
    }
  }

  private _handleSettingsChange = () => {
    this.applyThemeToAllIframes();
  };

  /** Loads what the list now allows, and redraws the "Always load from" offers. */
  private _handleTrustedSendersChange = () => {
    this.loadNewlyTrusted();
    this.requestUpdate();
  };

  /**
   * Loads the remote content of each message the list now lets load, each
   * decided on its own sender and its own verdict. A message whose body has
   * not arrived is decided when it does (fetchItemBody).
   */
  private loadNewlyTrusted() {
    for (const item of this.threadItems) this.loadIfTrusted(item);
  }

  /** Loads the item's remote content if the list now lets it load. */
  private loadIfTrusted(item: ThreadMessageItem) {
    if (this.settingsStore?.getState().showRemoteContent !== 'trusted') return;
    if (!item.verdictKnown || !item.hasRemoteResources || item.allowRemoteResources) return;
    const allowed = remoteContentAllowed({
      setting: 'trusted',
      from: senderAddressOf(item.message),
      verdictKnown: true,
      verdictFailed: !!item.message?.HasBimiFailed,
      isTrusted: address => trustedSendersStore.has(address),
    });
    if (allowed) this.loadRemoteResourcesForItem(item);
  }

  /**
   * Handles the load event of the message content iframe.
   * Injects a ResizeObserver into the iframe's document body to dynamically adjust
   * the iframe's height to match its content, avoiding nested scrollbars.
   * 
   * @param e The load event from the iframe.
   */
  private onIframeLoad(e: Event) {
    const iframe = e.target as HTMLIFrameElement;
    const themeIframeContent = this.settingsStore?.getState()?.themeIframeContent ?? false;
    sharedSetupSizing(iframe, themeIframeContent);
    interceptMailtoClicks(iframe, () => this.composeStore);
  }

  private onTextBodyClick(e: MouseEvent) {
    openMailtoFromClick(e, this.composeStore);
  }

  /**
   * Tracks scroll events within the message reader body.
   * Updates the 'isScrolled' state, which is used to conditionally style the toolbar (e.g., adding a shadow).
   */
  private handleScroll = (e: Event) => {
    const target = e.target as HTMLElement;
    this.isScrolled = target.scrollTop > 0;
  };

  /** The intent to answer belongs to this opening, account and live reader. */
  private bodyActionCurrent(): () => boolean {
    const opening = this.readGeneration;
    const account = MessageCache.generation();
    return () => this.isConnected && opening === this.readGeneration
      && account === MessageCache.generation();
  }

  /**
   * Says that a body an answer or a draft would be taken from could not be
   * read, as the reader says it over the body; nothing is opened.
   */
  private _sayBodyUnread() {
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: { message: this.i18nStore?.t('messageReader.loadError'), type: 'error' },
    }));
  }

  /**
   * Prepares the current message to be edited as a draft.
   * Gathers the draft's content, recipients, and attachments, then opens the composer pre-filled with this data.
   *
   * `asNew` is Edit as new, on a message that is no draft: the composer opens
   * with the same text, recipients and files, and what it sends is a message
   * of its own. It replaces nothing and answers nothing.
   */
  private async _handleEditDraft(item?: any, asNew = false) {
    const isItem = item && !(item instanceof Event);
    let msg = isItem ? item.message : this.message;
    // The message's own mailbox, as its card has it. The one being viewed is
    // `*` in a search of all mailboxes, which is no mailbox at all: every save
    // of the draft failed on deleting the one it replaced, after storing a new
    // copy, and Discard could not delete it.
    const mailbox = isItem ? item.mailbox : this.mailboxOfMessage(msg);
    if (!msg) return;
    const current = this.bodyActionCurrent();

    const key = isItem ? this.itemKey(item) : this.keyOf(msg);
    // The draft is opened from its body, which is read first when the card has
    // none: never read, or read and failed. A failed read used to be opened as
    // it stood, empty, under the stored draft's UID, and the composer's first
    // save replaced the draft, its text and its files, with what was typed.
    const card = isItem ? item : this.threadItems.find(i => this.itemKey(i) === key);
    // Nor from the body of the draft before the last save. Whatever a plugin
    // has to ask for to open a draft it asks for below, and once.
    if (card && !card.loading && (card.loadFailed || (isItem && !card.content) || (card.stale && !this.bodyLoads.has(key)))) {
      void this.retryItemBody(card, !asNew);
    }
    if (this.bodyLoads.has(key)) {
      const loaded = await this.loadedItem(key);
      if (!loaded) return;
      if (isItem) item = loaded;
      // Another message was opened while this draft's body was coming.
      else if (!this.message || this.keyOf(this.message) !== key) return;
    }
    // The message as its read left it. The list's row it was opened from has
    // no References, and a reply's draft edited from that row was saved and
    // sent without them.
    msg = isItem ? item.message : this.message;
    // Still not read: said, as the reader says it over the body, and nothing
    // is opened that could be saved over the draft.
    if (!current()) return;
    if (isItem ? item.loadFailed : this.loadFailed) {
      this._sayBodyUnread();
      return;
    }

    // An encrypted draft is opened with what is inside it (see reader:draft in
    // docs/PLUGINS.md). One that stays closed opens no composer: its first
    // save would replace the draft with an empty one.
    let inside: { text: string; html?: string; attachments: any[]; [field: string]: unknown } | undefined;
    if (!asNew) {
      const { results, failed } = await registry.invokeHookSettled('reader:draft', { message: msg, mailbox, i18nStore: this.i18nStore });
      if (!current() || this.droppedKeys.has(key)) return;
      if (failed > 0) {
        this._sayBodyUnread();
        return;
      }
      if (results.includes(false)) return;
      inside = results.find(result => result && typeof result === 'object');
    }

    const content = inside ? inside.text : isItem && item ? item.content : this.content;
    const mimeType = inside ? (inside.html ? 'text/html' : 'text/plain') : isItem && item ? item.mimeType : this.mimeType;
    let rawMessageHtml = inside ? inside.html ?? '' : isItem && item ? item.rawMessageHtml : this.rawMessageHtml;
    const itemAttachments = isItem && item ? item.attachments : this.attachments;
    // The draft opens in the format it was saved in, not the compose format:
    // an HTML draft opened in plain text, and a plain-text one was given an
    // HTML part it never had. An HTML draft the reader shows as text, as
    // "Prefer plain text" reads mail, has its HTML part read for the
    // composer, which saved it without its formatting; if that cannot be
    // read, nothing is opened that could be saved over the draft.
    const savedAsHtml = !!(inside ? inside.html : isItem && item ? item.hasHtml : this.hasHtml);
    if (savedAsHtml && !rawMessageHtml) {
      const read = await this.readDraftHtml(mailbox, String(msg.UID));
      // This extra read belongs to the same opening and account as the
      // initial body; a deleted or autosaved card no longer names that UID.
      if (!current() || this.droppedKeys.has(key)
          || (card && !this.threadItems.some(item => this.itemKey(item) === key))) return;
      if (read === null) {
        window.dispatchEvent(new CustomEvent('show-toast', {
          detail: { message: this.i18nStore?.t('messageReader.loadError'), type: 'error' },
        }));
        return;
      }
      rawMessageHtml = read;
    }

    // From the draft on screen, as a reply is (see _handleAction).
    let textBody = '';
    if (mimeType === 'text/plain') {
      textBody = content;
    } else {
      textBody = htmlToPlainText(rawMessageHtml);
    }

    // The draft's files, and its own images, which the server's attachment list
    // leaves out as the body's: the parts its HTML shows, by the draft's paths,
    // as a reply carries the ones its quote shows (see inlinePartsOf). Left
    // out, the next save, which builds the new draft's parts from this one,
    // stored the draft without them, and a send delivered it with broken images.
    const attachments = inside?.attachments ?? carriedParts(itemAttachments || [], msg.BodyStructure, rawMessageHtml || '');

    const settings = this.settingsStore?.getState();
    if (asNew) {
      // From the address a sent message left from, a one-off one included.
      // Anyone else's message is sent from where a forward of it would be:
      // its From is never taken for the user's.
      const sender = this.isSentMailbox(mailbox)
        ? draftSender(msg.Envelope?.From, ownAddress(settings) || activeUsername() || '', settings?.identities, settings?.allowCustomFrom)
        : { from: this.senderFor(msg.Envelope) };
      this.composeStore.openComposer({
        ...sender,
        subject: msg.Envelope?.Subject || '',
        to: formatAddrs(msg.Envelope?.To),
        cc: formatAddrs(msg.Envelope?.Cc),
        bcc: formatAddrs(msg.Envelope?.Bcc),
        text: textBody,
        // The message can be anyone's, and goes out under the user's name:
        // what executes in it is left behind, as in a quote.
        html: sanitizeQuotedHTML(rawMessageHtml || ''),
        format: savedAsHtml ? 'html' : 'text',
        attachments,
        // Its files and images are the original's parts until a save.
        quoteSource: { mailbox, uid: msg.UID.toString(), structure: msg.BodyStructure },
      }, { signature: 'none' });
      return;
    }
    const { text: _text, html: _html, attachments: _attachments, ...fields } = inside ?? {};
    this.composeStore.openComposer({
      ...fields,
      draftUid: msg.UID.toString(),
      draftMailbox: mailbox,
      ...draftSender(msg.Envelope?.From, ownAddress(settings) || activeUsername() || '', settings?.identities, settings?.allowCustomFrom),
      subject: msg.Envelope?.Subject || '',
      to: formatAddrs(msg.Envelope?.To),
      cc: formatAddrs(msg.Envelope?.Cc),
      bcc: formatAddrs(msg.Envelope?.Bcc),
      text: textBody,
      html: rawMessageHtml,
      format: savedAsHtml ? 'html' : 'text',
      attachments: attachments,
      // A forward's inline images are the draft's own parts now.
      quoteSource: { mailbox, uid: msg.UID.toString(), structure: msg.BodyStructure },
      // A reply saved as a draft still answers its message when it is sent.
      inReplyTo: msg.Envelope?.InReplyTo || undefined,
      references: Array.isArray(msg.References) && msg.References.length ? msg.References : undefined
    });
  }

  /**
   * A draft's HTML part, read for Edit Draft when the reader holds only its
   * text view, or null when it cannot be read.
   */
  private async readDraftHtml(mailbox: string, uid: string): Promise<string | null> {
    const cached = MessageCache.get(mailbox, uid, 'html');
    if (cached?.RawHtml !== undefined) return cached.RawHtml;
    try {
      const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/${uid}?view=html`);
      if (!res.ok) return null;
      const data = await res.json();
      const part = data.Part;
      if (!part || (part.MIMEType || part.MimeType || '').toLowerCase() !== 'text/html') return null;
      if (typeof data.Body === 'string') return data.Body;
      const raw = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/${uid}/raw?part=${Array.isArray(part.Path) ? part.Path.join('.') : part.Path}&text=1`);
      return raw.ok ? await raw.text() : null;
    } catch (e) {
      Logger.error('Failed to read the draft\'s HTML:', e);
      return null;
    }
  }

  /** Whether senders get a picture here. Their verification is drawn either way. */
  private get showSenderAvatars(): boolean {
    return this.settingsStore?.getState()?.showSenderAvatars ?? true;
  }

  /**
   * Whether a card offers its read toggle: wherever the toolbar offers one for
   * a single message (not in Trash, not in Sent), and not on a message that has
   * nothing to be unread about — your own sent copy, a draft.
   */
  private canToggleReadFor(item: ThreadMessageItem): boolean {
    if (!item.message || item.isSent || isUnsent(item.message)) return false;
    if (mailboxRoleByName(this.mailbox || '', this.mailboxes) === 'trash') return false;
    return (this.mailbox || '').toLowerCase() !== sentMailboxName(this.mailboxes).toLowerCase();
  }

  /** The newest message that can be answered: a draft is not something to
   * reply TO. `threadItems` is oldest first. */
  private get newestAnswerable(): ThreadMessageItem | undefined {
    return [...this.threadItems].reverse().find(item => item.message && !isUnsent(item.message));
  }

  /**
   * Answers the newest message, from the row under the last card.
   *
   * The body first: a collapsed card has none until it is opened, and a reply
   * built without it quotes nothing. `fetchItemBody` replaces the card in
   * `threadItems` once it lands, so the card is found again before it is
   * quoted from.
   */
  private async answerNewest(action: 'reply' | 'replyAll' | 'forward') {
    const target = this.newestAnswerable;
    if (!target) return;
    const key = this.itemKey(target);
    if (!target.content && !target.loading) await this.fetchItemBody(target);
    const loaded = this.threadItems.find(item => this.itemKey(item) === key) ?? target;
    await this._handleActionForItem(action, loaded);
  }

  /** Use the same message and quote as the visible reply controls. */
  answerFromKeyboard(action: 'reply' | 'replyAll' | 'forward') {
    if (this.selectedCount || this.openIsUnsent) return;
    return this.toolbarIsConversation ? this.answerNewest(action) : this._handleAction(action);
  }

  /**
   * Reply, Reply all and Forward, under the last card.
   *
   * What the toolbar's Reply became when the toolbar became about the
   * conversation. It could not stay up there — it answered the "open" message,
   * and nothing about a button over five cards says which that is — but
   * answering is the commonest thing anyone does with a conversation, and the
   * card headers that also offer it scroll away with a long message. Down here
   * the position is the operand: it follows the newest message, so it answers
   * the newest message.
   */
  private renderConversationReply() {
    if (!this.toolbarIsConversation || !this.newestAnswerable) return '';
    return html`
      <div class="conversation-reply">
        <alps-button variant="normal" icon="arrowBendUpLeft" @click=${() => this.answerNewest('reply')}>${this.i18nStore?.t('messageReader.reply')}</alps-button>
        <alps-button variant="normal" icon="arrowBendDoubleUpLeft" @click=${() => this.answerNewest('replyAll')}>${this.i18nStore?.t('messageReader.replyAll')}</alps-button>
        <alps-button variant="normal" icon="arrowBendUpRight" @click=${() => this.answerNewest('forward')}>${this.i18nStore?.t('messageReader.forward')}</alps-button>
      </div>
    `;
  }

  /**
   * One card. Rendered keyed by message (see the thread container below): the
   * conversation's answer puts the replies filed in Sent, and members from
   * other pages, among the cards already drawn, in date order. Unkeyed, Lit
   * handed each card element after an insertion to the next message, so the
   * open card's element took another message, and its body was rebuilt in a
   * new one while it was being read: a flash, and a jump in the scroll.
   */
  private renderThreadCard(item: ThreadMessageItem) {
    return html`
      <alps-thread-card
        id=${this.cardId(item)}
        .item=${item}
        .mailbox=${this.mailbox}
        .canToggleRead=${this.canToggleReadFor(item)}
        .showSenderAvatars=${this.showSenderAvatars}
        .offerAlwaysLoad=${this.offersAlwaysLoadFor(item)}
        .addingSender=${this.addingSenders.has(this.itemKey(item))}
        @toggle-expansion=${(e: CustomEvent) => this.toggleItemExpansion(e.detail.item)}
        @load-remote-resources=${(e: CustomEvent) => this.loadRemoteResourcesForItem(e.detail.item)}
        @always-load-from=${(e: CustomEvent) => this.alwaysLoadFrom(e.detail.item)}
        @retry-body=${(e: CustomEvent) => this.retryItemBody(e.detail.item)}
        @toggle-star=${(e: CustomEvent) => this.toggleItemStar(e.detail.item)}
        @delete-item=${(e: CustomEvent) => this.deleteItem(e.detail.item)}
        @action-for-item=${(e: CustomEvent) => this._handleActionForItem(e.detail.action, e.detail.item)}
        @edit-draft-for-item=${(e: CustomEvent) => { this._handleEditDraft(e.detail.item); }}
      ></alps-thread-card>
    `;
  }

  render() {

    const isBulk = this.selectedCount > 0;
    const enableThreading = this.settingsStore?.getState()?.enableThreading ?? true;

    if (!this.message && !isBulk) {
      return html`
        <div class="empty-reader-state">
          ${this.bulkProcessing ? html`
            <!--
              A bulk write is still running, and the rows it is about have
              already left the list — so the selection is empty and this pane
              would otherwise flip back to "select a message" while the server
              is still working. The loader is the one place left that can say
              so, and it needs no words to.
            -->
            <div class="bulk-spinner-container"><alps-loader></alps-loader></div>
          ` : this.i18nStore?.t('messageReader.selectMessage')}
        </div>
      `;
    }

    const currentView = this.localPreferredView || this.settingsStore?.getState()?.preferredView || 'html';

    const msg = this.message || {};
    const customTags = getMessageTags(msg.Flags, this.i18nStore);
    // User tags present on a single open message beyond the predefined labels
    // (already toggled above) — e.g. custom keywords from another client. Listed
    // in the tags popup so they can be removed individually.
    const otherTags = (isBulk || !this.message)
      ? []
      : getRemovableTags(msg.Flags).filter(t => !PREDEFINED_LABELS.includes(t.toLowerCase()));
    const sender = msg.Envelope?.From?.[0] || {};
    const senderAddress = sender.Mailbox && sender.Host ? `${sender.Mailbox}@${sender.Host}` : '';
    const senderName = sender.Name || senderAddress || (this.i18nStore?.t('messageList.unknownSender'));
    const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
    const hourFormat = String(this.settingsStore?.getState()?.hourFormat || 'auto');
    const dateStr = msg.Envelope?.Date ? formatFullDate(msg.Envelope.Date, dateFormat, hourFormat) : '';

    const bimiUrl = bimiAvatarUrlFor(msg, sender);

    const offers = folderActions(this.mailbox, this.mailboxes);
    const { isDrafts } = offers;

    // Above a conversation the toolbar keeps only what acts on all of it; what
    // acts on one message is on that message's card. See `toolbarIsConversation`.
    const isConversation = this.toolbarIsConversation;
    const offersMarkRead = this.readToggleMarksRead;
    const deleteTitle = isConversation
      ? this.i18nStore?.t('messageReader.deleteThread')
      : (this.message?.Flags?.includes(FLAG_DRAFT) || isDrafts)
        ? this.i18nStore?.t('messageReader.discardDraft')
        : this.i18nStore?.t('messageReader.delete');

    return html`
      <alps-toolbar class="toolbar" ?scrolled=${this.isScrolled}>
        ${this.layoutMode === 'full' ? html`
          <alps-icon-btn @click=${() => this.dispatchEvent(new CustomEvent('close'))} title=${this.i18nStore?.t('messageReader.back')} icon="arrowLeft"></alps-icon-btn>
          <div class="toolbar-separator desktop-only"></div>
        ` : ''}
        
        <div class="toolbar-spacer mobile-spacer"></div>
        
        ${renderMessageActions({
          i18nStore: this.i18nStore,
          mailbox: this.mailbox,
          mailboxes: this.mailboxes,
          deleteTitle,
          marksRead: offersMarkRead,
          // A star is a flag on ONE message, so over a conversation it is each
          // card's own star and not a button up here.
          starred: isConversation ? undefined : isBulk ? this.allSelectedStarred : !!this.message?.Flags?.includes(FLAG_FLAGGED),
          hasTag: tag => this.hasTag(tag),
          otherTags,
          onAction: (action, folder) => this._handleAction(action, folder),
          onTag: tag => this._handleTag(tag),
          onRemoveAllTags: () => this._handleRemoveAllTags(),
        })}

        <div class="toolbar-spacer desktop-spacer"></div>
        <div class="toolbar-separator mobile-only"></div>
          
          ${!isBulk ? html`
            ${this.message?.Flags?.includes(FLAG_DRAFT) || isDrafts ? html`
              <alps-icon-btn title=${this.i18nStore?.t('messageReader.editDraft')} @click=${this._handleEditDraft} icon="pen"></alps-icon-btn>
            ` : !isConversation ? html`
              <alps-icon-btn title=${this.i18nStore?.t('messageReader.reply')} @click=${() => this._handleAction('reply')} icon="arrowBendUpLeft"></alps-icon-btn>
            ` : ''}
            
            <alps-popup align="end" class="more-menu-popup">
              <alps-icon-btn slot="trigger" class="more-btn" title=${this.i18nStore?.t('messageReader.moreOptions')} icon="dotsThreeVertical"></alps-icon-btn>
            
            ${!(this.message?.Flags?.includes(FLAG_DRAFT) || isDrafts || isConversation) ? html`
            <button class="dropdown-item" @click=${() => this._handleAction('reply')}>
              ${renderIcon('arrowBendUpLeft')} <span class="item-text">${this.i18nStore?.t('messageReader.reply')}</span>
            </button>
            <button class="dropdown-item" @click=${() => this._handleAction('replyAll')}>
              ${renderIcon('arrowBendDoubleUpLeft')} <span class="item-text">${this.i18nStore?.t('messageReader.replyAll')}</span>
            </button>
            <button class="dropdown-item" @click=${() => this._handleAction('forward')}>
              ${renderIcon('arrowBendUpRight')} <span class="item-text">${this.i18nStore?.t('messageReader.forward')}</span>
            </button>
            <button class="dropdown-item" @click=${() => this._handleAction('editAsNew')}>
              ${renderIcon('pen')} <span class="item-text">${this.i18nStore?.t('messageReader.editAsNew')}</span>
            </button>
            <div class="dropdown-divider"></div>
            ` : ''}
            ${offers.archive ? html`
            <button class="dropdown-item" @click=${() => this._handleAction('archive')}>
              ${renderIcon('archiveBox')} <span class="item-text">${this.i18nStore?.t('messageReader.archive')}</span>
            </button>
            ` : ''}
            ${offers.reportSpam ? html`
            <button class="dropdown-item" @click=${() => this._handleAction('reportSpam')}>
              ${renderIcon('warningDiamond')} <span class="item-text">${this.i18nStore?.t('messageReader.reportSpam')}</span>
            </button>
            ` : ''}
            ${offers.notSpam ? html`
            <button class="dropdown-item" @click=${() => this._handleAction('notSpam')}>
              ${renderIcon('notSpam')} <span class="item-text">${this.i18nStore?.t('messageReader.notSpam')}</span>
            </button>
            ` : ''}
            <button class="dropdown-item" @click=${() => this._handleAction('delete')}>
              ${renderIcon('trash')} <span class="item-text">${deleteTitle}</span>
            </button>
            <alps-folder-selector-popup
              class="folder-selector"
              .mailboxes=${this.mailboxes}
              .currentMailbox=${this.mailbox}
              @folder-selected=${(e: CustomEvent) => this._handleAction(e.detail.isMove ? 'moveTo' : 'copyTo', e.detail.folderName)}
            >
              <button slot="trigger" class="dropdown-item">
                ${renderIcon('folderOpen')} <span class="item-text">${this.i18nStore?.t('messageReader.moveTo')}</span>
              </button>
            </alps-folder-selector-popup>
            ${offers.readToggle || !isConversation ? html`
            <div class="dropdown-divider"></div>
            ${offers.readToggle ? html`
            <button class="dropdown-item" @click=${() => this._handleAction('markUnread')}>
              ${offersMarkRead ? renderIcon('envelopeOpen') : renderIcon('envelopeUnread')} <span class="item-text">${offersMarkRead ? (this.i18nStore?.t('messageReader.markRead')) : (this.i18nStore?.t('messageReader.markUnread'))}</span>
            </button>
            ` : ''}
            ${!isConversation ? html`
            <button class="dropdown-item" @click=${() => this._handleAction('star')}>
              ${this.message?.Flags?.includes(FLAG_FLAGGED) ? renderIcon('starFourFill') : renderIcon('starFour')} <span class="item-text">${this.i18nStore?.t('messageReader.star')}</span>
            </button>
            ` : ''}
            ` : ''}
            ${!isConversation ? html`
            <div class="dropdown-divider"></div>
            <button class="dropdown-item" @click=${() => this._handleAction('print')}>
              ${renderIcon('printer')} <span class="item-text">${this.i18nStore?.t('messageReader.print')}</span>
            </button>
            ` : ''}
            <!-- Stays over a conversation: it is a preference about the READER,
                 not a verb on a message. -->
            <div class="dropdown-divider"></div>
            <button class="dropdown-item ${currentView === 'text' ? 'active' : ''}" ?disabled=${!this.hasText} @click=${() => this.hasText && this._handleAction('showPlaintext')}>
              ${renderIcon('textAlignLeft')}
              <span class="item-text">${this.i18nStore?.t('messageReader.showPlaintext')}</span>
            </button>
            <button class="dropdown-item ${currentView === 'html' ? 'active' : ''}" ?disabled=${!this.hasHtml} @click=${() => this.hasHtml && this._handleAction('showHtml')}>
              ${renderIcon('code')}
              <span class="item-text">${this.i18nStore?.t('messageReader.showHtml')}</span>
            </button>
            ${!isConversation ? html`
            <div class="dropdown-divider"></div>
            <button class="dropdown-item" @click=${() => this._handleAction('downloadMessage')}>
              ${renderIcon('downloadSimple')} <span class="item-text">${this.i18nStore?.t('messageReader.downloadMessage')}</span>
            </button>
            <button class="dropdown-item" @click=${() => this._handleAction('showOriginal')}>
              ${renderIcon('codeBlock')} <span class="item-text">${this.i18nStore?.t('messageReader.showOriginal')}</span>
            </button>
            ` : ''}
          </alps-popup>
          ` : ''}
      </alps-toolbar>
      
      ${isBulk ? html`
        <div class="reader-body">
          <div class="empty-reader-state bulk">
            ${this.bulkProcessing ? html`
              <div class="bulk-spinner-container">
                <alps-loader></alps-loader>
              </div>
            ` : html`
              <div class="selection-icon">${renderIcon('envelopeSimple')}</div>
            `}
            <!-- One sentence with the number inside it. The number followed by
                 a bare "messages selected" read "1 messages selected", and a
                 language whose noun changes with the count had no form to
                 agree with a number it never saw. -->
            <span>${this.i18nStore?.t('messageReader.messagesSelected', { count: this.selectedCount })}</span>
          </div>
        </div>
      ` : (enableThreading && (this.threadItems.length > 1 || this._isThread)) ? html`
        <div class="reader-body" @scroll=${this.handleScroll}>
          <div class="reader-header thread-header-grouped">
            <div class="reader-subject">
              ${customTags.length > 0 ? html`
                <div class="tag-pills">
                  ${customTags.map(tag => html`
                    <alps-tag .name=${tag.name} .color=${tag.color}></alps-tag>
                  `)}
                </div>
              ` : ''}
              <bdi>${msg.Envelope?.Subject || (this.i18nStore?.t('messageList.noSubject'))}</bdi>
            </div>
            <alps-icon-btn class="expand-all"
              icon=${this.allExpanded ? 'caretDoubleUp' : 'caretDoubleDown'}
              title=${this.i18nStore?.t(this.allExpanded ? 'messageReader.collapseAll' : 'messageReader.expandAll')}
              @click=${this.toggleAllExpansion}></alps-icon-btn>
          </div>
          <div class="thread-container">
            ${repeat(this.threadItems, item => this.itemKey(item), item => this.renderThreadCard(item))}
          </div>
          ${this.renderConversationReply()}
        </div>
      ` : html`
        <div class="reader-body" @scroll=${this.handleScroll}>
          <div class="reader-header">
          <div class="reader-subject">
            ${customTags.length > 0 ? html`
              <div class="tag-pills">
                ${customTags.map(tag => html`
                  <alps-tag .name=${tag.name} .color=${tag.color}></alps-tag>
                `)}
              </div>
            ` : ''}

            <bdi>${msg.Envelope?.Subject || (this.i18nStore?.t('messageList.noSubject'))}</bdi>
          </div>
          <div class="reader-meta">
            <div class="reader-sender-block">
              <div class="reader-sender-left">
                ${this.showSenderAvatars ? html`
                  <div class="avatar-container">
                    <alps-avatar .name=${senderName} .email=${senderAddress} .size=${40} .src=${bimiUrl}></alps-avatar>
                  </div>
                ` : ''}
                <div class="reader-sender-info">
                  ${sender.Name && sender.Name !== senderAddress ? html`
                    <div class="reader-sender-line">
                      <span class="reader-sender-name" dir="auto">${sender.Name}</span>
                      <alps-sender-auth-badge ?verified=${!!msg.HasBimiPotential} ?failed=${!!msg.HasBimiFailed}></alps-sender-auth-badge>
                    </div>
                    ${senderAddress ? html`<alps-recipient-pill address="${senderAddress}"></alps-recipient-pill>` : html`<span class="reader-sender-name" dir="auto">${senderName}</span>`}
                  ` : html`
                    <div class="reader-sender-line">
                      ${senderAddress ? html`<alps-recipient-pill address="${senderAddress}"></alps-recipient-pill>` : html`<span class="reader-sender-name" dir="auto">${senderName}</span>`}
                      <alps-sender-auth-badge ?verified=${!!msg.HasBimiPotential} ?failed=${!!msg.HasBimiFailed}></alps-sender-auth-badge>
                    </div>
                  `}
                </div>
              </div>
              <div class="desktop-date-container">
                <div class="reader-date desktop-date"><bdi>${dateStr}</bdi></div>
                ${msg.RFC822Size ? html`<div class="reader-size desktop-only"><bdi>${formatSize(msg.RFC822Size, this.i18nStore)}</bdi></div>` : ''}
              </div>
            </div>
            
            <div class="reader-recipients-block">
              <div class="reader-recipients">
                <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.to')}</span>
                <div class="reader-recipients-list">
                  ${msg.Envelope?.To && msg.Envelope.To.length > 0
          ? msg.Envelope.To.map((t: any) => t.Mailbox && t.Host ? html`<alps-recipient-pill name="${t.Name || ''}" address="${t.Mailbox}@${t.Host}"></alps-recipient-pill>` : '')
          : html`<span class="undisclosed-recipients">${msg.Flags?.includes(FLAG_DRAFT) ? (this.i18nStore?.t('messageReader.noRecipients')) : (this.i18nStore?.t('messageReader.undisclosed'))}</span>`
        }
                </div>
              </div>
              ${msg.Envelope?.Cc && msg.Envelope.Cc.length > 0 ? html`
                <div class="reader-recipients">
                  <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.cc')}</span>
                  <div class="reader-recipients-list">
                    ${msg.Envelope.Cc.map((t: any) => t.Mailbox && t.Host ? html`<alps-recipient-pill name="${t.Name || ''}" address="${t.Mailbox}@${t.Host}"></alps-recipient-pill>` : '')}
                  </div>
                </div>
              ` : ''}
              ${msg.Envelope?.Bcc && msg.Envelope.Bcc.length > 0 ? html`
                <div class="reader-recipients">
                  <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.bcc')}</span>
                  <div class="reader-recipients-list">
                    ${msg.Envelope.Bcc.map((t: any) => t.Mailbox && t.Host ? html`<alps-recipient-pill name="${t.Name || ''}" address="${t.Mailbox}@${t.Host}"></alps-recipient-pill>` : '')}
                  </div>
                </div>
              ` : ''}
              
              <div class="reader-recipients mobile-only">
                <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.date') || 'Date:'}</span>
                <div class="reader-recipients-list mobile-date-container">
                  <span class="reader-date mobile-date"><bdi>${dateStr}</bdi></span>
                  ${msg.RFC822Size ? html`<span class="reader-size mobile-size">(<bdi>${formatSize(msg.RFC822Size, this.i18nStore)}</bdi>)</span>` : ''}
                </div>
              </div>
            </div>
          </div>
        </div>

        ${!this.loading && this.attachments && this.attachments.length > 0 ? html`
          <alps-attachment-list
            class="desktop-attachments"
            .attachments=${this.attachments}
            .mailbox=${this.mailboxOfMessage(msg)}
            .messageUid=${msg.UID}
          ></alps-attachment-list>
        ` : ''}

        ${this.loading ? html`
          <div class="loading-overlay">
            <div class="loading-state">
              <alps-loader full-height .text=${this.i18nStore?.t('messageReader.loadingMessage') || 'Loading message...'}></alps-loader>
            </div>
          </div>
        ` : html`
          <div class="message-content">
          ${msg.HasBimiFailed ? html`
            <alps-banner variant="warning">
              <span>${this.i18nStore?.t('messageReader.senderUnverifiedWarning')}</span>
            </alps-banner>
          ` : ''}
          ${this.activeBanners && this.activeBanners.length > 0 ? html`
            ${this.activeBanners.map((banner: any) => banner)}
          ` : ''}
          ${this.hasRemoteResources && !this.allowRemoteResources ? html`
            <alps-banner variant="privacy">
              <span>${this.i18nStore?.t('messageReader.remoteContentWarning')}</span>
              <alps-button slot="action" variant="normal" @click=${this.loadRemoteResources}>${this.i18nStore?.t('messageReader.loadRemoteContent')}</alps-button>
              ${this.renderAlwaysLoadFrom(this.threadItems.find(entry => this.isOpenItem(entry)))}
            </alps-banner>
          ` : ''}
          ${this.message?.Flags?.includes(FLAG_DRAFT) ? html`
            <alps-banner>
              <span>${this.i18nStore?.t('messageReader.isDraft')}</span>
              <alps-button slot="action" variant="normal" @click=${this._handleEditDraft}>${this.i18nStore?.t('messageReader.editDraft')}</alps-button>
            </alps-banner>
          ` : ''}
          
          <div class="reader-content-wrapper">
            ${this.loadFailed ? html`
              <div class="reader-load-error">
                <div>${this.i18nStore?.t('messageReader.loadError')}</div>
                <alps-button variant="normal" @click=${() => this.retryItemBody(this.threadItems.find(item => this.isOpenItem(item)))}>
                  ${this.i18nStore?.t('messageReader.loadErrorRetry')}
                </alps-button>
              </div>
            ` : this.mimeType?.toLowerCase() === 'text/html' ? html`
              <iframe 
                class="reader-iframe"
                sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
                .srcdoc=${live(this.content)}
                @load=${this.onIframeLoad}
              ></iframe>
            ` : this.mimeType?.toLowerCase().startsWith('multipart/') || !this.content ? html`
              <div class="reader-empty-body">
                ${this.i18nStore?.t('messageReader.noReadableText')}
              </div>
            ` : html`
              <div class="reader-text-wrapper">
                <pre dir="auto" class="reader-preformatted" @click=${this.onTextBodyClick}>${renderLinkedText(this.content)}</pre>
              </div>
            `}
          </div>

        `}
      </div>

      ${!this.loading && this.attachments && this.attachments.length > 0 ? html`
        <alps-attachment-list
          class="mobile-attachments"
          .attachments=${this.attachments}
          .mailbox=${this.mailboxOfMessage(msg)}
          .messageUid=${msg.UID}
        ></alps-attachment-list>
      ` : ''}
      `}
    `;
  }
}
