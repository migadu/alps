/**
 * Drafts while the composer's lock is on.
 *
 * What is stored is one encrypted message to the user's own key, files and
 * images inside it. The openpgp here only wraps what it is given, so that a
 * test can open what was stored; e2e/gpg-drafts.spec.ts uses the real one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const begin = '-----BEGIN PGP MESSAGE-----';
const pgp = vi.hoisted(() => ({ encryptedTo: [] as unknown[][], signed: false, unlock: true }));
vi.mock('openpgp', () => {
  const key = (locked: boolean) => ({ isDecrypted: () => !locked, toPublic: () => 'my public key', getKeyIDs: () => [] });
  return {
    readPrivateKey: async () => key(true),
    decryptKey: async ({ passphrase }: { passphrase: string }) => {
      if (passphrase !== 'right') throw new Error('Incorrect key passphrase');
      return key(false);
    },
    createMessage: async ({ binary }: { binary: Uint8Array }) => binary,
    encrypt: async ({ message, encryptionKeys, signingKeys }: { message: Uint8Array; encryptionKeys: unknown[]; signingKeys?: unknown }) => {
      pgp.encryptedTo.push(encryptionKeys);
      pgp.signed = !!signingKeys;
      return `-----BEGIN PGP MESSAGE-----\n\n${Buffer.from(message).toString('hex')}\n-----END PGP MESSAGE-----\n`;
    },
    readMessage: async ({ armoredMessage }: { armoredMessage: string }) => {
      const hex = /\n\n([0-9a-f]+)\n/.exec(armoredMessage)?.[1];
      if (!hex) throw new Error('Misformed armored text');
      return { hex, getEncryptionKeyIDs: () => [] };
    },
    decrypt: async ({ message }: { message: { hex: string } }) => ({ data: new Uint8Array(Buffer.from(message.hex, 'hex')), signatures: [] }),
  };
});
// See floating-composer-send.test.ts: the picker builds its grid on connect.
vi.mock('unicode-emoji-picker', () => ({ defineUnicodeEmojiPicker: () => {} }));

import '../src/components/alps-floating-composer';
import '../src/components/message-reader';
import '../../plugins/gpg/frontend/index';
import { clearCachedPrivateKey } from '../../plugins/gpg/frontend/gpg-crypto';
import { isUnlocking } from '../../plugins/gpg/frontend/gpg-drafts';
import { registry } from '../src/plugin-registry';
import { ComposeStore, localFile } from '../src/store/compose-store';
import { DraftFlushError } from '../src/utils/draft-flush-error';
import { parseMimeEntity } from '../src/utils/email-parser';
import { MessageCache } from '../src/utils/message-cache';
import {
  cleanup, flush, installMatchMedia, installResizeObserver, installScrollIntoView, mount, record, update, waitFor,
} from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const me = 'me@example.com';
const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string, params?: { name?: string }) => params?.name ? `${key} ${params.name}` : key,
});
const pgpMime = {
  Type: 'multipart', Subtype: 'encrypted', Extended: { Params: { protocol: 'application/pgp-encrypted' } },
  Children: [{ Type: 'application', Subtype: 'pgp-encrypted' }, { Type: 'application', Subtype: 'octet-stream' }],
};

/** The mail server's side: the drafts it stored, by UID, and what was asked. */
let drafts: Map<string, FormData>;
let asked: string[];
let released: string[];
let uploaded: Map<string, File>;
let uploadsFail: boolean;
let keyring: string;
let parts: Record<string, () => Response>;
let toasts: CustomEvent[];
const stores: ComposeStore[] = [];
const last = () => [...drafts.values()].at(-1)!;
const said = () => toasts.map(e => e.detail.message);

/** What a stored draft holds, as its owner decrypts it. */
async function inside(form: FormData) {
  const hex = /\n\n([0-9a-f]+)\n/.exec(form.get('text') as string)![1];
  const entity = await parseMimeEntity(new Uint8Array(Buffer.from(hex, 'hex')));
  return {
    text: entity.text, html: entity.html,
    files: entity.attachments.map(a => [a.filename, Buffer.from(a.content as ArrayBuffer).toString()]),
    entity,
  };
}

