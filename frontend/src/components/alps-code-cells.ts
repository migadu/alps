import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { fieldStyles } from '../utils/field-styles';
import { motionStyles } from '../utils/motion';
import { isComposingKey } from '../utils/active-element';

/**
 * A code of a known length, drawn as one box per character, in two groups
 * when the length is even: [ ][ ][ ]  [ ][ ][ ].
 *
 * The boxes are a drawing. What is typed into is ONE input, the consumer's
 * own, slotted here and laid over the boxes with nothing of its own showing:
 *
 *   <alps-code-cells .value=${code}>
 *     <input autocomplete="one-time-code" .value=${code} @input=${…} />
 *   </alps-code-cells>
 *
 * One input, so that what a browser does with a code field still works: a
 * code pasted lands whole, a password manager or the browser fills it in one
 * go, a screen reader meets one labelled field, and Backspace, an input
 * method and the phone's keyboard need nothing written for them. What a
 * paste brings beside the code is dropped from the input as it lands. Six inputs
 * give each of those up and then imitate it.
 *
 * The input stays the consumer's, in the consumer's own tree, so its label,
 * its form and its events are where they were. The consumer keeps what the
 * input holds, as it would for any input, and gives it here too, in `value`:
 * a value set from code, as when a refused code is cleared, sends no event
 * to hear.
 */
@customElement('alps-code-cells')
export class AlpsCodeCells extends LitElement {
  static styles = [motionStyles, fieldStyles, css`
    :host {
      display: block;
      position: relative;
      /* A code is written left to right in every language. */
      direction: ltr;
    }

    .cells {
      display: flex;
      justify-content: center;
      gap: var(--code-cell-gap, 8px);
    }

    .cell {
      flex: 0 1 var(--code-cell-width, 44px);
      min-width: 0;
      height: var(--code-cell-height, 52px);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: var(--code-cell-font-size, 22px);
      font-variant-numeric: tabular-nums;
    }

    /* The space between the two groups, as the app shows its code. */
    .cell.ends-group {
      margin-inline-end: var(--code-group-gap, 12px);
    }

    /* The box the next character goes into, drawn as a focused field is. */
    :host([focused]) .cell.next {
      border-color: var(--accent-color, #005A9E);
      box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
      outline: 2px solid transparent;
    }

    /* Where the caret would be: the input's own is not shown. A border keeps
       it visible in forced-colors mode, which drops background fills. */
    :host([focused]) .cell.next:empty::after {
      content: '';
      width: 0;
      height: 45%;
      border-inline-start: 1px solid var(--text-primary, #111827);
    }

    :host([focused]) .cell.selected {
      background: color-mix(in srgb, var(--accent-color, #005A9E) 18%, var(--alps-input-bg, var(--bg-primary, #ffffff)));
    }

    @media (forced-colors: active) {
      :host([focused]) .cell.selected {
        forced-color-adjust: none;
        background: Highlight;
        color: HighlightText;
      }
    }

    :host([invalid]) .cell {
      border-color: var(--error, #ef4444);
    }

    :host([disabled]) .cell {
      background: var(--bg-tertiary, #f3f4f6);
      opacity: 0.7;
    }

    /* The input, over the boxes: all of it is there to click, focus, paste
       into and fill, and none of it shows. Not hidden with opacity or size:
       a field that is not there to see is one a password manager skips.
       16px keeps a phone from zooming in on it. */
    ::slotted(input) {
      position: absolute !important;
      inset: 0 !important;
      box-sizing: border-box !important;
      width: 100% !important;
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      background: transparent !important;
      box-shadow: none !important;
      /* Drawn only while focused (below), so forced colors do not ring an
         unfocused code field. */
      outline: none !important;
      color: transparent !important;
      /* Hide Chromium/WebKit UA autofill text fill so digits do not double-paint. */
      -webkit-text-fill-color: transparent !important;
      caret-color: transparent !important;
      font-size: 16px !important;
      letter-spacing: 0 !important;
      text-align: center !important;
      opacity: 1 !important;
    }

    /* Transparent, not gone: forced colors give it a system colour around the
       boxes while the input is focused. */
    ::slotted(input:focus) {
      outline: 2px solid transparent !important;
    }
  `];

  /** What the input holds. */
  @property({ type: String })
  value = '';

  /** How many characters the code has. */
  @property({ type: Number })
  length = 6;

  /** The code was refused: the boxes are drawn as an invalid field is. */
  @property({ type: Boolean, reflect: true })
  invalid = false;

  @property({ type: Boolean, reflect: true })
  disabled = false;

  /** Whether the input has the focus, for the stylesheet. */
  @property({ type: Boolean, reflect: true })
  focused = false;

  /** What the input held at its last event, until `value` is given again. */
  @state()
  private typed: string | null = null;

