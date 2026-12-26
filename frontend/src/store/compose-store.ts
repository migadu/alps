import { createContext } from '@lit/context';
import { messageOperations, MissingUploadsError } from '../services/message-operations';
import { activeUsername, ownAddress, readUserSettings, standInSender, type SettingsState } from './settings-store';
import { abortUploads, deleteAttachment, inlinePartsOf, newAttachmentId } from '../utils/attachment-utils';
import { Logger } from '../utils/logger';
import { appendReplyFields } from '../utils/reply-context';
import { cleanSignature, hostedImage, SIGNATURE_ATTRIBUTE, signatureHasLayout, signatureImage, signatureMarkup, signatureText } from '../utils/signature';
import { cidReferencesOf, withoutCidReferences } from '../utils/html-sanitizer';
import { attachmentPartUrl } from '../utils/attachment-url';
import { DraftFlushError } from '../utils/draft-flush-error';
import { canonicalRecipient } from '../utils/address-display';
import { findIdentity, identityAddress, sameAddress } from '../utils/identities';
import { registry } from '../plugin-registry';
import type { I18nStore } from './i18n-store';

/**
 * Where a user's unsent drafts are kept, scoped to WHOSE they are.
 *
 * They were kept under one shared `alps_compose_drafts` key, and nothing
 * removed it at sign-out — so the next person to sign in on this browser, or
 * the next linked account switched into, had the previous user's unsent
 * message restored into their composer: recipients, subject and body. Same
 * shape the settings store already uses for its per-user record.
 */
const draftsKeyFor = (username: string) => `alps_compose_drafts_${username}`;

/** The pre-scoping key. Read once, to delete: its contents cannot be attributed
 * to anyone, and handing them to whoever signs in next is the bug being fixed. */
const LEGACY_DRAFTS_KEY = 'alps_compose_drafts';

/** The mailbox inside a recipient pill, lower-cased: `"Me" <me@example.com>` and
 * `ME@example.com` are both `me@example.com`. For comparing two spellings of one
 * address, which an exact string match cannot do. */
export const bareAddress = (addr: string): string => {
  let rawEmail = addr.trim();
  if (rawEmail.endsWith('>')) {
    const startObj = rawEmail.lastIndexOf('<');
    if (startObj !== -1) {
      rawEmail = rawEmail.substring(startObj + 1, rawEmail.length - 1);
    }
  }
  return rawEmail.trim().toLowerCase();
};

/**
 * A recipient field as a send or a draft save posts it, each address's domain
 * in its A-label form (see canonicalRecipient). The pills keep what was typed.
 */
export const recipientField = (addrs?: string[]): string => (addrs || []).map(canonicalRecipient).join(', ');

/**
 * What a draft save stores of a composer: the message, not where its window
 * sits or how far an upload has got. Two composers with the same key would
 * save the same draft.
 */
export const draftContentKey = (c: ComposerInstance): string => JSON.stringify([
  c.from, c.customFrom, c.subject, c.to, c.cc, c.bcc, c.text, c.format, c.html, !!c.encryptGpg,
  (c.attachments || []).map(a => [a._tempId, a.uuid, a.partPath, a.enclosed, a.filename]),
]);

/** An empty custom field is an unfinished edit. Only undefined selects the menu sender. */
export function incompleteSender(composer: ComposerInstance): boolean {
  return composer.customFrom !== undefined && !identityAddress(composer.customFrom);
}

/**
 * The address a message goes out from when that is not the account's own.
 * Removing a saved identity while the window is open switches the composer
 * back to the account, or to the saved address that stands in for it.
 */
function alternateSender(composer: ComposerInstance, settings: Partial<SettingsState>): string | undefined {
  // A one-off address belongs to the message, even if the server option
  // changes while the window is open. Let the server refuse it in that case
  // rather than silently sending from the account.
  if (composer.customFrom !== undefined) {
    const address = identityAddress(composer.customFrom);
    if (!address) throw new Error('Incomplete custom sender');
    return sameAddress(address, ownAddress(settings)) ? undefined : address;
  }
  return (findIdentity(settings.identities, composer.from) ?? standInSender(settings))?.address;
}

/**
 * The default sender is the account, with its own Reply-To, or the saved
 * address that stands in for it. An alternate sender gets replies directly.
 */
export function appendSenderFields(formData: FormData, composer: ComposerInstance, settings: Partial<SettingsState>): void {
  const sender = alternateSender(composer, settings);
  if (sender) formData.append('from', sender);
  if ((!sender || sameAddress(sender, standInSender(settings)?.address ?? '')) && settings.replyTo) {
    formData.append('reply_to', settings.replyTo);
  }
}

/**
 * The Bcc a send or a draft save posts: the composer's, and with "BCC myself"
 * on, the user's own address, once. A login can be a bare user name that the
 * server knows no address for (see ownAddress). In Bcc it stopped every send,
 * so the copy then goes to the address the message is sent from, if one was
 * picked.
 */
export function bccRecipients(composer: ComposerInstance, settings: Partial<SettingsState>): string[] {
  const bcc = [...(composer.bcc || [])];
  if (!settings.bccMyself) return bcc;
  const own = ownAddress(settings);
  const self = own.includes('@') ? own : alternateSender(composer, settings);
  // Compared as addresses: a pill can hold `"Me" <me@…>` or another case, and
  // an exact string match added the sender to Bcc a second time.
  if (self && !bcc.some(addr => bareAddress(addr) === bareAddress(self))) bcc.push(self);
  return bcc;
}

/**
 * An attachment whose upload the server no longer holds, as one the user has
 * to add again: shown with its name, and sent with nothing, so a save or a
 * send no longer names an upload that is gone.
 */
export const uploadGone = (att: any): any => {
  const gone = { ...att, missing: true };
  delete gone.uuid;
  return gone;
};

/** The file of an attachment added in this page, an inserted image among
 * them, until a draft holds it as a part, and of one inside an encrypted
 * draft. A symbol keeps the File out of local storage. */
export const localFile = Symbol('localFile');

/** What a save names an attachment by. */
const sourceKey = (a: any): string | undefined => {
  if (a.signatureCID) return `signature:${a.signatureCID}`;
  if (a.uuid) return `uuid:${a.uuid}`;
  return a.partPath ? `part:${a.partPath}` : undefined;
};

