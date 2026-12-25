/**
 * The message verbs: flag, delete, move, copy, save and send.
 *
 * Each reports what actually happened — including how much of a large
 * selection committed before a refusal — because the callers decide from it
 * whether to revert an optimistic paint, stay quiet on an expired session, or
 * re-read a list that is now wrong.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BATCH_MAX_UIDS, MessageOperationsService, MissingUploadsError } from '../src/services/message-operations';
import { messageSync } from '../src/services/message-sync';

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const htmlPage = (status: number) => new Response('<html>Bad gateway</html>', { status, headers: { 'Content-Type': 'text/html' } });
const uids = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

const ops = new MessageOperationsService();
let fetchMock: ReturnType<typeof vi.fn>;
let sync: ReturnType<typeof vi.spyOn>;
let authErrors: Event[];
const onAuth = (e: Event) => authErrors.push(e);

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  sync = vi.spyOn(messageSync, 'sync').mockImplementation(() => {});
  // What a read write asks of the sidebar's counts is read-counts.test.ts's.
  vi.spyOn(messageSync, 'unreadChanged').mockImplementation(() => {});
  authErrors = [];
  window.addEventListener('auth-error', onAuth);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  window.removeEventListener('auth-error', onAuth);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('setFlag', () => {
  it('writes in chunks no larger than the server accepts, in order', async () => {
    fetchMock.mockImplementation(async () => json(200, { ok: 'true' }));
    const result = await ops.setFlag('INBOX', uids(BATCH_MAX_UIDS * 2 + 1), ['\\Seen'], 'add');
    expect(result).toEqual({ ok: true, applied: BATCH_MAX_UIDS * 2 + 1 });
    expect(fetchMock.mock.calls.map((c) => bodyOf(c).uids.length)).toEqual([BATCH_MAX_UIDS, BATCH_MAX_UIDS, 1]);
    expect(fetchMock.mock.calls[0][0]).toBe('/mailboxes/INBOX/messages/flag');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT' });
    expect(bodyOf(fetchMock.mock.calls[0])).toMatchObject({ flags: ['\\Seen'], action: 'add' });
  });

  it('addresses a mailbox whose name contains a slash as one path segment', async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    await ops.setFlag('[Gmail]/All Mail', ['1'], ['\\Flagged'], 'add');
    expect(fetchMock.mock.calls[0][0]).toBe('/mailboxes/%255BGmail%255D%252FAll%2520Mail/messages/flag');
  });

  it('stops at a refusal and says how much had already committed', async () => {
    fetchMock.mockResolvedValueOnce(json(200, {})).mockResolvedValueOnce(json(500, { error: 'server_error' }));
    const result = await ops.setFlag('INBOX', uids(BATCH_MAX_UIDS * 3), ['\\Seen'], 'add');
    expect(result).toMatchObject({ ok: false, reason: 'failed', applied: BATCH_MAX_UIDS });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tells a refused keyword apart from a failure, naming it', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'unsupported_flags', rejected: ['receipts'] }));
    expect(await ops.setFlag('INBOX', ['1'], ['receipts'], 'add')).toMatchObject({ ok: false, reason: 'unsupported', rejected: ['receipts'] });
  });

  it('reports an expired session as such', async () => {
    fetchMock.mockResolvedValue(json(401));
    expect(await ops.setFlag('INBOX', ['1'], ['\\Seen'], 'add')).toMatchObject({ ok: false, reason: 'auth' });
    expect(authErrors.length).toBeGreaterThan(0);
  });

  it('survives an error page that is not JSON, and a dropped connection', async () => {
    fetchMock.mockResolvedValueOnce(htmlPage(502));
    expect(await ops.setFlag('INBOX', ['1'], ['\\Seen'], 'add')).toMatchObject({ ok: false, reason: 'failed' });
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await ops.setFlag('INBOX', ['1'], ['\\Seen'], 'add')).toMatchObject({ ok: false, reason: 'failed' });
  });

  it('sends nothing for an empty selection', async () => {
    expect(await ops.setFlag('INBOX', [], ['\\Seen'], 'add')).toEqual({ ok: false, reason: 'empty' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('read state', () => {
  it('returns a new, read message only when the write succeeded', async () => {
    const message = { UID: 5, Flags: ['\\Flagged'] };
    fetchMock.mockResolvedValueOnce(json(200, {}));
    const read = await ops.markAsRead('INBOX', message);
    expect(read).not.toBe(message);
    expect(read.Flags).toEqual(['\\Flagged', '\\Seen']);
    expect(message.Flags).toEqual(['\\Flagged']);

    fetchMock.mockResolvedValueOnce(json(500, {}));
    expect(await ops.markAsRead('INBOX', message)).toBe(message);
  });

  it('does not write for a message already read, or one without a UID', async () => {
    const seen = { UID: 5, Flags: ['\\Seen'] };
    expect(await ops.markAsRead('INBOX', seen)).toBe(seen);
    expect(await ops.markAsRead('INBOX', {})).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('marks many read or unread with the right action', async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    expect(await ops.markMessagesAsRead('INBOX', ['1', '2'])).toBe(true);
    expect(await ops.markMessagesAsUnread('INBOX', ['1'])).toBe(true);
    expect(fetchMock.mock.calls.map((c) => bodyOf(c).action)).toEqual(['add', 'remove']);
    expect(await ops.markMessagesAsRead('INBOX', [])).toBe(false);
  });
});

describe('deleting', () => {
  it('deletes in chunks and re-reads the list once', async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    expect(await ops.deleteMessagesResult('Trash', uids(BATCH_MAX_UIDS + 1))).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
    expect(sync).toHaveBeenCalledTimes(1);
    // Not a refresh: the server dropped what the delete changed.
    expect(sync).toHaveBeenCalledWith();
  });

  it('re-reads after a refusal only if an earlier chunk had committed', async () => {
    fetchMock.mockResolvedValueOnce(json(500, {}));
    expect(await ops.deleteMessagesResult('Trash', uids(3))).toEqual({ ok: false, reason: 'failed' });
    expect(sync).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(json(200, {})).mockResolvedValueOnce(json(500, {}));
    await ops.deleteMessagesResult('Trash', uids(BATCH_MAX_UIDS + 1));
    expect(sync).toHaveBeenCalledTimes(1);
    // A refresh: what the refused chunk did is unknown, and the server
    // dropped nothing for it.
    expect(sync).toHaveBeenCalledWith({ refresh: true });
  });

  it('keeps the boolean form a boolean, so a failure can never read as truthy', async () => {
    fetchMock.mockResolvedValueOnce(json(500, {})).mockResolvedValueOnce(json(401));
    expect(await ops.deleteMessages('Trash', ['1'])).toBe(false);
    expect(await ops.deleteMessagesResult('Trash', ['1'])).toEqual({ ok: false, reason: 'auth' });
  });
});

describe('moving and copying', () => {
  it('merges the UID mapping from every chunk, then re-reads once', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { uidMapping: { '1': '10' } }))
      .mockResolvedValueOnce(json(200, { uidMapping: { [String(BATCH_MAX_UIDS + 1)]: '20' } }));
    const result = await ops.moveMessages('INBOX', uids(BATCH_MAX_UIDS + 1), 'Archive');
    expect(result).toEqual({ success: true, uidMapping: { '1': '10', [String(BATCH_MAX_UIDS + 1)]: '20' } });
    expect(bodyOf(fetchMock.mock.calls[0]).to).toBe('Archive');
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('treats a successful move with no JSON body as a success', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 200 }));
    expect(await ops.moveMessages('INBOX', ['1'], 'Archive')).toEqual({ success: true, uidMapping: {} });
  });

  it('reports why a move or a copy did not happen', async () => {
    fetchMock.mockResolvedValueOnce(json(401));
    expect(await ops.moveMessages('INBOX', ['1'], 'Archive')).toEqual({ success: false, reason: 'auth' });
    fetchMock.mockResolvedValueOnce(json(500, {}));
    expect(await ops.copyMessages('INBOX', ['1'], 'Archive')).toEqual({ success: false, reason: 'failed' });
    expect(await ops.copyMessages('INBOX', [], 'Archive')).toEqual({ success: false, reason: 'empty' });
  });
});

describe('saving and sending', () => {
  it('reads the saved draft\'s location back', async () => {
    fetchMock.mockResolvedValue(json(200, { draft_uid: '7', draft_mailbox: 'Drafts', draft_size: 12, attachments: [] }));
    const form = new FormData();
    expect(await ops.saveDraft(form, 'ada@example.com')).toEqual({ uid: '7', mailbox: 'Drafts', size: 12, attachments: [] });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST', body: form });
  });

  it('reads the stored Bcc back as pills, preserving names and an explicitly empty field', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { draft_uid: '7', draft_mailbox: 'Drafts', draft_bcc: [
      { Name: 'Hopper, Grace', Address: 'grace@example.com' },
      { Name: 'Chloé', Address: 'chloe@example.com' },
      { Name: '', Address: '"a;b"@example.com' },
    ] }));
    expect(await ops.saveDraft(new FormData(), 'ada@example.com')).toMatchObject({
      bcc: ['"Hopper, Grace" <grace@example.com>', 'Chloé <chloe@example.com>', '"a;b"@example.com'],
    });
    fetchMock.mockResolvedValueOnce(json(200, { draft_uid: '8', draft_mailbox: 'Drafts', draft_bcc: [] }));
    expect(await ops.saveDraft(new FormData(), 'ada@example.com')).toMatchObject({ bcc: [] });
  });

  it("reads the saved draft's structure back, which a composer shows its quote's images from", async () => {
    const structure = { Children: [{ Type: 'text', Subtype: 'html' }, { ID: '<chart@remote.test>' }] };
    fetchMock.mockResolvedValueOnce(json(200, { draft_uid: '7', draft_mailbox: 'Drafts', draft_structure: structure }));
    expect(await ops.saveDraft(new FormData(), 'ada@example.com')).toMatchObject({ uid: '7', structure });
  });

  it('answers null for a draft that was not saved, for whatever reason', async () => {
    fetchMock.mockResolvedValueOnce(json(401)).mockResolvedValueOnce(json(500, {})).mockRejectedValueOnce(new TypeError('offline'));
    expect(await ops.saveDraft(new FormData(), 'ada@example.com')).toBeNull();
    expect(await ops.saveDraft(new FormData(), 'ada@example.com')).toBeNull();
    expect(await ops.saveDraft(new FormData(), 'ada@example.com')).toBeNull();
  });

  it('names the uploads the server no longer holds, so a save or a send can go again without them', async () => {
    const refusal = () => json(409, { error: 'unable to retrieve message attachment u1', missing_attachments: ['u1'] });
    fetchMock.mockResolvedValueOnce(refusal()).mockResolvedValueOnce(refusal());
    await expect(ops.saveDraft(new FormData(), 'ada@example.com')).rejects.toMatchObject({ name: 'MissingUploadsError', uuids: ['u1'] });
    await expect(ops.sendDraft(new FormData(), 'ada@example.com')).rejects.toBeInstanceOf(MissingUploadsError);
    // A 409 that names none is an ordinary refusal.
    fetchMock.mockResolvedValueOnce(json(409, { error: 'conflict' }));
    expect(await ops.saveDraft(new FormData(), 'ada@example.com')).toBeNull();
  });

  it('re-reads the list after a send', async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    expect(await ops.sendDraft(new FormData(), 'ada@example.com')).toBe(true);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('reports filing warnings for a delivered message without inviting a resend', async () => {
    const notices: CustomEvent[] = [];
    const receive = (e: Event) => notices.push(e as CustomEvent);
    window.addEventListener('show-toast', receive);
    try {
      fetchMock.mockResolvedValue(json(200, { ok: true, warning: 'not_filed_in_sent' }));
      expect(await ops.sendDraft(new FormData(), 'ada@example.com')).toMatchObject({ sent: true, warning: 'not_filed_in_sent', draftRemoved: true });
      expect(notices).toHaveLength(1);
      expect(notices[0].detail).toMatchObject({ i18nKey: 'composer.sentNotFiled', duration: 0 });
    } finally { window.removeEventListener('show-toast', receive); }
  });

  it('answers false for an expired session instead of throwing', async () => {
    fetchMock.mockResolvedValue(json(401));
    expect(await ops.sendDraft(new FormData(), 'ada@example.com')).toBe(false);
  });

  it('throws the server\'s own reason, and a status when the body is not JSON', async () => {
    fetchMock.mockResolvedValueOnce(json(500, { error: '550 5.1.1 recipient rejected' }));
    await expect(ops.sendDraft(new FormData(), 'ada@example.com')).rejects.toThrow('550 5.1.1 recipient rejected');
    fetchMock.mockResolvedValueOnce(htmlPage(502));
    await expect(ops.sendDraft(new FormData(), 'ada@example.com')).rejects.toThrow('Failed to send message (502)');
  });
});

describe('message size refusals', () => {
  it.each(['save', 'send'] as const)('classifies %s refusals by HTTP413 or the stable code', async operation => {
    for (const response of [
      htmlPage(413),
      json(413, { error: 'message_too_large', code: 'message_too_large' }),
      json(400, { error: 'message_too_large' }),
      json(500, { code: 'message_too_large' }),
    ]) {
      fetchMock.mockResolvedValueOnce(response);
      const request = operation === 'save' ? ops.saveDraft(new FormData(), 'ada@example.com') : ops.sendDraft(new FormData(), 'ada@example.com');
      await expect(request).rejects.toMatchObject({ name: 'MessageTooLargeError' });
    }
    expect(sync).not.toHaveBeenCalled();
  });
});

describe('account mismatch refusals', () => {
  it.each(['save', 'send'] as const)('classifies %s refusals with ComposeAccountChangedError', async operation => {
    fetchMock.mockResolvedValueOnce(json(409, { code: 'account_changed', error: 'Account changed.' }));
    const request = operation === 'save' ? ops.saveDraft(new FormData(), 'ada@example.com') : ops.sendDraft(new FormData(), 'ada@example.com');
    await expect(request).rejects.toMatchObject({ name: 'ComposeAccountChangedError', message: 'account_changed' });
    expect(sync).not.toHaveBeenCalled();
  });
});

it('waits longer for a larger message, which has to arrive before the server answers', async () => {
  vi.useFakeTimers();
  try {
    /** Whether a send of a message of that size is given up on after so many seconds. */
    const givenUp = async (size: number, seconds: number) => {
      let signal!: AbortSignal;
      fetchMock.mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
        signal = options.signal;
        signal.addEventListener('abort', () => reject(signal.reason));
      }));
      const form = new FormData();
      form.set('text', 'x'.repeat(size));
      const sent = ops.sendDraft(form, 'ada@example.com').catch(() => {});
      await vi.advanceTimersByTimeAsync(seconds * 1000);
      const aborted = signal.aborted;
      await vi.advanceTimersByTimeAsync(600_000);
      await sent;
      return aborted;
    };
    expect(await givenUp(1_000, 26)).toBe(true);
    expect(await givenUp(10_000_000, 100)).toBe(false);
    expect(await givenUp(10_000_000, 110)).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
