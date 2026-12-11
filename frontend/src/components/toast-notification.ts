import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import './alps-icon-btn';
import './alps-button';
import { motionStyles } from '../utils/motion';

@customElement('alps-toast')
export class AlpsToast extends LitElement {
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;
  @property({ type: Boolean, reflect: true }) show = false;
  @property({ type: String }) message = '';
  @property({ type: String }) actionLabel = '';
  // A synchronous false keeps an action that could not complete available
  // for retry. Other results, including promises, keep the usual dismissal.
  @property({ type: Object }) onAction?: () => void | boolean | Promise<unknown>;
  // Invoked when the toast is genuinely dismissed (X button or auto-timeout),
  // as opposed to the undo action. Lets the opener proceed immediately instead
  // of waiting out the remaining timeout.
  @property({ type: Object }) onDismiss?: () => void;
  @property({ type: Number }) timeout = 0;
  /**
   * When the toast goes, as a time (`Date.now()`), if it was given one. A toast may
   * reconnect when it moves into a modal dialog. Its deadline stays the same.
   */
  @property({ type: Number }) expiresAt?: number;

  private _timer: ReturnType<typeof setTimeout> | null = null;

  disconnectedCallback() {
    super.disconnectedCallback();
    // A toast taken out of the document is drawn by the element that replaces
    // it, if any. Left running, this timer would dismiss it a second time,
    // and run its onDismiss again.
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }

  connectedCallback() {
    super.connectedCallback();
    // Moving between dialogs reconnects this same toast. Keep its deadline.
    if (this.hasUpdated) this.startTimer();
  }

  private startTimer() {
    if (this._timer) clearTimeout(this._timer);
    this._timer = null;
    if (this.show && this.timeout > 0) {
      const wait = this.expiresAt === undefined ? this.timeout : Math.max(0, this.expiresAt - Date.now());
      this._timer = setTimeout(() => this.dismiss(), wait);
    }
  }

  updated(changedProperties: Map<string, any>) {
    if (changedProperties.has('show')) this.startTimer();
  }

  // Genuine dismissal: X button or auto-timeout. Runs the dismiss handler
  // before closing so the opener can act immediately.
  private dismiss() {
    if (this.onDismiss) this.onDismiss();
    this.close();
  }

  private close() {
    this.show = false;
    this.dispatchEvent(new CustomEvent('dismiss'));
    this.onAction = undefined;
    this.onDismiss = undefined;
  }

  private handleAction() {
    if (this.onAction) {
      if (this.onAction() === false) return;
    } else {
      this.dispatchEvent(new CustomEvent('action'));
    }
    // Close without firing onDismiss: the action already decided the outcome.
    this.close();
  }

  static styles = [motionStyles, css`
    :host {
      display: block;
      max-width: calc(100vw - 48px);
      transform: translateY(20px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.3s cubic-bezier(0.16, 1, 0.3, 1), transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    }

    :host([show]) {
      transform: translateY(0);
      opacity: 1;
      pointer-events: auto;
    }

    .toast-container {
      background: var(--toast-bg, rgba(0, 0, 0, 0.85));
      color: var(--toast-fg, #fff);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--toast-border, rgba(255, 255, 255, 0.1)));
      border-radius: var(--raised-radius, 6px);
      padding-block: 0;
      padding-inline: 16px 4px;
      min-height: 36px;
      box-sizing: border-box;
      font-size: 13px;
      font-weight: 500;
      box-shadow: var(--raised-shadow, 0 4px 12px rgba(0,0,0,0.15));
      display: flex;
      align-items: center;
      gap: 8px;
      white-space: normal;
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
    }

    .toast-container > span {
      min-width: 0;
      padding: 6px 0;
      overflow-wrap: anywhere;
    }

    .toast-container > alps-button,
    .toast-container > alps-icon-btn {
      flex-shrink: 0;
    }

    /* The buttons in the toast's own colours, on its dark background. */
    .toast-container > alps-button {
      --text-primary: var(--toast-fg, #fff);
      --border-color: currentColor;
      --bg-tertiary: rgba(255, 255, 255, 0.15);
      --btn-padding: 4px 10px;
      --btn-font-size: 12px;
    }

    .dismiss-btn {
      --btn-color: var(--toast-fg, rgba(255, 255, 255, 0.7));
      --btn-hover-bg: rgba(255, 255, 255, 0.15);
      --text-primary: var(--toast-fg, #fff);
      --btn-icon-size: 16px;
    }
  `];

  render() {
    return html`
      <div class="toast-container">
        <span>${this.message}</span>
        ${this.actionLabel ? html`
          <alps-button 
            variant="normal" 
            @click=${this.handleAction}
          >
            ${this.actionLabel}
          </alps-button>
        ` : ''}
        <!-- Named by its title, which alps-icon-btn passes on to its button; an
             aria-label would stay on this element, which is no control. -->
        <alps-icon-btn 
          class="dismiss-btn" 
          icon="x" 
          title="${this.i18nStore?.t('toast.dismiss')}" 
          @click=${this.dismiss}
        ></alps-icon-btn>
      </div>
    `;
  }
}