/**
 * Apply a save's source mapping to the attachments still in the composer.
 * Uploads are consumed and old part paths are replaced on every save, even
 * when edits made during the request leave the composer open and dirty.
 * Keep additions and removals made while the request was out.
 */
export const reconcileSavedAttachments = (latest: any[], sent: any[], stored: any[]): any[] => {
  const sentKeys = new Set(sent.map(sourceKey));
  const storedFrom = new Map<string, any>();
  for (const { source, ...part } of stored) {
    const key = source && sourceKey(source);
    if (key) storedFrom.set(key, part);
  }
  return latest.map(a => {
    const key = sourceKey(a);
    const stored = key && sentKeys.has(key) && storedFrom.get(key);
    return stored ? { ...stored, ...(a.contentId && { contentId: a.contentId }), ...(a.inserted && { inserted: true }) } : a;
  });
};

/** An attachment inside the body of a stored draft: the Content-ID it has
 * there, and its contents. */
export interface EnclosedFile {
  id: string;
  file: File;
}

/**
 * The same after a save whose body holds the files, as an encrypted draft's
 * does. The server has no part to name for one, and the upload or the earlier
 * draft it was read from is gone, so its contents stay in this page. One the
 * save left out is let go, as a part of a draft that is no longer there.
 */
export const enclosedAfterSave = (latest: any[], sent: any[], enclosed: Map<any, EnclosedFile>): any[] =>
  latest.flatMap(a => {
    const key = sourceKey(a);
    const from = sent.find(s => s === a || (key !== undefined && sourceKey(s) === key));
    const held = from && enclosed.get(from);
    if (!held) return from && (from.uuid || from.partPath) ? [] : [a];
    if (a.enclosed === held.id && a[localFile] === held.file) return [a];
    const { uuid: _uuid, partPath: _partPath, ...rest } = a;
    return [{ ...rest, enclosed: held.id, [localFile]: held.file }];
  });

const normalizeId = (id: string) => id.replace(/^<|>$/g, '');

/**
 * The attachments a save or a send of the composer posts. In plain text not
 * the inline parts, the quote's images: nothing in a text/plain message shows
 * them, and the server, with no HTML to embed them in, wrote them as files,
 * which the recipients got and the user never saw, and which a saved draft
 * held as attachments. The composer keeps them for a switch back to HTML,
 * until a save without them has landed (see keptAfterSave).
 *
 * In HTML not the ones the HTML no longer shows by Content-ID either, as once
 * the user deletes the quote: they went out all the same, images nobody saw,
 * which most mail shows the recipients as attachments. Only those the message
 * showed as it opened, though. A part filed inline that it never showed is
 * carried as the body's all the same (see inlinePartsOf), and goes as before.
 * A newly inserted image was never in initialHtml. Its last reference going
 * away is always a deletion, even after an autosave turned it into a part.
 */
export const postedAttachments = (c: ComposerInstance): any[] => {
  const attachments = c.attachments || [];
  if (c.format !== 'html') return attachments.filter(a => !a.inline);
  const idOf = (a: any) => normalizeId(String(a.contentId));
  const named = attachments.filter(a => a.inline && a.contentId);
  if (!named.length) return attachments;
  const shown = cidReferencesOf(c.html || '');
  if (named.every(a => shown.has(idOf(a)))) return attachments;
  const shownAtOpening = cidReferencesOf(c.initialHtml || '');
  return attachments.filter(a => !named.includes(a) || shown.has(idOf(a)) || (!a.inserted && !shownAtOpening.has(idOf(a))));
};

/** The attachments a save of `saved` left out: see postedAttachments. */
const leftOutBy = (saved: ComposerInstance): any[] => {
  const posted = postedAttachments(saved);
  return (saved.attachments || []).filter(a => !posted.includes(a));
};

/** A deleted image left out of a successful save or send was never
 * consumed by the server. Until then it can still be restored by Undo.
 * `sent` is the form that went out, where a presend hook may have changed it:
 * an encrypted message names no upload, as its images are inside it. */
export function releaseOmittedUploads(saved: ComposerInstance, sent?: FormData) {
  const named = new Set(sent
    ? String(sent.get('attachment-uuids') ?? '').split(',')
    : postedAttachments(saved).map(a => a.uuid));
  for (const a of saved.attachments || []) if (a.uuid && !named.has(a.uuid)) void deleteAttachment(a.uuid);
}

/**
 * Where an attachment of the composer's is read from: itself, a signature's
 * image as a data URL and one just added as its file, or the URL of the stored
 * part it is. Undefined for one only the server has, an upload no draft holds
 * yet, and for one inside an encrypted draft once the page has been reloaded.
 */
export function attachmentSource(c: ComposerInstance, attachment: any): File | string | undefined {
  if (attachment?.signatureImage && signatureImage(attachment.signatureImage)) return attachment.signatureImage;
  if (attachment?.[localFile]) return attachment[localFile];
  // The saved draft holds every part, renumbered. Until there is one, the
  // parts are those of the message the composer was opened from.
  const holder = c.draftUid ? { mailbox: c.draftMailbox, uid: c.draftUid } : c.quoteSource;
  return attachmentPartUrl(holder?.mailbox || '', holder?.uid, { Path: attachment?.partPath }) || undefined;
}

/**
 * The attachments left in a composer once a save of `saved` has landed:
 * without the inline parts that save left out. Their paths name parts of the
 * quoted message, and from the first stored draft on, the server reads the
 * composer's parts from that draft, which holds none of them: carried by a
 * later save in HTML, each named a part the draft does not have, or another.
 */
export const keptAfterSave = (attachments: any[], saved: ComposerInstance): any[] => {
  const leftOut = leftOutBy(saved);
  return leftOut.length ? attachments.filter(a => !leftOut.includes(a)) : attachments;
};

/**
 * A successful save discarded inline parts: a text save all of them, an HTML
 * save those its HTML no longer showed. The retained rich quote must stop
 * naming them too, including while the user has switched back, or brought
 * the quote back, and typed in HTML during the save. Keep those edits and
 * every other resource.
 */
