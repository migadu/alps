// Edits a page keeps in memory for its next visit, as the shell asks about
// them.
//
// The Filters and Auto-reply sections keep an unsaved edit when they go, for
// when they are opened again (managesieve's `UnsavedEdit`). It lives only in
// this tab's memory, so app-update's automatic reloads (a tab hidden for half
// an hour, a page whose module the server no longer has) threw it away as
// surely as they would an open composer. The shell's busy probe asks here,
// and those reloads wait. A task or a contact being edited in its panel
// holds them back the same way while the edit is unsaved (UnsavedEditHold).
//
// A registry rather than an import, because the edits are a plugin's and the
// shell knows no plugin.

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { MessageCache } from './message-cache';

interface EditKeeper {
  /** Whether an edit of this session is kept for a later visit. */
  readonly hasKeptEdit: boolean;
}

const keepers = new Set<EditKeeper>();

/** Adds a holder of kept edits to those the shell asks. */
export function registerEditKeeper(keeper: EditKeeper): void {
  keepers.add(keeper);
}

/** Whether any edit is kept for a later visit. */
export function anyEditKept(): boolean {
  for (const keeper of keepers) {
    if (keeper.hasKeptEdit) return true;
  }
  return false;
}

/**
 * An edit open in a panel and not yet saved: a task's or a contact's. While it
 * is unsaved the shell's automatic reloads wait, as they do for a kept edit,
 * and the browser asks before the tab is closed or reloaded.
 *
 * A page that goes keeps its panel, edit and all, for its next visit, so the
 * hold stays while the page is away. It ends when the edit is saved or let
 * go, when the page takes the panel away, and with the session, whose pages
 * go with it.
 */
export class UnsavedEditHold implements ReactiveController {
  private readonly host: ReactiveControllerHost & HTMLElement;
  private readonly unsaved: () => boolean;
  private page: Element | null = null;
  private keeper: EditKeeper | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, unsaved: () => boolean) {
    this.host = host;
    this.unsaved = unsaved;
    host.addController(this);
  }

  hostConnected(): void {
    const root = this.host.getRootNode();
    this.page = root instanceof ShadowRoot ? root.host : null;
  }

  hostUpdated(): void {
    this.hold(this.unsaved());
  }

  hostDisconnected(): void {
    // The page went, and keeps the edit for its next visit.
    if (this.page && !this.page.isConnected) return;
    this.hold(false);
  }

  private hold(unsaved: boolean): void {
    if (unsaved === (this.keeper !== null)) return;
    if (unsaved) {
      const session = MessageCache.generation();
      this.keeper = { get hasKeptEdit() { return session === MessageCache.generation(); } };
      keepers.add(this.keeper);
      window.addEventListener('beforeunload', this.askBeforeUnload);
      window.addEventListener('session-cleared', this.letGo);
    } else {
      keepers.delete(this.keeper!);
      this.keeper = null;
      window.removeEventListener('beforeunload', this.askBeforeUnload);
      window.removeEventListener('session-cleared', this.letGo);
    }
  }

  private askBeforeUnload = (event: BeforeUnloadEvent) => {
    if (this.keeper?.hasKeptEdit) event.preventDefault();
  };

  private letGo = () => this.hold(false);
}
