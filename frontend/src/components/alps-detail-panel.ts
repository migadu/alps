import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import './alps-toolbar';
import './alps-icon-btn';
import type { AlpsIconBtn } from './alps-icon-btn';
import { motionStyles } from '../utils/motion';
import { deepActiveElement, focusIsLost, hasFocusWithin, isComposingKey } from '../utils/active-element';
import { topModal } from '../utils/modal-layers';
import { isSettingsHash } from '../utils/routes';

/**
 * The frame of an item opened beside its list or its calendar: a contact, a
 * task or an event.
 *
 * A toolbar over the item, which takes a shadow once the item scrolls under
 * it. The `actions` slot fills its start and the `end` slot its end. On a
 * phone, where the item takes the whole screen, `back` puts an arrow before
 * the actions, which sends `panel-back`. The item, in the default slot,
 * scrolls below the toolbar. The `footer` slot, for the buttons that end an
 * edit, stays under it, and takes no room while it is empty. Escape sends
 * `panel-escape`, for the page to step back: out of an edit, as its Cancel
 * does, or else out of the item.
 *
 * The focus goes back where it was when the item opened, as a dialog's does,
 * once the page takes the item away while the focus is in it or nowhere: the
 * close button pressed is gone, and the next Tab would start from the top of
 * the page. On a phone the item takes the list's place, list and focus
 * together, and the back arrow takes the focus as the item opens.
 *
 * The buttons are the page's own, the pen among them. Its ground is
 * --detail-bg, the page's: a page where the item is the main content leaves
 * it, and one where the item is a pane beside its calendar or list gives it
 * the theme's --pane-bg.
 */
@customElement('alps-detail-panel')
export class AlpsDetailPanel extends LitElement {
  /** Puts a back arrow at the start of the toolbar. */
  @property({ type: Boolean }) back = false;
  /** The back arrow's name. */
  @property() backLabel = '';
  /** Element to return focus to on close when the default opener cannot be captured. */
  @property({ attribute: false }) returnFocusTo?: HTMLElement | null;

  @state() private scrolled = false;
  @state() private hasCenter = false;
  @state() private hasFooter = false;
  /** What had the focus as the item opened: the focus goes back there. */
  private opener: HTMLElement | null = null;
  /** Whether the focus went into the item, and has not gone elsewhere. */
  private focusInside = false;