export const discardedInlineAfterSave = (
  latest: ComposerInstance, saved: ComposerInstance, stored: { structure?: unknown } = {},
): Partial<ComposerInstance> => {
  // Only inline parts are ever left out, and in HTML only by their Content-ID.
  const omitted = leftOutBy(saved);
  if (!omitted.length) return {};
  const lost = new Set<string>(omitted.map(a => a.contentId).filter(Boolean).map(normalizeId));
  if (omitted.some(a => !a.contentId)) {
    // Older local drafts predate stable Content-ID metadata. The new draft's
    // structure says which references still have a part, including a normal
    // forwarded file linked by CID, which the plain-text save kept.
    if (stored.structure) {
      const kept = new Set(inlinePartsOf(stored.structure, saved.html || '').map(a => a.contentId));
      for (const id of cidReferencesOf(saved.html || '')) if (!kept.has(id)) lost.add(id);
    } else if (!saved.draftUid || (saved.quoteSource?.uid === saved.draftUid && saved.quoteSource?.mailbox === saved.draftMailbox)) {
      // The original/current source still uses these paths. Never guess from
      // an old original after earlier saves have renumbered the attachments.
      const paths = new Set(omitted.filter(a => !a.contentId).map(a => a.partPath));
      for (const part of inlinePartsOf(saved.quoteSource?.structure, saved.html || '')) {
        if (paths.has(part.partPath) && part.contentId) lost.add(part.contentId);
      }
    }
  }
  return discardInlineIds(latest, lost);
};

function discardInlineIds(latest: ComposerInstance, lost: Set<string>, removeImages = false): Partial<ComposerInstance> {
  if (!lost.size) return {};
  return {
    html: withoutCidReferences(latest.html || '', lost, removeImages),
    discardedInlineIds: [...new Set([...(latest.discardedInlineIds || []).map(normalizeId), ...lost])],
  };
}

/** A lost image upload must be visible in the tray like any missing file,
 * and its former position must not send a dangling cid: URL. */
export function recoverUploads(c: ComposerInstance, attachments: any[]): Partial<ComposerInstance> {
  const lost = new Set<string>();
  const recovered = attachments.map(a => {
    if (!a.missing || !a.inline) return a;
    lost.add(a.contentId);
    return { filename: a.filename, size: a.size, missing: true };
  });
  return { attachments: recovered, ...discardInlineIds(c, lost, true) };
}

/**
 * Where the quote's images are shown from once a save of `saved` has stored
 * a new draft, or undefined where that does not change. A composer editing a
 * draft shows them from that draft, which the save has replaced: the source
 * follows to the new draft, with the structure the server read it back with.
 * Left on the replaced draft, the quote drawn again, as after a reload,
 * named parts of a draft that is gone. A reply's or a forward's quote is
 * shown from the message it quotes, and stays.
 */
export const quoteSourceAfterSave = (
  saved: ComposerInstance,
  stored: { uid: string; mailbox: string; structure?: unknown },
): QuoteSource | undefined => {
  const source = saved.quoteSource;
  if (!source || !saved.draftUid || source.uid !== saved.draftUid || source.mailbox !== saved.draftMailbox) return undefined;
  return { mailbox: stored.mailbox, uid: stored.uid, structure: stored.structure ?? source.structure };
};

/**
 * The paths of the parts a save or a send posts as the body's own, its
 * quote's images, for the server to write into the body: it took a part
 * filed as an attachment, as Outlook and Apple Mail file their inline images,
 * for a file by that disposition, and wrote it beside the body.
 */
const inlinePartPaths = (posted: any[]): string =>
  posted.filter(a => a.inline && a.partPath).map(a => a.partPath).join(',');

/** Shared by send, autosave and the sign-out draft flush. */
export function appendAttachmentFields(formData: FormData, composer: ComposerInstance) {
  const attachments = postedAttachments(composer);
  // A signature is small enough to travel with the first save. From then
  // on the draft's part path takes its place, just like an uploaded file.
  const images = attachments.filter(a => a.signatureCID && a.signatureImage);
  if (images.length) {
    formData.append('signature_images', JSON.stringify(Object.fromEntries(images.map(a => [a.signatureCID, a.signatureImage]))));
  }
  const uuids = attachments.map(a => a.uuid).filter(Boolean).join(',');
  if (uuids) formData.append('attachment-uuids', uuids);

  const prev = attachments.map(a => a.partPath).filter(Boolean).join(',');
  if (prev) formData.append('prev_attachments', prev);
  const inline = inlinePartPaths(attachments);
  if (inline) formData.append('inline_attachments', inline);
  for (const a of attachments) {
    if (a.uuid && a.inline && a.contentId) formData.append(`inline_upload_${a.uuid}`, a.contentId);
  }
}

/** A draft save that was refused in this page, before anything was sent.
 * `said` when the plugin that refused it has told the user why. */
export class DraftRefusedError extends Error {
  readonly said: boolean;
  constructor(said: boolean) {
    super('The draft was not saved.');
    this.name = 'DraftRefusedError';
    this.said = said;
  }
}

/**
 * Hands the form of a draft save to the plugins, which may answer with
 * another: an encrypted draft's (see composer:presave in docs/PLUGINS.md).
 * Shared by the window's saves and the sign-out flush.
 *
 * A plugin that fails has not agreed to the form as it is, so nothing is
 * stored then. Nor is a draft that would lose a file: `enclosed` ones are
 * inside the stored draft's body, where only the plugin that put them there
 * can carry them on from.
 */
export async function prepareDraft(
  form: FormData, instance: ComposerInstance, { ask, i18nStore }: { ask: boolean; i18nStore?: I18nStore },
): Promise<{ form: FormData; enclosed?: Map<any, EnclosedFile> }> {
  const payload: { enclosed?: Map<any, EnclosedFile>; [key: string]: unknown } = { formData: form, instance, ask, i18nStore };
  const { results, failed } = await registry.invokeHookSettled('composer:presave', payload);
  if (results.includes(false)) throw new DraftRefusedError(true);
  if (failed > 0 || (!payload.enclosed && losesEnclosed(instance))) throw new DraftRefusedError(false);
  for (const result of results) if (result instanceof FormData) form = result;
  return { form, enclosed: payload.enclosed };
}

