import type { ReactiveElement } from 'lit';

/**
 * A page that draws what it reads says when it has something to draw, so the
 * shell can keep the page before it on screen until then (`app-root`'s
 * `place`): the page and its data appear together.
 *
 * Calendar, Tasks and Contacts were drawn as soon as their module ran, empty,
 * and their data appeared a round trip later.
 */
export const PAGE_READY_EVENT = 'alps-page-ready';

/** Sent by the shell from a page it has drawn out of sight, when it shows it. */
export const PAGE_SHOWN_EVENT = 'alps-page-shown';

/** On a page the shell draws out of sight while it reads. */
export const ARRIVING_ATTRIBUTE = 'data-arriving';

export interface ReadyingPage extends HTMLElement {
  /** Whether a read of the page's own has landed, or failed, since it was made. */
  readonly pageReady: boolean;
  /** Close a form for a new item before switching pages. A pending save or
   * choosing to keep editing refuses the move. No form returns undefined. */
  leaveNewItem?(): Promise<boolean> | undefined;
}

export function isReadyingPage(view: unknown): view is ReadyingPage {
  return view instanceof HTMLElement && typeof (view as Partial<ReadyingPage>).pageReady === 'boolean';
}

/**
 * Sends PAGE_READY_EVENT from `page` once it has drawn, so that what the shell
 * shows is the page with its data, not the render before it. The page sets
 * its `pageReady` before calling this.
 */
export function announcePageReady(page: ReactiveElement): void {
  void page.updateComplete.then(() => page.dispatchEvent(new Event(PAGE_READY_EVENT)));
}

/**
 * Settles once `page` is on screen: at once, or when the shell shows it. A
 * page out of sight cannot take focus, so what a page focuses as it opens
 * waits for this, and the page says it is ready first, or it waits out the
 * shell's hold.
 */
export function pageShown(page: HTMLElement): Promise<void> {
  if (!page.hasAttribute(ARRIVING_ATTRIBUTE)) return Promise.resolve();
  return new Promise(resolve => page.addEventListener(PAGE_SHOWN_EVENT, () => resolve(), { once: true }));
}
