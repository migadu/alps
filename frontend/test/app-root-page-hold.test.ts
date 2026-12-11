/**
 * The page on screen stays while the next page's module loads, and while the
 * next page reads what it draws.
 *
 * Each page draws its own header, so a page drawn before its module has run is
 * an empty element: the whole window went white between the page that left
 * and the one arriving, on every first visit to Calendar. The shell keeps the
 * page that is leaving until the new one is defined, for at most PAGE_HOLD_MS,
 * and then draws the new one as it arrives.
 *
 * Calendar, Tasks and Contacts were then drawn empty, and their data appeared a
 * round trip later. Such a page is now drawn hidden, where it reads, behind the
 * page on screen, and takes over when it says it has drawn its data
 * (`utils/page-ready`), or after ARRIVAL_HOLD_MS.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registry } from '../src/plugin-registry';
import { PAGE_READY_EVENT, PAGE_SHOWN_EVENT, pageShown } from '../src/utils/page-ready';
import { cleanup, flush, mount, record } from './helpers/dom';

import '../src/components/app-root';

const FROM = 'hold-from-page';
if (!customElements.get(FROM)) customElements.define(FROM, class extends HTMLElement {});
registry.registerRoute({ path: '/hold-from', component: FROM });

type AppRoot = HTMLElement & { updateComplete: Promise<unknown> };

let next = 0;
/** A plugin page whose module defines it when `arrive` is called. */
function lazyPage() {
  const component = `hold-lazy-${++next}-page`;
  const path = `/hold-lazy-${next}`;
  let arrive!: () => void;
  const loaded = new Promise<void>(resolve => {
    arrive = () => {
      customElements.define(component, class extends HTMLElement {});
      resolve();
    };
  });
  registry.registerRoute({ path, component, load: () => loaded });
  return { component, hash: `#${path}`, arrive };
}

beforeEach(() => {
  document.cookie = 'alps_logged_in=1; path=/';
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
});