  /** Whether the whole value is selected (e.g. Ctrl/Cmd+A). */
  @state()
  private allSelected = false;

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('focusin', this._focusIn);
    this.addEventListener('focusout', this._focusOut);
    // Before the consumer's own listener on the input, which then hears what
    // is kept.
    this.addEventListener('input', this._heard, true);
    this.addEventListener('compositionend', this._heard, true);
    // The boxes fill from the first one, so the caret belongs after the last
    // character, wherever a click or a selection would have put it.
    this.addEventListener('click', this._caretToEnd);
    this.addEventListener('select', this._caretToEnd);
    this.addEventListener('keyup', this._caretToEnd);
    this.addEventListener('keydown', this._enter);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('focusin', this._focusIn);
    this.removeEventListener('focusout', this._focusOut);
    this.removeEventListener('input', this._heard, true);
    this.removeEventListener('compositionend', this._heard, true);
    this.removeEventListener('click', this._caretToEnd);
    this.removeEventListener('select', this._caretToEnd);
    this.removeEventListener('keyup', this._caretToEnd);
    this.removeEventListener('keydown', this._enter);
  }

  protected willUpdate(changed: Map<string, unknown>) {
    if (changed.has('value')) {
      this.typed = null;
    } else if (this.typed !== null && this.input && this.input.value !== this.typed) {
      // Keep `typed` in sync if a consumer rejects or resets the input's value
      // without changing `value`.
      this.typed = this.input.value === this.value ? null : this.input.value;
    }
  }

  /** An input focused before its events were listened to, as one focused
   * while a dialog opens can be, is seen here. */
  protected updated() {
    const has = !!this.input?.matches(':focus');
    if (has !== this.focused) this.focused = has;
  }

  private get input(): HTMLInputElement | null {
    return this.querySelector('input');
  }

  private _focusIn = () => {
    this.focused = true;
    this._caretToEnd();
  };

  private _focusOut = () => {
    this.focused = false;
    this.allSelected = false;
  };

  /**
   * The input holds what the boxes show and no more. A paste can bring more
   * than a code: a sentence around it, a line end, digits past the last box.
   * Left in the input they are out of sight, and Backspace takes them first
   * while the boxes stand still.
   */
  private _heard = (e: Event) => {
    this.allSelected = false;
    const input = this.input;
    if (!input) return;
    // What an input method is composing is its own until it is done.
    if (e.type === 'input' && (e as InputEvent).isComposing) {
      this.typed = input.value;
      return;
    }
    const kept = this._kept(input.value, input);
    const changed = kept !== input.value;
    if (changed) input.value = kept;
    this.typed = kept;
    // Chrome and Firefox end composition after the last input event, so a
    // consumer listening only to `input` would still hold what was dropped.
    if (e.type === 'compositionend' && changed) {
      input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }
  };

  /** What of `text` is the code: no spaces, digits alone in a field that
   * asks for digits, and as many characters as there are boxes. */
  private _kept(text: string, input: HTMLInputElement | null = this.input): string {
    const digits = input?.getAttribute('inputmode') === 'numeric';
    return [...text.replace(digits ? /\D/g : /\s/g, '')].slice(0, this.length).join('');
  }

  /**
   * Enter gives the code: it submits the form the input is in, as alps-input
   * submits its own, so no form here depends on what a browser does by
   * itself for a form saved by an alps-button. The Enter that picks an input
   * method's candidate is left to it.
   */
  private _enter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || isComposingKey(e) || e.defaultPrevented) return;
    const input = this.input;
    if (!input || e.target !== input || input.disabled || !input.form) return;
    e.preventDefault();
    input.form.requestSubmit();
  };

  private _caretToEnd = (e?: Event) => {
    const input = this.input;
    if (!input || !input.matches(':focus')) return;
    const end = input.value.length;
    // Preserve full selection from Ctrl/Cmd+A so Backspace or paste replaces it.
    if (e?.type !== 'click' && end > 0 && input.selectionStart === 0 && input.selectionEnd === end) {
      this.allSelected = true;
      return;
    }
    this.allSelected = false;
    if (input.selectionStart === end && input.selectionEnd === end) return;
    try {
      input.setSelectionRange(end, end);
    } catch {
      // An input type that has no selection.
    }
  };

  render() {
    // Spaces are how some apps show a code, and no part of it.
    const characters = [...this._kept(this.typed ?? this.value ?? '')];
    const next = Math.min(characters.length, this.length - 1);
    const half = this.length % 2 === 0 && this.length > 2 ? this.length / 2 - 1 : -1;
    const cells = [];
    for (let i = 0; i < this.length; i++) {
      const selected = this.allSelected && i < characters.length ? 'selected' : '';
      // No space inside the box: an empty one is :empty, and draws the caret.
      cells.push(html`<div class="cell field ${i === next ? 'next' : ''} ${i === half ? 'ends-group' : ''} ${selected}">${characters[i] ?? ''}</div>`);
    }
    return html`<div class="cells" aria-hidden="true">${cells}</div><slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alps-code-cells': AlpsCodeCells;
  }
}
