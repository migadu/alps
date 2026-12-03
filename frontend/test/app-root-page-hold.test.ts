/**
 * The page on screen stays while the next page's module loads.
 *
 * Each page draws its own header, so a page drawn before its module has run is
 * an empty element: the whole window went white between the page that left
 * and the one arriving, on every first visit to Calendar. The shell keeps the
 * page that is leaving until the new one is defined, for at most PAGE_HOLD_MS,
 * and then draws the new one as it arrives.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registry } from '../src/plugin-registry';
import { cleanup, flush, mount } from './helpers/dom';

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
