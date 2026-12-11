import { LitElement, css, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/**
 * A round mark in a colour from data: a calendar's, a task list's, a tag's.
 *
 * The colour is its content, so forced colors (Windows high contrast) keep it
 * rather than repaint it as the page. The page sizes it with
 * `--color-dot-size`.
 */
@customElement('alps-color-dot')
export class AlpsColorDot extends LitElement {
  /** Any CSS colour; none leaves the dot empty. */
  @property({ type: String }) color = '';

  static styles = css`
    :host {
      display: inline-block;
      flex: none;
      inline-size: var(--color-dot-size, 10px);
      block-size: var(--color-dot-size, 10px);
      border-radius: var(--round-radius, 50%);
      background: var(--color-dot-color, transparent);
      forced-color-adjust: none;
    }
  `;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('color')) this.style.setProperty('--color-dot-color', this.color || 'transparent');
  }

  render() {
    return nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alps-color-dot': AlpsColorDot;
  }
}