/** Whether the composer's own form leaves out a file the message lists: one
 * inside an encrypted draft, which the server cannot be told to take. */
export const losesEnclosed = (c: ComposerInstance): boolean => postedAttachments(c).some(a => a.enclosed);

const isBlockedAddress = (addr: string): boolean => {
  const lowerEmail = bareAddress(addr);
  return lowerEmail.startsWith('noreply') || 
         lowerEmail.startsWith('no-reply') || 
         lowerEmail.startsWith('mailer-daemon');
};

const filterAddresses = (addrs?: string[]): string[] | undefined => {
  if (!addrs) return addrs;
  return addrs.filter(addr => !isBlockedAddress(addr));
};

/**
 * The message a quote's `cid:` images belong to, so the composer can show
 * them: a forwarded original, or the draft a forward was saved into. A reply
 * quotes no such images, since it carries none of the original's parts.
 */
export interface QuoteSource {
  mailbox: string;
  uid: string;
  structure?: unknown;
}

export interface ComposerInstance {
  id: string;
  /** The address of the identity the message is sent from; none for the
   * account's own (see appendSenderFields). */
  from?: string;
  /** The inline From field as typed, including a temporarily empty value. */
  customFrom?: string;
  to?: string[];
  cc?: string[];
  bcc?: string[];
  subject?: string;
  text?: string;
  html?: string;
  initialText?: string;
  initialHtml?: string;
  format?: 'html' | 'text';
  minimized?: boolean;
  expanded?: boolean;
  zIndex?: number;
  attachments?: any[];
  /** The gpg plugin's lock: the message is sent, and its draft stored, encrypted. */
  encryptGpg?: boolean;
  /** It may quote an encrypted message: the user is asked before the lock goes off. */
  quotesEncrypted?: boolean;
  quoteSource?: QuoteSource;
  /** Inline resources a committed text save deliberately left out. */
  discardedInlineIds?: string[];
  dirty?: boolean;
  draftUid?: string;
  draftMailbox?: string;
  inReplyTo?: string;
  references?: string[];
  replyMailbox?: string;
  replyUid?: string;
  isSending?: boolean;
  /** A save of this draft is on the wire, by its window or by the sign-out flush. */
  isSaving?: boolean;
  /** Closed while one of its files uploads: hidden, and gone once its draft is
   * stored. It holds no place among the open windows. */
  closing?: boolean;
  [key: string]: any;
}

export interface ComposeState {
  activeComposers: ComposerInstance[];
}

/** How many windows a wide screen holds. The text of `composer.windowLimit`
 * says this number in words. */
const MAX_COMPOSERS = 3;

export interface OpenComposerOptions {
  /**
   * Where the signature goes relative to the opening text. `above` (the
   * default) suits a reply or forward, whose opening text is the quote. `below`
   * suits text the user is meant to send as written, such as a `mailto:` body.
   * `none` adds none: the text is a whole message, with the signature it had.
   */
  signature?: 'above' | 'below' | 'none';
}

/**
 * Beside `change`, two events ask for what the store cannot do itself.
 * `focus-composer` asks the window of the composer named in `detail.id` to
 * take the keyboard, and `composer-limit` asks the shell to say that no
 * further window opens.
 */
export class ComposeStore extends EventTarget {
  private state: ComposeState = {
    activeComposers: []
  };
  
  private saveTimeout: number | null = null;

  /** Whose drafts are currently loaded. `null` before sign-in, and again after
   * sign-out — in which case nothing is persisted at all, rather than persisted
   * somewhere shared. */
  private username: string | null = null;

  /** This tab's drafts belong to this login even if another tab changes storage. */
  get account(): string | null {
    return this.username;
  }

  switchingAccount = false;

  /**
   * Set when a sign-out goes ahead past a failed flush (see
   * {@link DraftFlushError.keepRecoveryCopy}), and consumed by the very next
   * `session-cleared`. While set, that sign-out empties the screen but leaves
   * the stored drafts on disk, under this account's key, for its next sign-in.
   */
  private keepDraftsOnSignOut = false;

  constructor() {
    super();
    // Unattributable, so it is removed rather than adopted.
    try {
      localStorage.removeItem(LEGACY_DRAFTS_KEY);
    } catch { /* storage blocked; nothing to remove from */ }

    window.addEventListener('session-cleared', this.handleSessionCleared);
    // BOTH events, and the second is the one that actually carries the answer.
    //
    // `user-logged-in` fires the moment POST /session returns, and the identity
    // is not known then: the settings store is only just starting its own
    // `/settings` fetch, and `alps_active_user` is written when that lands. So
    // adopting on `user-logged-in` alone read a null username and stopped
    // there — drafts were neither restored on sign-in nor persisted for the
    // rest of the session, because `saveDrafts` returns early without one, and
    // nothing else re-ran this until a page reload.
    window.addEventListener('user-logged-in', this.adoptSession);
    window.addEventListener('alps-active-user-changed', this.adoptSession);
    window.addEventListener('pagehide', this.flushOnPageHide);
    this.adoptSession();
  }

  /**
   * Writes the change still waiting for the debounced write, as the page
   * goes: a reload, a closed tab, a link followed. The write comes half a
   * second after the last change, and leaving within it took that much of
   * what was typed with it.
   *
   * Only a write that is waiting, which is what would have been written had
   * the page stayed: the login screen clears the windows from memory alone,
   * and a sign-out cancels the waiting write as it erases the disk copy, so
   * writing the composers as they are would put an emptied list over the
   * drafts on disk, or bring an erased one back.
   */
  private flushOnPageHide = () => {
    if (this.saveTimeout === null) return;
    window.clearTimeout(this.saveTimeout);
    this.saveTimeout = null;
    this.saveDrafts();
  };

  /**
   * Loads the signed-in user's drafts, and carries across anything opened
   * before we knew who they were.
   *
   * Only for the anonymous-to-known transition: a second identity signing in
   * must not inherit the first's windows, which is the whole point of the
   * scoping.
   */
  private adoptSession = (event?: Event) => {
    const username = (event as CustomEvent | undefined)?.detail?.username ?? activeUsername();
    if (username === this.username) return;

    // Settle any pending write under its original key before adopting a new login.
    if (this.username) this.flushOnPageHide();
    const carried = this.username === null ? this.state.activeComposers : [];
    this.username = username;
    const restored = username ? this.loadDrafts(username) : [];
    this.state.activeComposers = username ? [...restored, ...carried] : [];
    this.notify();
  };

