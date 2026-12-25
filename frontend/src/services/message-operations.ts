import { messageSync } from './message-sync';
import { fetchWithTimeout } from '../utils/fetch-utils';
import { FLAG_SEEN } from '../utils/flags';
import { encodeMailboxPath } from '../utils/folders';
import { Logger } from '../utils/logger';
import { writtenAddress } from '../utils/address-display';

/**
 * The largest UID list a single request may carry.
 *
 * Matches `maxFlagUIDs` in `plugins/base/routes.go`, which now refuses a larger
 * one with 413 rather than handing the IMAP session a STORE it may not survive.
 * Every ordinary selection is well under this, so the common case is still one
 * round trip; only a select-everything gesture is split.
 *
 * Sequential on purpose: an IMAP session is single-threaded, so parallel chunks
 * would only queue — and a sequential failure leaves a clean prefix (chunks
 * before it committed, nothing after), which the callers rely on to decide
 * whether to re-sync.
 */
export const BATCH_MAX_UIDS = 500;

function chunkUids(uids: string[]): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < uids.length; i += BATCH_MAX_UIDS) {
    chunks.push(uids.slice(i, i + BATCH_MAX_UIDS));
  }
  return chunks;
}

/** A body that may not be JSON — a proxy's HTML 502 page, an empty 413 — read
 * without letting the parse failure replace the status we actually care about.
 * `await res.json()` on an error path used to throw a SyntaxError that the
 * caller then surfaced as "Unexpected token '<'" in place of the real problem. */
async function readErrorBody(res: Response): Promise<Record<string, any>> {
  try {
    return (await res.json()) ?? {};
  } catch {
    return {};
  }
}

/** The session no longer belongs to the composer. No mail work was done. */
export class ComposeAccountChangedError extends Error {
  constructor() {
    super('account_changed');
    this.name = 'ComposeAccountChangedError';
  }
}

function postMessageForm(form: FormData, account: string | null) {
  // A message sent encrypted has its files in it, several megabytes to send
  // before the server can answer: it gets a second more for each megabit.
  let size = 0;
  for (const value of form.values()) size += typeof value === 'string' ? value.length : value.size;
  // Keep the login out of the MIME fields and independent of a presend
  // hook that builds a replacement form. Header values must be ASCII.
  return fetchWithTimeout('/messages', {
    method: 'POST',
    headers: { 'X-Alps-Account': encodeURIComponent(account ?? '') },
    body: form,
  }, 25_000 + Math.round(size / 125));
}

/** A complete message refused by the server's delivery or draft size limit. */
export class MessageTooLargeError extends Error {
  constructor() {
    super('message_too_large');
    this.name = 'MessageTooLargeError';
  }
}

function messageSizeRefused(response: Response, body: Record<string, any>): boolean {
  return response.status === 413 || body.code === 'message_too_large' || body.error === 'message_too_large';
}

/**
 * A draft save or a send the server refused because it no longer holds some
 * of the uploads the request named: the session they were uploaded in has
 * ended, or the server let them go. Nothing was stored or sent, and the other
 * uploads are still there, so the request can go again without these.
 */
export class MissingUploadsError extends Error {
  readonly uuids: string[];

  constructor(uuids: string[]) {
    super(`unable to retrieve message attachment ${uuids.join(', ')}`);
    this.name = 'MissingUploadsError';
    this.uuids = uuids;
  }
}

/**
 * A send refused for its From: an address that is not one of the user's (see
 * utils/identities), or one the mail server will not let them send as.
 * Nothing was sent, and the message can go from another address.
 */
export class SenderNotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SenderNotAllowedError';
  }
}

/** The refusal of a request that named uploads the server does not hold, if
 * this answer is one. */
function missingUploads(res: Response, body: Record<string, any>): MissingUploadsError | null {
  const ids = body.missing_attachments;
  if (res.status !== 409 || !Array.isArray(ids) || ids.length === 0) return null;
  return new MissingUploadsError(ids.map(String));
}

