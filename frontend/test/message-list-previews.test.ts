/**
 * Message previews under the subject. A listing carries the previews the mail
 * server had to hand and marks the rest PreviewPending; the list asks for
 * those after it shows, a few at a time in the background, and draws each in
 * its own direction.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, flush, mount, shadowAll, update, waitFor } from './helpers/dom';
import '../src/components/message-list';
import { PREVIEW_BATCH } from '../src/services/message-previews';

const TAG = 'alps-message-list';

const row = (uid: number, extra: Record<string, unknown> = {}) => ({
  UID: String(uid),
  Flags: ['\\Seen'],
  Envelope: { From: [{ Name: 'Ada', Mailbox: 'ada', Host: 'example.test' }], To: [], Cc: [], Subject: `message ${uid}`, Date: '2026-09-01T10:00:00Z' },
  ...extra,
});

/** Answers preview requests with "text <uid>" (or as answer says), and records each request's UIDs. */
function previewServer(answer: (uids: string[]) => object = (uids) => ({
  Previews: Object.fromEntries(uids.map((uid) => [uid, `text ${uid}`])), Scope: '1', Supported: true,
})) {
  const requests: string[][] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = new URL(String(url), 'http://alps.test');
    if (!u.pathname.endsWith('/previews')) return new Response('{}', { status: 200 });
    const uids = u.searchParams.get('uids')!.split(',');
    requests.push(uids);
    return new Response(JSON.stringify(answer(uids)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
  return requests;
}

async function settle() {
  for (let i = 0; i < 10; i++) await flush();
}

const previewTexts = (el: HTMLElement) => shadowAll(el, '.message-preview').map((p) => p.textContent?.trim());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cleanup();
});