  /**
   * Sign-out: the drafts leave the screen AND the disk. Expiry — a
   * `session-cleared` carrying `reason: 'expired'` — the screen only. So does
   * a sign-out that went ahead although its flush could not store every draft
   * (the idle timeout, or a user who confirmed): those drafts exist nowhere
   * else, so the disk copy stays under this account's key, where only this
   * account's next sign-in reads it.
   *
   * Cancelling the debounced writer is not tidiness — it is the difference
   * between erasing and appearing to. A save armed moments before the logout
   * would otherwise fire afterwards and write the composers straight back out,
   * restoring on disk exactly what this just removed.
   *
   * In-memory state is cleared BEFORE touching storage, because a browser with
   * site data blocked throws on the localStorage ACCESS rather than on the
   * operation — so the one path whose job is to leave nothing behind would
   * abort before emptying the composers, on precisely the locked-down or shared
   * machine where it matters.
   */
  private handleSessionCleared = (event?: Event) => {
    if (this.saveTimeout !== null) {
      window.clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    // An expired session is the same user, about to sign back in — not a
    // departure. Drafts are keyed by username, so keeping them cannot hand them to
    // anyone else on this browser; deleting them was simply data loss. Flush what
    // is on screen FIRST, while the identity is still known, so edits inside the
    // debounce window survive too — for a send interrupted by the 401 that is the
    // whole message. loadDrafts already drops half-finished uploads and resets
    // isSending on the way back in.
    const expired = (event as CustomEvent | undefined)?.detail?.reason === 'expired';
    if (expired) this.saveDrafts();
    const keep = expired || this.keepDraftsOnSignOut;
    this.keepDraftsOnSignOut = false;
    const key = this.username && !keep ? draftsKeyFor(this.username) : null;
    this.username = null;
    // An upload still streaming would otherwise finish (or 401) into a composer
    // that no longer exists, and deposit its bytes in a server-side session that
    // is being torn down.
    for (const c of this.state.activeComposers) abortUploads(c.attachments || []);
    this.state.activeComposers = [];
    this.notify();
    if (key) {
      try {
        localStorage.removeItem(key);
      } catch (e) {
        Logger.error('Failed to clear compose drafts', e);
      }
    }
  };

  private loadDrafts(username: string): ComposerInstance[] {
    try {
      const stored = localStorage.getItem(draftsKeyFor(username));
      if (stored) {
        const drafts: ComposerInstance[] = JSON.parse(stored);
        // Sanitize drafts: remove attachments that were interrupted during upload
        // Also reset isSending state, as any sending process was interrupted by the reload
        return drafts.map(draft => {
          const wasSending = draft.isSending;
          return {
            ...draft,
            // An upload the tab went away in never finished. One already in the
            // stored draft (a part path, as each save answers) is kept: dropped
            // here, the next save, which carries only what the window lists,
            // stored the draft without it. One uploaded but not yet saved was
            // kept by the session it was uploaded in, and this may be another,
            // after the session expired: kept, it made every save and the send
            // fail. So it is listed as one to add again; so is one that was
            // being added again when the tab went away. One inside an
            // encrypted draft is kept: it is read from there when needed.
            ...recoverUploads(draft, (draft.attachments || [])
              .map(att => (att.uploading && att._replaces ? att._replaces : att))
              .filter(att => att.inline || (!att.uploading && (att.uuid || att.partPath || att.enclosed || att.missing)))
              .map(att => (att.uuid || att.uploading ? uploadGone(att) : att))),
            isSending: false,
            // A save or a deferred close the tab or the session went away in.
            // Kept, it would refuse every later save, or hide the window.
            isSaving: false,
            closing: false,
            minimized: wasSending ? false : draft.minimized
          };
        });
      }
    } catch (e) {
      Logger.error('Failed to parse compose drafts from localStorage', e);
    }
    return [];
  }

  private saveDrafts(): boolean {
    // No identity, no key that could safely be written — so nothing is
    // persisted, rather than persisted where the next user would find it.
    if (!this.username) return this.state.activeComposers.length === 0;
    try {
      localStorage.setItem(draftsKeyFor(this.username), JSON.stringify(this.state.activeComposers));
      return true;
    } catch (e) {
      Logger.error('Failed to save compose drafts to localStorage', e);
      return false;
    }
  }

  private debouncedSaveDrafts() {
    if (this.saveTimeout !== null) {
      window.clearTimeout(this.saveTimeout);
    }
    this.saveTimeout = window.setTimeout(() => {
      this.saveDrafts();
      this.saveTimeout = null;
    }, 500);
  }

  /**
   * Writes the composers to disk now, not when the debounced write comes
   * round: before a reload the user asked for, which would otherwise take the
   * last half second of typing with it. They open again after the reload.
   */
  persistNow(): boolean {
    if (this.saveTimeout !== null) {
      window.clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    // The login screen clears only the live windows. Writing that empty list
    // would erase its preserved recovery copy during an update-offer reload.
    if (this.state.activeComposers.length === 0) return true;
    return this.saveDrafts();
  }

  private notify() {
    this.dispatchEvent(new CustomEvent('change'));
  }

  get stateCopy(): ComposeState {
    return { ...this.state };
  }

  getComposer(id: string): ComposerInstance | undefined {
    return this.state.activeComposers.find(c => c.id === id);
  }

  getState(): ComposeState {
    return this.state;
  }

  /** Brings a window forward to where it can be seen: restored if it was
   * minimized, back if it was closing behind an upload, and with no other one
   * maximized over it. */
  private showComposer(composer: ComposerInstance) {
    this.bringComposerToFront(composer.id);
    if (composer.isSending) return;
    for (const other of this.state.activeComposers) {
      if (other.id !== composer.id && other.expanded && !other.minimized) {
        this.updateComposer(other.id, { expanded: false });
      }
    }
    if (composer.minimized || composer.closing) {
      this.updateComposer(composer.id, { minimized: false, closing: false });
    }
  }

  /**
   * Answers a window that cannot open, as every place for one is taken: the
   * one used last comes forward, and the shell says why.
   *
   * One being sent holds a place but is not the user's to write in, and one
   * closing behind an upload is out of sight, so neither is brought forward.
   *
   * Only a `blank` message, from the Compose button or its key, gives the
   * window the keyboard. After Reply, or a click on an address, what is typed
   * next is meant for someone, and would go into a message to somebody else.
   */
  private refuseComposer(blank: boolean) {
    const last = this.state.activeComposers
      .filter(c => !c.isSending && !c.closing)
      .sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0))[0];
    if (last) {
      this.showComposer(last);
      if (blank) this.dispatchEvent(new CustomEvent('focus-composer', { detail: { id: last.id } }));
    }
    this.dispatchEvent(new CustomEvent('composer-limit'));
  }

