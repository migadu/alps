import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { renderIcon } from '../utils/ui';
import './alps-loader';
import { motionStyles } from '../utils/motion';

export type ButtonVariant = 'primary' | 'normal' | 'danger' | 'text';
export type ButtonType = 'button' | 'submit' | 'reset';

@customElement('alps-button')
export class AlpsButton extends LitElement {
  @property({ type: String, reflect: true }) variant: ButtonVariant = 'normal';
  @property({ type: String }) icon = '';
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, reflect: true }) spinning = false;
  /**
   * At work, as `spinning` is, but the button keeps the focus: a Save the
   * keyboard pressed stays where the keyboard left it, where a spinning one,
   * turned off, would lose it to the page. A press meanwhile is refused, and
   * assistive technology hears the button as unavailable.
   */
  @property({ type: Boolean, reflect: true }) busy = false;
  @property({ type: String }) type: ButtonType = 'button';
  @property({ type: String }) title = '';
  @property({ type: Boolean, attribute: 'full-width', reflect: true }) fullWidth = false;
  /** The button's name where its text alone does not say it, as a count does. */
  @property({ type: String }) label = '';
  /** Whether the menu it opens is open, set by the alps-popup it is the trigger of. */
  @property({ attribute: false }) expanded?: boolean;
  /** What it opens, for assistive technology: `menu`, `dialog`, `listbox`… */
  @property({ type: String }) haspopup = '';
  /** A caret after the text, the mark of a button that opens a popup. */
  @property({ type: Boolean, reflect: true }) caret = false;
  /** A toggle's state, as aria-pressed; left unset, it is no toggle. */
  @property({ attribute: false }) pressed?: boolean;
  /** The id of the form a submit button sends, where it is not inside it:
   * a dialog's action, beside the form it submits. */
  @property({ type: String }) form = '';

  /** Focuses the button inside, which is what takes the keys: once it is
   * drawn, where the page asks in the update that adds the button. */
  override focus(options?: FocusOptions): void {
    const button = this.renderRoot?.querySelector('button');
    if (button) button.focus(options);
    else void this.updateComplete.then(() => this.renderRoot.querySelector('button')?.focus(options));
  }

  constructor() {
    super();
    // Before the listeners the page adds, so that a refused press reaches none.
    this.addEventListener('click', this.handleClick);
  }

  private handleClick = (e: Event) => {
    if (this.disabled || this.spinning || this.busy) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }

    if (this.type === 'submit') {
      const form = this.form
        ? (this.getRootNode() as Document | ShadowRoot).getElementById(this.form) as HTMLFormElement | null
        : this.closest('form');
      if (form) {
        e.preventDefault();
        form.requestSubmit();
      }
    } else if (this.type === 'reset') {
      const form = this.closest('form');
      if (form) {
        e.preventDefault();
        form.reset();
      }
    }
  };

  static styles = [motionStyles, css`
    /* It can be narrower than its text, which then ends as the page's own
       rule for it says, an ellipsis for one. */
    :host {
      display: inline-flex;
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    :host([full-width]) {
      display: flex;
      width: 100%;
    }

    :host([full-width]) button {
      width: 100%;
    }

    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--btn-gap, 8px);
      font-family: inherit;
      font-size: var(--btn-font-size, 14px);
      font-weight: 500;
      border-radius: var(--btn-radius, 4px);
      corner-shape: var(--btn-corner-shape, round);
      padding: var(--btn-padding, 8px 16px);
      cursor: pointer;
      transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
      box-sizing: border-box;
      line-height: normal;
      outline: none;
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    /* Keyboard focus, in the accent the list rows' cursor is drawn in. Not on
       a pointer press, which :focus would ring too. */
    button:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Busy: drawn as turned off, with its spinner, and still focusable. */
    :host([busy]) {
      cursor: progress;
    }

    :host([busy]) button {
      opacity: 0.5;
      pointer-events: none;
    }

    button:active:not(:disabled) {
      transform: var(--btn-pressed, scale(0.98));
    }

    /* Variant: Normal (Default) */
    :host([variant="normal"]) button {
      background-color: var(--btn-normal-bg, transparent);
      color: var(--text-primary, #111827);
      border: var(--btn-border-width, 1px) solid var(--btn-border-color, var(--border-color, #e5e7eb));
      box-shadow: var(--btn-shadow, none);
    }
    
    @media (hover: hover) {
      :host([variant="normal"]) button:hover:not(:disabled) {
        background-color: var(--bg-tertiary, #f3f4f6);
      }
    }

    /* Variant: Primary */
    :host([variant="primary"]) button {
      background-color: var(--accent-fill, #3b82f6);
      color: #ffffff;
      border: var(--btn-border-width, 1px) solid var(--accent-fill-border, transparent);
      box-shadow: var(--btn-shadow, none);
    }
    
    @media (hover: hover) {
      :host([variant="primary"]) button:hover:not(:disabled) {
        background-color: var(--accent-fill-hover, #2563eb);
      }
    }

    @supports (color: color(from red xyz x y z)) and (opacity: sign(1)) {
      :host([variant="primary"]) button {
        --wcag-y-threshold: 0.17913;
        --y: max(0, sign(var(--wcag-y-threshold) - y));
        color: color(from var(--accent-fill, #3b82f6) xyz calc(var(--y) * 0.9505) var(--y) calc(var(--y) * 1.089));
      }

      @media (hover: hover) {
        :host([variant="primary"]) button:hover:not(:disabled) {
          color: color(from var(--accent-fill-hover, #2563eb) xyz calc(var(--y) * 0.9505) var(--y) calc(var(--y) * 1.089));
        }
      }
    }

    @supports (color: contrast-color(red)) {
      :host([variant="primary"]) button {
        color: contrast-color(var(--accent-fill, #3b82f6));
      }

      @media (hover: hover) {
        :host([variant="primary"]) button:hover:not(:disabled) {
          color: contrast-color(var(--accent-fill-hover, #2563eb));
        }
      }
    }

    /* Variant: Danger */
    :host([variant="danger"]) button {
      background-color: transparent;
      color: var(--error, #ef4444);
      border: var(--btn-border-width, 1px) solid var(--btn-border-color, var(--border-color, #e5e7eb));
      box-shadow: var(--btn-shadow, none);
    }
    
    @media (hover: hover) {
      :host([variant="danger"]) button:hover:not(:disabled) {
        background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
      }
    }

    /* Variant: Text */
    :host([variant="text"]) button {
      background-color: transparent;
      color: var(--text-muted, #6b7280);
      border: var(--btn-border-width, 1px) solid transparent;
    }
    
    @media (hover: hover) {
      :host([variant="text"]) button:hover:not(:disabled) {
        color: var(--text-primary, #111827);
        background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
      }
    }

    /* A theme whose buttons cast a shadow presses them into it, and lays a
       disabled one flat. After the variants, which cast the shadow. */
    :host button:active:not(:disabled),
    :host button:disabled {
      box-shadow: none;
    }

    /* Icons and Spinners */
    .icon-container {
      display: flex;
      align-items: center;
      justify-content: center;
      width: var(--btn-icon-size, 18px);
      height: var(--btn-icon-size, 18px);
    }

    .icon-container svg {
      width: 100%;
      height: 100%;
      fill: currentColor;
    }

    /* At work, the app's spinner takes the icon's place, at the icon's size. */
    .icon-container alps-loader {
      --loader-size: var(--btn-icon-size, 18px);
    }

    /* A spinner no icon made room for does not make the button taller. Where
       the button is to keep its width too, as in a bar whose text would wrap
       anew, --btn-spinner-position: absolute puts it in the middle, over the
       text that --btn-busy-text: transparent hides. */
    .icon-container.added {
      position: var(--btn-spinner-position, static);
      margin-block: -4px;
    }

    .icon-container.added + .content {
      color: var(--btn-busy-text, inherit);
    }

    /* On the accent fill the logo colour would vanish: the spinner takes the
       button's white text instead. */
    :host([variant="primary"]) alps-loader {
      --logo-color: currentColor;
    }
    
    /* Slot wrapper for proper alignment */
    .content {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
      min-inline-size: 0;
    }

    /* A toggle switched on: in the accent, as a selected choice is, over
       whichever variant it has. */
    :host([variant]) button[aria-pressed="true"] {
      color: var(--accent-color, #005a9e);
      border-color: currentColor;
    }

    .caret {
      display: flex;
      flex: none;
      color: var(--btn-caret-color, var(--text-muted, #6b7280));
    }

    .caret svg {
      width: var(--btn-caret-size, 16px);
      height: var(--btn-caret-size, 16px);
      fill: currentColor;
    }
  `];

  render() {
    return html`
      <button 
        type=${this.type}
        title=${this.title}
        ?disabled=${this.disabled || this.spinning}
        aria-disabled=${this.busy ? 'true' : nothing}
        aria-label=${this.label || nothing}
        aria-expanded=${this.expanded === undefined ? nothing : String(this.expanded)}
        aria-haspopup=${this.haspopup || nothing}
        aria-pressed=${this.pressed === undefined ? nothing : String(this.pressed)}
        part="button"
      >
        ${this.spinning || this.busy ? html`
          <span class="icon-container ${this.icon ? '' : 'added'}"><alps-loader></alps-loader></span>
        ` : this.icon ? html`
          <span class="icon-container">
            ${renderIcon(this.icon as any)}
          </span>
        ` : ''}
        <span class="content"><slot></slot></span>
        ${this.caret ? html`<span class="caret" part="caret" aria-hidden="true">${renderIcon('caretDown')}</span>` : nothing}
      </button>
    `;
  }
}