/** An upload the browser makes, answered at once. */
class Upload {
  upload = {};
  onload?: () => void;
  status = 0;
  responseText = '';
  open() {}
  setRequestHeader() {}
  abort() {}
  send(form: FormData) {
    queueMicrotask(() => {
      const uuid = `up${uploaded.size + 1}`;
      if (!uploadsFail) uploaded.set(uuid, form.get('attachments') as File);
      this.status = uploadsFail ? 500 : 200;
      this.responseText = uploadsFail ? '{"error":"disk full"}' : JSON.stringify([uuid]);
      this.onload?.();
    });
  }
}

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  localStorage.setItem('alps_active_user', me);
  localStorage.setItem(`alps_settings_${me}`, JSON.stringify({ loginUsername: me }));
  registry.setEnabledPlugins(['gpg']);
  drafts = new Map();
  asked = [];
  released = [];
  uploaded = new Map();
  uploadsFail = false;
  keyring = '{"public_key":"other","encrypted_private_key":"locked"}';
  parts = {};
  pgp.encryptedTo = [];
  toasts = record<CustomEvent>(window, 'show-toast');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('XMLHttpRequest', Upload);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    asked.push(url);
    if (url === '/gpg/keys') return new Response(keyring);
    if (url === '/messages') {
      const form = init!.body as FormData;
      const uid = String(drafts.size + 1);
      drafts.set(uid, form);
      const encrypted = form.has('pgp_mime');
      return new Response(JSON.stringify({
        ok: true, draft_uid: uid, draft_mailbox: 'Drafts', draft_size: 9, draft_bcc: [],
        attachments: encrypted
          ? [{ name: 'encrypted.asc', partPath: '2', size: 9 }]
          : String(form.get('attachment-uuids') ?? '').split(',').filter(Boolean)
            .map((uuid, i) => ({ name: uploaded.get(uuid)?.name ?? uuid, partPath: String(i + 2), size: 4, source: { uuid } })),
        ...(encrypted && { draft_structure: pgpMime }),
      }));
    }
    if (init?.method === 'DELETE' && url.startsWith('/attachments/')) released.push(url.slice('/attachments/'.length));
    const stored = /^\/mailboxes\/Drafts\/messages\/(\d+)\/raw\?part=2$/.exec(url);
    if (stored && drafts.get(stored[1])?.has('pgp_mime')) return new Response(drafts.get(stored[1])!.get('text') as string);
    return parts[url]?.() ?? new Response('{}', { status: 404 });
  }));
});