afterEach(() => {
  cleanup();
  registry.setEnabledPlugins(null, null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.cookie = 'alps_logged_in=; path=/; max-age=0';
  history.replaceState(null, '', '#/');
});

async function shell(hash: string): Promise<AppRoot> {
  history.replaceState(null, '', hash);
  const el = await mount<AppRoot>('app-root');
  await flush();
  await el.updateComplete;
  return el;
}

async function go(el: AppRoot, hash: string): Promise<void> {
  window.location.hash = hash;
  await flush();
  await flush();
  await el.updateComplete;
}

/** The page elements in the route view. */
const shown = (el: AppRoot) => [...el.shadowRoot!.querySelector('.route-view')!.children].map(child => child.localName);

describe('a page whose module is still loading', () => {
  it('leaves the page before it on screen until it is defined', async () => {
    const lazy = lazyPage();
    const root = await shell('#/hold-from');
    // The shell's table is built when it is created.
    expect(shown(root)).toEqual([FROM]);

    await go(root, lazy.hash);
    expect(shown(root)).toEqual([FROM]);

    lazy.arrive();
    await customElements.whenDefined(lazy.component);
    await flush();
    await root.updateComplete;
    expect(shown(root)).toEqual([lazy.component]);
  });

  it('is drawn as it arrives once the hold has run out', async () => {
    const lazy = lazyPage();
    const root = await shell('#/hold-from');

    await go(root, lazy.hash);
    expect(shown(root)).toEqual([FROM]);

    await new Promise(resolve => setTimeout(resolve, 350));
    await root.updateComplete;
    expect(shown(root)).toEqual([lazy.component]);
  });

  it('does not replace a page the user went back to', async () => {
    const lazy = lazyPage();
    const root = await shell('#/hold-from');

    await go(root, lazy.hash);
    await go(root, '#/hold-from');
    lazy.arrive();
    await customElements.whenDefined(lazy.component);
    await flush();
    await root.updateComplete;

    expect(shown(root)).toEqual([FROM]);
  });

  it('is drawn at once when it is the first page the app draws', async () => {
    // Nothing is on screen to keep.
    const lazy = lazyPage();
    const root = await shell(lazy.hash);
    expect(shown(root)).toEqual([lazy.component]);
  });
});

/** A page that reads what it draws, and says when it has (`utils/page-ready`). */
class ReadingPage extends HTMLElement {
  pageReady = false;
  connects = 0;
  disconnects = 0;
  connectedCallback() { this.connects++; }
  disconnectedCallback() { this.disconnects++; }
  /** Its first read lands and is drawn. */
  land() {
    this.pageReady = true;
    this.dispatchEvent(new Event(PAGE_READY_EVENT));
  }
}

/** A plugin page that reads what it draws, its module run, or run when `arrive` is called. */
function readingPage(opts: { ready?: boolean; lazy?: boolean; pluginId?: string } = {}) {
  const component = `hold-reading-${++next}-page`;
  const path = `/hold-reading-${next}`;
  const define = () => customElements.define(component, class extends ReadingPage {
    pageReady = opts.ready ?? false;
  });
  let arrive = () => {};
  if (opts.lazy) {
    const loaded = new Promise<void>(resolve => { arrive = () => { define(); resolve(); }; });
    registry.registerRoute({ path, component, load: () => loaded, pluginId: opts.pluginId });
  } else {
    define();
    registry.registerRoute({ path, component, pluginId: opts.pluginId });
  }
  return { component, hash: `#${path}`, arrive };
}

const children = (el: AppRoot) => [...el.shadowRoot!.querySelector('.route-view')!.children] as HTMLElement[];
/** The pages the user sees. */
const onScreen = (el: AppRoot) => children(el).filter(child => !child.hasAttribute('data-arriving')).map(child => child.localName);
/** The pages drawn hidden while they read. */
const arriving = (el: AppRoot) => children(el).filter(child => child.hasAttribute('data-arriving'));
const pageIn = (el: AppRoot, component: string) => el.shadowRoot!.querySelector(component) as ReadingPage | null;

async function settle(el: AppRoot): Promise<void> {
  await flush();
  await el.updateComplete;
}

describe('a page that reads what it draws', () => {
  it('reads hidden, and out of reach, while the page before it stays on screen', async () => {
    const reading = readingPage();
    const root = await shell('#/hold-from');

    await go(root, reading.hash);

    expect(onScreen(root)).toEqual([FROM]);
    const page = pageIn(root, reading.component)!;
    expect(arriving(root)).toEqual([page]);
    expect(page.connects).toBe(1);
    expect(page.inert).toBe(true);
  });

  it('takes over once it has drawn its data, without being moved', async () => {
    const reading = readingPage();
    const root = await shell('#/hold-from');
    await go(root, reading.hash);
    const page = pageIn(root, reading.component)!;

    page.land();
    await settle(root);

    expect(onScreen(root)).toEqual([reading.component]);
    expect(arriving(root)).toEqual([]);
    expect(page.inert).toBe(false);
    // Moved, it would have ended its reads and started them again.
    expect([page.connects, page.disconnects]).toEqual([1, 0]);
  });

  it('is told when it is shown, for what it waits to focus', async () => {
    const reading = readingPage();
    const root = await shell('#/hold-from');
    await go(root, reading.hash);
    const page = pageIn(root, reading.component)!;
    const shownEvents = record(page, PAGE_SHOWN_EVENT);
    let shown = false;
    void pageShown(page).then(() => { shown = true; });

    await flush();
    expect(shown).toBe(false);

    page.land();
    await settle(root);
    expect(shownEvents).toHaveLength(1);
    expect(shown).toBe(true);
    // On screen, it waits for nothing.
    await expect(pageShown(page)).resolves.toBeUndefined();
  });

  it('is shown as it is once the hold has run out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const reading = readingPage();
    const root = await shell('#/hold-from');
    await go(root, reading.hash);
    expect(onScreen(root)).toEqual([FROM]);

    // Short of the hold by more than the real time the fake clock also counts.
    await vi.advanceTimersByTimeAsync(900);
    await root.updateComplete;
    expect(onScreen(root)).toEqual([FROM]);

    await vi.advanceTimersByTimeAsync(100);
    await settle(root);
    expect(onScreen(root)).toEqual([reading.component]);
    expect(pageIn(root, reading.component)!.pageReady).toBe(false);
  });

  it('is dropped when the user goes back to the page on screen', async () => {
    const reading = readingPage();
    const root = await shell('#/hold-from');
    await go(root, reading.hash);
    const page = pageIn(root, reading.component)!;

    await go(root, '#/hold-from');
    expect(children(root).map(child => child.localName)).toEqual([FROM]);
    expect(page.disconnects).toBe(1);
    expect(page.hasAttribute('data-arriving')).toBe(false);
    expect(page.inert).toBe(false);

    page.land();
    await settle(root);
    expect(onScreen(root)).toEqual([FROM]);
  });

  it('gives way to the next page the user goes to', async () => {
    const first = readingPage();
    const second = readingPage();
    const root = await shell('#/hold-from');
    await go(root, first.hash);
    const left = pageIn(root, first.component)!;

    await go(root, second.hash);
    expect(onScreen(root)).toEqual([FROM]);
    expect(arriving(root).map(child => child.localName)).toEqual([second.component]);
    expect(left.isConnected).toBe(false);

    left.land();
    await settle(root);
    expect(onScreen(root)).toEqual([FROM]);

    pageIn(root, second.component)!.land();
    await settle(root);
    expect(onScreen(root)).toEqual([second.component]);
  });

  it('is not held when it takes the place of the page it is a fresh copy of', async () => {
    // A new DAV connection drops the pages that hold the old one's data,
    // the page on screen included: a page of its own, not a move to another.
    registry.setEnabledPlugins(null, ['caldav']);
    const reading = readingPage({ pluginId: 'caldav' });
    const root = await shell(reading.hash);
    const before = pageIn(root, reading.component)!;
    expect(onScreen(root)).toEqual([reading.component]);

    window.dispatchEvent(new CustomEvent('dav-connections-updated', { detail: { service: 'caldav', configured: true } }));
    await settle(root);

    const after = pageIn(root, reading.component)!;
    expect(after).not.toBe(before);
    expect(after.pageReady).toBe(false);
    expect(children(root)).toEqual([after]);
    expect(arriving(root)).toEqual([]);
  });

  it('is shown at once when it has drawn its data before', async () => {
    const reading = readingPage({ ready: true });
    const root = await shell('#/hold-from');

    await go(root, reading.hash);

    expect(onScreen(root)).toEqual([reading.component]);
    expect(arriving(root)).toEqual([]);
  });

  it('is shown at once when it is the first page the app draws', async () => {
    const reading = readingPage();
    const root = await shell(reading.hash);
    expect(onScreen(root)).toEqual([reading.component]);
  });

  it('waits for its module, then for its data, with the page before it on screen throughout', async () => {
    const reading = readingPage({ lazy: true });
    const root = await shell('#/hold-from');
    await go(root, reading.hash);
    expect(children(root).map(child => child.localName)).toEqual([FROM]);

    reading.arrive();
    await customElements.whenDefined(reading.component);
    await settle(root);
    expect(onScreen(root)).toEqual([FROM]);
    expect(arriving(root).map(child => child.localName)).toEqual([reading.component]);

    pageIn(root, reading.component)!.land();
    await settle(root);
    expect(onScreen(root)).toEqual([reading.component]);
  });

  it('leaves the next page drawn in the place it took', async () => {
    // The page on screen now sits in the route view's other place; a page
    // the user goes to next replaces it there, as any page does.
    const reading = readingPage();
    const root = await shell('#/hold-from');
    await go(root, reading.hash);
    pageIn(root, reading.component)!.land();
    await settle(root);

    await go(root, '#/hold-from');
    expect(onScreen(root)).toEqual([FROM]);
    expect(pageIn(root, reading.component)).toBeNull();
  });
});
