/**
 * The compose store: whose drafts are on screen and on disk.
 *
 * Unsent messages are the data a user is least forgiving about losing, and the
 * data least acceptable to hand to the next person on the same browser. Both
 * failures have happened: drafts restored into another account, and drafts
 * erased by a session quietly expiring.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComposeStore, bareAddress, appendAttachmentFields, reconcileSavedAttachments } from '../src/store/compose-store';
import { messageOperations, MissingUploadsError } from '../src/services/message-operations';
import { DraftFlushError } from '../src/utils/draft-flush-error';

const stores: ComposeStore[] = [];
function makeStore(): ComposeStore {
  const store = new ComposeStore();
  stores.push(store);
  return store;
}

function signIn(user: string, settings: Record<string, unknown> = {}) {
  localStorage.setItem('alps_active_user', user);
  localStorage.setItem(`alps_settings_${user}`, JSON.stringify({ loginUsername: user, ...settings }));
}

const storedDrafts = (user: string) => JSON.parse(localStorage.getItem(`alps_compose_drafts_${user}`) ?? 'null');
const composers = (store: ComposeStore) => store.getState().activeComposers;
const announceUser = () => window.dispatchEvent(new CustomEvent('alps-active-user-changed'));

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  // Each store listens on the window; detach them so one test's store cannot
  // react to the next test's events.
  for (const store of stores.splice(0)) {
    const s = store as any;
    window.removeEventListener('session-cleared', s.handleSessionCleared);
    window.removeEventListener('user-logged-in', s.adoptSession);
    window.removeEventListener('alps-active-user-changed', s.adoptSession);
    window.removeEventListener('pagehide', s.flushOnPageHide);
    if (s.saveTimeout !== null) window.clearTimeout(s.saveTimeout);
  }
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('whose drafts', () => {
  it('restores the signed-in user\'s drafts, without interrupted uploads or sends', () => {
    signIn('ada');
    localStorage.setItem('alps_compose_drafts_ada', JSON.stringify([
      { id: 'c1', subject: 'Hi', isSending: true, minimized: true, attachments: [{ uuid: 'u1' }, { uuid: 'u2', uploading: true }, { name: 'no id' }] },
    ]));
    const [draft] = composers(makeStore());
    expect(draft).toMatchObject({ subject: 'Hi', isSending: false, minimized: false, attachments: [{ missing: true }] });
  });

  it('lists a file uploaded but not yet saved as one to add again', () => {
    // Its upload was kept by the session it was uploaded in, and this may be
    // another, after the session expired. Restored with its id, every save
    // and the send were refused over it. One being added again when the tab
    // went away is still to add again.
    signIn('ada');
    localStorage.setItem('alps_compose_drafts_ada', JSON.stringify([
      { id: 'c1', subject: 'Hi', attachments: [
        { filename: 'notes.txt', size: 16, uuid: 'u1' },
        { filename: 'old.txt', size: 3, missing: true },
        { _tempId: 't1', filename: 'big.bin', size: 9, uploading: true, _replaces: { filename: 'big.bin', size: 9, missing: true } },
      ] },
    ]));
    const [draft] = composers(makeStore());
    expect(draft.attachments).toEqual([
      { filename: 'notes.txt', size: 16, missing: true },
      { filename: 'old.txt', size: 3, missing: true },
      { filename: 'big.bin', size: 9, missing: true },
    ]);
  });

  it('restores the attachments a saved draft already holds', () => {
    // A save answers with the draft's parts by path. Dropped on the way
    // back in, the next save stored the draft without them.
    signIn('ada');
    localStorage.setItem('alps_compose_drafts_ada', JSON.stringify([
      { id: 'c1', subject: 'Hi', draftUid: '7', attachments: [{ name: 'ledger.txt', partPath: '2' }, { name: 'logo.png', partPath: '3', inline: true }] },
    ]));
    const [draft] = composers(makeStore());
    expect(draft.attachments).toEqual([{ name: 'ledger.txt', partPath: '2' }, { name: 'logo.png', partPath: '3', inline: true }]);
  });

  it('deletes drafts stored under the old shared key rather than adopting them', () => {
    localStorage.setItem('alps_compose_drafts', JSON.stringify([{ id: 'x', subject: 'someone else\'s' }]));
    signIn('ada');
    expect(composers(makeStore())).toEqual([]);
    expect(localStorage.getItem('alps_compose_drafts')).toBeNull();
  });

  it('learns the user once the settings store names them, keeping windows opened before', () => {
    const store = makeStore();
    store.openComposer({ subject: 'opened before sign-in' });
    expect(localStorage.length).toBe(0);

    signIn('ada');
    localStorage.setItem('alps_compose_drafts_ada', JSON.stringify([{ id: 'old', subject: 'stored' }]));
    announceUser();
    expect(composers(store).map((c) => c.subject)).toEqual(['stored', 'opened before sign-in']);
  });

  it('does not carry one user\'s windows into another\'s session', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'ada\'s message' });
    signIn('bob');
    announceUser();
    expect(composers(store)).toEqual([]);
    expect(storedDrafts('ada')).toHaveLength(1);
  });
});

describe('leaving', () => {
  it('takes drafts off the screen and the disk on sign-out, and a pending save cannot write them back', async () => {
    vi.useFakeTimers();
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'first' });
    store.updateComposer(composers(store)[0].id, { subject: 'edited' });
    window.dispatchEvent(new CustomEvent('session-cleared'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(composers(store)).toEqual([]);
    expect(localStorage.getItem('alps_compose_drafts_ada')).toBeNull();
  });

  it('keeps the drafts through an expired session, including an edit not yet saved', async () => {
    vi.useFakeTimers();
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'first' });
    store.updateComposer(composers(store)[0].id, { subject: 'typed just before the 401' });
    window.dispatchEvent(new CustomEvent('session-cleared', { detail: { reason: 'expired' } }));
    expect(composers(store)).toEqual([]);
    expect(storedDrafts('ada').map((c: any) => c.subject)).toEqual(['typed just before the 401']);
  });

  it('clears no windows quietly, announcing no change', () => {
    signIn('ada');
    const store = makeStore();
    const changes: Event[] = [];
    store.addEventListener('change', e => changes.push(e));
    store.clearAllComposers();
    expect(changes).toHaveLength(0);
  });

  it('clears the windows for the login screen without touching what is stored', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'keep me' });
    store.clearAllComposers();
    expect(composers(store)).toEqual([]);
    expect(storedDrafts('ada')).toHaveLength(1);
  });

  it('keeps on disk an edit waiting as the login screen clears the windows, however the page then goes', async () => {
    // The clear left the waiting write armed: it wrote the emptied list half
    // a second later, and so did the write as the page went, over the drafts
    // the clear means to keep.
    vi.useFakeTimers();
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'Engines' });
    store.updateComposer(composers(store)[0].id, { subject: 'Engines and looms' });

    store.clearAllComposers();
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event('pagehide'));

    expect(storedDrafts('ada').map((c: any) => c.subject)).toEqual(['Engines and looms']);
  });

  it('leaves the drafts on disk alone when it is asked to write with no window open', () => {
    // As the update offer's Reload asks on the login screen, after the
    // windows were cleared from memory: it wrote the empty list over them.
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'keep me' });
    store.clearAllComposers();

    expect(store.persistNow()).toBe(true);
    expect(storedDrafts('ada').map((c: any) => c.subject)).toEqual(['keep me']);
  });

  it('writes an edit not yet saved as the page goes', () => {
    // The store writes half a second after the last change, and a reload or
    // a closed tab within it took that much of what was typed with it.
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'Engines' });
    store.updateComposer(composers(store)[0].id, { subject: 'Engines and looms' });

    window.dispatchEvent(new Event('pagehide'));

    expect(storedDrafts('ada').map((c: any) => c.subject)).toEqual(['Engines and looms']);
  });

  it('keeps the pending edit when the login screen clears the composers before departure', () => {
    vi.useFakeTimers();
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'Engines' });
    store.updateComposer(composers(store)[0].id, { subject: 'Engines and looms' });

    store.clearAllComposers();
    window.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(501);

    expect(composers(store)).toEqual([]);
    expect(storedDrafts('ada').map((c: any) => c.subject)).toEqual(['Engines and looms']);
  });

  it('a reload with no composers on the login screen leaves the stored drafts alone', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'keep me' });
    store.clearAllComposers();

    expect(store.persistNow()).toBe(true);

    expect(storedDrafts('ada').map((c: any) => c.subject)).toEqual(['keep me']);
  });

  it('writes nothing as the page goes when no save is pending', () => {
    // The login screen clears the windows from memory only, and a sign-out
    // erases the disk copy: written as the page went, the emptied list would
    // have replaced the drafts on disk, and an erased draft come back.
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'keep me' });
    store.clearAllComposers();
    window.dispatchEvent(new Event('pagehide'));
    expect(storedDrafts('ada').map((c: any) => c.subject)).toEqual(['keep me']);

    signIn('grace');
    const other = makeStore();
    other.openComposer({ subject: 'first' });
    other.updateComposer(composers(other)[0].id, { subject: 'edited' });
    window.dispatchEvent(new CustomEvent('session-cleared'));
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('alps_compose_drafts_grace')).toBeNull();
  });
});

describe('opening a composer', () => {
  it('appends the user\'s own signature in their chosen format', () => {
    signIn('ada', { signature: 'Ada\nEngines', composeFormat: 'text' });
    const store = makeStore();
    store.openComposer();
    const [c] = composers(store);
    expect(c.format).toBe('text');
    expect(c.text).toBe('\n\n-- \nAda\nEngines\n');
    expect(c.html).toContain('<div class="alps-signature">-- <br>Ada<br>Engines</div>');
  });

  it('opens at the normal size unless the user chose maximized', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer();
    expect(composers(store)[0].expanded).toBe(false);
  });

  it('opens maximized when the user chose that, one window at a time', () => {
    signIn('ada', { composeMaximized: true });
    const store = makeStore();
    store.openComposer({ subject: 'first' });
    expect(composers(store)[0].expanded).toBe(true);

    store.openComposer({ subject: 'second' });
    const bySubject = Object.fromEntries(composers(store).map(c => [c.subject, c.expanded]));
    expect(bySubject).toEqual({ first: false, second: true });
  });

  it('leaves a phone\'s composer alone, which fills the screen as it is', () => {
    signIn('ada', { composeMaximized: true });
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    try {
      const store = makeStore();
      store.openComposer();
      expect(composers(store)[0].expanded).toBe(false);
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    }
  });

  it('writes the signature into the HTML as the text it is, never as markup', () => {
    signIn('ada', { signature: 'Ada <ada@example.com>\r\nR&D <b>dept</b>\n<img src=x onerror="steal()">' });
    const store = makeStore();
    store.openComposer();
    const [c] = composers(store);
    const sig = new DOMParser().parseFromString(c.html!, 'text/html').querySelector('.alps-signature')!;
    expect([...sig.children].map((el) => el.tagName)).toEqual(['BR', 'BR', 'BR']);
    expect(sig.textContent).toBe('-- Ada <ada@example.com>R&D <b>dept</b><img src=x onerror="steal()">');
    expect(c.text).toContain('-- \nAda <ada@example.com>\r\nR&D <b>dept</b>\n');
  });

  it('uses formatted signatures only in HTML, keeping just inline formatting and safe links', () => {
    signIn('ada', { signature: {
      text: 'Ada\nEngines',
      html: '<strong onclick="go()">Ada</strong><br><a href="https://example.org">Engines</a>'
        + '<script>bad()</script>',
    } });
    const store = makeStore();
    store.openComposer();
    const [c] = composers(store);
    expect(c.text).toBe('\n\n-- \nAda\nEngines\n');
    expect(c.html).toContain('<strong>Ada</strong><br><a href="https://example.org">Engines</a>');
    expect(c.html).not.toMatch(/onclick|bad|<img|script/);
  });

  it('carries a signature logo inline until the first save, with no file in plain text or after removal', () => {
    const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    signIn('ada', { signature: { text: 'Ada', html: `Ada<img src="${src}" width="120">` } });
    const store = makeStore();
    store.openComposer({ attachments: [{ partPath: '2', filename: 'report.pdf' }] });
    const [c] = composers(store);
    expect(c.attachments).toHaveLength(2);
    const logo = c.attachments!.find(a => a.inline);
    expect(c.html).toContain(`src="cid:${logo.contentId}"`);
    expect(c.html).toContain('width="120"');
    expect(c.html).not.toMatch(/data:|height=|style=/);
    const posted = (updates = {}) => {
      const form = new FormData();
      appendAttachmentFields(form, { ...c, ...updates });
      return form;
    };
    expect(JSON.parse(String(posted().get('signature_images')))).toEqual({ [logo.contentId]: src });
    expect(posted().get('prev_attachments')).toBe('2');
    expect(posted({ format: 'text' }).has('signature_images')).toBe(false);
    expect(posted({ html: '<p>Edited</p>' }).has('signature_images')).toBe(false);
    const attachments = reconcileSavedAttachments(c.attachments!, c.attachments!, [
      { partPath: '1.2', inline: true, source: { signatureCID: logo.contentId } },
    ]);
    expect(posted({ attachments }).has('signature_images')).toBe(false);
    expect(posted({ attachments }).get('inline_attachments')).toBe('1.2');
  });

  it('keeps the tables, styles and web images of a signature, without what runs', () => {
    const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    const cell = '<td style="padding:4px">Ada</td>';
    signIn('ada', { signature: {
      text: 'Ada',
      html: `<table><tbody><tr onclick="unsafe()">${cell}<td><img src="https://example.org/logo.png"><img src="${src}">`
        + '<img src="file:///logo.png"><a href="javascript:unsafe()">!</a></td></tr></tbody></table><script>unsafe()</script>',
    } });
    const store = makeStore();
    store.openComposer();
    const [c] = composers(store);
    expect(c.text).toBe('\n\n-- \nAda\n');
    expect(c.html).toContain('<div class="alps-signature" data-alps-signature="">-- <br><table>');
    expect(c.html).toContain(cell);
    expect(c.html).toContain('<img src="https://example.org/logo.png">');
    expect(c.attachments).toHaveLength(1);
    expect(c.html).toContain(`<img src="cid:${c.attachments![0].contentId}">`);
    // No word here that the random ID in the image's cid: could spell.
    expect(c.html).not.toMatch(/unsafe|script|file:|data:/);
  });

  it('adds no signature to a draft being reopened, and reuses its window', () => {
    signIn('ada', { signature: 'Ada' });
    const store = makeStore();
    store.openComposer({ draftUid: '9', text: 'body' });
    store.openComposer({ draftUid: '9', text: 'body' });
    expect(composers(store)).toHaveLength(1);
    expect(composers(store)[0].text).toBe('body');
  });

  it('adds no signature to a message edited as new, which has the one it was sent with', () => {
    signIn('ada', { signature: 'Ada' });
    const store = makeStore();
    store.openComposer({ text: 'body', html: '<p>body</p>' }, { signature: 'none' });
    expect(composers(store)[0]).toMatchObject({ text: 'body', html: '<p>body</p>', attachments: [], dirty: false });
  });

  it('drops no-reply recipients', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ to: ['noreply@example.com', 'Charles <charles@example.com>'], cc: ['MAILER-DAEMON@example.com'] });
    expect(composers(store)[0]).toMatchObject({ to: ['Charles <charles@example.com>'], cc: [] });
  });

  it('opens at most three windows on a desktop, and one on a phone', () => {
    signIn('ada');
    const store = makeStore();
    for (let i = 0; i < 5; i++) store.openComposer({ subject: String(i) });
    expect(composers(store)).toHaveLength(3);

    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
    try {
      const phone = makeStore();
      phone.clearAllComposers();
      phone.openComposer({ subject: 'a' });
      phone.openComposer({ subject: 'b' });
      expect(composers(phone)).toHaveLength(1);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    }
  });
});

/**
 * With three windows open, the click that would open a fourth.
 *
 * It did nothing, whichever way it was made: Reply, a contact's address and
 * the `c` key all looked broken, and only the sidebar's button was dimmed.
 */
