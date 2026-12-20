import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registry } from '../src/plugin-registry';
import { changeTab } from '../src/utils/routes';
import { cleanup, flush, mount } from './helpers/dom';

import '../src/components/app-root';

class DeferredPage extends HTMLElement {
  pageReady = true;
  leaveNewItem?: () => Promise<boolean> | undefined;
}

const TAG = 'leave-guard-test-page';
if (!customElements.get(TAG)) customElements.define(TAG, DeferredPage);
registry.registerRoute({ path: '/leave-guard', component: TAG });

type AppRoot = HTMLElement & { updateComplete: Promise<unknown> };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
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

describe('leaving a page with a new item form', () => {
  it('changeTab dispatches a cancelable change-tab event and leaves the hash unchanged when prevented', () => {
    history.replaceState(null, '', '#/contacts');
    const host = document.createElement('div');
    const button = document.createElement('button');
    host.appendChild(button);
    document.body.appendChild(host);

    const events: CustomEvent[] = [];
    host.addEventListener('change-tab', (e) => {
      events.push(e as CustomEvent);
      e.preventDefault();
    });

    const proceeded = changeTab(button, 'tasks');
    expect(proceeded).toBe(false);
    expect(events).toHaveLength(1);
    expect(events[0].detail).toEqual({ tab: 'tasks', target: '#/tasks' });
    expect(window.location.hash).toBe('#/contacts');
  });

  it('ignores a superseded pending leaveNewItem promise', async () => {
    history.replaceState(null, '', '#/leave-guard');
    const root = await mount<AppRoot>('app-root');
    await flush();
    await root.updateComplete;

    const page = root.shadowRoot!.querySelector<DeferredPage>(TAG)!;
    expect(page).not.toBeNull();

    const first = deferred<boolean>();
    const second = deferred<boolean>();
    let calls = 0;
    // Real pages close the form before resolving true, so the follow-up
    // hashchange after accepting returns undefined from leaveNewItem().
    page.leaveNewItem = () => {
      calls++;
      if (calls === 1) return first.promise;
      if (calls === 2) return second.promise;
      return undefined;
    };

    const replaceState = vi.spyOn(history, 'replaceState');
    const go = vi.spyOn(history, 'go').mockImplementation(() => {});

    // Trigger two tab-change leave prompts in a row; the second supersedes the first.
    const routeView = root.shadowRoot!.querySelector('.route-view')!;
    const ev1 = new CustomEvent('change-tab', { detail: { tab: 'messages', target: '#/' }, cancelable: true });
    const ev2 = new CustomEvent('change-tab', { detail: { tab: 'tasks', target: '#/tasks' }, cancelable: true });
    routeView.dispatchEvent(ev1);
    routeView.dispatchEvent(ev2);
    expect(ev1.defaultPrevented).toBe(true);
    expect(ev2.defaultPrevented).toBe(true);
    expect(calls).toBe(2);

    // Resolving the superseded first prompt must not navigate or overwrite the hash.
    first.resolve(true);
    await flush();
    expect(window.location.hash).toBe('#/leave-guard');
    expect(go).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();

    // Resolving the active second prompt navigates as requested.
    second.resolve(true);
    await flush();
    expect(window.location.hash).toBe('#/tasks');
    expect(go).not.toHaveBeenCalled();
  });

  it('does not call history.go when a superseded hashchange prompt resolves false', async () => {
    history.replaceState(null, '', '#/leave-guard');
    const root = await mount<AppRoot>('app-root');
    await flush();
    await root.updateComplete;

    const page = root.shadowRoot!.querySelector<DeferredPage>(TAG)!;
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    let calls = 0;
    // Real pages close the form before resolving true, so the follow-up
    // hashchange after accepting returns undefined from leaveNewItem().
    page.leaveNewItem = () => {
      calls++;
      if (calls === 1) return first.promise;
      if (calls === 2) return second.promise;
      return undefined;
    };

    // Simulate Navigation API currentEntry.index so holdPageChange computes returnBy != 0.
    const fakeNavigation = { currentEntry: { index: 2 } };
    vi.stubGlobal('navigation', fakeNavigation);
    (root as any).lastPageIndex = 1;

    const go = vi.spyOn(history, 'go').mockImplementation(() => {});

    const oldURL = new URL('#/leave-guard', window.location.href).href;
    const newURL = new URL('#/tasks', window.location.href).href;
    history.replaceState(null, '', '#/tasks');
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL }));
    expect(window.location.hash).toBe('#/leave-guard');

    // A second leave prompt supersedes the first.
    const routeView = root.shadowRoot!.querySelector('.route-view')!;
    routeView.dispatchEvent(new CustomEvent('change-tab', { detail: { tab: 'messages', target: '#/' }, cancelable: true }));
    expect(calls).toBe(2);

    // The stale rejected prompt must not run history.replaceState + history.go(returnBy).
    const replaceSpy = vi.spyOn(history, 'replaceState');
    first.resolve(false);
    await flush();
    expect(go).not.toHaveBeenCalled();
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#/leave-guard');

    second.resolve(false);
    await flush();
  });
});
