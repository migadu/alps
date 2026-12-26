import { LitElement, html, css, nothing } from 'lit';
import { customElement, eventOptions, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import {
  appendAttachmentFields, appendSenderFields, bccRecipients, composeContext,
  attachmentSource, discardedInlineAfterSave, draftContentKey, DraftRefusedError, enclosedAfterSave, incompleteSender,
  keptAfterSave, localFile, losesEnclosed, postedAttachments, prepareDraft, quoteSourceAfterSave, recoverUploads,
  releaseOmittedUploads, recipientField, reconcileSavedAttachments, uploadGone,
} from '../store/compose-store';
import type { ComposerInstance, ComposeStore } from '../store/compose-store';
import { handleAttachClick, abortUpload, deleteAttachment, uploadFiles, clipboardImages, imageTypes } from '../utils/attachment-utils';
import { ComposeAccountChangedError, messageOperations, MessageTooLargeError, MissingUploadsError, SenderNotAllowedError } from '../services/message-operations';
import { lacksAddress, otherSenders, ownAddress, readUserSettings, standInSender } from '../store/settings-store';
import './alps-address-input.js';
import type { AlpsAddressInput } from './alps-address-input.js';
import './alps-message-composer.js';
import './alps-button.js';
import './alps-attachment-list';
import './alps-loader';
import './alps-input.js';
import './alps-select.js';
import './ui-confirm.js';
import './alps-popup.js';
import { AlpsPopup } from './alps-popup.js';
import './alps-attachment-list.js';
import './alps-emoji-selector-popup.js';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { settingsContext, SettingsStore } from '../store/settings-store';
import { cidReferencesOf } from '../utils/html-sanitizer';
import { Logger } from '../utils/logger';
import { isComposingKey } from '../utils/active-element';
import { appendReplyFields } from '../utils/reply-context';
import { registry } from '../plugin-registry';
import { MessageCache } from '../utils/message-cache';
import { motionStyles } from '../utils/motion';
import { findIdentity, identityAddress, sameAddress, senderLabel } from '../utils/identities';
const UNDO_TOAST_TIMEOUT_MS = 5000;
const CUSTOM_SENDER = ':custom:';

/** Stands for an image inside an encrypted draft that this page has not
 * decrypted, as after it was loaded again: a frame with nothing in it. */
const UNREAD_IMAGE = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"><rect x="1" y="1" width="94" height="62" rx="6" fill="none" stroke="#888" stroke-width="2" stroke-dasharray="6 5"/></svg>');

/** A draft on the server: its mailbox, and its UID there. */
type StoredDraft = { mailbox: string; uid: string };

function hasBody(c: ComposerInstance): boolean {
  if (c.text?.trim()) return true;
  if (c.format !== 'html' || !c.html || !c.attachments?.length) return false;
  const shown = cidReferencesOf(c.html);
  return c.attachments.some(a => a.inline && shown.has(a.contentId));
}

@customElement('alps-floating-composer')
export class AlpsFloatingComposer extends LitElement {
  @consume({ context: composeContext })
  composeStore!: ComposeStore;

  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @consume({ context: settingsContext })
  settingsStore!: SettingsStore;

  @property({ type: Object }) instance!: ComposerInstance;
  @property({ type: Number }) index: number = 0;
  @property({ type: Number }) totalOpen: number = 1;
  @property({ type: Number }) totalMinimized: number = 0;
  @property({ type: Number }) openIndex: number = 0;
  @property({ type: Number }) minimizedIndex: number = 0;

  @state() private showCc = false;
  @state() private showBcc = false;
  /** An address is typed in To, Cc or Bcc and not yet a pill: Send can be
   * pressed for it, and takes it (see _takeTypedRecipients). */
  @state() private typedRecipient = false;
  @state() private showDiscardConfirm = false;
  @state() private windowWidth = window.innerWidth;
  @state() private windowHeight = window.innerHeight;
  @state() private isSaving = false;
  @state() private isDragOver = false;
  /** How tall the attachment tray wants to be (its `tray-height`): the window
   * grows by this much, so attachments add room rather than take the body's. */
  @state() private trayHeight = 0;

  private autoSaveTimer: number | null = null;
  /** The save on the wire, for a close or a discard to wait out. */
  private savingPromise: Promise<boolean | StoredDraft> | null = null;
  /**
   * The draft the last save stored, by its UID and its content key as the
   * composer holds it once the answer is applied. `null` when that is not
   * known, as before the first save from this window, or after one that left
   * edits unsaved.
   */
  private storedDraft: { uid: string; key: string } | null = null;
  /** The last save failed for a reason the user has been told. */
  private saveRefusalSaid = false;
  /** Set once a discard is under way: no save may store the draft again. */
  private discarding = false;
  /** Uploads already in flight when Save & close hid this window: each one
   * that fails is listed as a file to add again, even after an earlier
   * failure has already brought the window back. */
  private closedUploads = new Set<string>();
  private reopeningForUploadFailure = false;
  /** The undo window of a send, and how to end it as Undo does. */
  private undoSendTimer: number | null = null;
  private cancelUndoSend: (() => void) | null = null;

  private _handleI18nChange = () => {
    this.requestUpdate();
  };

  /** The From row follows the identities, which Settings can change under an
   * open window. */
  private _handleSettingsChange = () => {
    this.requestUpdate();
  };

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('resize', this._handleResize);
    window.addEventListener('dragover', this._handleWindowDragOver);
    window.addEventListener('dragleave', this._handleWindowDragLeave);
    window.addEventListener('alps-composer-drop', this._handleGlobalDropHandled as EventListener);
    this.composeStore?.addEventListener?.('change', this._handleStoreChange);
    this.composeStore?.addEventListener?.('focus-composer', this._handleFocusRequest);
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.i18nStore?.addEventListener('change', this._handleI18nChange);
      this.settingsStore?.addEventListener?.('change', this._handleSettingsChange);
    });
    if ((this.instance.cc && this.instance.cc.length > 0)) this.showCc = true;
    if ((this.instance.bcc && this.instance.bcc.length > 0)) this.showBcc = true;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('resize', this._handleResize);
    window.removeEventListener('dragover', this._handleWindowDragOver);
    window.removeEventListener('dragleave', this._handleWindowDragLeave);
    window.removeEventListener('alps-composer-drop', this._handleGlobalDropHandled as EventListener);
    this.composeStore?.removeEventListener?.('change', this._handleStoreChange);
    this.composeStore?.removeEventListener?.('focus-composer', this._handleFocusRequest);
    this.i18nStore?.removeEventListener('change', this._handleI18nChange);
    this.settingsStore?.removeEventListener?.('change', this._handleSettingsChange);
    this._clearAutoSave();
    // A send still in its undo window goes no further once the window is
    // gone. A sign-out takes it away, and the timer used to send the message
    // anyway, under whichever session was signed in by then.
    this._clearUndoSend();
    this.closedUploads.clear();
  }

  /**
   * Follows this window's composer through the store. The shell passes a new
   * composer only when the set of windows changes, not for each keystroke,
   * so what was typed, and where the window sits, arrive here.
   */
  private _handleStoreChange = () => {
    const next = this.composeStore.getComposer(this.instance.id);
    // Saved by someone else, the sign-out flush: whether or not this window
    // hears how that save went, the server may hold a newer draft than the
    // one this window last stored, under a new UID.
    if (next?.isSaving && !this.isSaving) this.storedDraft = null;
    if (this.instance.closing && !next?.closing && !this.reopeningForUploadFailure) {
      this.closedUploads.clear();
    }
    if (next && next !== this.instance) this.instance = next;
  };

  private _handleFocusRequest = (e: Event) => {
    if ((e as CustomEvent<{ id: string }>).detail.id === this.instance.id) this._returnToEditor();
  };

  private _handleWindowDragOver = () => {
    // If window receives dragover, it means the drag is outside the composer
    // (since composer stops propagation of dragover)
    if (this.isDragOver) {
      this.isDragOver = false;
    }
  };

  private _handleWindowDragLeave = (e: DragEvent) => {
    // If relatedTarget is null, the drag left the browser window entirely
    if (e.relatedTarget === null && this.isDragOver) {
      this.isDragOver = false;
    }
  };

  private _handleGlobalDropHandled = () => {
    if (this.isDragOver) {
      this.isDragOver = false;
    }
  };

  firstUpdated() {
    void this._focusNewEditor();
  }

  /**
   * Puts the caret in a new window's editor as soon as the editor exists.
   *
   * The composer builds its editor in its own first update, which follows this
   * window's. A 100 ms timer stood in for that wait, and for those 100 ms focus
   * stayed on the button that opened the window: a letter typed then was lost,
   * and a space pressed that button again, opening a second composer or a
   * second reply.
   */
  private async _focusNewEditor() {
    const composer = this.composer as any;
    if (!composer) return;
    await composer.updateComplete;
    if (this.isConnected && composer.isConnected) composer.focusEditor?.();
  }

  private _clearAutoSave() {
    if (this.autoSaveTimer !== null) {
      window.clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }
  }

  private _clearUndoSend() {
    if (this.undoSendTimer !== null) {
      window.clearTimeout(this.undoSendTimer);
      this.undoSendTimer = null;
    }
    const cancel = this.cancelUndoSend;
    this.cancelUndoSend = null;
    cancel?.();
  }

  /**
   * Whether a send has to stop after an await: this window is gone, or its
   * composer has left the store, as a sign-out takes every composer. A
   * composer still in the store is given back, so it is not left sending.
   */
  private _sendCutShort(id: string): boolean {
    const current = this.composeStore.getComposer(id);
    if (this.isConnected && current) return false;
    if (current) this.composeStore.updateComposer(id, { isSending: false, minimized: false });
    return true;
  }

  updated(changedProperties: Map<string, any>) {
    if (changedProperties.has('instance') && this.instance.dirty && !this.instance.isSending && !this.instance.isSaving) {
      this._scheduleAutoSave();
    }
  }

  private accountChanged = false;

  private _accountChanged() {
    // A refused save leaves the draft dirty. Pause automatic retries until
    // the user returns to the original account and reopens the draft.
    this.accountChanged = true;
    this._clearAutoSave();
    this.composeStore.persistNow();
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: { i18nKey: 'composer.accountChanged', type: 'error', duration: 0 }
    }));
  }

  private _scheduleAutoSave() {
    this._clearAutoSave();
    if (this.discarding || this.accountChanged) return;
    this.autoSaveTimer = window.setTimeout(() => {
      // Nothing is saved during an account switch. One that fails leaves this
      // window open with its draft unsaved, so the save waits for the outcome.
      // One that goes through takes the window, and this timer with it.
      if (this.composeStore?.switchingAccount) this._scheduleAutoSave();
      else this._saveDraft();
    }, 3000); // 3 seconds auto-save
  }

  /**
   * Saves the draft.
   *
   * Returns whether the message is SAFE — either stored on the server, or never
   * stored and so empty there is nothing to store. `false` means a save was
   * attempted and did not land, which is the one case where closing the window
   * would destroy what the user wrote. See `_handleCloseClick`.
   *
   * A save that finds its window gone answers with the draft it stored, as
   * safe as `true`: a discard closes the window without waiting for the save,
   * and deletes that draft once it knows it (see `_performDiscard`).
   *
   * With `ask`, for a save the user is waiting for, a plugin may ask for what
   * it needs, such as a passphrase. The autosave interrupts nobody's typing.
   */
  private _saveDraft(ask = false): Promise<boolean | StoredDraft> {
    // A save is already in flight; a second one now would race it.
    if (this.savingPromise || this.composeStore?.switchingAccount) return Promise.resolve(false);
    this.saveRefusalSaid = false;
    const running = this._saveDraftWithoutGoneUploads(ask).finally(() => {
      if (this.savingPromise === running) this.savingPromise = null;
    });
    this.savingPromise = running;
    return running;
  }

  /**
   * `_doSaveDraft`, and once more when the server no longer holds uploads the
   * save named, as after a session expired: those are listed as files to add
   * again, and the rest of the draft is saved without them. Every save used
   * to fail on them until the user removed them by hand. Twice at most: the
   * server names every upload it lacks at once, so a second refusal is one
   * more let go between the two requests, left to the next autosave.
   */
  private async _saveDraftWithoutGoneUploads(ask: boolean): Promise<boolean | StoredDraft> {
    const id = this.instance.id;
    for (let attempt = 1; ; attempt++) {
      try {
        return await this._doSaveDraft(ask);
      } catch (error) {
        if (error instanceof DraftRefusedError) {
          this.saveRefusalSaid = error.said;
          return false;
        }
        if (error instanceof ComposeAccountChangedError) {
          this._accountChanged();
          return false;
        }
        if (error instanceof MessageTooLargeError) {
          this.saveRefusalSaid = true;
          this._toastMessageTooLarge();
          return false;
        }
        if (!(error instanceof MissingUploadsError)) throw error;
        this._markUploadsGone(id, error.uuids);
        if (attempt === 2 || !this.isConnected || !this.composeStore.getComposer(id)) return false;
      }
    }
  }

  /**
   * Lists the attachments whose uploads the server no longer holds as files
   * to add again, and says so. They stay on screen under their names and are
   * sent with nothing, which also leaves the composer unsaved.
   */
  private _markUploadsGone(id: string, uuids: string[]) {
    const composer = this.composeStore.getComposer(id);
    if (!composer) return;
    const gone = new Set(uuids);
    let count = 0;
    const attachments = (composer.attachments || []).map(a => {
      if (!a.uuid || !gone.has(a.uuid)) return a;
      count++;
      return uploadGone(a);
    });
    if (count === 0) return;
    this.composeStore.updateComposer(id, recoverUploads(composer, attachments));
    this._toastUploadsGone(count);
  }

  private _toastMessageTooLarge() {
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: { message: this.i18nStore?.t('composer.messageTooLarge'), type: 'error', duration: 8000 }
    }));
  }

  private _toastUploadsGone(count: number) {
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: {
        message: this.i18nStore?.t('composer.attachmentsGone', { count }),
        type: 'error',
        duration: 8000
      }
    }));
  }

  private async _doSaveDraft(ask: boolean): Promise<boolean | StoredDraft> {
    const id = this.instance.id;
    const generation = MessageCache.generation();
    const currentInstance = this.composeStore.getComposer(id) || this.instance;
    // `isSaving` in the store is the sign-out flush saving this draft, which a
    // second save beside it would race.
    if (currentInstance.isSending || currentInstance.isSaving || this.discarding || incompleteSender(currentInstance)) return false;
    // Its cid: is already in the body, but the server cannot write the image until it has the upload.
    if (currentInstance.attachments?.some(a => a.inline && a.uploading)) return false;

    // Check if we have anything to save
    const hasRecipient = (currentInstance.to?.length || 0) > 0 || (currentInstance.cc?.length || 0) > 0 || (currentInstance.bcc?.length || 0) > 0;
    const hasAttachments = postedAttachments(currentInstance).some(a => !a.signatureImage && (a.uuid || a.partPath || a.enclosed));
    const textIsJustInitial = currentInstance.text?.trim() === currentInstance.initialText?.trim();
    const hasContent = !textIsJustInitial || (currentInstance.subject?.trim().length || 0) > 0 || hasAttachments;
    // Only for a message never stored. A stored draft emptied to blank is
    // saved as it is: taken for nothing to lose, it stayed in Drafts with the
    // recipients, subject and text the user had removed, and Close took the
    // window away without a save. Saved, not deleted, so emptying the text
    // before writing it again loses nothing.
    if (!hasRecipient && !hasContent && !currentInstance.draftUid) {
      releaseOmittedUploads(currentInstance);
      const kept = keptAfterSave(currentInstance.attachments || [], currentInstance);
      const discarded = discardedInlineAfterSave(currentInstance, currentInstance);
      if (kept !== currentInstance.attachments || Object.keys(discarded).length > 0) {
        this.composeStore.updateComposer(id, { attachments: kept, ...discarded, dirty: false });
      }
      return true; // nothing to lose
    }

    // Already stored as it is. Each save rewrites the whole message on the
    // server, reading back every part the draft holds, so one that stores
    // nothing new is all cost: the timer an upload's progress armed fired
    // after that upload's own save, and stored the same draft again.
    const contentKey = draftContentKey(currentInstance);
    if (this.storedDraft && this.storedDraft.uid === currentInstance.draftUid && this.storedDraft.key === contentKey) {
      // An edit undone leaves the composer marked unsaved, with nothing to save.
      if (currentInstance.dirty) this.composeStore.updateComposer(id, { dirty: false });
      return true;
    }

    this.isSaving = true;
    // In the store too, so the sign-out flush leaves this draft to this save.
    this.composeStore.updateComposer(id, { isSaving: true });
    try {
      const sentUuids = (currentInstance.attachments || []).map(a => a.uuid).filter(Boolean);
      const bcc = this._bccRecipients(currentInstance);
      const formData = this._buildFormData(currentInstance, bcc);
      formData.append('save_as_draft', '1');
      const { form, enclosed } = await prepareDraft(formData, currentInstance, { ask, i18nStore: this.i18nStore });
      // Discarded, or signed out, meanwhile: there is nothing left to store.
      if (generation !== MessageCache.generation() || !this.composeStore.getComposer(id)) return false;

      // Not known again until this save is answered: one that fails or times
      // out may still have been stored by the server, under a new UID.
      this.storedDraft = null;
      const result = await messageOperations.saveDraft(form, this.composeStore.account);
      if (result) this.accountChanged = false;

      // A save can finish after sign-out/account switching, or after its
      // window left. Its old mailbox/UID must not renumber another account's
      // reader or rows. A remounted window still owned by this session can
      // accept its answer normally.
      if (generation !== MessageCache.generation()) return !!result;
      if (!this.composeStore.getComposer(id)) {
        // Discarded while this was on the wire: the draft it stored is the
        // discard's to delete, and only this answer says which one it is.
        return result?.uid ? { mailbox: result.mailbox, uid: String(result.uid) } : !!result;
      }

      if (result) {
        const oldUid = this.instance.draftUid;
        // The store still owns this draft even when a replacement element
        // renders its window. Announce and apply the new UID to that owner.
        window.dispatchEvent(new CustomEvent('draft-autosaved', {
          detail: {
            oldUid,
            // A UID means something only in its mailbox, and a draft is on
            // screen outside Drafts too — a search of all mailboxes lists it.
            oldMailbox: this.instance.draftMailbox,
            newUid: result.uid,
            mailbox: result.mailbox,
            // The draft the request stored, as it posted it. The window as it
            // is now may hold edits made while the save was out, which are not
            // in this draft; they leave the composer dirty, and the next save
            // brings the row up to date. The recipients come from the same
            // snapshot, so the event describes one draft.
            subject: (currentInstance.subject || '').trim(),
            to: currentInstance.to,
            cc: currentInstance.cc,
            // The server confirms what it stored: unreadable Bcc is omitted.
            // Older servers fall back to the posted snapshot, including self.
            bcc: result.bcc ?? bcc,
            size: result.size,
            // A file the request carried: an upload still in flight is not in
            // this draft, and the quote's own images are not files.
            // An encrypted draft is listed with the file that holds it.
            hasAttachments: !!enclosed || (currentInstance.attachments || []).some(a => !a.inline && (a.uuid || a.partPath))
          }
        }));
      }

      if (result) {
        releaseOmittedUploads(currentInstance, form);
        // Clean only if nothing changed while the request was out. What was
        // typed meanwhile is not in this draft, and marking it clean let a
        // close, which saves only a dirty composer, or a sign-out drop it.
        const latest = this.composeStore.getComposer(this.instance.id) || currentInstance;
        const updates: any = {
          dirty: draftContentKey(latest) !== contentKey,
          draftUid: result.uid,
          draftMailbox: result.mailbox
        };
        if (enclosed) {
          updates.attachments = enclosedAfterSave(latest.attachments || [], currentInstance.attachments || [], enclosed);
        } else if (result.attachments) {
          // Entry by entry, from the composer as it is now. Each entry this
          // save carried becomes the part it is stored as, which the answer
          // names by the upload or the earlier part it came from; one picked
          // during the save is kept as it is. One removed during the save
          // stays removed, and leaves the composer unsaved, so the next save
          // stores the draft without it. Rebuilt from the answer, the list
          // had it back, and the next save and the send carried it again.
          updates.attachments = reconcileSavedAttachments(latest.attachments || [], currentInstance.attachments || [], result.attachments);
        }
        // Nor the quote's images the save left out: see keptAfterSave.
        const listed = updates.attachments ?? latest.attachments;
        const kept = listed && keptAfterSave(listed, currentInstance);
        if (kept !== listed) updates.attachments = kept;
        // The quote of a draft being edited follows the draft: see quoteSourceAfterSave.
        const quoteSource = quoteSourceAfterSave(currentInstance, result);
        if (quoteSource) updates.quoteSource = quoteSource;
        // An encrypted draft's structure says nothing of what is inside it.
        Object.assign(updates, discardedInlineAfterSave(latest, currentInstance, enclosed ? {} : result));
        this.composeStore.updateComposer(this.instance.id, updates);

        // If the composer became dirty while saving, or new attachments were added, schedule another save
        const latestComposer = this.composeStore.getComposer(this.instance.id);
        this.storedDraft = latestComposer && !latestComposer.dirty
          ? { uid: result.uid, key: draftContentKey(latestComposer) }
          : null;
        const hasUnsavedAttachments = (latestComposer?.attachments || []).some(a => a.uuid && !sentUuids.includes(a.uuid));
        if (this.isConnected && (latestComposer?.dirty || hasUnsavedAttachments)) {
          this._scheduleAutoSave();
        }
      }
      return !!result;
    } finally {
      this.isSaving = false;
      if (this.composeStore.getComposer(id)) this.composeStore.updateComposer(id, { isSaving: false });
    }
  }

  /** The Bcc the request stores, including the user's own address if enabled. */
  private _bccRecipients(currentInstance: ComposerInstance): string[] {
    // `readUserSettings`, not a hand-parse of `alps_settings`: that key holds
    // only theme and layout values, so `bccMyself`, `loginUsername` and
    // `replyTo` were all undefined here and both settings were inert.
    return bccRecipients(currentInstance, readUserSettings(this.composeStore.account));
  }

  private _buildFormData(currentInstance: ComposerInstance, bcc = this._bccRecipients(currentInstance)): FormData {
    const formData = new FormData();
    const to = currentInstance.to || [];
    const cc = currentInstance.cc || [];

    const text = currentInstance.text || '';
    const subject = (currentInstance.subject || '').trim();

    appendSenderFields(formData, currentInstance, readUserSettings(this.composeStore.account));
    formData.append('to', recipientField(to));
    formData.append('cc', recipientField(cc));
    formData.append('bcc', recipientField(bcc));
    formData.append('subject', subject);
    formData.append('text', text);
    if (currentInstance.format === 'html' && currentInstance.html) {
      formData.append('html', currentInstance.html);
    }

    appendAttachmentFields(formData, currentInstance);

    if (currentInstance.draftMailbox) {
      formData.append('draft_mailbox', currentInstance.draftMailbox);
    }
    if (currentInstance.draftUid) {
      formData.append('draft_uid', currentInstance.draftUid);
    }
    appendReplyFields(formData, currentInstance);

    return formData;
  }

  private _handleResize = () => {
    this.windowWidth = window.innerWidth;
    this.windowHeight = window.innerHeight;
  };

  private get composer(): any {
    return this.shadowRoot!.querySelector('alps-message-composer');
  }

  /** Gives the editor the keyboard, the caret where the user left it, once the
   * window is drawn as it now is: a minimized one cannot take the focus. */
  private _returnToEditor() {
    void this.updateComplete.then(() => {
      if (this.isConnected) this.composer?.focusEditor?.(true);
    });
  }

  private _toggleMinimize() {
    if (this.instance.isSending) return;
    const restoring = !!this.instance.minimized;
    this.composeStore.updateComposer(this.instance.id, {
      minimized: !this.instance.minimized,
      expanded: false
    });
    if (restoring) {
      this.composeStore.bringComposerToFront(this.instance.id);
      this._returnToEditor();
    }
  }

  private _wasActiveOnMousedown = false;

  private _handleHeaderClick() {
    if (this.instance.isSending) return;
    this.composeStore.bringComposerToFront(this.instance.id);
    if (this.instance.minimized) {
      this.composeStore.updateComposer(this.instance.id, { minimized: false });
      this._returnToEditor();
    } else if (!this._wasActiveOnMousedown) {
      this._returnToEditor();
    }
  }

  /**
   * Whether the window shows maximized. Minimized wins: sending minimizes the
   * window and leaves `expanded` as it was, so that Undo gives the window back
   * at the size it had. Read the other way round, a maximized window stayed
   * centred and modal over the page, its backdrop blocking every click, for as
   * long as the send took.
   */
  private get _isExpanded(): boolean {
    return !!this.instance.expanded && !this.instance.minimized;
  }

  private _toggleExpand() {
    if (this.instance.isSending) return;
    this.composeStore.updateComposer(this.instance.id, {
      expanded: !this._isExpanded,
      minimized: false
    });
  }

  /**
   * Completes a close that was deferred while an upload finished.
   *
   * `_handleCloseClick` sets `closing: true` and returns when attachments are
   * still in flight; this runs when the last one settles. It used to be
   * `this._saveDraft().then(() => closeComposer(...))` — closing regardless of
   * whether the save landed, which is the message-loss bug e85d153 fixed on the
   * close button itself and missed here, on the path a user takes precisely
   * when their message has attachments worth waiting for.
   */
  private async _finishDeferredClose() {
    await this.savingPromise?.catch(() => false);
    if (!this.isConnected || !this.composeStore.getComposer(this.instance.id)) return;
    if (this._keepOpenForMissingUploads()) return;
    if (await this._saveDraft(true)) {
      if (!this.isConnected || !this.composeStore.getComposer(this.instance.id)) return;
      if (this._keepOpenForMissingUploads(false)) return;
      // Its draft was opened again meanwhile, and the window with it.
      if (!this.composeStore.getComposer(this.instance.id)?.closing) return;
      this.composeStore.closeComposer(this.instance.id);
      return;
    }
    if (!this.isConnected || !this.composeStore.getComposer(this.instance.id)) return;
    // Take the window back out of its closing state, or it stays on screen
    // with no way to complete the gesture.
    this.composeStore.updateComposer(this.instance.id, { closing: false } as any);
    if (this.saveRefusalSaid || this.accountChanged) return;
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: {
        message: this.i18nStore?.t('composer.draftSaveFailedKeepOpen')
          || 'Could not save this draft — the window stays open so nothing is lost',
        type: 'error',
        duration: 6000
      }
    }));
  }

  /**
   * A saved draft cannot store the Add again markers. Closing would remove
   * the only reminder that the message still needs a file, even after a
   * successful autosave of everything else.
   */
  private _keepOpenForMissingUploads(notify = true): boolean {
    const current = this.composeStore.getComposer(this.instance.id);
    const count = (current?.attachments || []).filter(a => a.missing).length;
    if (!count) return false;
    this.composeStore.updateComposer(this.instance.id, { closing: false, minimized: false });
    if (notify) this._toastUploadsGone(count);
    return true;
  }

  private _recipientFields(): AlpsAddressInput[] {
    return Array.from(this.shadowRoot?.querySelectorAll<AlpsAddressInput>('alps-address-input') ?? []);
  }

  private _noteTypedRecipient = () => {
    this.typedRecipient = this._recipientFields().some(field => field.hasPendingAddress);
  };

  private _recipientsChanged(field: 'to' | 'cc' | 'bcc', e: CustomEvent) {
    this.composeStore.updateComposer(this.instance.id, { [field]: e.detail.addresses });
    this._noteTypedRecipient();
  }

  /**
   * Makes the addresses typed in To, Cc and Bcc, and not yet pills, pills,
   * before Close or Send reads the composer. Each field does so when it loses
   * the focus, but Close and Send must not depend on the press having taken
   * it: what is typed is what the user means to save or send.
   */
  private _takeTypedRecipients() {
    for (const field of this._recipientFields()) field.commitPending();
  }

  private async _handleCloseClick() {
    if (this.instance.isSending) return;
    if (this._focusIncompleteSender()) return;
    this._takeTypedRecipients();
    const uploading = (this.composeStore.getComposer(this.instance.id)?.attachments ?? this.instance.attachments ?? [])
      .filter(a => a.uploading);
    if (uploading.length > 0) {
      for (const a of uploading) {
        if (a._tempId && !a.inline) this.closedUploads.add(a._tempId);
      }
      this.composeStore.updateComposer(this.instance.id, { closing: true } as any);
      return;
    }

    // AWAITED, and the close is conditional on it.
    //
    // This used to fire the save and close in the same tick. `closeComposer`
    // drops the composer from state and immediately persists the reduced list,
    // so a save that then failed — offline, a 500, a full mailbox — left the
    // message gone from the screen AND gone from localStorage, having never
    // reached the server. Total, silent loss of what the user wrote, on the
    // gesture they use to put a message aside for later.
    //
    // An autosave already on the wire is waited out first. Its answer decides
    // whether anything is left to save, and a second save beside it was
    // refused and reported as a failure while the first one was still running.
    // Then the store's answer, not the rendered property's, which lags it: a
    // save that has just landed may have left the composer dirty.
    await this.savingPromise?.catch(() => false);
    if (this._keepOpenForMissingUploads()) return;
    const current = this.composeStore.getComposer(this.instance.id) || this.instance;
    if (current.dirty) {
      const saved = await this._saveDraft(true);
      if (!saved) {
        if (this.saveRefusalSaid || this.accountChanged) return;
        window.dispatchEvent(new CustomEvent('show-toast', {
          detail: {
            message: this.i18nStore?.t('composer.draftSaveFailedKeepOpen')
              || 'Could not save this draft — the window stays open so nothing is lost',
            type: 'error',
            duration: 6000
          }
        }));
        return;
      }
    }
    if (this._keepOpenForMissingUploads(false)) return;
    // The window stays on screen while Close saves it, and what was typed
    // meanwhile is not in that save. Closing once the save landed took the
    // newer text from the screen and from localStorage, and the server never
    // had it. So the window stays open with it, as for a user who changed
    // their mind: the autosave the save armed stores it, and Close again
    // saves it and closes. Saving it here instead would take the window away
    // mid-sentence, after as many saves as the typing took.
    //
    // A save that was sent leaves the composer dirty only for what changed
    // while it was out. A composer with nothing in it to save, blank and
    // never stored, is not sent, and stays the object it was, still marked
    // edited: the store replaces a composer on each update. That one closes.
    const latest = this.composeStore.getComposer(this.instance.id);
    if (latest !== current && latest?.dirty) return;
    this.composeStore.closeComposer(this.instance.id);
  }

  private _handleDiscardClick() {
    this._clearAutoSave();

    const isSaved = !!this.instance.draftUid;
    const isDirty = this.instance.dirty;

    const hasRecipient = (this.instance.to?.length || 0) > 0 || (this.instance.cc?.length || 0) > 0 || (this.instance.bcc?.length || 0) > 0;
    const hasAttachments = this.instance.attachments?.some(a => !a.signatureImage);
    const textIsJustInitial = this.instance.text?.trim() === this.instance.initialText?.trim();
    const hasContent = !textIsJustInitial || (this.instance.subject?.trim().length || 0) > 0 || hasAttachments;
    const isBlank = !hasRecipient && !hasContent;

    // The only condition under which we do not ask for confirmation is if 
    // the message is completely blank and not saved.
    if (!isBlank || isSaved || isDirty) {
      this.showDiscardConfirm = true;
    } else {
      this._performDiscard();
    }
  }

  private async _confirmDiscard() {
    this.showDiscardConfirm = false;
    this._performDiscard();
  }

  private _toastDiscardFailed() {
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: {
        message: this.i18nStore?.t('composer.discardFailed')
          || 'The draft could not be deleted from the server and is still in Drafts.',
        type: 'error',
        duration: 5000
      }
    }));
  }

  /**
   * Discards the message: the window goes at once, and the draft is deleted
   * behind it.
   *
   * A save may be on the wire, as one is the moment the last upload lands,
   * and it writes the whole draft again, every attached byte of it. The
   * window used to stay up until that save came back, and then until the
   * delete and its re-sync had, so a confirmed Discard sat unanswered for
   * seconds on exactly the messages with the most in them. It stayed up only
   * to learn which draft the save stored, and the save now answers with that
   * itself (see `_doSaveDraft`).
   *
   * The returned promise settles once the draft is deleted. Only tests await it.
   */
  private async _performDiscard() {
    this.discarding = true;
    this._clearAutoSave();
    const id = this.instance.id;
    const generation = MessageCache.generation();
    // The store, not the rendered property, which lags it.
    const current = this.composeStore.getComposer(id) || this.instance;
    // Uploads are stopped, and the server's copies of finished ones let go.
    // A save on the wire has taken out the ones it carries, or, refused for
    // their loss, stores nothing.
    for (const att of current.attachments || []) {
      if (att._tempId) abortUpload(att._tempId);
      else if (att.uuid) deleteAttachment(att.uuid);
    }
    const saving = this.savingPromise;
    this.composeStore.closeComposer(id);

    // A save already on the wire stores a new draft and deletes the one this
    // window knew. Deleting only the one it knew left the save's in Drafts,
    // after the user had discarded it, so both are deleted here: the server
    // takes one already gone as deleted.
    const stored = await saving?.catch(() => false);
    // Signed out, or another account taken up, while the save was out: the
    // UIDs below name another account's messages now.
    if (generation !== MessageCache.generation()) return;
    const uidsIn = new Map<string, string[]>();
    const known = current.draftUid && current.draftMailbox
      ? { mailbox: current.draftMailbox, uid: String(current.draftUid) }
      : null;
    for (const draft of [known, typeof stored === 'object' ? stored : null]) {
      if (!draft) continue;
      const uids = uidsIn.get(draft.mailbox) || [];
      if (!uids.includes(draft.uid)) uids.push(draft.uid);
      uidsIn.set(draft.mailbox, uids);
    }
    let failed = false;
    for (const [mailbox, uids] of uidsIn) {
      try {
        // `deleteMessages` reports a refusal by RETURNING false; it only throws
        // on a network error, so the catch below was the smaller half of the
        // problem and the returned answer was discarded entirely. A draft the
        // server would not delete stays in Drafts while the user watches the
        // window close on it.
        const deleted = await messageOperations.deleteMessagesResult(mailbox, uids);
        // The re-sync the delete ends in takes the row off the list, but never
        // closes the reader, so a reader still showing this draft has to be told
        // (alps-message-reader's `_handleDraftDiscarded`).
        if (deleted.ok) {
          for (const uid of uids) window.dispatchEvent(new CustomEvent('draft-discarded', { detail: { mailbox, uid } }));
        }
        // Quiet on `auth`: the shell is already showing the login screen.
        if (!deleted.ok && deleted.reason !== 'auth') failed = true;
      } catch (e) {
        Logger.error('Failed to delete draft', e);
        failed = true;
      }
    }
    if (failed) this._toastDiscardFailed();
  }

  private _cancelDiscard() {
    this.showDiscardConfirm = false;
    if (this.instance.dirty) {
      this._scheduleAutoSave();
    }
  }

  private _bringToFront() {
    const composers = this.composeStore.getState().activeComposers;
    let maxZ = 1000;
    composers.forEach(c => {
      if (c.zIndex && c.zIndex > maxZ) maxZ = c.zIndex;
    });
    this._wasActiveOnMousedown = (this.instance.zIndex || 0) >= maxZ;

    this.composeStore.bringComposerToFront(this.instance.id);
  }

  @state() private linkPromptFields: any[] = [];

  private _handleLinkClick() {
    if (!this.composer) return;

    // Explicitly restore focus to the editor so the selection doesn't visually disappear,
    // mirroring how formatting buttons (like Bold) work.
    if ((this.composer as any).focusEditor) {
      (this.composer as any).focusEditor(true);
    }

    const hasSelection = this.composer.hasSelection();
    const activeLink = this.composer.getActiveLink ? this.composer.getActiveLink() : null;

    if (activeLink) {
      this.linkPromptFields = [
        { id: 'url', label: this.i18nStore?.t('floatingComposer.linkUrl'), placeholder: this.i18nStore?.t('floatingComposer.linkUrlPlaceholder'), value: activeLink }
      ];
    } else {
      const selectedText = hasSelection && (this.composer as any).getSelectionText ? (this.composer as any).getSelectionText() : '';
      this.linkPromptFields = [
        { id: 'text', label: this.i18nStore?.t('floatingComposer.displayText'), placeholder: this.i18nStore?.t('floatingComposer.displayTextPlaceholder'), value: selectedText },
        { id: 'url', label: this.i18nStore?.t('floatingComposer.linkUrl'), placeholder: this.i18nStore?.t('floatingComposer.linkUrlPlaceholder') }
      ];
    }

    // Once, as the popup opens, which also clears what was typed the last time
    // it was open. Not bound in the template: a binding is re-applied by any
    // render of this window, and one mid-typing wiped the field. No field is
    // focused, so the editor keeps its visible selection.
    void this.updateComplete.then(() => {
      for (const field of this._linkPromptFieldElements()) {
        field.value = this.linkPromptFields.find(f => f.id === field.inputId)?.value || '';
      }
    });
  }

  private _linkPromptFieldElements() {
    return Array.from(this.shadowRoot?.querySelectorAll<HTMLElement & { inputId: string; value: string }>('#linkPopup alps-input') ?? []);
  }

  /**
   * What the link popup's fields hold, by field id.
   *
   * Read from the fields' `alps-input` elements. The `<input>` inside each is
   * in that element's own shadow root, where a query from here never reaches,
   * so reading those found nothing and Apply inserted no link at all.
   */
  private _linkPromptValues(): Record<string, string> {
    const values: Record<string, string> = {};
    for (const field of this._linkPromptFieldElements()) values[field.inputId] = field.value;
    return values;
  }

  private _handleLinkSubmit() {
    const popup = this.shadowRoot?.querySelector('#linkPopup') as AlpsPopup;
    if (popup) popup.close();

    if (!this.composer) return;

    const { text, url } = this._linkPromptValues();
    if (!url) return;

    if (this.instance.format === 'html' && (this.composer as any).editor) {
      const editor = (this.composer as any).editor;
      // Never over a selected quote: inserting replaces the selection.
      (this.composer as any).leaveSelectedNode?.();
      if (text) {
        editor.chain().focus()
          .insertContent(`<a href="${url}">${text}</a>`)
          .command(({ tr, dispatch }: any) => {
            if (dispatch) {
              if (editor.schema.marks.link) {
                tr.removeStoredMark(editor.schema.marks.link);
              }
            }
            return true;
          })
          .run();
      } else {
        const endPos = editor.state.selection.to;
        editor.chain().focus()
          .setLink({ href: url })
          .setTextSelection(endPos)
          .command(({ tr, dispatch }: any) => {
            if (dispatch) {
              if (editor.schema.marks.link) {
                tr.removeStoredMark(editor.schema.marks.link);
              }
            }
            return true;
          })
          .run();
      }
    } else {
      // Plain text mode
      if (text) {
        this.composer.insertFormatting('', `[${text}](${url})`);
      } else {
        this.composer.insertFormatting('[', `](${url})`);
      }
    }
  }



  /**
   * Tab from the subject goes to the body.
   *
   * The formatting toolbar renders above the editor, so in document order it
   * sits between the two, and every one of its buttons is a tab stop: a plain
   * Tab landed on the first of them, and reaching the body took a dozen more.
   * The toolbar stays reachable with Shift+Tab from the body. `keepCaret`
   * puts the caret back where the user left it, as a native Tab into the
   * editor would.
   */
  private _handleSubjectKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    const composer = this.composer;
    if (!composer?.focusEditor) return;
    e.preventDefault();
    composer.focusEditor(true);
  };

  private async _handleSend() {
    if (this.composeStore.switchingAccount) return;
    const account = this.composeStore.account;
    // Captured once: the window may be gone, and its property with it, by the
    // time the countdown ends.
    const id = this.instance.id;
    this._takeTypedRecipients();
    // The store's composer, which a recipient just taken is already in: the
    // rendered property lags it.
    const composer = this.composeStore.getComposer(id) ?? this.instance;
    if (this._focusIncompleteSender()) return;
    const hasUploading = (composer.attachments || []).some(a => a.uploading);
    if (hasUploading) {
      window.dispatchEvent(new CustomEvent('show-toast', {
        detail: {
          message: this.i18nStore?.t('composer.attachmentsWait'),
          duration: 3000
        }
      }));
      return;
    }
    // A file whose upload the server no longer holds would not go with the
    // message. It is added again, or removed to send without it.
    const gone = (composer.attachments || []).filter(a => a.missing).length;
    if (gone > 0) {
      this._toastUploadsGone(gone);
      return;
    }

    const to = composer.to || [];
    const cc = composer.cc || [];
    const bcc = composer.bcc || [];
    const allTo = [...to, ...cc, ...bcc];

    // No subject check. A message without one is valid mail, the server omits
    // the header when it is empty, and the Send button is enabled for it, so
    // refusing here left the window open with nothing on screen to say why.
    if (!hasBody(composer) || allTo.length === 0) return;

    this._clearAutoSave();
    this.composeStore.updateComposer(id, { isSending: true, minimized: true });

    try {
      let undoFn: (() => void) | undefined;
      let sendNowFn: (() => void) | undefined;
      const sendPromise = new Promise<boolean>((resolve) => {
        let settled = false;
        // Once only: a toast's Undo pressed late must not end the countdown
        // of a later send from this window.
        const settle = (send: boolean) => {
          if (settled) return;
          settled = true;
          if (this.undoSendTimer !== null) window.clearTimeout(this.undoSendTimer);
          this.undoSendTimer = null;
          this.cancelUndoSend = null;
          resolve(send);
        };
        this.undoSendTimer = window.setTimeout(() => settle(true), UNDO_TOAST_TIMEOUT_MS);
        undoFn = () => settle(false);
        sendNowFn = () => settle(true);
        this.cancelUndoSend = undoFn;
      });

      window.dispatchEvent(new CustomEvent('show-toast', {
        detail: {
          message: this.i18nStore?.t('composer.sending'),
          actionLabel: this.i18nStore?.t('composer.undo'),
          actionFn: () => {
            if (undoFn) undoFn();
          },
          // Dismissing the toast (X) skips the remaining delay and sends now.
          dismissFn: () => {
            if (sendNowFn) sendNowFn();
          },
          duration: UNDO_TOAST_TIMEOUT_MS
        }
      }));

      const shouldSend = await sendPromise;
      if (this._sendCutShort(id)) return;
      if (!shouldSend) {
        this.composeStore.updateComposer(id, { isSending: false, minimized: false });
        this.composeStore.bringComposerToFront(id);
        return;
      }

      // An autosave still on the wire stores a new draft and deletes the one
      // the send would name. Sent before it landed, the message was built on
      // the deleted draft, whose attachments it carries, and the new draft
      // stayed in Drafts beside the sent message.
      await this.savingPromise?.catch(() => false);
      if (this._sendCutShort(id)) return;

      // That save may have been refused over an upload the server no longer
      // holds, and listed the file as one to add again. Sent now, the message
      // would go without it.
      const goneNow = (this.composeStore.getComposer(id)?.attachments || []).filter(a => a.missing).length;
      if (goneNow > 0) {
        this.composeStore.updateComposer(id, { isSending: false, minimized: false });
        this.composeStore.bringComposerToFront(id);
        this._toastUploadsGone(goneNow);
        return;
      }

      // The store's composer, and no other. Falling back to the window's
      // property sent whatever that property held, which need not be the
      // message this send began with.
      const currentInstance = this.composeStore.getComposer(id)!;
      let finalFormData = this._buildFormData(currentInstance);

      // invokeHookSettled, NOT invokeHookAsync: a presend hook that throws has
      // not approved this send, it has failed to decide — and the only safe
      // reading of that is to stop. GPG's handlePresend returns the ENCRYPTED
      // FormData; if its rejection were swallowed, `finalFormData` would still
      // be the plaintext one built above and the message would go out in the
      // clear. (Under the old bare `Promise.all` the rejection propagated to
      // this method's catch, which aborted the send — so switching that to
      // allSettled without this would have turned a loud failure into a silent
      // plaintext send.)
      const { results: presendResults, failed: presendFailed } =
        await registry.invokeHookSettled('composer:presend', { composer: this, formData: finalFormData, instance: currentInstance });
      if (this._sendCutShort(id)) return;
      let unsent = presendFailed > 0;
      let abortSend = false;
      let encrypted = false;
      for (const res of presendResults) {
        if (res instanceof FormData) {
          finalFormData = res;
          encrypted ||= res.has('pgp_mime');
        } else if (res === false) abortSend = true;
      }
      // Nor does a message go without a file it lists: see prepareDraft.
      if (!abortSend && !encrypted && losesEnclosed(currentInstance)) unsent = true;

      if (abortSend || unsent) {
        this.composeStore.updateComposer(id, { isSending: false, minimized: false });
        this.composeStore.bringComposerToFront(id);
        // A hook that threw refused nothing on purpose, so say so — an aborted
        // send with no explanation reads as the button not working.
        if (unsent) {
          window.dispatchEvent(new CustomEvent('show-toast', {
            detail: { message: this.i18nStore?.t('composer.presendFailed'), type: 'error', duration: 5000 }
          }));
        }
        return;
      }

      // sendDraft THROWS for a refusal, which the catch below reports — but it
      // RETURNS false for a 401, and that answer was discarded. So an expired
      // session ran the composer:send hook (carddav saved every recipient as a
      // contact for a message that never went out) and closed the window. The
      // message itself is kept by compose-store on expiry; this must not act as
      // though it was sent.
      const sent = await messageOperations.sendDraft(finalFormData, account);
      if (!sent) {
        this.composeStore.updateComposer(id, { isSending: false });
        return;
      }

      this._keepFirstSender(currentInstance, account);
      releaseOmittedUploads(currentInstance, finalFormData);
      // The server deleted the draft this message was saved as. The re-sync
      // takes its row off the list, but a reader showing it, on its own or as
      // a card in a conversation, is told as a discard tells it
      // (alps-message-reader's `_handleDraftDiscarded`): it stayed open on the
      // deleted draft, still offering Edit Draft.
      if ((sent === true || sent.draftRemoved) && currentInstance.draftUid && currentInstance.draftMailbox) {
        window.dispatchEvent(new CustomEvent('draft-discarded', {
          detail: { mailbox: currentInstance.draftMailbox, uid: String(currentInstance.draftUid) }
        }));
      }

      registry.invokeHook('composer:send', { recipients: allTo });

      // Drafts is not read again for the draft the send deleted: the sync
      // sendDraft started re-reads the folder on screen, which is Drafts when
      // Drafts is open. A read of Drafts made here took the listing there, so
      // Drafts' rows went up under whatever folder was open, and polling read
      // Drafts after it.
      this.composeStore.closeComposer(id);
    } catch (err: any) {
      if (err instanceof MissingUploadsError) {
        // Nothing was sent. The window comes back with those files listed
        // as ones to add again; it is unsaved now, so the autosave stores
        // the rest of the draft without them.
        this.composeStore.updateComposer(id, { isSending: false, minimized: false, expanded: false });
        this._bringToFront();
        this._markUploadsGone(id, err.uuids);
        return;
      }
      // Bring back the composer window if it was minimized or hidden
      this.composeStore.updateComposer(id, { isSending: false, minimized: false, expanded: false });
      this._bringToFront();
      if (err instanceof ComposeAccountChangedError) {
        this._accountChanged();
        return;
      }
      Logger.error('Failed to send message:', err);
      if (err instanceof MessageTooLargeError) {
        this._toastMessageTooLarge();
        return;
      }
      // A From the mail server will not take is the user's to change, in the
      // row that holds it: said as such, with the focus there.
      const senderRefused = err instanceof SenderNotAllowedError;
      window.dispatchEvent(new CustomEvent('show-toast', {
        detail: {
          message: senderRefused
            ? this.i18nStore?.t('composer.senderNotAllowed')
            : this.i18nStore?.t('composer.sendError', { error: err.message }),
          type: 'error',
          duration: senderRefused ? 8000 : 5000
        }
      }));
      if (senderRefused) this._focusSender();
    }
  }

  private _senderSettings() {
    const settings = this.settingsStore?.getState?.();
    const account = this.composeStore?.account;
    return settings && (!account || settings.loginUsername === account) ? settings : readUserSettings(account);
  }

  /**
   * Saves the address a message was sent from, where the account has none of
   * its own and none is saved yet: it stands in for the account from then on,
   * and the user is not asked for a sender with every message. Any other
   * one-off address stays out of the settings.
   */
  private _keepFirstSender(sent: ComposerInstance, account: string | null) {
    const store = this.settingsStore;
    const settings = store?.getState?.();
    // Until the account's record is read, the list here may be an old one, and
    // saving it would take the addresses saved elsewhere since.
    if (!settings || !store.recordRead || settings.loginUsername !== account) return;
    if (!lacksAddress(settings) || settings.identities.length > 0) return;
    const address = identityAddress(sent.customFrom ?? '');
    if (address) void store.updateSettings({ identities: [{ name: '', address }] });
  }

  private previousSender?: Pick<ComposerInstance, 'from' | 'customFrom'>;
  @state() private showSenderError = false;

  private _focusSender(selectLocalPart = false) {
    void this.updateComplete.then(() => {
      const input = this.renderRoot.querySelector<HTMLInputElement>('#custom-from');
      if (!input) {
        this.renderRoot.querySelector<HTMLElement>('alps-select.sender-select')?.focus();
        return;
      }
      input.focus();
      if (selectLocalPart) {
        const at = input.value.lastIndexOf('@');
        input.setSelectionRange(0, at < 0 ? input.value.length : at);
      }
    });
  }

  private _focusIncompleteSender() {
    const current = this.composeStore.getComposer(this.instance.id) ?? this.instance;
    if (!incompleteSender(current)) return false;
    if (current.minimized) {
      this.composeStore.updateComposer(this.instance.id, { minimized: false });
    }
    this.showSenderError = true;
    this._focusSender();
    return true;
  }

  private _pickSender(address: string, selected: string) {
    this.showSenderError = false;
    if (address === CUSTOM_SENDER) {
      this.previousSender = { from: this.instance.from, customFrom: undefined };
      this.composeStore.updateComposer(this.instance.id, { from: undefined, customFrom: selected }, { edit: false });
      this._focusSender(true);
      return;
    }
    this.previousSender = undefined;
    const own = ownAddress(this._senderSettings());
    this.composeStore.updateComposer(this.instance.id, {
      from: sameAddress(address, own) ? undefined : address, customFrom: undefined,
    });
  }

  private _senderKeydown(e: KeyboardEvent) {
    if (isComposingKey(e)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.composeStore.updateComposer(this.instance.id, this.previousSender ?? { from: undefined, customFrom: undefined });
      this.previousSender = undefined;
      this.showSenderError = false;
      this._focusSender();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!this._focusIncompleteSender()) (e.target as HTMLInputElement).blur();
    }
  }

  private _renderSenderRow() {
    const settings = this._senderSettings();
    const identities = otherSenders(settings);
    const custom = this.instance.customFrom;
    if (!identities.length && !settings.allowCustomFrom && custom === undefined) return '';
    const own = ownAddress(settings);
    const accountName = settings.name?.trim() ?? '';
    // Where a saved address stands in for the account, the login is not
    // offered: nothing can be sent from it.
    const standIn = standInSender(settings);
    const selected = (findIdentity(identities, this.instance.from) ?? standIn)?.address ?? own;
    const options = [
      ...(standIn ? [] : [{ value: own, label: senderLabel(accountName, own) }]),
      ...identities.map(identity => ({ value: identity.address, label: senderLabel(identity.name || accountName, identity.address) })),
    ];
    if (settings.allowCustomFrom || custom !== undefined) {
      options.push({ value: CUSTOM_SENDER, label: this.i18nStore.t('floatingComposer.customAddress') });
    }
    const label = this.i18nStore?.t('floatingComposer.from');
    const invalid = this.showSenderError && incompleteSender(this.instance);
    return html`
      <div class="field-row sender-row">
        <label class="field-label" for=${custom !== undefined ? 'custom-from' : 'sender-select'}>${label}</label>
        <div class="field-input sender-field">
          ${custom !== undefined ? html`
            <input id="custom-from" type="text" inputmode="email" dir="ltr"
              autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done"
              aria-description=${this.i18nStore.t('floatingComposer.customAddressHint')}
              aria-invalid=${invalid} aria-describedby=${invalid ? 'sender-error' : nothing}
              .value=${custom} ?disabled=${this.instance.isSending}
              @focus=${() => {
                if (!incompleteSender(this.instance)) this.previousSender ??= { from: undefined, customFrom: custom };
              }}
              @input=${(e: Event) => this.composeStore.updateComposer(this.instance.id, { customFrom: (e.target as HTMLInputElement).value })}
              @keydown=${this._senderKeydown}
              @blur=${() => {
                this.showSenderError = incompleteSender(this.instance);
                if (!this.showSenderError) this.previousSender = undefined;
              }}
            >
          ` : ''}
          <alps-select plain id="sender-select" class="sender-select"
            label=${(custom === undefined ? label : this.i18nStore?.t('floatingComposer.chooseFrom')) ?? ''}
            .value=${custom === undefined ? selected : CUSTOM_SENDER}
            .options=${options}
            ?disabled=${this.instance.isSending}
            @change=${(e: Event) => this._pickSender((e.target as HTMLSelectElement).value, selected)}
          ></alps-select>
        </div>
        <div id="sender-error" role="status" aria-live="polite">${invalid ? this.i18nStore.t('settings.identity.identityInvalid') : ''}</div>
      </div>
    `;
  }

  private _toggleFormat() {
    const newFormat = (this.instance.format || 'html') === 'html' ? 'text' : 'html';
    this.composeStore.updateComposer(this.instance.id, { format: newFormat });

    // Wait for the render cycle to complete and the new format to be applied
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (this.isConnected && this.composer && (this.composer as any).focusEditor) {
          (this.composer as any).focusEditor();
        }
      }, 0);
    });
  }

  /** attachment-utils is not a component, so the translation is resolved here
   * and handed down. */
  private _attachmentsTooLarge(): string {
    return this.i18nStore?.t('composer.attachmentsTooLarge')
      || 'Attachments exceed the maximum allowed size.';
  }

  /** What the composer's files take of its budget. One to add again is held
   * by no upload, so it takes none: counted, adding it again could be refused
   * as too large. */
  private _attachedBytes(): number {
    return (this.instance.attachments || []).reduce((sum, a) => sum + (a.missing ? 0 : (a.size || 0)), 0);
  }

  /** What the composer's files may take in all: the server's limit. */
  private _maxAttachmentBytes(): number {
    return (this.settingsStore?.getState()?.maxAttachmentMiB ?? 32) * 1024 * 1024;
  }

  private _handleAttachClick() {
    handleAttachClick(
      this.instance.id,
      this._maxAttachmentBytes(),
      this._attachedBytes(),
      ...this._getUploadCallbacks(),
      this._attachmentsTooLarge()
    );
  }

  private _imageSource = (id: string): File | string | undefined => {
    const c = this.composeStore.getComposer(this.instance.id) ?? this.instance;
    const image = c.attachments?.find(a => a.inline && a.contentId === id);
    // The editor lets go of an image with no source, and the message with it.
    return attachmentSource(c, image) ?? (image?.enclosed ? UNREAD_IMAGE : undefined);
  };

  private _pickImages() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = imageTypes.join(',');
    input.onchange = () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      this._startUpload(files, true);
    };
    input.click();
  }

  @eventOptions({ capture: true })
  private _pasteImages(e: ClipboardEvent) {
    if (!this._overRichBody(e) || this.instance.isSending) return;
    const files = clipboardImages(e.clipboardData);
    if (!files.length) return;
    e.preventDefault();
    e.stopPropagation();
    this._startUpload(files, true);
  }

  private _startUpload(files: File[], inline = false, drop?: DragEvent) {
    if (!this.isConnected || this.instance.isSending || this.instance.closing) return;
    uploadFiles(
      files,
      this.instance.id,
      this._maxAttachmentBytes(),
      this._attachedBytes(),
      ...this._getUploadCallbacks(inline && this.instance.format === 'html', drop),
      this._attachmentsTooLarge()
    );
  }

  private _getUploadCallbacks(inline = false, drop?: DragEvent): [
    (tempId: string, file: File) => void,
    (tempId: string, progress: number) => void,
    (tempId: string, uuids: string[]) => void,
    (tempId: string, err: any) => void
  ] {
    return [
      (tempId, file) => {
        // onFileAdded
        const composer = this.composeStore.getComposer(this.instance.id);
        const currentAttachments = composer?.attachments || [];
        const contentId = inline && imageTypes.includes(file.type) ? tempId + '@alps' : '';
        const newAttachment = {
          ...(contentId && { inline: true, inserted: true, contentId }),
          [localFile]: file,
          _tempId: tempId,
          filename: file.name,
          size: file.size,
          uploading: true,
          progress: 0
        };
        // A file added again takes the place of its entry listed as one to
        // add again, which would otherwise stay, and keep Send refused. The
        // entry is kept with it, for an upload that fails to give back.
        const again = currentAttachments.findIndex(a => a.missing && a.filename === file.name && (!a.size || a.size === file.size));
        const attachments = again === -1
          ? [...currentAttachments, newAttachment]
          : currentAttachments.map((a, i) => (i === again ? { ...newAttachment, _replaces: a } : a));
        this.composeStore.updateComposer(this.instance.id, { attachments });
        if (contentId) {
          this.composer.insertImage(contentId, file.name, drop);
          // Subsequent files follow the first at the caret in selection order.
          drop = undefined;
        }
      },
      (tempId, progress) => {
        // onProgress
        const composer = this.composeStore.getComposer(this.instance.id);
        const currentAttachments = composer?.attachments || [];
        const attachments = [...currentAttachments];
        const idx = attachments.findIndex(a => a._tempId === tempId);
        if (idx !== -1) {
          attachments[idx] = { ...attachments[idx], progress };
          this.composeStore.updateComposer(this.instance.id, { attachments });
        }
      },
      (tempId, uuids) => {
        // onComplete
        this.closedUploads.delete(tempId);
        const composer = this.composeStore.getComposer(this.instance.id);
        const currentAttachments = composer?.attachments || [];
        const attachments = [...currentAttachments];
        const idx = attachments.findIndex(a => a._tempId === tempId);
        if (idx !== -1) {
          const newAtt = { ...attachments[idx], uuid: uuids[0] };
          delete newAtt.uploading;
          delete newAtt.progress;
          delete newAtt._tempId;
          delete newAtt._replaces;
          attachments[idx] = newAtt;
          this.composeStore.updateComposer(this.instance.id, { attachments });

          const latestComposer = this.composeStore.getComposer(this.instance.id);
          const stillUploading = (latestComposer?.attachments || []).some(a => a.uploading);
          // Saved once the last of the files picked together is in, as the
          // close waits for. A save per finished upload rewrote the whole
          // draft once per file, each time larger. The others' progress keeps
          // re-arming the autosave timer, so the draft is saved here, and the
          // timer saves it first only if the remaining uploads stall or fail.
          if (stillUploading) return;
          if (latestComposer?.closing) {
            void this._finishDeferredClose();
          } else {
            this._saveDraft();
          }
        }
      },
      (tempId, err) => {
        // onError
        Logger.error('Failed to upload attachment:', err);
        const fromClose = this.closedUploads.delete(tempId);
        const composer = this.composeStore.getComposer(this.instance.id);
        const currentAttachments = composer?.attachments || [];
        const idx = currentAttachments.findIndex(a => a._tempId === tempId);
        let keptMissing = false;
        if (idx !== -1) {
          const failed = currentAttachments[idx];
          const stillShown = !!failed.inline && !!composer
            && composer.format === 'html'
            && cidReferencesOf(composer.html || '').has(failed.contentId);
          if (stillShown) {
            // An inline upload may have held up Save & close. Leave the
            // window open with a visible reminder that the image is missing.
            keptMissing = true;
            const attachments = currentAttachments.with(idx, uploadGone(failed));
            this.composeStore.updateComposer(this.instance.id, recoverUploads(composer, attachments));
          } else {
            // A file being added again is still one to add again. So is a
            // file of a closed window, which the draft would be stored
            // without, and nobody there to see it leave the tray.
            const again = failed._replaces ?? ((fromClose || composer?.closing) && !failed.inline
              ? { filename: failed.filename, size: failed.size, missing: true }
              : null);
            keptMissing = !!again;
            const attachments = again
              ? currentAttachments.with(idx, again)
              : currentAttachments.toSpliced(idx, 1);
            this.composeStore.updateComposer(this.instance.id, { attachments });
          }
        }

        const latestComposer = this.composeStore.getComposer(this.instance.id);
        if (latestComposer?.closing) {
          const left = latestComposer.attachments || [];
          if (!keptMissing) {
            // An image since taken out of the text: the message lacks nothing.
            if (!left.some(a => a.uploading)) void this._finishDeferredClose();
            return;
          }
          // Back at once, with the file to add again, rather than when the
          // last of the other uploads ends.
          this.reopeningForUploadFailure = true;
          try {
            this.composeStore.updateComposer(this.instance.id, { closing: false, minimized: false });
          } finally {
            this.reopeningForUploadFailure = false;
          }
        }
        // A toast, not `alert()`. This file already raises toasts for every
        // other failure, and a modal native dialog blocks the composer the
        // user is still working in.
        window.dispatchEvent(new CustomEvent('show-toast', {
          detail: {
            message: this.i18nStore?.t('floatingComposer.uploadFailed', { error: err.message || this.i18nStore?.t('floatingComposer.unknownError') }),
            type: 'error',
            duration: 6000
          }
        }));
      }
    ];
  }

  private _removeAttachment(index: number) {
    const attachments = [...(this.instance.attachments || [])];
    const removed = attachments.splice(index, 1)[0];
    if (removed?._tempId) {
      this.closedUploads.delete(removed._tempId);
      abortUpload(removed._tempId);
    } else if (removed?.uuid) {
      deleteAttachment(removed.uuid);
    }
    this.composeStore.updateComposer(this.instance.id, { attachments });
  }

  private _overRichBody(e: Event) {
    return this.instance.format === 'html' && e.composedPath().some(el =>
      el instanceof HTMLElement && el.classList.contains('editor-container'));
  }

  private _handleDragOver = (e: DragEvent) => {
    if (!e.dataTransfer?.types.includes('Files') || this.instance.isSending || this.instance.minimized) return;
    e.preventDefault();
    e.stopPropagation();
    // Leave the body visible for positioning an image with the editor's drop cursor.
    this.isDragOver = !(this._overRichBody(e) && Array.from(e.dataTransfer.items).some(item => imageTypes.includes(item.type)));
  };

  // Take file drops before ProseMirror can also insert the browser's HTML.
  // Internal drags of text, images and quotes remain editor operations.
  @eventOptions({ capture: true })
  private _handleDrop(e: DragEvent) {
    const files = Array.from(e.dataTransfer?.files || []);
    if (!files.length) return;
    e.preventDefault();
    e.stopPropagation();
    this.isDragOver = false;
    window.dispatchEvent(new CustomEvent('alps-composer-drop'));
    if (!this.instance.minimized) this._startUpload(files, this._overRichBody(e), e);
  }

  static styles = [motionStyles, css`
    :host {
      display: flex;
      flex-direction: column;
      position: fixed;
      transition: top 0.3s cubic-bezier(0.2, 0, 0, 1), left 0.3s cubic-bezier(0.2, 0, 0, 1), right 0.3s cubic-bezier(0.2, 0, 0, 1), bottom 0.3s cubic-bezier(0.2, 0, 0, 1), width 0.3s cubic-bezier(0.2, 0, 0, 1), height 0.3s cubic-bezier(0.2, 0, 0, 1);
    }

    ui-confirm, alps-popup {
      position: relative;
      z-index: 100;
    }
    
    .popup-form {
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 240px;
      text-align: start;
    }
    .popup-form .field-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .popup-form label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-primary);
    }
    .popup-form input {
      width: 100%;
      box-sizing: border-box;
      padding: 6px 8px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm, 4px);
      font-family: inherit;
      font-size: 13px;
    }
    .popup-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 4px;
    }

    .window-frame {
      /* Everything in the window stands on the window's surface, not the
         page's: the editor's toolbar, the overlays and the popups paint
         --bg-primary, so the window redefines it rather than painting over. */
      --bg-primary: var(--bg-raised);
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      background: var(--bg-primary);
      border-radius: var(--raised-radius, 8px) var(--raised-radius, 8px) 0 0;
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      overflow: hidden;
      position: relative;
      z-index: 1;
      transition: box-shadow 0.2s, border-color 0.2s;
    }

    .drag-overlay {
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      /* A scrim over the composer's own surface, so it must follow it: a
         literal white flashed bright over a dark composer in every dark theme. */
      background: color-mix(in srgb, var(--bg-primary, #ffffff) 85%, transparent);
      z-index: 60;
      display: flex;
      padding: 16px;
      /* Keep hit testing the body when moving in from the header. */
      pointer-events: none;
    }

    .drag-drop-zone {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border: 2px dashed var(--accent-color, #005A9E);
      border-radius: var(--radius-lg, 8px);
      color: var(--accent-color, #005A9E);
      font-size: 16px;
      font-weight: 500;
      background: rgba(0, 90, 158, 0.05);
    }

    .drag-drop-zone svg {
      width: 48px;
      height: 48px;
      margin-bottom: 16px;
      fill: currentColor;
    }

    :host([expanded]) .window-frame,
    :host([minimized]) .window-frame {
      border-radius: var(--raised-radius, 8px);
    }

    .sending-overlay {
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      /* Sending minimizes the composer, so in a dark theme this was a white
         bar at the foot of the screen for as long as the send took. */
      background: color-mix(in srgb, var(--bg-primary, #ffffff) 80%, transparent);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 50;
    }

    .backdrop {
      display: block;
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: var(--modal-backdrop, rgba(255, 255, 255, 0.8));
      z-index: 0;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.3s ease;
    }

    :host([expanded]) .backdrop {
      opacity: 1;
      pointer-events: auto;
    }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-block: 6px;
      padding-inline: 10px 6px;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border-color);
      color: var(--text-color);
      cursor: pointer;
      user-select: none;
    }

    .header-title {
      font-weight: 500;
      font-size: 14px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }

    .header-actions {
      display: flex;
      gap: 4px;
    }

    .content {
      display: flex;
      flex-direction: column;
      flex: 1;
      background: var(--bg-primary);
      min-height: 0;
    }

    :host([minimized]) .content {
      display: none;
    }

    /* Minimized, the bar is the whole window, and shorter than the bar over
       an open message: it takes the window's height in place of its own
       padding, with no rule under it, so the title and buttons stand in the
       middle. With the padding it was taller than the window, which cut its
       lower edge off. */
    :host([minimized]) .header {
      flex: 1;
      min-block-size: 0;
      padding-block: 0;
      border-bottom: 0;
    }

    .fields {
      display: grid;
      grid-template-columns: minmax(40px, max-content) minmax(0, 1fr) max-content;
      column-gap: 8px;
    }

    .field-row {
      display: grid;
      grid-template-columns: subgrid;
      grid-column: 1 / -1;
      align-items: center;
      padding: 4px 16px;
      border-bottom: 1px solid var(--border-color);
    }

    .field-row:focus-within {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: -2px;
    }

    .field-label {
      color: var(--text-muted);
      font-size: 14px;
      white-space: nowrap;
    }

    .cc-bcc-toggles {
      display: flex;
      gap: 8px;
      color: var(--text-muted);
      font-size: 13px;
    }

    .cc-bcc-toggles span {
      cursor: pointer;
    }

    .cc-bcc-toggles span:hover {
      text-decoration: underline;
    }

    /* A long subject, name or address is cut by the field, not the row. */
    .field-input {
      min-width: 0;
    }

    .sender-row {
      padding-inline-end: 0;
    }

    .sender-field {
      /* The picker always spans the field. Its last 48px stay clickable
         beside the editor, with the caret centred in that space. */
      --select-caret-width: 48px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--select-caret-width);
      align-items: stretch;
    }

    .sender-select {
      grid-area: 1 / 1 / 2 / -1;
      min-width: 0;
    }

    #custom-from {
      grid-area: 1 / 1;
      z-index: 1;
      min-width: 0;
      padding: 0;
      border: none;
      color: var(--text-primary);
      background: transparent;
      font: var(--input-font-size, 14px) var(--font-base, 'Inter', sans-serif);
    }

    /* The row draws focus in normal themes. Keep the input itself outlined
       in forced colors so it is distinct from the adjacent picker. */
    #custom-from:focus {
      outline: 2px solid transparent;
    }

    /* Hide the option label behind the editable address. The native menu
       still opens at full width, and its separate caret stays visible. */
    #custom-from + .sender-select {
      --select-caret-focus-outline: 2px solid var(--accent-color, #005A9E);
    }

    #custom-from + .sender-select::part(control) {
      opacity: 0;
    }

    #sender-error {
      grid-column: 2 / -1;
      color: var(--error, #ef4444);
      font-size: 13px;
    }

    .address-input {
      flex: 1;
      min-width: 0;
    }

    .field-row > .address-input,
    .field-row > .field-input {
      grid-column: 2 / -1;
    }

    .field-row:has(.cc-bcc-toggles) > .address-input {
      grid-column: 2;
    }

    .subject-row > .field-input {
      grid-column: 1 / -1;
    }

    .toolbar-actions {
      display: flex;
      gap: 4px;
    }

    .send-actions {
      margin-inline-start: auto;
      display: flex;
      gap: 8px;
    }

    .remove-attachment-btn {
      padding: 0;
    }

    .send-row {
      flex-wrap: wrap;
      row-gap: 4px;
      padding: 8px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--bg-secondary);
      border-top: 1px solid var(--border-color);
    }

    .attachments-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px 16px 0;
    }

    .saving-indicator {
      font-size: 12px;
      color: var(--text-muted, #666);
      margin-inline-end: 8px;
      align-self: center;
    }

    /* The body keeps a usable floor. The window first grows by the attachment
       tray's height; where the viewport cannot fit both, the tray gives way and
       scrolls. Without a floor the tray squeezed the body to nothing, and the
       formatting toolbar spilled over the tray's header. A percentage too, so
       a very short window still has room for its send row. */
    .composer-wrapper {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: min(200px, 45%);
    }

    @media (max-width: 768px) {
      .window-frame {
        border-radius: 0;
      }
      .content {
        display: flex !important;
      }
      /* By class, not by title: the titles are translated, so a selector on the
         English title matched only in English, and on a phone in any other
         language the full-screen composer kept minimize and expand buttons it
         has no use for. */
      .header-actions .minimize-btn,
      .header-actions .expand-btn {
        display: none;
      }
    }
  `];

  render() {
    if (this.instance.closing) {
      return html`<style>:host { display: none !important; }</style>`;
    }

    const hasRecipient = (this.instance.to?.length || 0) > 0 || (this.instance.cc?.length || 0) > 0 || (this.instance.bcc?.length || 0) > 0;
    const canSend = !incompleteSender(this.instance) && (hasRecipient || this.typedRecipient) && hasBody(this.instance);

    const minimizeWidth = 260;
    const gap = 16;
    const composerWidth = 470;

    const isMobile = this.windowWidth <= 768;
    const expanded = !isMobile && this._isExpanded;
    const minimized = !isMobile && !!this.instance.minimized;

    let rightOffset: number;
    let bottomOffset: number;

    if (minimized) {
      rightOffset = 24;
      bottomOffset = 24 + (this.minimizedIndex * 40); // 40px is minimized height
    } else {
      const reservedSpace = this.totalMinimized > 0 ? minimizeWidth + gap : 0;
      rightOffset = 24 + reservedSpace + (this.openIndex * (composerWidth + gap));
      bottomOffset = 0;

      const requiredWidth = 48 + reservedSpace + (this.totalOpen * composerWidth) + (Math.max(0, this.totalOpen - 1) * gap);
      if (requiredWidth > this.windowWidth && this.totalOpen > 1) {
        const availableWidth = this.windowWidth - composerWidth - 48 - reservedSpace;
        const overlapGap = availableWidth > 0 ? availableWidth / (this.totalOpen - 1) : 32;
        rightOffset = 24 + reservedSpace + (this.openIndex * Math.min(overlapGap, composerWidth));
      }
      rightOffset = Math.min(rightOffset, Math.max(0, this.windowWidth - composerWidth - 24));
    }

    // The window grows by the attachment tray's height, up to what the viewport
    // allows: docked, it stops 160px short of the top, which leaves the app
    // header and a strip of the page in view, and never taller than the
    // viewport itself. Expanded, the window takes the viewport but for 24px on
    // every side via CSS viewport units, whatever the tray holds.
    const dockedBase = 500;
    const preferredDockedHeight = Math.min(dockedBase + this.trayHeight, Math.max(dockedBase, this.windowHeight - bottomOffset - 160));
    const dockedHeight = Math.min(preferredDockedHeight, Math.max(0, this.windowHeight - bottomOffset));

    // rightOffset is the distance from the dock's inline end, which is the
    // window's left edge in a right-to-left interface: the whole row of
    // composers, minimized ones too, docks there instead.
    const rtl = getComputedStyle(this).direction === 'rtl';
    const dockedLeft = (width: number) => rtl ? rightOffset : this.windowWidth - rightOffset - width;

    // Boost z-index for the discard modal overlay, mobile full-screen, or
    // expanded mode so the composer covers the app header (z-index: 20000).
    this.style.zIndex = (this.showDiscardConfirm || isMobile || expanded) ? '30000' : `${this.instance.zIndex || 1000}`;
    this.toggleAttribute('expanded', expanded);
    this.toggleAttribute('minimized', minimized);

    if (isMobile) {
      this.style.width = '100%';
      this.style.height = '100dvh';
      this.style.left = '0';
      this.style.top = '0';
    } else if (expanded) {
      this.style.width = 'calc(100% - 48px)';
      this.style.height = 'calc(100dvh - 48px)';
      this.style.left = '24px';
      this.style.top = '24px';
    } else {
      const widthPx = minimized ? minimizeWidth : composerWidth;
      const heightPx = minimized ? 40 : dockedHeight;
      const leftPx = dockedLeft(widthPx);
      const topPx = Math.max(0, this.windowHeight - bottomOffset - heightPx);
      this.style.width = `${widthPx}px`;
      this.style.height = `${heightPx}px`;
      this.style.left = `${leftPx}px`;
      this.style.top = `${topPx}px`;
    }

    return html`
      ${expanded ? html`<div class="backdrop"></div>` : ''}
      
      ${this.showDiscardConfirm ? html`
        <ui-confirm
          heading=${this.i18nStore?.t('floatingComposer.discardDraftTitle')}
          message=${this.i18nStore?.t('floatingComposer.discardDraftMessage')}
          confirmText=${this.i18nStore?.t('floatingComposer.discard')}
          cancelText=${this.i18nStore?.t('general.cancel')}
          .isDanger=${true}
          @confirm=${this._confirmDiscard}
          @cancel=${this._cancelDiscard}
        ></ui-confirm>
      ` : ''}

      <div class="window-frame ${this.isDragOver ? 'drag-over' : ''}" 
           @mousedown=${this._bringToFront}
           @dragover=${this._handleDragOver}
           @drop=${this._handleDrop}>
        
        ${this.isDragOver && !this.instance.isSending ? html`
          <div class="drag-overlay">
            <div class="drag-drop-zone">
              <svg viewBox="0 0 256 256">
                <path d="M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216ZM128,112a8,8,0,0,0-8,8v44.69l-22.34-22.35a8,8,0,0,0-11.32,11.32l36,36a8,8,0,0,0,11.32,0l36-36a8,8,0,0,0-11.32-11.32L136,164.69V120A8,8,0,0,0,128,112Z"></path>
              </svg>
              <span>${this.i18nStore?.t('floatingComposer.dropFiles')}</span>
            </div>
          </div>
        ` : ''}

        ${this.instance.isSending ? html`
          <div class="sending-overlay">
            <alps-loader></alps-loader>
          </div>
        ` : ''}
        
        <div class="header" @click=${this._handleHeaderClick}>
          <div class="header-title" dir="auto">${this.instance.subject || this.i18nStore?.t('floatingComposer.newMessage')}</div>
          <div class="header-actions">
            ${this.isSaving ? html`<span class="saving-indicator">${this.i18nStore?.t('floatingComposer.saving')}</span>` : (this.instance.draftUid && !this.instance.dirty) ? html`<span class="saving-indicator">${this.i18nStore?.t('floatingComposer.autosaved')}</span>` : ''}
            <alps-icon-btn 
              class="minimize-btn"
              ?disabled=${this.instance.isSending}
              title="${this.instance.minimized ? this.i18nStore?.t('floatingComposer.restore') : this.i18nStore?.t('floatingComposer.minimize')}" 
              icon="${this.instance.minimized ? 'caretUp' : 'composerMinimize'}"
              @click=${(e: Event) => { e.stopPropagation(); this._toggleMinimize(); }}>
            </alps-icon-btn>
            <alps-icon-btn 
              class="expand-btn"
              ?disabled=${this.instance.isSending}
              title="${expanded ? this.i18nStore?.t('floatingComposer.restore') : this.i18nStore?.t('floatingComposer.expand')}" 
              icon="${expanded ? 'arrowsInSimple' : 'arrowsOutSimple'}"
              @click=${(e: Event) => { e.stopPropagation(); this._toggleExpand(); }}>
            </alps-icon-btn>
            <alps-icon-btn 
              ?disabled=${this.instance.isSending}
              title="${this.i18nStore?.t('floatingComposer.saveAndClose')}" 
              icon="x"
              @click=${(e: Event) => { e.stopPropagation(); this._handleCloseClick(); }}>
            </alps-icon-btn>
          </div>
        </div>

        <div class="content">
          <div class="fields">
          ${this._renderSenderRow()}
          <div class="field-row">
            <span class="field-label">${this.i18nStore?.t('floatingComposer.to')}</span>
            <alps-address-input 
              class="address-input"
              label=${this.i18nStore?.t('floatingComposer.to')}
              .addresses=${this.instance.to || []}
              @addresses-changed=${(e: CustomEvent) => this._recipientsChanged('to', e)}
              @input=${this._noteTypedRecipient}
              ?disabled=${this.instance.isSending}
            ></alps-address-input>
            ${!this.showCc || !this.showBcc ? html`
              <div class="cc-bcc-toggles">
                ${!this.showCc ? html`<span @click=${() => this.showCc = true}>${this.i18nStore?.t('floatingComposer.cc')}</span>` : ''}
                ${!this.showBcc ? html`<span @click=${() => this.showBcc = true}>${this.i18nStore?.t('floatingComposer.bcc')}</span>` : ''}
              </div>
            ` : ''}
          </div>

          ${this.showCc ? html`
            <div class="field-row">
              <span class="field-label">${this.i18nStore?.t('floatingComposer.cc')}</span>
              <alps-address-input 
                class="address-input"
                label=${this.i18nStore?.t('floatingComposer.cc')}
                .addresses=${this.instance.cc || []}
                @addresses-changed=${(e: CustomEvent) => this._recipientsChanged('cc', e)}
                @input=${this._noteTypedRecipient}
                ?disabled=${this.instance.isSending}
              ></alps-address-input>
            </div>
          ` : ''}

          ${this.showBcc ? html`
            <div class="field-row">
              <span class="field-label">${this.i18nStore?.t('floatingComposer.bcc')}</span>
              <alps-address-input 
                class="address-input"
                label=${this.i18nStore?.t('floatingComposer.bcc')}
                .addresses=${this.instance.bcc || []}
                @addresses-changed=${(e: CustomEvent) => this._recipientsChanged('bcc', e)}
                @input=${this._noteTypedRecipient}
                ?disabled=${this.instance.isSending}
              ></alps-address-input>
            </div>
          ` : ''}

          <div class="field-row subject-row">
            <!-- The placeholder as a property: as an attribute it would be on
                 this element too, and a search for the field by its
                 placeholder would find two. -->
            <alps-input
              plain
              input-dir="auto"
              class="field-input subject"
              label=${this.i18nStore?.t('floatingComposer.subject') ?? ''}
              .placeholder=${this.i18nStore?.t('floatingComposer.subject') ?? ''}
              .value=${this.instance.subject || ''}
              @input=${(e: Event) => this.composeStore.updateComposer(this.instance.id, { subject: (e.target as HTMLInputElement).value })}
              @keydown=${this._handleSubjectKeydown}
              ?disabled=${this.instance.isSending}
            ></alps-input>
          </div>
          </div>

          <div class="composer-wrapper">
            <alps-message-composer
              .isSending=${this.instance.isSending}
              .text=${this.instance.text || ''}
              .htmlText=${this.instance.html || ''}
              .format=${this.instance.format || 'html'}
              .initialText=${this.instance.initialText || ''}
              .imageSource=${this._imageSource}
              @paste=${this._pasteImages}
              .quoteSource=${this.instance.quoteSource}
              .discardedInlineIds=${this.instance.discardedInlineIds || []}
              @text-changed=${(e: CustomEvent) => this.composeStore.updateComposer(
                this.instance.id,
                { text: e.detail.text, html: e.detail.html },
                // An `initial` change is the composer's own, made as it opens:
                // the HTML part of a plain-text draft, or the paragraph the
                // editor adds after a quote. Neither is an edit.
                { edit: !e.detail.initial },
              )}
            ></alps-message-composer>
          </div>

          <alps-attachment-list
            .attachments=${
              // Only regular files have chips. Inline images are removed in the editor.
              (this.instance.attachments || []).filter((a: any) => !a.inline)
            }
            .removable=${true}
            .composerMode=${true}
            .totalBytes=${this._attachedBytes()}
            .maxBytes=${this._maxAttachmentBytes()}
            @remove-attachment=${(e: CustomEvent) => {
        const idx = (this.instance.attachments || []).indexOf(e.detail.attachment);
        if (idx !== -1) this._removeAttachment(idx);
      }}
            @tray-height=${(e: CustomEvent<{ height: number }>) => { this.trayHeight = e.detail.height; }}
          ></alps-attachment-list>

          <div class="send-row">
            <div class="toolbar-actions">
              <alps-icon-btn 
                ?active=${(this.instance.format || 'html') === 'html'} 
                title=${this.i18nStore?.t('floatingComposer.toggleFormatting')} 
                icon="textAa"
                @click=${this._toggleFormat}>
              </alps-icon-btn>
              <alps-icon-btn 
                title=${this.i18nStore?.t('floatingComposer.attachFiles')} 
                icon="paperclip"
                @click=${this._handleAttachClick}>
              </alps-icon-btn>
              ${(this.instance.format || 'html') === 'html' ? html`
                <alps-icon-btn title=${this.i18nStore?.t('floatingComposer.insertImage')} icon="image"
                  @mousedown=${(e: Event) => e.preventDefault()} @click=${this._pickImages}></alps-icon-btn>
                <alps-popup id="linkPopup" align="start" position="top">
                  <alps-icon-btn slot="trigger" title=${this.i18nStore?.t('floatingComposer.insertLink')} icon="linkSimple" @mousedown=${(e: Event) => e.preventDefault()} @click=${this._handleLinkClick}></alps-icon-btn>
                  <div class="popup-form" @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' && !isComposingKey(e)) this._handleLinkSubmit(); }}>
                    ${this.linkPromptFields.map(f => html`
                      <div class="field-group">
                        <!-- A label's "for" cannot reach the input inside alps-input's shadow root, so a click on the label focuses the field here. -->
                        <label @click=${() => this._linkPromptFieldElements().find(field => field.inputId === f.id)?.focus()}>${f.label}</label>
                        <alps-input inputId=${f.id} label=${f.label} type="text" placeholder=${f.placeholder}></alps-input>
                      </div>
                    `)}
                    <div class="popup-actions">
                      <alps-button variant="text" @click=${() => (this.shadowRoot?.querySelector('#linkPopup') as AlpsPopup)?.close()}>${this.i18nStore?.t('general.cancel')}</alps-button>
                      <alps-button variant="normal" @click=${this._handleLinkSubmit}>${this.i18nStore?.t('floatingComposer.apply')}</alps-button>
                    </div>
                  </div>
                </alps-popup>
              ` : ''}
              
              ${registry.invokeHook('composer:toolbar', { composer: this, instance: this.instance })?.filter(Boolean)}
              
              <alps-emoji-selector-popup position="top" @emoji-selected=${(e: CustomEvent) => this.composer?.insertEmoji(e.detail.emoji)}>
                <alps-icon-btn slot="trigger" title=${this.i18nStore?.t('floatingComposer.insertEmoji')} icon="smiley"></alps-icon-btn>
              </alps-emoji-selector-popup>
            </div>
            <div class="send-actions">
              <alps-button variant="text" @click=${(e: Event) => { e.stopPropagation(); this._handleDiscardClick(); }}>
                ${this.i18nStore?.t('floatingComposer.discard')}
              </alps-button>
              <alps-button variant="primary" @click=${this._handleSend} ?disabled=${this.instance.isSending || !canSend}>
                ${this.i18nStore?.t('floatingComposer.send')}
              </alps-button>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