describe('message previews in the list', () => {
  it('draws the previews a listing carries, in their own direction, and asks for none', async () => {
    const requests = previewServer();
    const el = await mount(TAG, {
      messages: [row(1, { Preview: 'Lunch at noon?' }), row(2, { Preview: 'שלום לכולם' })],
      currentMailbox: 'INBOX', totalMessages: 2, showSenderAvatars: false,
    });
    await settle();
    expect(previewTexts(el)).toEqual(['Lunch at noon?', 'שלום לכולם']);
    for (const p of shadowAll(el, '.message-preview')) expect(p.getAttribute('dir')).toBe('auto');
    expect(requests).toEqual([]);
  });

  it('asks for pending previews in small batches and draws them', async () => {
    const requests = previewServer();
    const count = PREVIEW_BATCH * 2 + 1;
    const messages = Array.from({ length: count }, (_, i) => row(i + 1, { PreviewPending: true }));
    const el = await mount(TAG, { messages, currentMailbox: 'INBOX', totalMessages: count, showSenderAvatars: false });
    await waitFor(() => previewTexts(el).length === count, 'every pending preview drawn');
    expect(requests.every((uids) => uids.length <= PREVIEW_BATCH)).toBe(true);
    expect(requests.flat().sort()).toEqual(messages.map((m) => m.UID).sort());
  });

  it.each(['INBOX', '*'])('does not attach a preview from a recreated mailbox to the old listing (%s)', async (currentMailbox) => {
    const requests = previewServer(() => ({ Previews: { '1': 'The replacement message' }, Scope: '2', Supported: true }));
    const el = await mount(TAG, {
      messages: [row(1, { Mailbox: 'INBOX', PreviewPending: true, PreviewScope: '1' })],
      currentMailbox, listedUIDValidity: currentMailbox === '*' ? 0 : 1, totalMessages: 1, showSenderAvatars: false,
    });
    await waitFor(() => requests.length === 1, 'the old listing preview request');
    await settle();
    expect(previewTexts(el)).toEqual([]);

    await update(el, {
      messages: [row(1, { Mailbox: 'INBOX', PreviewPending: true, PreviewScope: '2' })],
      listedUIDValidity: currentMailbox === '*' ? 0 : 2,
    });
    await waitFor(() => previewTexts(el).length === 1, 'the replacement listing preview');
    expect(previewTexts(el)).toEqual(['The replacement message']);
    expect(requests).toHaveLength(2);
  });

  it('ignores an old in-flight preview when a cross-folder search replaces the same UID', async () => {
    let finish!: (response: Response) => void;
    let requests = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (!String(url).includes('/previews?')) return new Response('{}');
      requests++;
      if (requests === 1) return new Promise<Response>((resolve) => { finish = resolve; });
      return new Response(JSON.stringify({ Previews: { '1': 'Replacement text' }, Scope: '2', Supported: true }));
    }));
    const el = await mount(TAG, {
      messages: [row(1, { Mailbox: 'Archive', PreviewPending: true, PreviewScope: '1' })],
      currentMailbox: '*', totalMessages: 1, showSenderAvatars: false,
    });
    await waitFor(() => !!finish, 'the original preview request');
    await update(el, { messages: [row(1, { Mailbox: 'Archive', PreviewPending: true, PreviewScope: '2' })] });
    finish(new Response(JSON.stringify({ Previews: { '1': 'Old text' }, Scope: '1', Supported: true })));
    await waitFor(() => requests === 2 && previewTexts(el).length === 1, 'the replacement preview');
    expect(previewTexts(el)).toEqual(['Replacement text']);
  });

  it('does not ask again in the same folder for a preview the server did not give', async () => {
    const requests = previewServer(() => ({ Previews: {}, Scope: '1', Supported: true }));
    const el = await mount(TAG, { messages: [row(1, { PreviewPending: true })], currentMailbox: 'INBOX', totalMessages: 1, showSenderAvatars: false });
    await waitFor(() => requests.length === 1, 'the first request');
    await update(el, { messages: [row(1, { PreviewPending: true })] });
    await settle();
    expect(requests).toHaveLength(1);
    expect(previewTexts(el)).toEqual([]);
  });

  it('stops asking once the server says it has no previews', async () => {
    const requests = previewServer(() => ({ Previews: {}, Scope: '', Supported: false }));
    const el = await mount(TAG, { messages: [row(1, { PreviewPending: true })], currentMailbox: 'INBOX', totalMessages: 1, showSenderAvatars: false });
    await waitFor(() => requests.length === 1, 'the first request');
    await update(el, { messages: [row(1, { PreviewPending: true }), row(2, { PreviewPending: true })] });
    await settle();
    expect(requests).toHaveLength(1);
  });

  it.each(['compact', 'ultra-compact'])('draws no previews and asks for none when they are turned off (%s)', async (densityMode) => {
    const requests = previewServer();
    const el = await mount(TAG, {
      messages: [row(1, { Preview: 'Lunch at noon?' }), row(2, { PreviewPending: true })],
      currentMailbox: 'INBOX', totalMessages: 2, showSenderAvatars: false, showMessagePreviews: false, densityMode,
    });
    await settle();
    expect(previewTexts(el)).toEqual([]);
    expect(shadowAll(el, '.preview-sep')).toEqual([]);
    expect(requests).toEqual([]);

    // Turned back on, the list needs no reload: it has the listing's own
    // previews, and asks for the ones the listing left pending.
    await update(el, { showMessagePreviews: true });
    await waitFor(() => previewTexts(el).length === 2, 'the previews drawn');
    expect(previewTexts(el)).toEqual(['Lunch at noon?', 'text 2']);
    expect(requests).toEqual([['2']]);
  });

  it('stops asking when previews are turned off part-way, and asks for the rest once they are back on', async () => {
    const release: (() => void)[] = [];
    const requests: string[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(String(url), 'http://alps.test');
      if (!u.pathname.endsWith('/previews')) return new Response('{}', { status: 200 });
      const uids = u.searchParams.get('uids')!.split(',');
      requests.push(uids);
      await new Promise<void>((resolve) => release.push(resolve));
      return new Response(JSON.stringify({
        Previews: Object.fromEntries(uids.map((uid) => [uid, `text ${uid}`])), Scope: '1', Supported: true,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
    const count = PREVIEW_BATCH + 1;
    const messages = Array.from({ length: count }, (_, i) => row(i + 1, { PreviewPending: true }));
    const el = await mount(TAG, { messages, currentMailbox: 'INBOX', totalMessages: count, showSenderAvatars: false });
    await waitFor(() => requests.length === 1, 'the first batch');

    await update(el, { showMessagePreviews: false });
    release.shift()!();
    await settle();
    expect(requests).toHaveLength(1);
    expect(previewTexts(el)).toEqual([]);

    await update(el, { showMessagePreviews: true });
    await waitFor(() => { release.shift()?.(); return previewTexts(el).length === count; }, 'every preview drawn');
    expect(requests.slice(1).flat().sort()).toEqual(messages.map((m) => m.UID).sort());
  });

  it('fetches and draws inline previews after the subject in the ultra-compact list', async () => {
    const requests = previewServer();
    const el = await mount(TAG, {
      messages: [row(1, { Preview: 'Lunch at noon?' }), row(2, { PreviewPending: true })],
      currentMailbox: 'INBOX', totalMessages: 2, showSenderAvatars: false, densityMode: 'ultra-compact',
    });
    await waitFor(() => previewTexts(el).length === 2, 'ultra-compact previews drawn');
    expect(requests).toEqual([['2']]);
    expect(previewTexts(el)).toEqual(['Lunch at noon?', 'text 2']);
    for (const p of shadowAll(el, '.message-preview')) {
      expect(p.getAttribute('dir')).toBe('auto');
      expect(p.closest('.message-subject-row')?.querySelector('.message-subject + .preview-inline .message-preview')).toBe(p);
    }
  });
});
