/**
 * Floating composer window geometry, state transitions, and store z-index rules.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, click, flush, mount, shadow } from './helpers/dom';
import { ComposeStore, type ComposerInstance } from '../src/store/compose-store';
import '../src/components/alps-icon-btn';
import '../src/components/alps-floating-composer';

// See floating-composer-send.test.ts: the picker builds its grid on connect.
vi.mock('unicode-emoji-picker', () => ({ defineUnicodeEmojiPicker: () => {} }));

type El = HTMLElement & Record<string, any>;

const i18nStore = Object.assign(new EventTarget(), {
  t: (key: string) => key,
  getLanguage: () => 'en',
  getIntlLanguage: () => 'en',
});

const stores: ComposeStore[] = [];
function makeStore(): ComposeStore {
  const store = new ComposeStore();
  stores.push(store);
  return store;
}

function mockStoreFor(instance: ComposerInstance) {
  return {
    getState: () => ({ activeComposers: [instance] }),
    getComposer: (id: string) => (id === instance.id ? instance : undefined),
    updateComposer: vi.fn((id: string, updates: Partial<ComposerInstance>) => {
      if (id === instance.id) Object.assign(instance, updates);
    }),
    bringComposerToFront: vi.fn(),
    closeComposer: vi.fn(),
  };
}

function signIn(user = 'ada@example.com') {
  localStorage.setItem('alps_active_user', user);
  localStorage.setItem(`alps_settings_${user}`, JSON.stringify({ loginUsername: user }));
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  for (const store of stores.splice(0)) {
    const s = store as any;
    window.removeEventListener('session-cleared', s.handleSessionCleared);
    window.removeEventListener('user-logged-in', s.adoptSession);
    window.removeEventListener('alps-active-user-changed', s.adoptSession);
    window.removeEventListener('pagehide', s.flushOnPageHide);
    if (s.saveTimeout !== null) window.clearTimeout(s.saveTimeout);
  }
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('maximized and mobile geometry', () => {
  it('uses CSS viewport sizing with 24px margins when maximized on desktop, including short viewports and discard confirm', async () => {
    const instance: ComposerInstance = {
      id: 'c1', to: ['ada@example.com'], subject: 'Hi', text: 'Body', format: 'text', expanded: true,
    };
    const el = await mount<El>('alps-floating-composer', {
      instance, composeStore: mockStoreFor(instance), i18nStore, windowWidth: 1440, windowHeight: 900,
    });

    expect(el.hasAttribute('expanded')).toBe(true);
    expect(el.hasAttribute('minimized')).toBe(false);
    expect(el.shadowRoot!.querySelector('.backdrop')).not.toBeNull();
    expect(el.style.width).toBe('calc(100% - 48px)');
    expect(el.style.height).toBe('calc(100dvh - 48px)');
    expect(el.style.left).toBe('24px');
    expect(el.style.top).toBe('24px');
    expect(el.style.zIndex).toBe('30000');

    el.windowHeight = 40;
    el.showDiscardConfirm = true;
    await el.updateComplete;

    expect(el.hasAttribute('expanded')).toBe(true);
    expect(el.style.width).toBe('calc(100% - 48px)');
    expect(el.style.height).toBe('calc(100dvh - 48px)');
    expect(el.style.left).toBe('24px');
    expect(el.style.top).toBe('24px');
    expect(el.style.zIndex).toBe('30000');
  });

  it('uses full-screen mobile layout and clears expanded, minimized, and backdrop at <= 768px', async () => {
    const instance: ComposerInstance = {
      id: 'c1', to: ['ada@example.com'], subject: 'Hi', text: 'Body', format: 'text',
      expanded: true, minimized: true,
    };
    const el = await mount<El>('alps-floating-composer', {
      instance, composeStore: mockStoreFor(instance), i18nStore, windowWidth: 768, windowHeight: 800,
    });

    expect(el.hasAttribute('expanded')).toBe(false);
    expect(el.hasAttribute('minimized')).toBe(false);
    expect(el.shadowRoot!.querySelector('.backdrop')).toBeNull();
    expect(el.style.width).toBe('100%');
    expect(el.style.height).toBe('100dvh');
    expect(el.style.left).toBe('0px');
    expect(el.style.top).toBe('0px');
    expect(el.style.zIndex).toBe('30000');

    // Also when only expanded was set before resizing down to mobile.
    instance.minimized = false;
    el.requestUpdate();
    await el.updateComplete;
    expect(el.hasAttribute('expanded')).toBe(false);
    expect(el.shadowRoot!.querySelector('.backdrop')).toBeNull();
  });
});

describe('docked geometry', () => {
  it('clamps docked height to available viewport height so top never goes negative', async () => {
    const instance: ComposerInstance = {
      id: 'c1', to: [], subject: '', text: '', format: 'text',
    };
    const el = await mount<El>('alps-floating-composer', {
      instance, composeStore: mockStoreFor(instance), i18nStore, windowWidth: 1280, windowHeight: 400,
    });

    expect(el.style.height).toBe('400px');
    expect(el.style.top).toBe('0px');
  });

  it.each(['ltr', 'rtl'])('keeps open docked composers inside the viewport in %s, including at 769px with a minimized composer', async (direction) => {
    const mountDocked = async (windowWidth: number, totalOpen: number, openIndex: number, totalMinimized: number) => {
      const instance: ComposerInstance = { id: `c_${openIndex}`, to: [], subject: '', text: '', format: 'text' };
      const el = document.createElement('alps-floating-composer') as El;
      Object.assign(el, {
        instance, composeStore: mockStoreFor(instance), i18nStore,
        windowWidth, windowHeight: 900, totalOpen, openIndex, totalMinimized,
      });
      el.style.direction = direction;
      document.body.append(el);
      await el.updateComplete;
      const left = parseFloat(el.style.left);
      const width = parseFloat(el.style.width);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(windowWidth);
      el.remove();
    };

    // Two open composers on a narrow desktop width where gaps and margins matter.
    for (let i = 0; i < 2; i++) {
      await mountDocked(1000, 2, i, 0);
    }
    // Just above the mobile breakpoint with a minimized composer reserving 276px.
    await mountDocked(769, 1, 0, 1);
  });
});

describe('window controls and guards', () => {
  it('clears expanded when minimizing, and brings to front and focuses editor when restoring via button', async () => {
    signIn();
    const store = makeStore();
    store.openComposer({ subject: 'Draft A', text: 'A', format: 'text' });
    store.openComposer({ subject: 'Draft B', text: 'B', format: 'text' });
    const [a, b] = store.getState().activeComposers;
    store.updateComposer(a.id, { expanded: true });

    const elA = await mount<El>('alps-floating-composer', { instance: store.getComposer(a.id)!, composeStore: store, i18nStore });
    await click(shadow(elA, 'alps-icon-btn.minimize-btn'), elA);
    await elA.updateComplete;

    expect(store.getComposer(a.id)?.minimized).toBe(true);
    expect(store.getComposer(a.id)?.expanded).toBe(false);

    // Put B on top, then restore A via the caretUp button.
    store.bringComposerToFront(b.id);
    const body = elA.shadowRoot!.querySelector('alps-message-composer') as El;
    await body.updateComplete;
    const focusEditor = vi.spyOn(body, 'focusEditor');

    await click(shadow(elA, 'alps-icon-btn.minimize-btn'), elA);
    await elA.updateComplete;
    await flush();

    expect(store.getComposer(a.id)?.minimized).toBe(false);
    expect(store.getComposer(a.id)?.zIndex).toBeGreaterThan(store.getComposer(b.id)?.zIndex ?? 0);
    expect(focusEditor).toHaveBeenCalledWith(true);
  });

  it('un-minimizes and shows sender error when closing a minimized composer with an incomplete custom sender', async () => {
    signIn();
    const store = makeStore();
    store.openComposer({ subject: 'Hi', text: 'Body', format: 'text', customFrom: '', minimized: true });
    const [instance] = store.getState().activeComposers;

    const el = await mount<El>('alps-floating-composer', { instance, composeStore: store, i18nStore });
    expect(el.hasAttribute('minimized')).toBe(true);

    await click(shadow(el, 'alps-icon-btn[icon="x"]'), el);
    await el.updateComplete;

    expect(store.getComposer(instance.id)?.minimized).toBe(false);
    expect(el.hasAttribute('minimized')).toBe(false);
    expect(el.shadowRoot!.querySelector('#sender-error')).not.toBeNull();
  });

  it('disables header controls and ignores window actions while sending', async () => {
    signIn();
    const store = makeStore();
    store.openComposer({
      draftUid: '42', subject: 'Sending', text: 'Body', format: 'text',
      expanded: true, minimized: true, isSending: true,
    });
    const [instance] = store.getState().activeComposers;
    const updateSpy = vi.spyOn(store, 'updateComposer');
    const el = await mount<El>('alps-floating-composer', { instance, composeStore: store, i18nStore });

    const headerButtons = Array.from(el.shadowRoot!.querySelectorAll<El>('.header-actions alps-icon-btn'));
    expect(headerButtons).toHaveLength(3);
    for (const btn of headerButtons) {
      await btn.updateComplete;
      expect(btn.disabled).toBe(true);
      expect(btn.shadowRoot!.querySelector('button')?.disabled).toBe(true);
    }

    el._toggleMinimize();
    el._toggleExpand();
    await el._handleCloseClick();
    el._handleHeaderClick();

    expect(updateSpy).not.toHaveBeenCalled();

    // Re-opening the same draftUid while sending must not un-minimize it.
    store.openComposer({ draftUid: '42' });
    expect(store.getComposer(instance.id)?.minimized).toBe(true);
    expect(store.getComposer(instance.id)?.isSending).toBe(true);
  });
});

describe('compose store z-index and expanded coordination', () => {
  it('keeps zIndex bounded and treats bringing the top composer to front as a no-op', () => {
    signIn();
    const store = makeStore();
    store.openComposer({ subject: 'One' });
    store.openComposer({ subject: 'Two' });
    store.openComposer({ subject: 'Three' });
    const [one, two, three] = store.getState().activeComposers;

    const changes: Event[] = [];
    store.addEventListener('change', e => changes.push(e));

    // Already on top: no event fired.
    store.bringComposerToFront(three.id);
    expect(changes).toHaveLength(0);

    // Repeatedly shuffling keeps zIndex within [1000, 1002].
    for (let i = 0; i < 10; i++) {
      store.bringComposerToFront(one.id);
      store.bringComposerToFront(two.id);
      store.bringComposerToFront(three.id);
      const zs = store.getState().activeComposers.map(c => c.zIndex).sort();
      expect(zs).toEqual([1000, 1001, 1002]);
    }
    expect(store.getComposer(three.id)?.zIndex).toBe(1002);
  });

  it('collapses another visibly expanded composer when opening or expanding one, while preserving a minimized sending composer', () => {
    signIn();
    const store = makeStore();
    store.openComposer({ subject: 'Sending', expanded: true, minimized: true, isSending: true });
    store.openComposer({ subject: 'Open A', draftUid: 'a1' });
    const [sending, openA] = store.getState().activeComposers;

    store.updateComposer(openA.id, { expanded: true });
    expect(store.getComposer(sending.id)?.expanded).toBe(true);
    expect(store.getComposer(openA.id)?.expanded).toBe(true);

    // Opening a new composer collapses Open A, preserves Sending's expanded flag.
    store.openComposer({ subject: 'Open B', draftUid: 'b1' });
    const openB = store.getState().activeComposers[2];
    expect(store.getComposer(sending.id)?.expanded).toBe(true);
    expect(store.getComposer(openA.id)?.expanded).toBe(false);
    expect(store.getComposer(openB.id)?.expanded).toBe(false);

    // Expanding Open B and re-opening Open A by draftUid collapses Open B.
    store.updateComposer(openB.id, { expanded: true });
    expect(store.getComposer(openB.id)?.expanded).toBe(true);
    store.openComposer({ draftUid: 'a1' });
    expect(store.getComposer(openB.id)?.expanded).toBe(false);
    expect(store.getComposer(sending.id)?.expanded).toBe(true);
  });
});
