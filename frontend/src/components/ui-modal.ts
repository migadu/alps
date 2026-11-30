import { modalOpened, modalClosed } from '../utils/modal-layers';
import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { motionStyles } from '../utils/motion';

export const modalButtonStyles = css`
  .btn-cancel {
    background: transparent;
    border: none;
    color: var(--text-muted, #6b7280);
    font-family: inherit;
    font-size: 14px;
    cursor: pointer;
    font-weight: 500;
    padding: 8px 16px;
    transition: color 0.2s;
  }
  .btn-cancel:hover { color: var(--text-primary, #111827); }
  
  .btn-confirm {
    background-color: transparent;
    color: var(--text-primary, #111827);
    border: 1px solid var(--border-color, #e5e7eb);
    border-radius: 4px;
    font-family: inherit;
    padding: 8px 16px;
    font-weight: 500;
    font-size: 14px;
    cursor: pointer;
    transition: background-color 0.2s, color 0.2s;
  }
  .btn-confirm:hover { 
    background-color: var(--bg-tertiary, #f3f4f6);
  }
  .btn-confirm.danger {
    color: var(--error, #ef4444);
    border-color: var(--error, #ef4444);
  }
  .btn-confirm.danger:hover {
    background-color: var(--error, #ef4444);
    color: #ffffff;
  }
`;

@customElement('ui-modal')
export class UIModal extends LitElement {
  /** The dialog's heading, and its name. Not `title`: that is HTML's global
   * attribute, advisory text for everything inside the element, so the
   * browser showed it as a tooltip wherever the pointer rested on the dialog. */
  @property({ type: String }) heading: string = '';
  @property({ type: Boolean }) isDanger: boolean = false;
  @property({ type: Boolean }) dismissible: boolean = false;
  @property({ type: String }) width: string = '400px';
  /** The body describes the dialog, as a confirmation's message does. Not by
   * default: an editor's body is a form, and its fields are no description. */
  @property({ type: Boolean }) bodyDescribes: boolean = false;

  /** A header of the caller's own fills the header slot, in the heading's place. */
  @state() private ownHeader = false;

  static styles = [motionStyles, css`
    .modal-dialog {
      position: fixed;
      inset: 0;
      margin: 0;
      padding: 0;
      border: none;
      background: transparent;
      width: 100vw;
      height: 100vh;
      max-width: none;
      max-height: none;
      align-items: center;
      justify-content: center;
    }

    /* Only while open: a display of its own overrides the closed dialog's
       display: none, and a closed one went on drawing its card over the
       page, outside the top layer and with nothing behind it made inert. */
    .modal-dialog[open] {
      display: flex;
    }

    .modal-dialog:modal { overscroll-behavior: contain; }

    .modal-dialog::backdrop {
      overflow: hidden;
      overscroll-behavior: contain;
      background: var(--modal-backdrop, rgba(255, 255, 255, 0.8));
    }

    .modal-card {
      background: var(--bg-primary, #ffffff);
      padding: 24px;
      border-radius: 8px;
      max-width: 100%;
      border: 1px solid var(--border-color, #e5e7eb);
      box-shadow: 0 8px 24px -6px rgba(0,0,0,0.15);
      font-family: inherit;
    }
    .modal-title {
      margin-top: 0;
      margin-bottom: 12px;
      font-size: 16px;
      font-weight: 500;
      color: var(--text-primary, #111827);
    }
    .modal-title.danger {
      color: var(--error, #ef4444);
    }
    .modal-body {
      margin-bottom: 24px;
      color: var(--text-secondary, #4b5563);
      line-height: 1.5;
      font-size: 14px;
    }
    .modal-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
      align-items: center;
    }
  `];

  firstUpdated() {
    const dialog = this.shadowRoot?.querySelector('.modal-dialog') as HTMLDialogElement | null;
    if (dialog && !dialog.open) {
      dialog.showModal();
      modalOpened(dialog);
    }
  }

  /** Close natively so the browser restores focus to the invoker. */
  close() {
    this.shadowRoot?.querySelector('dialog')?.close();
  }

  /**
   * Escape, on a native <dialog>.
   *
   * `showModal()` gives us Escape-to-close for free, and that bypassed
   * `dismissible` entirely — which only ever guarded the backdrop click. So a
   * modal declaring itself non-dismissible could still be dismissed: the
   * offline modal in app-root exists to block interaction while the connection
   * is down, and Escape took it off the screen; the calendar event modal sets
   * `?dismissible=${!this.isSaving}` and could be closed mid-save.
   *
   * The native `cancel` event is the only place to stop it, and it fires on the
   * dialog element — not to be confused with the `cancel` CustomEvent this
   * component dispatches on ITSELF, which is a different event on a different
   * target.
   *
   * It does not stop every Escape: the browser lets a page refuse a close
   * request once per user activation, and Escape is no activation, so a second
   * press in a row (or a second Android back) closes the dialog regardless.
   * `_handleDialogClose` opens it again.
   */
  private _handleEscape = (e: Event) => {
    if (!this.dismissible) e.preventDefault();
  };

  disconnectedCallback() {
    super.disconnectedCallback();
    modalClosed(this.shadowRoot?.querySelector('dialog'));
  }

  private _handleDialogClose = () => {
    const dialog = this.shadowRoot?.querySelector('dialog');
    // A modal that may not be dismissed closed anyway (see _handleEscape): it
    // stays, modal as it was, and its owner hears nothing.
    if (!this.dismissible && this.isConnected && dialog && !dialog.open) {
      dialog.showModal();
      return;
    }
    modalClosed(dialog);
    this.dispatchEvent(new CustomEvent('cancel', { bubbles: true, composed: true }));
  };

  private _handleOverlayClick(e: Event) {
    if (this.dismissible) {
      // If clicking directly on the dialog (the backdrop), close it
      if (e.target === e.currentTarget) {
        // Closing restores the invoker's focus; the pointer's default focus
        // must not move it back onto the backdrop afterward.
        e.preventDefault();
        e.stopPropagation();
        this.dispatchEvent(new CustomEvent('cancel', { bubbles: true, composed: true }));
      }
    } else {
      e.stopPropagation();
    }
  }

  private _handleHeaderChange(e: Event) {
    this.ownHeader = (e.target as HTMLSlotElement).assignedElements().length > 0;
  }

  render() {
    // Named by its heading. The dialog had no name, so a screen reader
    // announced every confirmation, prompt and editor as a bare "dialog". The
    // <h3> names it where it is drawn; where a header of the caller's own
    // replaces the <h3>, the heading is the dialog's label.
    return html`
      <dialog class="modal-dialog" part="dialog"
        aria-labelledby=${this.heading && !this.ownHeader ? 'modal-title' : nothing}
        aria-label=${this.heading && this.ownHeader ? this.heading : nothing}
        aria-describedby=${this.bodyDescribes ? 'modal-body' : nothing}
        @pointerdown=${this._handleOverlayClick} @cancel=${this._handleEscape} @close=${this._handleDialogClose}>
        <div class="modal-card" part="card" style="width: ${this.width};" @pointerdown=${(e: Event) => e.stopPropagation()}>
          <slot name="header" @slotchange=${this._handleHeaderChange}>
            ${this.heading ? html`<h3 id="modal-title" class="modal-title ${this.isDanger ? 'danger' : ''}">${this.heading}</h3>` : ''}
          </slot>
          <div class="modal-body" id="modal-body">
            <slot></slot>
          </div>
          <div class="modal-actions">
            <slot name="actions"></slot>
          </div>
        </div>
      </dialog>
    `;
  }
}