afterEach(() => {
  cleanup();
  document.querySelectorAll('ui-prompt, ui-confirm').forEach(dialog => dialog.remove());
  clearCachedPrivateKey();
  MessageCache.clear();
  registry.setEnabledPlugins(null);
  for (const store of stores.splice(0)) {
    const s = store as any;
    window.removeEventListener('session-cleared', s.handleSessionCleared);
    window.removeEventListener('user-logged-in', s.adoptSession);
    window.removeEventListener('alps-active-user-changed', s.adoptSession);
    window.removeEventListener('pagehide', s.flushOnPageHide);
    if (s.saveTimeout !== null) window.clearTimeout(s.saveTimeout);
  }
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function newStore() {
  const store = new ComposeStore();
  stores.push(store);
  return store;
}

async function compose(initial: Record<string, unknown> = {}) {
  const store = newStore();
  store.openComposer({ to: ['ada@remote.test'], subject: 'Engines', text: 'See you at noon.', format: 'text', encryptGpg: true, dirty: true, ...initial });
  const { id } = store.getState().activeComposers.at(-1)!;
  const el = await mount<El>('alps-floating-composer', { instance: store.getComposer(id), composeStore: store, i18nStore });
  return { store, id, el, now: () => store.getComposer(id)! };
}

const file = (name: string, content: string, type = 'text/plain') => new File([content], name, { type });
const attached = (uuid: string, from: File) => ({ uuid, filename: from.name, size: from.size, [localFile]: from });
const prompt = () => document.querySelector('ui-prompt') as El | null;
async function answerPrompt(passphrase: string | null) {
  await waitFor(() => !!prompt(), 'the passphrase prompt');
  prompt()!.dispatchEvent(passphrase === null ? new CustomEvent('cancel') : new CustomEvent('submit', { detail: { passphrase } }));
}

describe('a draft saved with the lock on', () => {
  it('is stored encrypted to the user alone, and asks for no passphrase', async () => {
    const { el, now } = await compose({ bcc: ['eve@remote.test'] });

    expect(await el._saveDraft()).toBe(true);

    const form = last();
    expect(form.get('text')).toMatch(new RegExp(`^${begin}`));
    expect(Object.fromEntries([...form.entries()].filter(([name]) => name !== 'text'))).toMatchObject({
      to: 'ada@remote.test', bcc: 'eve@remote.test', subject: 'Engines', html: '', save_as_draft: '1', pgp_mime: '1',
    });
    expect((await inside(form)).text).toBe('See you at noon.');
    expect(pgp.encryptedTo).toEqual([['my public key']]);
    expect(pgp.signed).toBe(false);
    expect(prompt()).toBeNull();
    expect(now()).toMatchObject({ dirty: false, draftUid: '1', encryptGpg: true });
  });

  it('holds its files and images, which no longer are on the ALPS server, and keeps them from one save to the next', async () => {
    const chart = { ...attached('u2', file('chart.png', 'pixels', 'image/png')), inline: true, inserted: true, contentId: 'chart@alps' };
    const { store, id, el, now } = await compose({
      format: 'html', html: '<p>Hi <img src="cid:chart@alps"></p>', attachments: [attached('u1', file('notes.txt', 'milk')), chart],
    });
    expect(await el._saveDraft()).toBe(true);

    expect([...last().keys()].filter(name => /attach|inline|signature/.test(name))).toEqual([]);
    expect((await inside(last())).files).toEqual([['chart.png', 'pixels'], ['notes.txt', 'milk']]);
    expect(released.sort()).toEqual(['u1', 'u2']);
    expect(now().attachments!.map(a => [a.filename, a.uuid, a.partPath, !!a.enclosed, a[localFile].name]))
      .toEqual([['notes.txt', undefined, undefined, true, 'notes.txt'], ['chart.png', undefined, undefined, true, 'chart.png']]);
    expect(el._imageSource('chart@alps')).toBeInstanceOf(File);

    store.updateComposer(id, { subject: 'Engines, again' });
    expect(await el._saveDraft()).toBe(true);
    expect(drafts.size).toBe(2);
    expect(last().get('draft_uid')).toBe('1');
    expect((await inside(last())).files).toEqual([['chart.png', 'pixels'], ['notes.txt', 'milk']]);

    // One taken out of the message is not in the next draft.
    el._removeAttachment(0);
    expect(await el._saveDraft()).toBe(true);
    expect((await inside(last())).files).toEqual([['chart.png', 'pixels']]);
  });

  it('takes in the files of the readable draft it replaces', async () => {
    parts['/mailboxes/Drafts/messages/7?view=html'] = () => new Response(JSON.stringify({ Attachments: [{ Path: [2], Filename: 'notes.txt' }] }));
    parts['/mailboxes/Drafts/messages/7/raw?part=2'] = () => new Response('milk', { headers: { 'Content-Type': 'text/plain' } });
    const { el, now } = await compose({
      draftUid: '7', draftMailbox: 'Drafts', attachments: [{ name: 'notes.txt', size: 4, type: 'text/plain', partPath: '2' }],
    });

    expect(await el._saveDraft()).toBe(true);

    expect(last().get('draft_uid')).toBe('7');
    expect((await inside(last())).files).toEqual([['notes.txt', 'milk']]);
    expect(now().attachments).toMatchObject([{ name: 'notes.txt', enclosed: expect.any(String) }]);
    expect(now().attachments![0].partPath).toBeUndefined();
  });

  it('keeps a file added, and drops one removed, while the save was out', async () => {
    const { store, id, el, now } = await compose({ attachments: [attached('u1', file('a.txt', 'a')), attached('u2', file('b.txt', 'b'))] });
    const saving = el._saveDraft();
    store.updateComposer(id, { attachments: [now().attachments![1], attached('u3', file('c.txt', 'c'))] });
    expect(await saving).toBe(true);

    expect(now().attachments!.map(a => [a.filename, a.uuid, !!a.enclosed])).toEqual([['b.txt', undefined, true], ['c.txt', 'u3', false]]);
    expect(now().dirty).toBe(true);
    expect(released.sort()).toEqual(['u1', 'u2']);
  });

  it('is stored so by the sign-out as well', async () => {
    const { store } = await compose({ attachments: [attached('u1', file('notes.txt', 'milk'))] });

    await store.saveAllDirtyDrafts();

    expect(last().get('pgp_mime')).toBe('1');
    expect((await inside(last())).files).toEqual([['notes.txt', 'milk']]);
    expect(released).toEqual(['u1']);
  });
});

describe('a draft that cannot be encrypted', () => {
  it('is not stored readable: the window stays open and says why, once for the autosave', async () => {
    keyring = '{}';
    const { store, el } = await compose();

    expect(await el._saveDraft()).toBe(false);
    expect(await el._saveDraft()).toBe(false);
    expect(said()).toEqual(['gpg.draftNotSaved gpg.noPrivateKey']);

    await el._handleCloseClick();
    expect(said()).toEqual(['gpg.draftNotSaved gpg.noPrivateKey', 'gpg.draftNotSaved gpg.noPrivateKey']);
    expect(drafts.size).toBe(0);
    expect(store.getState().activeComposers).toHaveLength(1);

    // A key generated meanwhile is found.
    keyring = '{"encrypted_private_key":"locked"}';
    await el._handleCloseClick();
    expect(drafts.size).toBe(1);
    expect(store.getState().activeComposers).toHaveLength(0);
  });

  it('names a file that could not be read', async () => {
    const { el } = await compose({ attachments: [{ filename: 'notes.txt', size: 4, uuid: 'gone' }] });
    expect(await el._saveDraft()).toBe(false);
    expect(said()).toEqual(['gpg.draftNotSaved gpg.draftFileUnreadable notes.txt']);
    expect(drafts.size).toBe(0);
  });

  it('keeps the sign-out from taking it', async () => {
    keyring = '{}';
    const { store } = await compose();
    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);
    expect(drafts.size).toBe(0);
    expect(store.getState().activeComposers).toHaveLength(1);
  });

  it('is not stored when the plugin fails, nor without a file only the plugin can carry on', async () => {
    registry.setEnabledPlugins([]);
    const { el } = await compose({
      draftUid: '7', draftMailbox: 'Drafts', attachments: [{ filename: 'notes.txt', size: 4, enclosed: 'n@alps', [localFile]: file('notes.txt', 'milk') }],
    });
    expect(await el._saveDraft()).toBe(false);
    await el._handleCloseClick();
    expect(drafts.size).toBe(0);
    expect(said()).toEqual(['composer.draftSaveFailedKeepOpen']);
  });

  it('stores nothing once it is discarded', async () => {
    const { el } = await compose();
    const saving = el._saveDraft();
    await el._performDiscard();
    expect(await saving).toBe(false);
    expect(drafts.size).toBe(0);
  });
});

describe('the lock', () => {
  const lock = (el: El) => el.shadowRoot!.querySelector('alps-icon-btn[icon="lock"]') as El;

  it('turned on or off has the stored draft replaced by one of the other kind', async () => {
    const { el, now } = await compose({ encryptGpg: false, dirty: true });
    expect(await el._saveDraft()).toBe(true);
    expect(last().get('text')).toBe('See you at noon.');

    lock(el).click();
    expect(now()).toMatchObject({ encryptGpg: true, dirty: true });
    expect(await el._saveDraft()).toBe(true);
    expect(last().get('pgp_mime')).toBe('1');

    lock(el).click();
    expect(now()).toMatchObject({ encryptGpg: false, dirty: true });
    expect(await el._saveDraft()).toBe(true);
    expect(last().get('text')).toBe('See you at noon.');
    expect(last().has('pgp_mime')).toBe(false);
  });

  it('is no change to an answer nothing was written in', async () => {
    const { el, now } = await compose({ dirty: false });
    lock(el).click();
    expect(now()).toMatchObject({ encryptGpg: false, dirty: false });
  });

  it('exposes its toggle state with aria-pressed', async () => {
    const { el } = await compose({ encryptGpg: false });
    const button = () => lock(el).shadowRoot!.querySelector('button')!;
    expect(button().getAttribute('aria-pressed')).toBe('false');
    lock(el).click();
    await update(el, {});
    expect(button().getAttribute('aria-pressed')).toBe('true');
    lock(el).click();
    await update(el, {});
    expect(button().getAttribute('aria-pressed')).toBe('false');
  });

  it('goes off once the files inside the draft are uploaded, and the next draft names them', async () => {
    const { el, now } = await compose({ attachments: [attached('u1', file('notes.txt', 'milk')), attached('u2', file('list.txt', 'eggs'))] });
    expect(await el._saveDraft()).toBe(true);

    lock(el).click();
    expect(now().encryptGpg).toBe(true);
    await update(el, {});
    expect(lock(el).disabled).toBe(true);
    await waitFor(() => now().encryptGpg === false, 'the lock to go off');
    expect(now().attachments!.map(a => [a.filename, a.uuid, a.enclosed])).toEqual([['notes.txt', 'up1', undefined], ['list.txt', 'up2', undefined]]);
    expect(await uploaded.get('up1')!.text()).toBe('milk');

    expect(await el._saveDraft()).toBe(true);
    expect(last().get('attachment-uuids')).toBe('up1,up2');
    expect(last().get('text')).toBe('See you at noon.');
    expect(now().attachments).toMatchObject([{ name: 'notes.txt', partPath: '2' }, { name: 'list.txt', partPath: '3' }]);
  });

  it('waits for a save that is putting the files into the draft', async () => {
    const { el, now } = await compose({ attachments: [attached('u1', file('notes.txt', 'milk'))] });
    const saving = el._saveDraft();
    lock(el).click();
    expect(now().encryptGpg).toBe(true);
    expect(await saving).toBe(true);
    await waitFor(() => now().encryptGpg === false, 'the lock to go off');
    expect(now().attachments).toMatchObject([{ uuid: 'up1' }]);
  });

  it('stays on when a file does not get to the server, and in a message that is being sent', async () => {
    const { store, id, el, now } = await compose({ attachments: [attached('u1', file('notes.txt', 'milk'))] });
    expect(await el._saveDraft()).toBe(true);

    uploadsFail = true;
    lock(el).click();
    await waitFor(() => said().length > 0, 'the failure to be said');
    expect(said()).toEqual(['floatingComposer.uploadFailed']);
    expect(now()).toMatchObject({ encryptGpg: true, attachments: [{ enclosed: expect.any(String) }] });

    uploadsFail = false;
    released = [];
    lock(el).click();
    store.updateComposer(id, { isSending: true });
    await waitFor(() => released.length > 0, 'the upload to be let go');
    expect(now()).toMatchObject({ encryptGpg: true, attachments: [{ enclosed: expect.any(String) }] });
  });
});

describe('the lock of a reply that quotes an encrypted message', () => {
  const lock = (el: El) => el.shadowRoot!.querySelector('alps-icon-btn[icon="lock"]') as El;
  const question = () => document.querySelector('ui-confirm') as El | null;
  const quoting = () => compose({
    format: 'html', html: '<p>Yes.</p><blockquote><img src="cid:chart@remote.test"></blockquote>', text: 'Yes.', quotesEncrypted: true,
    quoteSource: { mailbox: 'INBOX', uid: '7', structure: pgpMime },
    attachments: [{
      filename: 'chart.png', size: 6, type: 'image/png', inline: true, contentId: 'chart@remote.test', enclosed: 'chart@remote.test',
      [localFile]: file('chart.png', 'pixels', 'image/png'),
    }],
  });

  it('goes off only after a question', async () => {
    const { el, now } = await quoting();
    lock(el).click();
    await waitFor(() => !!question(), 'the question');
    expect(question()!.message).toBe('gpg.replyUnlockConfirm');
    question()!.dispatchEvent(new CustomEvent('cancel'));
    await flush();
    expect(question()).toBeNull();
    expect(now().encryptGpg).toBe(true);
    expect(uploaded.size).toBe(0);

    lock(el).click();
    await waitFor(() => !!question(), 'the question');
    question()!.dispatchEvent(new CustomEvent('confirm'));
    await waitFor(() => now().encryptGpg === false, 'the lock to go off');
    expect(await Promise.all([...uploaded.values()].map(f => f.text()))).toEqual(['pixels']);
    expect(now().attachments).toMatchObject([{ uuid: 'up1', inline: true, contentId: 'chart@remote.test' }]);

    // Turned on, it asks nothing.
    lock(el).click();
    expect(now().encryptGpg).toBe(true);
    expect(question()).toBeNull();
  });

  it('stays on in a message that is being sent by the time of the answer', async () => {
    const { store, id, el, now } = await quoting();
    lock(el).click();
    await waitFor(() => !!question(), 'the question');
    store.updateComposer(id, { isSending: true });
    question()!.dispatchEvent(new CustomEvent('confirm'));
    await flush();
    expect(now().encryptGpg).toBe(true);
  });

  it('closes the question and releases the lock button when the session is cleared', async () => {
    const { id, el } = await quoting();
    lock(el).click();
    await waitFor(() => !!question(), 'the question');
    expect(isUnlocking(id)).toBe(true);
    window.dispatchEvent(new CustomEvent('session-cleared'));
    await flush();
    expect(question()).toBeNull();
    expect(isUnlocking(id)).toBe(false);
  });

  it('has the images of the quote read from the quoted message, once the page no longer holds them', async () => {
    const entity = [
      'Content-Type: multipart/related; boundary="rel"', '', '--rel', 'Content-Type: text/html', '', '<img src="cid:chart@remote.test">',
      '--rel', 'Content-Type: image/png; name="chart.png"', 'Content-ID: <chart@remote.test>', 'Content-Transfer-Encoding: base64', '',
      btoa('pixels'), '--rel--', '',
    ].join('\r\n');
    parts['/mailboxes/INBOX/messages/7/raw?part=2'] = () => new Response(`${begin}\n\n${Buffer.from(entity).toString('hex')}\n-----END PGP MESSAGE-----\n`);
    const { store, id, el, now } = await quoting();
    store.updateComposer(id, { attachments: now().attachments!.map(({ ...a }) => { delete a[localFile as any]; return a; }) });
    const saving = el._saveDraft(true);
    await answerPrompt('right');
    expect(await saving).toBe(true);
    expect((await inside(last())).files).toEqual([['chart.png', 'pixels']]);
  });
});

describe('after the page is loaded again', () => {
  /** The window as the next page restores it, over the draft the last one stored. */
  async function restored() {
    const chart = { ...attached('u2', file('chart.png', 'pixels', 'image/png')), inline: true, inserted: true, contentId: 'chart@alps' };
    const before = await compose({
      format: 'html', html: '<p>Hi <img src="cid:chart@alps"></p>', attachments: [attached('u1', file('notes.txt', 'milk')), chart],
    });
    expect(await before.el._saveDraft()).toBe(true);
    before.store.persistNow();
    cleanup();
    clearCachedPrivateKey();
    const store = newStore();
    const [instance] = store.getState().activeComposers;
    const el = await mount<El>('alps-floating-composer', { instance, composeStore: store, i18nStore });
    return { store, el, id: instance.id, now: () => store.getComposer(instance.id)! };
  }

  it('keeps the files, and the image in the text, without what is in them', async () => {
    const { el, now } = await restored();
    expect(now().attachments!.map(a => [a.filename, !!a.enclosed, a[localFile], a.missing])).toEqual([
      ['notes.txt', true, undefined, undefined], ['chart.png', true, undefined, undefined],
    ]);
    expect(el._imageSource('chart@alps')).toMatch(/^data:image\/svg\+xml,/);
    expect(localStorage.getItem(`alps_compose_drafts_${me}`)).not.toContain('milk');
  });

  it('asks for the passphrase when the user closes the window, never for the autosave', async () => {
    const { store, id, el } = await restored();
    store.updateComposer(id, { subject: 'Engines, again' });

    expect(await el._saveDraft()).toBe(false);
    expect(await el._saveDraft()).toBe(false);
    expect(prompt()).toBeNull();
    expect(said()).toEqual(['gpg.draftKeyLocked']);
    expect(drafts.size).toBe(1);

    let closing = el._handleCloseClick();
    await answerPrompt(null);
    await closing;
    expect(store.getComposer(id)).toBeDefined();

    closing = el._handleCloseClick();
    await answerPrompt('right');
    await closing;
    expect(store.getComposer(id)).toBeUndefined();
    expect(said()).toEqual(['gpg.draftKeyLocked']);
    expect(last().get('subject')).toBe('Engines, again');
    expect((await inside(last())).files).toEqual([['chart.png', 'pixels'], ['notes.txt', 'milk']]);
  });

  it('saves again once the key is unlocked from the notice', async () => {
    const { store, id, el } = await restored();
    store.updateComposer(id, { subject: 'Engines, again' });
    expect(await el._saveDraft()).toBe(false);

    expect(toasts[0].detail).toMatchObject({ actionLabel: 'gpg.unlock', duration: 0 });
    toasts[0].detail.actionFn();
    await answerPrompt('right');
    await flush();
    expect(await el._saveDraft()).toBe(true);
    expect((await inside(last())).files).toEqual([['chart.png', 'pixels'], ['notes.txt', 'milk']]);
    expect(el._imageSource('chart@alps')).toBeInstanceOf(File);
  });

  it('repeats the notice only once the passphrase was refused, not while it is asked for', async () => {
    const { store, id, el } = await restored();
    store.updateComposer(id, { subject: 'Engines, again' });
    expect(await el._saveDraft()).toBe(false);

    toasts[0].detail.actionFn();
    await waitFor(() => !!prompt(), 'the prompt');
    expect(await el._saveDraft()).toBe(false);
    expect(said()).toEqual(['gpg.draftKeyLocked']);

    await answerPrompt(null);
    await flush();
    expect(await el._saveDraft()).toBe(false);
    expect(said()).toEqual(['gpg.draftKeyLocked', 'gpg.draftKeyLocked']);
  });

  it('stores a draft without files with no passphrase', async () => {
    const before = await compose();
    expect(await before.el._saveDraft()).toBe(true);
    clearCachedPrivateKey();
    before.store.updateComposer(before.id, { text: 'See you at one.' });
    expect(await before.el._saveDraft()).toBe(true);
    expect((await inside(last())).text).toBe('See you at one.');
  });

  it('turns the lock off with the files read from the draft', async () => {
    const { el, now } = await restored();
    (el.shadowRoot!.querySelector('alps-icon-btn[icon="lock"]') as El).click();
    await answerPrompt('right');
    await waitFor(() => now().encryptGpg === false, 'the lock to go off');
    expect(await Promise.all([...uploaded.values()].map(f => f.text()))).toEqual(['milk', 'pixels']);
    expect(now().attachments).toMatchObject([{ uuid: 'up1' }, { uuid: 'up2', inline: true, contentId: 'chart@alps' }]);
  });

  it('waits for an in-flight save of enclosed files instead of re-reading the superseded draft', async () => {
    const { store, id, el, now } = await restored();
    store.updateComposer(id, { subject: 'Engines, again' });
    expect(await el._saveDraft()).toBe(false);
    toasts[0].detail.actionFn();
    await answerPrompt('right');
    await flush();

    // Hold the replacement POST /messages so the lock is clicked while saving.
    const baseFetch = globalThis.fetch as typeof fetch;
    let releaseSave!: () => void;
    let saveStarted = false;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/messages') {
        saveStarted = true;
        await new Promise<void>(resolve => { releaseSave = resolve; });
      }
      return baseFetch(url, init);
    }));

    const saving = el._saveDraft();
    await waitFor(() => saveStarted, 'the save request');
    const readsBefore = asked.filter(u => u === '/mailboxes/Drafts/messages/1/raw?part=2').length;

    (el.shadowRoot!.querySelector('alps-icon-btn[icon="lock"]') as El).click();
    expect(now().encryptGpg).toBe(true);
    await flush();
    expect(asked.filter(u => u === '/mailboxes/Drafts/messages/1/raw?part=2')).toHaveLength(readsBefore);

    releaseSave();
    expect(await saving).toBe(true);
    await waitFor(() => now().encryptGpg === false, 'the lock to go off');
    expect(asked.filter(u => u === '/mailboxes/Drafts/messages/1/raw?part=2')).toHaveLength(readsBefore);
    expect(now().attachments).toMatchObject([{ uuid: 'up1' }, { uuid: 'up2', inline: true, contentId: 'chart@alps' }]);
  });
});