describe('a fourth window', () => {
  /** A store with three windows, C the one used last, and what it asked for. */
  function threeOpen() {
    signIn('ada');
    const store = makeStore();
    for (const subject of ['A', 'B', 'C']) store.openComposer({ subject });
    const refused = vi.fn();
    const focused: string[] = [];
    store.addEventListener('composer-limit', refused);
    store.addEventListener('focus-composer', e => focused.push(store.getComposer((e as CustomEvent).detail.id)!.subject!));
    const window = (subject: string) => composers(store).find(c => c.subject === subject)!;
    const front = () => [...composers(store)].sort((a, b) => b.zIndex! - a.zIndex!)[0].subject;
    return { store, refused, focused, window, front };
  }

  it('is refused for the one used last, which takes the keyboard', () => {
    const { store, refused, focused, window, front } = threeOpen();
    store.bringComposerToFront(window('A').id);
    store.updateComposer(window('A').id, { minimized: true });
    store.openComposer();
    expect(composers(store).map(c => c.subject)).toEqual(['A', 'B', 'C']);
    expect(window('A').minimized).toBe(false);
    expect(front()).toBe('A');
    expect(focused).toEqual(['A']);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('leaves the keyboard alone when it was to hold a reply, or a message to someone', () => {
    // What is typed after Reply would go into a message to somebody else.
    const { store, refused, focused, window, front } = threeOpen();
    store.updateComposer(window('C').id, { minimized: true });
    store.openComposer({ to: ['charles@example.com'], subject: 'Re: Engines' });
    expect(window('C').minimized).toBe(false);
    expect(front()).toBe('C');
    expect(window('C').to).toEqual([]);
    expect(focused).toEqual([]);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('brings no window forward that is being sent, or closing behind an upload', () => {
    const { store, focused, window, front } = threeOpen();
    store.updateComposer(window('B').id, { closing: true });
    store.openComposer({ subject: 'D' });
    store.updateComposer(window('D').id, { isSending: true, minimized: true });
    store.updateComposer(window('C').id, { isSending: true, minimized: true });
    store.bringComposerToFront(window('B').id);
    store.openComposer();
    expect(front()).toBe('A');
    expect(focused).toEqual(['A']);
    expect(window('C')).toMatchObject({ isSending: true, minimized: true });
    expect(window('B').closing).toBe(true);
  });

  it('is still refused aloud when every window is being sent', () => {
    const { store, refused, focused, window } = threeOpen();
    for (const subject of ['A', 'B', 'C']) store.updateComposer(window(subject).id, { isSending: true, minimized: true });
    store.openComposer();
    expect(composers(store).every(c => c.isSending && c.minimized)).toBe(true);
    expect(focused).toEqual([]);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('takes a maximized window off the one brought forward', () => {
    const { store, window, front } = threeOpen();
    store.updateComposer(window('A').id, { expanded: true });
    store.openComposer();
    expect(front()).toBe('C');
    expect(window('A').expanded).toBe(false);
  });

  it('marks nothing as edited', () => {
    const { store, window } = threeOpen();
    store.updateComposer(window('C').id, { minimized: true });
    store.openComposer();
    expect(composers(store).map(c => c.dirty)).toEqual([false, false, false]);
  });

  it('is not refused for a draft that is open already', () => {
    const { store, refused, window, front } = threeOpen();
    store.updateComposer(window('A').id, { draftUid: '7' });
    store.openComposer({ draftUid: '7', subject: 'A' });
    expect(front()).toBe('A');
    expect(refused).not.toHaveBeenCalled();
  });
});

/**
 * A window closed while one of its files uploads is hidden, and stays in the
 * store until its draft is stored. It went on counting as an open one: a
 * phone, which has one place, opened nothing until the upload ended (#1424).
 */
describe('a window closing behind an upload', () => {
  const closing = (store: ComposeStore, subject: string) =>
    store.updateComposer(composers(store).find(c => c.subject === subject)!.id, { closing: true });

  it('leaves its place to the next one, on a phone', () => {
    signIn('ada');
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    try {
      const store = makeStore();
      store.openComposer({ subject: 'A' });
      closing(store, 'A');
      store.openComposer({ subject: 'B' });
      expect(composers(store).map(c => c.subject)).toEqual(['A', 'B']);
      expect(composers(store)[0].closing).toBe(true);

      // One place still: the one on screen is the one brought forward.
      store.openComposer({ subject: 'C' });
      expect(composers(store).map(c => c.subject)).toEqual(['A', 'B']);
      expect(composers(store)[1].zIndex).toBeGreaterThan(composers(store)[0].zIndex!);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    }
  });

  it('leaves its place to the next one, on a wide screen', () => {
    signIn('ada');
    const store = makeStore();
    const refused = vi.fn();
    store.addEventListener('composer-limit', refused);
    for (const subject of ['A', 'B', 'C']) store.openComposer({ subject });
    closing(store, 'B');
    store.openComposer({ subject: 'D' });
    expect(composers(store).map(c => c.subject)).toEqual(['A', 'B', 'C', 'D']);
    expect(refused).not.toHaveBeenCalled();

    store.openComposer({ subject: 'E' });
    expect(composers(store)).toHaveLength(4);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('comes back when its draft is opened again', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ draftUid: '7', subject: 'A' });
    store.updateComposer(composers(store)[0].id, { minimized: true });
    closing(store, 'A');
    store.openComposer({ draftUid: '7', subject: 'A' });
    expect(composers(store)).toHaveLength(1);
    expect(composers(store)[0]).toMatchObject({ closing: false, minimized: false });
  });
});

describe('editing', () => {
  it('marks a composer dirty for a real change, not for text equal to what it started with', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ text: 'hello' });
    const id = composers(store)[0].id;
    store.updateComposer(id, { text: '  hello  ' });
    expect(composers(store)[0].dirty).toBe(false);
    store.updateComposer(id, { to: ['charles@example.com'] });
    expect(composers(store)[0].dirty).toBe(true);
    store.updateComposer(id, { dirty: false });
    expect(composers(store)[0].dirty).toBe(false);
  });

  it.each([
    ['bold over unchanged words', { html: '<p><strong>body</strong></p>' }],
    ['a switch to plain text', { format: 'text' as const }],
  ])('marks %s as unsaved', (_name, edit) => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ text: 'body', html: '<p>body</p>', format: 'html', draftUid: '7' });
    const id = composers(store)[0].id;
    store.updateComposer(id, { text: 'body', ...edit });
    expect(composers(store)[0].dirty).toBe(true);
  });

  it('marks an edit back to the opening text as unsaved once a draft is stored', () => {
    // The stored draft holds the intermediate text, so going back is a change.
    signIn('ada');
    const store = makeStore();
    store.openComposer({ text: 'original', draftUid: '7' });
    const id = composers(store)[0].id;
    store.updateComposer(id, { text: 'intermediate' });
    store.updateComposer(id, { draftUid: '8', dirty: false });
    store.updateComposer(id, { text: 'original' });
    expect(composers(store)[0].dirty).toBe(true);
  });

  it('leaves a saved revision clean when the editor reports the text it already has', () => {
    signIn('ada');
    const store = makeStore();
    store.openComposer({ text: 'original', draftUid: '7' });
    const id = composers(store)[0].id;
    store.updateComposer(id, { text: 'intermediate' });
    store.updateComposer(id, { draftUid: '8', dirty: false });
    store.updateComposer(id, { text: 'intermediate' });
    expect(composers(store)[0].dirty).toBe(false);
  });

  it('saves edits after a pause rather than on every keystroke', async () => {
    vi.useFakeTimers();
    signIn('ada');
    const store = makeStore();
    store.openComposer({ subject: 'a' });
    const id = composers(store)[0].id;
    store.updateComposer(id, { subject: 'ab' });
    store.updateComposer(id, { subject: 'abc' });
    expect(storedDrafts('ada')[0].subject).toBe('a');
    await vi.advanceTimersByTimeAsync(500);
    expect(storedDrafts('ada')[0].subject).toBe('abc');
  });
});