/**
 * NOT an EventTarget.
 *
 * It extended one and dispatched `auth-error` on itself beside every
 * `window.dispatchEvent` of the same name — and nothing has ever called
 * `addEventListener` on this service. Only `messageSync` has real
 * subscribers. The window dispatch is what app-root actually hears, so the
 * self-dispatches were inert and the base class was there to support them.
 */
export class MessageOperationsService {
  /** True when the response was a 401; also announces it. Every verb in this
   * file repeated these four lines. */
  private isAuthError(res: Response): boolean {
    if (res.status !== 401) return false;
    window.dispatchEvent(new CustomEvent('auth-error'));
    return true;
  }

  /**
   * Sets or toggles a flag on specified messages.
   * action: 'add', 'remove', or 'set'
   *
   * Returns a reason rather than a bare boolean, because the backend can now
   * refuse a keyword it does not support (`unsupported_flags`) — and it used to
   * answer 200 OK for exactly that case, so the UI painted a tag the server
   * never stored and the next sync took it back with no error in between.
   */
  async setFlag(mailbox: string, uids: string[], flags: string[], action: 'add' | 'remove' | 'set'): Promise<FlagResult> {
    if (!uids || uids.length === 0) return { ok: false, reason: 'empty' };
    let applied = 0;
    try {
      for (const chunk of chunkUids(uids)) {
        const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/flag`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uids: chunk,
            flags,
            action
          })
        });
        if (this.isAuthError(res)) return { ok: false, reason: 'auth', applied };
        if (!res.ok) {
          const body = await readErrorBody(res);
          const reason = body.error === 'unsupported_flags' ? 'unsupported' : 'failed';
          Logger.error('Failed to set flag', res.status, body);
          return { ok: false, reason, applied, rejected: body.rejected };
        }
        applied += chunk.length;
      }
      return { ok: true, applied };
    } catch (err) {
      Logger.error('Failed to set flag', err);
      return { ok: false, reason: 'failed', applied };
    } finally {
      // The sidebar's unread count follows what was written, the part of a
      // refused write that was made too. `set` replaces every flag, \Seen
      // among them.
      if (applied > 0 && (action === 'set' || flags.some((flag) => flag.toLowerCase() === FLAG_SEEN.toLowerCase()))) {
        messageSync.unreadChanged(mailbox);
      }
    }
  }


  /**
   * The messages of a folder an action is about when the user asked for all of
   * them — the list's "select all in this folder" — rather than for the rows
   * they checked: the listing's own query, and the rows they then unchecked.
   *
   * The folder is not sent as a list of UIDs. The client holds one page of it,
   * a page goes stale while it is read, and a folder can hold more messages
   * than a request can carry; the server searches it and acts on the answer.
   */
  private matchingBody(scope: MatchingScope, rest: Record<string, unknown> = {}): string {
    return JSON.stringify({ all: true, query: scope.query || '', except: scope.except ?? [], ...rest });
  }

  /** How many messages the server says it wrote, or 0 when it did not say. */
  private countOf(body: Record<string, any>): number {
    return typeof body.count === 'number' ? body.count : 0;
  }

  /** As {@link setFlag}, for every message the folder holds that matches. */
  async setFlagMatching(mailbox: string, scope: MatchingScope, flags: string[], action: 'add' | 'remove' | 'set'): Promise<FlagResult> {
    try {
      const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/flag`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: this.matchingBody(scope, { flags, action }),
      });
      if (this.isAuthError(res)) return { ok: false, reason: 'auth' };
      const body = await readErrorBody(res);
      if (!res.ok) {
        const reason = body.error === 'unsupported_flags' ? 'unsupported' : 'failed';
        Logger.error('Failed to set a flag on a folder', res.status, body);
        return { ok: false, reason, rejected: body.rejected };
      }
      messageSync.sync();
      return { ok: true, applied: this.countOf(body) };
    } catch (err) {
      Logger.error('Failed to set a flag on a folder', err);
      return { ok: false, reason: 'failed' };
    }
  }

  /** As {@link moveMessages}, for every message the folder holds that matches. */
  async moveMatching(mailbox: string, scope: MatchingScope, to: string): Promise<MoveResult> {
    return this.fileMatching('move', mailbox, scope, to);
  }

  /** As {@link copyMessages}, for every message the folder holds that matches. */
  async copyMatching(mailbox: string, scope: MatchingScope, to: string): Promise<MoveResult> {
    return this.fileMatching('copy', mailbox, scope, to);
  }

  private async fileMatching(verb: 'move' | 'copy', mailbox: string, scope: MatchingScope, to: string): Promise<MoveResult> {
    try {
      const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/${verb}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: this.matchingBody(scope, { to }),
      });
      if (this.isAuthError(res)) return { success: false, reason: 'auth' };
      const body = await readErrorBody(res);
      if (!res.ok) {
        Logger.error(`Failed to ${verb} a folder's messages`, res.status, body);
        return { success: false, reason: 'failed' };
      }
      messageSync.sync();
      // Past a few thousand messages the server sends no new UIDs — see
      // `maxReportedMapping` — and the move is then reported without an Undo.
      return { success: true, uidMapping: body.uidMapping ?? {}, count: this.countOf(body) };
    } catch (err) {
      Logger.error(`Failed to ${verb} a folder's messages`, err);
      return { success: false, reason: 'failed' };
    }
  }

  /** As {@link deleteMessagesResult}, for every message the folder holds that matches. */
  async deleteMatchingResult(mailbox: string, scope: MatchingScope): Promise<DeleteResult> {
    try {
      const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: this.matchingBody(scope),
      });
      if (this.isAuthError(res)) return { ok: false, reason: 'auth' };
      const body = await readErrorBody(res);
      if (!res.ok) {
        Logger.error("Failed to delete a folder's messages", res.status, body);
        return { ok: false, reason: 'failed' };
      }
      messageSync.sync();
      return { ok: true, count: this.countOf(body) };
    } catch (err) {
      Logger.error("Failed to delete a folder's messages", err);
      return { ok: false, reason: 'failed' };
    }
  }

  /**
   * Marks a message as read by adding the \Seen flag.
   */
  async markAsRead(mailbox: string, message: any): Promise<any> {
    const uid = message?.UID;
    if (!uid) return message;
    
    // Don't do anything if it's already read
    if (message.Flags?.includes(FLAG_SEEN)) {
      return message;
    }
    
    const { ok: success } = await this.setFlag(mailbox, [String(uid)], [FLAG_SEEN], 'add');
    if (success) {
      const newMsg = { ...message };
      newMsg.Flags = [...(newMsg.Flags || []), FLAG_SEEN];
      return newMsg;
    }
    return message;
  }







  /**
   * Permanently deletes multiple messages.
   */
  async deleteMessagesResult(mailbox: string, uids: string[]): Promise<DeleteResult> {
    if (!uids || uids.length === 0) return { ok: false, reason: 'empty' };
    let deleted = 0;
    try {
      for (const chunk of chunkUids(uids)) {
        const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uids: chunk })
        });
        if (this.isAuthError(res)) return { ok: false, reason: 'auth' };
        if (!res.ok) {
          Logger.error('Failed to delete messages', res.status, await readErrorBody(res));
          // A mid-walk failure follows chunks that ALREADY committed, so the
          // list on screen is wrong either way and has to be re-read. In full,
          // here and on the other failures below: what the refused or
          // abandoned request did is unknown, and the server dropped nothing
          // for it.
          if (deleted > 0) messageSync.sync({ refresh: true });
          return { ok: false, reason: 'failed' };
        }
        deleted += chunk.length;
      }
      messageSync.sync();
      return { ok: true };
    } catch (err) {
      Logger.error('Failed to delete messages', err);
      if (deleted > 0) messageSync.sync({ refresh: true });
      return { ok: false, reason: 'failed' };
    }
  }

  /**
   * The boolean form, which every existing caller reads — deliberately NOT
   * widened to an object. `if (await deleteMessages(...))` is how four call
   * sites branch, and an object is always truthy: widening this would have made
   * every failed delete read as a success, with no type error anywhere (review
   * doc, recurring pattern #6). A caller that needs to know WHY a delete failed
   * — to stay quiet on an expired session — uses deleteMessagesResult instead.
   */
  async deleteMessages(mailbox: string, uids: string[]): Promise<boolean> {
    return (await this.deleteMessagesResult(mailbox, uids)).ok;
  }

  /**
   * Moves multiple messages to another mailbox.
   */
  async moveMessages(mailbox: string, uids: string[], to: string): Promise<MoveResult> {
    if (!uids || uids.length === 0) return { success: false, reason: 'empty' };
    let moved = 0;
    const uidMapping: Record<string, string> = {};
    try {
      for (const chunk of chunkUids(uids)) {
        const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/move`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uids: chunk, to })
        });
        if (this.isAuthError(res)) return { success: false, reason: 'auth' };
        if (!res.ok) {
          Logger.error('Failed to move messages', res.status, await readErrorBody(res));
          if (moved > 0) messageSync.sync({ refresh: true });
          return { success: false, reason: 'failed' };
        }
        // Read the body BEFORE the sync. The sync used to be kicked off first,
        // which put a fetch in flight against the mailbox we were still parsing
        // the move's answer out of, for no benefit.
        const data = await readErrorBody(res);
        Object.assign(uidMapping, data.uidMapping ?? {});
        moved += chunk.length;
      }
      messageSync.sync();
      return { success: true, uidMapping };
    } catch (err) {
      Logger.error('Failed to move messages', err);
      if (moved > 0) messageSync.sync({ refresh: true });
      return { success: false, reason: 'failed' };
    }
  }

  /**
   * Copies multiple messages to another mailbox.
   */
  async copyMessages(mailbox: string, uids: string[], to: string): Promise<MoveResult> {
    if (!uids || uids.length === 0) return { success: false, reason: 'empty' };
    let copied = 0;
    try {
      for (const chunk of chunkUids(uids)) {
        const res = await fetchWithTimeout(`/mailboxes/${encodeMailboxPath(mailbox)}/messages/copy`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uids: chunk, to })
        });
        if (this.isAuthError(res)) return { success: false, reason: 'auth' };
        if (!res.ok) {
          Logger.error('Failed to copy messages', res.status, await readErrorBody(res));
          if (copied > 0) messageSync.sync({ refresh: true });
          return { success: false, reason: 'failed' };
        }
        copied += chunk.length;
      }
      messageSync.sync();
      return { success: true };
    } catch (err) {
      Logger.error('Failed to copy messages', err);
      if (copied > 0) messageSync.sync({ refresh: true });
      return { success: false, reason: 'failed' };
    }
  }

  /**
   * Marks multiple messages as read.
   */
  async markMessagesAsRead(mailbox: string, uids: string[]): Promise<boolean> {
    if (!uids || uids.length === 0) return false;
    const { ok } = await this.setFlag(mailbox, uids, [FLAG_SEEN], 'add');
    return ok;
  }

  /**
   * Marks multiple messages as unread.
   */
  async markMessagesAsUnread(mailbox: string, uids: string[]): Promise<boolean> {
    if (!uids || uids.length === 0) return false;
    const { ok } = await this.setFlag(mailbox, uids, [FLAG_SEEN], 'remove');
    return ok;
  }

  /**
   * Saves a composer instance as a draft on the server.
   *
   * Answers null for a draft that was not saved, and throws a
   * {@link MissingUploadsError} for one refused over uploads the server no
   * longer holds, which the caller can save again without them.
   */
  async saveDraft(formData: FormData, account: string | null): Promise<{ uid: string; mailbox: string; size?: number; attachments?: any[]; bcc?: string[]; structure?: unknown } | null> {
    try {
      const res = await postMessageForm(formData, account);
      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent('auth-error'));
        return null;
      }
      if (res.ok) {
        const data = await res.json();
        return {
          uid: data.draft_uid, mailbox: data.draft_mailbox, size: data.draft_size, attachments: data.attachments,
          // The stored draft's structure, which a composer editing the draft
          // shows its quote's images from. Absent on older servers.
          ...(data.draft_structure ? { structure: data.draft_structure } : {}),
          // Absent on older servers. An explicit empty list means Bcc was
          // empty or unreadable and was stored without recipients.
          ...(Array.isArray(data.draft_bcc) ? {
            bcc: data.draft_bcc.map((a: { Name: string; Address: string }) => writtenAddress(a.Name, a.Address)),
          } : {}),
        };
      }
      const body = await readErrorBody(res);
      if (res.status === 409 && body.code === 'account_changed') throw new ComposeAccountChangedError();
      if (messageSizeRefused(res, body)) throw new MessageTooLargeError();
      const missing = missingUploads(res, body);
      if (missing) throw missing;
      Logger.error('Failed to save draft:', res.status, body);
      return null;
    } catch (err) {
      if (err instanceof ComposeAccountChangedError || err instanceof MissingUploadsError || err instanceof MessageTooLargeError) throw err;
      Logger.error('Failed to save draft:', err);
      return null;
    }
  }

  /**
   * Sends a composer instance message.
   */
  async sendDraft(formData: FormData, account: string | null): Promise<boolean | { sent: true; warning: string; draftRemoved: boolean }> {
    try {
      const res = await postMessageForm(formData, account);
      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent('auth-error'));
        return false;
      }
      if (res.ok) {
        const result = await res.json().catch(() => ({}));
        const notices: Record<string, string> = {
          not_filed_in_sent: 'composer.sentNotFiled',
          draft_not_removed: 'composer.sentDraftNotRemoved',
          not_filed_in_sent_and_draft_not_removed: 'composer.sentNotFiledDraftKept',
        };
        const notice = notices[result.warning];
        if (notice) window.dispatchEvent(new CustomEvent('show-toast', {
          detail: { i18nKey: notice, type: 'warning', duration: 0 },
        }));
        messageSync.sync();
        if (notice) return { sent: true, warning: result.warning, draftRemoved: result.warning === 'not_filed_in_sent' };
        return true;
      }
      // Guarded: `await res.json()` on a proxy's HTML 502 threw a SyntaxError
      // that the catch below rethrew, so the user was shown "Unexpected token
      // '<'" in place of whatever actually went wrong.
      const body = await readErrorBody(res);
      if (res.status === 409 && body.code === 'account_changed') throw new ComposeAccountChangedError();
      if (messageSizeRefused(res, body)) throw new MessageTooLargeError();
      if (res.status === 403 && body.code === 'sender_not_allowed') throw new SenderNotAllowedError(body.error || 'sender not allowed');
      throw missingUploads(res, body) || new Error(body.error || `Failed to send message (${res.status})`);
    } catch (err: any) {
      if (!(err instanceof ComposeAccountChangedError)) Logger.error('Failed to send message:', err);
      throw err;
    }
  }
}

/**
 * What a flag write did.
 *
 * `applied` counts the UIDs in chunks that committed before a failure, so a
 * caller can tell a refusal that changed nothing from one that changed most of
 * a large selection — the distinction a bare `false` threw away.
 */
export interface FlagResult {
  ok: boolean;
  /** Why it failed. `unsupported` is the server refusing the keyword itself, so
   * retrying cannot help and the optimistic paint has to be reverted. */
  reason?: 'empty' | 'auth' | 'unsupported' | 'failed';
  applied?: number;
  /** The keywords the server would not store, when it said so. */
  rejected?: string[];
}

/** A move, and why it did not happen. `reason` is additive: `success` means
 * exactly what it always did, so existing `if (result.success)` callers are
 * unaffected. `auth` matters because isAuthError has already sent the user to
 * the login screen — a failure toast then would flash over it. */
export interface MoveResult {
  success: boolean;
  uidMapping?: Record<string, string>;
  reason?: 'empty' | 'auth' | 'failed';
  /** How many messages the server filed, when it was asked for a whole folder. */
  count?: number;
}

/** A whole folder's worth of messages, as an action names them. */
export interface MatchingScope {
  /** The listing's query: what the user is looking at. Empty is the whole folder. */
  query: string;
  /** The UIDs of the rows they unchecked afterwards. */
  except: string[];
}

/** As MoveResult, for deletes — shaped like FlagResult above. */
export interface DeleteResult {
  ok: boolean;
  reason?: 'empty' | 'auth' | 'failed';
  /** How many messages the server deleted, when it was asked for a whole folder. */
  count?: number;
}

export const messageOperations = new MessageOperationsService();