describe('Edit Draft', () => {
  const settings = { enableThreading: true, preferredView: 'html', showRemoteContent: 'never', showSenderAvatars: true };
  const message = {
    UID: '1', Mailbox: 'Drafts', Flags: ['\\Seen', '\\Draft'], BodyStructure: pgpMime,
    Envelope: {
      Subject: 'Engines', Date: '2026-09-01T10:00:00Z', Cc: [], InReplyTo: 'question@remote.test',
      From: [{ Name: '', Mailbox: 'me', Host: 'example.com' }], To: [{ Name: '', Mailbox: 'ada', Host: 'remote.test' }],
    },
  };

  async function reader(store: unknown = { openComposer: vi.fn() }) {
    parts['/mailboxes/Drafts/messages/1?view=html'] = () => new Response(JSON.stringify({ Message: message, Attachments: [] }));
    const el = await mount<El>('alps-message-reader', {
      settingsStore: Object.assign(new EventTarget(), { getState: () => settings }), i18nStore, composeStore: store,
      mailbox: 'Drafts', mailboxes: [{ Name: 'Drafts', Attrs: ['\\Drafts'] }], messages: [message], message,
    });
    return el;
  }

  async function storedDraft(initial: Record<string, unknown> = {}) {
    const { el } = await compose({
      format: 'html', html: '<p>Hi <b>Ada</b> <img src="cid:chart@alps"></p>', text: 'Hi Ada',
      attachments: [
        attached('u1', file('notes.txt', 'milk')),
        { ...attached('u2', file('chart.png', 'pixels', 'image/png')), inline: true, inserted: true, contentId: 'chart@alps' },
      ],
      ...initial,
    });
    expect(await el._saveDraft()).toBe(true);
    cleanup();
    localStorage.removeItem(`alps_compose_drafts_${me}`);
    clearCachedPrivateKey();
  }

  it('opens an encrypted draft with what is inside it and the lock on', async () => {
    await storedDraft();
    const store = newStore();
    const el = await reader(store);
    await answerPrompt('right');
    await waitFor(() => !el.loading && !!el.content, 'the draft');

    await el._handleEditDraft();

    const [opened] = store.getState().activeComposers;
    expect(opened).toMatchObject({
      draftUid: '1', draftMailbox: 'Drafts', subject: 'Engines', to: ['ada@remote.test'], inReplyTo: 'question@remote.test',
      encryptGpg: true, dirty: false, format: 'html', html: '<p>Hi <b>Ada</b> <img src="cid:chart@alps"></p>', text: 'Hi Ada',
    });
    const files = opened.attachments!.map(async a => [a.filename, a.size, !!a.inline, a.contentId, await a[localFile].text()]);
    expect(await Promise.all(files)).toEqual([
      ['chart.png', 6, true, 'chart@alps', 'pixels'], ['notes.txt', 4, false, undefined, 'milk'],
    ]);

    // And its next save holds the same.
    const composer = await mount<El>('alps-floating-composer', { instance: opened, composeStore: store, i18nStore });
    store.updateComposer(opened.id, { subject: 'Engines, again' });
    expect(await composer._saveDraft()).toBe(true);
    expect(await inside(last())).toMatchObject({
      html: '<p>Hi <b>Ada</b> <img src="cid:chart@alps"></p>', files: [['chart.png', 'pixels'], ['notes.txt', 'milk']],
    });
  });

  it('asks before the lock goes off in an answer, whose quote may have been encrypted', async () => {
    await storedDraft();
    const store = newStore();
    const el = await reader(store);
    await answerPrompt('right');
    await waitFor(() => !el.loading && !!el.content, 'the draft');
    await el._handleEditDraft();
    expect(store.getState().activeComposers[0].quotesEncrypted).toBe(true);

    store.closeComposer(store.getState().activeComposers[0].id);
    el.threadItems[0].message = { ...message, Envelope: { ...message.Envelope, InReplyTo: [] } };
    await el._handleEditDraft(el.threadItems[0]);
    expect(store.getState().activeComposers[0].quotesEncrypted).toBeUndefined();
  });

  it('opens a plain-text one as plain text, line for line', async () => {
    const text = 'Hi Ada,\n\n  the <b>figures</b>\n';
    await storedDraft({ format: 'text', html: undefined, text, attachments: [] });
    const store = newStore();
    const el = await reader(store);
    await answerPrompt('right');
    await waitFor(() => !el.loading && !!el.content, 'the draft');
    await el._handleEditDraft();
    expect(store.getState().activeComposers[0]).toMatchObject({ format: 'text', text, attachments: [], encryptGpg: true });
  });

  it('opens nothing when the passphrase is not given, asking for it once', async () => {
    await storedDraft();
    const openComposer = vi.fn();
    const el = await reader({ openComposer });
    await answerPrompt(null);
    await waitFor(() => !el.loading && el.threadItems[0]?.activeBanners.length > 0, 'the reader to give up');

    // From the card, whose body never was decrypted, as from the toolbar.
    for (const item of [el.threadItems[0], undefined]) {
      const editing = el._handleEditDraft(item);
      await answerPrompt(null);
      await editing;
      expect(prompt()).toBeNull();
    }
    expect(openComposer).not.toHaveBeenCalled();
    expect(said()).toEqual([]);
  });

  it('opens nothing when the draft cannot be decrypted, and says why', async () => {
    await storedDraft();
    drafts.get('1')!.set('text', 'not armor');
    const openComposer = vi.fn();
    const el = await reader({ openComposer });
    await waitFor(() => !el.loading && el.threadItems[0]?.activeBanners.length > 0, 'the reader to give up');
    const editing = el._handleEditDraft();
    await answerPrompt('right');
    await editing;
    expect(openComposer).not.toHaveBeenCalled();
    expect(said()).toEqual(['gpg.messageUnreadable']);
  });

  it('starts from the draft as last saved, not as the reader first showed it', async () => {
    // Shown readable, then saved again from its composer with the lock on.
    // Opened from what the card held, the text went back to what it was, and
    // the next save stored it readable.
    const readable = { ...message, BodyStructure: { Type: 'text', Subtype: 'plain' } };
    parts['/mailboxes/Drafts/messages/9?view=html'] = () => new Response(JSON.stringify({
      Message: { ...readable, UID: '9' }, Part: { Path: [1], MIMEType: 'text/plain' }, Body: 'Before.', HasText: true, Attachments: [],
    }));
    const other = { ...readable, UID: '4', Mailbox: 'INBOX', Flags: ['\\Seen'] };
    parts['/mailboxes/INBOX/messages/4?view=html'] = () => new Response(JSON.stringify({
      Message: other, Part: { Path: [1], MIMEType: 'text/plain' }, Body: 'The question.', HasText: true, Attachments: [],
    }));
    parts['/mailboxes/Drafts/messages/1?view=html'] = () => new Response(JSON.stringify({ Message: message, Attachments: [] }));
    parts['/mailboxes/INBOX/messages/4/thread'] = () => new Response(JSON.stringify({ Messages: [other, { ...readable, UID: '9' }] }));
    const store = newStore();
    const el = await mount<El>('alps-message-reader', {
      settingsStore: Object.assign(new EventTarget(), { getState: () => settings }), i18nStore, composeStore: store,
      mailbox: 'INBOX', mailboxes: [{ Name: 'INBOX', Attrs: [] }, { Name: 'Drafts', Attrs: ['\\Drafts'] }], messages: [other], message: other,
    });
    const card = () => el.threadItems.find((item: any) => item.mailbox === 'Drafts');
    await waitFor(() => !!card(), 'the draft in the conversation');
    await el.toggleItemExpansion(card());
    await el._handleEditDraft(card());
    const { id } = store.getState().activeComposers[0];
    expect(store.getComposer(id)).toMatchObject({ draftUid: '9', text: 'Before.' });

    const composer = await mount<El>('alps-floating-composer', { instance: store.getComposer(id), composeStore: store, i18nStore });
    store.updateComposer(id, { text: 'After.', encryptGpg: true });
    await composer._handleCloseClick();
    expect(store.getState().activeComposers).toEqual([]);

    const editing = el._handleEditDraft(card());
    await answerPrompt('right');
    await editing;
    expect(store.getState().activeComposers).toMatchObject([{ draftUid: '1', text: 'After.', encryptGpg: true }]);
  });

  it('is not interrupted by the reader, which asks for nothing when it reads a saved draft again', async () => {
    await storedDraft({ attachments: [] });
    const el = await reader();
    await answerPrompt(null);
    await waitFor(() => !el.loading && el.threadItems[0]?.activeBanners.length > 0, 'the reader to give up');

    // Its composer has saved it again, under a new UID.
    const saved = { ...message, UID: '2' };
    drafts.set('2', drafts.get('1')!);
    parts['/mailboxes/Drafts/messages/2?view=html'] = () => new Response(JSON.stringify({ Message: saved, Attachments: [] }));
    await update(el, { message: { ...saved, _isAutosaveUpdate: true }, messages: [saved] });
    await waitFor(() => asked.includes('/mailboxes/Drafts/messages/2?view=html') && el.bodyLoads.size === 0, 'the second read');
    expect(el.threadItems[0].activeBanners).toHaveLength(1);
    expect(prompt()).toBeNull();
  });

  it('asks for no passphrase when a draft-autosaved event restarts an in-flight read', async () => {
    await storedDraft({ attachments: [] });
    const saved = { ...message, UID: '2' };
    drafts.set('2', drafts.get('1')!);
    let releaseFirst!: () => void;
    parts['/mailboxes/Drafts/messages/1?view=html'] = () => new Response(JSON.stringify({ Message: message, Attachments: [] }));
    parts['/mailboxes/Drafts/messages/2?view=html'] = () => new Response(JSON.stringify({ Message: saved, Attachments: [] }));
    const baseFetch = globalThis.fetch as typeof fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/mailboxes/Drafts/messages/1?view=html') {
        asked.push(url);
        await new Promise<void>(resolve => { releaseFirst = resolve; });
        return new Response(JSON.stringify({ Message: message, Attachments: [] }));
      }
      return baseFetch(url, init);
    }));

    const el = await mount<El>('alps-message-reader', {
      settingsStore: Object.assign(new EventTarget(), { getState: () => settings }), i18nStore,
      composeStore: { openComposer: vi.fn() },
      mailbox: 'Drafts', mailboxes: [{ Name: 'Drafts', Attrs: ['\\Drafts'] }], messages: [message], message,
    });
    await waitFor(() => !!releaseFirst, 'the first read to start');

    window.dispatchEvent(new CustomEvent('draft-autosaved', {
      detail: { oldUid: '1', oldMailbox: 'Drafts', newUid: '2', mailbox: 'Drafts' },
    }));
    await waitFor(() => asked.includes('/mailboxes/Drafts/messages/2?view=html') && el.bodyLoads.size === 0, 'the quiet re-read');
    expect(prompt()).toBeNull();
    releaseFirst();
    await flush();
    expect(prompt()).toBeNull();
  });
});