describe('saving everything at sign-out', () => {
  it('keeps an unfinished custom sender locally until it can be saved with the draft', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue({ uid: '1', mailbox: 'Drafts' });
    store.openComposer({ subject: 'work' });
    const id = composers(store)[0].id;
    store.updateComposer(id, { customFrom: '' });
    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);
    expect(saveDraft).not.toHaveBeenCalled();
    expect(storedDrafts('ada@example.com')[0].customFrom).toBe('');
    store.updateComposer(id, { customFrom: 'ada.work@example.com' });
    await store.saveAllDirtyDrafts();
    expect(saveDraft.mock.calls[0][0].get('from')).toBe('ada.work@example.com');
  });

  it('saves each composer worth saving, and keeps open the one the server refused', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ uid: '1', mailbox: 'Drafts' });
    store.openComposer({ subject: 'with a recipient', to: ['charles@example.com'] });
    store.openComposer({ subject: '' });
    store.openComposer({ subject: 'a subject only' });
    for (const c of composers(store)) store.updateComposer(c.id, { dirty: true });

    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);
    expect(saveDraft).toHaveBeenCalledTimes(2);
    // The refused one is still on screen, and on disk, not saving.
    expect(composers(store).map(c => c.subject)).toEqual(['with a recipient']);
    expect(composers(store)[0].isSaving).toBe(false);
    expect(storedDrafts('ada@example.com').map((c: any) => c.subject)).toEqual(['with a recipient']);
  });

  it('closes every composer once all of them are stored, untouched ones unsaved', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue({ uid: '1', mailbox: 'Drafts' });
    store.openComposer({ subject: 'Re: an opened reply', to: ['charles@example.com'], text: 'quote' });
    store.openComposer({ subject: 'edited', to: ['charles@example.com'] });
    store.updateComposer(composers(store)[1].id, { text: 'written' });

    await store.saveAllDirtyDrafts();

    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(composers(store)).toEqual([]);
  });

  it('saves a stored draft emptied to blank, rather than closing it with Drafts holding what was taken out', async () => {
    // A reopened draft with its recipients and subject removed, its text as
    // it opened, reads as blank. Taken for nothing to save, it was closed,
    // and Drafts kept the recipients and the subject.
    signIn('ada@example.com');
    const store = makeStore();
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue({ uid: '8', mailbox: 'Drafts' });
    store.openComposer({ draftUid: '7', draftMailbox: 'Drafts', subject: 'Engines', to: ['charles@example.com'], text: 'Notes' });
    store.updateComposer(composers(store)[0].id, { to: [], subject: '' });

    await store.saveAllDirtyDrafts();

    expect(saveDraft).toHaveBeenCalledTimes(1);
    const form = saveDraft.mock.calls[0][0] as FormData;
    expect(form.get('draft_uid')).toBe('7');
    expect(['to', 'subject', 'text'].map(field => form.get(field))).toEqual(['', '', 'Notes']);
    expect(composers(store)).toEqual([]);
  });

  it('keeps open a composer refused over an upload the server no longer holds, with that file to add again', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    vi.spyOn(messageOperations, 'saveDraft').mockRejectedValue(new MissingUploadsError(['u1']));
    store.openComposer({ subject: 'Notes', to: ['charles@example.com'], attachments: [{ filename: 'notes.txt', size: 16, uuid: 'u1' }] });
    store.updateComposer(composers(store)[0].id, { dirty: true });

    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);

    expect(composers(store)).toHaveLength(1);
    expect(composers(store)[0]).toMatchObject({ isSaving: false, attachments: [{ filename: 'notes.txt', size: 16, missing: true }] });
    expect(composers(store)[0].attachments![0].uuid).toBeUndefined();
  });

  it('leaves a send in its undo window, and an upload, to the user rather than storing them', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue({ uid: '1', mailbox: 'Drafts' });
    store.openComposer({ subject: 'sending', to: ['charles@example.com'], text: 'hi' });
    store.openComposer({ subject: 'uploading', to: ['charles@example.com'], text: 'hi' });
    const [sending, uploading] = composers(store);
    store.updateComposer(sending.id, { isSending: true, dirty: true });
    store.updateComposer(uploading.id, { attachments: [{ _tempId: 't1', uploading: true }] });

    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);

    expect(saveDraft).not.toHaveBeenCalled();
    expect(composers(store).map(c => c.subject)).toEqual(['sending', 'uploading']);
  });

  it.each([false, true])('retains a missing-file reminder through sign-out recovery with dirty=%s', async (dirty) => {
    signIn('ada@example.com');
    const store = makeStore();
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue({ uid: '8', mailbox: 'Drafts', attachments: [] });
    store.openComposer({ draftUid: '7', subject: 'Notes', dirty, attachments: [{ filename: 'notes.txt', size: 16, missing: true }] });

    const failure = await store.saveAllDirtyDrafts().catch((e: DraftFlushError) => e);

    expect(failure).toBeInstanceOf(DraftFlushError);
    expect(saveDraft).not.toHaveBeenCalled();
    expect(composers(store)).toHaveLength(1);
    (failure as DraftFlushError).keepRecoveryCopy();
    window.dispatchEvent(new CustomEvent('session-cleared'));
    expect(composers(store)).toEqual([]);
    announceUser();
    expect(composers(store)[0]).toMatchObject({ dirty, attachments: [{ filename: 'notes.txt', size: 16, missing: true }] });
  });

  it('uses saved attachment sources after a concurrent edit cancels sign-out, preserving later additions and removals', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    store.openComposer({ draftUid: '7', draftMailbox: 'Drafts', subject: 'Notes', dirty: true, attachments: [
      { filename: 'notes.txt', size: 16, uuid: 'u1' },
      { name: 'ledger.txt', size: 16, partPath: '2' },
      { filename: 'removed.txt', size: 16, uuid: 'u2' },
    ] });
    const id = composers(store)[0].id;
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft').mockImplementationOnce(async () => {
      store.updateComposer(id, { text: 'More notes', attachments: [
        ...store.getComposer(id)!.attachments!.slice(0, 2),
        { filename: 'added.txt', size: 16, uuid: 'u3' },
      ] });
      return { uid: '8', mailbox: 'Drafts', attachments: [
        { name: 'notes.txt', size: 16, partPath: '2', source: { uuid: 'u1' } },
        { name: 'ledger.txt', size: 16, partPath: '3', source: { partPath: '2' } },
        { name: 'removed.txt', size: 16, partPath: '4', source: { uuid: 'u2' } },
      ] };
    });

    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);
    expect(store.getComposer(id)).toMatchObject({ draftUid: '8', dirty: true, text: 'More notes', attachments: [
      { name: 'notes.txt', partPath: '2' },
      { name: 'ledger.txt', partPath: '3' },
      { filename: 'added.txt', uuid: 'u3' },
    ] });
    expect(store.getComposer(id)?.attachments?.map(a => a.uuid)).toEqual([undefined, undefined, 'u3']);

    saveDraft.mockResolvedValueOnce({ uid: '9', mailbox: 'Drafts' });
    await store.saveAllDirtyDrafts();
    const form = saveDraft.mock.calls[1][0] as FormData;
    expect(form.get('draft_uid')).toBe('8');
    expect(form.get('prev_attachments')).toBe('2,3');
    expect(form.get('attachment-uuids')).toBe('u3');
    expect(composers(store)).toEqual([]);
  });

  it('moves the opening text with content the composer made itself, and only while it is the opening text', async () => {
    const store = makeStore();
    store.openComposer({ subject: 'Re: Engines', to: ['ada@example.com'], text: '> the figures', html: '<p>quote</p>', format: 'html' });
    const id = composers(store)[0].id;

    store.updateComposer(id, { text: 'the figures', html: '<p>quote</p><p></p>' }, { edit: false });
    expect(composers(store)[0]).toMatchObject({ initialText: 'the figures', initialHtml: '<p>quote</p><p></p>', dirty: false });

    store.updateComposer(id, { text: 'Agreed. the figures', html: '<p>Agreed.</p><p>quote</p><p></p>' });
    store.updateComposer(id, { text: 'Agreed. the figures', html: '<p>Agreed.</p><p>quote</p>' }, { edit: false });
    expect(composers(store)[0]).toMatchObject({ initialText: 'the figures', initialHtml: '<p>quote</p><p></p>', dirty: true });
  });

  it('keeps open a composer edited while its save was out, knowing the draft it stored', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    store.openComposer({ subject: 'Engines', to: ['charles@example.com'], text: 'first' });
    const id = composers(store)[0].id;
    store.updateComposer(id, { text: 'first draft' });
    vi.spyOn(messageOperations, 'saveDraft').mockImplementationOnce(async () => {
      store.updateComposer(id, { text: 'first draft, and more' });
      return { uid: '8', mailbox: 'Drafts' };
    });

    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);

    expect(composers(store)[0]).toMatchObject({ text: 'first draft, and more', dirty: true, draftUid: '8', draftMailbox: 'Drafts' });
  });

  it('keeps open a reopened draft edited while its save was out, its quote shown from the draft it stored', async () => {
    // Its quote's images are read from the draft, which the save replaced.
    signIn('ada@example.com');
    const store = makeStore();
    const structure = { Children: [{ Type: 'text', Subtype: 'html' }, { ID: '<chart@remote.test>' }] };
    store.openComposer({
      subject: 'Engines', to: ['charles@example.com'], text: 'first', draftUid: '7', draftMailbox: 'Drafts',
      quoteSource: { mailbox: 'Drafts', uid: '7', structure: {} },
    });
    const id = composers(store)[0].id;
    store.updateComposer(id, { text: 'first draft' });
    vi.spyOn(messageOperations, 'saveDraft').mockImplementationOnce(async () => {
      store.updateComposer(id, { text: 'first draft, and more' });
      return { uid: '8', mailbox: 'Drafts', structure } as any;
    });

    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);

    expect(composers(store)[0]).toMatchObject({ draftUid: '8', quoteSource: { mailbox: 'Drafts', uid: '8', structure } });
  });

  it('keeps the unsaved drafts on disk through a sign-out it was told to keep them for', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue(null);
    store.openComposer({ subject: 'offline', to: ['charles@example.com'] });
    store.updateComposer(composers(store)[0].id, { dirty: true });

    const failure = await store.saveAllDirtyDrafts().catch((e: DraftFlushError) => e);
    (failure as DraftFlushError).keepRecoveryCopy();
    window.dispatchEvent(new CustomEvent('session-cleared'));

    expect(composers(store)).toEqual([]);
    expect(storedDrafts('ada@example.com').map((c: any) => c.subject)).toEqual(['offline']);
    // For that sign-out only: the next one erases as before.
    announceUser();
    expect(composers(store).map(c => c.subject)).toEqual(['offline']);
    window.dispatchEvent(new CustomEvent('session-cleared'));
    expect(storedDrafts('ada@example.com')).toBeNull();
  });

  it('erases them as before when the user does not ask to keep them', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue(null);
    store.openComposer({ subject: 'offline', to: ['charles@example.com'] });
    store.updateComposer(composers(store)[0].id, { dirty: true });

    await expect(store.saveAllDirtyDrafts()).rejects.toBeInstanceOf(DraftFlushError);
    window.dispatchEvent(new CustomEvent('session-cleared'));

    expect(storedDrafts('ada@example.com')).toBeNull();
  });

  it('offers no keeping once the account has changed under the flush', async () => {
    signIn('ada@example.com');
    const store = makeStore();
    store.openComposer({ subject: 'Engines', to: ['charles@example.com'] });
    store.updateComposer(composers(store)[0].id, { dirty: true });
    vi.spyOn(messageOperations, 'saveDraft').mockImplementationOnce(async () => {
      window.dispatchEvent(new CustomEvent('session-cleared'));
      signIn('bob@example.com');
      announceUser();
      return { uid: '8', mailbox: 'Drafts' };
    });

    const failure = await store.saveAllDirtyDrafts().catch((e: DraftFlushError) => e);
    expect(failure).toBeInstanceOf(DraftFlushError);
    store.openComposer({ subject: 'Bob\'s' });
    expect(storedDrafts('bob@example.com')).toHaveLength(1);
    // Armed for Ada, it would spare Bob's drafts at Bob's sign-out.
    (failure as DraftFlushError).keepRecoveryCopy();
    window.dispatchEvent(new CustomEvent('session-cleared'));

    expect(storedDrafts('bob@example.com')).toBeNull();
  });

  it('adds the user to Bcc once, however their address is spelled, and sets Reply-To', async () => {
    signIn('ada@example.com', { bccMyself: true, replyTo: 'team@example.com' });
    const store = makeStore();
    const saveDraft = vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue({ uid: '1', mailbox: 'Drafts' });
    store.openComposer({ subject: 'already there', bcc: ['"Me" <ADA@example.com>'] });
    store.openComposer({ subject: 'not there' });
    for (const c of composers(store)) store.updateComposer(c.id, { dirty: true });
    await store.saveAllDirtyDrafts();

    const forms = saveDraft.mock.calls.map((call) => call[0] as FormData);
    expect(forms.map((f) => f.get('bcc'))).toEqual(['"Me" <ADA@example.com>', 'ada@example.com']);
    expect(forms.every((f) => f.get('reply_to') === 'team@example.com' && f.get('save_as_draft') === '1')).toBe(true);
  });
});

