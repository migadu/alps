import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import './alps-toolbar';
import './alps-icon-btn';
import { motionStyles } from '../utils/motion';
import { isComposingKey } from '../utils/active-element';
import { topModal } from '../utils/modal-layers';
import { isSettingsHash } from '../utils/routes';

/**
 * The frame of an item opened beside its list: a contact or a task now, and
 * the events that are to open the same way.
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
 * The buttons are the page's own, the pen among them: a contact is saved as
 * it is typed, an event only when its editing ends.
 */
@customElement('alps-detail-panel')
export class AlpsDetailPanel extends LitElement {
  /** Puts a back arrow at the start of the toolbar. */
  @property({ type: Boolean }) back = false;
  /** The back arrow's name. */
  @property() backLabel = '';

  @state() private scrolled = false;
  @state() private hasFooter = false;

  static styles = [motionStyles, css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      background: var(--bg-primary, #ffffff);
    }

    alps-toolbar {
      padding: 0 16px;
      gap: 12px;
      background: var(--bg-primary, #fff);
      border-block-end: 1px solid var(--border-color, #e5e7eb);
      z-index: 10;
    }

    .spacer {
      flex: 1;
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
      background: var(--bg-primary, #fff);
    }

    .footer[hidden] {
      display: none;
    }
  `];

  private handleScroll = (event: Event) => {
    const scrolled = (event.currentTarget as HTMLElement).scrollTop > 0;
    if (this.scrolled !== scrolled) this.scrolled = scrolled;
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
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('keydown', this.onDocumentKeydown);
  }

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
      <alps-toolbar ?scrolled=${this.scrolled}>
        ${this.back ? html`
          <alps-icon-btn icon="arrowLeft" title=${this.backLabel} @click=${this.handleBack}></alps-icon-btn>
          <div class="separator"></div>
        ` : nothing}
        <slot name="actions"></slot>
        <div class="spacer"></div>
        <slot name="end"></slot>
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