  static styles = [motionStyles, css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      background: var(--detail-bg, var(--bg-primary, #ffffff));
    }

    alps-toolbar {
      padding: 0 16px;
      gap: 12px;
      background: var(--detail-bg, var(--bg-primary, #fff));
      border-block-end: 1px solid var(--border-color, #e5e7eb);
      z-index: 10;
    }

    .start {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1 1 auto;
      min-inline-size: 0;
    }

    .center {
      display: flex;
      align-items: center;
      justify-content: center;
      flex: none;
    }

    .center[hidden] {
      display: none;
    }

    .end {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: none;
      margin-inline-start: auto;
    }

    alps-toolbar.has-center {
      display: grid;
      grid-template-columns: minmax(auto, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 8px;
    }

    alps-toolbar.has-center .start {
      flex: none;
      justify-self: start;
    }

    alps-toolbar.has-center .center {
      justify-self: center;
    }

    alps-toolbar.has-center .end {
      margin-inline-start: 0;
      justify-self: end;
    }

    .separator,
    ::slotted(.toolbar-separator) {
      width: 1px;
      height: 20px;
      background: var(--border-color);
      margin: 0 8px;
    }

    .body {
      flex: 1;
      padding: var(--detail-panel-padding, 24px);
      overflow-y: auto;
    }

    .footer {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-block-start: 1px solid var(--border-color, #e5e7eb);
      background: var(--detail-bg, var(--bg-primary, #fff));
    }

    .footer[hidden] {
      display: none;
    }
  `];

  private handleScroll = (event: Event) => {
    const scrolled = (event.currentTarget as HTMLElement).scrollTop > 0;
    if (this.scrolled !== scrolled) this.scrolled = scrolled;
  };

  private handleCenterChange = (event: Event) => {
    this.hasCenter = (event.target as HTMLSlotElement).assignedElements({ flatten: true }).length > 0;
  };

  private handleFooterChange = (event: Event) => {
    this.hasFooter = (event.target as HTMLSlotElement).assignedElements().length > 0;
  };

  private handleBack = () => {
    this.dispatchEvent(new CustomEvent('panel-back'));
  };

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('keydown', this.onDocumentKeydown);
    this.addEventListener('focusin', this.onFocusIn);
    this.addEventListener('focusout', this.onFocusOut);
    // Opened, not shown again with its page: its opener is still the one.
    if (!this.hasUpdated) {
      if (this.returnFocusTo !== undefined) {
        this.opener = this.returnFocusTo;
      } else {
        const active = deepActiveElement();
        this.opener = active instanceof HTMLElement && !focusIsLost() ? active : null;
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('keydown', this.onDocumentKeydown);
    this.removeEventListener('focusin', this.onFocusIn);
    this.removeEventListener('focusout', this.onFocusOut);
    // Its page gone, the opener went with it, and nothing is to be put back.
    const opener = this.opener;
    if (opener?.isConnected && (this.focusInside || focusIsLost()) && !hasFocusWithin(opener)) {
      opener.focus();
    }
    this.focusInside = false;
  }

  private hasSlottedCenter(): boolean {
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('slot[name="center"]');
    if (slot) return slot.assignedElements({ flatten: true }).length > 0;
    return [...this.children].some(child =>
      child.getAttribute('slot') === 'center' && (
        child instanceof HTMLSlotElement ? child.assignedElements({ flatten: true }).length > 0 : true
      ),
    );
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (!this.hasUpdated) this.hasCenter = this.hasSlottedCenter();
    if (changed.has('returnFocusTo') && this.returnFocusTo !== undefined) {
      this.opener = this.returnFocusTo;
    }
  }

  /** On a phone: the back arrow, once it has drawn its button, unless the
   * page has put the focus in the item itself, as an editor does. */
  protected firstUpdated() {
    const back = this.back ? this.renderRoot.querySelector<AlpsIconBtn>('.back-btn') : null;
    if (back) void back.updateComplete.then(() => { if (!this.focusInside) back.focus(); });
  }

  private onFocusIn = () => {
    this.focusInside = true;
  };

  /** The focus moved on to something outside. Not when the element that had
   * it went: it was in the item, and the item is what the page takes away. */
  private onFocusOut = (e: FocusEvent) => {
    const next = e.relatedTarget;
    if (next instanceof Node && next !== this && !this.contains(next)) this.focusInside = false;
  };

  /**
   * Escape, on the document: the focus is as often in the list beside the
   * panel as in it. Not a key something else has taken: a menu or a dialog
   * open anywhere, which one press closes; the Settings window over the
   * page; a composer floating above it; or a field that answered the key
   * itself, as a list of suggestions does.
   */
  private onDocumentKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || isComposingKey(e)) return;
    if (topModal() || isSettingsHash(window.location.hash)) return;
    if (e.composedPath().some(node => node instanceof HTMLElement && node.localName === 'alps-floating-composer')) return;
    e.preventDefault();
    this.dispatchEvent(new CustomEvent('panel-escape'));
  };

  render() {
    return html`
      <alps-toolbar ?scrolled=${this.scrolled} class=${this.hasCenter ? 'has-center' : ''}>
        <div class="start">
          ${this.back ? html`
            <alps-icon-btn class="back-btn" icon="arrowLeft" title=${this.backLabel} @click=${this.handleBack}></alps-icon-btn>
            <div class="separator"></div>
          ` : nothing}
          <slot name="actions"></slot>
        </div>
        <div class="center" ?hidden=${!this.hasCenter}>
          <slot name="center" @slotchange=${this.handleCenterChange}></slot>
        </div>
        <div class="end">
          <slot name="end"></slot>
        </div>
      </alps-toolbar>
      <div class="body" part="body" @scroll=${this.handleScroll}>
        <slot></slot>
      </div>
      <div class="footer" ?hidden=${!this.hasFooter}>
        <slot name="footer" @slotchange=${this.handleFooterChange}></slot>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alps-detail-panel': AlpsDetailPanel;
  }
}
