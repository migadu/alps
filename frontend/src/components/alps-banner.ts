import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { renderIcon } from '../utils/ui';

export type BannerVariant = 'info' | 'privacy' | 'encryption' | 'warning' | 'error' | 'success';

@customElement('alps-banner')
export class AlpsBanner extends LitElement {
  @property({ type: String, reflect: true }) variant: BannerVariant = 'info';
  /** An icon from the sprite, before the message. */
  @property({ type: String }) icon = '';
  /**
   * A box in the flow of a page or a form, where the notice is part of what
   * the user reads, rather than a bar across the top of a pane: its text
   * wraps, and each variant is tinted.
   */
  @property({ type: Boolean, reflect: true }) boxed = false;
  /**
   * A bar to be read to its end, such as one with a key's fingerprint: its
   * text wraps on a narrow screen too, where another bar's is cut short.
   */
  @property({ type: Boolean, reflect: true }) wraps = false;
  /** Whether anything is in the action slot: without, its margin would take
   * room from the message, and pull centred text off the middle. */
  @state() private hasActions = false;

  static styles = css`
    :host {
      display: block;
      position: sticky;
      top: 0;
      z-index: 10;
    }

    .banner {
      padding: 6px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-height: 38px;
      box-sizing: border-box;
      font-size: 13px;
      border-bottom: 1px solid var(--border-color);
      background: var(--bg-primary, #ffffff);
      color: var(--text-primary, #111827);
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
    }

    .banner.privacy {
      background: color-mix(in oklab, light-dark(#facc15, var(--warning, #f59e0b)) 22%, var(--bg-primary, #ffffff));
    }

    .banner.encryption {
      background: color-mix(in oklab, var(--accent-color, #2563eb) 22%, var(--bg-primary, #ffffff));
    }

    .banner.privacy ::slotted(alps-button),
    .banner.encryption ::slotted(alps-button),
    .banner.warning ::slotted(alps-button) {
      --btn-normal-bg: var(--bg-primary, #ffffff);
    }

    /* Towards the error colour: a dark theme's warning alone is the tint of
       the privacy bar, which can be right below. */
    .banner.warning {
      background: color-mix(in oklab, color-mix(in oklab, var(--warning, #f59e0b) 50%, var(--error, #ef4444)) 22%, var(--bg-primary, #ffffff));
    }

    .banner.success {
      background: color-mix(in oklab, var(--success, #16a34a) 22%, var(--bg-primary, #ffffff));
    }

    .banner.error {
      background: var(--error-surface, color-mix(in oklab, var(--error, #ef4444) 12%, var(--bg-primary, #ffffff)));
      border-color: var(--error-border, var(--error, #ef4444));
      color: var(--error-text, color-mix(in oklab, var(--error, #ef4444) 55%, var(--text-primary, #111827)));
    }

    :host([boxed]) {
      position: static;
      z-index: auto;
    }

    :host([boxed]) .banner {
      min-height: 0;
      padding: 8px 12px;
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: var(--radius-md, 6px);
      background: var(--bg-tertiary, rgba(0, 0, 0, 0.04));
      color: var(--text-secondary, #4b5563);
      box-shadow: none;
      font-size: 14px;
    }

    :host([boxed]) .banner.warning {
      background: color-mix(in oklab, var(--warning, #8f4f00) 12%, transparent);
      border-color: color-mix(in oklab, var(--warning, #8f4f00) 30%, transparent);
      color: var(--warning, #8f4f00);
    }

    :host([boxed]) .banner.success {
      background: color-mix(in oklab, var(--success, #16a34a) 12%, transparent);
      border-color: color-mix(in oklab, var(--success, #16a34a) 30%, transparent);
      color: var(--success, #16a34a);
    }

    :host([boxed]) .banner.error {
      background: var(--error-surface, color-mix(in oklab, var(--error, #ef4444) 12%, var(--bg-primary, #ffffff)));
      border-color: color-mix(in oklab, var(--error-border, var(--error, #ef4444)) 30%, transparent);
      color: var(--error-text, color-mix(in oklab, var(--error, #ef4444) 55%, var(--text-primary, #111827)));
    }

    /* On a narrow screen too: a box is read, where a bar is a line to glance at,
       unless it says otherwise. */
    :host([boxed]) .content,
    :host([wraps]) .content {
      display: flex;
      white-space: normal;
      overflow: visible;
    }

    .content {
      display: flex;
      align-items: center;
      flex: 1;
      min-width: 0;
    }

    .content .icon {
      flex: none;
      width: 16px;
      height: 16px;
      margin-inline-end: 8px;
      vertical-align: middle;
      fill: currentColor;
    }

    .actions {
      margin-inline-start: 16px;
      flex-shrink: 0;
      display: flex;
      gap: 8px;
    }

    .actions[hidden] {
      display: none;
    }

    ::slotted(alps-button) {
      --btn-padding: 4px 10px;
      --btn-font-size: 12px;
      /* At work, it keeps its size, and the bar with it. */
      --btn-spinner-position: absolute;
      --btn-busy-text: transparent;
    }

    @media (max-width: 768px) {
      .banner {
        font-size: 11px;
        padding: 6px 12px;
      }
      .content {
        display: block;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .actions {
        margin-inline-start: 8px;
      }
    }
  `;

  render() {
    return html`
      <div class="banner ${this.variant}">
        <div class="content">
          ${this.icon ? renderIcon(this.icon) : nothing}
          <slot></slot>
        </div>
        <div class="actions" ?hidden=${!this.hasActions}>
          <slot name="action" @slotchange=${(e: Event) => {
            this.hasActions = (e.target as HTMLSlotElement).assignedElements().length > 0;
          }}></slot>
        </div>
      </div>
    `;
  }
}