describe('bareAddress', () => {
  it('reduces any spelling of an address to its lower-cased mailbox', () => {
    expect(bareAddress('"Me" <ME@Example.com>')).toBe('me@example.com');
    expect(bareAddress('  Ada@Example.COM ')).toBe('ada@example.com');
    expect(bareAddress('Charles <charles@example.com> ')).toBe('charles@example.com');
  });
});

describe('where the signature goes', () => {
  it('goes above the opening text by default, as a reply has its quote below it', () => {
    signIn('ada', { signature: 'Ada' });
    const store = makeStore();
    store.openComposer({ text: '> quoted', html: '<blockquote>quoted</blockquote>' });
    const [c] = composers(store);
    expect(c.text).toBe('\n\n-- \nAda\n> quoted');
    expect(c.html).toBe('<br><br><div class="alps-signature">-- <br>Ada</div><blockquote>quoted</blockquote>');
  });

  it('goes below text the user is to send as it was written, as a mailto: body', () => {
    signIn('ada', { signature: 'Ada' });
    const store = makeStore();
    store.openComposer({ text: 'hello', html: '<p>hello</p>' }, { signature: 'below' });
    const [c] = composers(store);
    expect(c.text).toBe('hello\n\n-- \nAda');
    expect(c.html).toBe('<p>hello</p><br><br><div class="alps-signature">-- <br>Ada</div>');
  });
});