  openComposer(initialData?: Partial<ComposerInstance>, options: OpenComposerOptions = {}) {
    if (initialData?.draftUid) {
      const existing = this.state.activeComposers.find(c => c.draftUid === initialData.draftUid);
      if (existing) {
        this.showComposer(existing);
        return;
      }
    }

    const isMobile = window.innerWidth <= 768;
    const open = this.state.activeComposers.filter(c => !c.closing);

    if (isMobile && open.length >= 1) {
      const existing = open[0];
      this.bringComposerToFront(existing.id);
      if (existing.minimized && !existing.isSending) {
        this.updateComposer(existing.id, { minimized: false });
      }
      return;
    }

    if (!isMobile && open.length >= MAX_COMPOSERS) {
      this.refuseComposer(!initialData);
      return;
    }

    const id = 'composer_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    
    let defaultFormat: 'html' | 'text' = 'html';
    // Through the store's own reader. Parsing `alps_settings` by hand here
    // could never find these: that key holds only the seven theme/layout values
    // the settings store calls `globalSettings`, so `composeFormat` and
    // `signature` were both always undefined and both settings were inert.
    const userSettings = readUserSettings(this.username);
    if (userSettings.composeFormat === 'text') {
      defaultFormat = 'text';
    }
    const signature = userSettings.signature;

    let initialText = initialData?.text || '';
    let initialHtml = initialData?.html || '';

    const attachments = [...(initialData?.attachments ?? [])];
    if (signature && !initialData?.draftUid && options.signature !== 'none') {
      const text = signatureText(signature);
      const attach = (src: string) => {
        const contentId = newAttachmentId() + '@alps';
        attachments.push({
          inline: true, inserted: true, contentId, signatureCID: contentId, signatureImage: src,
          filename: src.startsWith('data:image/png;') ? 'signature.png' : 'signature.jpg',
          size: atob(src.split(',')[1]).length,
        });
        return 'cid:' + contentId;
      };
      // A signature with a layout is marked, for the composer to keep whole.
      const whole = typeof signature !== 'string' && signatureHasLayout(signature.html);
      const markup = whole
        ? cleanSignature(signature.html, src => signatureImage(src) ? attach(src) : hostedImage(src) ? src : null)
        : signatureMarkup(signature, attach);
      const sigHtml = `<div class="alps-signature"${whole ? ` ${SIGNATURE_ATTRIBUTE}=""` : ''}>-- <br>${markup}</div>`;
      // An image-only signature has no separator in a text-only message.
      if (options.signature === 'below') {
        if (text) initialText += `\n\n-- \n${text}`;
        if (markup) initialHtml += `<br><br>${sigHtml}`;
      } else {
        if (text) initialText = `\n\n-- \n${text}\n${initialText}`;
        if (markup) initialHtml = `<br><br>${sigHtml}${initialHtml}`;
      }
    }

    const existing = this.rankComposers(this.state.activeComposers).map(c =>
      c.expanded && !c.minimized ? { ...c, expanded: false } : c
    );

    const newComposer: ComposerInstance = {
      id,
      minimized: false,
      // The user's choice of how a window opens. A phone's composer fills the
      // screen whatever this says, and would come back maximized on a wide one.
      expanded: !isMobile && !!userSettings.composeMaximized,
      dirty: false,
      subject: '',
      format: initialData?.format || defaultFormat,

      zIndex: 1000 + existing.length,
      ...initialData,
      attachments,
      to: filterAddresses(initialData?.to) || [],
      cc: filterAddresses(initialData?.cc) || [],
      bcc: filterAddresses(initialData?.bcc) || [],
      text: initialText,
      html: initialHtml,
      initialText: initialText,
      initialHtml: initialHtml
    };

    this.state = {
      ...this.state,
      activeComposers: [...existing, newComposer]
    };
    this.saveDrafts();
    this.notify();
  }

