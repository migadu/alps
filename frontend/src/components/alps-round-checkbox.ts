import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { renderIcon } from '../utils/ui';

/**
 * A round tick box, as a to-do list draws one: a task done or not.
 *
 * A button with the checkbox role, so Enter presses it as Space does. A press
 * it refuses, while disabled or pending, reaches none of the page's click
 * listeners. The page sizes it with `--round-checkbox-size`, its border
 * included.
 */
@customElement('alps-round-checkbox')
export class AlpsRoundCheckbox extends LitElement {
  @property({ type: Boolean, reflect: true }) checked = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** A change on its way: refused, as when disabled, under a progress cursor. */
  @property({ type: Boolean, reflect: true }) pending = false;
  /** Its name for assistive technology, as "Mark as done". */
  @property({ type: String }) label = '';

  constructor() {
    super();
    // Before the listeners the page adds, so that a refused press reaches none.
    this.addEventListener('click', this.refuse);
  }

  private refuse = (e: Event) => {
    if (this.disabled || this.pending) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };

  /** Focuses the button inside, which is what takes the keys. */
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector('button')?.focus(options);
  }

  static styles = css`
    :host {
      display: inline-flex;
      flex: none;
    }

    button {
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      inline-size: var(--round-checkbox-size, 24px);
      block-size: var(--round-checkbox-size, 24px);
      padding: 0;
      border: 2px solid var(--text-muted, #9ca3af);
      border-radius: var(--round-radius, 50%);
      background: transparent;
      color: #fff;
      cursor: pointer;
    }

    button:hover:not(:disabled) {
      border-color: var(--accent-color, #2563eb);
    }

    button:focus-visible {
      outline: 2px solid var(--accent-color, #005a9e);
      outline-offset: 2px;
    }

    :host([checked]) button {
      background: var(--accent-fill, #2563eb);
      border-color: var(--accent-fill, #2563eb);
    }

    button:disabled {
      opacity: 0.5;
      cursor: default;
    }

    :host([pending]) button {
      cursor: progress;
    }

    svg {
      width: 12px;
      height: 12px;
      fill: currentColor;
    }
  `;

  render() {
    return html`<button type="button" role="checkbox" part="box"
      aria-checked=${this.checked ? 'true' : 'false'}
      aria-label=${this.label || nothing}
      ?disabled=${this.disabled || this.pending}
    >${this.checked ? renderIcon('check') : nothing}</button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alps-round-checkbox': AlpsRoundCheckbox;
  }
}
