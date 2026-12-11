import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { renderIcon } from '../utils/ui';

export type BannerVariant = 'info' | 'warning' | 'error';

@customElement('alps-banner')
export class AlpsBanner extends LitElement {
  @property({ type: String, reflect: true }) variant: BannerVariant = 'info';
  /** An icon from the sprite, before the message. */
  @property({ type: String }) icon = '';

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
      box-shadow: rgba(95, 95, 95, 0.1) 0 4px 4px -2px;
    }

    .banner.warning {
      border-inline-start: 3px solid var(--warning, #f59e0b);
      padding-inline-start: 13px;
    }

    .banner.error {
      background: var(--error-surface, color-mix(in srgb, var(--error, #ef4444) 12%, var(--bg-primary, #ffffff)));
      border-color: var(--error-border, var(--error, #ef4444));
      border-inline-start: 3px solid var(--error-border, var(--error, #ef4444));
      color: var(--error-text, color-mix(in srgb, var(--error, #ef4444) 55%, var(--text-primary, #111827)));
      padding-inline-start: 13px;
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

    ::slotted(alps-button) {
      --btn-padding: 4px 10px;
      --btn-font-size: 12px;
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
        <div class="actions">
          <slot name="action"></slot>
        </div>
      </div>
    `;
  }
}