  /**
   * Applies `updates` to a composer. A change to what would be saved marks
   * it unsaved, except with `edit: false`, for content the user did not
   * write: the HTML part a plain-text draft is given as it opens in HTML,
   * or the paragraph the editor adds after a quote. Marked unsaved for
   * that, a draft only opened was stored again, and an untouched reply
   * was filed as a draft.
   */
  updateComposer(id: string, updates: Partial<ComposerInstance>, { edit = true }: { edit?: boolean } = {}) {
    if (updates.to) updates.to = filterAddresses(updates.to);
    if (updates.cc) updates.cc = filterAddresses(updates.cc);
    if (updates.bcc) updates.bcc = filterAddresses(updates.bcc);

    const composers = this.state.activeComposers.map(c => {
      if (c.id !== id) {
        return updates.expanded === true && c.expanded && !c.minimized ? { ...c, expanded: false } : c;
      }
      
      let isDirtyUpdate = false;
      if ('from' in updates && (updates.from || '') !== (c.from || '')) isDirtyUpdate = true;
      if ('customFrom' in updates && updates.customFrom !== c.customFrom) isDirtyUpdate = true;
      if ('subject' in updates && updates.subject !== c.subject) isDirtyUpdate = true;
      if ('to' in updates && JSON.stringify(updates.to || []) !== JSON.stringify(c.to || [])) isDirtyUpdate = true;
      if ('cc' in updates && JSON.stringify(updates.cc || []) !== JSON.stringify(c.cc || [])) isDirtyUpdate = true;
      if ('bcc' in updates && JSON.stringify(updates.bcc || []) !== JSON.stringify(c.bcc || [])) isDirtyUpdate = true;
      if ('attachments' in updates && updates.attachments !== c.attachments) isDirtyUpdate = true;
      // Against the current revision, not the opening text: once a draft is
      // saved, the opening text is not what is stored, and an edit back to it
      // is an edit. Nor is the text the whole message: a switch between rich
      // and plain text, or bold over unchanged words, changes what is saved
      // and sent while the text stays the same.
      //
      // Except while the composer is pristine, never stored and never edited.
      // Its opening text is then the only baseline, and whitespace at its
      // edges, such as the newline a stray Enter leaves, is not an edit: an
      // opened but unanswered reply is not worth filing as a draft.
      const pristine = !c.dirty && !c.draftUid;
      if ('text' in updates && (updates.text || '') !== (c.text || '') &&
          !(pristine && (updates.text || '').trim() === (c.initialText || '').trim())) isDirtyUpdate = true;
      if ('format' in updates && updates.format !== c.format) isDirtyUpdate = true;
      if ((updates.format ?? c.format) === 'html' && 'html' in updates &&
          (updates.html || '') !== (c.html || '')) isDirtyUpdate = true;
      // The lock decides how the draft is stored. In a pristine composer
      // there is no draft to store another way.
      if ('encryptGpg' in updates && !!updates.encryptGpg !== !!c.encryptGpg && !pristine) isDirtyUpdate = true;

      const newDirty = 'dirty' in updates ? updates.dirty : (edit && isDirtyUpdate ? true : c.dirty);
      // Content the composer made itself is the message as it opened, while
      // the text is still the opening text: the opening text moves with it.
      // An answer opens with its text as the quote's `> ` lines, which the
      // editor's own text, taken as no edit, does not have; left behind,
      // every later test of a message still as it opened found it changed.
      const opening = !edit && (c.text || '') === (c.initialText || '') ? {
        ...('text' in updates && { initialText: updates.text }),
        ...('html' in updates && { initialHtml: updates.html }),
      } : {};
      return { ...c, ...updates, ...opening, dirty: newDirty };
    });
    this.state = { ...this.state, activeComposers: composers };
    this.debouncedSaveDrafts();
    this.notify();
  }

  closeComposer(id: string) {
    this.state = {
      ...this.state,
      activeComposers: this.state.activeComposers.filter(c => c.id !== id)
    };
    this.saveDrafts();
    this.notify();
  }

  /**
   * Takes the composer windows off the screen, preserving their disk copy.
   *
   * Called on account switch and by `login-page`'s connectedCallback every time
   * the login screen mounts — including on an ordinary boot redirect, when
   * `app-root` finds no auth cookie and sends the browser to `#/login`. That
   * redirect dispatches no `session-cleared`, so this store still knows whose
   * drafts it holds.
   *
   * It used to call `saveDrafts()` here, which then wrote the emptied list over
   * that user's stored drafts. So a session cookie quietly expiring was enough
   * to destroy every unsent draft the user had: they reload, get bounced to the
   * login screen, sign back in, and the composers are gone.
   *
   * Persisting is the sign-out path's job, and it already does it properly —
   * `handleSessionCleared` removes the key outright, after aborting uploads.
   * Here, settle any pending edit before clearing memory, so neither its timer
   * nor pagehide writes the emptied list over that recovery copy.
   *
   * With nothing open it does nothing, not even announce a change. The login
   * page calls this as it connects, inside the shell's render, and the
   * change it announced regardless had the shell render the login screen a
   * second time.
   */
  clearAllComposers({ forgetAccount = false }: { forgetAccount?: boolean } = {}) {
    if (this.saveTimeout !== null) this.persistNow();
    if (forgetAccount) this.username = null;
    if (this.state.activeComposers.length === 0) return;
    this.state = { ...this.state, activeComposers: [] };
    this.notify();
  }

  /**
   * Saves every dirty composer, closing each one the server stored, and
   * throws a {@link DraftFlushError} when any could not be stored.
   *
   * The only caller is sign-out. This used to empty every composer whatever
   * the saves answered, and sign-out then deleted the drafts key outright, so
   * a draft that failed to reach the server (offline, a 500, a full mailbox)
   * was destroyed from the screen and from localStorage at once, and the
   * login screen could only report it lost. A composer still sending in its
   * undo window, or still uploading, was "saved" without what made it so.
   *
   * Now a composer that cannot be stored stays open, and so does its copy on
   * disk: one sending, saving, closing behind an upload, or still uploading,
   * and one whose save failed or that was edited while its save was out. The
   * rest still go, one at a time, because the idle sign-out goes ahead
   * whatever this answers, and every draft that can reach the server should.
   * The error carries the hook that keeps the copy through the sign-out.
   */
  async saveAllDirtyDrafts(): Promise<void> {
    // Decided afresh by each sign-out, never inherited from one that did not
    // happen.
    this.keepDraftsOnSignOut = false;
    const username = this.username;
    let failed = false;
    try {
      for (const id of this.state.activeComposers.map(c => c.id)) {
        // Signed out, or someone else signed in, during a save: nothing here
        // is this flush's to store any more.
        if (this.username !== username) throw new DraftFlushError();
        const composer = this.getComposer(id);
        if (!composer) continue;
        // Keep the local draft until the sender can be stored with it.
        if (incompleteSender(composer)) {
          failed = true;
          continue;
        }
        if (composer.isSending || composer.isSaving || composer.closing || composer.attachments?.some(a => a.uploading || a.missing)) {
          // Missing placeholders exist only here and in localStorage, never
          // in the saved MIME draft. Even a clean autosaved composer must
          // retain them until the user adds the files again or removes them.
          failed = true;
          continue;
        }
        // Only what was touched: an opened but unanswered reply is not filed
        // as a draft, and a draft already saved is on the server.
        if (!composer.dirty) {
          this.closeComposer(id);
          continue;
        }
        const hasRecipient = (composer.to?.length || 0) > 0 || (composer.cc?.length || 0) > 0 || (composer.bcc?.length || 0) > 0;
        const textIsJustInitial = composer.text?.trim() === composer.initialText?.trim();
        const hasContent = !textIsJustInitial || (composer.subject?.trim().length || 0) > 0;
        // Nothing to save only in a message never stored: a stored draft
        // emptied to blank is saved, as its window saves it, or Drafts keeps
        // what the user took out.
        if (!composer.draftUid && !hasRecipient && !hasContent && !composer.attachments?.some(a => !a.signatureImage)) {
          this.closeComposer(id);
          continue;
        }

        const contentKey = draftContentKey(composer);
        this.updateComposer(id, { isSaving: true });
        try {
          let saved: Awaited<ReturnType<typeof messageOperations.saveDraft>>;
          let form = this.draftForm(composer);
          let enclosed: Map<any, EnclosedFile> | undefined;
          try {
            // Nothing is asked of a user who is leaving, or has left.
            ({ form, enclosed } = await prepareDraft(form, composer, { ask: false }));
            if (this.username !== username) throw new DraftFlushError();
            saved = await messageOperations.saveDraft(form, username);
          } catch (error) {
            if (error instanceof DraftRefusedError) {
              failed = true;
              continue;
            }
            if (!(error instanceof MissingUploadsError)) throw error;
            // Kept open, listing those files as ones to add again, so the
            // window's next save stores the rest without them.
            const gone = new Set(error.uuids);
            const current = this.getComposer(id);
            if (current) {
              this.updateComposer(id, recoverUploads(current,
                (current.attachments || []).map(a => (a.uuid && gone.has(a.uuid) ? uploadGone(a) : a))));
            }
            saved = null;
          }
          if (this.username !== username) throw new DraftFlushError();
          if (!saved) {
            failed = true;
            continue;
          }
          releaseOmittedUploads(composer, form);
          const current = this.getComposer(id);
          if (current && draftContentKey(current) !== contentKey) {
            // Stored, but not as it is now: record the stored draft, so the
            // next save replaces it, without marking the newer edit clean.
            let attachments = enclosed
              ? enclosedAfterSave(current.attachments || [], composer.attachments || [], enclosed)
              : saved.attachments
                ? reconcileSavedAttachments(current.attachments || [], composer.attachments || [], saved.attachments)
                : current.attachments;
            // Nor the quote's images the save left out: see keptAfterSave.
            if (attachments) attachments = keptAfterSave(attachments, composer);
            const quoteSource = quoteSourceAfterSave(composer, saved);
            this.updateComposer(id, {
              draftUid: saved.uid,
              draftMailbox: saved.mailbox,
              ...(attachments !== current.attachments && { attachments }),
              ...(quoteSource && { quoteSource }),
              ...discardedInlineAfterSave(current, composer, enclosed ? {} : saved),
            });
            failed = true;
            continue;
          }
          this.closeComposer(id);
        } finally {
          if (this.getComposer(id)) this.updateComposer(id, { isSaving: false });
        }
      }
      if (failed || this.state.activeComposers.length > 0) throw new DraftFlushError();
    } catch (error) {
      if (!(error instanceof DraftFlushError)) Logger.error('Failed to save drafts before signing out', error);
      this.saveDrafts();
      // The keep hook only while the account the flush began for is still
      // the one signed in: armed for another, it would spare the wrong
      // account's drafts.
      throw new DraftFlushError(this.username === username && username !== null
        ? () => this.retainDraftsForSignOut(username)
        : undefined);
    }
  }

  /**
   * The keep hook a failed flush hands its caller. Writes the composers as
   * they are now, since the user may have edited one between the failure and
   * a confirmed sign-out and `handleSessionCleared` cancels the debounced
   * writer, and marks the coming `session-cleared` as one that leaves them.
   */
  private retainDraftsForSignOut(username: string): void {
    if (this.username !== username) return;
    if (this.saveTimeout !== null) {
      window.clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    this.saveDrafts();
    this.keepDraftsOnSignOut = true;
  }

  /** A composer as the form a draft save posts. */
  private draftForm(composer: ComposerInstance): FormData {
    const formData = new FormData();
    // Same correction as the composer defaults above: `bccMyself`,
    // `loginUsername` and `replyTo` all live in the per-user record, never
    // in `alps_settings`, so "BCC myself" and a custom Reply-To silently
    // did nothing on every message sent.
    const sendSettings = readUserSettings(this.username);

    appendSenderFields(formData, composer, sendSettings);
    formData.append('to', recipientField(composer.to));
    formData.append('cc', recipientField(composer.cc));
    formData.append('bcc', recipientField(bccRecipients(composer, sendSettings)));
    formData.append('subject', (composer.subject || '').trim());
    formData.append('text', composer.text || '');
    if (composer.html && composer.format === 'html') {
      formData.append('html', composer.html);
    }
    formData.append('save_as_draft', '1');

    appendAttachmentFields(formData, composer);
    if (composer.draftMailbox) formData.append('draft_mailbox', composer.draftMailbox);
    if (composer.draftUid) formData.append('draft_uid', composer.draftUid);
    appendReplyFields(formData, composer);
    return formData;
  }

  private rankComposers(composers: ComposerInstance[], topId?: string): ComposerInstance[] {
    const order = [...composers].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
    const orderedIds = topId ? [...order.filter(c => c.id !== topId), ...order.filter(c => c.id === topId)] : order;
    const zById = new Map(orderedIds.map((c, index) => [c.id, 1000 + index]));
    return composers.map(c => {
      const zIndex = zById.get(c.id)!;
      return c.zIndex === zIndex ? c : { ...c, zIndex };
    });
  }

  bringComposerToFront(id: string) {
    const target = this.getComposer(id);
    if (!target) return;
    const topZ = 1000 + this.state.activeComposers.length - 1;
    const targetZ = target.zIndex ?? 0;
    const alreadyOnTop = targetZ >= 1000 && targetZ <= topZ &&
      this.state.activeComposers.every(c => c.id === id || (c.zIndex ?? 0) < targetZ);
    if (alreadyOnTop) return;

    this.state = { ...this.state, activeComposers: this.rankComposers(this.state.activeComposers, id) };
    this.debouncedSaveDrafts();
    this.notify();
  }
}

export const composeContext = createContext<ComposeStore>('compose-store');
